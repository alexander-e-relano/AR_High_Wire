export function createAudio() {
    let ctx = null;
    let master = null;
    let ambient = null;
    let muted = localStorage.getItem("highwire-mute") === "1";
    let volume = Number(localStorage.getItem("highwire-volume") || "0.7");
    const phrase = [392, 494, 587, 494, 440, 523, 659, 523];

    function ensure() {
        if (ctx) return;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : volume;
        master.connect(ctx.destination);
    }

    function apply() {
        if (!master) return;
        master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.02);
        localStorage.setItem("highwire-mute", muted ? "1" : "0");
        localStorage.setItem("highwire-volume", String(volume));
    }

    function tone(freq, dur, type, gain, slide) {
        if (!ctx || muted) return;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), ctx.currentTime + dur);
        g.gain.setValueAtTime(gain, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
        osc.connect(g);
        g.connect(master);
        osc.start();
        osc.stop(ctx.currentTime + dur + 0.02);
    }

    function noise(dur, gain, hp) {
        if (!ctx || muted) return;
        const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = hp;
        const g = ctx.createGain();
        g.gain.setValueAtTime(gain, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
        src.connect(filter);
        filter.connect(g);
        g.connect(master);
        src.start();
    }

    function schedulePhrase(state) {
        if (!ctx || !ambient) return;
        const now = ctx.currentTime;
        const note = phrase[state.step % phrase.length];
        tone(note, 0.18, "triangle", 0.028);
        tone(note * 2, 0.12, "sine", 0.012);
        state.step++;
        ambient.timer = setTimeout(() => schedulePhrase(state), 280);
        if (state.step % 4 === 0) noise(0.18, 0.012, 700);
        void now;
    }

    return {
        unlock() {
            ensure();
            if (ctx && ctx.state === "suspended") ctx.resume();
        },
        startAmbient() {
            ensure();
            if (!ctx || ambient) return;
            const crowd = ctx.createOscillator();
            const crowdGain = ctx.createGain();
            crowd.type = "sawtooth";
            crowd.frequency.value = 92;
            crowdGain.gain.value = 0.008;
            crowd.connect(crowdGain);
            crowdGain.connect(master);
            crowd.start();
            ambient = { crowd, step: 0, timer: 0 };
            schedulePhrase(ambient);
        },
        stopAmbient() {
            if (!ambient) return;
            clearTimeout(ambient.timer);
            try { ambient.crowd.stop(); } catch { /* already stopped */ }
            ambient = null;
        },
        beep(kind) {
            ensure();
            if (kind === "go") tone(660, 0.28, "square", 0.06);
            else tone(420, 0.16, "square", 0.05);
        },
        whoosh() { ensure(); noise(0.22, 0.08, 1400); tone(240, 0.18, "sawtooth", 0.02, 90); },
        coin() { ensure(); tone(880, 0.12, "sine", 0.06, 1320); tone(1320, 0.16, "triangle", 0.03); },
        shield() { ensure(); tone(180, 0.35, "sine", 0.05, 320); },
        fall() { ensure(); noise(0.4, 0.1, 280); tone(140, 0.35, "sawtooth", 0.04, 50); },
        cheer() { ensure(); noise(0.55, 0.07, 900); tone(520, 0.3, "triangle", 0.03, 740); },
        gasp() { ensure(); noise(0.28, 0.06, 600); },
        dash() { ensure(); noise(0.16, 0.07, 1800); tone(320, 0.12, "triangle", 0.04, 640); },
        deflect() { ensure(); tone(740, 0.14, "square", 0.04, 1180); noise(0.12, 0.05, 2200); },
        encore() { ensure(); tone(392, 0.22, "triangle", 0.05, 784); tone(523, 0.28, "sine", 0.03); },
        bump() { ensure(); noise(0.12, 0.06, 400); tone(160, 0.1, "square", 0.03); },
        rune() { ensure(); tone(660, 0.16, "sine", 0.05, 990); },
        gust() { ensure(); noise(0.4, 0.05, 700); },
        wind() { ensure(); tone(180, 0.2, "sawtooth", 0.02, 140); },
        wobble() { ensure(); tone(140, 0.18, "sawtooth", 0.035, 90); },
        save() { ensure(); tone(520, 0.16, "triangle", 0.04, 780); },
        step() { ensure(); noise(0.05, 0.025, 480); },
        land() { ensure(); noise(0.1, 0.05, 320); tone(180, 0.1, "triangle", 0.03, 90); },
        clear() { ensure(); tone(523, 0.18, "triangle", 0.05); tone(659, 0.22, "triangle", 0.04); tone(784, 0.32, "sine", 0.035); },
        fail() { ensure(); tone(196, 0.35, "sawtooth", 0.04, 90); noise(0.3, 0.05, 240); },
        setMuted(value) { muted = !!value; apply(); },
        setVolume(value) { volume = Math.max(0, Math.min(1, value)); apply(); },
        state() { return { muted, volume }; }
    };
}
