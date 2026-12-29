import * as THREE from "./vendor/three.module.min.js";

const LANE_Z = [-5.2, -1.75, 1.75, 5.2];
const ROPE_Y = 6.15;
const SPAN = 36;
const COLORS = [0xfff1c8, 0xff6b6b, 0x3ec6ff, 0xc084fc];

function toonGradient() {
    const data = new Uint8Array([40, 40, 40, 255, 140, 140, 140, 255, 220, 220, 220, 255, 255, 255, 255, 255]);
    const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    return tex;
}
const TOON = toonGradient();
function toon(color, extras = {}) {
    return new THREE.MeshToonMaterial({ color, gradientMap: TOON, ...extras });
}

function worldX(x) { return -SPAN / 2 + x * SPAN; }
function laneZ(lane) {
    const i = Math.max(0, Math.min(3, lane));
    const a = Math.floor(i);
    const b = Math.min(3, a + 1);
    const t = i - a;
    return LANE_Z[a] + (LANE_Z[b] - LANE_Z[a]) * t;
}
function sag(x) {
    const u = x * 2 - 1;
    return ROPE_Y - (1 - u * u) * 0.62;
}

function canvasTexture(draw, size, repeat) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    draw(canvas.getContext("2d"), size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    return tex;
}

function makeTextures() {
    const wood = canvasTexture((ctx, s) => {
        ctx.fillStyle = "#6a4332";
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 18; i++) {
            ctx.strokeStyle = i % 2 ? "rgba(40,20,14,0.35)" : "rgba(180,120,80,0.22)";
            ctx.beginPath();
            ctx.moveTo(0, i * 8);
            ctx.bezierCurveTo(s * 0.3, i * 8 + 3, s * 0.7, i * 8 - 3, s, i * 8 + 1);
            ctx.stroke();
        }
    }, 128, 2);
    const stone = canvasTexture((ctx, s) => {
        ctx.fillStyle = "#3a3034";
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 80; i++) {
            const g = 40 + (i * 17) % 50;
            ctx.fillStyle = `rgba(${g},${g - 6},${g - 4},0.45)`;
            ctx.fillRect((i * 37) % s, (i * 53) % s, 10 + (i % 9), 7 + (i % 6));
        }
    }, 128, 3);
    const cloth = canvasTexture((ctx, s) => {
        ctx.fillStyle = "#6e1c28";
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = "rgba(255,210,160,0.08)";
        for (let y = 0; y < s; y += 6) ctx.fillRect(0, y, s, 2);
    }, 64, 2);
    const metal = canvasTexture((ctx, s) => {
        ctx.fillStyle = "#6a5044";
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 40; i++) {
            ctx.fillStyle = `rgba(255,220,180,${0.04 + (i % 5) * 0.02})`;
            ctx.fillRect(0, i * 3, s, 1);
        }
    }, 64, 2);
    return { wood, stone, cloth, metal };
}

