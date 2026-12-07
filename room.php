<?php
declare(strict_types=1);

$rawCode = isset($_GET['code']) && is_string($_GET['code']) ? trim($_GET['code']) : '';
$normalized = strtolower($rawCode);
$alnum = preg_replace('/[^a-z0-9]/', '', $normalized);
if (is_string($alnum) && strlen($alnum) === 10) {
    $normalized = substr($alnum, 0, 3) . '-' . substr($alnum, 3, 4) . '-' . substr($alnum, 7, 3);
}

$isValidCode = preg_match('/^[a-z0-9]{3}-[a-z0-9]{4}-[a-z0-9]{3}$/', $normalized) === 1;
if (!$isValidCode) {
    header('Location: index.php');
    exit;
}

// Ensure room file exists when opening a valid meeting link directly
$roomsDir = __DIR__ . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'rooms';
if (!is_dir($roomsDir)) {
    @mkdir($roomsDir, 0775, true);
}
$roomFile = $roomsDir . DIRECTORY_SEPARATOR . $normalized . '.json';
if (!file_exists($roomFile)) {
    $fp = @fopen($roomFile, 'c+');
    if ($fp !== false && flock($fp, LOCK_EX)) {
        rewind($fp);
        $content = stream_get_contents($fp);
        if (!is_string($content) || trim($content) === '') {
            $now = time();
            $initialData = [
                'code' => $normalized,
                'createdAt' => $now,
                'updatedAt' => $now,
                'lastEventSeq' => 0,
                'participants' => new stdClass(),
                'signals' => new stdClass(),
                'events' => [],
            ];
            ftruncate($fp, 0);
            rewind($fp);
            fwrite($fp, json_encode($initialData, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
            fflush($fp);
        }
        flock($fp, LOCK_UN);
        fclose($fp);
    }
}

$escapedCode = htmlspecialchars($normalized, ENT_QUOTES, 'UTF-8');
?><!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Meet - <?= $escapedCode ?></title>
    <link rel="stylesheet" href="assets/css/style.css">
</head>
<body class="gm-body gm-room-body" id="room-page" data-meeting-code="<?= $escapedCode ?>">

    <!-- ==================== VIEW 1: MEETING LOBBY ==================== -->
    <div id="lobby-view" class="gm-lobby-view">
        <header class="gm-lobby-header">
            <a href="index.php" class="gm-brand" aria-label="Google Meet Home">
                <span class="gm-brand-logo" aria-hidden="true">
                    <svg viewBox="0 0 48 48" width="30" height="30">
                        <path fill="#00832d" d="M26 16v8l8-6.5V16c0-1.1-.9-2-2-2h-6v2z"/>
                        <path fill="#0066da" d="M6 16v16c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2v-8l-8 6.5V14H8c-1.1 0-2 .9-2 2z"/>
                        <path fill="#e94235" d="M26 14H8c-1.1 0-2 .9-2 2v2l14 11V14h6z" opacity=".9"/>
                        <path fill="#ffba00" d="M34 17.5V30.5l8 5.5V12l-8 5.5z"/>
                        <path fill="#00ac47" d="M26 24v8c0 1.1-.9 2-2 2h-4v-10l6 0z"/>
                        <path fill="#2684fc" d="M6 16v16c0 1.1.9 2 2 2h12V24H6v-8z"/>
                        <path fill="#00832d" d="M26 14h6c1.1 0 2 .9 2 2v1.5L26 24V14z"/>
                        <path fill="#00ac47" d="M26 24l8 6.5V32c0 1.1-.9 2-2 2h-6V24z"/>
                    </svg>
                </span>
                <span class="gm-brand-text">Google <span>Meet</span></span>
            </a>

            <div class="gm-lobby-header-right">
                <span class="gm-code-pill"><?= $escapedCode ?></span>
                <div class="gm-profile-chip" id="lobby-profile-chip">
                    <span class="gm-avatar-initial gm-avatar-sm" id="lobby-header-initial">G</span>
                    <span class="gm-profile-chip-name" id="lobby-header-name">Google User</span>
                </div>
            </div>
        </header>

        <main class="gm-lobby-main">
            <!-- Camera & Mic Preview -->
            <section class="gm-lobby-preview-section">
                <div class="gm-lobby-preview-box">
                    <video id="lobby-video" class="gm-mirror-video" autoplay playsinline muted></video>

                    <div id="lobby-camera-off" class="gm-camera-off-overlay" hidden>
                        <div class="gm-avatar-initial gm-avatar-xl" id="lobby-preview-initial">G</div>
                        <p class="gm-camera-off-text" id="lobby-camera-status-text">Camera is off</p>
                    </div>

                    <div class="gm-lobby-mic-pill" id="lobby-mic-status-pill">
                        <span class="gm-mic-dot"></span>
                        <span id="lobby-mic-status-text">Microphone is on</span>
                    </div>

                    <button type="button" class="gm-icon-btn gm-lobby-preview-settings" id="lobby-preview-settings-btn" title="Settings" aria-label="Open audio and video settings">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                            <path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
                        </svg>
                    </button>

                    <div class="gm-lobby-media-controls">
                        <button type="button" class="gm-circle-ctrl active" id="lobby-mic-btn" aria-label="Turn off microphone" title="Turn off microphone (Ctrl + D)">
                            <svg class="icon-on" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                                <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/>
                            </svg>
                            <svg class="icon-off" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" hidden>
                                <path d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3 3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z"/>
                            </svg>
                        </button>

                        <button type="button" class="gm-circle-ctrl active" id="lobby-cam-btn" aria-label="Turn off camera" title="Turn off camera (Ctrl + E)">
                            <svg class="icon-on" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                                <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/>
                            </svg>
                            <svg class="icon-off" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" hidden>
                                <path d="M21 6.5l-4 4V7c0-.55-.45-1-1-1H9.82L21 17.18V6.5zM3.27 2 2 3.27 4.73 6H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z"/>
                            </svg>
                        </button>
                    </div>
                </div>

                <div class="gm-lobby-check-audio">
                    <button type="button" class="gm-btn gm-btn-outline gm-btn-pill" id="lobby-settings-btn">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                            <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/>
                        </svg>
                        <span>Check your audio and video</span>
                    </button>
                </div>
            </section>

            <!-- Join Panel -->
            <section class="gm-lobby-join-section">
                <h1 class="gm-lobby-title">Ready to join?</h1>
                <p class="gm-lobby-subtitle">Meeting code: <strong><?= $escapedCode ?></strong></p>

                <div class="gm-lobby-name-field">
                    <label for="lobby-name-input" class="gm-setting-label">Your name</label>
                    <input
                        type="text"
                        id="lobby-name-input"
                        class="gm-input"
                        maxlength="60"
                        placeholder="Enter your display name"
                        value="Google User"
                    >
                </div>

                <div class="gm-lobby-join-actions">
                    <button type="button" class="gm-btn gm-btn-primary gm-btn-pill gm-btn-lg" id="lobby-join-btn">
                        <span>Join now</span>
                    </button>
                    <button type="button" class="gm-btn gm-btn-outline gm-btn-pill gm-btn-lg" id="lobby-present-btn">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                            <path d="M21 3H3c-1.11 0-2 .89-2 2v12a2 2 0 0 0 2 2h5v2h8v-2h5c1.1 0 1.99-.9 1.99-2L23 5a2 2 0 0 0-2-2zm0 14H3V5h18v12zm-5-7-4-4-4 4h3v4h2v-4h3z"/>
                        </svg>
                        <span>Present now</span>
                    </button>
                </div>
            </section>
        </main>
    </div>

    <!-- ==================== VIEW 2: ACTIVE MEETING ROOM ==================== -->
    <div id="meeting-view" class="gm-meeting-view" hidden>
        <!-- Top Status Badges -->
        <div class="gm-meeting-top-bar">
            <div class="gm-rec-badge" id="rec-indicator" hidden>
                <span class="gm-rec-dot"></span>
                <span>REC</span>
                <span id="rec-timer">00:00</span>
            </div>

            <div class="gm-presenting-banner" id="presenting-banner" hidden>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                    <path d="M21 3H3c-1.11 0-2 .89-2 2v12a2 2 0 0 0 2 2h5v2h8v-2h5c1.1 0 1.99-.9 1.99-2L23 5a2 2 0 0 0-2-2zm0 14H3V5h18v12z"/>
                </svg>
                <span>You are presenting to everyone</span>
                <button type="button" class="gm-btn gm-btn-sm gm-btn-danger-outline" id="stop-presenting-banner-btn">Stop presenting</button>
            </div>
        </div>

        <!-- Main Stage + Side Drawers -->
        <div class="gm-meeting-stage">
            <div class="gm-stage-primary">
                <!-- Dynamic Video Grid -->
                <div id="video-grid" class="gm-video-grid" data-count="1"></div>

                <!-- Floating Reactions Overlay -->
                <div id="reactions-layer" class="gm-reactions-layer" aria-hidden="true"></div>

                <!-- Live Captions Overlay -->
                <div id="captions-overlay" class="gm-captions-overlay" hidden>
                    <div class="gm-captions-list" id="captions-list"></div>
                </div>
            </div>

            <!-- Right-Side Sliding Drawers -->
            <aside id="meeting-drawer" class="gm-drawer" hidden aria-label="Meeting panel">
                <!-- Drawer 1: Meeting Details -->
                <section id="drawer-info" class="gm-drawer-panel" hidden>
                    <div class="gm-drawer-header">
                        <h2>Meeting details</h2>
                        <button type="button" class="gm-icon-btn gm-drawer-close" data-close-drawer aria-label="Close meeting details">
                            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                                <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                            </svg>
                        </button>
                    </div>
                    <div class="gm-drawer-body">
                        <h3 class="gm-drawer-subheading">Joining info</h3>
                        <div class="gm-info-url" id="drawer-meeting-url"></div>
                        <button type="button" class="gm-btn gm-btn-outline gm-copy-joining-btn" id="drawer-copy-link-btn">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                                <path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/>
                            </svg>
                            <span>Copy joining link</span>
                        </button>

                        <div class="gm-drawer-divider"></div>

                        <div class="gm-info-code-block">
                            <span class="gm-setting-label">Meeting code</span>
                            <div class="gm-info-code-value" id="drawer-meeting-code"><?= $escapedCode ?></div>
                            <p class="gm-info-instructions">Share this meeting code or link with others you want in the meeting. Anyone with the link can join directly.</p>
                        </div>
                    </div>
                </section>

                <!-- Drawer 2: People -->
                <section id="drawer-people" class="gm-drawer-panel" hidden>
                    <div class="gm-drawer-header">
                        <h2>People <span class="gm-drawer-count" id="drawer-people-count">(1)</span></h2>
                        <button type="button" class="gm-icon-btn gm-drawer-close" data-close-drawer aria-label="Close people panel">
                            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                                <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                            </svg>
                        </button>
                    </div>
                    <div class="gm-drawer-body gm-people-body">
                        <button type="button" class="gm-btn gm-btn-outline gm-add-others-btn" id="drawer-add-others-btn">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                                <path d="M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
                            </svg>
                            <span>Add others</span>
                        </button>

                        <div class="gm-search-wrap">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                                <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>
                            </svg>
                            <input type="search" id="people-search-input" class="gm-search-input" placeholder="Search for people" autocomplete="off">
                        </div>

                        <div class="gm-drawer-subheading">In call</div>
                        <ul id="people-list" class="gm-people-list"></ul>
                    </div>
                </section>

                <!-- Drawer 3: In-Call Messages -->
                <section id="drawer-chat" class="gm-drawer-panel" hidden>
                    <div class="gm-drawer-header">
                        <h2>In-call messages</h2>
                        <button type="button" class="gm-icon-btn gm-drawer-close" data-close-drawer aria-label="Close chat">
                            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                                <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                            </svg>
                        </button>
                    </div>
                    <div class="gm-drawer-body gm-chat-body">
                        <div class="gm-chat-notice">
                            Messages can only be seen by people in the call and are deleted when the call ends.
                        </div>

                        <div id="chat-messages-list" class="gm-chat-messages">
                            <div id="chat-empty-state" class="gm-chat-empty">
                                <svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor" aria-hidden="true">
                                    <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"/>
                                </svg>
                                <p>No messages yet</p>
                                <span>Send a message to everyone in the call.</span>
                            </div>
                        </div>

                        <div class="gm-chat-composer-wrap">
                            <div class="gm-quick-emojis" aria-label="Quick emojis">
                                <button type="button" class="gm-quick-emoji-btn" data-emoji="👍" title="Thumbs up">👍</button>
                                <button type="button" class="gm-quick-emoji-btn" data-emoji="👏" title="Applause">👏</button>
                                <button type="button" class="gm-quick-emoji-btn" data-emoji="❤️" title="Love">❤️</button>
                                <button type="button" class="gm-quick-emoji-btn" data-emoji="🎉" title="Celebrate">🎉</button>
                                <button type="button" class="gm-quick-emoji-btn" data-emoji="😂" title="Laugh">😂</button>
                                <button type="button" class="gm-quick-emoji-btn" data-emoji="👋" title="Wave">👋</button>
                            </div>
                            <form id="chat-form" class="gm-chat-form">
                                <input type="text" id="chat-input" class="gm-chat-input" placeholder="Send a message to everyone" maxlength="1000" autocomplete="off">
                                <button type="submit" id="chat-send-btn" class="gm-icon-btn gm-chat-send-btn" aria-label="Send message" disabled>
                                    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                                        <path d="M2.01 21 23 12 2.01 3 2 10l15 2-15 2z"/>
                                    </svg>
                                </button>
                            </form>
                        </div>
                    </div>
                </section>
            </aside>
        </div>

        <!-- Bottom Meeting Control Bar -->
        <footer id="meeting-controls" class="gm-control-bar">
            <div class="gm-ctrl-left">
                <span id="meeting-clock" class="gm-ctrl-clock"></span>
                <span class="gm-ctrl-sep">|</span>
                <span class="gm-ctrl-code"><?= $escapedCode ?></span>
            </div>

            <div class="gm-ctrl-center">
                <!-- 1. Microphone -->
                <button type="button" class="gm-ctrl-btn active" id="ctrl-mic-btn" title="Turn off microphone (Ctrl + D)" aria-label="Toggle microphone">
                    <svg class="icon-on" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/>
                    </svg>
                    <svg class="icon-off" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" hidden>
                        <path d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3 3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z"/>
                    </svg>
                </button>

                <!-- 2. Camera -->
                <button type="button" class="gm-ctrl-btn active" id="ctrl-cam-btn" title="Turn off camera (Ctrl + E)" aria-label="Toggle camera">
                    <svg class="icon-on" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/>
                    </svg>
                    <svg class="icon-off" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" hidden>
                        <path d="M21 6.5l-4 4V7c0-.55-.45-1-1-1H9.82L21 17.18V6.5zM3.27 2 2 3.27 4.73 6H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z"/>
                    </svg>
                </button>

                <!-- 3. Live Captions -->
                <button type="button" class="gm-ctrl-btn" id="ctrl-captions-btn" title="Turn on captions (C)" aria-label="Toggle live captions" aria-pressed="false">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M19 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1zm7 0h-1.5v-.5h-2v3h2V13H18v1c0 .55-.45 1-1 1h-3c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1z"/>
                    </svg>
                </button>

                <!-- 4. Emoji Reactions -->
                <div class="gm-reactions-wrap">
                    <button type="button" class="gm-ctrl-btn" id="ctrl-reactions-btn" title="Send a reaction" aria-label="Send emoji reaction" aria-expanded="false">
                        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                            <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z"/>
                        </svg>
                    </button>
                    <div id="reactions-popup" class="gm-reactions-popup" hidden role="menu" aria-label="Emoji reactions">
                        <button type="button" class="gm-reaction-option" data-emoji="❤️" data-label="Love" title="Love">❤️</button>
                        <button type="button" class="gm-reaction-option" data-emoji="👍" data-label="Thumbs up" title="Thumbs up">👍</button>
                        <button type="button" class="gm-reaction-option" data-emoji="🎉" data-label="Celebrate" title="Celebrate">🎉</button>
                        <button type="button" class="gm-reaction-option" data-emoji="👏" data-label="Applause" title="Applause">👏</button>
                        <button type="button" class="gm-reaction-option" data-emoji="😂" data-label="Laugh" title="Laugh">😂</button>
                        <button type="button" class="gm-reaction-option" data-emoji="😮" data-label="Surprised" title="Surprised">😮</button>
                        <button type="button" class="gm-reaction-option" data-emoji="😢" data-label="Sad" title="Sad">😢</button>
                        <button type="button" class="gm-reaction-option" data-emoji="🤔" data-label="Thinking" title="Thinking">🤔</button>
                        <button type="button" class="gm-reaction-option" data-emoji="👎" data-label="Thumbs down" title="Thumbs down">👎</button>
                    </div>
                </div>

                <!-- 5. Screen Sharing -->
                <button type="button" class="gm-ctrl-btn" id="ctrl-screen-btn" title="Present now" aria-label="Share screen" aria-pressed="false">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M21 3H3c-1.11 0-2 .89-2 2v12a2 2 0 0 0 2 2h5v2h8v-2h5c1.1 0 1.99-.9 1.99-2L23 5a2 2 0 0 0-2-2zm0 14H3V5h18v12zm-5-7-4-4-4 4h3v4h2v-4h3z"/>
                    </svg>
                </button>

                <!-- 6. Raise Hand -->
                <button type="button" class="gm-ctrl-btn" id="ctrl-hand-btn" title="Raise hand" aria-label="Raise hand" aria-pressed="false">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M21 7c0-1.38-1.12-2.5-2.5-2.5-.17 0-.34.02-.5.05V4c0-1.38-1.12-2.5-2.5-2.5-.23 0-.46.03-.67.09C14.46.66 13.56 0 12.5 0c-1.23 0-2.25.89-2.46 2.06C9.87 2.02 9.69 2 9.5 2 8.12 2 7 3.12 7 4.5v5.89c-.34-.31-.76-.54-1.22-.66L5.01 9.52c-.83-.23-1.7.09-2.19.8-.38.57-.41 1.31-.06 1.91l2.56 4.42C6.81 19.24 9.57 21 12.66 21 17.27 21 21 17.27 21 12.66V7zm-2 5.66c0 3.5-2.84 6.34-6.34 6.34-2.36 0-4.48-1.31-5.57-3.39L4.53 11.2l.23.06c.45.12.82.46.97.9L6.89 15H9V4.5c0-.28.22-.5.5-.5s.5.22.5.5V12h2V2.5c0-.28.22-.5.5-.5s.5.22.5.5V12h2V4c0-.28.22-.5.5-.5s.5.22.5.5v8h2V7c0-.28.22-.5.5-.5s.5.22.5.5v5.66z"/>
                    </svg>
                </button>

                <!-- 7. Meeting Recording -->
                <button type="button" class="gm-ctrl-btn" id="ctrl-record-btn" title="Record meeting" aria-label="Record meeting" aria-pressed="false">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm0-12.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z"/>
                    </svg>
                </button>

                <!-- 8. Settings -->
                <button type="button" class="gm-ctrl-btn" id="ctrl-settings-btn" title="Settings" aria-label="Settings">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/>
                    </svg>
                </button>

                <!-- 9. Leave Meeting -->
                <button type="button" class="gm-ctrl-btn gm-ctrl-leave" id="ctrl-leave-btn" title="Leave call" aria-label="Leave meeting">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
                        <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 0 1-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"/>
                    </svg>
                </button>
            </div>

            <div class="gm-ctrl-right">
                <button type="button" class="gm-ctrl-icon-btn" id="ctrl-info-btn" title="Meeting details" aria-label="Meeting details">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>
                    </svg>
                </button>

                <button type="button" class="gm-ctrl-icon-btn" id="ctrl-people-btn" title="Show everyone" aria-label="Show everyone">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>
                    </svg>
                    <span class="gm-ctrl-badge" id="people-badge">1</span>
                </button>

                <button type="button" class="gm-ctrl-icon-btn" id="ctrl-chat-btn" title="Chat with everyone" aria-label="In-call messages">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-2 12H6v-2h12v2zm0-3H6V9h12v2zm0-3H6V6h12v2z"/>
                    </svg>
                    <span class="gm-ctrl-badge gm-badge-unread" id="chat-unread-badge" hidden>0</span>
                </button>
            </div>
        </footer>
    </div>

    <!-- ==================== VIEW 3: MEETING EXIT SCREEN ==================== -->
    <div id="exit-view" class="gm-exit-view" hidden>
        <div class="gm-exit-top-bar">
            <div class="gm-exit-countdown">
                <span class="gm-countdown-ring" id="exit-countdown-sec">60</span>
                <span>Returning to home screen in <strong id="exit-countdown-text">60s</strong></span>
            </div>
        </div>

        <main class="gm-exit-main">
            <h1 class="gm-exit-title">You left the meeting</h1>

            <div class="gm-exit-actions">
                <button type="button" class="gm-btn gm-btn-outline gm-btn-pill gm-btn-lg" id="exit-rejoin-btn">Rejoin</button>
                <button type="button" class="gm-btn gm-btn-primary gm-btn-pill gm-btn-lg" id="exit-home-btn">Return to home screen</button>
            </div>

            <section class="gm-exit-feedback-card" aria-label="Audio and video quality feedback">
                <h2>How was the audio and video?</h2>
                <div class="gm-stars-row" id="exit-stars-row" role="radiogroup" aria-label="Call quality rating">
                    <button type="button" class="gm-star-btn" data-rating="1" data-label="Very Poor" aria-label="1 star - Very Poor" title="Very Poor">
                        <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true">
                            <path d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
                        </svg>
                        <span>Very Poor</span>
                    </button>
                    <button type="button" class="gm-star-btn" data-rating="2" data-label="Poor" aria-label="2 stars - Poor" title="Poor">
                        <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true">
                            <path d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
                        </svg>
                        <span>Poor</span>
                    </button>
                    <button type="button" class="gm-star-btn" data-rating="3" data-label="Average" aria-label="3 stars - Average" title="Average">
                        <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true">
                            <path d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
                        </svg>
                        <span>Average</span>
                    </button>
                    <button type="button" class="gm-star-btn" data-rating="4" data-label="Good" aria-label="4 stars - Good" title="Good">
                        <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true">
                            <path d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
                        </svg>
                        <span>Good</span>
                    </button>
                    <button type="button" class="gm-star-btn" data-rating="5" data-label="Excellent" aria-label="5 stars - Excellent" title="Excellent">
                        <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true">
                            <path d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
                        </svg>
                        <span>Excellent</span>
                    </button>
                </div>
                <p class="gm-exit-feedback-thanks" id="exit-feedback-thanks" hidden>Thank you for your feedback!</p>
            </section>
        </main>
    </div>

    <div id="toast-container" class="gm-toast-container" aria-live="polite"></div>

    <script src="assets/js/settings.js"></script>
    <script src="assets/js/signaling.js"></script>
    <script src="assets/js/webrtc.js"></script>
    <script src="assets/js/app.js"></script>
</body>
</html>
