// Her birthday. The lights go down, she blows out the candles (mic or tap),
// the lights come up with confetti and a music box, and the surprises
// unlock: wish lantern, gift box, letter, slideshow.

import { h, rand, pick, store, replay, onVisible, revealOnScroll, reducedMotion } from '../util.js';
import { postJSON, track } from '../api.js';
import { createBear } from '../bear.js';
import { createCake, micSupported } from '../cake.js';
import { playBirthdaySong, stopSong } from '../music.js';
import { preloadReelSong, playReelSong, stopReelSong, duckReelSong, setReelMuted, reelMuted } from '../reelsong.js';
import { burstFrom, confetti, fireworks, vibrate } from '../effects.js';
import { toys, polaroidWall } from '../toys.js';
import { bouncyTitle, card, datePill, footer, graphemes } from '../ui.js';

const BUNTING = ['#f1b4af', '#fff1c9', '#cdeee0', '#ece2fb', '#dff0ff', '#e0736b'];

export function renderDuring(app, site) {
    const blownKey = `during.${site.bsYear}.blown`;
    let blown = store.get(blownKey, false);

    const bear = createBear({ state: 'during', small: true });
    const titleSlot = h('div');
    const age = site.age > 0 && site.text['during.age'] ? h('p', { class: 'age-line', text: site.text['during.age'] }) : null;
    const sub = h('p', { class: 'sub', text: site.text['during.sub'] });
    const hint = h('p', { class: 'hint' });
    const meter = h('div', { class: 'mic-meter', hidden: true }, h('i'));
    const micBtn = site.flags.mic && micSupported()
        ? h('button', { class: 'btn btn-soft', type: 'button', text: site.text['cake.mic'] })
        : null;
    const relight = h('button', { class: 'btn btn-soft', type: 'button', text: site.text['cake.again'], hidden: true });
    const scrollHint = h('a', { class: 'scroll-hint', href: '#surprises', text: '👇 Surprise haru tala chhan', hidden: true });
    const musicBtn = site.flags.music ? h('button', { class: 'music-btn', type: 'button', 'aria-label': 'Play the birthday song', text: '🎵', hidden: true }) : null;
    const cake = createCake(site, { onAllOut: celebrate });
    const bunting = h('div', { class: 'bunting', 'aria-hidden': 'true' }, Array.from({ length: 18 }, (_, i) => {
        const s = h('span', { style: { background: BUNTING[i % BUNTING.length] } });
        s.style.setProperty('--i', i);
        return s;
    }));

    const memories = memoriesSection(site, () => { stopSong(); setMusic(false); });
    const rest = h('div', { id: 'surprises', hidden: !blown },
        wishCard(site),
        giftCard(site),
        letterCard(site),
        site.flags.toysOnBirthday && toys(site, site.text['toys.title'], { photos: false }),
        memories?.el,
        footer(site));

    app.append(h('div', { class: 'page' },
        h('section', { class: 'party' },
            h('div', { class: 'party-sky', 'aria-hidden': 'true' }),
            bunting,
            datePill(site),
            titleSlot,
            age,
            cake.el,
            hint,
            micBtn,
            meter,
            bear.el,
            sub,
            relight,
            scrollHint),
        rest));
    if (musicBtn) document.body.append(musicBtn);

    function setTitle(text) {
        titleSlot.replaceChildren(bouncyTitle(text));
    }

    function lightsOff() {
        document.body.classList.add('lights-off');
        setTitle(site.text['cake.title']);
        hint.textContent = site.text['cake.hint'];
        for (const el of [age, sub, bear.el, relight, scrollHint]) if (el) el.hidden = true;
        if (micBtn) {
            micBtn.hidden = false;
            micBtn.disabled = false;
            micBtn.textContent = site.text['cake.mic'];
        }
    }

    function lightsOn() {
        document.body.classList.remove('lights-off');
        setTitle(site.text['during.title']);
        hint.textContent = '';
        meter.hidden = true;
        if (micBtn) micBtn.hidden = true;
        for (const el of [age, sub, bear.el, relight]) if (el) el.hidden = false;
        rest.hidden = false;
        revealOnScroll(rest);
        if (musicBtn) musicBtn.hidden = false;
    }

    function setMusic(on) {
        if (!musicBtn) return;
        musicBtn.classList.toggle('playing', on);
        musicBtn.setAttribute('aria-label', on ? 'Stop the music' : 'Play the birthday song');
    }

    function playSong() {
        stopReelSong(0.5);
        if (site.flags.music && playBirthdaySong(() => setMusic(false))) setMusic(true);
    }

    function celebrate() {
        lightsOn();
        fireworks(3500);
        confetti({ particleCount: 220, spread: 130, startVelocity: 45, origin: { y: 0.55 } });
        vibrate([60, 60, 120]);
        playSong();
        setTimeout(() => bear.say(pick(['Happy birthday! 🎂', `${site.name}! 💗`, 'Yayyy 🎉'])), 900);
        if (!blown) {
            blown = true;
            store.set(blownKey, true);
            scrollHint.hidden = false;
        }
    }

    musicBtn?.addEventListener('click', () => {
        if (musicBtn.classList.contains('playing')) {
            stopSong();
            setMusic(false);
        } else {
            playSong();
        }
    });

    micBtn?.addEventListener('click', async () => {
        micBtn.disabled = true;
        try {
            await cake.startMic(meter.firstChild);
            micBtn.textContent = '🎤 Sunirachhu... phuu gara!';
            meter.hidden = false;
        } catch {
            micBtn.hidden = true;
            hint.textContent = 'Mic chalena 🙈 Candle ma tap gara';
        }
    });

    relight.addEventListener('click', () => {
        stopSong();
        setMusic(false);
        cake.relight();
        lightsOff();
        relight.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });

    if (blown) {
        cake.putOut();
        lightsOn();
    } else {
        lightsOff();
    }

    return {
        start() {
            if (!blown) confetti({ particleCount: 80, spread: 100, origin: { y: 0.3 } });
        },
        destroy() {
            document.body.classList.remove('lights-off');
            cake.stopMic();
            stopSong();
            bear.destroy();
            memories?.destroy();
            musicBtn?.remove();
        },
    };
}