export function createStage(canvas, quality) {
    const low = quality === "low";
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, alpha: false });
    renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.shadowMap.enabled = !low;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a0a3a);
    scene.fog = new THREE.FogExp2(0x24104a, low ? 0.010 : 0.007);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = low ? 1.05 : 1.18;

    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 180);
    const cam = { lookX: 0, lookZ: 0, shake: 0, zoom: 0, intro: 1, hitstop: 0 };

    const tex = makeTextures();
    scene.add(new THREE.HemisphereLight(0xffd6f0, 0x2a1860, 0.95));
    const key = new THREE.DirectionalLight(0xfff0d0, 2.15);
    key.position.set(-10, 22, 12);
    key.castShadow = !low;
    if (!low) {
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.camera.left = -28;
        key.shadow.camera.right = 28;
        key.shadow.camera.top = 18;
        key.shadow.camera.bottom = -16;
        key.shadow.camera.far = 60;
    }
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x7ad7ff, 0.7);
    const magenta = new THREE.DirectionalLight(0xff5ad2, 0.35);
    magenta.position.set(-14, 8, 10);
    scene.add(magenta);
    fill.position.set(12, 10, -14);
    scene.add(fill);

    const world = buildWorld(scene, tex, low);
    const walkers = [0, 1, 2, 3].map(i => makeWalker(i, tex));
    walkers.forEach(w => scene.add(w.group));

    const launchers = LANE_Z.map((z, lane) => makeLauncher(lane, z, tex, low));
    launchers.forEach(l => scene.add(l.group));

    const laneLights = LANE_Z.map(z => {
        const mesh = new THREE.Mesh(
            new THREE.PlaneGeometry(SPAN, 1.15),
            new THREE.MeshBasicMaterial({ color: 0xff6a3a, transparent: true, opacity: 0, depthWrite: false })
        );
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(0, ROPE_Y - 0.15, z);
        scene.add(mesh);
        return mesh;
    });

    const ropeDipPool = [0, 1, 2, 3].map(() => {
        const dip = new THREE.Mesh(
            new THREE.SphereGeometry(0.22, 8, 6),
            toon(0xffe7a8, { emissive: 0x6a4810, emissiveIntensity: 0.2 })
        );
        dip.scale.set(1.6, 0.45, 0.7);
        dip.visible = false;
        scene.add(dip);
        return dip;
    });
    const daggerPool = [];
    const coinPool = [];
    const runePool = [];
    const pendulumPool = [];
    const gustMarks = LANE_Z.map(z => {
        const group = new THREE.Group();
        for (let i = 0; i < 5; i++) {
            const pole = new THREE.Mesh(
                new THREE.CylinderGeometry(0.04, 0.05, 1.6, 5),
                new THREE.MeshStandardMaterial({ color: 0x6a4a38 })
            );
            const cloth = new THREE.Mesh(
                new THREE.PlaneGeometry(1.15, 0.7),
                new THREE.MeshStandardMaterial({ color: 0xf0d2a0, side: THREE.DoubleSide, emissive: 0x6a4020, emissiveIntensity: 0.25 })
            );
            cloth.position.set(0.55, 0.35, 0);
            pole.position.set(-14 + i * 7, ROPE_Y + 0.9, z + 0.55);
            cloth.position.x += pole.position.x;
            cloth.position.y += pole.position.y;
            cloth.position.z = pole.position.z;
            group.add(pole, cloth);
        }
        group.visible = false;
        scene.add(group);
        return group;
    });
    const frayMarks = [];
    const dashMark = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.46, 18),
        new THREE.MeshBasicMaterial({ color: 0x9fe7ff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    dashMark.rotation.x = -Math.PI / 2;
    dashMark.visible = false;
    scene.add(dashMark);

    const particles = [];
    const floaters = [];
    const particleCap = low ? 36 : 90;
    let time = 0;
    let crowdMood = 0;

    function resize() {
        const w = canvas.clientWidth || 1280;
        const h = canvas.clientHeight || 720;
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
    }

    function burst(x, y, z, color, count) {
        const room = Math.max(0, particleCap - particles.length);
        const n = Math.min(room, low ? Math.min(5, count) : count);
        for (let i = 0; i < n; i++) {
            const m = new THREE.Mesh(
                new THREE.SphereGeometry(0.07, 5, 4),
                new THREE.MeshBasicMaterial({ color })
            );
            m.position.set(x, y, z);
            scene.add(m);
            particles.push({
                mesh: m,
                vx: (Math.random() - 0.5) * 5,
                vy: 1.2 + Math.random() * 3.4,
                vz: (Math.random() - 0.5) * 5,
                life: 0.4 + Math.random() * 0.35
            });
        }
    }

    function syncPool(pool, count, factory) {
        while (pool.length < count) {
            const item = factory();
            scene.add(item);
            pool.push(item);
        }
        pool.forEach((item, i) => { item.visible = i < count; });
    }

    function render(snap, dt) {
        if (cam.hitstop > 0) {
            cam.hitstop = Math.max(0, cam.hitstop - dt);
            dt *= 0.15;
        }
        time += dt;
        resize();
        const player = snap?.walkers?.find(w => w.player);
        const px = player ? worldX(player.x) : 0;
        const pz = player ? laneZ(player.lane) : 0;
        const threat = (snap?.telegraphs?.length || 0) + (snap?.daggers?.length || 0);
        const ahead = 3.2 + Math.min(2.4, threat * 0.35);
        cam.lookX += ((px * 0.42 + ahead) - cam.lookX) * Math.min(1, dt * 2.4);
        cam.lookZ += (pz * 0.12 - cam.lookZ) * Math.min(1, dt * 2.2);
        if (cam.intro > 0) cam.intro = Math.max(0, cam.intro - dt / 2.6);
        if (cam.shake > 0) cam.shake = Math.max(0, cam.shake - dt * 2.6);
        if (cam.zoom > 0) cam.zoom = Math.max(0, cam.zoom - dt * 1.4);

        const intro = cam.intro;
        const shake = cam.shake;
        const fly = intro * intro;
        camera.position.set(
            cam.lookX * 0.35 + Math.sin(time * 0.12) * 0.25 + (Math.random() - 0.5) * shake + fly * 10,
            17.6 + fly * 8 - cam.zoom * 1.4,
            25.5 + fly * 10 - cam.zoom * 2
        );
        camera.lookAt(cam.lookX * 0.45, 5.2 - fly * 1.2, cam.lookZ);

        world.tick(time, dt, crowdMood);
        const bulbs = scene.userData.bulbs;
        if (bulbs) {
            const phase = Math.floor(time * 6) % 3;
            bulbs.material.color.setHSL((phase * 0.12 + 0.08) % 1, 0.85, 0.62);
        }
        crowdMood = Math.max(0, crowdMood - dt * 0.7);

        if (snap) updateActors(snap, dt);
        else idleActors(dt);
        updateParticles(dt);
        renderer.render(scene, camera);
        return projectFloaters();
    }

    function idleActors(dt) {
        walkers.forEach((rig, i) => {
            rig.group.visible = true;
            const x = worldX(0);
            rig.group.position.set(x, sag(0) + 0.02, LANE_Z[i === 0 ? 1 : i === 1 ? 0 : i]);
            poseWalker(rig, { mood: "ready", facing: 1, air: 0, fall: 0, shield: 0, grace: false, haste: 0, stagger: 0, flash: false, dashing: false }, dt, i);
        });
        launchers.forEach(l => { l.arm.rotation.z = -0.2; l.glow.material.emissiveIntensity = 0.25; });
        laneLights.forEach(m => { m.material.opacity = 0; });
        launchers.forEach(l => { l.muzzle.visible = false; l.glow.material.emissiveIntensity = 0.35; });
        dashMark.visible = false;
    }

    function updateActors(snap, dt) {
        for (const walker of snap.walkers || []) {
            const rig = walkers[walker.id];
            if (!rig) continue;
            const gone = walker.mood === "eliminated";
            rig.group.visible = !gone;
            if (gone) continue;
            const falling = walker.mood === "falling";
            let y = sag(Math.max(0, Math.min(1, walker.x))) + 0.02;
            if (walker.air > 0) y += Math.sin(walker.air * Math.PI) * 1.45;
            if (walker.dashing) y += 0.18;
            if (falling) y -= walker.fall * 16.5;
            rig.group.position.set(worldX(walker.x), y, laneZ(walker.lane));
            poseWalker(rig, walker, dt, walker.id);
            if (rig.gauge && walker.player) updateGauge(rig.gauge, walker, snap);
            if (walker.mood !== "falling" && walker.mood !== "eliminated") {
                const dip = ropeDipPool[walker.id];
                if (dip) {
                    dip.visible = true;
                    dip.position.set(worldX(walker.x), sag(walker.x) - 0.16, laneZ(walker.lane));
                    dip.scale.y = 1 + Math.abs(walker.lean || 0) * 0.4;
                }
            }
        }
        ropeDipPool.forEach((dip, i) => {
            const walker = (snap.walkers || []).find(w => w.id === i);
            if (!walker || walker.mood === "falling" || walker.mood === "eliminated") dip.visible = false;
        });

        const daggers = snap.daggers || [];
        syncPool(daggerPool, daggers.length, makeDagger);
        daggers.forEach((d, i) => {
            const mesh = daggerPool[i];
            mesh.position.set(worldX(d.x), sag(Math.max(0, Math.min(1, d.x))) + 0.32, laneZ(d.lane));
            mesh.rotation.x += dt * 18;
        });

        const coins = snap.coins || [];
        syncPool(coinPool, coins.length, makeCoin);
        coins.forEach((c, i) => {
            const mesh = coinPool[i];
            mesh.position.set(worldX(c.x), sag(c.x) + 0.72 + Math.sin(time * 3 + c.x * 8) * 0.08, laneZ(c.lane));
            mesh.rotation.y += dt * 3.4;
        });

        const runes = snap.runes || [];
        syncPool(runePool, runes.length, () => makeRune("haste"));
        runes.forEach((r, i) => {
            const mesh = runePool[i];
            mesh.userData.kind = r.kind;
            const ward = r.kind === "ward";
            const steady = r.kind === "steady";
            mesh.children[0].material.color.set(ward ? 0x8fd0ff : steady ? 0xb8f0c8 : 0xffd27a);
            mesh.children[0].material.emissive.set(ward ? 0x3a80c8 : steady ? 0x2a8a58 : 0xc87820);
            mesh.position.set(worldX(r.x), sag(r.x) + 0.85 + Math.sin(time * 2.4 + r.x) * 0.1, laneZ(r.lane));
            mesh.rotation.y += dt * 2.2;
        });

        const pendulums = snap.pendulums || [];
        syncPool(pendulumPool, pendulums.length, makePendulum);
        pendulums.forEach((p, i) => {
            const rig = pendulumPool[i];
            const swing = p.striking ? Math.sin(time * 14) * 0.9 : -0.9 + p.progress * 0.5;
            rig.position.set(worldX(p.x), sag(p.x) + 2.8, laneZ(p.lane));
            rig.rotation.z = swing;
            rig.userData.arc.material.opacity = p.striking ? 0.8 : 0.35 + p.progress * 0.45;
            rig.userData.arc.scale.setScalar(1.1 + p.progress * 0.7);
            rig.userData.blade.material.emissiveIntensity = p.striking ? 1.1 : 0.35 + p.progress * 0.4;
        });

        gustMarks.forEach(g => { g.visible = false; });
        for (const gust of snap.gusts || []) {
            const mark = gustMarks[gust.lane];
            if (!mark) continue;
            mark.visible = true;
            const whip = gust.warning ? 0.85 : 0.35;
            mark.children.forEach((part, i) => {
                if (part.geometry?.type === "PlaneGeometry")
                    part.rotation.y = Math.sin(time * (gust.warning ? 14 : 7) + i) * whip;
            });
        }

        syncFrays(snap.frays || []);

        laneLights.forEach(m => { m.material.opacity = 0; });
        for (const tell of snap.telegraphs || []) {
            const light = laneLights[tell.lane];
            if (light) light.material.opacity = 0.38 + tell.progress * 0.4;
        }

        (snap.launchers || []).forEach(state => {
            const rig = launchers[state.lane];
            if (!rig) return;
            if (state.state === "winding") {
                rig.arm.rotation.z = -0.15 - state.progress * 0.55;
                rig.wheel.rotation.x += dt * (4 + state.progress * 10);
                rig.glow.material.emissiveIntensity = 0.6 + state.progress * 2.2;
                rig.muzzle.visible = state.progress > 0.72;
                rig.group.rotation.y = Math.sin(time * 10) * 0.05 * state.progress;
            } else if (state.state === "firing") {
                rig.arm.rotation.z = 0.2;
                rig.wheel.rotation.x += dt * 2;
                rig.glow.material.emissiveIntensity = 2.4;
                rig.muzzle.visible = true;
            } else {
                rig.arm.rotation.z += (-0.08 - rig.arm.rotation.z) * Math.min(1, dt * 4);
                rig.glow.material.emissiveIntensity = 0.35;
                rig.muzzle.visible = false;
                rig.group.rotation.y = 0;
            }
        });

        const player = snap.walkers?.find(w => w.player);
        if (player && player.dashTarget >= 0 && player.mood !== "falling" && player.mood !== "finished") {
            dashMark.visible = true;
            dashMark.position.set(worldX(player.dashTarget), sag(player.dashTarget) + 0.06, laneZ(player.lane));
        } else dashMark.visible = false;
    }

    function syncFrays(frays) {
        while (frayMarks.length < frays.length) {
            const mesh = new THREE.Mesh(
                new THREE.BoxGeometry(1, 0.12, 0.28),
                new THREE.MeshStandardMaterial({ color: 0xc45a38, emissive: 0x8a2810, emissiveIntensity: 0.7 })
            );
            scene.add(mesh);
            frayMarks.push(mesh);
        }
        frayMarks.forEach((mesh, i) => {
            const fray = frays[i];
            mesh.visible = !!fray;
            if (!fray) return;
            const x0 = worldX(fray.x0);
            const x1 = worldX(fray.x1);
            mesh.position.set((x0 + x1) / 2, sag((fray.x0 + fray.x1) / 2) - 0.02, laneZ(fray.lane));
            mesh.scale.x = Math.max(0.4, x1 - x0);
        });
    }

    function poseWalker(rig, walker, dt, id) {
        const moving = walker.mood === "running" || walker.dashing;
        const stride = moving ? Math.sin(time * (walker.dashing ? 16 : 9) + id) : Math.sin(time * 2.2 + id) * 0.15;
        rig.legL.rotation.x = stride * (moving ? 0.7 : 0.12);
        rig.legR.rotation.x = -stride * (moving ? 0.7 : 0.12);
        const balance = 0.85 + Math.sin(time * 2.6 + id) * 0.16;
        rig.armL.rotation.z = balance + (walker.lean || 0) * 0.55;
        rig.armR.rotation.z = -balance + (walker.lean || 0) * 0.55;
        if (rig.pole) rig.pole.rotation.x = (walker.lean || 0) * 0.35;
        if (walker.wobbling) rig.group.position.y += Math.sin(time * 18) * 0.04;
        rig.group.rotation.y = walker.facing < 0 ? Math.PI : 0;
        rig.group.rotation.z = (walker.lean || 0) * 0.55;
        rig.group.rotation.x = 0;
        if (walker.mood === "jumping" || walker.air > 0) {
            rig.legL.rotation.x = -0.6;
            rig.legR.rotation.x = 0.4;
            rig.armL.rotation.z = 1.4;
            rig.armR.rotation.z = -1.4;
        }
        if (walker.mood === "falling") {
            rig.group.rotation.z = walker.fall * 2.2;
            rig.group.rotation.x = walker.fall * 1.4;
        }
        if (walker.mood === "finished") {
            rig.armL.rotation.z = 2.3;
            rig.armR.rotation.z = -2.3;
        }
        if (walker.stagger > 0) rig.group.rotation.z += Math.sin(time * 30) * 0.18;
        if (rig.wobble > 0) {
            rig.wobble = Math.max(0, rig.wobble - dt * 3);
            rig.group.rotation.z += Math.sin(time * 26) * rig.wobble * 0.22;
        }
        rig.flash.material.opacity = walker.flash ? 0.55 : 0;
        rig.shield.visible = walker.shield > 0 || walker.grace;
        rig.shield.material.opacity = walker.shield > 0 ? 0.3 : 0.12;
        rig.shield.rotation.y += dt * 1.6;
        rig.haste.visible = walker.haste > 0;
        rig.shieldIcon.visible = walker.shield > 0;
        if (rig.ring) rig.ring.rotation.z += dt * 0.6;
        if (rig.cape) rig.cape.rotation.x = Math.sin(time * 3 + id) * 0.12;
        if (rig.scarf) rig.scarf.rotation.z = Math.sin(time * 4 + id) * 0.2;
    }

    function updateParticles(dt) {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life -= dt;
            p.vy -= dt * 7;
            p.mesh.position.x += p.vx * dt;
            p.mesh.position.y += p.vy * dt;
            p.mesh.position.z += p.vz * dt;
            if (p.life <= 0) {
                scene.remove(p.mesh);
                p.mesh.geometry.dispose();
                particles.splice(i, 1);
            }
        }
        for (let i = floaters.length - 1; i >= 0; i--) {
            floaters[i].life -= dt;
            floaters[i].y += dt * 1.3;
            if (floaters[i].life <= 0) floaters.splice(i, 1);
        }
    }

    function projectFloaters() {
        return floaters.map(f => {
            const v = new THREE.Vector3(f.x, f.y, f.z).project(camera);
            return {
                text: f.text,
                x: (v.x * 0.5 + 0.5) * 100,
                y: (-v.y * 0.5 + 0.5) * 100,
                life: f.life
            };
        });
    }

    function handleEvents(events, snap) {
        for (const ev of events || []) {
            const x = worldX(Math.max(0, Math.min(1, ev.x)));
            const z = laneZ(ev.lane < 0 ? 1 : ev.lane);
            const y = sag(Math.max(0, Math.min(1, ev.x))) + 0.7;
            if (ev.kind === "hit") {
                cam.shake = 0.7;
                cam.hitstop = 0.08;
                cam.zoom = 0.45;
                burst(x, y, z, 0xffc080, 18);
                burst(x, y, z, 0xff5533, 10);
                if (ev.walker === 0) floaters.push({ text: "-1 try", x, y: y + 0.5, z, life: 0.9 });
            } else if (ev.kind === "deflect") {
                cam.shake = 0.28;
                burst(x, y, z, 0xbfe8ff, 14);
                floaters.push({ text: "Deflect", x, y: y + 0.4, z, life: 0.7 });
            } else if (ev.kind === "coin") {
                burst(x, y, z, 0xf0d48a, 10);
                if (ev.walker === 0) floaters.push({ text: "+40", x, y: y + 0.4, z, life: 0.85 });
            } else if (ev.kind === "rune") {
                burst(x, y, z, 0xffe0a0, 12);
                floaters.push({ text: "Rune", x, y: y + 0.45, z, life: 0.8 });
            } else if (ev.kind === "dash") {
                burst(x, y, z, 0x9fe7ff, 8);
            } else if (ev.kind === "encore") {
                cam.zoom = 0.35;
                burst(x, y + 0.4, z, 0xffe6b0, 16);
                floaters.push({ text: "Encore", x, y: y + 0.6, z, life: 0.9 });
            } else if (ev.kind === "bump") {
                cam.shake = 0.22;
                burst(x, y, z, 0xe8d2b0, 8);
            } else             if (ev.kind === "finish") {
                crowdMood = 1;
                cam.zoom = 0.5;
                burst(worldX(1) - 1.2, 7.1, z, 0xffe0a0, 16);
                burst(worldX(1) - 1.2, 8.2, z, 0xff5ad2, 14);
                burst(worldX(1) - 1.2, 8.6, z, 0x7ad7ff, 12);
            } else if (ev.kind === "save") {
                cam.hitstop = 0.12;
                burst(x, y, z, 0xfff1b0, 10);
            } else if (ev.kind === "respawn") {
                burst(worldX(0), 6.4, z, 0xffe6c4, 8);
            } else if (ev.kind === "launch") {
                burst(worldX(1) + 1.4, sag(1) + 0.4, z, 0xff8844, 6);
            } else if (ev.kind === "jump") {
                const rig = walkers[ev.walker];
                if (rig) rig.pendingLand = true;
            }
        }
        for (const walker of snap?.walkers || []) {
            const rig = walkers[walker.id];
            if (rig?.pendingLand && walker.mood !== "jumping" && walker.mood !== "falling") {
                rig.wobble = 1;
                rig.pendingLand = false;
            }
        }
    }

    function setIntro() { cam.intro = 1; }
    function dispose() { renderer.dispose(); }
    function perf() {
        return {
            calls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            textures: renderer.info.memory.textures,
            geometries: renderer.info.memory.geometries
        };
    }

    resize();
    idleActors(0.016);
    return { render, handleEvents, setIntro, dispose, resize, perf };
}

