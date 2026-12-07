/**
 * MeetSignaling - HTTP polling signaling client for room participants,
 * WebRTC offer/answer/ICE exchange, and real-time meeting events.
 */
class MeetSignaling {
    constructor(options = {}) {
        this.code = options.code || '';
        this.peerId = options.peerId || '';
        this.name = options.name || 'Google User';
        this.pollInterval = options.pollInterval || 750;
        this.endpoint = options.endpoint || 'api/signal.php';

        this.onParticipants = typeof options.onParticipants === 'function' ? options.onParticipants : () => {};
        this.onSignal = typeof options.onSignal === 'function' ? options.onSignal : () => {};
        this.onEvent = typeof options.onEvent === 'function' ? options.onEvent : () => {};
        this.onError = typeof options.onError === 'function' ? options.onError : () => {};

        this.lastEventId = 0;
        this.processedEventUids = new Set();
        this.pollingTimer = null;
        this.isPolling = false;
        this.isJoined = false;
        this.inFlightHeartbeat = false;

        this.localState = {
            audioEnabled: true,
            videoEnabled: true,
            screenSharing: false,
            handRaised: false,
        };
    }

    setLocalState(partial = {}) {
        this.localState = { ...this.localState, ...partial };
    }

    setName(name) {
        this.name = name || 'Google User';
    }

    async _post(payload) {
        const response = await fetch(this.endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
            cache: 'no-store',
        });

        const data = await response.json();
        if (!response.ok && !data?.peerGone) {
            throw new Error(data?.error || `Signaling request failed (${response.status})`);
        }
        return data;
    }

    async join(initialState = {}) {
        this.setLocalState(initialState);
        const data = await this._post({
            action: 'join',
            code: this.code,
            peerId: this.peerId,
            name: this.name,
            ...this.localState,
        });

        this.isJoined = true;
        if (typeof data.lastEventId === 'number') {
            this.lastEventId = data.lastEventId;
        }
        if (Array.isArray(data.participants)) {
            this.onParticipants(data.participants);
        }
        return data;
    }

    startPolling() {
        this.stopPolling();
        this.isPolling = true;
        this.pollingTimer = setInterval(() => {
            if (this.isPolling && !this.inFlightHeartbeat) {
                this.heartbeat();
            }
        }, this.pollInterval);
    }

    stopPolling() {
        this.isPolling = false;
        if (this.pollingTimer) {
            clearInterval(this.pollingTimer);
            this.pollingTimer = null;
        }
    }

    async heartbeat() {
        if (!this.isJoined || this.inFlightHeartbeat) return null;
        this.inFlightHeartbeat = true;

        try {
            const data = await this._post({
                action: 'heartbeat',
                code: this.code,
                peerId: this.peerId,
                name: this.name,
                ...this.localState,
                lastEventId: this.lastEventId,
            });

            if (typeof data.lastEventId === 'number' && data.lastEventId > this.lastEventId) {
                this.lastEventId = data.lastEventId;
            }

            if (Array.isArray(data.participants)) {
                this.onParticipants(data.participants);
            }

            if (Array.isArray(data.signals)) {
                for (const sig of data.signals) {
                    this.onSignal(sig);
                }
            }

            if (Array.isArray(data.events)) {
                for (const ev of data.events) {
                    const dedupKey = ev.uid || `${ev.id}-${ev.type}`;
                    if (this.processedEventUids.has(dedupKey)) {
                        continue;
                    }
                    this.processedEventUids.add(dedupKey);
                    if (this.processedEventUids.size > 500) {
                        const first = this.processedEventUids.values().next().value;
                        this.processedEventUids.delete(first);
                    }
                    this.onEvent(ev);
                }
            }

            return data;
        } catch (err) {
            this.onError(err);
            return null;
        } finally {
            this.inFlightHeartbeat = false;
        }
    }

    async sendSignal(to, type, data) {
        if (!this.isJoined) return null;
        try {
            return await this._post({
                action: 'signal',
                code: this.code,
                from: this.peerId,
                to,
                type,
                data,
            });
        } catch (err) {
            this.onError(err);
            return null;
        }
    }

    async sendEvent(type, data = {}) {
        if (!this.isJoined) return null;
        try {
            const res = await this._post({
                action: 'event',
                code: this.code,
                peerId: this.peerId,
                senderName: this.name,
                type,
                data,
            });
            if (res?.event?.uid) {
                this.processedEventUids.add(res.event.uid);
            }
            if (typeof res?.lastEventId === 'number' && res.lastEventId > this.lastEventId) {
                this.lastEventId = res.lastEventId;
            }
            return res;
        } catch (err) {
            this.onError(err);
            return null;
        }
    }

    sendChat(message) {
        return this.sendEvent('chat', { message });
    }

    sendReaction(emoji, label) {
        return this.sendEvent('reaction', { emoji, label });
    }

    sendCaption(text, isFinal = true) {
        return this.sendEvent('caption', { text, isFinal });
    }

    sendHandRaise(raised) {
        this.setLocalState({ handRaised: raised });
        return this.sendEvent('hand_raise', { raised });
    }

    sendScreenShare(sharing) {
        this.setLocalState({ screenSharing: sharing });
        return this.sendEvent('screen_share', { sharing });
    }

    async leave(useBeacon = false) {
        this.stopPolling();
        if (!this.isJoined) return;
        this.isJoined = false;

        const payload = JSON.stringify({
            action: 'leave',
            code: this.code,
            peerId: this.peerId,
        });

        if (useBeacon && navigator.sendBeacon) {
            const blob = new Blob([payload], { type: 'application/json' });
            navigator.sendBeacon(this.endpoint, blob);
            return;
        }

        try {
            await fetch(this.endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: payload,
                keepalive: true,
            });
        } catch (_) {
            // Best-effort leave notification
        }
    }
}