// ---------- make a wish ----------

function wishCard(site) {
    if (!site.flags.wish) return null;
    const input = h('textarea', { class: 'field', rows: 3, maxlength: 500, placeholder: site.text['wish.placeholder'], 'aria-label': site.text['wish.title'] });
    const send = h('button', { class: 'btn', type: 'button', text: site.text['wish.button'] });
    const note = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite', style: { marginTop: '.75rem' } });

    send.addEventListener('click', async () => {
        const text = input.value.trim();
        if (!text) {
            replay(input, 'shake');
            input.focus();
            return;
        }
        send.disabled = true;
        try {
            await postJSON('/api/wish', { text });
            lantern(send, text);
            input.value = '';
            note.textContent = site.text['wish.done'];
        } catch {
            note.textContent = 'Internet le dhoka diyo 🥺 Feri try gara';
        } finally {
            send.disabled = false;
        }
    });

    const el = card(site.text['wish.title'], input, h('div', { style: { marginTop: '.75rem' } }, send), note);
    el.classList.add('wish');
    return el;
}

function lantern(from, text) {
    const r = from.getBoundingClientRect();
    const el = h('div', { class: 'lantern', style: { left: r.left + r.width / 2 - 44 + 'px', top: r.top - 60 + 'px' } },
        h('div', { class: 'glow', text: '🏮' }),
        h('small', { text }));
    el.addEventListener('animationend', () => el.remove());
    document.body.append(el);
}

// ---------- gift box ----------

const GIFT_TAPS = 5;