function buildWorld(scene, tex, low) {
    const stone = new THREE.MeshStandardMaterial({ map: tex.stone, color: 0x8a7874, roughness: 0.92 });
    const wood = new THREE.MeshStandardMaterial({ map: tex.wood, color: 0xc4a080, roughness: 0.78 });
    const cloth = new THREE.MeshStandardMaterial({ map: tex.cloth, color: 0xaa4450, roughness: 0.86, side: THREE.DoubleSide });
    const metal = new THREE.MeshStandardMaterial({ map: tex.metal, color: 0xd2a078, metalness: 0.45, roughness: 0.36, emissive: 0x6a3018, emissiveIntensity: 0.35 });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(56, 1.2, 30), new THREE.MeshStandardMaterial({ map: tex.stone, color: 0x2a2024, roughness: 1 }));
    floor.position.y = -14.2;
    floor.receiveShadow = !low;
    scene.add(floor);

    for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(58, 16, 2.2), stone);
        wall.position.set(0, -5.2, side * 13.4);
        wall.receiveShadow = !low;
        scene.add(wall);
        for (let i = 0; i < 5; i++) {
            const ledge = new THREE.Mesh(new THREE.BoxGeometry(8 + (i % 3), 0.7, 2.4), stone);
            ledge.position.set(-18 + i * 9, -8.5 + (i % 2) * 1.6, side * 11.6);
            scene.add(ledge);
        }
        const cliff = new THREE.Mesh(new THREE.BoxGeometry(58, 6, 4), stone);
        cliff.position.set(0, -11.2, side * 16.5);
        scene.add(cliff);
    }

    const gears = [];
    const gearSpots = [[-12, -8.4, -3, 2.3], [-4, -8.8, 2.4, 2.8], [5, -8.2, -2.6, 2.1], [12, -8.6, 3, 2.5]];
    for (const [x, y, z, r] of gearSpots) {
        const cog = makeCog(r, 10, metal);
        cog.position.set(x, y, z);
        cog.userData.spin = 0.4;
        scene.add(cog);
        gears.push(cog);
    }
    for (const [x, z, len] of [[-8, -6, 14], [6, 6.2, 16], [0, 0, 20]]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, len, 8), metal);
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(x, -7.6, z);
        scene.add(pipe);
    }
    const under = new THREE.PointLight(0xff7a3a, low ? 6 : 14, 42);
    under.position.set(0, -8.6, 0);
    scene.add(under);
    const under2 = new THREE.PointLight(0xffb060, low ? 2 : 5, 24);
    under2.position.set(-8, -10, 2);
    scene.add(under2);

    addCanopy(scene, low);
    addMarquee(scene);
    const ropeDips = [];
    const ropeMat = toon(0xfff3c4, { emissive: 0xaa7020, emissiveIntensity: 0.45 });
    for (let lane = 0; lane < 4; lane++) {
        const points = [];
        for (let i = 0; i <= 28; i++) {
            const x = i / 28;
            points.push(new THREE.Vector3(worldX(x), sag(x), LANE_Z[lane]));
        }
        const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, 0.07, 5, false), ropeMat);
        rope.castShadow = !low;
        scene.add(rope);
        ropeDips.push(rope);
        for (const end of [0, 1]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 7.2, 7), wood);
            post.position.set(worldX(end) + (end === 0 ? -1.15 : 1.15), 2.7, LANE_Z[lane]);
            post.castShadow = !low;
            scene.add(post);
        }
    }

    addKeep(scene, -21.2, wood, stone, low);
    addKeep(scene, 21.2, wood, stone, low);

    const banners = [];
    for (let i = 0; i < 6; i++) {
        const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.4), cloth);
        banner.position.set(-15 + i * 6, 10.2, i % 2 ? -8.4 : 8.4);
        scene.add(banner);
        banners.push(banner);
    }

    const flames = [];
    for (const [x, z] of [[-19, -7], [-19, 7], [19, -7], [19, 7], [-8, -9.2], [8, 9.2]]) {
        const torch = new THREE.Group();
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.1, 5), wood);
        const flame = new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 6, 5),
            new THREE.MeshBasicMaterial({ color: 0xffb15a })
        );
        flame.position.y = 0.7;
        torch.add(stick, flame);
        torch.position.set(x, 6.4, z);
        scene.add(torch);
        flames.push(flame);
        if (!low) {
            const light = new THREE.PointLight(0xff9a4a, 1.4, 8);
            light.position.set(x, 7.1, z);
            scene.add(light);
        }
    }

    const wheel = makeWheel(metal, cloth);
    wheel.position.set(-8, 8, -24);
    scene.add(wheel);
    const carousel = makeCarousel(wood, cloth);
    carousel.position.set(12, 1.2, -22);
    scene.add(carousel);
    for (const [x, z, s] of [[-20, -20, 1.4], [4, -26, 1.8], [22, -18, 1.2]]) {
        const tent = new THREE.Mesh(new THREE.ConeGeometry(3.2 * s, 4.2 * s, 6), cloth);
        tent.position.set(x, 1.2, z);
        scene.add(tent);
    }

    const crowd = makeCrowd(low);
    scene.add(crowd.mesh);
    scene.add(crowd.heads);

    const emberCount = low ? 24 : 70;
    const emberGeo = new THREE.SphereGeometry(0.05, 4, 3);
    const embers = new THREE.InstancedMesh(emberGeo, new THREE.MeshBasicMaterial({ color: 0xffb070 }), emberCount);
    const dummy = new THREE.Object3D();
    const emberSeed = [];
    for (let i = 0; i < emberCount; i++) {
        emberSeed.push({ x: (Math.random() - 0.5) * 40, y: Math.random() * 8 - 2, z: (Math.random() - 0.5) * 16, s: 0.4 + Math.random() });
    }
    scene.add(embers);

    const birds = [];
    if (!low) {
        for (let i = 0; i < 5; i++) {
            const bird = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4, 4), new THREE.MeshBasicMaterial({ color: 0x1a1014 }));
            bird.rotation.z = Math.PI / 2;
            scene.add(bird);
            birds.push(bird);
        }
    }

    const fogSheets = [];
    for (let i = 0; i < (low ? 1 : 3); i++) {
        const sheet = new THREE.Mesh(
            new THREE.PlaneGeometry(50, 8),
            new THREE.MeshBasicMaterial({ color: 0x2a181c, transparent: true, opacity: 0.16, depthWrite: false })
        );
        sheet.position.set(0, -6 - i * 1.6, 0);
        scene.add(sheet);
        fogSheets.push(sheet);
    }

    scene.userData.ropeDips = ropeDips;
    return {
        tick(time, dt, mood) {
            wheel.rotation.z += dt * 0.25;
            carousel.rotation.y += dt * 0.45;
            gears.forEach(g => { g.rotation.z += dt * (g.userData.spin || 0.3); });
            banners.forEach((b, i) => { b.rotation.y = Math.sin(time * 1.6 + i) * 0.25; });
            flames.forEach((f, i) => {
                const k = 0.85 + Math.sin(time * 11 + i * 2) * 0.2;
                f.scale.setScalar(k);
            });
            crowd.update(time, mood);
            for (let i = 0; i < emberCount; i++) {
                const e = emberSeed[i];
                e.y += dt * e.s;
                if (e.y > 9) e.y = -4;
                dummy.position.set(e.x + Math.sin(time + i) * 0.4, e.y, e.z);
                dummy.scale.setScalar(0.7 + e.s * 0.3);
                dummy.updateMatrix();
                embers.setMatrixAt(i, dummy.matrix);
            }
            embers.instanceMatrix.needsUpdate = true;
            birds.forEach((bird, i) => {
                bird.position.set(Math.sin(time * 0.3 + i) * 22, 11 + Math.sin(time + i) * 0.6, -10 + i * 3);
            });
            fogSheets.forEach((sheet, i) => { sheet.position.x = Math.sin(time * 0.15 + i) * 2; });
        }
    };
}

