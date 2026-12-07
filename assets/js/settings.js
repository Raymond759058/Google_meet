/**
 * MeetSettingsModal - Unified Audio, Video, and General settings modal
 * Works on Home Page, Meeting Lobby, and Active Meeting Room.
 */
class MeetSettingsModal {
    constructor(options = {}) {
        this.onDeviceChange = typeof options.onDeviceChange === 'function' ? options.onDeviceChange : null;
        this.onClose = typeof options.onClose === 'function' ? options.onClose : null;

        this.storageKeys = {
            audioInput: 'google_meet_audio_input',
            audioOutput: 'google_meet_audio_output',
            videoInput: 'google_meet_video_input',
        };

        this.selectedDevices = {
            audioInputId: localStorage.getItem(this.storageKeys.audioInput) || '',
            audioOutputId: localStorage.getItem(this.storageKeys.audioOutput) || '',
            videoInputId: localStorage.getItem(this.storageKeys.videoInput) || '',
        };

        this.activeTab = 'audio';
        this.isOpen = false;

        this.tempAudioStream = null;
        this.tempVideoStream = null;
        this.audioContext = null;
        this.analyser = null;
        this.meterRafId = null;
        this.testAudioEl = null;
        this.deviceChangeListenerBound = false;

        this._ensureModalDom();
        this._bindEvents();
    }