function giftCard(site) {
    if (!site.flags.gift) return null;
    const key = `gift.${site.bsYear}`;
    let taps = store.get(key, false) ? GIFT_TAPS : 0;

    const dots = h('div', { class: 'gift-progress', 'aria-hidden': 'true' }, Array.from({ length: GIFT_TAPS }, () => h('i')));
    const box = h('button', { class: 'giftbox', type: 'button', 'aria-label': 'Unwrap the gift' },
        h('div', { class: 'gift-rays' }),
        h('div', { class: 'gift-body' }),
        h('div', { class: 'gift-lid' }, h('span', { class: 'bow', text: '🎀' })));
    const reveal = giftReveal(site.text['gift.message'] || '');

    const paint = () => [...dots.children].forEach((d, i) => d.classList.toggle('on', i < taps));

    function open(celebrate) {
        box.classList.add('opened');
        box.setAttribute('aria-label', 'Gift opened');
        reveal.hidden = false;
        if (!celebrate) return;
        burstFrom(box, { n: 20, emojis: ['✨', '💗', '🎉', '⭐'], spread: 170 });
        confetti({ particleCount: 90, spread: 80, origin: { y: 0.6 } });
        vibrate([40, 40, 90]);
        store.set(key, true);
        track('gift');
    }

    box.addEventListener('click', (e) => {
        if (taps >= GIFT_TAPS) {
            burstFrom(box, { n: 6 });
            return;
        }
        taps++;
        paint();
        replay(box, 'shake-gift');
        paperBits(e.clientX, e.clientY, box);
        vibrate(15);
        if (taps === GIFT_TAPS) setTimeout(() => open(true), 250);
    });

    paint();
    if (taps >= GIFT_TAPS) open(false);
    return card(site.text['gift.title'], h('p', { class: 'hint', text: site.text['gift.hint'] }), box, dots, reveal);
}

// A message with a line of just "---" becomes a two-sided card: the front
// shows first, and tapping it flips it over to the back (the big reveal).
function giftReveal(message) {
    const lines = message.split('\n');
    const cut = lines.findIndex((l) => l.trim() === '---');
    if (cut < 0) return h('div', { class: 'gift-card', role: 'status', 'aria-live': 'polite', hidden: true, text: message });

    const front = lines.slice(0, cut).join('\n').trim();
    const back = lines.slice(cut + 1).join('\n').trim();
    let flipped = false;
    let burst = false;
    const live = h('p', { class: 'sr-only', 'aria-live': 'polite', text: front });
    const hint = h('span', { class: 'gift-flip-hint', text: 'Tap gara, palta 👉' });
    const btn = h('button', { class: 'gift-flip', type: 'button', 'aria-label': 'Gift card: tap to turn it over' },
        h('span', { class: 'gift-flip-inner' },
            h('span', { class: 'gift-face gift-front', 'aria-hidden': 'true' }, h('span', { text: front }), hint),
            h('span', { class: 'gift-face gift-back', 'aria-hidden': 'true', text: back })));
    btn.addEventListener('click', () => {
        flipped = !flipped;
        btn.classList.toggle('flipped', flipped);
        live.textContent = flipped ? back : front;
        if (flipped && !burst) {
            burst = true;
            setTimeout(() => burstFrom(btn, { n: 14, emojis: ['💗', '✨', '⏳', '🥰'], spread: 160 }), reducedMotion ? 0 : 450);
            vibrate([30, 30, 60]);
        }
    });
    return h('div', { class: 'gift-flip-wrap', hidden: true }, btn, live);
}

function paperBits(x, y, box) {
    if (!x && !y) {
        const r = box.getBoundingClientRect();
        x = r.left + r.width / 2;
        y = r.top + r.height / 2;
    }
    for (let i = 0; i < 7; i++) {
        const bit = h('span', { class: 'paper-bit', style: { left: x + 'px', top: y + 'px', background: pick(['#e0736b', '#fff1c9', '#f1b4af', '#cf5f57']) } });
        bit.style.setProperty('--dx', rand(-120, 120) + 'px');
        bit.style.setProperty('--dy', rand(-140, 40) + 'px');
        bit.style.setProperty('--rot', rand(-540, 540) + 'deg');
        bit.addEventListener('animationend', () => bit.remove());
        document.body.append(bit);
    }
}

// ---------- the letter ----------

