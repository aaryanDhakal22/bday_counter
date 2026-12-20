// The song behind the photo movie, played on repeat through Web Audio and
// smoothed on the way: leading/trailing silence trimmed, the level evened out
// (peak normalise + a gentle compressor), harsh highs softened, a fade in,
// and a crossfade at every loop so the repeat has no gap or click.

import { audioCtx, setAudioSession } from './audio.js';

const SRC = '/assets/during/reel.m4a';
const XFADE = 2.5;   // seconds of overlap where the song loops
const FADE_IN = 1.5;
const LEVEL = 0.8;   // overall loudness after normalising

let bufferPromise = null;
let chain = null;    // { master, fade } while playing
let voices = [];     // { src, gain }
let nextAt = 0;
let timer = null;
let muted = false;

export function preloadReelSong() {
    if (bufferPromise) return bufferPromise;
    const ctx = audioCtx();
    if (!ctx) return Promise.reject(new Error('no audio'));
    bufferPromise = fetch(SRC)
        .then((r) => {
            if (!r.ok) throw new Error('song ' + r.status);
            return r.arrayBuffer();
        })
        .then((data) => new Promise((ok, fail) => ctx.decodeAudioData(data, ok, fail))) // callback form for older Safari
        .then((buf) => trim(ctx, buf))
        .catch((e) => {
            bufferPromise = null;
            throw e;
        });
    return bufferPromise;
}

// Cut near-silence off both ends and measure the peak for normalising.
function trim(ctx, buf) {
    const chans = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
    const loud = (i) => chans.some((d) => Math.abs(d[i]) > 0.01);
    let a = 0;
    let b = buf.length - 1;
    while (a < b && !loud(a)) a++;
    while (b > a && !loud(b)) b--;
    if (b - a < buf.sampleRate * 5) return { buf, peak: 1 }; // too short to trust; leave as is
    const out = ctx.createBuffer(buf.numberOfChannels, b - a + 1, buf.sampleRate);
    let peak = 0;
    chans.forEach((d, c) => {
        const part = d.subarray(a, b + 1);
        out.copyToChannel ? out.copyToChannel(part, c) : out.getChannelData(c).set(part);
        for (let i = 0; i < part.length; i += 4) peak = Math.max(peak, Math.abs(part[i]));
    });
    return { buf: out, peak: peak || 1 };
}

function buildChain(ctx, peak) {
    const fade = ctx.createGain(); // fade in/out, pause and mute
    const soft = ctx.createBiquadFilter();
    soft.type = 'highshelf';
    soft.frequency.value = 6500;
    soft.gain.value = -4;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    const master = ctx.createGain();
    master.gain.value = Math.min(3, LEVEL / peak);
    fade.connect(soft).connect(comp).connect(master).connect(ctx.destination);
    return { fade, master };
}

// One pass of the song, faded in and out over XFADE so passes overlap.
function voice(ctx, buf, at) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    const end = at + buf.duration;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(1, at + XFADE);
    gain.gain.setValueAtTime(1, end - XFADE);
    gain.gain.linearRampToValueAtTime(0, end);
    src.connect(gain).connect(chain.fade);
    src.start(at);
    src.stop(end + 0.05);
    const v = { src, gain };
    voices.push(v);
    src.onended = () => { voices = voices.filter((x) => x !== v); };
    return end - XFADE; // when the next pass should begin
}

function keepLooping(ctx, buf) {
    clearTimeout(timer);
    const ahead = nextAt - ctx.currentTime - 1; // queue the next pass a second early
    timer = setTimeout(() => {
        if (!chain) return;
        nextAt = voice(ctx, buf, nextAt);
        keepLooping(ctx, buf);
    }, Math.max(0, ahead * 1000));
}

// Start from the top (call from a tap so the browser allows sound).
export async function playReelSong() {
    const ctx = audioCtx();
    if (!ctx) return false;
    setAudioSession('playback'); // play even with the iPhone on silent
    stopReelSong(0.2);
    let song;
    try {
        song = await preloadReelSong();
    } catch {
        return false;
    }
    if (chain) return true; // started twice while loading
    chain = buildChain(ctx, song.peak);
    const t = ctx.currentTime + 0.05;
    chain.fade.gain.setValueAtTime(0, t);
    chain.fade.gain.linearRampToValueAtTime(muted ? 0 : 1, t + FADE_IN);
    nextAt = voice(ctx, song.buf, t);
    keepLooping(ctx, song.buf);
    return true;
}

// Paused photos: dip the music right down instead of stopping it.
export function duckReelSong(down) {
    if (!chain) return;
    const ctx = audioCtx();
    const g = chain.fade.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setTargetAtTime(muted ? 0 : down ? 0.15 : 1, ctx.currentTime, 0.25);
}

export function setReelMuted(m) {
    muted = m;
    if (!chain) return;
    const ctx = audioCtx();
    const g = chain.fade.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.15);
}

export function reelMuted() { return muted; }

export function reelSongPlaying() { return !!chain; }

// Fade out over `secs`, then let everything go.
export function stopReelSong(secs = 1.5) {
    if (!chain) return;
    const ctx = audioCtx();
    clearTimeout(timer);
    const { fade, master } = chain;
    const old = voices;
    chain = null;
    voices = [];
    const now = ctx.currentTime;
    fade.gain.cancelScheduledValues(now);
    fade.gain.setValueAtTime(fade.gain.value, now);
    fade.gain.linearRampToValueAtTime(0, now + secs);
    setTimeout(() => {
        for (const v of old) {
            try { v.src.stop(); } catch { /* already stopped */ }
        }
        master.disconnect();
    }, secs * 1000 + 100);
}