function addCanopy(scene, low) {
    const stripeA = toon(0xff3b6b);
    const stripeB = toon(0xfff4d2);
    for (let i = 0; i < 10; i++) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.18, 28), i % 2 ? stripeA : stripeB);
        panel.scale.z = 0.28;
        panel.position.set(-22 + i * 5, 16.8 - Math.abs(i - 4.5) * 0.08, -13.5);
        panel.rotation.z = (i - 4.5) * 0.02;
        scene.add(panel);
    }
    const valance = new THREE.Mesh(new THREE.BoxGeometry(52, 0.7, 0.2), toon(0xffd24a, { emissive: 0x6a3a00, emissiveIntensity: 0.3 }));
    valance.position.set(0, 15.6, -12.6);
    scene.add(valance);
    if (!low) {
        const bulbs = new THREE.InstancedMesh(
            new THREE.SphereGeometry(0.09, 6, 5),
            new THREE.MeshBasicMaterial({ color: 0xfff1b0 }),
            36
        );
        const dummy = new THREE.Object3D();
        for (let i = 0; i < 36; i++) {
            dummy.position.set(-17 + (i % 18) * 2, 15.4, i < 18 ? -12.4 : 12.6);
            dummy.updateMatrix();
            bulbs.setMatrixAt(i, dummy.matrix);
        }
        bulbs.userData.chase = true;
        scene.add(bulbs);
        scene.userData.bulbs = bulbs;
    }
}