function letterCard(site) {
    const full = site.text['letter.body'];
    if (!site.flags.letter || !full) return null;
    const key = `letter.${site.bsYear}`;
    const chars = graphemes(full);
    const typed = document.createTextNode('');
    const caret = h('span', { class: 'caret' });
    const body = h('div', { class: 'letter-body', 'aria-hidden': 'true' }, typed);
    const sign = h('p', { class: 'letter-sign', text: site.from ? `— ${site.from} 💗` : '💗' });
    const skip = h('button', { class: 'letter-skip', type: 'button', text: 'Sabai ekai choti padhne ⏩' });
    const el = card(site.text['letter.title'], h('p', { class: 'sr-only', text: full }), body, sign, skip);
    el.classList.add('letter');

    const speed = site.nums['letter.speed'];
    let i = 0;
    let timer = null;
    let finished = false;

    function finish(celebrate) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        typed.data = full;
        caret.remove();
        sign.classList.add('show');
        skip.hidden = true;
        if (celebrate) {
            store.set(key, true);
            burstFrom(sign, { n: 8 });
            track('letter');
        }
    }

    function step() {
        if (i >= chars.length) return finish(true);
        const ch = chars[i++];
        typed.appendData(ch);
        const pause = /[.!?]/.test(ch) ? 8 : /[,;:]/.test(ch) ? 4 : ch === '\n' ? 6 : 1;
        timer = setTimeout(step, speed * pause);
    }

    skip.addEventListener('click', () => finish(true));
    if (store.get(key, false)) {
        finish(false);
    } else {
        body.append(caret);
        onVisible(el, step, 0.3);
    }
    return el;
}

// ---------- film reel ----------
// The photos play like a little movie: a title card, then each photo rolls
// in on a film strip while its caption types itself out like a subtitle,
// and an end card. Tap the frame (or ⏸) to pause.

const TYPE_MS = 45; // per character of a caption
const TITLE_MS = 3500; // opening card
const END_MS = 5000; // closing card, then the reel closes itself

