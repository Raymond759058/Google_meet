<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

/**
 * Send JSON response and terminate.
 */
function jsonResponse(array $payload, int $statusCode = 200): void
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Ensure and return the rooms storage directory.
 */
function getRoomsDir(): string
{
    $dir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'rooms';
    if (!is_dir($dir)) {
        if (!mkdir($dir, 0775, true) && !is_dir($dir)) {
            jsonResponse(['success' => false, 'error' => 'Failed to initialize room storage directory.'], 500);
        }
    }
    return $dir;
}

/**
 * Extract and normalize meeting code from raw code or URL.
 */
function normalizeMeetingCode(string $raw): string
{
    $value = trim($raw);
    if ($value === '') {
        return '';
    }

    // Extract code from URL if a full/partial link was provided
    if (str_contains($value, '://') || str_contains($value, 'room.php') || str_contains($value, 'code=')) {
        $parsed = parse_url($value);
        if (isset($parsed['query'])) {
            parse_str($parsed['query'], $queryParams);
            if (!empty($queryParams['code']) && is_string($queryParams['code'])) {
                $value = trim($queryParams['code']);
            }
        }
        if (str_contains($value, '/')) {
            $segments = array_values(array_filter(explode('/', $parsed['path'] ?? $value)));
            $last = end($segments);
            if (is_string($last) && !str_ends_with($last, '.php')) {
                $value = $last;
            }
        }
    }

    $value = strtolower($value);
    $alnum = preg_replace('/[^a-z0-9]/', '', $value);
    if (is_string($alnum) && strlen($alnum) === 10) {
        return substr($alnum, 0, 3) . '-' . substr($alnum, 3, 4) . '-' . substr($alnum, 7, 3);
    }

    return $value;
}

/**
 * Validate meeting code format: xxx-xxxx-xxx (lowercase alphanumeric).
 */
function isValidMeetingCode(string $code): bool
{
    return preg_match('/^[a-z0-9]{3}-[a-z0-9]{4}-[a-z0-9]{3}$/', $code) === 1;
}

/**
 * Generate a random unique meeting code in xxx-xxxx-xxx format.
 */
function generateMeetingCode(string $roomsDir): string
{
    $chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    $maxIdx = strlen($chars) - 1;

    for ($attempt = 0; $attempt < 30; $attempt++) {
        $raw = '';
        for ($i = 0; $i < 10; $i++) {
            $raw .= $chars[random_int(0, $maxIdx)];
        }
        $code = substr($raw, 0, 3) . '-' . substr($raw, 3, 4) . '-' . substr($raw, 7, 3);
        $filePath = $roomsDir . DIRECTORY_SEPARATOR . $code . '.json';
        if (!file_exists($filePath)) {
            return $code;
        }
    }

    jsonResponse(['success' => false, 'error' => 'Could not allocate a unique meeting code.'], 500);
    return '';
}

/**
 * Build relative and absolute meeting URLs.
 */
function buildRoomUrls(string $code): array
{
    $relativeUrl = 'room.php?code=' . rawurlencode($code);

    $isHttps = (
        (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
        (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443) ||
        (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https')
    );
    $scheme = $isHttps ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $scriptName = $_SERVER['SCRIPT_NAME'] ?? '/api/room.php';
    $basePath = rtrim(str_replace('\\', '/', dirname(dirname($scriptName))), '/');

    $fullUrl = $scheme . '://' . $host . $basePath . '/' . $relativeUrl;

    return [
        'url' => $relativeUrl,
        'roomUrl' => $fullUrl,
    ];
}

/**
 * Create and initialize a room JSON file safely using flock.
 */
function ensureRoomFile(string $filePath, string $code): array
{
    $fp = fopen($filePath, 'c+');
    if ($fp === false) {
        jsonResponse(['success' => false, 'error' => 'Unable to open room file.'], 500);
    }

    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        jsonResponse(['success' => false, 'error' => 'Unable to lock room file.'], 500);
    }

    rewind($fp);
    $contents = stream_get_contents($fp);
    $existing = is_string($contents) && trim($contents) !== '' ? json_decode($contents, true) : null;

    if (is_array($existing) && isset($existing['code'])) {
        flock($fp, LOCK_UN);
        fclose($fp);
        return $existing;
    }

    $now = time();
    $roomData = [
        'code' => $code,
        'createdAt' => $now,
        'updatedAt' => $now,
        'lastEventSeq' => 0,
        'participants' => new stdClass(),
        'signals' => new stdClass(),
        'events' => [],
    ];

    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, json_encode($roomData, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);

    return $roomData;
}

// Parse JSON body + query/form inputs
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

$roomsDir = getRoomsDir();

switch ($action) {
    case 'create':
        $code = generateMeetingCode($roomsDir);
        $filePath = $roomsDir . DIRECTORY_SEPARATOR . $code . '.json';
        ensureRoomFile($filePath, $code);
        $urls = buildRoomUrls($code);

        jsonResponse([
            'success' => true,
            'code' => $code,
            'url' => $urls['url'],
            'roomUrl' => $urls['roomUrl'],
        ]);
        break;

    case 'validate':
        $rawCode = isset($params['code']) && is_string($params['code']) ? $params['code'] : '';
        $code = normalizeMeetingCode($rawCode);

        if (!isValidMeetingCode($code)) {
            jsonResponse([
                'success' => false,
                'valid' => false,
                'error' => 'Invalid meeting code. Use the format xxx-xxxx-xxx.',
            ], 400);
        }

        $filePath = $roomsDir . DIRECTORY_SEPARATOR . $code . '.json';
        // Support creating a room file when a valid code is used but its file does not yet exist
        ensureRoomFile($filePath, $code);
        $urls = buildRoomUrls($code);

        jsonResponse([
            'success' => true,
            'valid' => true,
            'code' => $code,
            'url' => $urls['url'],
            'roomUrl' => $urls['roomUrl'],
        ]);
        break;

    default:
        jsonResponse([
            'success' => false,
            'error' => 'Unsupported room action.',
        ], 400);
}