    _ensureModalDom() {
        if (document.getElementById('settings-modal')) {
            this.modalEl = document.getElementById('settings-modal');
            return;
        }

        const wrapper = document.createElement('div');
        wrapper.innerHTML = `
            <div id="settings-modal" class="gm-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title" hidden>
                <div class="gm-modal gm-settings-modal">
                    <div class="gm-modal-header">
                        <h2 id="settings-modal-title">Settings</h2>
                        <button type="button" class="gm-icon-btn" id="settings-close-btn" aria-label="Close settings">
                            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                                <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                            </svg>
                        </button>
                    </div>
                    <div class="gm-settings-body">
                        <nav class="gm-settings-nav" aria-label="Settings sections">
                            <button type="button" class="gm-settings-tab active" data-tab="audio">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                                    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm-1-9c0-.55.45-1 1-1s1 .45 1 1v6c0 .55-.45 1-1 1s-1-.45-1-1V5zm6 6c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
                                </svg>
                                <span>Audio</span>
                            </button>
                            <button type="button" class="gm-settings-tab" data-tab="video">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                                    <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4zM15 16H5V8h10v8z"/>
                                </svg>
                                <span>Video</span>
                            </button>
                            <button type="button" class="gm-settings-tab" data-tab="general">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                                    <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/>
                                </svg>
                                <span>General</span>
                            </button>
                        </nav>
                        <div class="gm-settings-panels">
                            <section class="gm-settings-panel active" id="settings-panel-audio">
                                <div class="gm-setting-group">
                                    <label for="settings-mic-select" class="gm-setting-label">Microphone</label>
                                    <div class="gm-setting-row">
                                        <select id="settings-mic-select" class="gm-select"></select>
                                        <div class="gm-mic-meter-wrap" title="Microphone input level">
                                            <div class="gm-mic-meter-dots" id="settings-mic-meter">
                                                <div class="gm-mic-meter-fill" id="settings-mic-meter-fill"></div>
                                            </div>
                                        </div>
                                    </div>
                                    <p class="gm-setting-hint" id="settings-mic-status">Checking microphone...</p>
                                </div>
                                <div class="gm-setting-group">
                                    <label for="settings-speaker-select" class="gm-setting-label">Speakers</label>
                                    <div class="gm-setting-row">
                                        <select id="settings-speaker-select" class="gm-select"></select>
                                        <button type="button" class="gm-btn gm-btn-outline" id="settings-test-speaker-btn">
                                            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                                                <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>
                                            </svg>
                                            <span>Test</span>
                                        </button>
                                    </div>
                                    <p class="gm-setting-hint" id="settings-speaker-status">Click Test to play a sound on the selected speaker.</p>
                                </div>
                            </section>
                            <section class="gm-settings-panel" id="settings-panel-video" hidden>
                                <div class="gm-setting-group">
                                    <label for="settings-camera-select" class="gm-setting-label">Camera</label>
                                    <select id="settings-camera-select" class="gm-select"></select>
                                </div>
                                <div class="gm-setting-video-preview-wrap">
                                    <video id="settings-video-preview" autoplay playsinline muted></video>
                                    <div id="settings-video-fallback" class="gm-setting-video-fallback" hidden>
                                        <svg viewBox="0 0 24 24" width="36" height="36" fill="currentColor" aria-hidden="true">
                                            <path d="M21 6.5l-4 4V7c0-.55-.45-1-1-1H9.82L21 17.18V6.5zM3.27 2L2 3.27 4.73 6H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z"/>
                                        </svg>
                                        <span id="settings-video-status">Camera preview unavailable</span>
                                    </div>
                                </div>
                            </section>
                            <section class="gm-settings-panel" id="settings-panel-general" hidden>
                                <div class="gm-setting-group">
                                    <h3 class="gm-setting-subheading">Keyboard shortcuts</h3>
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
                            </section>
                        </div>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(wrapper.firstElementChild);
        this.modalEl = document.getElementById('settings-modal');
    }

    _bindEvents() {
        const closeBtn = document.getElementById('settings-close-btn');
        const micSelect = document.getElementById('settings-mic-select');
        const speakerSelect = document.getElementById('settings-speaker-select');
        const cameraSelect = document.getElementById('settings-camera-select');
        const testSpeakerBtn = document.getElementById('settings-test-speaker-btn');

        closeBtn?.addEventListener('click', () => this.close());

        this.modalEl?.addEventListener('click', (e) => {
            if (e.target === this.modalEl) {
                this.close();
            }
        });

        this.modalEl?.querySelectorAll('.gm-settings-tab').forEach((tabBtn) => {
            tabBtn.addEventListener('click', () => {
                const tab = tabBtn.getAttribute('data-tab');
                if (tab) {
                    this.switchTab(tab);
                }
            });
        });

        micSelect?.addEventListener('change', async (e) => {
            this.selectedDevices.audioInputId = e.target.value;
            localStorage.setItem(this.storageKeys.audioInput, this.selectedDevices.audioInputId);
            this._notifyChange('audioInput');
            if (this.isOpen && this.activeTab === 'audio') {
                await this.startAudioTest();
            }
        });

        speakerSelect?.addEventListener('change', (e) => {
            this.selectedDevices.audioOutputId = e.target.value;
            localStorage.setItem(this.storageKeys.audioOutput, this.selectedDevices.audioOutputId);
            this._notifyChange('audioOutput');
        });

        cameraSelect?.addEventListener('change', async (e) => {
            this.selectedDevices.videoInputId = e.target.value;
            localStorage.setItem(this.storageKeys.videoInput, this.selectedDevices.videoInputId);
            this._notifyChange('videoInput');
            if (this.isOpen && this.activeTab === 'video') {
                await this.startVideoPreview();
            }
        });

        testSpeakerBtn?.addEventListener('click', () => this.testSpeaker());

        if (!this.deviceChangeListenerBound && navigator.mediaDevices?.addEventListener) {
            navigator.mediaDevices.addEventListener('devicechange', () => {
                if (this.isOpen) {
                    this.enumerateDevices();
                }
            });
            this.deviceChangeListenerBound = true;
        }
    }

    _notifyChange(changedKey) {
        if (this.onDeviceChange) {
            this.onDeviceChange({ ...this.selectedDevices, changedKey });
        }
    }

    getSelectedDevices() {
        return { ...this.selectedDevices };
    }

    async open(defaultTab = 'audio') {
        this.isOpen = true;
        this.modalEl.hidden = false;
        document.body.classList.add('gm-modal-open');

        await this.enumerateDevices();
        await this.switchTab(defaultTab);
    }

    close() {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.stopAudioTest();
        this.stopVideoPreview();
        this.stopTestSpeaker();
        this.modalEl.hidden = true;
        document.body.classList.remove('gm-modal-open');
        if (this.onClose) {
            this.onClose();
        }
    }

    async switchTab(tab) {
        this.activeTab = tab;

        this.modalEl.querySelectorAll('.gm-settings-tab').forEach((btn) => {
            btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
        });

        this.modalEl.querySelectorAll('.gm-settings-panel').forEach((panel) => {
            const isTarget = panel.id === `settings-panel-${tab}`;
            panel.hidden = !isTarget;
            panel.classList.toggle('active', isTarget);
        });

        if (tab === 'audio') {
            this.stopVideoPreview();
            await this.startAudioTest();
        } else if (tab === 'video') {
            this.stopAudioTest();
            await this.startVideoPreview();
        } else {
            this.stopAudioTest();
            this.stopVideoPreview();
        }
    }

    async enumerateDevices() {
        const micSelect = document.getElementById('settings-mic-select');
        const speakerSelect = document.getElementById('settings-speaker-select');
        const cameraSelect = document.getElementById('settings-camera-select');

        if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
            this._populateSelect(micSelect, [], 'Microphone unavailable');
            this._populateSelect(speakerSelect, [], 'Default speaker');
            this._populateSelect(cameraSelect, [], 'Camera unavailable');
            return;
        }

        // Request brief permission if labels are empty so user sees friendly device names
        let devices = await navigator.mediaDevices.enumerateDevices();
        const needsLabels = devices.some((d) => !d.label);
        if (needsLabels && navigator.mediaDevices.getUserMedia) {
            try {
                const probeStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
                probeStream.getTracks().forEach((t) => t.stop());
                devices = await navigator.mediaDevices.enumerateDevices();
            } catch (_) {
                try {
                    const audioProbe = await navigator.mediaDevices.getUserMedia({ audio: true });
                    audioProbe.getTracks().forEach((t) => t.stop());
                    devices = await navigator.mediaDevices.enumerateDevices();
                } catch (_) {
                    // Continue with whatever labels browser provides
                }
            }
        }

        const mics = devices.filter((d) => d.kind === 'audioinput');
        const speakers = devices.filter((d) => d.kind === 'audiooutput');
        const cameras = devices.filter((d) => d.kind === 'videoinput');

        this.selectedDevices.audioInputId = this._populateSelect(
            micSelect,
            mics,
            'Default microphone',
            this.selectedDevices.audioInputId
        );
        this.selectedDevices.audioOutputId = this._populateSelect(
            speakerSelect,
            speakers,
            'Default speaker',
            this.selectedDevices.audioOutputId
        );
        this.selectedDevices.videoInputId = this._populateSelect(
            cameraSelect,
            cameras,
            'Default camera',
            this.selectedDevices.videoInputId
        );
    }

    _populateSelect(selectEl, list, fallbackLabel, preferredId = '') {
        if (!selectEl) return '';
        selectEl.innerHTML = '';

        if (!list.length) {
            const opt = document.createElement('option');
            opt.value = '';
            opt.textContent = fallbackLabel;
            selectEl.appendChild(opt);
            return '';
        }

        let matched = false;
        list.forEach((device, idx) => {
            const opt = document.createElement('option');
            opt.value = device.deviceId;
            opt.textContent = device.label || `${fallbackLabel} ${idx + 1}`;
            if (preferredId && device.deviceId === preferredId) {
                opt.selected = true;
                matched = true;
            }
            selectEl.appendChild(opt);
        });

        if (!matched) {
            selectEl.selectedIndex = 0;
            return list[0].deviceId || '';
        }
        return preferredId;
    }

    async startAudioTest() {
        this.stopAudioTest();
        const statusEl = document.getElementById('settings-mic-status');
        const meterFill = document.getElementById('settings-mic-meter-fill');

        if (!navigator.mediaDevices?.getUserMedia) {
            if (statusEl) statusEl.textContent = 'Microphone access is not supported in this browser.';
            return;
        }

        try {
            const audioConstraint = this.selectedDevices.audioInputId
                ? { deviceId: { exact: this.selectedDevices.audioInputId } }
                : true;
            this.tempAudioStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint, video: false });

            // Refresh device labels now that permission is granted
            const micSelect = document.getElementById('settings-mic-select');
            if (micSelect && micSelect.options[0]?.textContent?.startsWith('Default microphone')) {
                await this.enumerateDevices();
            }

            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
                this.audioContext = new AudioCtx();
                const source = this.audioContext.createMediaStreamSource(this.tempAudioStream);
                this.analyser = this.audioContext.createAnalyser();
                this.analyser.fftSize = 256;
                source.connect(this.analyser);

                const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
                const updateMeter = () => {
                    if (!this.analyser || !this.isOpen || this.activeTab !== 'audio') return;
                    this.analyser.getByteTimeDomainData(dataArray);
                    let sumSquares = 0;
                    for (let i = 0; i < dataArray.length; i++) {
                        const normalized = (dataArray[i] - 128) / 128;
                        sumSquares += normalized * normalized;
                    }
                    const rms = Math.sqrt(sumSquares / dataArray.length);
                    const pct = Math.min(100, Math.round(rms * 350));
                    if (meterFill) {
                        meterFill.style.width = `${pct}%`;
                    }
                    this.meterRafId = requestAnimationFrame(updateMeter);
                };
                updateMeter();
            }

            if (statusEl) statusEl.textContent = 'Microphone is working. Speak to see the input level.';
        } catch (err) {
            if (statusEl) {
                statusEl.textContent = err?.name === 'NotAllowedError'
                    ? 'Microphone permission was denied. Please allow access in your browser.'
                    : 'Unable to access the selected microphone.';
            }
            if (meterFill) meterFill.style.width = '0%';
        }
    }

    stopAudioTest() {
        if (this.meterRafId) {
            cancelAnimationFrame(this.meterRafId);
            this.meterRafId = null;
        }
        if (this.tempAudioStream) {
            this.tempAudioStream.getTracks().forEach((track) => track.stop());
            this.tempAudioStream = null;
        }
        if (this.audioContext) {
            this.audioContext.close().catch(() => {});
            this.audioContext = null;
            this.analyser = null;
        }
        const meterFill = document.getElementById('settings-mic-meter-fill');
        if (meterFill) meterFill.style.width = '0%';
    }

    async startVideoPreview() {
        this.stopVideoPreview();
        const videoEl = document.getElementById('settings-video-preview');
        const fallbackEl = document.getElementById('settings-video-fallback');
        const statusEl = document.getElementById('settings-video-status');

        if (!navigator.mediaDevices?.getUserMedia) {
            if (fallbackEl) fallbackEl.hidden = false;
            if (statusEl) statusEl.textContent = 'Camera access is not supported in this browser.';
            return;
        }

        try {
            const videoConstraint = this.selectedDevices.videoInputId
                ? { deviceId: { exact: this.selectedDevices.videoInputId }, width: { ideal: 1280 }, height: { ideal: 720 } }
                : { width: { ideal: 1280 }, height: { ideal: 720 } };
            this.tempVideoStream = await navigator.mediaDevices.getUserMedia({ video: videoConstraint, audio: false });

            if (videoEl) {
                videoEl.srcObject = this.tempVideoStream;
                videoEl.hidden = false;
            }
            if (fallbackEl) fallbackEl.hidden = true;
        } catch (err) {
            if (videoEl) {
                videoEl.srcObject = null;
                videoEl.hidden = true;
            }
            if (fallbackEl) fallbackEl.hidden = false;
            if (statusEl) {
                statusEl.textContent = err?.name === 'NotAllowedError'
                    ? 'Camera permission denied. Allow access in browser settings.'
                    : 'No camera detected or camera is currently unavailable.';
            }
        }
    }

    stopVideoPreview() {
        if (this.tempVideoStream) {
            this.tempVideoStream.getTracks().forEach((track) => track.stop());
            this.tempVideoStream = null;
        }
        const videoEl = document.getElementById('settings-video-preview');
        if (videoEl) {
            videoEl.srcObject = null;
        }
    }

    async testSpeaker() {
        const statusEl = document.getElementById('settings-speaker-status');
        const testBtn = document.getElementById('settings-test-speaker-btn');
        this.stopTestSpeaker();

        try {
            const wavUrl = this._generateChimeWavUrl();
            const audio = new Audio(wavUrl);
            this.testAudioEl = audio;

            if (this.selectedDevices.audioOutputId && typeof audio.setSinkId === 'function') {
                try {
                    await audio.setSinkId(this.selectedDevices.audioOutputId);
                } catch (_) {
                    // Fallback to default output if sink assignment fails
                }
            }

            if (testBtn) testBtn.disabled = true;
            if (statusEl) statusEl.textContent = 'Playing test sound...';

            audio.onended = () => {
                URL.revokeObjectURL(wavUrl);
                if (testBtn) testBtn.disabled = false;
                if (statusEl) statusEl.textContent = 'Test sound played.';
                this.testAudioEl = null;
            };
            audio.onerror = () => {
                URL.revokeObjectURL(wavUrl);
                if (testBtn) testBtn.disabled = false;
                if (statusEl) statusEl.textContent = 'Unable to play test sound.';
                this.testAudioEl = null;
            };

            await audio.play();
        } catch (_) {
            if (testBtn) testBtn.disabled = false;
            if (statusEl) statusEl.textContent = 'Audio playback was blocked by the browser.';
        }
    }

    stopTestSpeaker() {
        if (this.testAudioEl) {
            this.testAudioEl.pause();
            this.testAudioEl = null;
        }
    }

    /**
     * Synthesize a pleasant two-note chime WAV Blob URL so HTMLAudioElement.setSinkId works.
     */
    _generateChimeWavUrl() {
        const sampleRate = 22050;
        const duration = 0.65;
        const numSamples = Math.floor(sampleRate * duration);
        const buffer = new ArrayBuffer(44 + numSamples * 2);
        const view = new DataView(buffer);

        const writeString = (offset, str) => {
            for (let i = 0; i < str.length; i++) {
                view.setUint8(offset + i, str.charCodeAt(i));
            }
        };

        writeString(0, 'RIFF');
        view.setUint32(4, 36 + numSamples * 2, true);
        writeString(8, 'WAVE');
        writeString(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeString(36, 'data');
        view.setUint32(40, numSamples * 2, true);

        for (let i = 0; i < numSamples; i++) {
            const t = i / sampleRate;
            const freq = t < 0.25 ? 587.33 : 880.0; // D5 -> A5 chime
            const localT = t < 0.25 ? t : t - 0.25;
            const env = Math.exp(-localT * 8) * Math.min(1, localT * 80);
            const sample = Math.sin(2 * Math.PI * freq * t) * 0.25 * env;
            view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
        }

        const blob = new Blob([buffer], { type: 'audio/wav' });
        return URL.createObjectURL(blob);
    }
}