function slideshow(site, onDone) {
    const photos = site.photos || [];
    if (!site.flags.slideshow || !photos.length) return null;
    const holdMs = site.nums['slideshow.seconds'] * 1000;
    const n = photos.length;
    let i = 0;
    let typedN = 0;
    let chars = [];
    let paused = false;
    let phase = 'title';
    let timer = null;

    const icon = (d, fill) => {
        const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        s.setAttribute('viewBox', '0 0 24 24');
        s.setAttribute('aria-hidden', 'true');
        s.innerHTML = fill ? `<path d="${d}" fill="currentColor"/>` : `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
        return s;
    };
    const PLAY = 'M7 4l13 8-13 8z';
    const PAUSE = 'M8 5v14M16 5v14';

    const frames = photos.map((p) => {
        const img = h('img', { alt: p.caption || '', 'data-src': p.src, decoding: 'async' });
        img.addEventListener('load', () => img.classList.toggle('wide', img.naturalWidth > img.naturalHeight));
        return h('div', { class: 'reel-row' },
            h('span', { class: 'reel-holes' }),
            h('div', { class: 'reel-frame' }, img),
            h('span', { class: 'reel-holes' }));
    });
    const strip = h('div', { class: 'reel-strip' }, frames);
    const pausedMark = h('span', { class: 'reel-paused', hidden: true }, icon(PAUSE));
    const view = h('button', { class: 'reel-view', type: 'button', 'aria-label': 'Pause or play the photos' }, strip, pausedMark);
    const scene = h('span', { class: 'reel-scene' });
    const typed = document.createTextNode('');
    const caret = h('span', { class: 'reel-caret', text: '|' });
    const sub = h('p', { class: 'reel-sub', 'aria-hidden': 'true' }, typed, caret);
    const subSr = h('p', { class: 'sr-only', 'aria-live': 'polite' });
    const ticks = h('div', { class: 'reel-ticks', 'aria-hidden': 'true' }, photos.map(() => h('i')));
    const prevBtn = h('button', { class: 'reel-btn', type: 'button', 'aria-label': 'Previous photo' }, icon('M15 6l-6 6 6 6'));
    const pauseBtn = h('button', { class: 'reel-btn reel-btn-main', type: 'button', 'aria-label': 'Pause' }, icon(PAUSE));
    const nextBtn = h('button', { class: 'reel-btn', type: 'button', 'aria-label': 'Next photo' }, icon('M9 6l6 6-6 6'));
    const SOUND_ON = 'M4 9v6h4l5 4V5L8 9H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11';
    const SOUND_OFF = 'M4 9v6h4l5 4V5L8 9H4zM17 9l5 6M22 9l-5 6';
    const soundBtn = h('button', { class: 'reel-sound', type: 'button' });
    const paintSound = () => {
        soundBtn.replaceChildren(icon(reelMuted() ? SOUND_OFF : SOUND_ON));
        soundBtn.setAttribute('aria-label', reelMuted() ? 'Turn the song on' : 'Mute the song');
    };
    paintSound();

    const startLine = site.text['slideshow.start'] || 'Hamro kahani';
    const endLine = site.text['slideshow.end'] || 'The End… ajhai suru matra';
    const starring = site.from ? `starring ${site.name} & ${site.from}` : `starring ${site.name}`;
    const titleCard = h('div', { class: 'reel-card' },
        h('span', { class: 'reel-kicker', text: site.from ? `${site.from.toUpperCase()} PRESENTS` : 'A LITTLE MOVIE' }),
        h('p', { class: 'reel-title' + (startLine.length > 18 ? ' long' : ''), text: startLine }),
        h('span', { class: 'reel-starring', text: starring }),
        h('span', { class: 'reel-count', text: `${n} yaadharu` }));
    const endCard = h('div', { class: 'reel-card', hidden: true },
        h('p', { class: 'reel-end', text: endLine }));

    const screen = h('div', { class: 'reel' },
        h('div', { class: 'reel-head' }, h('span', { class: 'reel-name', text: 'Hamro kahani' }), h('span', { class: 'reel-head-right' }, scene, soundBtn)),
        view, sub, subSr, ticks,
        h('div', { class: 'reel-controls' }, prevBtn, pauseBtn, nextBtn),
        titleCard, endCard);

    const load = (k) => {
        const img = frames[k]?.querySelector('img');
        if (img && !img.getAttribute('src')) img.src = img.dataset.src;
    };

    function setPaused(p) {
        paused = p;
        pausedMark.hidden = !p;
        pauseBtn.replaceChildren(icon(p ? PLAY : PAUSE, p));
        pauseBtn.setAttribute('aria-label', p ? 'Play' : 'Pause');
        if (phase === 'play') duckReelSong(p);
        if (!p) schedule();
    }

    function show(k) {
        i = Math.max(0, Math.min(n - 1, k));
        if (phase === 'play') {
            load(i);
            load(i + 1);
        }
        strip.style.transform = `translateY(${-i * 100}%)`; // the strip is one row tall; rows overflow below
        frames.forEach((f, j) => f.classList.toggle('on', j === i));
        [...ticks.children].forEach((t, j) => t.className = j < i ? 'done' : j === i ? 'on' : '');
        scene.textContent = `SCENE ${i + 1} / ${n}`;
        chars = graphemes(photos[i].caption || '');
        typedN = reducedMotion ? chars.length : 0;
        typed.data = chars.slice(0, typedN).join('');
        caret.hidden = typedN >= chars.length;
        subSr.textContent = photos[i].caption || '';
        schedule();
    }

    function schedule() {
        clearTimeout(timer);
        if (phase !== 'play' || paused) return;
        if (typedN < chars.length) {
            timer = setTimeout(() => {
                typedN++;
                typed.data = chars.slice(0, typedN).join('');
                caret.hidden = typedN >= chars.length;
                schedule();
            }, TYPE_MS);
        } else if (!reducedMotion) {
            timer = setTimeout(() => go(1), holdMs);
        }
    }

    function go(d) {
        if (i + d >= n) return end();
        show(i + d);
    }

    // The opening card shows for a moment, then the photos roll.
    function start() {
        playReelSong();
        phase = 'title';
        titleCard.hidden = false;
        endCard.hidden = true;
        load(0);
        load(1);
        clearTimeout(timer);
        timer = setTimeout(() => {
            phase = 'play';
            titleCard.hidden = true;
            setPaused(false);
            show(0);
        }, TITLE_MS);
    }

    function end() {
        phase = 'end';
        clearTimeout(timer);
        endCard.hidden = false;
        stopReelSong(END_MS / 1000);
        track('reel');
        timer = setTimeout(() => onDone?.(), END_MS);
    }

    view.addEventListener('click', () => phase === 'play' && setPaused(!paused));
    pauseBtn.addEventListener('click', () => phase === 'play' && setPaused(!paused));
    prevBtn.addEventListener('click', () => phase === 'play' && show(i - 1));
    nextBtn.addEventListener('click', () => phase === 'play' && go(1));

    // Load the first photos once the card comes near the screen.
    soundBtn.addEventListener('click', () => { setReelMuted(!reelMuted()); paintSound(); });
    show(0);

    return { el: screen, start, destroy: () => { clearTimeout(timer); stopReelSong(0.3); } };
}

// ---------- memories: a button that opens the reel, then the photo wall ----------

function memoriesSection(site, onStart) {
    const photos = site.photos || [];
    if (!photos.length) return null;
    const seenKey = `reel.${site.bsYear}.seen`;
    const wall = polaroidWall({ ...site, flags: { ...site.flags, photos: true } });
    // Bubu and Dudu jump inside the button, one on each side of the label.
    const duoImg = (cls, src) => h('span', { class: 'duo ' + cls, 'aria-hidden': 'true' }, h('span', { class: 'duo-crop' }, h('img', { src, alt: '' })));
    const openBtn = h('button', { class: 'memories-btn', type: 'button', 'aria-label': 'Hamro yaad haru: play the photo movie' },
        duoImg('duo-panda', '/assets/during/duo-panda.gif'),
        h('span', { class: 'memories-label' },
            h('span', { class: 'memories-play', text: '▶️' }),
            h('span', { class: 'memories-text', text: 'HAMRO YAAD HARU' })),
        duoImg('duo-bear', '/assets/during/duo-bear.gif'));
    const again = h('button', { class: 'btn btn-soft memories-again', type: 'button', text: '▶️ Feri herne' });
    const duo = openBtn;
    const el = h('section', { class: 'memories' }, duo, wall, again);
    let reel = null;
    let overlay = null;

    function showWall(scroll) {
        duo.hidden = true;
        wall.hidden = false;
        wall.classList.add('in');
        again.hidden = false;
        if (scroll) wall.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' });
    }

    function onKey(e) {
        if (e.key === 'Escape') close();
    }

    function open() {
        if (!site.flags.slideshow) return showWall(true);
        onStart?.();
        reel = slideshow(site, close);
        const closeBtn = h('button', { class: 'reel-close', type: 'button', 'aria-label': 'Close the photo movie', text: '✕' });
        closeBtn.addEventListener('click', close);
        overlay = h('div', { class: 'reel-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': site.text['slideshow.title'] }, closeBtn, reel.el);
        document.body.append(overlay);
        document.body.classList.add('reel-open');
        addEventListener('keydown', onKey);
        reel.start();
        closeBtn.focus();
    }

    function close(silent) {
        if (!overlay) return;
        removeEventListener('keydown', onKey);
        reel.destroy();
        overlay.remove();
        overlay = reel = null;
        document.body.classList.remove('reel-open');
        if (silent === true) return;
        store.set(seenKey, true);
        showWall(true);
    }

    openBtn.addEventListener('click', open);
    again.addEventListener('click', open);
    onVisible(el, () => preloadReelSong().catch(() => {}), 0.05);

    if (store.get(seenKey, false)) {
        showWall(false);
    } else {
        wall.hidden = true;
        again.hidden = true;
    }
    return { el, destroy: () => close(true) };
}
