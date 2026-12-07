/**
 * Google Meet Clone - Main Application Controller
 * Handles Home Page (index.php) and Meeting Lobby / Conference / Exit (room.php).
 */
(() => {
    'use strict';

    const DISPLAY_NAME_KEY = 'google_meet_display_name';
    const DEFAULT_DISPLAY_NAME = 'Google User';

    const AVATAR_COLORS = [
        '#1a73e8', '#d93025', '#188038', '#f29900',
        '#9334e6', '#00897b', '#e52592', '#3949ab',
    ];

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getStoredName() {
        const saved = localStorage.getItem(DISPLAY_NAME_KEY);
        return saved && saved.trim() ? saved.trim() : DEFAULT_DISPLAY_NAME;
    }

    function setStoredName(name) {
        const clean = (name || '').trim().slice(0, 60) || DEFAULT_DISPLAY_NAME;
        localStorage.setItem(DISPLAY_NAME_KEY, clean);
        return clean;
    }

    function getInitial(name) {
        const clean = (name || DEFAULT_DISPLAY_NAME).trim();
        return clean ? clean.charAt(0).toUpperCase() : 'G';
    }

    function getAvatarColor(seed) {
        const str = String(seed || 'G');
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            hash = str.charCodeAt(i) + ((hash << 5) - hash);
        }
        return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
    }

    function showToast(message, duration = 2800) {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = 'gm-toast';
        toast.textContent = message;
        container.appendChild(toast);
        requestAnimationFrame(() => toast.classList.add('visible'));

        setTimeout(() => {
            toast.classList.remove('visible');
            setTimeout(() => toast.remove(), 250);
        }, duration);
    }

    async function copyToClipboard(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch (_) {}
        }
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        let ok = false;
        try {
            ok = document.execCommand('copy');
        } catch (_) {}
        temp.remove();
        return ok;
    }

    function formatTimeShort(date = new Date()) {
        return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }

    function formatHomeDateTime(date = new Date()) {
        const timePart = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        const datePart = date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
        return `${timePart} • ${datePart}`;
    }

    function generatePeerId() {
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            return 'p_' + window.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
        }
        return 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    }

    function playNotificationChime() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        try {
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(660, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
            gain.gain.setValueAtTime(0.08, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.23);
            setTimeout(() => ctx.close().catch(() => {}), 350);
        } catch (_) {}
    }

    /* =====================================================================
     * HOME PAGE CONTROLLER (index.php)
     * ===================================================================== */
    function initHomePage() {
        const datetimeEl = document.getElementById('home-datetime');
        const updateClock = () => {
            if (datetimeEl) datetimeEl.textContent = formatHomeDateTime();
        };
        updateClock();
        setInterval(updateClock, 15000);

        const settingsModal = new MeetSettingsModal();

        // Profile Dropdown
        const profileBtn = document.getElementById('profile-menu-btn');
        const profileDropdown = document.getElementById('profile-dropdown');
        const headerInitial = document.getElementById('header-avatar-initial');
        const dropdownInitial = document.getElementById('dropdown-avatar-initial');
        const dropdownName = document.getElementById('dropdown-display-name');
        const profileInput = document.getElementById('profile-name-input');
        const profileSaveBtn = document.getElementById('profile-save-btn');
        const profileSavedMsg = document.getElementById('profile-saved-msg');

        const syncProfileUI = (name) => {
            const initial = getInitial(name);
            const color = getAvatarColor(name);
            if (headerInitial) {
                headerInitial.textContent = initial;
                headerInitial.style.backgroundColor = color;
            }
            if (dropdownInitial) {
                dropdownInitial.textContent = initial;
                dropdownInitial.style.backgroundColor = color;
            }
            if (dropdownName) dropdownName.textContent = name;
            if (profileInput) profileInput.value = name;
        };

        syncProfileUI(getStoredName());

        profileSaveBtn?.addEventListener('click', () => {
            const updated = setStoredName(profileInput?.value || '');
            syncProfileUI(updated);
            if (profileSavedMsg) {
                profileSavedMsg.hidden = false;
                setTimeout(() => { profileSavedMsg.hidden = true; }, 2000);
            }
        });

        profileInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                profileSaveBtn?.click();
            }
        });

        // Dropdown Toggles
        const helpBtn = document.getElementById('help-menu-btn');
        const helpDropdown = document.getElementById('help-dropdown');
        const newMeetingBtn = document.getElementById('new-meeting-btn');
        const newMeetingDropdown = document.getElementById('new-meeting-dropdown');

        const closeAllDropdowns = () => {
            [
                [profileBtn, profileDropdown],
                [helpBtn, helpDropdown],
                [newMeetingBtn, newMeetingDropdown],
            ].forEach(([btn, menu]) => {
                if (menu) menu.hidden = true;
                if (btn) btn.setAttribute('aria-expanded', 'false');
            });
        };

        const toggleDropdown = (btn, menu) => {
            const wasHidden = menu.hidden;
            closeAllDropdowns();
            if (wasHidden) {
                menu.hidden = false;
                btn.setAttribute('aria-expanded', 'true');
            }
        };

        profileBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleDropdown(profileBtn, profileDropdown);
        });

        helpBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleDropdown(helpBtn, helpDropdown);
        });

        newMeetingBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleDropdown(newMeetingBtn, newMeetingDropdown);
        });

        document.addEventListener('click', (e) => {
            if (!e.target.closest('.gm-dropdown-wrap')) {
                closeAllDropdowns();
            }
        });

        // Settings button
        document.getElementById('home-settings-btn')?.addEventListener('click', () => {
            closeAllDropdowns();
            settingsModal.open('audio');
        });

        // Help -> Keyboard shortcuts & Feedback modals
        const shortcutsModal = document.getElementById('shortcuts-modal');
        const feedbackModal = document.getElementById('feedback-modal');
        const laterModal = document.getElementById('later-meeting-modal');

        document.getElementById('help-shortcuts-btn')?.addEventListener('click', () => {
            closeAllDropdowns();
            if (shortcutsModal) shortcutsModal.hidden = false;
        });

        document.getElementById('shortcuts-close-btn')?.addEventListener('click', () => {
            if (shortcutsModal) shortcutsModal.hidden = true;
        });

        document.getElementById('help-feedback-btn')?.addEventListener('click', () => {
            closeAllDropdowns();
            if (feedbackModal) {
                const sentEl = document.getElementById('home-feedback-sent');
                const textEl = document.getElementById('home-feedback-text');
                if (sentEl) sentEl.hidden = true;
                if (textEl) textEl.value = '';
                feedbackModal.hidden = false;
            }
        });

        document.getElementById('feedback-close-btn')?.addEventListener('click', () => {
            if (feedbackModal) feedbackModal.hidden = true;
        });

        document.getElementById('home-feedback-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const textEl = document.getElementById('home-feedback-text');
            const sentEl = document.getElementById('home-feedback-sent');
            if (!textEl?.value.trim()) return;
            if (sentEl) sentEl.hidden = false;
            textEl.value = '';
            setTimeout(() => {
                if (feedbackModal) feedbackModal.hidden = true;
            }, 1300);
        });

        // Create a meeting for later & Start instant meeting
        const laterLinkEl = document.getElementById('later-meeting-link');
        const laterCopyBtn = document.getElementById('later-copy-btn');
        const laterCopyFeedback = document.getElementById('later-copy-feedback');

        const closeLaterModal = () => {
            if (laterModal) laterModal.hidden = true;
            if (laterCopyFeedback) laterCopyFeedback.hidden = true;
        };

        document.getElementById('later-modal-close-btn')?.addEventListener('click', closeLaterModal);
        document.getElementById('later-close-action-btn')?.addEventListener('click', closeLaterModal);

        laterCopyBtn?.addEventListener('click', async () => {
            const url = laterLinkEl?.textContent || '';
            if (!url) return;
            const ok = await copyToClipboard(url);
            if (ok && laterCopyFeedback) {
                laterCopyFeedback.hidden = false;
                setTimeout(() => { laterCopyFeedback.hidden = true; }, 2200);
            }
        });

        async function createMeetingRoom() {
            const res = await fetch('api/room.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'create' }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Failed to create meeting.');
            }
            return data;
        }

        document.getElementById('create-later-btn')?.addEventListener('click', async () => {
            closeAllDropdowns();
            try {
                const data = await createMeetingRoom();
                const fullUrl = data.roomUrl || new URL(data.url, window.location.href).href;
                if (laterLinkEl) laterLinkEl.textContent = fullUrl;
                if (laterCopyFeedback) laterCopyFeedback.hidden = true;
                if (laterModal) laterModal.hidden = false;
            } catch (err) {
                showToast(err.message || 'Unable to create meeting.');
            }
        });

        document.getElementById('start-instant-btn')?.addEventListener('click', async () => {
            closeAllDropdowns();
            try {
                const data = await createMeetingRoom();
                window.location.href = data.url || `room.php?code=${encodeURIComponent(data.code)}`;
            } catch (err) {
                showToast(err.message || 'Unable to start meeting.');
            }
        });

        // Overlay click closes modals
        [shortcutsModal, feedbackModal, laterModal].forEach((modal) => {
            modal?.addEventListener('click', (e) => {
                if (e.target === modal) modal.hidden = true;
            });
        });

        // Join Meeting Input (auto-formats xxx-xxxx-xxx unless URL is entered)
        const joinForm = document.getElementById('home-join-form');
        const codeInput = document.getElementById('meeting-code-input');
        const joinBtn = document.getElementById('home-join-btn');
        const joinError = document.getElementById('home-join-error');

        codeInput?.addEventListener('input', (e) => {
            const raw = codeInput.value;
            if (joinError) joinError.hidden = true;

            const isLikelyUrl = /https?:|room\.php|code=|\/|\./i.test(raw);
            if (!isLikelyUrl && e.inputType !== 'deleteContentBackward') {
                const alnum = raw.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10);
                let formatted = alnum;
                if (alnum.length > 7) {
                    formatted = `${alnum.slice(0, 3)}-${alnum.slice(3, 7)}-${alnum.slice(7)}`;
                } else if (alnum.length > 3) {
                    formatted = `${alnum.slice(0, 3)}-${alnum.slice(3)}`;
                }
                if (codeInput.value !== formatted) {
                    codeInput.value = formatted;
                }
            }

            if (joinBtn) {
                joinBtn.disabled = codeInput.value.trim().length === 0;
            }
        });

        joinForm?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const value = codeInput?.value.trim() || '';
            if (!value) return;

            if (joinBtn) joinBtn.disabled = true;
            if (joinError) joinError.hidden = true;

            try {
                const res = await fetch('api/room.php', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'validate', code: value }),
                });
                const data = await res.json();
                if (!res.ok || !data.valid) {
                    throw new Error(data.error || 'Meeting code is invalid.');
                }
                window.location.href = data.url || `room.php?code=${encodeURIComponent(data.code)}`;
            } catch (err) {
                if (joinError) {
                    joinError.textContent = err.message || 'Please enter a valid meeting code or link.';
                    joinError.hidden = false;
                }
                if (joinBtn) joinBtn.disabled = false;
            }
        });

        // Promotional Carousel
        const carousel = document.getElementById('home-carousel');
        const track = document.getElementById('carousel-track');
        const dots = Array.from(document.querySelectorAll('.gm-carousel-dot'));
        const prevBtn = document.getElementById('carousel-prev-btn');
        const nextBtn = document.getElementById('carousel-next-btn');
        const totalSlides = dots.length;
        let currentSlide = 0;
        let carouselTimer = null;

        const goToSlide = (idx) => {
            currentSlide = (idx + totalSlides) % totalSlides;
            if (track) {
                track.style.transform = `translateX(-${currentSlide * 100}%)`;
            }
            dots.forEach((dot, i) => dot.classList.toggle('active', i === currentSlide));
        };

        const startCarouselAuto = () => {
            stopCarouselAuto();
            carouselTimer = setInterval(() => goToSlide(currentSlide + 1), 5000);
        };

        const stopCarouselAuto = () => {
            if (carouselTimer) {
                clearInterval(carouselTimer);
                carouselTimer = null;
            }
        };

        prevBtn?.addEventListener('click', () => goToSlide(currentSlide - 1));
        nextBtn?.addEventListener('click', () => goToSlide(currentSlide + 1));
        dots.forEach((dot) => {
            dot.addEventListener('click', () => {
                const idx = Number(dot.getAttribute('data-slide') || 0);
                goToSlide(idx);
            });
        });

        carousel?.addEventListener('mouseenter', stopCarouselAuto);
        carousel?.addEventListener('mouseleave', startCarouselAuto);
        startCarouselAuto();

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeAllDropdowns();
                if (shortcutsModal) shortcutsModal.hidden = true;
                if (feedbackModal) feedbackModal.hidden = true;
                if (laterModal) laterModal.hidden = true;
                settingsModal.close();
            }
        });
    }

    /* =====================================================================
     * ROOM PAGE CONTROLLER (room.php: Lobby, Active Call, Exit Screen)
     * ===================================================================== */
    function initRoomPage() {
        const roomBody = document.getElementById('room-page');
        const meetingCode = roomBody?.getAttribute('data-meeting-code') || '';
        const localPeerId = generatePeerId();

        // Views
        const lobbyView = document.getElementById('lobby-view');
        const meetingView = document.getElementById('meeting-view');
        const exitView = document.getElementById('exit-view');

        // State
        let currentPhase = 'lobby'; // 'lobby' | 'meeting' | 'exit'
        let displayName = getStoredName();
        let lobbyStream = new MediaStream();
        let lobbyMicTrack = null;
        let lobbyCamTrack = null;
        let audioEnabled = true;
        let videoEnabled = true;
        let handRaised = false;
        let captionsEnabled = false;
        let pinnedPeerId = null;
        let activeSpeakerId = null;

        let signaling = null;
        let webrtc = null;
        let participantsMap = new Map();
        let remoteStreamsMap = new Map();

        // Chat state
        let openDrawer = null; // 'info' | 'people' | 'chat' | null
        let unreadChatCount = 0;

        // Recording state
        let mediaRecorder = null;
        let recordedChunks = [];
        let recTimerInterval = null;
        let recStartTime = 0;

        // Speech Recognition state
        let recognition = null;
        let captionHideTimer = null;
        let lastCaptionBroadcastAt = 0;
        let activeCaptionsMap = new Map();

        // Exit countdown
        let exitCountdownTimer = null;

        // Settings Modal
        const settingsModal = new MeetSettingsModal({
            onDeviceChange: async ({ audioInputId, audioOutputId, videoInputId, changedKey }) => {
                if (currentPhase === 'lobby') {
                    if (changedKey === 'videoInput' && videoEnabled) {
                        await restartLobbyVideo(videoInputId);
                    } else if (changedKey === 'audioInput' && audioEnabled) {
                        await restartLobbyAudio(audioInputId);
                    }
                } else if (currentPhase === 'meeting' && webrtc) {
                    if (changedKey === 'audioInput') {
                        await webrtc.switchAudioDevice(audioInputId);
                    } else if (changedKey === 'videoInput') {
                        await webrtc.switchVideoDevice(videoInputId);
                    } else if (changedKey === 'audioOutput') {
                        applyAudioOutputToRemoteVideos(audioOutputId);
                    }
                }
            },
        });

        /* ------------------ LOBBY LOGIC ------------------ */
        const lobbyVideo = document.getElementById('lobby-video');
        const lobbyCamOffOverlay = document.getElementById('lobby-camera-off');
        const lobbyCamStatusText = document.getElementById('lobby-camera-status-text');
        const lobbyPreviewInitial = document.getElementById('lobby-preview-initial');
        const lobbyHeaderInitial = document.getElementById('lobby-header-initial');
        const lobbyHeaderName = document.getElementById('lobby-header-name');
        const lobbyNameInput = document.getElementById('lobby-name-input');
        const lobbyMicBtn = document.getElementById('lobby-mic-btn');
        const lobbyCamBtn = document.getElementById('lobby-cam-btn');
        const lobbyMicPill = document.getElementById('lobby-mic-status-pill');
        const lobbyMicStatusText = document.getElementById('lobby-mic-status-text');
        const lobbyJoinBtn = document.getElementById('lobby-join-btn');
        const lobbyPresentBtn = document.getElementById('lobby-present-btn');

        const syncLobbyNameUI = (name) => {
            const initial = getInitial(name);
            const color = getAvatarColor(name);
            if (lobbyHeaderInitial) {
                lobbyHeaderInitial.textContent = initial;
                lobbyHeaderInitial.style.backgroundColor = color;
            }
            if (lobbyPreviewInitial) {
                lobbyPreviewInitial.textContent = initial;
                lobbyPreviewInitial.style.backgroundColor = color;
            }
            if (lobbyHeaderName) lobbyHeaderName.textContent = name;
        };

        if (lobbyNameInput) lobbyNameInput.value = displayName;
        syncLobbyNameUI(displayName);

        lobbyNameInput?.addEventListener('input', () => {
            const val = lobbyNameInput.value.trim() || DEFAULT_DISPLAY_NAME;
            displayName = val;
            syncLobbyNameUI(displayName);
        });

        function updateToggleButtonIcons(btn, isOn) {
            if (!btn) return;
            btn.classList.toggle('active', isOn);
            btn.classList.toggle('muted', !isOn);
            const onIcon = btn.querySelector('.icon-on');
            const offIcon = btn.querySelector('.icon-off');
            if (onIcon) onIcon.hidden = !isOn;
            if (offIcon) offIcon.hidden = isOn;
        }

        function updateLobbyMediaUI() {
            updateToggleButtonIcons(lobbyMicBtn, audioEnabled);
            updateToggleButtonIcons(lobbyCamBtn, videoEnabled);

            if (lobbyMicBtn) {
                lobbyMicBtn.setAttribute('aria-label', audioEnabled ? 'Turn off microphone' : 'Turn on microphone');
                lobbyMicBtn.title = audioEnabled ? 'Turn off microphone (Ctrl + D)' : 'Turn on microphone (Ctrl + D)';
            }
            if (lobbyCamBtn) {
                lobbyCamBtn.setAttribute('aria-label', videoEnabled ? 'Turn off camera' : 'Turn on camera');
                lobbyCamBtn.title = videoEnabled ? 'Turn off camera (Ctrl + E)' : 'Turn on camera (Ctrl + E)';
            }

            if (lobbyMicPill) lobbyMicPill.classList.toggle('muted', !audioEnabled);
            if (lobbyMicStatusText) {
                lobbyMicStatusText.textContent = audioEnabled ? 'Microphone is on' : 'Microphone is muted';
            }

            const hasLiveVideo = videoEnabled && lobbyCamTrack && lobbyCamTrack.readyState === 'live';
            if (lobbyVideo) {
                lobbyVideo.hidden = !hasLiveVideo;
            }
            if (lobbyCamOffOverlay) {
                lobbyCamOffOverlay.hidden = hasLiveVideo;
            }
        }

        async function restartLobbyAudio(deviceId) {
            if (lobbyMicTrack) {
                lobbyMicTrack.stop();
                lobbyStream.removeTrack(lobbyMicTrack);
                lobbyMicTrack = null;
            }
            if (!navigator.mediaDevices?.getUserMedia) return;
            try {
                const c = deviceId ? { deviceId: { exact: deviceId } } : true;
                const s = await navigator.mediaDevices.getUserMedia({ audio: c, video: false });
                lobbyMicTrack = s.getAudioTracks()[0] || null;
                if (lobbyMicTrack) {
                    lobbyMicTrack.enabled = audioEnabled;
                    lobbyStream.addTrack(lobbyMicTrack);
                }
            } catch (_) {
                audioEnabled = false;
            }
            updateLobbyMediaUI();
        }

        async function restartLobbyVideo(deviceId) {
            if (lobbyCamTrack) {
                lobbyCamTrack.stop();
                lobbyStream.removeTrack(lobbyCamTrack);
                lobbyCamTrack = null;
            }
            if (!navigator.mediaDevices?.getUserMedia) return;
            try {
                const c = deviceId
                    ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
                    : { width: { ideal: 1280 }, height: { ideal: 720 } };
                const s = await navigator.mediaDevices.getUserMedia({ video: c, audio: false });
                lobbyCamTrack = s.getVideoTracks()[0] || null;
                if (lobbyCamTrack) {
                    lobbyStream.addTrack(lobbyCamTrack);
                    if (lobbyVideo) lobbyVideo.srcObject = lobbyStream;
                }
            } catch (_) {
                videoEnabled = false;
                if (lobbyCamStatusText) lobbyCamStatusText.textContent = 'Camera unavailable';
            }
            updateLobbyMediaUI();
        }

        async function initLobbyPreview() {
            const devices = settingsModal.getSelectedDevices();
            if (!navigator.mediaDevices?.getUserMedia) {
                audioEnabled = false;
                videoEnabled = false;
                if (lobbyCamStatusText) lobbyCamStatusText.textContent = 'Camera requires HTTPS or localhost';
                updateLobbyMediaUI();
                return;
            }

            try {
                const constraints = {
                    audio: devices.audioInputId ? { deviceId: { exact: devices.audioInputId } } : true,
                    video: devices.videoInputId
                        ? { deviceId: { exact: devices.videoInputId }, width: { ideal: 1280 }, height: { ideal: 720 } }
                        : { width: { ideal: 1280 }, height: { ideal: 720 } },
                };
                const stream = await navigator.mediaDevices.getUserMedia(constraints);
                lobbyMicTrack = stream.getAudioTracks()[0] || null;
                lobbyCamTrack = stream.getVideoTracks()[0] || null;
                if (lobbyMicTrack) lobbyStream.addTrack(lobbyMicTrack);
                if (lobbyCamTrack) lobbyStream.addTrack(lobbyCamTrack);
                if (lobbyVideo) lobbyVideo.srcObject = lobbyStream;
            } catch (_) {
                // Try acquiring audio and video independently if combined failed
                await restartLobbyAudio(devices.audioInputId);
                await restartLobbyVideo(devices.videoInputId);
            }
            updateLobbyMediaUI();
        }

        async function toggleLobbyMic() {
            if (!audioEnabled) {
                audioEnabled = true;
                if (!lobbyMicTrack || lobbyMicTrack.readyState === 'ended') {
                    await restartLobbyAudio(settingsModal.getSelectedDevices().audioInputId);
                } else {
                    lobbyMicTrack.enabled = true;
                }
            } else {
                audioEnabled = false;
                if (lobbyMicTrack) lobbyMicTrack.enabled = false;
            }
            updateLobbyMediaUI();
        }

        async function toggleLobbyCam() {
            if (!videoEnabled) {
                videoEnabled = true;
                await restartLobbyVideo(settingsModal.getSelectedDevices().videoInputId);
            } else {
                videoEnabled = false;
                if (lobbyCamTrack) {
                    lobbyCamTrack.stop();
                    lobbyStream.removeTrack(lobbyCamTrack);
                    lobbyCamTrack = null;
                }
                updateLobbyMediaUI();
            }
        }

        lobbyMicBtn?.addEventListener('click', toggleLobbyMic);
        lobbyCamBtn?.addEventListener('click', toggleLobbyCam);

        document.getElementById('lobby-settings-btn')?.addEventListener('click', () => settingsModal.open('audio'));
        document.getElementById('lobby-preview-settings-btn')?.addEventListener('click', () => settingsModal.open('audio'));

        lobbyJoinBtn?.addEventListener('click', async () => {
            displayName = setStoredName(lobbyNameInput?.value || displayName);
            await enterMeeting(null);
        });

        lobbyPresentBtn?.addEventListener('click', async () => {
            if (!navigator.mediaDevices?.getDisplayMedia) {
                showToast('Screen sharing is not supported in this browser.');
                return;
            }
            try {
                const screenStream = await navigator.mediaDevices.getDisplayMedia({
                    video: { cursor: 'always' },
                    audio: false,
                });
                displayName = setStoredName(lobbyNameInput?.value || displayName);
                await enterMeeting(screenStream);
            } catch (err) {
                if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
                    showToast('Unable to start screen sharing.');
                }
            }
        });

        initLobbyPreview();

        /* ------------------ ACTIVE MEETING LOGIC ------------------ */
        const meetingClockEl = document.getElementById('meeting-clock');
        const videoGrid = document.getElementById('video-grid');
        const ctrlMicBtn = document.getElementById('ctrl-mic-btn');
        const ctrlCamBtn = document.getElementById('ctrl-cam-btn');
        const ctrlCaptionsBtn = document.getElementById('ctrl-captions-btn');
        const ctrlReactionsBtn = document.getElementById('ctrl-reactions-btn');
        const reactionsPopup = document.getElementById('reactions-popup');
        const reactionsLayer = document.getElementById('reactions-layer');
        const ctrlScreenBtn = document.getElementById('ctrl-screen-btn');
        const presentingBanner = document.getElementById('presenting-banner');
        const stopPresentingBannerBtn = document.getElementById('stop-presenting-banner-btn');
        const ctrlHandBtn = document.getElementById('ctrl-hand-btn');
        const ctrlRecordBtn = document.getElementById('ctrl-record-btn');
        const recIndicator = document.getElementById('rec-indicator');
        const recTimerEl = document.getElementById('rec-timer');
        const ctrlSettingsBtn = document.getElementById('ctrl-settings-btn');
        const ctrlLeaveBtn = document.getElementById('ctrl-leave-btn');

        // Drawers
        const drawerEl = document.getElementById('meeting-drawer');
        const drawerInfo = document.getElementById('drawer-info');
        const drawerPeople = document.getElementById('drawer-people');
        const drawerChat = document.getElementById('drawer-chat');
        const ctrlInfoBtn = document.getElementById('ctrl-info-btn');
        const ctrlPeopleBtn = document.getElementById('ctrl-people-btn');
        const ctrlChatBtn = document.getElementById('ctrl-chat-btn');
        const peopleBadge = document.getElementById('people-badge');
        const drawerPeopleCount = document.getElementById('drawer-people-count');
        const peopleSearchInput = document.getElementById('people-search-input');
        const peopleListEl = document.getElementById('people-list');
        const chatMessagesList = document.getElementById('chat-messages-list');
        const chatEmptyState = document.getElementById('chat-empty-state');
        const chatForm = document.getElementById('chat-form');
        const chatInput = document.getElementById('chat-input');
        const chatSendBtn = document.getElementById('chat-send-btn');
        const chatUnreadBadge = document.getElementById('chat-unread-badge');

        const updateMeetingClock = () => {
            if (meetingClockEl) meetingClockEl.textContent = formatTimeShort();
        };
        updateMeetingClock();
        setInterval(updateMeetingClock, 15000);

        const drawerMeetingUrl = document.getElementById('drawer-meeting-url');
        const cleanMeetingUrl = `${window.location.origin}${window.location.pathname}?code=${encodeURIComponent(meetingCode)}`;
        if (drawerMeetingUrl) drawerMeetingUrl.textContent = cleanMeetingUrl;

        async function enterMeeting(preAcquiredScreenStream = null) {
            currentPhase = 'meeting';
            if (lobbyView) lobbyView.hidden = true;
            if (meetingView) meetingView.hidden = false;
            if (exitView) exitView.hidden = true;

            // Detach lobby preview element before moving stream to WebRTC
            if (lobbyVideo) lobbyVideo.srcObject = null;

            const selectedDevices = settingsModal.getSelectedDevices();

            signaling = new MeetSignaling({
                code: meetingCode,
                peerId: localPeerId,
                name: displayName,
                pollInterval: 750,
                onParticipants: handleParticipantsUpdate,
                onSignal: (sig) => webrtc?.handleSignal(sig),
                onEvent: handleMeetingEvent,
                onError: (err) => console.warn('Signaling error:', err),
            });

            webrtc = new MeetWebRTC({
                localPeerId,
                signaling,
                audioInputId: selectedDevices.audioInputId,
                videoInputId: selectedDevices.videoInputId,
                onLocalStreamUpdated: () => renderVideoGrid(),
                onRemoteStream: (remoteId, stream) => {
                    remoteStreamsMap.set(remoteId, stream);
                    renderVideoGrid();
                },
                onRemoteStreamRemoved: (remoteId) => {
                    remoteStreamsMap.delete(remoteId);
                    if (pinnedPeerId === remoteId) pinnedPeerId = null;
                    renderVideoGrid();
                },
                onActiveSpeaker: (speakerId) => {
                    activeSpeakerId = speakerId;
                    updateActiveSpeakerHighlight();
                },
                onScreenShareEnded: () => {
                    updateScreenShareUI();
                    renderVideoGrid();
                },
            });

            await webrtc.initLocalMedia({
                audioEnabled,
                videoEnabled,
                audioInputId: selectedDevices.audioInputId,
                videoInputId: selectedDevices.videoInputId,
                initialStream: lobbyStream,
            });
            lobbyStream = new MediaStream();
            lobbyMicTrack = null;
            lobbyCamTrack = null;

            // Seed local participant immediately so grid shows local tile right away
            participantsMap.set(localPeerId, {
                id: localPeerId,
                name: displayName,
                audioEnabled,
                videoEnabled,
                screenSharing: Boolean(preAcquiredScreenStream),
                handRaised: false,
            });

            updateControlButtonsUI();
            renderVideoGrid();
            renderPeopleList();

            try {
                await signaling.join({
                    audioEnabled,
                    videoEnabled,
                    screenSharing: Boolean(preAcquiredScreenStream),
                    handRaised: false,
                });
                signaling.startPolling();
            } catch (err) {
                showToast(err.message || 'Failed to join meeting room.');
            }

            if (preAcquiredScreenStream) {
                try {
                    await webrtc.startScreenShare(preAcquiredScreenStream);
                    updateScreenShareUI();
                    renderVideoGrid();
                } catch (_) {}
            }

            window.addEventListener('beforeunload', handleBeforeUnload);
        }

        function handleBeforeUnload() {
            if (currentPhase === 'meeting' && signaling) {
                signaling.leave(true);
            }
        }

        function handleParticipantsUpdate(list) {
            const nextMap = new Map();
            const previousIds = new Set(participantsMap.keys());

            for (const p of list) {
                if (p.id === localPeerId) {
                    nextMap.set(localPeerId, {
                        ...p,
                        name: displayName,
                        audioEnabled,
                        videoEnabled,
                        screenSharing: Boolean(webrtc?.screenSharing),
                        handRaised,
                    });
                } else {
                    nextMap.set(p.id, p);
                }
            }

            // Ensure local peer stays in map
            if (!nextMap.has(localPeerId)) {
                nextMap.set(localPeerId, {
                    id: localPeerId,
                    name: displayName,
                    audioEnabled,
                    videoEnabled,
                    screenSharing: Boolean(webrtc?.screenSharing),
                    handRaised,
                });
            }

            // Detect joins/leaves
            for (const [id, p] of nextMap.entries()) {
                if (id !== localPeerId && !previousIds.has(id) && previousIds.size > 0) {
                    showToast(`${p.name} joined the meeting`);
                }
            }
            for (const id of previousIds) {
                if (id !== localPeerId && !nextMap.has(id)) {
                    const leftName = participantsMap.get(id)?.name || 'Participant';
                    showToast(`${leftName} left the meeting`);
                }
            }

            participantsMap = nextMap;
            webrtc?.syncPeers(list);
            renderVideoGrid();
            renderPeopleList();
        }

        function handleMeetingEvent(ev) {
            if (!ev || !ev.type) return;

            if (ev.type === 'chat') {
                const isLocal = ev.senderId === localPeerId;
                appendChatMessage({
                    senderName: ev.senderName || 'Participant',
                    message: ev.data?.message || '',
                    timestamp: ev.timestamp || Date.now(),
                    isLocal,
                });
                if (!isLocal) {
                    playNotificationChime();
                    if (openDrawer !== 'chat') {
                        unreadChatCount++;
                        updateUnreadBadge();
                    }
                }
            } else if (ev.type === 'reaction') {
                spawnFloatingReaction(ev.data?.emoji || '👍', ev.senderName || 'Participant');
            } else if (ev.type === 'caption') {
                if (ev.senderId !== localPeerId) {
                    displayCaptionLine(ev.senderId, ev.senderName || 'Participant', ev.data?.text || '');
                }
            } else if (ev.type === 'hand_raise') {
                const p = participantsMap.get(ev.senderId);
                if (p) {
                    p.handRaised = Boolean(ev.data?.raised);
                    renderVideoGrid();
                    renderPeopleList();
                }
            } else if (ev.type === 'screen_share') {
                const p = participantsMap.get(ev.senderId);
                if (p) {
                    p.screenSharing = Boolean(ev.data?.sharing);
                    renderVideoGrid();
                }
            }
        }

        function updateControlButtonsUI() {
            updateToggleButtonIcons(ctrlMicBtn, audioEnabled);
            updateToggleButtonIcons(ctrlCamBtn, videoEnabled);

            if (ctrlMicBtn) {
                ctrlMicBtn.title = audioEnabled ? 'Turn off microphone (Ctrl + D)' : 'Turn on microphone (Ctrl + D)';
            }
            if (ctrlCamBtn) {
                ctrlCamBtn.title = videoEnabled ? 'Turn off camera (Ctrl + E)' : 'Turn on camera (Ctrl + E)';
            }
            if (ctrlHandBtn) {
                ctrlHandBtn.classList.toggle('is-active-feature', handRaised);
                ctrlHandBtn.setAttribute('aria-pressed', String(handRaised));
                ctrlHandBtn.title = handRaised ? 'Lower hand' : 'Raise hand';
            }
            if (ctrlCaptionsBtn) {
                ctrlCaptionsBtn.classList.toggle('is-active-feature', captionsEnabled);
                ctrlCaptionsBtn.setAttribute('aria-pressed', String(captionsEnabled));
                ctrlCaptionsBtn.title = captionsEnabled ? 'Turn off captions (C)' : 'Turn on captions (C)';
            }
            updateScreenShareUI();
        }

        function updateScreenShareUI() {
            const sharing = Boolean(webrtc?.screenSharing);
            if (ctrlScreenBtn) {
                ctrlScreenBtn.classList.toggle('is-active-feature', sharing);
                ctrlScreenBtn.setAttribute('aria-pressed', String(sharing));
                ctrlScreenBtn.title = sharing ? 'Stop presenting' : 'Present now';
            }
            if (presentingBanner) {
                presentingBanner.hidden = !sharing;
            }
        }

        function applyAudioOutputToRemoteVideos(sinkId) {
            if (!videoGrid) return;
            videoGrid.querySelectorAll('video[data-remote="true"]').forEach((vid) => {
                if (typeof vid.setSinkId === 'function' && sinkId) {
                    vid.setSinkId(sinkId).catch(() => {});
                }
            });
        }

        function updateActiveSpeakerHighlight() {
            if (!videoGrid) return;
            videoGrid.querySelectorAll('.gm-video-tile').forEach((tile) => {
                const pid = tile.getAttribute('data-peer-id');
                tile.classList.toggle('active-speaker', Boolean(activeSpeakerId && pid === activeSpeakerId));
            });
        }

        function renderVideoGrid() {
            if (!videoGrid) return;
            const participants = Array.from(participantsMap.values());
            const total = participants.length || 1;
            const hasPinned = Boolean(pinnedPeerId && participantsMap.has(pinnedPeerId));
            if (!hasPinned) pinnedPeerId = null;

            videoGrid.setAttribute('data-count', String(total));
            videoGrid.classList.toggle('has-pinned', hasPinned);

            // Remove stale tiles
            const activeIds = new Set(participants.map((p) => p.id));
            Array.from(videoGrid.children).forEach((tile) => {
                const pid = tile.getAttribute('data-peer-id');
                if (!activeIds.has(pid)) {
                    tile.remove();
                }
            });

            const selectedOutputId = settingsModal.getSelectedDevices().audioOutputId;

            for (const p of participants) {
                const isLocal = p.id === localPeerId;
                const isPinned = pinnedPeerId === p.id;
                let tile = videoGrid.querySelector(`.gm-video-tile[data-peer-id="${CSS.escape(p.id)}"]`);

                if (!tile) {
                    tile = createVideoTileElement(p.id, isLocal);
                    videoGrid.appendChild(tile);
                }

                tile.classList.toggle('pinned', isPinned);
                tile.classList.toggle('unpinned-thumb', hasPinned && !isPinned);
                tile.classList.toggle('active-speaker', Boolean(activeSpeakerId && p.id === activeSpeakerId));

                const videoEl = tile.querySelector('video');
                const camOffEl = tile.querySelector('.gm-tile-cam-off');
                const avatarEl = tile.querySelector('.gm-tile-avatar');
                const nameEl = tile.querySelector('.gm-tile-name');
                const micBadgeEl = tile.querySelector('.gm-tile-mic-badge');
                const handBadgeEl = tile.querySelector('.gm-tile-hand-badge');
                const presentBadgeEl = tile.querySelector('.gm-tile-present-badge');
                const pinBtn = tile.querySelector('.gm-tile-pin-btn');
                const pipBtn = tile.querySelector('.gm-tile-pip-btn');

                if (avatarEl) {
                    avatarEl.textContent = getInitial(p.name);
                    avatarEl.style.backgroundColor = getAvatarColor(p.name);
                }
                if (nameEl) {
                    nameEl.textContent = isLocal ? `${p.name} (You)` : p.name;
                }
                if (micBadgeEl) {
                    micBadgeEl.hidden = Boolean(p.audioEnabled);
                }
                if (handBadgeEl) {
                    handBadgeEl.hidden = !Boolean(p.handRaised);
                }
                if (presentBadgeEl) {
                    presentBadgeEl.hidden = !Boolean(p.screenSharing);
                }
                if (pinBtn) {
                    pinBtn.classList.toggle('active', isPinned);
                    pinBtn.title = isPinned ? 'Unpin' : 'Pin to screen';
                    pinBtn.setAttribute('aria-label', isPinned ? 'Unpin video' : 'Pin video');
                }

                // Stream assignment
                const stream = isLocal ? webrtc?.getActiveDisplayStream() : remoteStreamsMap.get(p.id);
                const hasVideoTrack = Boolean(
                    stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
                );
                const showVideo = (isLocal ? (videoEnabled || webrtc?.screenSharing) : (p.videoEnabled || p.screenSharing)) && hasVideoTrack;

                if (videoEl) {
                    if (isLocal) {
                        videoEl.muted = true;
                        videoEl.classList.toggle('gm-mirror-video', !webrtc?.screenSharing);
                    } else {
                        videoEl.muted = false;
                        videoEl.classList.remove('gm-mirror-video');
                        videoEl.setAttribute('data-remote', 'true');
                        if (selectedOutputId && typeof videoEl.setSinkId === 'function') {
                            videoEl.setSinkId(selectedOutputId).catch(() => {});
                        }
                    }

                    if (stream) {
                        const currentTracks = videoEl.srcObject ? videoEl.srcObject.getTracks().map((t) => t.id).join(',') : '';
                        const nextTracks = stream.getTracks().map((t) => t.id).join(',');
                        if (currentTracks !== nextTracks) {
                            videoEl.srcObject = stream;
                        }
                        if (videoEl.paused) {
                            videoEl.play().catch(() => {});
                        }
                    }

                    videoEl.hidden = !showVideo;
                }

                if (camOffEl) {
                    camOffEl.hidden = showVideo;
                }
                if (pipBtn) {
                    pipBtn.disabled = !showVideo || !document.pictureInPictureEnabled;
                }
            }
        }

        function createVideoTileElement(peerId, isLocal) {
            const tile = document.createElement('div');
            tile.className = 'gm-video-tile';
            tile.setAttribute('data-peer-id', peerId);

            tile.innerHTML = `
                <video autoplay playsinline ${isLocal ? 'muted' : ''}></video>
                <div class="gm-tile-cam-off">
                    <div class="gm-avatar-initial gm-avatar-lg gm-tile-avatar">G</div>
                </div>
                <div class="gm-tile-hand-badge" hidden>
                    <span>✋</span>
                    <span>Hand raised</span>
                </div>
                <div class="gm-tile-actions">
                    <button type="button" class="gm-tile-action-btn gm-tile-pin-btn" title="Pin to screen" aria-label="Pin video">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                            <path d="M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z"/>
                        </svg>
                    </button>
                    <button type="button" class="gm-tile-action-btn gm-tile-pip-btn" title="Picture-in-Picture" aria-label="Picture-in-Picture">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                            <path d="M19 7h-8v6h8V7zm2-4H3c-1.1 0-2 .9-2 2v14c0 1.1.9 1.98 2 1.98h18c1.1 0 2-.88 2-1.98V5c0-1.1-.9-2-2-2zm0 16.01H3V4.98h18v14.03z"/>
                        </svg>
                    </button>
                    <button type="button" class="gm-tile-action-btn gm-tile-fs-btn" title="Fullscreen" aria-label="Fullscreen video">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                            <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/>
                        </svg>
                    </button>
                </div>
                <div class="gm-tile-footer">
                    <span class="gm-tile-present-badge" hidden>Presenting</span>
                    <span class="gm-tile-name"></span>
                    <span class="gm-tile-mic-badge" title="Microphone is off" hidden>
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                            <path d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3 3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z"/>
                        </svg>
                    </span>
                </div>
            `;

            const pinBtn = tile.querySelector('.gm-tile-pin-btn');
            const pipBtn = tile.querySelector('.gm-tile-pip-btn');
            const fsBtn = tile.querySelector('.gm-tile-fs-btn');
            const videoEl = tile.querySelector('video');

            pinBtn?.addEventListener('click', (e) => {
                e.stopPropagation();
                pinnedPeerId = pinnedPeerId === peerId ? null : peerId;
                renderVideoGrid();
            });

            pipBtn?.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (!videoEl || videoEl.hidden) return;
                try {
                    if (document.pictureInPictureElement === videoEl) {
                        await document.exitPictureInPicture();
                    } else {
                        await videoEl.requestPictureInPicture();
                    }
                } catch (_) {
                    showToast('Picture-in-Picture is not available for this video.');
                }
            });

            fsBtn?.addEventListener('click', async (e) => {
                e.stopPropagation();
                try {
                    if (document.fullscreenElement === tile) {
                        await document.exitFullscreen();
                    } else {
                        await tile.requestFullscreen();
                    }
                } catch (_) {
                    showToast('Fullscreen is not available.');
                }
            });

            return tile;
        }

        /* ------------------ IN-CALL CONTROLS ------------------ */
        async function toggleMeetingMic() {
            if (!webrtc) return;
            audioEnabled = await webrtc.setAudioEnabled(!audioEnabled);
            const local = participantsMap.get(localPeerId);
            if (local) local.audioEnabled = audioEnabled;
            updateControlButtonsUI();
            renderVideoGrid();
            renderPeopleList();
            signaling?.heartbeat();
        }

        async function toggleMeetingCam() {
            if (!webrtc) return;
            videoEnabled = await webrtc.setVideoEnabled(!videoEnabled);
            const local = participantsMap.get(localPeerId);
            if (local) local.videoEnabled = videoEnabled;
            updateControlButtonsUI();
            renderVideoGrid();
            signaling?.heartbeat();
        }

        ctrlMicBtn?.addEventListener('click', toggleMeetingMic);
        ctrlCamBtn?.addEventListener('click', toggleMeetingCam);

        // Raise Hand
        ctrlHandBtn?.addEventListener('click', () => {
            handRaised = !handRaised;
            const local = participantsMap.get(localPeerId);
            if (local) local.handRaised = handRaised;
            updateControlButtonsUI();
            renderVideoGrid();
            renderPeopleList();
            signaling?.sendHandRaise(handRaised);
        });

        // Screen Share
        async function toggleScreenShare() {
            if (!webrtc) return;
            if (webrtc.screenSharing) {
                await webrtc.stopScreenShare();
                const local = participantsMap.get(localPeerId);
                if (local) local.screenSharing = false;
                updateScreenShareUI();
                renderVideoGrid();
            } else {
                try {
                    await webrtc.startScreenShare();
                    const local = participantsMap.get(localPeerId);
                    if (local) local.screenSharing = true;
                    updateScreenShareUI();
                    renderVideoGrid();
                } catch (err) {
                    if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
                        showToast(err.message || 'Unable to start screen sharing.');
                    }
                }
            }
        }

        ctrlScreenBtn?.addEventListener('click', toggleScreenShare);
        stopPresentingBannerBtn?.addEventListener('click', () => {
            if (webrtc?.screenSharing) toggleScreenShare();
        });

        // Emoji Reactions
        ctrlReactionsBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!reactionsPopup) return;
            const willShow = reactionsPopup.hidden;
            reactionsPopup.hidden = !willShow;
            ctrlReactionsBtn.setAttribute('aria-expanded', String(willShow));
        });

        reactionsPopup?.querySelectorAll('.gm-reaction-option').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const emoji = btn.getAttribute('data-emoji') || '👍';
                const label = btn.getAttribute('data-label') || '';
                spawnFloatingReaction(emoji, displayName);
                signaling?.sendReaction(emoji, label);
                reactionsPopup.hidden = true;
                ctrlReactionsBtn?.setAttribute('aria-expanded', 'false');
            });
        });

        document.addEventListener('click', (e) => {
            if (reactionsPopup && !reactionsPopup.hidden && !e.target.closest('.gm-reactions-wrap')) {
                reactionsPopup.hidden = true;
                ctrlReactionsBtn?.setAttribute('aria-expanded', 'false');
            }
        });

        function spawnFloatingReaction(emoji, senderName) {
            if (!reactionsLayer) return;
            const bubble = document.createElement('div');
            bubble.className = 'gm-floating-reaction';
            const leftPct = 15 + Math.random() * 70;
            bubble.style.left = `${leftPct}%`;
            bubble.innerHTML = `
                <span class="gm-floating-emoji">${escapeHtml(emoji)}</span>
                <span class="gm-floating-sender">${escapeHtml(senderName)}</span>
            `;
            reactionsLayer.appendChild(bubble);
            setTimeout(() => bubble.remove(), 3000);
        }

        // Live Captions (SpeechRecognition API)
        const captionsOverlay = document.getElementById('captions-overlay');
        const captionsList = document.getElementById('captions-list');

        function displayCaptionLine(senderId, senderName, text) {
            const clean = (text || '').trim();
            if (!clean || !captionsOverlay || !captionsList) return;

            activeCaptionsMap.set(senderId, {
                senderName,
                text: clean,
                updatedAt: Date.now(),
            });

            renderCaptionsOverlay();

            clearTimeout(captionHideTimer);
            captionHideTimer = setTimeout(() => {
                const now = Date.now();
                for (const [id, entry] of activeCaptionsMap.entries()) {
                    if (now - entry.updatedAt >= 4500) {
                        activeCaptionsMap.delete(id);
                    }
                }
                renderCaptionsOverlay();
            }, 4600);
        }

        function renderCaptionsOverlay() {
            if (!captionsOverlay || !captionsList) return;
            if (!captionsEnabled && activeCaptionsMap.size === 0) {
                captionsOverlay.hidden = true;
                return;
            }
            if (activeCaptionsMap.size === 0) {
                captionsList.innerHTML = captionsEnabled
                    ? '<div class="gm-caption-line gm-caption-listening">Captions on — listening...</div>'
                    : '';
                captionsOverlay.hidden = !captionsEnabled;
                return;
            }

            captionsOverlay.hidden = false;
            captionsList.innerHTML = Array.from(activeCaptionsMap.values())
                .map((entry) => `
                    <div class="gm-caption-line">
                        <span class="gm-caption-speaker">${escapeHtml(entry.senderName)}:</span>
                        <span class="gm-caption-text">${escapeHtml(entry.text)}</span>
                    </div>
                `)
                .join('');
        }

        function toggleCaptions() {
            captionsEnabled = !captionsEnabled;
            updateControlButtonsUI();

            if (!captionsEnabled) {
                if (recognition) {
                    try { recognition.onend = null; recognition.stop(); } catch (_) {}
                    recognition = null;
                }
                activeCaptionsMap.delete(localPeerId);
                renderCaptionsOverlay();
                return;
            }

            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!SpeechRecognition) {
                showToast('Live speech recognition is not supported in this browser.');
                renderCaptionsOverlay();
                return;
            }

            recognition = new SpeechRecognition();
            recognition.continuous = true;
            recognition.interimResults = true;
            recognition.lang = navigator.language || 'en-US';

            recognition.onresult = (event) => {
                let transcript = '';
                let isFinal = false;
                for (let i = event.resultIndex; i < event.results.length; i++) {
                    transcript += event.results[i][0].transcript;
                    if (event.results[i].isFinal) isFinal = true;
                }
                const cleanText = transcript.trim();
                if (!cleanText) return;

                displayCaptionLine(localPeerId, displayName, cleanText);

                const now = Date.now();
                if (isFinal || (now - lastCaptionBroadcastAt > 900)) {
                    lastCaptionBroadcastAt = now;
                    signaling?.sendCaption(cleanText, isFinal);
                }
            };

            recognition.onerror = (err) => {
                if (err.error === 'not-allowed') {
                    showToast('Microphone permission is needed for live captions.');
                    captionsEnabled = false;
                    updateControlButtonsUI();
                }
            };

            recognition.onend = () => {
                if (captionsEnabled && currentPhase === 'meeting') {
                    try { recognition.start(); } catch (_) {}
                }
            };

            try {
                recognition.start();
                renderCaptionsOverlay();
            } catch (_) {
                showToast('Unable to start live captions.');
            }
        }

        ctrlCaptionsBtn?.addEventListener('click', toggleCaptions);

        // Meeting Recording (MediaRecorder API)
        function updateRecTimer() {
            if (!recTimerEl) return;
            const elapsedSec = Math.floor((Date.now() - recStartTime) / 1000);
            const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
            const secs = String(elapsedSec % 60).padStart(2, '0');
            recTimerEl.textContent = `${mins}:${secs}`;
        }

        function stopRecording() {
            if (mediaRecorder && mediaRecorder.state !== 'inactive') {
                mediaRecorder.stop();
            }
            if (recTimerInterval) {
                clearInterval(recTimerInterval);
                recTimerInterval = null;
            }
            if (recIndicator) recIndicator.hidden = true;
            if (ctrlRecordBtn) {
                ctrlRecordBtn.classList.remove('is-recording');
                ctrlRecordBtn.setAttribute('aria-pressed', 'false');
                ctrlRecordBtn.title = 'Record meeting';
            }
        }

        function toggleRecording() {
            if (mediaRecorder && mediaRecorder.state !== 'inactive') {
                stopRecording();
                return;
            }

            if (typeof MediaRecorder === 'undefined') {
                showToast('Recording is not supported in this browser.');
                return;
            }

            const stream = webrtc?.getRecordingStream();
            if (!stream || stream.getTracks().length === 0) {
                showToast('Enable your microphone, camera, or screen share to record.');
                return;
            }

            const hasVideo = stream.getVideoTracks().length > 0;
            const candidateMimes = hasVideo
                ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
                : ['audio/webm;codecs=opus', 'audio/webm', 'video/webm'];
            const mimeType = candidateMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';

            recordedChunks = [];
            try {
                mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
            } catch (err) {
                showToast('Unable to initialize media recorder.');
                return;
            }

            mediaRecorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) {
                    recordedChunks.push(e.data);
                }
            };

            mediaRecorder.onstop = () => {
                if (recordedChunks.length === 0) return;
                const blob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || 'video/webm' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
                a.href = url;
                a.download = `meet-recording-${meetingCode}-${stamp}.webm`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 5000);
                showToast('Recording saved as WebM.');
            };

            mediaRecorder.start(1000);
            recStartTime = Date.now();
            updateRecTimer();
            recTimerInterval = setInterval(updateRecTimer, 1000);

            if (recIndicator) recIndicator.hidden = false;
            if (ctrlRecordBtn) {
                ctrlRecordBtn.classList.add('is-recording');
                ctrlRecordBtn.setAttribute('aria-pressed', 'true');
                ctrlRecordBtn.title = 'Stop recording';
            }
            showToast('Recording started');
        }

        ctrlRecordBtn?.addEventListener('click', toggleRecording);

        // Settings in Meeting
        ctrlSettingsBtn?.addEventListener('click', () => settingsModal.open('audio'));

        /* ------------------ DRAWERS (Info, People, Chat) ------------------ */
        function setOpenDrawer(name) {
            const next = openDrawer === name ? null : name;
            openDrawer = next;

            if (drawerEl) drawerEl.hidden = !next;
            if (drawerInfo) drawerInfo.hidden = next !== 'info';
            if (drawerPeople) drawerPeople.hidden = next !== 'people';
            if (drawerChat) drawerChat.hidden = next !== 'chat';

            ctrlInfoBtn?.classList.toggle('active', next === 'info');
            ctrlPeopleBtn?.classList.toggle('active', next === 'people');
            ctrlChatBtn?.classList.toggle('active', next === 'chat');

            if (next === 'chat') {
                unreadChatCount = 0;
                updateUnreadBadge();
                setTimeout(() => chatInput?.focus(), 60);
            }
        }

        ctrlInfoBtn?.addEventListener('click', () => setOpenDrawer('info'));
        ctrlPeopleBtn?.addEventListener('click', () => setOpenDrawer('people'));
        ctrlChatBtn?.addEventListener('click', () => setOpenDrawer('chat'));

        document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
            btn.addEventListener('click', () => setOpenDrawer(null));
        });

        // Copy link in Info & People drawers
        const copyMeetingLinkAction = async () => {
            const ok = await copyToClipboard(cleanMeetingUrl);
            showToast(ok ? 'Meeting link copied to clipboard' : 'Unable to copy meeting link');
        };
        document.getElementById('drawer-copy-link-btn')?.addEventListener('click', copyMeetingLinkAction);
        document.getElementById('drawer-add-others-btn')?.addEventListener('click', copyMeetingLinkAction);

        // People List & Search
        function renderPeopleList() {
            const all = Array.from(participantsMap.values());
            if (peopleBadge) peopleBadge.textContent = String(all.length);
            if (drawerPeopleCount) drawerPeopleCount.textContent = `(${all.length})`;

            if (!peopleListEl) return;
            const query = (peopleSearchInput?.value || '').trim().toLowerCase();
            const filtered = query
                ? all.filter((p) => (p.name || '').toLowerCase().includes(query))
                : all;

            if (filtered.length === 0) {
                peopleListEl.innerHTML = '<li class="gm-people-empty">No matching participants</li>';
                return;
            }

            peopleListEl.innerHTML = filtered.map((p) => {
                const isLocal = p.id === localPeerId;
                const initial = escapeHtml(getInitial(p.name));
                const color = getAvatarColor(p.name);
                const label = isLocal ? `${escapeHtml(p.name)} (You)` : escapeHtml(p.name);
                const handBadge = p.handRaised ? '<span class="gm-person-hand" title="Hand raised">✋</span>' : '';
                const micIcon = p.audioEnabled
                    ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" class="gm-person-mic-on" aria-label="Microphone on"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/></svg>'
                    : '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" class="gm-person-mic-off" aria-label="Microphone muted"><path d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3 3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z"/></svg>';

                return `
                    <li class="gm-person-item">
                        <div class="gm-person-info">
                            <span class="gm-avatar-initial gm-avatar-sm" style="background-color:${color}">${initial}</span>
                            <span class="gm-person-name">${label}</span>
                        </div>
                        <div class="gm-person-status">
                            ${handBadge}
                            ${micIcon}
                        </div>
                    </li>
                `;
            }).join('');
        }

        peopleSearchInput?.addEventListener('input', renderPeopleList);

        // Chat Messages
        function updateUnreadBadge() {
            if (!chatUnreadBadge) return;
            chatUnreadBadge.textContent = String(unreadChatCount);
            chatUnreadBadge.hidden = unreadChatCount <= 0;
        }

        function appendChatMessage({ senderName, message, timestamp, isLocal }) {
            if (!chatMessagesList) return;
            if (chatEmptyState) chatEmptyState.hidden = true;

            const timeStr = formatTimeShort(new Date(timestamp));
            const msgEl = document.createElement('div');
            msgEl.className = `gm-chat-msg ${isLocal ? 'local' : 'remote'}`;
            msgEl.innerHTML = `
                <div class="gm-chat-msg-meta">
                    <span class="gm-chat-sender">${isLocal ? 'You' : escapeHtml(senderName)}</span>
                    <span class="gm-chat-time">${escapeHtml(timeStr)}</span>
                </div>
                <div class="gm-chat-bubble">${escapeHtml(message)}</div>
            `;
            chatMessagesList.appendChild(msgEl);
            chatMessagesList.scrollTop = chatMessagesList.scrollHeight;
        }

        function sendChatText(text) {
            const clean = (text || '').trim();
            if (!clean) return;
            appendChatMessage({
                senderName: displayName,
                message: clean,
                timestamp: Date.now(),
                isLocal: true,
            });
            signaling?.sendChat(clean);
        }

        chatInput?.addEventListener('input', () => {
            if (chatSendBtn) {
                chatSendBtn.disabled = chatInput.value.trim().length === 0;
            }
        });

        chatForm?.addEventListener('submit', (e) => {
            e.preventDefault();
            if (!chatInput) return;
            const msg = chatInput.value;
            if (!msg.trim()) return;
            sendChatText(msg);
            chatInput.value = '';
            if (chatSendBtn) chatSendBtn.disabled = true;
        });

        document.querySelectorAll('.gm-quick-emoji-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const emoji = btn.getAttribute('data-emoji') || '';
                if (emoji) sendChatText(emoji);
            });
        });

        /* ------------------ LEAVE MEETING & EXIT SCREEN ------------------ */
        async function leaveMeeting() {
            currentPhase = 'exit';
            window.removeEventListener('beforeunload', handleBeforeUnload);

            stopRecording();

            if (recognition) {
                try { recognition.onend = null; recognition.stop(); } catch (_) {}
                recognition = null;
            }
            captionsEnabled = false;

            if (webrtc) {
                webrtc.closeAll();
                webrtc = null;
            }

            if (signaling) {
                await signaling.leave(false);
                signaling = null;
            }

            settingsModal.close();

            if (meetingView) meetingView.hidden = true;
            if (lobbyView) lobbyView.hidden = true;
            if (exitView) exitView.hidden = false;

            startExitCountdown();
        }

        ctrlLeaveBtn?.addEventListener('click', leaveMeeting);

        // Exit Screen Controls
        const exitCountdownSec = document.getElementById('exit-countdown-sec');
        const exitCountdownText = document.getElementById('exit-countdown-text');
        const exitFeedbackThanks = document.getElementById('exit-feedback-thanks');
        const starButtons = Array.from(document.querySelectorAll('.gm-star-btn'));

        function startExitCountdown() {
            let remaining = 60;
            const renderCountdown = () => {
                if (exitCountdownSec) exitCountdownSec.textContent = String(remaining);
                if (exitCountdownText) exitCountdownText.textContent = `${remaining}s`;
            };
            renderCountdown();

            if (exitCountdownTimer) clearInterval(exitCountdownTimer);
            exitCountdownTimer = setInterval(() => {
                remaining -= 1;
                if (remaining <= 0) {
                    clearInterval(exitCountdownTimer);
                    window.location.href = 'index.php';
                    return;
                }
                renderCountdown();
            }, 1000);
        }

        document.getElementById('exit-rejoin-btn')?.addEventListener('click', () => {
            if (exitCountdownTimer) clearInterval(exitCountdownTimer);
            window.location.href = `room.php?code=${encodeURIComponent(meetingCode)}`;
        });

        document.getElementById('exit-home-btn')?.addEventListener('click', () => {
            if (exitCountdownTimer) clearInterval(exitCountdownTimer);
            window.location.href = 'index.php';
        });

        starButtons.forEach((btn) => {
            btn.addEventListener('click', () => {
                const rating = Number(btn.getAttribute('data-rating') || 0);
                starButtons.forEach((b) => {
                    const r = Number(b.getAttribute('data-rating') || 0);
                    b.classList.toggle('selected', r <= rating);
                });
                if (exitFeedbackThanks) exitFeedbackThanks.hidden = false;
            });
        });

        /* ------------------ KEYBOARD SHORTCUTS ------------------ */
        document.addEventListener('keydown', (e) => {
            if (currentPhase === 'exit') return;

            const tag = (document.activeElement?.tagName || '').toLowerCase();
            const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

            if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'd') {
                e.preventDefault();
                if (currentPhase === 'lobby') toggleLobbyMic();
                else if (currentPhase === 'meeting') toggleMeetingMic();
                return;
            }

            if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'e') {
                e.preventDefault();
                if (currentPhase === 'lobby') toggleLobbyCam();
                else if (currentPhase === 'meeting') toggleMeetingCam();
                return;
            }

            if (!e.ctrlKey && !e.metaKey && !e.altKey && !isTyping && e.key.toLowerCase() === 'c') {
                if (currentPhase === 'meeting') {
                    e.preventDefault();
                    toggleCaptions();
                }
                return;
            }

            if (e.key === 'Escape') {
                if (reactionsPopup && !reactionsPopup.hidden) {
                    reactionsPopup.hidden = true;
                    ctrlReactionsBtn?.setAttribute('aria-expanded', 'false');
                }
                if (settingsModal.isOpen) {
                    settingsModal.close();
                } else if (openDrawer) {
                    setOpenDrawer(null);
                }
            }
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (document.getElementById('home-page')) {
            initHomePage();
        } else if (document.getElementById('room-page')) {
            initRoomPage();
        }
    });
})();
