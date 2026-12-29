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
    scene.background = new THREE.Color(0x0b0608);
    scene.fog = new THREE.Fog(0x0c0709, low ? 22 : 18, low ? 52 : 46);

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
            if (obj.userData.spinZ) obj.rotation.z += dt * obj.userData.spinZ;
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
            if (falling) y -= walker.fall * 12.5;

            rig.group.position.set(x, y, z);
            rig.group.scale.setScalar(1.9);
            if (rig.ring) rig.ring.visible = true;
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
            mesh.position.set(worldX(d.x), sag(Math.max(0, Math.min(1, d.x))) + 0.28, laneZ(d.lane));
            mesh.scale.setScalar(1.7);
            mesh.rotation.z = 0;
            mesh.rotation.y = 0;
            mesh.rotation.x += dt * 16;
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
    const pitMat = new THREE.MeshStandardMaterial({ color: 0x12090c, roughness: 1 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(48, 0.6, 24), pitMat);
    floor.position.y = -9.2;
    floor.receiveShadow = !low;
    scene.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a0e12, roughness: 0.95 });
    for (const z of [-11.2, 11.2]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(48, 14, 0.6), wallMat);
        wall.position.set(0, -2.4, z);
        scene.add(wall);
    }

    const cogMat = new THREE.MeshStandardMaterial({
        color: 0x8a5840, metalness: 0.5, roughness: 0.38, emissive: 0xa03a18, emissiveIntensity: 0.75
    });
    const placements = [
        [-10, -7.4, -3.2, 1.5, 10],
        [-3, -7.8, 2.6, 1.9, 12],
        [5, -7.2, -2.2, 1.3, 9],
        [11, -7.6, 3.1, 1.7, 11]
    ];
    for (const [x, y, z, r, teeth] of placements) {
        const cog = makeCog(r * 1.25, teeth, cogMat);
        cog.position.set(x, y, z);
        cog.userData.spinZ = 0.45;
        scene.add(cog);
    }

    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x3a2824, metalness: 0.4, roughness: 0.5 });
    for (const [x, z, len] of [[-6, -5.5, 10], [4, 5.8, 12], [0, 0.2, 16]]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, len, 8), pipeMat);
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(x, -6.6, z);
        scene.add(pipe);
    }

    const glow = new THREE.PointLight(0xff6a32, low ? 2.4 : 5.5, 28);
    glow.position.set(0, -6.2, 0);
    scene.add(glow);
    const glow2 = new THREE.PointLight(0xff8844, low ? 1.2 : 2.4, 18);
    glow2.position.set(-8, -7.2, 2);
    scene.add(glow2);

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
            post.position.set(worldX(end) + (end === 0 ? -0.85 : 0.85), 2.4, LANE_Z[lane]);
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
            person.position.set(-14 + i * 1.9, 4.55 + row * 0.12, z + (row === 2 ? 0.8 : 0));
            person.userData.baseY = person.position.y;
            crowd.add(person);
        }
    }
    scene.add(crowd);
}

