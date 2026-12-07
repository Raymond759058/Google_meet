/**
 * MeetWebRTC - Peer-to-peer WebRTC mesh manager with STUN, Perfect Negotiation,
 * device switching, screen sharing, and Web Audio active speaker detection.
 */
class MeetWebRTC {
    constructor(options = {}) {
        this.localPeerId = options.localPeerId;
        this.signaling = options.signaling;

        this.onLocalStreamUpdated = typeof options.onLocalStreamUpdated === 'function' ? options.onLocalStreamUpdated : () => {};
        this.onRemoteStream = typeof options.onRemoteStream === 'function' ? options.onRemoteStream : () => {};
        this.onRemoteStreamRemoved = typeof options.onRemoteStreamRemoved === 'function' ? options.onRemoteStreamRemoved : () => {};
        this.onActiveSpeaker = typeof options.onActiveSpeaker === 'function' ? options.onActiveSpeaker : () => {};
        this.onScreenShareEnded = typeof options.onScreenShareEnded === 'function' ? options.onScreenShareEnded : () => {};

        this.rtcConfig = {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' },
                { urls: 'stun:stun2.l.google.com:19302' },
            ],
        };

        this.localStream = new MediaStream();
        this.micTrack = null;
        this.cameraTrack = null;
        this.screenTrack = null;

        this.audioEnabled = true;
        this.videoEnabled = true;
        this.screenSharing = false;
        this.selectedDevices = {
            audioInputId: options.audioInputId || '',
            videoInputId: options.videoInputId || '',
        };

        this.peers = new Map();

