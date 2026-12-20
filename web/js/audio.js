// One shared AudioContext, unlocked by her first tap (browsers block sound
// until then). The mic and the music box both use it.

let ctx = null;

export function audioCtx() {
    if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
}

// iPhone Safari (iOS 16.4+): 'playback' lets the music play even with the
// ringer switch on silent; 'play-and-record' while the mic listens. Setting it
// back to 'playback' after the mic also moves sound off the quiet earpiece.
export function setAudioSession(type) {
    try {
        if (navigator.audioSession) navigator.audioSession.type = type;
    } catch { /* not supported */ }
}

export function unlockAudioOnGesture() {
    setAudioSession('playback');
    const unlock = () => audioCtx();
    for (const type of ['pointerdown', 'click', 'touchend', 'keydown']) {
        addEventListener(type, unlock, { capture: true, passive: true });
    }
}
