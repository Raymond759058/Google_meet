<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

const STALE_PARTICIPANT_SECONDS = 15.0;
const MAX_EVENTS_HISTORY = 100;
const MAX_SIGNALS_PER_PEER = 250;

function jsonResponse(array $payload, int $statusCode = 200): void
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getRoomsDir(): string
{
    $dir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'rooms';
    if (!is_dir($dir)) {
        if (!mkdir($dir, 0775, true) && !is_dir($dir)) {
            jsonResponse(['success' => false, 'error' => 'Failed to initialize room storage.'], 500);
        }
    }
    return $dir;
}

function sanitizeCode(string $raw): string
{
    $code = strtolower(trim($raw));
    $alnum = preg_replace('/[^a-z0-9]/', '', $code);
    if (is_string($alnum) && strlen($alnum) === 10) {
        $code = substr($alnum, 0, 3) . '-' . substr($alnum, 3, 4) . '-' . substr($alnum, 7, 3);
    }
    if (preg_match('/^[a-z0-9]{3}-[a-z0-9]{4}-[a-z0-9]{3}$/', $code) !== 1) {
        return '';
    }
    return $code;
}

function sanitizePeerId(string $raw): string
{
    $clean = preg_replace('/[^a-zA-Z0-9_-]/', '', trim($raw));
    return is_string($clean) ? substr($clean, 0, 64) : '';
}

function sanitizeDisplayName(string $raw): string
{
    $clean = trim(preg_replace('/\s+/', ' ', $raw) ?? '');
    if ($clean === '') {
        return 'Google User';
    }
    if (function_exists('mb_substr')) {
        return mb_substr($clean, 0, 60, 'UTF-8');
    }
    return substr($clean, 0, 60);
}

function defaultRoomData(string $code): array
{
    $now = time();
    return [
        'code' => $code,
        'createdAt' => $now,
        'updatedAt' => $now,
        'lastEventSeq' => 0,
        'participants' => [],
        'signals' => [],
        'events' => [],
    ];
}

function appendEvent(array &$room, string $type, string $senderId, string $senderName, array $data = []): array
{
    $seq = (int)($room['lastEventSeq'] ?? 0) + 1;
    $room['lastEventSeq'] = $seq;

    $event = [
        'id' => $seq,
        'uid' => bin2hex(random_bytes(6)),
        'type' => $type,
        'senderId' => $senderId,
        'senderName' => $senderName,
        'data' => $data,
        'timestamp' => (int)round(microtime(true) * 1000),
    ];

    if (!isset($room['events']) || !is_array($room['events'])) {
        $room['events'] = [];
    }
    $room['events'][] = $event;

    if (count($room['events']) > MAX_EVENTS_HISTORY) {
        $room['events'] = array_slice($room['events'], -MAX_EVENTS_HISTORY);
    }

    return $event;
}

function cleanupStaleParticipants(array &$room, float $now): void
{
    if (!isset($room['participants']) || !is_array($room['participants'])) {
        $room['participants'] = [];
    }
    if (!isset($room['signals']) || !is_array($room['signals'])) {
        $room['signals'] = [];
    }

    $staleIds = [];
    foreach ($room['participants'] as $pid => $participant) {
        $lastSeen = isset($participant['lastSeen']) ? (float)$participant['lastSeen'] : 0.0;
        if (($now - $lastSeen) > STALE_PARTICIPANT_SECONDS) {
            $staleIds[] = $pid;
        }
    }

    foreach ($staleIds as $pid) {
        $name = $room['participants'][$pid]['name'] ?? 'Participant';
        unset($room['participants'][$pid]);
        unset($room['signals'][$pid]);
        appendEvent($room, 'user_left', (string)$pid, (string)$name, ['reason' => 'timeout']);
    }

    // Clean orphaned signal queues
    foreach (array_keys($room['signals']) as $pid) {
        if (!isset($room['participants'][$pid])) {
            unset($room['signals'][$pid]);
        }
    }
}

function formatParticipantsList(array $participantsMap): array
{
    $list = array_values($participantsMap);
    usort($list, static function (array $a, array $b): int {
        return ($a['joinedAt'] ?? 0) <=> ($b['joinedAt'] ?? 0);
    });
    return $list;
}

