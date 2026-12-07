<?php
declare(strict_types=1);
?><!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Google Meet</title>
    <link rel="stylesheet" href="assets/css/style.css">
</head>
<body class="gm-body gm-home-body" id="home-page">
    <!-- Top Navigation Bar -->
    <header class="gm-home-header">
        <a href="index.php" class="gm-brand" aria-label="Google Meet Home">
            <span class="gm-brand-logo" aria-hidden="true">
                <svg viewBox="0 0 48 48" width="34" height="34">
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

        <div class="gm-home-nav-right">
            <div class="gm-datetime" id="home-datetime" aria-live="off"></div>

            <!-- Help & Support Menu -->
            <div class="gm-dropdown-wrap">
                <button type="button" class="gm-icon-btn" id="help-menu-btn" aria-label="Help and support" aria-expanded="false" title="Support">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4z"/>
                    </svg>
                </button>
                <div class="gm-dropdown-menu" id="help-dropdown" hidden>
                    <button type="button" class="gm-dropdown-item" id="help-shortcuts-btn">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                            <path d="M20 5H4c-1.1 0-1.99.9-1.99 2L2 17c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm-9 3h2v2h-2V8zm0 3h2v2h-2v-2zM8 8h2v2H8V8zm0 3h2v2H8v-2zm-1 2H5v-2h2v2zm0-3H5V8h2v2zm9 7H8v-2h8v2zm0-4h-2v-2h2v2zm0-3h-2V8h2v2zm3 3h-2v-2h2v2zm0-3h-2V8h2v2z"/>
                        </svg>
                        <span>Keyboard shortcuts</span>
                    </button>
                    <button type="button" class="gm-dropdown-item" id="help-feedback-btn">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                            <path d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-7 12h-2v-2h2v2zm0-4h-2V6h2v4z"/>
                        </svg>
                        <span>Report feedback</span>
                    </button>
                </div>
            </div>

            <!-- Settings Button -->
            <button type="button" class="gm-icon-btn" id="home-settings-btn" aria-label="Settings" title="Settings">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                    <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/>
                </svg>
            </button>

            <!-- User Profile Dropdown -->
            <div class="gm-dropdown-wrap">
                <button type="button" class="gm-profile-btn" id="profile-menu-btn" aria-label="User profile" aria-expanded="false" title="Profile">
                    <span class="gm-avatar-initial" id="header-avatar-initial">G</span>
                </button>
                <div class="gm-dropdown-menu gm-profile-dropdown" id="profile-dropdown" hidden>
                    <div class="gm-profile-summary">
                        <div class="gm-avatar-initial gm-avatar-lg" id="dropdown-avatar-initial">G</div>
                        <div class="gm-profile-meta">
                            <div class="gm-profile-name" id="dropdown-display-name">Google User</div>
                            <div class="gm-profile-subtitle">Local participant profile</div>
                        </div>
                    </div>
                    <div class="gm-profile-edit">
                        <label for="profile-name-input" class="gm-setting-label">Display name</label>
                        <input type="text" id="profile-name-input" class="gm-input" maxlength="60" placeholder="Enter your name">
                        <div class="gm-profile-actions">
                            <button type="button" class="gm-btn gm-btn-primary gm-btn-sm" id="profile-save-btn">Save Name</button>
                            <span class="gm-inline-saved" id="profile-saved-msg" hidden>Saved</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </header>

    <!-- Main Hero Section -->
    <main class="gm-home-main">
        <section class="gm-hero-left">
            <h1 class="gm-hero-title">Video calls and meetings for everyone</h1>
            <p class="gm-hero-subtitle">Connect, collaborate, and celebrate from anywhere with Google Meet.</p>

            <div class="gm-hero-actions">
                <div class="gm-dropdown-wrap">
                    <button type="button" class="gm-btn gm-btn-primary gm-btn-lg" id="new-meeting-btn" aria-expanded="false">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                            <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4zM14 13h-3v3H9v-3H6v-2h3V8h2v3h3v2z"/>
                        </svg>
                        <span>New meeting</span>
                    </button>
                    <div class="gm-dropdown-menu gm-new-meeting-menu" id="new-meeting-dropdown" hidden>
                        <button type="button" class="gm-dropdown-item" id="create-later-btn">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                                <path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"/>
                            </svg>
                            <span>Create a meeting for later</span>
                        </button>
                        <button type="button" class="gm-dropdown-item" id="start-instant-btn">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                                <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/>
                            </svg>
                            <span>Start an instant meeting</span>
                        </button>
                    </div>
                </div>

                <form class="gm-join-form" id="home-join-form" novalidate>
                    <div class="gm-code-input-wrap">
                        <svg class="gm-input-icon" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                            <path d="M20 5H4c-1.1 0-1.99.9-1.99 2L2 17c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm-9 3h2v2h-2V8zm0 3h2v2h-2v-2zM8 8h2v2H8V8zm0 3h2v2H8v-2zm-1 2H5v-2h2v2zm0-3H5V8h2v2zm9 7H8v-2h8v2zm0-4h-2v-2h2v2zm0-3h-2V8h2v2zm3 3h-2v-2h2v2zm0-3h-2V8h2v2z"/>
                        </svg>
                        <input
                            type="text"
                            id="meeting-code-input"
                            class="gm-input gm-join-input"
                            placeholder="Enter a code or link"
                            autocomplete="off"
                            spellcheck="false"
                            aria-label="Enter a meeting code or link"
                        >
                    </div>
                    <button type="submit" class="gm-btn gm-btn-text" id="home-join-btn" disabled>Join</button>
                </form>
            </div>

            <div class="gm-form-error" id="home-join-error" role="alert" hidden></div>
            <div class="gm-hero-divider"></div>
            <p class="gm-hero-footnote">Real-time peer-to-peer WebRTC video &amp; audio conferencing.</p>
        </section>

        <!-- Promotional Carousel -->
        <section class="gm-hero-right" aria-label="Meet features carousel">
            <div class="gm-carousel" id="home-carousel">
                <button type="button" class="gm-carousel-nav gm-carousel-prev" id="carousel-prev-btn" aria-label="Previous slide">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"/>
                    </svg>
                </button>

                <div class="gm-carousel-viewport">
                    <div class="gm-carousel-track" id="carousel-track">
                        <article class="gm-carousel-slide">
                            <div class="gm-carousel-art">
                                <svg viewBox="0 0 240 240" width="220" height="220" aria-hidden="true">
                                    <circle cx="120" cy="120" r="105" fill="#2d333b"/>
                                    <circle cx="120" cy="120" r="82" fill="#1e293b"/>
                                    <rect x="64" y="84" width="112" height="72" rx="12" fill="#3c4043" stroke="#8ab4f8" stroke-width="2"/>
                                    <circle cx="96" cy="116" r="14" fill="#8ab4f8"/>
                                    <path d="M74 148c0-11 10-18 22-18s22 7 22 18" fill="#8ab4f8" opacity="0.85"/>
                                    <circle cx="148" cy="114" r="12" fill="#34a853"/>
                                    <path d="M130 148c0-9 8-15 18-15s18 6 18 15" fill="#34a853" opacity="0.85"/>
                                    <rect x="92" y="166" width="56" height="20" rx="10" fill="#1a73e8"/>
                                    <path d="M110 176h20" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
                                </svg>
                            </div>
                            <h2 class="gm-carousel-heading">Get a link you can share</h2>
                            <p class="gm-carousel-desc">Click <strong>New meeting</strong> to get a link you can send to people you want to meet with.</p>
                        </article>

                        <article class="gm-carousel-slide">
                            <div class="gm-carousel-art">
                                <svg viewBox="0 0 240 240" width="220" height="220" aria-hidden="true">
                                    <circle cx="120" cy="120" r="105" fill="#2d333b"/>
                                    <rect x="58" y="68" width="124" height="104" rx="14" fill="#303134" stroke="#5f6368" stroke-width="2"/>
                                    <rect x="58" y="68" width="124" height="28" rx="14" fill="#1a73e8"/>
                                    <rect x="74" y="110" width="26" height="22" rx="4" fill="#8ab4f8" opacity="0.8"/>
                                    <rect x="107" y="110" width="26" height="22" rx="4" fill="#34a853" opacity="0.8"/>
                                    <rect x="140" y="110" width="26" height="22" rx="4" fill="#fbbc04" opacity="0.8"/>
                                    <rect x="74" y="140" width="92" height="14" rx="7" fill="#5f6368"/>
                                </svg>
                            </div>
                            <h2 class="gm-carousel-heading">Plan ahead</h2>
                            <p class="gm-carousel-desc">Create a meeting for later, save your code, and rejoin anytime from your browser.</p>
                        </article>

                        <article class="gm-carousel-slide">
                            <div class="gm-carousel-art">
                                <svg viewBox="0 0 240 240" width="220" height="220" aria-hidden="true">
                                    <circle cx="120" cy="120" r="105" fill="#2d333b"/>
                                    <path d="M120 48l56 24v44c0 37-24 69-56 80-32-11-56-43-56-80V72l56-24z" fill="#303134" stroke="#34a853" stroke-width="3"/>
                                    <path d="M98 122l15 15 30-32" fill="none" stroke="#81c995" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                            </div>
                            <h2 class="gm-carousel-heading">Direct peer-to-peer calls</h2>
                            <p class="gm-carousel-desc">Share video, audio, screens, live captions, and in-call messages directly with participants.</p>
                        </article>
                    </div>
                </div>

                <button type="button" class="gm-carousel-nav gm-carousel-next" id="carousel-next-btn" aria-label="Next slide">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/>
                    </svg>
                </button>
            </div>

            <div class="gm-carousel-dots" id="carousel-dots" role="tablist" aria-label="Carousel slides">
                <button type="button" class="gm-carousel-dot active" data-slide="0" aria-label="Slide 1"></button>
                <button type="button" class="gm-carousel-dot" data-slide="1" aria-label="Slide 2"></button>
                <button type="button" class="gm-carousel-dot" data-slide="2" aria-label="Slide 3"></button>
            </div>
        </section>
    </main>

    <!-- Create Meeting For Later Modal -->
    <div id="later-meeting-modal" class="gm-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="later-modal-title" hidden>
        <div class="gm-modal gm-compact-modal">
            <div class="gm-modal-header">
                <h2 id="later-modal-title">Here's your joining info</h2>
                <button type="button" class="gm-icon-btn" id="later-modal-close-btn" aria-label="Close">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                    </svg>
                </button>
            </div>
            <div class="gm-modal-body">
                <p class="gm-modal-desc">Send this to people you want to meet with. Be sure to save it so you can use it later, too.</p>
                <div class="gm-copy-box">
                    <span class="gm-copy-link-text" id="later-meeting-link"></span>
                    <button type="button" class="gm-icon-btn" id="later-copy-btn" aria-label="Copy meeting link" title="Copy link">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                            <path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/>
                        </svg>
                    </button>
                </div>
                <div class="gm-modal-footer-actions">
                    <span class="gm-copy-feedback" id="later-copy-feedback" hidden>Link copied to clipboard</span>
                    <button type="button" class="gm-btn gm-btn-primary" id="later-close-action-btn">Close</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Help: Keyboard Shortcuts Modal -->
    <div id="shortcuts-modal" class="gm-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="shortcuts-modal-title" hidden>
        <div class="gm-modal gm-compact-modal">
            <div class="gm-modal-header">
                <h2 id="shortcuts-modal-title">Keyboard shortcuts</h2>
                <button type="button" class="gm-icon-btn" id="shortcuts-close-btn" aria-label="Close">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                    </svg>
                </button>
            </div>
            <div class="gm-modal-body">
                <div class="gm-shortcuts-list">
                    <div class="gm-shortcut-item">
                        <span>Turn microphone on or off</span>
                        <kbd>Ctrl + D</kbd>
                    </div>
                    <div class="gm-shortcut-item">
                        <span>Turn camera on or off</span>
                        <kbd>Ctrl + E</kbd>
                    </div>
                    <div class="gm-shortcut-item">
                        <span>Turn live captions on or off</span>
                        <kbd>C</kbd>
                    </div>
                    <div class="gm-shortcut-item">
                        <span>Close open modal or drawer</span>
                        <kbd>Esc</kbd>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- Help: Report Feedback Modal -->
    <div id="feedback-modal" class="gm-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="feedback-modal-title" hidden>
        <div class="gm-modal gm-compact-modal">
            <div class="gm-modal-header">
                <h2 id="feedback-modal-title">Send feedback</h2>
                <button type="button" class="gm-icon-btn" id="feedback-close-btn" aria-label="Close">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                        <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                    </svg>
                </button>
            </div>
            <div class="gm-modal-body">
                <form id="home-feedback-form">
                    <label for="home-feedback-text" class="gm-setting-label">Describe your issue or suggestion</label>
                    <textarea id="home-feedback-text" class="gm-textarea" rows="4" placeholder="Tell us about your experience..." required></textarea>
                    <div class="gm-modal-footer-actions">
                        <span class="gm-copy-feedback" id="home-feedback-sent" hidden>Thank you for your feedback!</span>
                        <button type="submit" class="gm-btn gm-btn-primary" id="home-feedback-submit-btn">Send</button>
                    </div>
                </form>
            </div>
        </div>
    </div>

    <div id="toast-container" class="gm-toast-container" aria-live="polite"></div>

    <script src="assets/js/settings.js"></script>
    <script src="assets/js/app.js"></script>
</body>
</html>
