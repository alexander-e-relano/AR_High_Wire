export function createAudio() {
    let ctx = null;
    let master = null;
    let limiter = null;
    let musicBus = null;
    let sfxBus = null;
    let musicDuck = null;
    let unlocked = false;
    let muted = localStorage.getItem("highwire-mute") === "1";
    let sfxVolume = readVolume("highwire-volume", 0.7);
    let musicVolume = readVolume("highwire-music", 0.55);
    let mode = "menu";
    let paused = false;
    let musicTimer = 0;
    let musicStep = 0;
    let musicNodes = [];
    let creak = null;
    const voices = [];
    const log = [];
    window.highWireAudioLog = log;

    const MENU = [392, 494, 440, 523, 392, 330, 349, 392];
    const ROUND = [523, 659, 784, 659, 587, 740, 880, 740, 523, 698, 784, 698, 659, 587, 523, 494];
    const TENSE = [587, 622, 659, 698, 740, 784, 831, 880];

    function readVolume(key, fallback) {
        const stored = localStorage.getItem(key);
        if (stored == null || stored === "") return fallback;
        const raw = Number(stored);
        if (!Number.isFinite(raw)) return fallback;
        return Math.max(0, Math.min(1, raw));
    }

    function note(kind, name, extra) {
        log.push({ t: performance.now(), kind, name, mode, paused, ctx: ctx?.state || "none", ...extra });
        if (log.length > 400) log.splice(0, log.length - 400);
    }

    function ensure() {
        if (ctx) return;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -10;
        limiter.knee.value = 8;
        limiter.ratio.value = 8;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.12;
        master = ctx.createGain();
        musicBus = ctx.createGain();
        sfxBus = ctx.createGain();
        musicDuck = ctx.createGain();
        musicDuck.gain.value = 1;
        musicBus.connect(musicDuck);
        musicDuck.connect(master);
        sfxBus.connect(master);
        master.connect(limiter);
        limiter.connect(ctx.destination);
        apply(false);
        for (let i = 0; i < 10; i++) voices.push(makeVoice());
        creak = makeCreak();
    }

    function makeVoice() {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        gain.gain.value = 0;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(sfxBus);
        osc.start();
        return { osc, filter, gain, busyUntil: 0, noise: null };
    }

    function makeCreak() {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.value = 90;
        filter.type = "bandpass";
        filter.frequency.value = 420;
        filter.Q.value = 4;
        gain.gain.value = 0;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(sfxBus);
        osc.start();
        return { osc, filter, gain };
    }

    function apply(persist) {
        if (master) {
            const now = ctx.currentTime;
            master.gain.setTargetAtTime(muted ? 0 : 1, now, 0.02);
            sfxBus.gain.setTargetAtTime(sfxVolume, now, 0.02);
            const musicLevel = paused ? musicVolume * 0.18 : musicVolume;
            musicBus.gain.setTargetAtTime(musicLevel, now, 0.04);
        }
        if (persist) {
            localStorage.setItem("highwire-mute", muted ? "1" : "0");
            localStorage.setItem("highwire-volume", String(sfxVolume));
            localStorage.setItem("highwire-music", String(musicVolume));
        }
    }

    function freeVoice() {
        const now = ctx.currentTime;
        let best = voices[0];
        for (const voice of voices) {
            if (voice.busyUntil <= now) return voice;
            if (voice.busyUntil < best.busyUntil) best = voice;
        }
        return best;
    }

    function tone(freq, dur, type, gain, slide, bus) {
        if (!ctx || muted) return;
        const now = ctx.currentTime;
        if (bus === "music") {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, now);
            if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), now + dur);
            g.gain.setValueAtTime(0.0001, now);
            g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.012);
            g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
            osc.connect(g);
            g.connect(musicBus);
            osc.start(now);
            osc.stop(now + dur + 0.03);
            osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch { /* already gone */ } };
            musicNodes.push(osc);
            if (musicNodes.length > 24) musicNodes.splice(0, musicNodes.length - 24);
            return;
        }
        const voice = freeVoice();
        voice.filter.type = "lowpass";
        voice.filter.frequency.setValueAtTime(4200, now);
        voice.osc.type = type;
        voice.osc.frequency.cancelScheduledValues(now);
        voice.osc.frequency.setValueAtTime(freq, now);
        if (slide) voice.osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), now + dur);
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(0.0001, now);
        voice.gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.01);
        voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        voice.busyUntil = now + dur;
    }

    function noise(dur, gain, freq) {
        if (!ctx || muted) return;
        const now = ctx.currentTime;
        const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(gain, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(filter);
        filter.connect(g);
        g.connect(sfxBus);
        src.start(now);
        src.onended = () => { try { src.disconnect(); filter.disconnect(); g.disconnect(); } catch { /* already gone */ } };
    }

    function duck(seconds) {
        if (!musicDuck || !ctx) return;
        const now = ctx.currentTime;
        musicDuck.gain.cancelScheduledValues(now);
        musicDuck.gain.setTargetAtTime(0.22, now, 0.02);
        musicDuck.gain.setTargetAtTime(1, now + seconds, 0.08);
    }

    function stopMusicClock() {
        if (musicTimer) {
            clearTimeout(musicTimer);
            musicTimer = 0;
        }
    }

    function scheduleMusic() {
        stopMusicClock();
        if (!ctx || !unlocked) return;
        const tense = mode === "tension";
        const round = mode === "round" || tense;
        const stepMs = tense ? 150 : round ? 190 : 280;
        const scale = tense ? TENSE : round ? ROUND : MENU;
        const noteFreq = scale[musicStep % scale.length];
        const lead = round ? 0.034 : 0.02;
        tone(noteFreq, round ? 0.16 : 0.2, "triangle", lead, 0, "music");
        if (round) tone(noteFreq * 2, 0.08, "sine", 0.012, 0, "music");
        if (musicStep % 2 === 0) tone(round ? 98 : 110, 0.18, "sine", round ? 0.03 : 0.016, 0, "music");
        if (round && musicStep % 2 === 1) tone(196, 0.06, "square", 0.008, 0, "music");
        if (tense && musicStep % 4 === 0) tone(noteFreq * 1.5, 0.12, "sawtooth", 0.01, noteFreq, "music");
        musicStep++;
        musicTimer = setTimeout(scheduleMusic, stepMs);
    }

    function startMusic(next) {
        ensure();
        if (!ctx || !unlocked) return;
        mode = next || mode;
        if (!musicTimer) {
            musicStep = 0;
            scheduleMusic();
            note("music", "start", { mode });
        } else {
            note("music", "mode", { mode });
        }
    }

    function sfx(name, play) {
        ensure();
        if (!unlocked) return;
        play();
        note("sfx", name);
    }

    return {
        unlock() {
            ensure();
            if (!ctx) return;
            if (ctx.state === "suspended") ctx.resume();
            if (!unlocked) {
                unlocked = true;
                note("unlock", "gesture");
                startMusic(mode);
            }
        },
        startMenu() { startMusic("menu"); },
        startRound() { startMusic("round"); },
        setTension(on) {
            if (!unlocked) return;
            const next = on ? "tension" : (mode === "menu" ? "menu" : "round");
            if (next !== mode) startMusic(next);
        },
        stopAmbient() {
            stopMusicClock();
            mode = "menu";
            note("music", "stop");
            if (unlocked) startMusic("menu");
        },
        startAmbient() { this.startRound(); },
        setPaused(value) {
            paused = !!value;
            apply(false);
            note("music", paused ? "pause" : "resume");
        },
        setLean(lean, wobbling) {
            if (!creak || !ctx || muted) return;
            const mag = Math.min(1.2, Math.abs(lean || 0));
            const amount = mag < 0.08 ? 0 : (0.004 + mag * 0.018 + (wobbling ? 0.012 : 0));
            const now = ctx.currentTime;
            creak.gain.gain.setTargetAtTime(amount, now, 0.05);
            creak.osc.frequency.setTargetAtTime(70 + mag * 80, now, 0.05);
            creak.filter.frequency.setTargetAtTime(280 + mag * 520, now, 0.05);
        },
        beep(kind) {
            sfx(kind === "go" ? "go" : "countdown", () => {
                if (kind === "go") tone(660, 0.28, "square", 0.05);
                else tone(420, 0.16, "square", 0.04);
            });
        },
        whoosh() { sfx("whoosh", () => { noise(0.22, 0.06, 1400); tone(240, 0.18, "sawtooth", 0.018, 90); }); },
        wind() { sfx("telegraph", () => { tone(180, 0.28, "sawtooth", 0.02, 260); noise(0.18, 0.025, 900); }); },
        coin() { sfx("coin", () => { tone(880, 0.12, "sine", 0.05, 1320); tone(1320, 0.16, "triangle", 0.025); }); },
        shield() { sfx("shield", () => tone(180, 0.32, "sine", 0.045, 340)); },
        fall() {
            duck(0.55);
            sfx("fall", () => { noise(0.38, 0.07, 280); tone(420, 0.32, "sawtooth", 0.03, 90); });
        },
        gasp() { sfx("gasp", () => noise(0.26, 0.045, 600)); },
        cheer() {
            duck(0.7);
            sfx("cheer", () => { noise(0.5, 0.05, 900); tone(520, 0.28, "triangle", 0.025, 740); });
        },
        dash() { sfx("dash", () => { noise(0.16, 0.05, 1800); tone(320, 0.12, "triangle", 0.03, 640); }); },
        deflect() { sfx("deflect", () => { tone(740, 0.14, "square", 0.035, 1180); noise(0.12, 0.04, 2200); }); },
        encore() { sfx("encore", () => { tone(392, 0.22, "triangle", 0.04, 784); tone(523, 0.28, "sine", 0.025); }); },
        bump() { sfx("bump", () => { noise(0.12, 0.045, 400); tone(160, 0.1, "square", 0.025); }); },
        rune() { sfx("rune", () => tone(660, 0.16, "sine", 0.04, 990)); },
        gust() { sfx("gust", () => noise(0.36, 0.04, 700)); },
        wobble() { sfx("lean-warning", () => tone(140, 0.18, "sawtooth", 0.03, 90)); },
        save() { sfx("save", () => tone(520, 0.16, "triangle", 0.035, 780)); },
        hop() { sfx("hop", () => { tone(280, 0.1, "triangle", 0.03, 520); noise(0.08, 0.025, 700); }); },
        land() { sfx("land", () => { noise(0.1, 0.04, 320); tone(180, 0.1, "triangle", 0.025, 90); }); },
        step(speed) {
            const pace = Math.max(0.2, Math.min(1.6, Math.abs(speed || 0.15) / 0.155));
            sfx("step", () => noise(0.04, 0.012 + pace * 0.012, 420 + pace * 80));
        },
        respawn() { sfx("respawn", () => { tone(240, 0.16, "sine", 0.03, 480); noise(0.12, 0.03, 500); }); },
        click() { sfx("click", () => tone(640, 0.05, "square", 0.02)); },
        stars(count) {
            const n = Math.max(0, Math.min(3, count || 0));
            sfx("stars", () => {
                for (let i = 0; i < n; i++) tone(523 + i * 132, 0.16, "triangle", 0.03);
            });
        },
        clear() {
            duck(0.8);
            sfx("fanfare", () => {
                tone(523, 0.18, "triangle", 0.04);
                tone(659, 0.22, "triangle", 0.035);
                tone(784, 0.32, "sine", 0.03);
            });
        },
        fail() { sfx("fail", () => { tone(196, 0.32, "sawtooth", 0.03, 90); noise(0.28, 0.04, 240); }); },
        setMuted(value) { muted = !!value; apply(true); },
        setVolume(value) { sfxVolume = Math.max(0, Math.min(1, Number(value) || 0)); apply(true); },
        setMusicVolume(value) { musicVolume = Math.max(0, Math.min(1, Number(value) || 0)); apply(true); },
        state() { return { muted, volume: sfxVolume, music: musicVolume, unlocked, mode, paused }; }
    };
}
