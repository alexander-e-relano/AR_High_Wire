import * as THREE from "./vendor/three.module.min.js";

const LANE_Z = [-4.6, -1.55, 1.55, 4.6];
const ROPE_Y = 5.4;
const COLORS = [0xe7d3b0, 0xc9846a, 0x8eaa9a, 0xb7a0c4];

function worldX(x) { return -16 + x * 32; }
function laneZ(lane) {
    const i = Math.max(0, Math.min(3, lane));
    const a = Math.floor(i);
    const b = Math.min(3, a + 1);
    const t = i - a;
    return LANE_Z[a] + (LANE_Z[b] - LANE_Z[a]) * t;
}
function sag(x) {
    const u = x * 2 - 1;
    return ROPE_Y - (1 - u * u) * 0.55;
}

export function createStage(canvas, quality) {
    const low = quality === "low";
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, alpha: false });
    renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = !low;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x10080c);
    scene.fog = new THREE.FogExp2(0x1a0c10, low ? 0.01 : 0.014);

    const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 140);
    const cam = { x: 0, y: 15.5, z: 17.5, lookX: 0, shake: 0, intro: 1 };

    scene.add(new THREE.HemisphereLight(0xffe0c4, 0x3a1820, 0.95));
    const key = new THREE.DirectionalLight(0xffe6cc, 1.7);
    key.position.set(-8, 16, 10);
    key.castShadow = !low;
    if (!low) {
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.camera.left = -24;
        key.shadow.camera.right = 24;
        key.shadow.camera.top = 16;
        key.shadow.camera.bottom = -10;
    }
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xff6a4a, 0.35);
    rim.position.set(10, 6, -8);
    scene.add(rim);

    const spotA = new THREE.SpotLight(0xffc48a, low ? 8 : 18, 40, 0.42, 0.45, 1.2);
    const spotB = new THREE.SpotLight(0xff8a62, low ? 6 : 14, 40, 0.38, 0.5, 1.2);
    spotA.position.set(-6, 14, 8);
    spotB.position.set(8, 14, -6);
    scene.add(spotA, spotB, spotA.target, spotB.target);

    buildArena(scene, low);

    const walkers = [0, 1, 2, 3].map(i => makeWalker(i));
    walkers.forEach(w => scene.add(w.group));

    const daggerPool = [];
    const coinPool = [];
    const tells = LANE_Z.map((z, lane) => {
        const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.28, 10, 8),
            new THREE.MeshStandardMaterial({ color: 0xff6a3a, emissive: 0xff3a18, emissiveIntensity: 0.2 })
        );
        mesh.position.set(worldX(1), sag(1) + 0.15, z);
        mesh.visible = false;
        scene.add(mesh);
        return mesh;
    });

    const particles = [];
    const floaters = [];
    const crowd = scene.getObjectByName("crowd");
    let crowdMood = 0;
    let time = 0;

    function resize() {
        const w = canvas.clientWidth || 1280;
        const h = canvas.clientHeight || 720;
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
    }

    function burst(x, y, z, color, count) {
        const n = low ? Math.min(6, count) : count;
        for (let i = 0; i < n; i++) {
            const m = new THREE.Mesh(
                new THREE.SphereGeometry(0.06, 5, 4),
                new THREE.MeshBasicMaterial({ color })
            );
            m.position.set(x, y, z);
            scene.add(m);
            particles.push({
                mesh: m,
                vx: (Math.random() - 0.5) * 4,
                vy: 1 + Math.random() * 3,
                vz: (Math.random() - 0.5) * 4,
                life: 0.45 + Math.random() * 0.3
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

    function render(snap, dt, follow) {
        time += dt;
        resize();
        const player = snap?.walkers?.find(w => w.player);
        const targetX = player ? worldX(player.x) * 0.18 : 0;
        cam.lookX += (targetX - cam.lookX) * Math.min(1, dt * 2.2);
        if (cam.intro > 0) cam.intro = Math.max(0, cam.intro - dt / 2.4);
        if (cam.shake > 0) cam.shake = Math.max(0, cam.shake - dt * 2.4);

        const intro = cam.intro;
        const shake = cam.shake;
        camera.position.set(
            cam.lookX + Math.sin(time * 0.15) * 0.25 + (Math.random() - 0.5) * shake,
            14.6 + intro * 4.2,
            21.5 + intro * 4.5
        );
        camera.lookAt(cam.lookX * 0.25, 3.8 - intro * 0.6, 0);

        spotA.target.position.set(Math.sin(time * 0.35) * 8, 5, 0);
        spotB.target.position.set(Math.cos(time * 0.28) * 8, 5, 1);
        spotA.target.updateMatrixWorld();
        spotB.target.updateMatrixWorld();

        scene.traverse(obj => {
            if (obj.userData.spin) obj.rotation.y += dt * obj.userData.spin;
            if (obj.userData.bob) obj.position.y = obj.userData.baseY + Math.sin(time * 2 + obj.userData.bob) * 0.08;
        });

        if (crowd) {
            crowdMood = Math.max(0, crowdMood - dt);
            crowd.children.forEach((person, i) => {
                person.position.y = person.userData.baseY + Math.sin(time * 3 + i) * (0.04 + crowdMood * 0.12);
            });
        }

        if (snap) updateActors(snap, dt);
        updateParticles(dt);
        renderer.render(scene, camera);
        return projectFloaters();
    }

    function updateActors(snap, dt) {
        for (const walker of snap.walkers || []) {
            const rig = walkers[walker.id];
            if (!rig) continue;
            const falling = walker.mood === "falling";
            const gone = walker.mood === "eliminated";
            rig.group.visible = !gone;
            if (gone) continue;

            const x = worldX(walker.x);
            const z = laneZ(walker.lane);
            let y = sag(walker.x) + 0.02;
            if (walker.air > 0) y += Math.sin(walker.air * Math.PI) * 1.35;
            if (falling) y -= walker.fall * 6.5;

            rig.group.position.set(x, y, z);
            rig.group.scale.setScalar(1.85);
            rig.group.rotation.y = walker.facing < 0 ? Math.PI : 0;
            rig.group.rotation.z = falling ? walker.fall * 2.4 : 0;
            rig.group.rotation.x = falling ? walker.fall * 1.6 : 0;

            const moving = walker.mood === "running" || walker.mood === "ready";
            const stride = moving ? Math.sin(time * 9 + walker.id) : 0;
            rig.legL.rotation.x = stride * 0.55;
            rig.legR.rotation.x = -stride * 0.55;
            rig.armL.rotation.z = 0.7 + Math.sin(time * 3 + walker.id) * 0.18;
            rig.armR.rotation.z = -0.7 - Math.sin(time * 3.2 + walker.id) * 0.18;
            rig.group.rotation.z += moving ? Math.sin(time * 2.4 + walker.id) * 0.04 : 0;
            if (rig.wobble > 0) {
                rig.wobble = Math.max(0, rig.wobble - dt * 3);
                rig.group.rotation.z += Math.sin(time * 28) * rig.wobble * 0.25;
            }
            if (walker.mood === "finished") {
                rig.armL.rotation.z = 2.2;
                rig.armR.rotation.z = -2.2;
            }
            rig.shield.visible = walker.shield > 0 || walker.grace;
            rig.shield.material.opacity = walker.shield > 0 ? 0.28 : 0.12;
            rig.shield.rotation.y += dt * 1.5;
        }

        const daggers = snap.daggers || [];
        syncPool(daggerPool, daggers.length, makeDagger);
        daggers.forEach((d, i) => {
            const mesh = daggerPool[i];
            mesh.position.set(worldX(d.x), sag(Math.max(0, Math.min(1, d.x))) + 0.45, laneZ(d.lane));
            mesh.scale.setScalar(2.4);
            mesh.rotation.x += dt * 14;
            mesh.rotation.z = Math.PI / 2;
        });

        const coins = snap.coins || [];
        syncPool(coinPool, coins.length, makeCoin);
        coins.forEach((c, i) => {
            const mesh = coinPool[i];
            mesh.position.set(worldX(c.x), sag(c.x) + 0.7 + Math.sin(time * 3 + c.x * 6) * 0.08, laneZ(c.lane));
            mesh.scale.setScalar(1.5);
            mesh.rotation.y += dt * 3.2;
        });

        tells.forEach(t => { t.visible = false; });
        for (const tell of snap.telegraphs || []) {
            const mesh = tells[tell.lane];
            if (!mesh) continue;
            mesh.visible = true;
            const pulse = 0.6 + Math.abs(Math.sin(tell.progress * Math.PI * 5)) * 1.4;
            mesh.material.emissiveIntensity = pulse;
            mesh.scale.setScalar(0.8 + pulse * 0.25);
        }
    }

    function updateParticles(dt) {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life -= dt;
            p.vy -= dt * 6;
            p.mesh.position.x += p.vx * dt;
            p.mesh.position.y += p.vy * dt;
            p.mesh.position.z += p.vz * dt;
            if (p.life <= 0) {
                scene.remove(p.mesh);
                particles.splice(i, 1);
            }
        }
        for (let i = floaters.length - 1; i >= 0; i--) {
            floaters[i].life -= dt;
            floaters[i].y += dt * 1.2;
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
            const walker = snap?.walkers?.find(w => w.id === ev.walker);
            const x = worldX(ev.x);
            const z = laneZ(ev.lane < 0 ? 1 : ev.lane);
            const y = sag(Math.max(0, Math.min(1, ev.x))) + 0.6;
            if (ev.kind === "hit") {
                cam.shake = 0.55;
                burst(x, y, z, 0xc4a070, 16);
                burst(x, y, z, 0xff8844, 8);
            } else if (ev.kind === "coin") {
                burst(x, y, z, 0xf0d48a, 12);
                floaters.push({ text: "+40", x, y: y + 0.4, z, life: 0.9 });
            } else if (ev.kind === "finish") {
                crowdMood = 1;
                burst(worldX(1) - 1, 6.2, z, 0xffe0a0, 18);
            } else if (ev.kind === "jump" && walker) {
                const rig = walkers[walker.id];
                if (rig) rig.wobble = 0;
            } else if (ev.kind === "respawn") {
                burst(worldX(0), 5.6, z, 0xffe6c4, 10);
            }
            if (ev.kind === "jump") {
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

    function dispose() {
        renderer.dispose();
    }

    resize();
    return { render, handleEvents, setIntro, dispose, resize };
}

function buildArena(scene, low) {
    const pit = new THREE.Mesh(
        new THREE.BoxGeometry(46, 1.2, 22),
        new THREE.MeshStandardMaterial({ color: 0x2a181c, roughness: 0.9 })
    );
    pit.position.y = -1.4;
    pit.receiveShadow = !low;
    scene.add(pit);

    for (let i = 0; i < 5; i++) {
        const gear = new THREE.Mesh(
            new THREE.TorusGeometry(1.1 + (i % 3) * 0.35, 0.18, 6, 12),
            new THREE.MeshStandardMaterial({ color: 0x6a4038, metalness: 0.45, roughness: 0.45, emissive: 0x8a3018, emissiveIntensity: 0.7 })
        );
        gear.position.set(-12 + i * 6, -0.2, (i % 2 === 0 ? -2.5 : 2.8));
        gear.rotation.x = Math.PI / 2;
        gear.userData.spin = 0.4 + i * 0.08;
        scene.add(gear);
    }

    const glow = new THREE.PointLight(0xff7a3a, low ? 2.2 : 4.2, 22);
    glow.position.set(0, 0.4, 0);
    scene.add(glow);

    for (let lane = 0; lane < 4; lane++) {
        const points = [];
        for (let i = 0; i <= 24; i++) {
            const x = i / 24;
            points.push(new THREE.Vector3(worldX(x), sag(x), LANE_Z[lane]));
        }
        const curve = new THREE.CatmullRomCurve3(points);
        const rope = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 40, 0.045, 5, false),
            new THREE.MeshStandardMaterial({ color: 0xc4a574, roughness: 0.7 })
        );
        rope.castShadow = !low;
        scene.add(rope);

        for (const end of [0, 1]) {
            const post = new THREE.Mesh(
                new THREE.CylinderGeometry(0.12, 0.16, 6.2, 6),
                new THREE.MeshStandardMaterial({ color: 0x4a3028 })
            );
            post.position.set(worldX(end), 2.6, LANE_Z[lane]);
            post.castShadow = !low;
            scene.add(post);
        }
    }

    addPlatform(scene, -18.4, low);
    addPlatform(scene, 18.4, low);
    addCurtain(scene, -20.5, 1);
    addCurtain(scene, 20.5, -1);
    addLights(scene);
    addCrowd(scene);
}

function addPlatform(scene, x, low) {
    const deck = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.4, 12),
        new THREE.MeshStandardMaterial({ color: 0x5a3a30, roughness: 0.8 })
    );
    deck.position.set(x, 5.15, 0);
    deck.receiveShadow = !low;
    deck.castShadow = !low;
    scene.add(deck);
}

function addCurtain(scene, x, dir) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x5a1420, roughness: 0.9, side: THREE.DoubleSide });
    for (let i = 0; i < 6; i++) {
        const fold = new THREE.Mesh(new THREE.BoxGeometry(0.35, 12, 2.2), mat);
        fold.position.set(x + dir * i * 0.15, 5.5, -7 + i * 2.6);
        scene.add(fold);
    }
}