function addMarquee(scene) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#3a1058";
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = "#ffe27a";
    ctx.font = "72px Bungee, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("HIGH WIRE", 256, 86);
    const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(8.5, 2.1),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas) })
    );
    sign.position.set(0, 14.4, -12.4);
    scene.add(sign);
}

function addKeep(scene, x, wood, stone, low) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.5, 14), wood);
    deck.position.set(x, 5.85, 0);
    deck.receiveShadow = !low;
    deck.castShadow = !low;
    scene.add(deck);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.2, 3.2), stone);
    tower.position.set(x + (x < 0 ? -1.6 : 1.6), 8.1, x < 0 ? -5.4 : 5.4);
    scene.add(tower);
    for (let i = 0; i < 4; i++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 2.2), stone);
        step.position.set(x + (x < 0 ? -2.6 : 2.6), 4.6 + i * 0.32, 0);
        scene.add(step);
    }
}

function makeWheel(metal, cloth) {
    const group = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.12, 6, 18), metal);
    group.add(rim);
    for (let i = 0; i < 8; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 8.2, 0.08), metal);
        spoke.rotation.z = (i / 8) * Math.PI;
        group.add(spoke);
        const car = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5), cloth);
        const a = (i / 8) * Math.PI * 2;
        car.position.set(Math.cos(a) * 4.2, Math.sin(a) * 4.2, 0);
        group.add(car);
    }
    return group;
}

