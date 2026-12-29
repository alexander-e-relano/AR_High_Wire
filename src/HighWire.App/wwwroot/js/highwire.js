(function () {
    const canvas = () => document.getElementById("stage");
    const keys = new Set();
    const held = { left: false, right: false };
    let taps = { up: false, down: false, shield: false };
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

    const STEP = 1000 / 60;

    function readBest() {
        try {
            return JSON.parse(localStorage.getItem("highwire-best") || "{}");
        } catch {
            return {};
        }
    }

    function writeBest(best) {
        localStorage.setItem("highwire-best", JSON.stringify(best));
    }

    function flag(name) {
        return localStorage.getItem("highwire-" + name) === "1";
    }

    function hashScreen() {
        return (location.hash || "").replace(/^#\/?/, "");
    }

    function laneY(lane, h) {
        const top = h * 0.30;
        const gap = h * 0.12;
        return top + lane * gap;
    }

    function ropeX(x, w) {
        const left = w * 0.10;
        const right = w * 0.90;
        return left + x * (right - left);
    }

    function drawBackground(ctx, w, h, t) {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#1a0b10");
        sky.addColorStop(0.45, "#12080c");
        sky.addColorStop(1, "#070406");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = "#2a1016";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w * 0.16, 0);
        ctx.quadraticCurveTo(w * 0.10, h * 0.45, w * 0.18, h);
        ctx.lineTo(0, h);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(w, 0);
        ctx.lineTo(w * 0.84, 0);
        ctx.quadraticCurveTo(w * 0.90, h * 0.45, w * 0.82, h);
        ctx.lineTo(w, h);
        ctx.fill();

        ctx.strokeStyle = "rgba(90, 40, 36, 0.55)";
        ctx.lineWidth = 2;
        for (let i = 0; i < 7; i++) {
            const x = w * 0.04 + i * 8;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.quadraticCurveTo(x + 10, h * 0.5, x - 4, h);
            ctx.stroke();
        }

        drawGear(ctx, w * 0.28, h * 0.86, 46, t * 0.15);
        drawGear(ctx, w * 0.52, h * 0.92, 64, -t * 0.1);
        drawGear(ctx, w * 0.74, h * 0.84, 38, t * 0.2);

        const spot = ctx.createRadialGradient(w * 0.5, h * 0.18, 20, w * 0.5, h * 0.42, w * 0.42);
        spot.addColorStop(0, "rgba(255, 196, 140, 0.16)");
        spot.addColorStop(1, "rgba(255, 196, 140, 0)");
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, w, h);
    }

    function drawGear(ctx, x, y, r, rot) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = "rgba(40, 22, 24, 0.9)";
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2;
            const b = a + 0.18;
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            ctx.lineTo(Math.cos(a + 0.08) * (r + 10), Math.sin(a + 0.08) * (r + 10));
            ctx.lineTo(Math.cos(b) * (r + 10), Math.sin(b) * (r + 10));
            ctx.lineTo(Math.cos(b + 0.08) * r, Math.sin(b + 0.08) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#12080a";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function drawPlatform(ctx, x, y, w, h) {
        ctx.fillStyle = "#3a2420";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "#6a4034";
        ctx.fillRect(x, y, w, 6);
        ctx.fillStyle = "rgba(255, 210, 160, 0.15)";
        ctx.fillRect(x, y, w, 2);
    }

    function drawRopes(ctx, w, h, snap) {
        for (let lane = 0; lane < 4; lane++) {
            const y = laneY(lane, h);
            ctx.strokeStyle = "#8d6a4a";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(ropeX(0, w), y);
            ctx.lineTo(ropeX(1, w), y);
            ctx.stroke();
            ctx.strokeStyle = "rgba(255, 220, 180, 0.25)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(ropeX(0, w), y - 1);
            ctx.lineTo(ropeX(1, w), y - 1);
            ctx.stroke();
        }

        if (!snap) return;
        for (const tell of snap.telegraphs || []) {
            const y = laneY(tell.lane, h);
            const x = ropeX(1, w);
            const pulse = 0.45 + 0.55 * Math.abs(Math.sin(tell.progress * Math.PI * 4));
            const glow = ctx.createRadialGradient(x, y, 2, x, y, 28);
            glow.addColorStop(0, `rgba(255, 120, 80, ${0.85 * pulse})`);
            glow.addColorStop(1, "rgba(255, 80, 40, 0)");
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(x, y, 28, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function drawCoin(ctx, w, h, coin, t) {
        const x = ropeX(coin.x, w);
        const y = laneY(coin.lane, h) - 10 + Math.sin(t * 3 + coin.x * 8) * 2;
        ctx.fillStyle = "#d7b56a";
        ctx.beginPath();
        ctx.ellipse(x, y, 7, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#f3e2b0";
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    function drawDagger(ctx, w, h, dagger) {
        const x = ropeX(dagger.x, w);
        const y = laneY(dagger.lane, h) - 8;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1.7, 1.7);
        ctx.fillStyle = "rgba(220, 70, 50, 0.45)";
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(32, -4);
        ctx.lineTo(32, 4);
        ctx.fill();
        ctx.fillStyle = "#f2eee8";
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.lineTo(8, -5);
        ctx.lineTo(13, 0);
        ctx.lineTo(8, 5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#fff6ea";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#8a3030";
        ctx.fillRect(10, -3.5, 9, 7);
        ctx.restore();
    }

    const palette = ["#e7d3b0", "#c9846a", "#8eaa9a", "#b7a0c4"];

    function drawWalker(ctx, w, h, walker, t) {
        if (walker.mood === "eliminated") return;
        const x = ropeX(walker.x, w);
        let y = laneY(walker.lane, h);
        if (walker.mood === "falling") y += 36;
        if (walker.mood === "jumping") y -= 22;
        const color = palette[walker.id] || "#e7d3b0";

        ctx.save();
        ctx.translate(x, y);
        ctx.scale((walker.facing < 0 ? -1 : 1) * 1.35, 1.35);
        if (walker.mood === "falling") ctx.globalAlpha = 0.72;

        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.beginPath();
        ctx.ellipse(0, 6, 14, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#241416";
        ctx.beginPath();
        ctx.moveTo(-9, -8);
        ctx.lineTo(9, -8);
        ctx.lineTo(12, 10);
        ctx.lineTo(-12, 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = color;
        ctx.fillRect(-9, -2, 18, 3);

        ctx.beginPath();
        ctx.arc(0, -16, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = color;
        ctx.lineWidth = 2.2;
        const stride = walker.mood === "running" || walker.mood === "ready" ? Math.sin(t * 10 + walker.id) * 5 : 0;
        ctx.beginPath();
        ctx.moveTo(-4, 10);
        ctx.lineTo(-5 - stride, 20);
        ctx.moveTo(4, 10);
        ctx.lineTo(5 + stride, 20);
        ctx.stroke();

        ctx.strokeStyle = "#c4a574";
        ctx.beginPath();
        ctx.moveTo(-16, -6);
        ctx.lineTo(16, -6);
        ctx.stroke();

        if (walker.shield > 0 || walker.grace) {
            ctx.strokeStyle = walker.shield > 0 ? "rgba(190, 230, 255, 0.95)" : "rgba(230, 210, 180, 0.5)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, -2, 22, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.restore();

        ctx.fillStyle = walker.player ? "#f6e6cc" : "rgba(243,230,212,0.8)";
        ctx.font = "13px Palatino, Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText(walker.name, x, y - 42);
    }

    function draw(snap, t) {
        const c = canvas();
        if (!c) return;
        const ctx = c.getContext("2d");
        const w = c.width;
        const h = c.height;
        drawBackground(ctx, w, h, t);
        const deckY = laneY(3, h) + 18;
        drawPlatform(ctx, ropeX(0, w) - 70, deckY - 70, 64, 150);
        drawPlatform(ctx, ropeX(1, w) + 6, deckY - 70, 64, 150);
        drawRopes(ctx, w, h, snap);
        if (snap) {
            for (const coin of snap.coins || []) drawCoin(ctx, w, h, coin, t);
            for (const dagger of snap.daggers || []) drawDagger(ctx, w, h, dagger);
            const walkers = [...(snap.walkers || [])].sort((a, b) => a.lane - b.lane);
            for (const walker of walkers) drawWalker(ctx, w, h, walker, t);
        }
        if (showFps) {
            ctx.fillStyle = "rgba(243,230,212,0.7)";
            ctx.font = "12px sans-serif";
            ctx.textAlign = "left";
            ctx.fillText(Math.round(fps) + " fps", 16, h - 16);
        }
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
        const board = document.getElementById("board");
        if (board) {
            board.innerHTML = (snap.hud.board || []).map(row => {
                const cls = (row.player ? "you " : "") + (row.eliminated ? "out" : "");
                const mark = row.finished ? " · safe" : row.eliminated ? " · out" : "";
                return `<div class="${cls}"><span>${row.name}${mark}</span><span>${row.score}</span></div>`;
            }).join("");
        }
    }

    function inputMask() {
        let mask = 0;
        if (keys.has("ArrowLeft") || keys.has("KeyA") || held.left) mask |= 1;
        if (keys.has("ArrowRight") || keys.has("KeyD") || held.right) mask |= 2;
        if (taps.up) mask |= 4;
        if (taps.down) mask |= 8;
        if (taps.shield) mask |= 16;
        taps = { up: false, down: false, shield: false };
        return mask;
    }

    function setPaused(next) {
        if (!running || ended) return;
        paused = next;
        DotNet.invokeMethod("HighWire.App", "SetPaused", paused);
        const overlay = document.getElementById("pause");
        if (overlay) overlay.hidden = !paused;
    }

    function finishRound(snap) {
        if (ended) return;
        ended = true;
        running = false;
        const results = DotNet.invokeMethod("HighWire.App", "ResultsJson");
        const parsed = JSON.parse(results);
        const player = parsed.find(r => r.player) || parsed[0];
        const finish = player && player.finished ? player.finishSeconds : null;
        if (dotnet) dotnet.invokeMethodAsync("OnRoundEnded", results, player ? player.total : 0, finish);
        lastSnap = snap;
    }

    function frame(now) {
        if (!running) return;
        raf = requestAnimationFrame(frame);
        if (!last) last = now;
        let dt = now - last;
        last = now;
        if (dt > 100) dt = 100;
        frames++;
        if (now - fpsStamp >= 500) {
            fps = frames * 1000 / (now - fpsStamp);
            frames = 0;
            fpsStamp = now;
            window.highWireFps = fps;
        }

        if (!paused) {
            acc += dt;
            let snap = lastSnap;
            while (acc >= STEP) {
                const json = DotNet.invokeMethod("HighWire.App", "Step", inputMask());
                snap = JSON.parse(json);
                acc -= STEP;
                if (snap.phase === "ended") {
                    lastSnap = snap;
                    updateHud(snap);
                    draw(snap, now / 1000);
                    finishRound(snap);
                    return;
                }
            }
            lastSnap = snap;
            updateHud(snap);
        }
        draw(lastSnap, now / 1000);
    }

    function onKey(e, down) {
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(e.code)) e.preventDefault();
        if (down) keys.add(e.code);
        else keys.delete(e.code);
        if (!down) return;
        if (e.code === "Escape") {
            setPaused(!paused);
            return;
        }
        if (paused || !running) return;
        if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "KeyQ") taps.up = true;
        if (e.code === "ArrowDown" || e.code === "KeyS" || e.code === "Space") taps.down = true;
        if (e.code === "KeyE" || e.code === "ShiftLeft" || e.code === "ShiftRight") taps.shield = true;
    }

    function bindTouch() {
        document.querySelectorAll("[data-hold]").forEach(btn => {
            const dir = btn.getAttribute("data-hold");
            const on = (v) => (e) => { e.preventDefault(); held[dir] = v; };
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
            };
        });
        const resume = document.getElementById("resume");
        const quit = document.getElementById("quit");
        if (resume) resume.onclick = () => setPaused(false);
        if (quit) quit.onclick = () => { stop(); if (dotnet) dotnet.invokeMethodAsync("OnQuit"); };
    }

    function layoutGuard() {
        const rotate = document.getElementById("rotate");
        if (!rotate) return;
        const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 900;
        rotate.hidden = !portrait;
        if (portrait && running && !paused) setPaused(true);
    }

    function stop() {
        running = false;
        paused = false;
        ended = false;
        cancelAnimationFrame(raf);
        keys.clear();
    }

    window.highWire = {
        boot(ref) {
            dotnet = ref;
            const best = readBest();
            window.addEventListener("keydown", e => onKey(e, true));
            window.addEventListener("keyup", e => onKey(e, false));
            window.addEventListener("blur", () => setPaused(true));
            document.addEventListener("visibilitychange", () => { if (document.hidden) setPaused(true); });
            window.addEventListener("resize", layoutGuard);
            layoutGuard();
            draw(null, 0);
            return {
                bestScore: best.score || 0,
                bestTime: best.time ?? null,
                showTouch: flag("touch"),
                showFps: flag("fps"),
                touchLikely: matchMedia("(pointer: coarse)").matches || window.innerWidth < 820
            };
        },
        readHash: () => hashScreen(),
        writeHash(screen) {
            const next = screen ? "#/" + screen : "#/";
            if (location.hash !== next) history.replaceState(null, "", next);
        },
        saveFlag(name, on) {
            localStorage.setItem("highwire-" + name, on ? "1" : "0");
        },
        start(forceTouch, fpsOn) {
            stop();
            showFps = !!fpsOn;
            const touch = document.getElementById("touch");
            if (touch) touch.hidden = !(forceTouch || matchMedia("(pointer: coarse)").matches || window.innerWidth < 820);
            bindTouch();
            layoutGuard();
            const params = new URLSearchParams(location.search);
            const seed = params.has("seed") ? Number(params.get("seed")) || 1 : (Date.now() % 100000) + 1;
            DotNet.invokeMethod("HighWire.App", "Begin", seed);
            running = true;
            paused = false;
            ended = false;
            last = 0;
            acc = 0;
            fpsStamp = performance.now();
            frames = 0;
            raf = requestAnimationFrame(frame);
            window.highWireSeed = seed;
        },
        stop,
        remember(score, finishSeconds) {
            const best = readBest();
            if (score > (best.score || 0)) best.score = score;
            if (finishSeconds != null && (best.time == null || finishSeconds < best.time)) best.time = finishSeconds;
            writeBest(best);
            draw(lastSnap, 0);
            return { bestScore: best.score || 0, bestTime: best.time ?? null, showTouch: flag("touch"), showFps: flag("fps"), touchLikely: false };
        }
    };

    window.highWireSnapshot = () => lastSnap;
})();
