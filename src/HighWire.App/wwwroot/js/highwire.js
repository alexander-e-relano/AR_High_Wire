(function () {
    const keys = new Set();
    const held = { left: false, right: false };
    let taps = { up: false, down: false, shield: false, dash: false, encore: false };
    const heldLean = { left: false, right: false };
    let stageIndex = 1;
    let difficulty = 1;
    let daily = false;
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

    const STEP = 1000 / 60;

    function readProgress() {
        try {
            const parsed = JSON.parse(localStorage.getItem("highwire-progress") || "{}");
            return {
                unlock: parsed.unlock || 1,
                difficulty: parsed.difficulty ?? 1,
                stars: parsed.stars || {},
                best: parsed.best || {},
                awards: parsed.awards || []
            };
        } catch {
            return { unlock: 1, difficulty: 1, stars: {}, best: {}, awards: [] };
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
        try { return JSON.parse(localStorage.getItem("highwire-best") || "{}"); }
        catch { return {}; }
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
        quality = localStorage.getItem("highwire-quality") || defaultQuality();
        stage = mod.createStage(canvas, quality);
        audio = audioMod.createAudio();
        window.highWireQuality = quality;
        window.highWirePerf = () => stage?.perf?.();
    }

    function defaultQuality() {
        return (matchMedia("(pointer: coarse)").matches || window.innerWidth < 820) ? "low" : "high";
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
        const shield = document.getElementById("shield");
        if (tries) tries.textContent = String(snap.hud.tries);
        if (gold) gold.textContent = String(snap.hud.coins);
        if (shield) {
            if (snap.hud.shield > 0) shield.textContent = snap.hud.shield.toFixed(1) + "s";
            else if (snap.hud.cooldown > 0) shield.textContent = Math.ceil(snap.hud.cooldown) + "s";
            else shield.textContent = "Ready";
        }
        setAbility("ability-hop", "Hop", true, 0, 1);
        setAbility("ability-shield", snap.hud.shield > 0 ? snap.hud.shield.toFixed(1) + "s" : "Shield", snap.hud.cooldown <= 0 || snap.hud.shield > 0, snap.hud.cooldown, snap.hud.cooldownMax || 12);
        setAbility("ability-dash", snap.hud.dashCooldown > 0 ? Math.ceil(snap.hud.dashCooldown) + "s" : "Dash", snap.hud.dashCooldown <= 0, snap.hud.dashCooldown, snap.hud.dashCooldownMax || 6);
        setAbility("ability-encore", snap.hud.encoreReady ? "Encore" : "Spent", snap.hud.encoreReady, snap.hud.encoreReady ? 0 : 1, 1);
        const haste = document.getElementById("haste");
        if (haste) haste.textContent = snap.hud.haste > 0 ? snap.hud.haste.toFixed(1) + "s" : "—";
        const me = (snap.walkers || []).find(w => w.player);
        const combo = document.getElementById("combo");
        if (combo) combo.textContent = String(me?.combo || 0);
        const stageLabel = document.getElementById("stage-label");
        if (stageLabel) stageLabel.textContent = (snap.stageName || "Stage") + " · " + (snap.difficulty || "");
        const needle = document.getElementById("balance-needle");
        const gauge = document.getElementById("balance");
        if (needle && me) {
            const lean = Math.max(-1.2, Math.min(1.2, me.lean || 0));
            needle.style.transform = "rotate(" + (lean * 58) + "deg)";
            needle.style.background = Math.abs(lean) >= (snap.wobbleAt || 0.45) ? "#ffb040" : "#fff4d4";
            gauge?.classList.toggle("wobble", !!me.wobbling);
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
    }

    function setAbility(id, label, ready, cooldown, max) {
        const el = document.getElementById(id);
        if (!el) return;
        const text = el.querySelector("strong");
        if (text) text.textContent = label;
        el.classList.toggle("cooling", !ready);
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
            else if (ev.kind === "jump" && ev.walker === 0) audio.step();
        }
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
        if (!running || ended || countdown > 0) return;
        paused = next;
        DotNet.invokeMethod("HighWire.App", "SetPaused", paused);
        const overlay = document.getElementById("pause");
        if (overlay) overlay.hidden = !paused;
    }

    function finishRound(snap) {
        if (ended) return;
        ended = true;
        running = false;
        audio?.stopAmbient();
        const results = DotNet.invokeMethod("HighWire.App", "ResultsJson");
        const parsed = JSON.parse(results);
        const player = parsed.find(r => r.player) || parsed[0];
        const me = lastSnap?.walkers?.find(w => w.player);
        highWire.recordRound({
            finished: !!player?.finished,
            stage: stageIndex,
            total: player?.total || 0,
            stars: player?.finished ? ((me?.falls || 0) === 0 ? 2 : 1) : 0,
            falls: Math.max(0, 3 - (player?.triesLeft ?? 3)),
            saves: player?.saveBonus ? 1 : 0,
            combo: Math.round((player?.comboBonus || 0) / 15),
            daily: false
        });
        const finish = player && player.finished ? player.finishSeconds : null;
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
        if (dt > 100) dt = 100;
        frames++;
        if (now - fpsStamp >= 500) {
            fps = frames * 1000 / (now - fpsStamp);
            frames = 0;
            fpsStamp = now;
            window.highWireFps = fps;
            const meter = document.getElementById("fps");
            if (meter) meter.textContent = showFps ? Math.round(fps) + " fps" : "";
        }

        if (countdown > 0) {
            countdown -= dt / 1000;
            const n = Math.ceil(countdown);
            const label = countdown > 0.35 ? String(Math.max(1, n)) : "GO";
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
            const floats = stage.render(null, dt / 1000, false);
            showFloaters(floats);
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
                    const floats = stage.render(snap, dt / 1000, true);
                    showFloaters(floats);
                    finishRound(snap);
                    return;
                }
            }
            lastSnap = snap;
            updateHud(snap);
        }

        if (stage) {
            const floats = stage.render(lastSnap, dt / 1000, true);
            showFloaters(floats);
        }
    }

    function onKey(e, down) {
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "KeyQ", "KeyW", "KeyE", "KeyR"].includes(e.code)) e.preventDefault();
        if (down) keys.add(e.code);
        else keys.delete(e.code);
        if (!down) return;
        if (e.code === "Escape") { setPaused(!paused); return; }
        if (paused || !running || countdown > 0) return;
        if (e.code === "ArrowUp" || e.code === "KeyQ") taps.up = true;
        if (e.code === "KeyS" || e.code === "Space") taps.down = true;
        if (e.code === "KeyW" || e.code === "ShiftLeft" || e.code === "ShiftRight") taps.shield = true;
        if (e.code === "KeyE") taps.dash = true;
        if (e.code === "KeyR") taps.encore = true;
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
        const resume = document.getElementById("resume");
        const quit = document.getElementById("quit");
        if (resume) resume.onclick = () => setPaused(false);
        if (quit) quit.onclick = () => { haltAndPreview(); if (dotnet) dotnet.invokeMethodAsync("OnQuit"); };
        const restart = document.getElementById("restart");
        if (restart) restart.onclick = () => { window.highWire.start(false, false); };
    }

    function layoutGuard() {
        const rotate = document.getElementById("rotate");
        if (!rotate) return;
        const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 900;
        rotate.hidden = !portrait;
        if (portrait && running && !paused) setPaused(true);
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
        audio?.stopAmbient();
        setCountdownLabel("");
    }

    function haltAndPreview() {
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
            window.addEventListener("blur", () => setPaused(true));
            document.addEventListener("visibilitychange", () => { if (document.hidden) setPaused(true); });
            window.addEventListener("resize", layoutGuard);
            layoutGuard();
            startPreview();
            const sound = audio.state();
            return {
                bestScore: best.score || 0,
                bestTime: best.time ?? null,
                showTouch: flag("touch"),
                showFps: flag("fps"),
                touchLikely: matchMedia("(pointer: coarse)").matches || window.innerWidth < 820,
                quality,
                muted: sound.muted,
                volume: sound.volume
            };
        },
        readHash: () => hashScreen(),
        writeHash(screen) {
            const next = screen ? "#/" + screen : "#/";
            if (location.hash !== next) history.replaceState(null, "", next);
        },
        saveFlag(name, on) { localStorage.setItem("highwire-" + name, on ? "1" : "0"); },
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
        async start(forceTouch, fpsOn) {
            stop();
            await ensureStage();
            showFps = !!fpsOn;
            audio.unlock();
            const touch = document.getElementById("touch");
            if (touch) touch.hidden = !(forceTouch || matchMedia("(pointer: coarse)").matches || window.innerWidth < 820);
            bindTouch();
            layoutGuard();
            const params = new URLSearchParams(location.search);
            const seed = daily ? dailySeed() : params.has("seed") ? Number(params.get("seed")) || 1 : (Date.now() % 100000) + 1;
            daily = false;
            showStageIntro();
            const hint = document.getElementById("hint");
            if (hint) {
                hint.classList.remove("fade");
                clearTimeout(hintTimer);
                hintTimer = setTimeout(() => hint.classList.add("fade"), 4500);
            }
            window.highWireSeed = seed;
            window.highWireCount = "";
            running = true;
            preview = false;
            paused = false;
            ended = false;
            lastSnap = null;
            countdown = 3.2;
            last = 0;
            acc = 0;
            fpsStamp = performance.now();
            frames = 0;
            stage.setIntro();
            const id = ++loopId;
            raf = requestAnimationFrame(t => frame(t, id));
        },
        stop() { haltAndPreview(); },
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
                        const stars = "★".repeat(progress.stars[n] || 0) + "☆".repeat(3 - (progress.stars[n] || 0));
                        const best = progress.best[n] ? " · best " + progress.best[n] : "";
                        return `<button ${locked ? "disabled" : ""} data-stage="${n}">${n}. ${name} ${locked ? "locked" : stars + best}</button>`;
                    }).join("");
                    list.querySelectorAll("button[data-stage]").forEach(btn => {
                        btn.onclick = () => {
                            highWire.chooseStage(btn.getAttribute("data-stage"));
                            document.querySelector(".title-panel, .panel");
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
                if (list) list.innerHTML = all.map(([id, label]) => `<li>${progress.awards.includes(id) ? "Unlocked" : "Locked"} · ${label}</li>`).join("");
            }
        },
        recordRound(payload) {
            const progress = readProgress();
            const player = payload;
            if (player.finished) {
                progress.unlock = Math.min(5, Math.max(progress.unlock, (player.stage || stageIndex) + 1));
                progress.stars[player.stage || stage] = Math.max(progress.stars[player.stage || stage] || 0, player.stars || 1);
                progress.best[player.stage || stage] = Math.max(progress.best[player.stage || stage] || 0, player.total || 0);
                unlock(progress, "first-cross");
                if ((player.stage || stageIndex) >= 5) unlock(progress, "finale");
                if ((player.falls || 0) === 0) unlock(progress, "no-fall");
                if (player.daily) unlock(progress, "daily");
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
})();