function makeWalker(index) {
    const group = new THREE.Group();
    const clothColor = [0x3a2a28, 0x4a2824, 0x243832, 0x32283c][index];
    const cloth = new THREE.MeshStandardMaterial({ color: clothColor, roughness: 0.72 });
    const accent = new THREE.MeshStandardMaterial({ color: COLORS[index], roughness: 0.5 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xe6c8a8, roughness: 0.6 });

    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.22), cloth);
    hips.position.y = 0.52;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.24), accent);
    torso.position.y = 0.82;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), skin);
    head.position.y = 1.2;
    head.castShadow = true;
    const legL = limb(cloth, -0.09);
    const legR = limb(cloth, 0.09);
    const armL = arm(skin, -0.26);
    const armR = arm(skin, 0.26);
    group.add(hips, torso, head, legL, legR, armL, armR);

    if (index === 0) {
        const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.08, 8), accent);
        hat.position.y = 1.36;
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 8), cloth);
        brim.position.y = 1.31;
        group.add(hat, brim);
    } else if (index === 1) {
        const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.32), accent);
        scarf.position.set(0, 1.02, 0.02);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.06), accent);
        tail.position.set(0.16, 0.86, 0.12);
        group.add(scarf, tail);
    } else if (index === 2) {
        const cape = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.7, 0.06), accent);
        cape.position.set(0, 0.7, -0.2);
        group.add(cape);
    } else {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.7, 6), accent);
        pole.rotation.z = Math.PI / 2;
        pole.position.set(0, 0.95, 0.18);
        group.add(pole);
    }

    const shield = new THREE.Mesh(
        new THREE.SphereGeometry(0.78, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xb9e4ff, transparent: true, opacity: 0.25, emissive: 0x88c8ff, emissiveIntensity: 0.4 })
    );
    shield.position.y = 0.75;
    shield.visible = false;
    group.add(shield);

    let ring = null;
    if (index === 0) {
        ring = new THREE.Mesh(
            new THREE.RingGeometry(0.28, 0.4, 16),
            new THREE.MeshBasicMaterial({ color: 0xf0d7a8, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        group.add(ring);
        group.add(makeNameTag("You"));
    }

    return { group, legL, legR, armL, armR, shield, ring, wobble: 0, pendingLand: false };
}

function makeNameTag(text) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 48;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(16,8,10,0.72)";
    ctx.fillRect(8, 6, 112, 36);
    ctx.fillStyle = "#f6e6cc";
    ctx.font = "28px Palatino, Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(text, 64, 32);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthTest: false }));
    sprite.position.set(0, 1.7, 0);
    sprite.scale.set(1.3, 0.48, 1);
    return sprite;
}

function limb(mat, x) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.46, 6), mat);
    mesh.position.set(x, 0.26, 0);
    mesh.castShadow = true;
    return mesh;
}

function arm(mat, x) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.4, 6), mat);
    mesh.position.set(x, 0.84, 0);
    mesh.rotation.z = x < 0 ? 0.7 : -0.7;
    return mesh;
}

function makeCog(radius, teeth, mat) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.32, 16), mat);
    body.rotation.x = Math.PI / 2;
    group.add(body);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.28, radius * 0.28, 0.4, 10), mat);
    hub.rotation.x = Math.PI / 2;
    group.add(hub);
    for (let i = 0; i < teeth; i++) {
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.28, 0.28, 0.34), mat);
        const a = (i / teeth) * Math.PI * 2;
        tooth.position.set(Math.cos(a) * (radius + radius * 0.12), Math.sin(a) * (radius + radius * 0.12), 0);
        tooth.rotation.z = a;
        group.add(tooth);
    }
    return group;
}

function makeDagger() {
    const group = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0xf4f0ea, metalness: 0.65, roughness: 0.28, emissive: 0x331818, emissiveIntensity: 0.15 });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 6), steel);
    tip.rotation.z = Math.PI / 2;
    tip.position.x = -0.55;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.16), steel);
    blade.position.x = -0.08;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.1), new THREE.MeshStandardMaterial({ color: 0xc4a574 }));
    guard.position.x = 0.3;
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.08), new THREE.MeshStandardMaterial({ color: 0x6a3030 }));
    hilt.position.x = 0.48;
    const trail = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.05, 0.05),
        new THREE.MeshBasicMaterial({ color: 0xff5533, transparent: true, opacity: 0.45 })
    );
    trail.position.x = 1.05;
    group.add(tip, blade, guard, hilt, trail);
    return group;
}

function makeCoin() {
    return new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.06, 12),
        new THREE.MeshStandardMaterial({ color: 0xe0c078, metalness: 0.7, roughness: 0.3, emissive: 0x6a4a18, emissiveIntensity: 0.35 })
    );
}
