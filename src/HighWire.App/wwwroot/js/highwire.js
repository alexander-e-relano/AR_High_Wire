(function () {
    const keys = new Set();
    const held = { left: false, right: false };
    let taps = { up: false, down: false, shield: false, dash: false, encore: false };
    const heldLean = { left: false, right: false };
    let stageIndex = 1;
    let difficulty = 1;
    let daily = false;
    let runningDaily = false;
    let running = false;
    let paused = false;
    let raf = 0;
    let last = 0;
    let acc = 0;
    let dotnet = null;
    let showFps = false;
    let fps = 0;
    let frames = 0;
    let fpsStamp = 0;
    let ended = false;
    let lastSnap = null;
    let stage = null;
    let audio = null;
    let quality = "high";
    let countdown = 0;
    let hintTimer = 0;
    let preview = false;
    let loopId = 0;
    let coachStep = 0;
    let forceTouchOn = false;
    let lastFoot = 0;
    let frameTimes = [];
    let starting = false;
    let replay = false;
    let launched = null;
    let testDraw = true;

    function testing() {
        return new URLSearchParams(location.search).get("test") === "1";
    }

    const STEP = 1000 / 60;
    const OBJECTIVES = [
        "",
        "Finish without falling",
        "Finish without using shield",
        "Finish with every coin collected",
        "Finish without falling",
        "Finish without falling"
    ];

    function readProgress() {
        const fallback = { unlock: 1, difficulty: 1, stars: {}, best: {}, awards: [] };
        try {
            const parsed = JSON.parse(localStorage.getItem("highwire-progress") || "{}");
            if (!parsed || typeof parsed !== "object") return fallback;
            const unlock = Number(parsed.unlock);
            const difficulty = Number(parsed.difficulty);
            const stars = {};
            if (parsed.stars && typeof parsed.stars === "object" && !Array.isArray(parsed.stars)) {
                for (const [key, value] of Object.entries(parsed.stars)) {
                    const n = Number(value);
                    if (Number.isFinite(n)) stars[key] = Math.max(0, Math.min(3, Math.round(n)));
                }
            }
            const best = {};
            if (parsed.best && typeof parsed.best === "object" && !Array.isArray(parsed.best)) {
                for (const [key, value] of Object.entries(parsed.best)) {
                    const n = Number(value);
                    if (Number.isFinite(n) && n >= 0) best[key] = n;
                }
            }
            return {
                unlock: Number.isFinite(unlock) ? Math.max(1, Math.min(5, unlock)) : 1,
                difficulty: Number.isFinite(difficulty) ? Math.max(0, Math.min(2, difficulty)) : 1,
                stars,
                best,
                awards: Array.isArray(parsed.awards) ? parsed.awards.filter(id => typeof id === "string") : []
            };
        } catch {
            return fallback;
        }
    }

    function unlock(progress, id) {
        if (!progress.awards.includes(id)) progress.awards.push(id);
    }

    function dailySeed() {
        const now = new Date();
        return now.getUTCFullYear() * 10000 + (now.getUTCMonth() + 1) * 100 + now.getUTCDate();
    }

    function showStageIntro() {
        const el = document.getElementById("stage-intro");
        if (!el) return;
        const names = ["", "Calm span", "Gust line", "Swaying ropes", "Pendulum run", "Finale"];
        const twists = ["", "Blades and a gentle lean.", "Gusts push after the flags rise.", "The ropes sway on a fixed rhythm.", "Pendulums mark, then strike.", "Every hazard, all at once."];
        el.hidden = false;
        el.textContent = "Stage " + stageIndex + " · " + names[stageIndex] + " — " + twists[stageIndex];
        setTimeout(() => { el.hidden = true; }, 1600);
    }

    function readBest() {
        try {
            const parsed = JSON.parse(localStorage.getItem("highwire-best") || "{}");
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
            const score = Number(parsed.score);
            const time = parsed.time == null ? null : Number(parsed.time);
            return {
                score: Number.isFinite(score) && score > 0 ? score : 0,
                time: time != null && Number.isFinite(time) && time > 0 ? time : null
            };
        } catch { return {}; }
    }

    function flag(name) { return localStorage.getItem("highwire-" + name) === "1"; }

    function hashScreen() { return (location.hash || "").replace(/^#\/?/, ""); }

    function baseUrl() {
        return document.querySelector("base")?.href || (location.origin + "/");
    }

    async function ensureStage() {
        if (stage) return;
        const canvas = document.getElementById("stage");
        const mod = await import(new URL("js/scene3d.js", baseUrl()).href);
        const audioMod = await import(new URL("js/audio.js", baseUrl()).href);
        const storedQuality = localStorage.getItem("highwire-quality");
        quality = storedQuality === "low" || storedQuality === "high" ? storedQuality : defaultQuality();
        stage = mod.createStage(canvas, quality);
        if (!audio) {
            audio = audioMod.createAudio();
            window.highWireAudio = audio;
        }
        window.highWireQuality = quality;
        window.highWirePerf = () => stage?.perf?.();
        if (!canvas.dataset.hopBound) {
            canvas.addEventListener("pointerdown", onCanvasPointer);
            canvas.dataset.hopBound = "1";
        }
    }

    function defaultQuality() {
        return (matchMedia("(pointer: coarse)").matches || window.innerWidth < 960) ? "low" : "high";
    }

    function paintFps() {
        const meter = document.getElementById("fps");
        if (!meter) return;
        if (!showFps) {
            meter.hidden = true;
            meter.textContent = "";
            return;
        }
        const sorted = frameTimes.slice().sort((a, b) => a - b);
        const avgDt = frameTimes.length ? frameTimes.reduce((s, v) => s + v, 0) / frameTimes.length : 16;
        const lowIndex = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * 0.99)));
        const lowDt = sorted.length ? sorted[lowIndex] : avgDt;
        const currentDt = frameTimes.length ? frameTimes[frameTimes.length - 1] : avgDt;
        const current = Math.max(fps, 1000 / Math.max(1, currentDt));
        const canvas = document.getElementById("stage");
        const res = canvas ? canvas.width + "×" + canvas.height : "—";
        meter.hidden = false;
        const fmt = (n) => (n < 10 ? n.toFixed(1) : String(Math.round(n)));
        meter.textContent = fmt(current) + " fps · avg " + fmt(1000 / Math.max(1, avgDt)) + " · 1% " + fmt(1000 / Math.max(1, lowDt)) + " · " + (window.highWireQuality || quality) + " · " + res;
        window.highWireFpsDetail = meter.textContent;
    }

    function resetHud() {
        const timer = document.getElementById("timer");
        if (timer) timer.textContent = "1:00";
        const tries = document.getElementById("tries");
        const gold = document.getElementById("gold");
        const combo = document.getElementById("combo");
        if (tries) tries.textContent = "3";
        if (gold) gold.textContent = "0";
        if (combo) combo.textContent = "0";
        const leanRead = document.getElementById("lean-read");
        if (leanRead) leanRead.textContent = "Steady";
        const names = ["", "Calm span", "Gust line", "Swaying ropes", "Pendulum run", "Finale"];
        const diffs = ["easy", "normal", "hard"];
        const stageLabel = document.getElementById("stage-label");
        if (stageLabel) stageLabel.textContent = (names[stageIndex] || "Stage") + " · " + (diffs[difficulty] || "normal");
        const board = document.getElementById("board");
        if (board) {
            board.innerHTML = ["You", "Wren", "Holt", "Sable"].map(name =>
                `<div class="${name === "You" ? "you" : ""}"><span>${name}</span><span>600</span></div>`
            ).join("");
        }
        const progress = document.getElementById("rope-progress");
        if (progress) progress.style.width = "0%";
    }

    function updateHud(snap) {
        const timer = document.getElementById("timer");
        if (!timer || !snap) return;
        const left = Math.max(0, snap.timeLeft);
        const m = Math.floor(left / 60);
        const s = Math.floor(left % 60).toString().padStart(2, "0");
        timer.textContent = m + ":" + s;
        const tries = document.getElementById("tries");
        const gold = document.getElementById("gold");
        if (tries) tries.textContent = String(snap.hud.tries);
        if (gold) gold.textContent = String(snap.hud.coins);
        setAbility("ability-hop", "Hop", true, 0, 1, false);
        setAbility("ability-shield", snap.hud.shield > 0 ? snap.hud.shield.toFixed(1) + "s" : "Shield", snap.hud.cooldown <= 0 || snap.hud.shield > 0, snap.hud.cooldown, snap.hud.cooldownMax || 12, snap.hud.shield > 0);
        setAbility("ability-dash", snap.hud.dashCooldown > 0 ? Math.ceil(snap.hud.dashCooldown) + "s" : "Dash", snap.hud.dashCooldown <= 0, snap.hud.dashCooldown, snap.hud.dashCooldownMax || 6, false);
        setAbility("ability-encore", snap.hud.encoreReady ? "Encore" : "Spent", snap.hud.encoreReady, snap.hud.encoreReady ? 0 : 1, 1, snap.hud.encore > 0);
        const haste = document.getElementById("haste");
        if (haste) haste.textContent = snap.hud.haste > 0 ? snap.hud.haste.toFixed(1) + "s" : "—";
        const me = (snap.walkers || []).find(w => w.player);
        const combo = document.getElementById("combo");
        if (combo) combo.textContent = String(me?.combo || 0);
        const stageLabel = document.getElementById("stage-label");
        if (stageLabel) stageLabel.textContent = (snap.stageName || "Stage") + " · " + (snap.difficulty || "");
        const needle = document.getElementById("balance-needle");
        const gauge = document.getElementById("balance");
        const leanRead = document.getElementById("lean-read");
        if (needle && me) {
            const lean = Math.max(-1.2, Math.min(1.2, me.lean || 0));
            needle.style.transform = "rotate(" + (lean * 58) + "deg)";
            const mag = Math.abs(lean);
            const wobbleAt = snap.wobbleAt || 0.45;
            const fallAt = snap.fallAt || 1;
            needle.style.background = mag >= fallAt * 0.85 ? "#ff5a4a" : mag >= wobbleAt ? "#ffb040" : "#fff4d4";
            gauge?.classList.toggle("wobble", !!me.wobbling);
            gauge?.classList.toggle("danger", mag >= wobbleAt);
            if (leanRead) {
                if (me.mood === "falling") leanRead.textContent = "Falling";
                else if (mag >= wobbleAt) leanRead.textContent = lean > 0 ? "Lean left" : "Lean right";
                else if (mag >= wobbleAt * 0.55) leanRead.textContent = lean > 0 ? "Right" : "Left";
                else leanRead.textContent = "Steady";
            }
        }
        const prog = document.getElementById("rope-progress");
        if (prog && me) prog.style.width = Math.round(Math.max(0, Math.min(1, me.x)) * 100) + "%";
        (snap.walkers || []).forEach(walker => {
            const mark = document.getElementById("mark-" + walker.id);
            if (!mark) return;
            mark.style.left = Math.round(Math.max(0, Math.min(1, walker.x)) * 100) + "%";
            mark.hidden = walker.mood === "eliminated";
        });
        const board = document.getElementById("board");
        if (board) {
            board.innerHTML = (snap.hud.board || []).map(row => {
                const cls = (row.player ? "you " : "") + (row.eliminated ? "out" : "");
                const mark = row.finished ? " · safe" : row.eliminated ? " · out" : "";
                return `<div class="${cls}"><span>${row.name}${mark}</span><span>${row.score}</span></div>`;
            }).join("");
        }
        updateCoach(snap, me);
        updateBanner(me);
    }

    function setAbility(id, label, ready, cooldown, max, active) {
        const el = document.getElementById(id);
        if (!el) return;
        const text = el.querySelector("strong");
        if (text) text.textContent = label;
        el.classList.toggle("cooling", !ready);
        el.classList.toggle("active", !!active);
        const sweep = el.querySelector(".sweep");
        if (sweep) {
            const t = max > 0 ? Math.max(0, Math.min(1, cooldown / max)) : 0;
            sweep.style.setProperty("--cool", String(t));
        }
    }

    function showFloaters(items) {
        const root = document.getElementById("floaters");
        if (!root) return;
        root.innerHTML = (items || []).map(f =>
            `<span style="left:${f.x}%;top:${f.y}%;opacity:${Math.max(0, f.life)}">${f.text}</span>`
        ).join("");
    }

    function updateCoach(snap, me) {
        const el = document.getElementById("coach");
        if (!el) return;
        if (!running || paused || stageIndex !== 1 || localStorage.getItem("highwire-coach") === "1" || !me) {
            el.hidden = true;
            return;
        }
        if (me.x > 0.42) {
            localStorage.setItem("highwire-coach", "1");
            el.hidden = true;
            return;
        }
        if (coachStep === 0 && me.x > 0.08) coachStep = 1;
        if (coachStep === 1 && (snap.telegraphs || []).some(t => t.lane === Math.round(me.lane))) coachStep = 2;
        if (coachStep === 2 && me.lane !== 1) coachStep = 3;
        if (coachStep >= 2 && me.wobbling) coachStep = 3;
        if (coachStep >= 3 && !me.wobbling && me.x > 0.28) {
            localStorage.setItem("highwire-coach", "1");
            el.hidden = true;
            return;
        }
        const lines = [
            "Hold D to walk toward the finish.",
            "A rope is lighting. Hop with Q or S, or click the next rope.",
            "Watch the lean. Hold the opposite arrow to recover.",
            "Good. Keep the needle near the middle."
        ];
        el.hidden = false;
        el.textContent = lines[Math.min(coachStep, lines.length - 1)];
    }

    function updateBanner(me) {
        const banner = document.getElementById("banner");
        const skip = document.getElementById("skip");
        if (!banner || !skip || !me) return;
        if (me.mood === "eliminated") {
            banner.hidden = false;
            banner.textContent = "You're out";
            skip.hidden = false;
        } else if (me.mood === "finished") {
            banner.hidden = false;
            banner.textContent = "Safe on the far platform";
            skip.hidden = false;
        } else {
            banner.hidden = true;
            skip.hidden = true;
        }
    }

    function react(snap) {
        if (!snap?.events) return;
        stage.handleEvents(snap.events, snap);
        for (const ev of snap.events) {
            if (ev.kind === "launch") audio.whoosh();
            else if (ev.kind === "coin" && ev.walker === 0) audio.coin();
            else if (ev.kind === "shield" && ev.walker === 0) audio.shield();
            else if (ev.kind === "hit") { audio.fall(); audio.gasp(); }
            else if (ev.kind === "finish") audio.cheer();
            else if (ev.kind === "dash" && ev.walker === 0) audio.dash();
            else if (ev.kind === "deflect") audio.deflect();
            else if (ev.kind === "encore" && ev.walker === 0) audio.encore();
            else if (ev.kind === "bump") audio.bump();
            else if (ev.kind === "rune" && ev.walker === 0) audio.rune();
            else if (ev.kind === "gust") audio.gust();
            else if (ev.kind === "telegraph") audio.wind();
            else if (ev.kind === "wobble" && ev.walker === 0) audio.wobble();
            else if (ev.kind === "save" && ev.walker === 0) audio.save();
            else if (ev.kind === "balancefall" && ev.walker === 0) audio.fall();
            else if (ev.kind === "jump" && ev.walker === 0) audio.hop();
            else if (ev.kind === "land" && ev.walker === 0) audio.land();
            else if (ev.kind === "step" && ev.walker === 0) {
                const walker = (snap.walkers || []).find(w => w.player);
                audio.step(walker?.speed || 0.15);
            }
            else if (ev.kind === "respawn" && ev.walker === 0) audio.respawn();
            else if (ev.kind === "eliminate" && ev.walker === 0) audio.fail();
        }
        const me = (snap.walkers || []).find(w => w.player);
        if (me) audio.setLean(me.lean || 0, !!me.wobbling);
        if (snap.timeLeft <= 10) audio.setTension(true);
        else audio.setTension(false);
        window.highWireEvents = snap.events;
        window.highWirePerf = () => stage?.perf?.();
    }

    function inputMask() {
        let mask = 0;
        if (keys.has("KeyA") || held.left) mask |= 1;
        if (keys.has("KeyD") || held.right) mask |= 2;
        if (taps.up) mask |= 4;
        if (taps.down) mask |= 8;
        if (taps.shield) mask |= 16;
        if (taps.dash) mask |= 32;
        if (taps.encore) mask |= 64;
        if (keys.has("ArrowLeft") || heldLean.left) mask |= 128;
        if (keys.has("ArrowRight") || heldLean.right) mask |= 256;
        taps = { up: false, down: false, shield: false, dash: false, encore: false };
        return mask;
    }

    function setPaused(next) {
        if (!running || ended) return;
        paused = next;
        if (paused) {
            // Keyboard state stays current on Escape so a key that is still held
            // keeps walking after Resume. Blur and a hidden tab clear it, because
            // the matching keyup may never arrive.
            taps = { up: false, down: false, shield: false, dash: false, encore: false };
            held.left = held.right = false;
            heldLean.left = heldLean.right = false;
        }
        audio?.setPaused(paused);
        DotNet.invokeMethod("HighWire.App", "SetPaused", paused);
        const overlay = document.getElementById("pause");
        if (overlay) overlay.hidden = !paused;
    }

    function clearHeldInput() {
        keys.clear();
        held.left = held.right = false;
        heldLean.left = heldLean.right = false;
        taps = { up: false, down: false, shield: false, dash: false, encore: false };
    }

    function finishRound(snap) {
        if (ended) return;
        ended = true;
        running = false;
        audio?.stopAmbient();
        const results = DotNet.invokeMethod("HighWire.App", "ResultsJson");
        const parsed = JSON.parse(results);
        const player = parsed.find(r => r.player) || parsed[0];
        highWire.recordRound({
            finished: !!player?.finished,
            stage: stageIndex,
            total: player?.total || 0,
            stars: player?.stars || 0,
            falls: player?.falls || 0,
            saves: player?.saveBonus ? 1 : 0,
            combo: Math.round((player?.comboBonus || 0) / 15),
            daily: runningDaily
        });
        runningDaily = false;
        const finish = player && player.finished ? player.finishSeconds : null;
        if (player?.finished) audio?.clear();
        else audio?.fail();
        audio?.stars(player?.stars || 0);
        audio?.setLean(0, false);
        audio?.setPaused(false);
        if (dotnet) dotnet.invokeMethodAsync("OnRoundEnded", results, player ? player.total : 0, finish);
        lastSnap = snap;
        preview = true;
        const id = ++loopId;
        raf = requestAnimationFrame(t => frame(t, id));
    }

    function setCountdownLabel(text) {
        const el = document.getElementById("countdown");
        if (!el) return;
        el.hidden = !text;
        el.textContent = text || "";
    }

    function frame(now, id) {
        if (id !== loopId) return;
        if (!running && !preview) return;
        raf = requestAnimationFrame(t => frame(t, id));
        if (!last) last = now - 16;
        let dt = now - last;
        last = now;
        const rawDt = dt;
        if (dt > 100) dt = 100;
        frames++;
        frameTimes.push(rawDt);
        if (frameTimes.length > 240) frameTimes.shift();
        if (now - fpsStamp >= 250) {
            fps = frames * 1000 / Math.max(1, now - fpsStamp);
            frames = 0;
            fpsStamp = now;
            window.highWireFps = fps;
            paintFps();
        }

        if (countdown > 0) {
            if (paused) {
                if (stage && testDraw) stage.render(null, dt / 1000, false);
                return;
            }
            countdown -= dt / 1000;
            const n = Math.ceil(countdown);
            const label = countdown > 0.35 ? String(Math.min(3, Math.max(1, n))) : "GO";
            if (label !== window.highWireCount) {
                window.highWireCount = label;
                audio.beep(label === "GO" ? "go" : "tick");
            }
            setCountdownLabel(countdown > 0 ? label : "");
            if (countdown <= 0) {
                setCountdownLabel("");
                DotNet.invokeMethod("HighWire.App", "Begin", window.highWireSeed, stageIndex, difficulty);
                audio.startAmbient();
                stage.setIntro();
            }
            if (stage && testDraw) {
                const floats = stage.render(null, dt / 1000, false);
                showFloaters(floats);
            }
            return;
        }

        if (running && !paused) {
            acc += dt;
            let snap = lastSnap;
            while (acc >= STEP) {
                const json = DotNet.invokeMethod("HighWire.App", "Step", inputMask());
                snap = JSON.parse(json);
                acc -= STEP;
                react(snap);
                if (snap.phase === "ended") {
                    lastSnap = snap;
                    updateHud(snap);
                    if (stage && testDraw) {
                        const floats = stage.render(snap, dt / 1000, true);
                        showFloaters(floats);
                    }
                    finishRound(snap);
                    return;
                }
            }
            lastSnap = snap;
            updateHud(snap);
        }

        if (stage && testDraw) {
            const floats = stage.render(lastSnap, dt / 1000, true);
            showFloaters(floats);
        }
    }

    function onKey(e, down) {
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "KeyQ", "KeyW", "KeyE", "KeyR"].includes(e.code)) e.preventDefault();
        if (down) keys.add(e.code);
        else keys.delete(e.code);
        if (!down) return;
        audio?.unlock();
        if (e.code === "Escape") { setPaused(!paused); return; }
        if (paused || !running || countdown > 0) return;
        if (e.code === "ArrowUp" || e.code === "KeyQ") taps.up = true;
        if (e.code === "KeyS" || e.code === "Space") taps.down = true;
        if (e.code === "KeyW" || e.code === "ShiftLeft" || e.code === "ShiftRight") taps.shield = true;
        if (e.code === "KeyE") taps.dash = true;
        if (e.code === "KeyR") taps.encore = true;
    }

    function onCanvasPointer(e) {
        if (!running || paused || countdown > 0 || !stage?.pickLane) return;
        const canvas = document.getElementById("stage");
        const rect = canvas.getBoundingClientRect();
        const lane = stage.pickLane(e.clientX - rect.left, e.clientY - rect.top, lastSnap);
        const me = lastSnap?.walkers?.find(w => w.player);
        if (lane == null || !me) return;
        const current = Math.round(me.lane);
        if (lane === current - 1) taps.up = true;
        if (lane === current + 1) taps.down = true;
    }

    function bindTouch() {
        document.querySelectorAll("[data-hold]").forEach(btn => {
            const dir = btn.getAttribute("data-hold");
            const on = (v) => (e) => {
                e.preventDefault();
                if (dir === "leanL") heldLean.left = v;
                else if (dir === "leanR") heldLean.right = v;
                else held[dir] = v;
            };
            btn.onpointerdown = on(true);
            btn.onpointerup = on(false);
            btn.onpointerleave = on(false);
            btn.onpointercancel = on(false);
        });
        document.querySelectorAll("[data-tap]").forEach(btn => {
            btn.onpointerdown = (e) => {
                e.preventDefault();
                const tap = btn.getAttribute("data-tap");
                if (tap === "up") taps.up = true;
                if (tap === "down") taps.down = true;
                if (tap === "shield") taps.shield = true;
                if (tap === "dash") taps.dash = true;
                if (tap === "encore") taps.encore = true;
            };
        });
        document.querySelectorAll("[data-ability]").forEach(btn => {
            btn.onpointerdown = (e) => {
                e.preventDefault();
                const ability = btn.getAttribute("data-ability");
                if (ability === "hop") taps.up = true;
                if (ability === "shield") taps.shield = true;
                if (ability === "dash") taps.dash = true;
                if (ability === "encore") taps.encore = true;
            };
        });
        const gauge = document.getElementById("balance");
        if (gauge) {
            const leanAt = (e) => {
                const rect = gauge.getBoundingClientRect();
                const mid = rect.left + rect.width / 2;
                heldLean.left = e.clientX < mid;
                heldLean.right = e.clientX >= mid;
            };
            const clearLean = () => { heldLean.left = false; heldLean.right = false; };
            gauge.onpointerdown = (e) => { e.preventDefault(); gauge.setPointerCapture(e.pointerId); leanAt(e); };
            gauge.onpointermove = (e) => { if (e.buttons) leanAt(e); };
            gauge.onpointerup = clearLean;
            gauge.onpointercancel = clearLean;
        }
        const resume = document.getElementById("resume");
        const quit = document.getElementById("quit");
        if (resume) resume.onclick = () => setPaused(false);
        if (quit) quit.onclick = () => { haltAndPreview(); if (dotnet) dotnet.invokeMethodAsync("OnQuit"); };
        const restart = document.getElementById("restart");
        if (restart) restart.onclick = () => { replay = true; window.highWire.start(forceTouchOn, showFps); };
        const skip = document.getElementById("skip");
        if (skip) skip.onclick = () => {
            DotNet.invokeMethod("HighWire.App", "EndEarly");
        };
    }

    function layoutGuard() {
        const rotate = document.getElementById("rotate");
        if (!rotate) return;
        const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 900;
        rotate.hidden = !(portrait && (running || paused));
        if (portrait && running && !paused) setPaused(true);
        const touch = document.getElementById("touch");
        if (touch && running) {
            touch.hidden = !(forceTouchOn || matchMedia("(pointer: coarse)").matches || window.innerWidth < 960);
        }
        document.body.classList.toggle("touch-on", !!(touch && !touch.hidden));
        stage?.resize();
    }

    function stop() {
        running = false;
        preview = false;
        paused = false;
        ended = false;
        countdown = 0;
        loopId++;
        cancelAnimationFrame(raf);
        keys.clear();
        heldLean.left = heldLean.right = false;
        audio?.stopAmbient();
        audio?.setPaused(false);
        audio?.setLean(0, false);
        clearHeldInput();
        clearTimeout(hintTimer);
        hintTimer = 0;
        setCountdownLabel("");
        const overlay = document.getElementById("pause");
        if (overlay) overlay.hidden = true;
        const coach = document.getElementById("coach");
        if (coach) coach.hidden = true;
        const banner = document.getElementById("banner");
        if (banner) banner.hidden = true;
        const skip = document.getElementById("skip");
        if (skip) skip.hidden = true;
    }

    function haltAndPreview() {
        replay = false;
        launched = null;
        stop();
        startPreview();
    }

    function startPreview() {
        preview = true;
        running = false;
        last = 0;
        loopId++;
        cancelAnimationFrame(raf);
        const id = loopId;
        raf = requestAnimationFrame(t => frame(t, id));
    }

    window.highWire = {
        async boot(ref) {
            dotnet = ref;
            await ensureStage();
            const best = readBest();
            window.addEventListener("keydown", e => onKey(e, true));
            window.addEventListener("keyup", e => onKey(e, false));
            window.addEventListener("pointerdown", () => audio?.unlock(), { once: false });
            document.addEventListener("click", (e) => {
                if (e.target?.closest?.("button")) audio?.click();
            });
            showFps = flag("fps");
            paintFps();
            window.addEventListener("blur", () => { clearHeldInput(); setPaused(true); });
            document.addEventListener("visibilitychange", () => { if (document.hidden) { clearHeldInput(); setPaused(true); } });
            window.addEventListener("resize", layoutGuard);
            window.addEventListener("hashchange", () => {
                if (dotnet) dotnet.invokeMethodAsync("OnHashScreen", hashScreen());
            });
            difficulty = readProgress().difficulty;
            layoutGuard();
            startPreview();
            const sound = audio.state();
            return {
                difficulty,
                bestScore: best.score || 0,
                bestTime: best.time ?? null,
                showTouch: flag("touch"),
                showFps: flag("fps"),
                touchLikely: matchMedia("(pointer: coarse)").matches || window.innerWidth < 960,
                quality,
                muted: sound.muted,
                volume: sound.volume,
                music: sound.music
            };
        },
        readHash: () => hashScreen(),
        writeHash(screen) {
            const next = screen ? "#/" + screen : "#/";
            if (location.hash !== next) history.replaceState(null, "", location.pathname + location.search + next);
        },
        saveFlag(name, on) {
            localStorage.setItem("highwire-" + name, on ? "1" : "0");
            if (name === "fps") {
                showFps = !!on;
                paintFps();
            }
        },
        async setQuality(value) {
            quality = value === "low" ? "low" : "high";
            localStorage.setItem("highwire-quality", quality);
            window.highWireQuality = quality;
            if (stage) {
                stage.dispose();
                stage = null;
                await ensureStage();
                startPreview();
            }
        },
        setMuted(value) { audio?.unlock(); audio?.setMuted(value); },
        setVolume(value) { audio?.unlock(); audio?.setVolume(Number(value)); },
        setMusicVolume(value) { audio?.unlock(); audio?.setMusicVolume(Number(value)); },
        async start(forceTouch, fpsOn) {
            if (starting) return;
            starting = true;
            try {
            if (running && !replay) return;
            stop();
            await ensureStage();
            forceTouchOn = !!forceTouch;
            showFps = fpsOn == null ? flag("fps") : !!fpsOn;
            audio.unlock();
            audio.startRound();
            const touch = document.getElementById("touch");
            if (touch) touch.hidden = !(forceTouchOn || matchMedia("(pointer: coarse)").matches || window.innerWidth < 960);
            document.body.classList.toggle("touch-on", !!(touch && !touch.hidden));
            bindTouch();
            layoutGuard();
            const fresh = !replay;
            replay = false;
            if (fresh || !launched) {
                const params = new URLSearchParams(location.search);
                const isDaily = daily;
                const seed = isDaily ? dailySeed() : params.has("seed") ? Number(params.get("seed")) || 1 : (Date.now() % 100000) + 1;
                daily = false;
                launched = { seed, daily: isDaily };
            }
            runningDaily = launched.daily;
            const seed = launched.seed;
            coachStep = 0;
            showStageIntro();
            const hint = document.getElementById("hint");
            if (hint) {
                hint.classList.remove("fade");
                clearTimeout(hintTimer);
                hintTimer = setTimeout(() => hint.classList.add("fade"), 4500);
            }
            window.highWireSeed = seed;
            window.highWireCount = "";
            resetHud();
            running = true;
            preview = false;
            paused = false;
            ended = false;
            lastSnap = null;
            countdown = 3;
            last = 0;
            acc = 0;
            fpsStamp = performance.now();
            frames = 0;
            stage.setIntro();
            const id = ++loopId;
            raf = requestAnimationFrame(t => frame(t, id));
            } finally {
                starting = false;
            }
        },
        stop() { haltAndPreview(); },
        markReplay() { replay = true; },
        chooseStage(next) {
            const progress = readProgress();
            stageIndex = Math.max(1, Math.min(progress.unlock, Number(next) || 1));
        },
        chooseDaily() {
            daily = true;
            stageIndex = 5;
        },
        setDifficulty(value) {
            difficulty = Number(value) || 0;
            const progress = readProgress();
            progress.difficulty = difficulty;
            localStorage.setItem("highwire-progress", JSON.stringify(progress));
        },
        renderMeta(screen) {
            const progress = readProgress();
            difficulty = progress.difficulty ?? 1;
            if (screen === "stages") {
                const list = document.getElementById("stage-list");
                const names = ["Calm span", "Gust line", "Swaying ropes", "Pendulum run", "Finale"];
                if (list) {
                    list.innerHTML = names.map((name, i) => {
                        const n = i + 1;
                        const locked = n > progress.unlock;
                        const earned = Math.max(0, Math.min(3, Number(progress.stars[n]) || 0));
                        const stars = "★".repeat(earned) + "☆".repeat(3 - earned);
                        const best = progress.best[n] ? " · best " + progress.best[n] : "";
                        const detail = locked ? "Locked" : stars + best;
                        return `<button ${locked ? "disabled" : ""} data-stage="${n}"><strong>${n}. ${name}</strong><small>${detail} · ${OBJECTIVES[n]}</small></button>`;
                    }).join("");
                    list.querySelectorAll("button[data-stage]").forEach(btn => {
                        btn.onclick = () => {
                            highWire.chooseStage(btn.getAttribute("data-stage"));
                            if (dotnet) dotnet.invokeMethodAsync("OnPlayStage");
                        };
                    });
                }
                const select = document.getElementById("difficulty");
                if (select) select.value = String(difficulty);
            }
            if (screen === "awards") {
                const list = document.getElementById("award-list");
                const all = [
                    ["first-cross", "Cross a stage"],
                    ["steady-save", "Recover from a wobble"],
                    ["combo-five", "Reach a combo of 5"],
                    ["no-fall", "Clear a stage without falling"],
                    ["finale", "Clear the finale"],
                    ["daily", "Finish the daily challenge"]
                ];
                if (list) list.innerHTML = all.map(([id, label]) => {
                    const got = progress.awards.includes(id);
                    return `<li class="${got ? "got" : ""}"><span>${label}</span><span>${got ? "Unlocked" : "Locked"}</span></li>`;
                }).join("");
            }
        },
        recordRound(payload) {
            const progress = readProgress();
            const player = payload;
            const stageNo = player.stage || stageIndex;
            if (player.finished) {
                if (!player.daily) {
                    progress.unlock = Math.min(5, Math.max(progress.unlock, stageNo + 1));
                    progress.stars[stageNo] = Math.max(progress.stars[stageNo] || 0, player.stars || 1);
                    progress.best[stageNo] = Math.max(progress.best[stageNo] || 0, player.total || 0);
                    unlock(progress, "first-cross");
                    if (stageNo >= 5) unlock(progress, "finale");
                    if ((player.falls || 0) === 0) unlock(progress, "no-fall");
                } else {
                    unlock(progress, "daily");
                }
            }
            if ((player.saves || 0) > 0) unlock(progress, "steady-save");
            if ((player.combo || 0) >= 5) unlock(progress, "combo-five");
            localStorage.setItem("highwire-progress", JSON.stringify(progress));
            return progress;
        },
        remember(score, finishSeconds) {
            const best = readBest();
            if (score > (best.score || 0)) best.score = score;
            if (finishSeconds != null && (best.time == null || finishSeconds < best.time)) best.time = finishSeconds;
            localStorage.setItem("highwire-best", JSON.stringify(best));
            return { bestScore: best.score || 0, bestTime: best.time ?? null, showTouch: flag("touch"), showFps: flag("fps"), touchLikely: false };
        }
    };

    window.highWireSnapshot = () => lastSnap;
    if (testing()) {
        window.highWireTest = {
            skipCountdown() {
                if (countdown > 0) countdown = 0.0001;
            },
            setDraw(on) { testDraw = !!on; },
            fastForward(ticks, mask) {
                if (!running || ended) return lastSnap;
                if (countdown > 0) {
                    countdown = 0;
                    setCountdownLabel("");
                    DotNet.invokeMethod("HighWire.App", "Begin", window.highWireSeed, stageIndex, difficulty);
                    audio?.startAmbient();
                    stage?.setIntro();
                }
                const steps = Math.max(0, Math.min(4000, ticks | 0));
                const live = mask == null;
                let snap = lastSnap;
                for (let i = 0; i < steps; i++) {
                    const command = live ? inputMask() : mask | 0;
                    snap = JSON.parse(DotNet.invokeMethod("HighWire.App", "Step", command));
                    lastSnap = snap;
                    react(snap);
                    if (snap.phase === "ended") {
                        updateHud(snap);
                        finishRound(snap);
                        return snap;
                    }
                }
                if (snap) updateHud(snap);
                return snap;
            }
        };
    }
})();