function makeCarousel(wood, cloth) {
    const group = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.4, 10), wood);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.4, 8), cloth);
    roof.position.y = 2.2;
    group.add(base, roof);
    for (let i = 0; i < 6; i++) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 5), wood);
        const a = (i / 6) * Math.PI * 2;
        pole.position.set(Math.cos(a) * 1.6, 1.1, Math.sin(a) * 1.6);
        group.add(pole);
    }
    return group;
}

function makeCrowd(low) {
    const count = low ? 28 : 64;
    const mesh = new THREE.InstancedMesh(
        new THREE.CapsuleGeometry(0.22, 0.55, 2, 5),
        new THREE.MeshStandardMaterial({ color: 0x6a4044, roughness: 1 }),
        count
    );
    const heads = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.16, 6, 5),
        new THREE.MeshStandardMaterial({ color: 0xc4a088, roughness: 0.8 }),
        count
    );
    const dummy = new THREE.Object3D();
    const seats = [];
    for (let i = 0; i < count; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        seats.push({
            x: -16 + (i % 16) * 2.1,
            y: 6.15 + Math.floor(i / 16) * 0.4,
            z: side * (9.2 + (i % 3) * 0.45)
        });
    }
    return {
        mesh,
        heads,
        update(time, mood) {
            seats.forEach((seat, i) => {
                const y = seat.y + Math.sin(time * 3 + i) * (0.03 + mood * 0.16);
                dummy.position.set(seat.x, y, seat.z);
            dummy.rotation.y = Math.sin(time * 2 + i) * 0.15;
                dummy.updateMatrix();
                mesh.setMatrixAt(i, dummy.matrix);
                dummy.position.set(seat.x, y + 0.48, seat.z);
                dummy.updateMatrix();
                heads.setMatrixAt(i, dummy.matrix);
            });
            mesh.instanceMatrix.needsUpdate = true;
            heads.instanceMatrix.needsUpdate = true;
        }
    };
}