function addLights(scene) {
    for (let i = 0; i < 14; i++) {
        const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.08, 6, 5),
            new THREE.MeshStandardMaterial({ color: 0xffd7a0, emissive: 0xffb060, emissiveIntensity: 1.4 })
        );
        const x = -15 + i * 2.3;
        bulb.position.set(x, 8.4 - Math.sin(i / 13 * Math.PI) * 0.6, -6.4);
        scene.add(bulb);
    }
}

function addCrowd(scene) {
    const crowd = new THREE.Group();
    crowd.name = "crowd";
    const mat = new THREE.MeshStandardMaterial({ color: 0x3a2428, roughness: 1 });
    for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 16; i++) {
            const person = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.45, 2, 5), mat);
            const z = row === 0 ? -8.2 : 8.2;
            person.position.set(-14 + i * 1.9, 1.1 + row * 0.15, z + (row === 2 ? 0.8 : 0));
            person.userData.baseY = person.position.y;
            crowd.add(person);
        }
    }
    scene.add(crowd);
}

function makeWalker(index) {
    const group = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ color: 0x3a2428, roughness: 0.7 });
    const accent = new THREE.MeshStandardMaterial({ color: COLORS[index], roughness: 0.55 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.28), cloth);
    torso.position.y = 0.72;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), accent);
    head.position.y = 1.18;
    head.castShadow = true;
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.3), accent);
    sash.position.y = 0.78;
    const legL = limb(cloth, -0.1);
    const legR = limb(cloth, 0.1);
    const armL = arm(accent, -0.28);
    const armR = arm(accent, 0.28);
    const shield = new THREE.Mesh(
        new THREE.SphereGeometry(0.72, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xb9e4ff, transparent: true, opacity: 0.25, emissive: 0x88c8ff, emissiveIntensity: 0.4 })
    );
    shield.position.y = 0.7;
    shield.visible = false;
    group.add(torso, head, sash, legL, legR, armL, armR, shield);
    return { group, legL, legR, armL, armR, shield, wobble: 0, pendingLand: false };
}

function limb(mat, x) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.12), mat);
    mesh.position.set(x, 0.28, 0);
    mesh.castShadow = true;
    return mesh;
}

function arm(mat, x) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.1), mat);
    mesh.position.set(x, 0.78, 0);
    return mesh;
}

function makeDagger() {
    const group = new THREE.Group();
    const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.7, 5),
        new THREE.MeshStandardMaterial({ color: 0xf2eee8, metalness: 0.6, roughness: 0.3, emissive: 0x442222, emissiveIntensity: 0.2 })
    );
    blade.rotation.z = -Math.PI / 2;
    const hilt = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.08, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x7a3030 })
    );
    hilt.position.x = 0.38;
    const trail = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.8, 5),
        new THREE.MeshBasicMaterial({ color: 0xff5533, transparent: true, opacity: 0.28 })
    );
    trail.rotation.z = Math.PI / 2;
    trail.position.x = 0.7;
    group.add(blade, hilt, trail);
    return group;
}

function makeCoin() {
    return new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.06, 12),
        new THREE.MeshStandardMaterial({ color: 0xe0c078, metalness: 0.7, roughness: 0.3, emissive: 0x6a4a18, emissiveIntensity: 0.35 })
    );
}