        // Web Audio API active speaker analysis
        this.audioContext = null;
        this.audioAnalysers = new Map();
        this.speakerPollTimer = null;
        this.currentActiveSpeakerId = null;
    }

    async initLocalMedia(options = {}) {
        this.audioEnabled = options.audioEnabled !== undefined ? Boolean(options.audioEnabled) : true;
        this.videoEnabled = options.videoEnabled !== undefined ? Boolean(options.videoEnabled) : true;

        if (options.audioInputId !== undefined) this.selectedDevices.audioInputId = options.audioInputId;
        if (options.videoInputId !== undefined) this.selectedDevices.videoInputId = options.videoInputId;

        if (options.initialStream) {
            options.initialStream.getAudioTracks().forEach((track) => {
                if (this.audioEnabled) {
                    this.micTrack = track;
                    this.micTrack.enabled = true;
                    this.localStream.addTrack(this.micTrack);
                } else {
                    track.stop();
                }
            });
            options.initialStream.getVideoTracks().forEach((track) => {
                if (this.videoEnabled) {
                    this.cameraTrack = track;
                    this.cameraTrack.enabled = true;
                    this.localStream.addTrack(this.cameraTrack);
                } else {
                    track.stop();
                }
            });
        } else {
            if (this.audioEnabled) {
                await this._acquireAudioTrack();
            }
            if (this.videoEnabled) {
                await this._acquireVideoTrack();
            }
        }

        if (this.micTrack) {
            this._setupAudioAnalyser(this.localPeerId, new MediaStream([this.micTrack]));
        }
        this._startActiveSpeakerMonitor();
        this.onLocalStreamUpdated(this.getActiveDisplayStream());

        return this.localStream;
    }

    getActiveDisplayStream() {
        const stream = new MediaStream();
        if (this.screenSharing && this.screenTrack && this.screenTrack.readyState === 'live') {
            stream.addTrack(this.screenTrack);
        } else if (this.videoEnabled && this.cameraTrack && this.cameraTrack.readyState === 'live') {
            stream.addTrack(this.cameraTrack);
        }
        if (this.micTrack && this.micTrack.readyState === 'live') {
            stream.addTrack(this.micTrack);
        }
        return stream;
    }

    getRecordingStream() {
        const stream = new MediaStream();
        if (this.screenSharing && this.screenTrack && this.screenTrack.readyState === 'live') {
            stream.addTrack(this.screenTrack);
        } else if (this.videoEnabled && this.cameraTrack && this.cameraTrack.readyState === 'live') {
            stream.addTrack(this.cameraTrack);
        }
        if (this.micTrack && this.micTrack.readyState === 'live' && this.audioEnabled) {
            stream.addTrack(this.micTrack);
        }
        return stream;
    }

    async _acquireAudioTrack() {
        if (!navigator.mediaDevices?.getUserMedia) return null;
        try {
            const constraint = this.selectedDevices.audioInputId
                ? { deviceId: { exact: this.selectedDevices.audioInputId }, echoCancellation: true, noiseSuppression: true }
                : { echoCancellation: true, noiseSuppression: true };
            const stream = await navigator.mediaDevices.getUserMedia({ audio: constraint, video: false });
            const track = stream.getAudioTracks()[0] || null;
            if (track) {
                this.micTrack = track;
                this.localStream.addTrack(track);
                this._setupAudioAnalyser(this.localPeerId, new MediaStream([track]));
            }
            return track;
        } catch (err) {
            console.warn('Unable to acquire microphone track:', err);
            return null;
        }
    }

    async _acquireVideoTrack() {
        if (!navigator.mediaDevices?.getUserMedia) return null;
        try {
            const constraint = this.selectedDevices.videoInputId
                ? { deviceId: { exact: this.selectedDevices.videoInputId }, width: { ideal: 1280 }, height: { ideal: 720 } }
                : { width: { ideal: 1280 }, height: { ideal: 720 } };
            const stream = await navigator.mediaDevices.getUserMedia({ video: constraint, audio: false });
            const track = stream.getVideoTracks()[0] || null;
            if (track) {
                this.cameraTrack = track;
                if (!this.screenSharing) {
                    this.localStream.addTrack(track);
                }
            }
            return track;
        } catch (err) {
            console.warn('Unable to acquire camera track:', err);
            return null;
        }
    }

    syncPeers(participantsList) {
        const activeRemoteIds = new Set();
        for (const participant of participantsList) {
            if (participant.id && participant.id !== this.localPeerId) {
                activeRemoteIds.add(participant.id);
                if (!this.peers.has(participant.id)) {
                    this._createPeerConnection(participant.id);
                }
            }
        }

        for (const remotePeerId of Array.from(this.peers.keys())) {
            if (!activeRemoteIds.has(remotePeerId)) {
                this._closePeerConnection(remotePeerId);
            }
        }
    }

    _createPeerConnection(remotePeerId) {
        const pc = new RTCPeerConnection(this.rtcConfig);
        const polite = this.localPeerId < remotePeerId;

        const peerEntry = {
            pc,
            polite,
            makingOffer: false,
            ignoreOffer: false,
            isSettingRemoteAnswerPending: false,
            pendingCandidates: [],
            remoteStream: new MediaStream(),
            audioSender: null,
            videoSender: null,
        };

        // Ensure stable audio and video transceivers so track replacement never stalls
        const audioTransceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
        peerEntry.audioSender = audioTransceiver.sender;
        if (this.micTrack && this.micTrack.readyState === 'live') {
            peerEntry.audioSender.replaceTrack(this.micTrack).catch(() => {});
        }

        const videoTransceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
        peerEntry.videoSender = videoTransceiver.sender;
        const outgoingVideoTrack = this.screenSharing
            ? this.screenTrack
            : (this.videoEnabled ? this.cameraTrack : null);
        if (outgoingVideoTrack && outgoingVideoTrack.readyState === 'live') {
            peerEntry.videoSender.replaceTrack(outgoingVideoTrack).catch(() => {});
        }

        pc.onicecandidate = ({ candidate }) => {
            if (candidate) {
                this.signaling.sendSignal(remotePeerId, 'ice-candidate', candidate.toJSON());
            }
        };

        pc.ontrack = ({ track, streams }) => {
            const existing = peerEntry.remoteStream.getTracks().find((t) => t.id === track.id);
            if (!existing) {
                peerEntry.remoteStream.addTrack(track);
            }

            if (track.kind === 'audio') {
                this._setupAudioAnalyser(remotePeerId, peerEntry.remoteStream);
            }

            track.onmute = () => {
                this.onRemoteStream(remotePeerId, peerEntry.remoteStream);
            };
            track.onunmute = () => {
                this.onRemoteStream(remotePeerId, peerEntry.remoteStream);
            };
            track.onended = () => {
                peerEntry.remoteStream.removeTrack(track);
                this.onRemoteStream(remotePeerId, peerEntry.remoteStream);
            };

            const streamToEmit = streams && streams[0] ? streams[0] : peerEntry.remoteStream;
            // Ensure peerEntry.remoteStream stays synchronized with track updates
            if (streamToEmit !== peerEntry.remoteStream) {
                streamToEmit.getTracks().forEach((t) => {
                    if (!peerEntry.remoteStream.getTracks().some((et) => et.id === t.id)) {
                        peerEntry.remoteStream.addTrack(t);
                    }
                });
            }
            this.onRemoteStream(remotePeerId, peerEntry.remoteStream);
        };

        pc.onnegotiationneeded = async () => {
            try {
                peerEntry.makingOffer = true;
                const offer = await pc.createOffer();
                if (pc.signalingState !== 'stable') return;
                await pc.setLocalDescription(offer);
                this.signaling.sendSignal(remotePeerId, 'offer', pc.localDescription.toJSON());
            } catch (err) {
                console.warn('Negotiation error with', remotePeerId, err);
            } finally {
                peerEntry.makingOffer = false;
            }
        };

        pc.oniceconnectionstatechange = () => {
            if (pc.iceConnectionState === 'failed') {
                pc.restartIce?.();
            }
        };

        pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'closed') {
                this._closePeerConnection(remotePeerId);
            }
        };

        this.peers.set(remotePeerId, peerEntry);
        return peerEntry;
    }

    async handleSignal(signal) {
        const { from, type, data } = signal;
        if (!from || from === this.localPeerId || !data) return;

        let peer = this.peers.get(from);
        if (!peer) {
            peer = this._createPeerConnection(from);
        }
        const { pc } = peer;

        try {
            if (type === 'offer' || type === 'answer') {
                const readyForOffer =
                    !peer.makingOffer &&
                    (pc.signalingState === 'stable' || peer.isSettingRemoteAnswerPending);
                const offerCollision = type === 'offer' && !readyForOffer;

                peer.ignoreOffer = !peer.polite && offerCollision;
                if (peer.ignoreOffer) {
                    return;
                }

                peer.isSettingRemoteAnswerPending = type === 'answer';
                await pc.setRemoteDescription(new RTCSessionDescription(data));
                peer.isSettingRemoteAnswerPending = false;

                // Flush queued ICE candidates
                while (peer.pendingCandidates.length > 0) {
                    const candidateData = peer.pendingCandidates.shift();
                    try {
                        await pc.addIceCandidate(new RTCIceCandidate(candidateData));
                    } catch (_) {
                        // Ignore stale ICE candidates
                    }
                }

                if (type === 'offer') {
                    const answer = await pc.createAnswer();
                    await pc.setLocalDescription(answer);
                    this.signaling.sendSignal(from, 'answer', pc.localDescription.toJSON());
                }
            } else if (type === 'ice-candidate') {
                try {
                    if (pc.remoteDescription && pc.remoteDescription.type) {
                        await pc.addIceCandidate(new RTCIceCandidate(data));
                    } else {
                        peer.pendingCandidates.push(data);
                    }
                } catch (err) {
                    if (!peer.ignoreOffer) {
                        console.warn('Error adding ICE candidate:', err);
                    }
                }
            }
        } catch (err) {
            peer.isSettingRemoteAnswerPending = false;
            console.warn('Error handling WebRTC signal:', type, err);
        }
    }

    async setAudioEnabled(enabled) {
        this.audioEnabled = Boolean(enabled);

        if (this.audioEnabled && (!this.micTrack || this.micTrack.readyState === 'ended')) {
            await this._acquireAudioTrack();
            if (this.micTrack) {
                for (const peer of this.peers.values()) {
                    await peer.audioSender?.replaceTrack(this.micTrack).catch(() => {});
                }
            }
        }

        if (this.micTrack) {
            this.micTrack.enabled = this.audioEnabled;
        }
        this.signaling.setLocalState({ audioEnabled: this.audioEnabled });
        return this.audioEnabled;
    }

    async setVideoEnabled(enabled) {
        this.videoEnabled = Boolean(enabled);

        if (this.videoEnabled) {
            if (!this.cameraTrack || this.cameraTrack.readyState === 'ended') {
                await this._acquireVideoTrack();
            } else {
                this.cameraTrack.enabled = true;
            }
            if (!this.screenSharing && this.cameraTrack) {
                for (const peer of this.peers.values()) {
                    await peer.videoSender?.replaceTrack(this.cameraTrack).catch(() => {});
                }
            }
        } else {
            if (this.cameraTrack) {
                this.cameraTrack.stop();
                this.localStream.removeTrack(this.cameraTrack);
                this.cameraTrack = null;
            }
            if (!this.screenSharing) {
                for (const peer of this.peers.values()) {
                    await peer.videoSender?.replaceTrack(null).catch(() => {});
                }
            }
        }

        this.signaling.setLocalState({ videoEnabled: this.videoEnabled });
        this.onLocalStreamUpdated(this.getActiveDisplayStream());
        return this.videoEnabled;
    }

    async switchAudioDevice(deviceId) {
        this.selectedDevices.audioInputId = deviceId || '';
        if (!this.audioEnabled) return;

        const oldTrack = this.micTrack;
        if (oldTrack) {
            oldTrack.stop();
            this.localStream.removeTrack(oldTrack);
            this.micTrack = null;
        }

        const newTrack = await this._acquireAudioTrack();
        if (newTrack) {
            newTrack.enabled = this.audioEnabled;
            for (const peer of this.peers.values()) {
                await peer.audioSender?.replaceTrack(newTrack).catch(() => {});
            }
        }
    }

    async switchVideoDevice(deviceId) {
        this.selectedDevices.videoInputId = deviceId || '';
        if (!this.videoEnabled) return;

        const oldTrack = this.cameraTrack;
        if (oldTrack) {
            oldTrack.stop();
            this.localStream.removeTrack(oldTrack);
            this.cameraTrack = null;
        }

        const newTrack = await this._acquireVideoTrack();
        if (newTrack && !this.screenSharing) {
            for (const peer of this.peers.values()) {
                await peer.videoSender?.replaceTrack(newTrack).catch(() => {});
            }
        }
        this.onLocalStreamUpdated(this.getActiveDisplayStream());
    }

    async startScreenShare(preAcquiredStream = null) {
        if (this.screenSharing) return true;

        let displayStream = preAcquiredStream;
        if (!displayStream) {
            if (!navigator.mediaDevices?.getDisplayMedia) {
                throw new Error('Screen sharing is not supported in this browser.');
            }
            displayStream = await navigator.mediaDevices.getDisplayMedia({
                video: { cursor: 'always' },
                audio: false,
            });
        }

        const track = displayStream.getVideoTracks()[0];
        if (!track) {
            throw new Error('No screen video track available.');
        }

        this.screenTrack = track;
        this.screenSharing = true;

        track.onended = () => {
            if (this.screenSharing) {
                this.stopScreenShare();
                this.onScreenShareEnded();
            }
        };

        for (const peer of this.peers.values()) {
            await peer.videoSender?.replaceTrack(track).catch(() => {});
        }

        this.signaling.sendScreenShare(true);
        this.onLocalStreamUpdated(this.getActiveDisplayStream());
        return true;
    }

    async stopScreenShare() {
        if (!this.screenSharing && !this.screenTrack) return;

        this.screenSharing = false;
        if (this.screenTrack) {
            this.screenTrack.onended = null;
            this.screenTrack.stop();
            this.screenTrack = null;
        }

        let restoreTrack = null;
        if (this.videoEnabled) {
            if (!this.cameraTrack || this.cameraTrack.readyState === 'ended') {
                await this._acquireVideoTrack();
            }
            restoreTrack = this.cameraTrack;
        }

        for (const peer of this.peers.values()) {
            await peer.videoSender?.replaceTrack(restoreTrack).catch(() => {});
        }

        this.signaling.sendScreenShare(false);
        this.onLocalStreamUpdated(this.getActiveDisplayStream());
    }

    _setupAudioAnalyser(peerId, stream) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx || !stream || stream.getAudioTracks().length === 0) return;

        try {
            if (!this.audioContext) {
                this.audioContext = new AudioCtx();
            }
            if (this.audioContext.state === 'suspended') {
                this.audioContext.resume().catch(() => {});
            }

            if (this.audioAnalysers.has(peerId)) {
                const prev = this.audioAnalysers.get(peerId);
                try {
                    prev.source.disconnect();
                } catch (_) {}
                this.audioAnalysers.delete(peerId);
            }

            const source = this.audioContext.createMediaStreamSource(stream);
            const analyser = this.audioContext.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);

            this.audioAnalysers.set(peerId, {
                source,
                analyser,
                dataArray: new Uint8Array(analyser.frequencyBinCount),
            });
        } catch (_) {
            // Audio analysis unavailable
        }
    }

    _startActiveSpeakerMonitor() {
        if (this.speakerPollTimer) return;

        this.speakerPollTimer = setInterval(() => {
            let loudestPeerId = null;
            let loudestRms = 0.035; // Threshold to ignore quiet background noise

            for (const [peerId, entry] of this.audioAnalysers.entries()) {
                if (peerId === this.localPeerId && !this.audioEnabled) {
                    continue;
                }
                entry.analyser.getByteTimeDomainData(entry.dataArray);
                let sumSquares = 0;
                for (let i = 0; i < entry.dataArray.length; i++) {
                    const norm = (entry.dataArray[i] - 128) / 128;
                    sumSquares += norm * norm;
                }
                const rms = Math.sqrt(sumSquares / entry.dataArray.length);
                if (rms > loudestRms) {
                    loudestRms = rms;
                    loudestPeerId = peerId;
                }
            }

            if (loudestPeerId !== this.currentActiveSpeakerId) {
                this.currentActiveSpeakerId = loudestPeerId;
                this.onActiveSpeaker(loudestPeerId);
            }
        }, 160);
    }

    _closePeerConnection(remotePeerId) {
        const peer = this.peers.get(remotePeerId);
        if (!peer) return;

        try {
            peer.pc.onicecandidate = null;
            peer.pc.ontrack = null;
            peer.pc.onnegotiationneeded = null;
            peer.pc.close();
        } catch (_) {}

        this.peers.delete(remotePeerId);

        const analyserEntry = this.audioAnalysers.get(remotePeerId);
        if (analyserEntry) {
            try {
                analyserEntry.source.disconnect();
            } catch (_) {}
            this.audioAnalysers.delete(remotePeerId);
        }

        this.onRemoteStreamRemoved(remotePeerId);
    }

    closeAll() {
        if (this.speakerPollTimer) {
            clearInterval(this.speakerPollTimer);
            this.speakerPollTimer = null;
        }

        for (const peerId of Array.from(this.peers.keys())) {
            this._closePeerConnection(peerId);
        }

        if (this.micTrack) {
            this.micTrack.stop();
            this.micTrack = null;
        }
        if (this.cameraTrack) {
            this.cameraTrack.stop();
            this.cameraTrack = null;
        }
        if (this.screenTrack) {
            this.screenTrack.stop();
            this.screenTrack = null;
        }
        this.localStream.getTracks().forEach((t) => t.stop());
        this.localStream = new MediaStream();

        if (this.audioContext) {
            this.audioContext.close().catch(() => {});
            this.audioContext = null;
        }
        this.audioAnalysers.clear();
        this.screenSharing = false;
    }
}