function makeLauncher(lane, z, tex, low) {
    const group = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ map: tex.metal, color: 0xc4a078, metalness: 0.42, roughness: 0.38, emissive: 0x3a2010, emissiveIntensity: 0.2 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x3a2820, metalness: 0.35, roughness: 0.5 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 1.3), dark);
    base.position.y = 0.1;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.35, 1.05), metal);
    body.position.set(0.15, 0.95, 0);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.07, 6, 12), metal);
    wheel.position.set(0.55, 1.15, 0.62);
    const arm = new THREE.Group();
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.8, 8), metal);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.x = -0.9;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.28, 8), dark);
    tip.rotation.z = Math.PI / 2;
    tip.position.x = -1.85;
    arm.add(barrel, tip);
    arm.position.set(-0.2, 1.15, 0);
    const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xffe0b0, emissive: 0xff6a30, emissiveIntensity: 0.45 })
    );
    glow.position.set(-2.15, 1.15, 0);
    const muzzle = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.85 })
    );
    muzzle.position.set(-2.35, 1.15, 0);
    muzzle.visible = false;
    group.add(base, body, wheel, arm, glow, muzzle);
    group.position.set(worldX(1) + 2.8, sag(1) - 0.15, z);
    group.scale.setScalar(1.85);
    group.userData.lane = lane;
    body.castShadow = !low;
    return { group, arm, glow, wheel, muzzle };
}

function makeWalker(index, tex) {
    const group = new THREE.Group();
    const clothColor = [0xc4283a, 0xfff4e0, 0x1f6fbf, 0x6d3cc9][index];
    const cloth = toon(clothColor);
    const accent = toon(COLORS[index]);
    const skin = toon(0xffd7b0);

    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.2), cloth);
    hips.position.y = 0.5;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.22), accent);
    torso.position.y = 0.8;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skin);
    head.position.y = 1.16;
    head.castShadow = true;
    const legL = limb(cloth, -0.08);
    const legR = limb(cloth, 0.08);
    const armL = arm(skin, -0.24);
    const armR = arm(skin, 0.24);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 5), toon(0x1a1020));
    const eyeR = eyeL.clone();
    eyeL.position.set(-0.05, 1.18, 0.13);
    eyeR.position.set(0.05, 1.18, 0.13);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.15, 6), toon(0xffe08a, { emissive: 0x5a3a08, emissiveIntensity: 0.2 }));
    pole.rotation.z = Math.PI / 2;
    pole.position.set(0, 0.98, 0.2);
    group.add(hips, torso, head, legL, legR, armL, armR, eyeL, eyeR, pole);

    let cape = null;
    let scarf = null;
    if (index === 0) {
        const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.1, 8), accent);
        hat.position.y = 1.32;
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 8), cloth);
        brim.position.y = 1.26;
        group.add(hat, brim);
    } else if (index === 1) {
        scarf = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.28), accent);
        scarf.position.set(0, 1.0, 0.02);
        group.add(scarf);
    } else if (index === 2) {
        cape = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.05), accent);
        cape.position.set(0, 0.68, -0.18);
        group.add(cape);
    } else {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 6, 10), accent);
        band.position.y = 1.28;
        band.rotation.x = Math.PI / 2;
        group.add(band);
    }

    const shield = new THREE.Mesh(
        new THREE.SphereGeometry(0.72, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xb9e4ff, transparent: true, opacity: 0.28, emissive: 0x88c8ff, emissiveIntensity: 0.45 })
    );
    shield.position.y = 0.72;
    shield.visible = false;
    group.add(shield);

    const flash = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xfff2d8, transparent: true, opacity: 0, depthWrite: false })
    );
    flash.position.y = 0.75;
    group.add(flash);

    const haste = statusPip(0xffd27a, -0.16);
    const shieldIcon = statusPip(0x9fd4ff, 0.16);
    group.add(haste, shieldIcon);

    let ring = null;
    if (index === 0) {
        ring = new THREE.Mesh(
            new THREE.RingGeometry(0.3, 0.44, 18),
            new THREE.MeshBasicMaterial({ color: 0xf0d7a8, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        group.add(ring);
        group.add(makeNameTag("You"));
    }

    const gauge = makeBalanceGauge();
    gauge.visible = index === 0;
    group.add(gauge);

    group.scale.setScalar(2.15);
    return { group, legL, legR, armL, armR, shield, flash, haste, shieldIcon, ring, cape, scarf, gauge, pole, wobble: 0, pendingLand: false };
}

function makeBalanceGauge() {
    const group = new THREE.Group();
    const arc = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.58, 24, 1, Math.PI * 0.15, Math.PI * 0.7),
        new THREE.MeshBasicMaterial({ color: 0xf0d7a8, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    const needle = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.5, 0.04),
        new THREE.MeshBasicMaterial({ color: 0xfff4dc })
    );
    needle.position.y = 0.18;
    group.add(arc, needle);
    group.position.set(0.85, 1.55, 0);
    group.userData.arc = arc;
    group.userData.needle = needle;
    return group;
}

function updateGauge(gauge, walker, snap) {
    const lean = walker.lean || 0;
    const wobbleAt = snap?.wobbleAt || 0.45;
    const fallAt = snap?.fallAt || 1;
    const mag = Math.abs(lean);
    const color = mag >= fallAt * 0.85 ? 0xff5533 : mag >= wobbleAt ? 0xffb040 : 0xf0d7a8;
    gauge.userData.arc.material.color.set(color);
    gauge.userData.needle.material.color.set(color);
    gauge.userData.needle.rotation.z = -lean * 0.9;
    gauge.visible = walker.mood !== "falling" && walker.mood !== "eliminated";
}

function statusPip(color, x) {
    const pip = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 6, 5),
        new THREE.MeshBasicMaterial({ color })
    );
    pip.position.set(x, 1.55, 0);
    pip.visible = false;
    return pip;
}