function saveRoomAndUnlock($fp, array $room): void
{
    $room['updatedAt'] = time();
    if (empty($room['participants'])) {
        $room['participants'] = new stdClass();
    }
    if (empty($room['signals'])) {
        $room['signals'] = new stdClass();
    }

    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, json_encode($room, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
}

// Parse request input
$rawInput = file_get_contents('php://input');
$jsonBody = [];
if (is_string($rawInput) && trim($rawInput) !== '') {
    $decoded = json_decode($rawInput, true);
    if (is_array($decoded)) {
        $jsonBody = $decoded;
    }
}
$params = array_merge($_GET, $_POST, $jsonBody);

$action = isset($params['action']) && is_string($params['action']) ? trim($params['action']) : '';
$code = sanitizeCode(isset($params['code']) && is_string($params['code']) ? $params['code'] : '');

if ($code === '') {
    jsonResponse(['success' => false, 'error' => 'Valid meeting code is required.'], 400);
}

$roomsDir = getRoomsDir();
$filePath = $roomsDir . DIRECTORY_SEPARATOR . $code . '.json';

$fp = fopen($filePath, 'c+');
if ($fp === false) {
    jsonResponse(['success' => false, 'error' => 'Failed to open meeting room storage.'], 500);
}

if (!flock($fp, LOCK_EX)) {
    fclose($fp);
    jsonResponse(['success' => false, 'error' => 'Failed to lock meeting room storage.'], 500);
}

rewind($fp);
$rawRoom = stream_get_contents($fp);
$room = is_string($rawRoom) && trim($rawRoom) !== '' ? json_decode($rawRoom, true) : null;
if (!is_array($room) || !isset($room['code'])) {
    $room = defaultRoomData($code);
}
if (!is_array($room['participants'] ?? null)) {
    $room['participants'] = [];
}
if (!is_array($room['signals'] ?? null)) {
    $room['signals'] = [];
}
if (!is_array($room['events'] ?? null)) {
    $room['events'] = [];
}

$now = microtime(true);

switch ($action) {
    case 'join':
        $peerId = sanitizePeerId((string)($params['peerId'] ?? ''));
        if ($peerId === '') {
            flock($fp, LOCK_UN);
            fclose($fp);
            jsonResponse(['success' => false, 'error' => 'Valid peerId is required.'], 400);
        }

        cleanupStaleParticipants($room, $now);

        $name = sanitizeDisplayName((string)($params['name'] ?? 'Google User'));
        $audioEnabled = filter_var($params['audioEnabled'] ?? true, FILTER_VALIDATE_BOOLEAN);
        $videoEnabled = filter_var($params['videoEnabled'] ?? true, FILTER_VALIDATE_BOOLEAN);
        $screenSharing = filter_var($params['screenSharing'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $handRaised = filter_var($params['handRaised'] ?? false, FILTER_VALIDATE_BOOLEAN);

        $alreadyJoined = isset($room['participants'][$peerId]);
        $joinedAt = $alreadyJoined ? ($room['participants'][$peerId]['joinedAt'] ?? $now) : $now;

        $room['participants'][$peerId] = [
            'id' => $peerId,
            'name' => $name,
            'audioEnabled' => $audioEnabled,
            'videoEnabled' => $videoEnabled,
            'screenSharing' => $screenSharing,
            'handRaised' => $handRaised,
            'joinedAt' => $joinedAt,
            'lastSeen' => $now,
        ];

        if (!isset($room['signals'][$peerId]) || !is_array($room['signals'][$peerId])) {
            $room['signals'][$peerId] = [];
        }

        if (!$alreadyJoined) {
            appendEvent($room, 'user_joined', $peerId, $name, [
                'audioEnabled' => $audioEnabled,
                'videoEnabled' => $videoEnabled,
            ]);
        }

        $participantsList = formatParticipantsList($room['participants']);
        $lastEventId = (int)($room['lastEventSeq'] ?? 0);

        saveRoomAndUnlock($fp, $room);

        jsonResponse([
            'success' => true,
            'peerId' => $peerId,
            'participants' => $participantsList,
            'lastEventId' => $lastEventId,
            'serverTime' => $now,
        ]);
        break;

    case 'heartbeat':
        $peerId = sanitizePeerId((string)($params['peerId'] ?? ''));
        if ($peerId === '') {
            flock($fp, LOCK_UN);
            fclose($fp);
            jsonResponse(['success' => false, 'error' => 'Valid peerId is required.'], 400);
        }

        cleanupStaleParticipants($room, $now);

        $audioEnabled = array_key_exists('audioEnabled', $params)
            ? filter_var($params['audioEnabled'], FILTER_VALIDATE_BOOLEAN)
            : ($room['participants'][$peerId]['audioEnabled'] ?? true);
        $videoEnabled = array_key_exists('videoEnabled', $params)
            ? filter_var($params['videoEnabled'], FILTER_VALIDATE_BOOLEAN)
            : ($room['participants'][$peerId]['videoEnabled'] ?? true);
        $screenSharing = array_key_exists('screenSharing', $params)
            ? filter_var($params['screenSharing'], FILTER_VALIDATE_BOOLEAN)
            : ($room['participants'][$peerId]['screenSharing'] ?? false);
        $handRaised = array_key_exists('handRaised', $params)
            ? filter_var($params['handRaised'], FILTER_VALIDATE_BOOLEAN)
            : ($room['participants'][$peerId]['handRaised'] ?? false);

        if (isset($room['participants'][$peerId])) {
            $room['participants'][$peerId]['lastSeen'] = $now;
            $room['participants'][$peerId]['audioEnabled'] = $audioEnabled;
            $room['participants'][$peerId]['videoEnabled'] = $videoEnabled;
            $room['participants'][$peerId]['screenSharing'] = $screenSharing;
            $room['participants'][$peerId]['handRaised'] = $handRaised;
            if (isset($params['name']) && is_string($params['name'])) {
                $room['participants'][$peerId]['name'] = sanitizeDisplayName($params['name']);
            }
        } else {
            // Re-register smoothly if participant timed out briefly while tab was throttled
            $name = sanitizeDisplayName((string)($params['name'] ?? 'Google User'));
            $room['participants'][$peerId] = [
                'id' => $peerId,
                'name' => $name,
                'audioEnabled' => $audioEnabled,
                'videoEnabled' => $videoEnabled,
                'screenSharing' => $screenSharing,
                'handRaised' => $handRaised,
                'joinedAt' => $now,
                'lastSeen' => $now,
            ];
            $room['signals'][$peerId] = [];
            appendEvent($room, 'user_joined', $peerId, $name, [
                'audioEnabled' => $audioEnabled,
                'videoEnabled' => $videoEnabled,
            ]);
        }

        $pendingSignals = $room['signals'][$peerId] ?? [];
        $room['signals'][$peerId] = [];

        $sinceEventId = isset($params['lastEventId']) ? (int)$params['lastEventId'] : 0;
        $newEvents = [];
        foreach ($room['events'] as $event) {
            if ((int)($event['id'] ?? 0) > $sinceEventId) {
                $newEvents[] = $event;
            }
        }

        $participantsList = formatParticipantsList($room['participants']);
        $lastEventId = (int)($room['lastEventSeq'] ?? 0);

        saveRoomAndUnlock($fp, $room);

        jsonResponse([
            'success' => true,
            'participants' => $participantsList,
            'signals' => $pendingSignals,
            'events' => $newEvents,
            'lastEventId' => $lastEventId,
            'serverTime' => $now,
        ]);
        break;

    case 'signal':
        $from = sanitizePeerId((string)($params['from'] ?? $params['peerId'] ?? ''));
        $to = sanitizePeerId((string)($params['to'] ?? ''));
        $type = isset($params['type']) && is_string($params['type']) ? trim($params['type']) : '';
        $data = $params['data'] ?? $params['payload'] ?? null;

        $allowedSignalTypes = ['offer', 'answer', 'ice-candidate'];
        if ($from === '' || $to === '' || !in_array($type, $allowedSignalTypes, true) || $data === null) {
            flock($fp, LOCK_UN);
            fclose($fp);
            jsonResponse(['success' => false, 'error' => 'Invalid signal parameters.'], 400);
        }

        cleanupStaleParticipants($room, $now);

        if (isset($room['participants'][$from])) {
            $room['participants'][$from]['lastSeen'] = $now;
        }

        if (!isset($room['participants'][$to])) {
            saveRoomAndUnlock($fp, $room);
            jsonResponse([
                'success' => false,
                'peerGone' => true,
                'error' => 'Target participant is no longer in the meeting.',
            ]);
        }

        if (!isset($room['signals'][$to]) || !is_array($room['signals'][$to])) {
            $room['signals'][$to] = [];
        }

        $room['signals'][$to][] = [
            'id' => bin2hex(random_bytes(6)),
            'from' => $from,
            'to' => $to,
            'type' => $type,
            'data' => $data,
            'timestamp' => (int)round($now * 1000),
        ];

        if (count($room['signals'][$to]) > MAX_SIGNALS_PER_PEER) {
            $room['signals'][$to] = array_slice($room['signals'][$to], -MAX_SIGNALS_PER_PEER);
        }

        saveRoomAndUnlock($fp, $room);

        jsonResponse(['success' => true]);
        break;

    case 'event':
        $peerId = sanitizePeerId((string)($params['peerId'] ?? $params['from'] ?? ''));
        $type = isset($params['type']) && is_string($params['type']) ? trim($params['type']) : '';
        $data = is_array($params['data'] ?? null) ? $params['data'] : [];

        $allowedEventTypes = ['chat', 'reaction', 'hand_raise', 'caption', 'screen_share'];
        if ($peerId === '' || !in_array($type, $allowedEventTypes, true)) {
            flock($fp, LOCK_UN);
            fclose($fp);
            jsonResponse(['success' => false, 'error' => 'Invalid event parameters.'], 400);
        }

        cleanupStaleParticipants($room, $now);

        $senderName = $room['participants'][$peerId]['name']
            ?? sanitizeDisplayName((string)($params['senderName'] ?? 'Google User'));

        if (isset($room['participants'][$peerId])) {
            $room['participants'][$peerId]['lastSeen'] = $now;
        }

        // Normalize and bound event payloads
        if ($type === 'chat') {
            $msg = trim((string)($data['message'] ?? ''));
            if ($msg === '') {
                flock($fp, LOCK_UN);
                fclose($fp);
                jsonResponse(['success' => false, 'error' => 'Chat message cannot be empty.'], 400);
            }
            $data = [
                'message' => function_exists('mb_substr') ? mb_substr($msg, 0, 1000, 'UTF-8') : substr($msg, 0, 1000),
            ];
        } elseif ($type === 'reaction') {
            $emoji = trim((string)($data['emoji'] ?? ''));
            $label = trim((string)($data['label'] ?? ''));
            $data = [
                'emoji' => substr($emoji, 0, 16),
                'label' => substr($label, 0, 32),
            ];
        } elseif ($type === 'hand_raise') {
            $raised = filter_var($data['raised'] ?? false, FILTER_VALIDATE_BOOLEAN);
            $data = ['raised' => $raised];
            if (isset($room['participants'][$peerId])) {
                $room['participants'][$peerId]['handRaised'] = $raised;
            }
        } elseif ($type === 'caption') {
            $text = trim((string)($data['text'] ?? ''));
            $isFinal = filter_var($data['isFinal'] ?? true, FILTER_VALIDATE_BOOLEAN);
            $data = [
                'text' => function_exists('mb_substr') ? mb_substr($text, 0, 500, 'UTF-8') : substr($text, 0, 500),
                'isFinal' => $isFinal,
            ];
        } elseif ($type === 'screen_share') {
            $sharing = filter_var($data['sharing'] ?? false, FILTER_VALIDATE_BOOLEAN);
            $data = ['sharing' => $sharing];
            if (isset($room['participants'][$peerId])) {
                $room['participants'][$peerId]['screenSharing'] = $sharing;
            }
        }

        $event = appendEvent($room, $type, $peerId, $senderName, $data);
        $lastEventId = (int)($room['lastEventSeq'] ?? 0);

        saveRoomAndUnlock($fp, $room);

        jsonResponse([
            'success' => true,
            'event' => $event,
            'lastEventId' => $lastEventId,
        ]);
        break;

    case 'leave':
        $peerId = sanitizePeerId((string)($params['peerId'] ?? ''));
        if ($peerId === '') {
            flock($fp, LOCK_UN);
            fclose($fp);
            jsonResponse(['success' => false, 'error' => 'Valid peerId is required.'], 400);
        }

        if (isset($room['participants'][$peerId])) {
            $name = (string)($room['participants'][$peerId]['name'] ?? 'Participant');
            unset($room['participants'][$peerId]);
            unset($room['signals'][$peerId]);
            appendEvent($room, 'user_left', $peerId, $name, ['reason' => 'left']);
        } else {
            unset($room['signals'][$peerId]);
        }

        cleanupStaleParticipants($room, $now);
        saveRoomAndUnlock($fp, $room);

        jsonResponse(['success' => true]);
        break;

    default:
        flock($fp, LOCK_UN);
        fclose($fp);
        jsonResponse(['success' => false, 'error' => 'Unsupported signaling action.'], 400);
}