function makeNameTag(text) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 48;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(16,8,10,0.75)";
    ctx.fillRect(8, 6, 112, 36);
    ctx.fillStyle = "#f6e6cc";
    ctx.font = "28px Palatino, Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(text, 64, 32);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthTest: false }));
    sprite.position.set(0, 1.78, 0);
    sprite.scale.set(1.15, 0.42, 1);
    return sprite;
}

function limb(mat, x) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.44, 6), mat);
    mesh.position.set(x, 0.24, 0);
    mesh.castShadow = true;
    return mesh;
}

function arm(mat, x) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.38, 6), mat);
    mesh.position.set(x, 0.82, 0);
    mesh.rotation.z = x < 0 ? 0.85 : -0.85;
    return mesh;
}

function makeCog(radius, teeth, mat) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.34, 16), mat);
    body.rotation.x = Math.PI / 2;
    group.add(body);
    for (let i = 0; i < teeth; i++) {
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.26, 0.26, 0.32), mat);
        const a = (i / teeth) * Math.PI * 2;
        tooth.position.set(Math.cos(a) * (radius + radius * 0.12), Math.sin(a) * (radius + radius * 0.12), 0);
        tooth.rotation.z = a;
        group.add(tooth);
    }
    return group;
}

function makeDagger() {
    const group = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0xf4f0ea, metalness: 0.7, roughness: 0.25, emissive: 0x331818, emissiveIntensity: 0.2 });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 6), steel);
    tip.rotation.z = Math.PI / 2;
    tip.position.x = -0.52;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.07, 0.15), steel);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.1), new THREE.MeshStandardMaterial({ color: 0xc4a574 }));
    guard.position.x = 0.28;
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.08), new THREE.MeshStandardMaterial({ color: 0x6a3030 }));
    hilt.position.x = 0.46;
    const trail = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.045, 0.045),
        new THREE.MeshBasicMaterial({ color: 0xff5533, transparent: true, opacity: 0.5 })
    );
    trail.position.x = 1.02;
    group.add(tip, blade, guard, hilt, trail);
    group.scale.setScalar(1.55);
    return group;
}

function makeCoin() {
    const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.055, 12),
        new THREE.MeshStandardMaterial({ color: 0xe0c078, metalness: 0.7, roughness: 0.28, emissive: 0x6a4a18, emissiveIntensity: 0.4 })
    );
    mesh.rotation.x = Math.PI / 2;
    return mesh;
}

function makeRune(kind) {
    const group = new THREE.Group();
    const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22),
        new THREE.MeshStandardMaterial({
            color: kind === "ward" ? 0x8fd0ff : 0xffd27a,
            emissive: kind === "ward" ? 0x3a80c8 : 0xc87820,
            emissiveIntensity: 0.8,
            roughness: 0.3
        })
    );
    group.add(gem);
    return group;
}

function makePendulum() {
    const group = new THREE.Group();
    const pivot = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xd2b48c, metalness: 0.4, roughness: 0.4 })
    );
    const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 2.3, 6),
        new THREE.MeshStandardMaterial({ color: 0xc4a080, metalness: 0.4, roughness: 0.45 })
    );
    rod.position.y = -1.15;
    const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.18, 0.7),
        new THREE.MeshStandardMaterial({ color: 0xf7f1e6, metalness: 0.5, roughness: 0.25, emissive: 0xaa3018, emissiveIntensity: 0.4 })
    );
    blade.position.y = -2.35;
    const arc = new THREE.Mesh(
        new THREE.RingGeometry(0.7, 1.35, 20),
        new THREE.MeshBasicMaterial({ color: 0xff7040, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
    );
    arc.rotation.x = -Math.PI / 2;
    arc.position.y = -2.7;
    group.add(pivot, rod, blade, arc);
    group.userData.arc = arc;
    group.userData.blade = blade;
    group.scale.setScalar(1.45);
    return group;
}
