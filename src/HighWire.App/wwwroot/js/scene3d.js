import * as THREE from "./vendor/three.module.min.js";
import { EffectComposer } from "./vendor/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "./vendor/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "./vendor/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "./vendor/addons/postprocessing/OutputPass.js";
import { mergeGeometries } from "./vendor/addons/utils/BufferGeometryUtils.js";

const LANE_Z = [-7.4, -2.5, 2.5, 7.4];
const ROPE_Y = 6.15;
const SPAN = 36;
const COLORS = [0xfff1c8, 0xff6b6b, 0x3ec6ff, 0xc084fc];
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x1a0624, side: THREE.BackSide });

function toonGradient() {
    const data = new Uint8Array([
        48, 36, 58, 255,
        118, 96, 128, 255,
        196, 176, 188, 255,
        255, 248, 236, 255
    ]);
    const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.NoColorSpace;
    return tex;
}
const TOON = toonGradient();
function toon(color, extras = {}) {
    return new THREE.MeshToonMaterial({ color, gradientMap: TOON, ...extras });
}

function paintGradient(geo, inner, outer) {
    const pos = geo.attributes.position;
    const colors = [];
    let max = 1;
    for (let i = 0; i < pos.count; i++) max = Math.max(max, Math.hypot(pos.getX(i), pos.getY(i)));
    for (let i = 0; i < pos.count; i++) {
        const t = Math.min(1, Math.hypot(pos.getX(i), pos.getY(i)) / max);
        const shade = inner + (outer - inner) * t;
        colors.push(shade, shade * 0.92, shade);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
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

function stripeTexture(a, b, bands = 8) {
    return canvasTexture((ctx, s) => {
        const w = s / bands;
        for (let i = 0; i < bands; i++) {
            ctx.fillStyle = i % 2 ? a : b;
            ctx.fillRect(i * w, 0, w + 1, s);
        }
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        for (let y = 0; y < s; y += 5) ctx.fillRect(0, y, s, 1);
    }, 128, 1);
}

function makeTextures() {
    const canvasStripe = stripeTexture("#ff2f6d", "#fff4d4", 10);
    canvasStripe.repeat.set(6, 2);
    const postStripe = stripeTexture("#ff3b6b", "#ffe27a", 8);
    postStripe.repeat.set(1, 4);
    const sawdust = canvasTexture((ctx, s) => {
        ctx.fillStyle = "#e8b86a";
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 220; i++) {
            ctx.fillStyle = i % 3 ? "rgba(180,110,40,0.28)" : "rgba(255,230,170,0.35)";
            ctx.fillRect((i * 37) % s, (i * 53) % s, 2 + (i % 3), 2);
        }
    }, 128, 6);
    const paint = canvasTexture((ctx, s) => {
        ctx.fillStyle = "#3a1860";
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = "#ff4d8a";
        ctx.fillRect(0, 0, s, 18);
        ctx.fillStyle = "#ffe27a";
        ctx.fillRect(0, s - 18, s, 18);
    }, 64, 1);
    return { canvasStripe, postStripe, sawdust, paint };
}

function bake(mesh) {
    mesh.updateMatrixWorld(true);
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    if (!geo.getAttribute("normal")) geo.computeVertexNormals();
    return geo;
}

function mergeMeshes(meshes) {
    const geos = meshes.map(bake);
    const merged = mergeGeometries(geos, false);
    geos.forEach(g => g.dispose());
    return merged;
}

function outlined(mesh, inflate = 1.07) {
    const hull = new THREE.Mesh(mesh.geometry, OUTLINE);
    hull.scale.setScalar(inflate);
    hull.raycast = () => {};
    mesh.add(hull);
    return mesh;
}

function addOutlines(root, inflate = 1.08) {
    root.traverse(obj => {
        if (!obj.isMesh || obj.material === OUTLINE || obj.userData.skipOutline) return;
        if (obj.material?.transparent && obj.material.opacity < 0.9) return;
        outlined(obj, inflate);
    });
}

export function createStage(canvas, quality) {
    const low = quality === "low";
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, alpha: false });
    renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.shadowMap.enabled = false;
    renderer.info.autoReset = false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = low ? 1.02 : 1.06;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x16082e);
    scene.fog = new THREE.FogExp2(low ? 0x24104a : 0x2a1458, low ? 0.02 : 0.01);

    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 220);
    const cam = { lookX: 0, lookZ: 0, shake: 0, zoom: 0, intro: 1, hitstop: 0, view: "play" };

    const tex = makeTextures();
    scene.add(new THREE.HemisphereLight(low ? 0xffe8ff : 0xffd6f4, low ? 0x5a2878 : 0x3a1868, low ? 1.55 : 1.05));
    const key = new THREE.DirectionalLight(0xffe6c0, low ? 1.7 : 2.05);
    key.position.set(-8, 20, 14);
    key.castShadow = !low;
    if (!low) {
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.camera.left = -28;
        key.shadow.camera.right = 28;
        key.shadow.camera.top = 18;
        key.shadow.camera.bottom = -16;
        key.shadow.camera.far = 70;
    }
    scene.add(key);
    const rim = new THREE.DirectionalLight(low ? 0x9af6ff : 0x7af0ff, low ? 1.2 : 0.85);
    rim.position.set(10, 8, -16);
    scene.add(rim);
    const magenta = new THREE.DirectionalLight(0xff5ad2, 0.55);
    magenta.position.set(-16, 7, 8);
    scene.add(magenta);

    const follow = new THREE.SpotLight(0xfff1c4, low ? 8 : 18, 28, 0.42, 0.45, 1.1);
    follow.position.set(0, 16, 8);
    scene.add(follow);
    scene.add(follow.target);
    const threatLight = new THREE.SpotLight(0xff4a6a, low ? 4 : 12, 26, 0.38, 0.5, 1.2);
    threatLight.position.set(16, 14, 6);
    scene.add(threatLight);
    scene.add(threatLight.target);

    const world = buildWorld(scene, tex, low);
    const walkers = [0, 1, 2, 3].map(i => makeWalker(i));
    walkers.forEach(w => scene.add(w.group));

    const launchers = LANE_Z.map((z, lane) => makeLauncher(lane, z, low));
    launchers.forEach(l => scene.add(l.group));

    const laneLights = LANE_Z.map(z => {
        const mesh = new THREE.Mesh(
            new THREE.PlaneGeometry(SPAN, 1.15),
            new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0, depthWrite: false })
        );
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(0, ROPE_Y + 0.02, z);
        scene.add(mesh);
        return mesh;
    });

    const ropes = [];
    const ropeMats = [];
    for (let lane = 0; lane < 4; lane++) {
        const mat = toon(0xfff6d0, { emissive: 0xe0a030, emissiveIntensity: 0.7 });
        const rope = new THREE.Mesh(ropeGeometry(lane, null, 0.13), mat);
        scene.add(rope);
        ropes.push(rope);
        ropeMats.push(mat);
    }
    let ropeStamp = "";
    const ropeDips = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.28, 8, 6),
        toon(0xffe7a8, { emissive: 0x8a5810, emissiveIntensity: 0.35 }),
        4
    );
    ropeDips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ropeDips.frustumCulled = false;
    scene.add(ropeDips);
    const dipDummy = new THREE.Object3D();
    const blobShadow = new THREE.InstancedMesh(
        new THREE.CircleGeometry(0.85, 12),
        new THREE.MeshBasicMaterial({ color: 0x10061c, transparent: true, opacity: low ? 0.46 : 0.2, depthWrite: false }),
        4
    );
    blobShadow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    blobShadow.frustumCulled = false;
    blobShadow.renderOrder = 1;
    scene.add(blobShadow);
    const blobDummy = new THREE.Object3D();
    function setBlob(id, visible, x, z) {
        if (!visible) blobDummy.scale.set(0, 0, 0);
        else blobDummy.scale.set(low ? 2.4 : 1.8, low ? 1.5 : 1.15, 1);
        blobDummy.position.set(x, -2.32, z);
        blobDummy.rotation.x = -Math.PI / 2;
        blobDummy.updateMatrix();
        blobShadow.setMatrixAt(id, blobDummy.matrix);
        blobShadow.instanceMatrix.needsUpdate = true;
    }
    function setDip(id, visible, x, y, z, lean) {
        if (!visible) dipDummy.scale.set(0, 0, 0);
        else dipDummy.scale.set(4.2, 1.05 + Math.abs(lean || 0) * 0.4, 1.25);
        dipDummy.position.set(x, y, z);
        dipDummy.updateMatrix();
        ropeDips.setMatrixAt(id, dipDummy.matrix);
        ropeDips.instanceMatrix.needsUpdate = true;
    }

    const daggerPool = [];
    const coinPool = [];
    const runePool = [];
    const pendulumPool = [];
    const gustMarks = LANE_Z.map(z => makeGustFlags(z));
    gustMarks.forEach(g => scene.add(g));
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
    let composer = null;
    let bloom = null;
    let sceneCalls = 0;
    let sceneTris = 0;
    if (!low) {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.28, 0.45, 0.82);
        composer.addPass(bloom);
        composer.addPass(new OutputPass());
    }

    function ropeGeometry(lane, snapWalkers, radius = 0.078) {
        const points = [];
        for (let i = 0; i <= 36; i++) {
            const t = i / 36;
            let y = sag(t);
            for (const w of snapWalkers || []) {
                if (Math.round(w.lane) !== lane) continue;
                if (w.mood === "falling" || w.mood === "eliminated") continue;
                const d = Math.abs((w.x || 0) - t);
                if (d < 0.075) y -= (1 - d / 0.075) * (0.34 + Math.abs(w.lean || 0) * 0.08);
            }
            points.push(new THREE.Vector3(worldX(t), y, LANE_Z[lane]));
        }
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 56, radius, 6, false);
    }

    function resize() {
        const w = canvas.clientWidth || 1280;
        const h = canvas.clientHeight || 720;
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
        if (composer) {
            composer.setSize(w, h);
            bloom?.setSize(w, h);
        }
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
        renderer.info.reset();
        resize();
        const player = snap?.walkers?.find(w => w.player);
        const px = player ? worldX(player.x) : 0;
        const pz = player ? laneZ(player.lane) : 0;
        const threat = (snap?.telegraphs?.length || 0) + (snap?.daggers?.length || 0);
        const ahead = 1.4 + Math.min(1.2, threat * 0.2);
        cam.lookX += ((px * 0.18 + ahead) - cam.lookX) * Math.min(1, dt * 2.2);
        cam.lookZ += (pz * 0.06 - cam.lookZ) * Math.min(1, dt * 2.2);
        if (cam.intro > 0) cam.intro = Math.max(0, cam.intro - dt / 2.6);
        if (cam.shake > 0) cam.shake = Math.max(0, cam.shake - dt * 2.6);
        if (cam.zoom > 0) cam.zoom = Math.max(0, cam.zoom - dt * 1.4);

        const intro = cam.intro;
        const shake = cam.shake;
        const fly = intro * intro;
        const view = window.highWireView || cam.view;
        if (view === "wide") {
            camera.position.set(0, 18.8, 40);
            camera.lookAt(0, 6.4, -1);
        } else if (!snap) {
            // Stay outside the open front of the tent. A higher camera sits above the roof
            // and the name tags draw through it while the walkers stay hidden.
            const pull = camera.aspect < 1.45 ? 6 : camera.aspect < 1.8 ? 2.5 : 0;
            camera.position.set(-10.5, 16.2, 29.5 + pull);
            camera.lookAt(-14.2, 5.9, 0);
        } else {
            camera.position.set(
                cam.lookX * 0.22 + Math.sin(time * 0.12) * 0.12 + (Math.random() - 0.5) * shake + fly * 7,
                15.6 + fly * 5.2 - cam.zoom * 1.1,
                26.8 + fly * 7 - cam.zoom * 1.6
            );
            camera.lookAt(cam.lookX * 0.24, 5.7 - fly * 0.4, cam.lookZ);
        }

        follow.position.set(px, 15.5, pz + 7);
        follow.target.position.set(px, 6.1, pz);
        const tell = snap?.telegraphs?.[0];
        if (tell) {
            threatLight.intensity = low ? 5 : 14;
            threatLight.target.position.set(worldX(0.82), 6.1, laneZ(tell.lane));
            threatLight.position.set(worldX(0.95), 13.5, laneZ(tell.lane) + 5);
        } else {
            threatLight.intensity = low ? 1.5 : 3;
            threatLight.target.position.set(14, 6, 0);
        }

        world.tick(time, dt, crowdMood, snap);
        crowdMood = Math.max(0, crowdMood - dt * 0.7);

        if (snap) {
            updateActors(snap, dt);
            refreshRopes(snap);
        } else idleActors(dt);
        updateParticles(dt);
        if (composer) composer.render();
        else renderer.render(scene, camera);
        sceneCalls = renderer.info.render.calls;
        sceneTris = renderer.info.render.triangles;
        return projectFloaters();
    }

    const HOME_LANE = [1, 0, 2, 3];
    const SPAWN_X = [0.012, 0, 0.024, 0.036];
    function idleActors(dt) {
        walkers.forEach((rig, i) => {
            const x = SPAWN_X[i];
            const z = LANE_Z[HOME_LANE[i]];
            rig.group.visible = true;
            rig.group.position.set(worldX(x), sag(x) + 0.02, z);
            poseWalker(rig, { mood: "ready", facing: 1, air: 0, fall: 0, shield: 0, grace: false, haste: 0, stagger: 0, flash: false, dashing: false }, dt, i);
            setBlob(i, true, worldX(x), z);
        });
        launchers.forEach(l => {
            l.arm.rotation.z = -0.2;
            l.setWind(0.15, time);
            l.muzzle.visible = false;
        });
        laneLights.forEach(m => { m.material.opacity = 0; });
        ropeMats.forEach(mat => {
            mat.color.set(0xfff6d0);
            mat.emissive.set(0xe0a030);
            mat.emissiveIntensity = 0.7;
        });
        dashMark.visible = false;
        for (let i = 0; i < 4; i++) setDip(i, false, 0, 0, 0, 0);
    }

    function updateActors(snap, dt) {
        for (const walker of snap.walkers || []) {
            const rig = walkers[walker.id];
            if (!rig) continue;
            const gone = walker.mood === "eliminated";
            rig.group.visible = !gone;
            if (gone) {
                setDip(walker.id, false, 0, 0, 0, 0);
                setBlob(walker.id, false, 0, 0);
                continue;
            }
            const falling = walker.mood === "falling";
            let y = sag(Math.max(0, Math.min(1, walker.x))) + 0.02;
            if (walker.air > 0) y += Math.sin(walker.air * Math.PI) * 1.45;
            if (walker.dashing) y += 0.18;
            if (falling) y -= walker.fall * 4.1;
            if (walker.mood !== "falling" && walker.mood !== "jumping") {
                y -= 0.22 + Math.abs(walker.lean || 0) * 0.05;
            }
            rig.group.position.set(worldX(walker.x), y, laneZ(walker.lane));
            poseWalker(rig, walker, dt, walker.id);
            if (rig.gauge && walker.player) updateGauge(rig.gauge, walker, snap);
            if (rig.tag) rig.tag.visible = walker.mood !== "eliminated";
            const onRope = walker.mood !== "falling" && walker.mood !== "eliminated" && walker.mood !== "jumping";
            setBlob(walker.id, walker.mood !== "falling", worldX(walker.x), laneZ(walker.lane));
            setDip(
                walker.id,
                onRope,
                worldX(walker.x),
                sag(Math.max(0, Math.min(1, walker.x))) - 0.28,
                laneZ(walker.lane),
                walker.lean
            );
        }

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
                if (part.userData.cloth)
                    part.rotation.y = Math.sin(time * (gust.warning ? 14 : 7) + i) * whip;
            });
        }

        syncFrays(snap.frays || []);

        laneLights.forEach(m => { m.material.opacity = 0; });
        ropeMats.forEach(mat => {
            mat.color.set(0xfff6d0);
            mat.emissive.set(0xe0a030);
            mat.emissiveIntensity = 0.7;
        });
        for (const item of snap.telegraphs || []) {
            const light = laneLights[item.lane];
            if (light) {
                light.material.color.set(0xff3b3b);
                light.material.opacity = 0.72 + item.progress * 0.25;
            }
            const mat = ropeMats[item.lane];
            if (mat) {
                mat.color.set(0xff6a4a);
                mat.emissive.set(0xff2a2a);
                mat.emissiveIntensity = 1.15;
            }
        }

        (snap.launchers || []).forEach(state => {
            const rig = launchers[state.lane];
            if (!rig) return;
            if (state.state === "winding") {
                rig.arm.rotation.z = -0.15 - state.progress * 0.55;
                rig.wheel.rotation.x += dt * (4 + state.progress * 10);
                rig.setWind(0.35 + state.progress, time);
                rig.muzzle.visible = state.progress > 0.72;
                rig.group.rotation.y = Math.sin(time * 10) * 0.05 * state.progress;
            } else if (state.state === "firing") {
                rig.arm.rotation.z = 0.2;
                rig.wheel.rotation.x += dt * 2;
                rig.setWind(1, time);
                rig.muzzle.visible = true;
            } else {
                rig.arm.rotation.z += (-0.08 - rig.arm.rotation.z) * Math.min(1, dt * 4);
                rig.setWind(0.18, time);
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
                toon(0xff7a3a, { emissive: 0xaa3010, emissiveIntensity: 0.8 })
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
        const balance = 0.95 + Math.sin(time * 2.6 + id) * 0.16;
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
        if (rig.land > 0) {
            rig.land = Math.max(0, rig.land - dt * 4);
            rig.group.scale.setScalar(2.2 * (1 - rig.land * 0.08));
        } else {
            rig.group.scale.setScalar(2.2);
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
        if (rig.grin > 0) rig.grin = Math.max(0, rig.grin - dt * 1.6);
        const worried = walker.wobbling || walker.mood === "falling" || Math.abs(walker.lean || 0) > 0.45;
        const smiling = rig.grin > 0 || walker.mood === "finished";
        if (rig.mouth) {
            rig.mouth.scale.set(smiling ? 1.35 : worried ? 0.7 : 1, smiling ? 0.7 : worried ? 1.3 : 1, 1);
            rig.mouth.rotation.z = smiling ? 0.15 : worried ? Math.PI : 0;
            rig.mouth.position.y = smiling ? 1.08 : worried ? 1.12 : 1.1;
        }
        if (rig.eyeL && rig.eyeR) {
            const eye = worried ? 1.25 : 1;
            rig.eyeL.scale.setScalar(eye);
            rig.eyeR.scale.setScalar(eye);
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
                crowdMood = 0.35;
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
            } else if (ev.kind === "finish") {
                crowdMood = 1;
                cam.zoom = 0.5;
                burst(worldX(1) - 1.2, 7.1, z, 0xffe0a0, 16);
                burst(worldX(1) - 1.2, 8.2, z, 0xff5ad2, 14);
                burst(worldX(1) - 1.2, 8.6, z, 0x7ad7ff, 12);
            } else if (ev.kind === "save") {
                cam.hitstop = 0.12;
                crowdMood = 0.8;
                const rig = walkers[ev.walker];
                if (rig) rig.grin = 1;
                burst(x, y, z, 0xfff1b0, 10);
            } else if (ev.kind === "respawn") {
                burst(worldX(Math.max(0, Math.min(1, ev.x))), 6.4, z, 0xffe6c4, 8);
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
                rig.land = 1;
                rig.pendingLand = false;
            }
        }
    }

    function refreshRopes(snap) {
        const stamp = (snap.walkers || []).map(w => `${w.id}:${(w.x || 0).toFixed(3)}:${Math.round(w.lane)}:${w.mood}`).join("|");
        if (stamp === ropeStamp) return;
        ropeStamp = stamp;
        for (let lane = 0; lane < 4; lane++) {
            const next = ropeGeometry(lane, snap.walkers, 0.13);
            ropes[lane].geometry.dispose();
            ropes[lane].geometry = next;
        }
    }

    function pickLane(px, py, snap) {
        const canvas = renderer.domElement;
        const height = canvas.clientHeight || 720;
        let best = null;
        let bestDist = 92;
        for (let lane = 0; lane < 4; lane++) {
            const v = new THREE.Vector3(0, sag(0.5), LANE_Z[lane]).project(camera);
            const sy = (-v.y * 0.5 + 0.5) * height;
            const dist = Math.abs(sy - py);
            if (dist < bestDist) {
                bestDist = dist;
                best = lane;
            }
        }
        void snap;
        return best;
    }

    function setIntro() { cam.intro = 1; }
    function setView(view) { cam.view = view || "play"; }
    function dispose() {
        composer?.dispose();
        const seen = new Set();
        scene.traverse(obj => {
            if (obj.geometry && !seen.has(obj.geometry)) {
                seen.add(obj.geometry);
                obj.geometry.dispose();
            }
            const material = obj.material;
            if (!material) return;
            const list = Array.isArray(material) ? material : [material];
            for (const item of list) {
                if (!item || item === OUTLINE || seen.has(item)) continue;
                seen.add(item);
                if (item.map && item.map !== TOON) item.map.dispose?.();
                item.dispose?.();
            }
        });
        renderer.dispose();
    }
    function perf() {
        renderer.info.reset();
        renderer.render(scene, camera);
        return {
            calls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            textures: renderer.info.memory.textures,
            geometries: renderer.info.memory.geometries
        };
    }

    resize();
    idleActors(0.016);
    return { render, handleEvents, setIntro, setView, dispose, resize, perf, pickLane };
}

function buildWorld(scene, tex, low) {
    const stripeMat = toon(0xffffff, { map: tex.canvasStripe, side: THREE.DoubleSide });
    const cream = toon(0xfff1d0);
    const gold = toon(0xffd24a, { emissive: 0x6a3a00, emissiveIntensity: 0.25 });
    const brass = toon(0xe0b060, { emissive: 0x5a3010, emissiveIntensity: 0.2 });
    const postMat = toon(0xffffff, { map: tex.postStripe });

    addBigTop(scene, stripeMat, gold, cream, low);
    addRing(scene, tex, low);
    addBleachers(scene, low);
    addMidway(scene, tex, low);
    addPlatforms(scene, postMat, gold, cream, low);

    const bulbs = makeBulbField(scene, low);
    scene.userData.bulbs = bulbs.mesh;

    const crowd = makeCrowd(low);
    scene.add(crowd.torsos, crowd.heads, crowd.arms, crowd.hair);

    const pennants = makePennants(low);
    scene.add(pennants.mesh);

    return {
        tick(time, dt, mood) {
            crowd.update(time, mood);
            bulbs.update(time);
            pennants.update(time);
            scene.userData.wheel?.rotateZ(dt * 0.28);
            scene.userData.carousel?.rotateY(dt * 0.5);
            scene.userData.spots?.forEach((spot, i) => {
                spot.intensity = (low ? 4 : 9) + Math.sin(time * 1.4 + i) * 1.4;
            });
        }
    };
}

function roofHeight(x, z) {
    const d1 = Math.hypot(x + 8.2, (z + 8.2) * 0.92);
    const d2 = Math.hypot(x - 8.2, (z + 8.2) * 0.92);
    const cone = 23.4 - Math.min(d1, d2) * 0.34;
    const between = Math.exp(-(x * x) / 55) * 1.15;
    const edge = Math.max(0, Math.abs(x) - 22) * 0.08 + Math.max(0, Math.abs(z + 1) - 12) * 0.1;
    return Math.max(14.8, cone - between - edge);
}

function addBigTop(scene, stripeMat, gold, cream, low) {
    const segsX = low ? 18 : 28;
    const segsZ = low ? 12 : 18;
    const geo = new THREE.PlaneGeometry(56, 34, segsX, segsZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [];
    const cA = new THREE.Color(0xe02462);
    const cB = new THREE.Color(0xf3e2b8);
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i) - 1.2;
        pos.setZ(i, z);
        pos.setY(i, roofHeight(x, z));
        const band = Math.floor(((Math.atan2(z + 1.5, x) + Math.PI) / (Math.PI * 2)) * 16);
        const col = band % 2 ? cA : cB;
        colors.push(col.r, col.g, col.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const roof = new THREE.Mesh(geo, toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }));
    scene.add(roof);

    const wallParts = [];
    const wallStripe = stripeMat;
    function wall(w, h, x, y, z, ry) {
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 8, 4), wallStripe);
        mesh.position.set(x, y, z);
        mesh.rotation.y = ry;
        const p = mesh.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const px = p.getX(i);
            p.setZ(i, Math.sin(px * 0.35) * 0.18);
        }
        mesh.geometry.computeVertexNormals();
        wallParts.push(mesh);
    }
    wall(54, 7.4, 0, 4.6, -17.4, 0);
    wall(32, 11.2, -27.2, 6.4, -1.2, Math.PI / 2);
    wall(32, 11.2, 27.2, 6.4, -1.2, -Math.PI / 2);
    const walls = new THREE.Mesh(mergeMeshes(wallParts), wallStripe);
    scene.add(walls);
    wallParts.forEach(m => m.geometry.dispose());

    const poles = [];
    for (const x of [-8.2, 8.2]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 24.2, 8), cream);
        pole.position.set(x, 11.4, -8.2);
        poles.push(pole);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), gold);
        cap.position.set(x, 23.4, -8.2);
        poles.push(cap);
    }
    scene.add(new THREE.Mesh(mergeMeshes(poles), cream));
    poles.forEach(m => m.geometry.dispose());

    const valance = makeValance();
    scene.add(valance);

    const ropes = [];
    const stakes = [[-24, 10], [24, 10], [-24, -16], [24, -16], [0, -20], [-18, 12], [18, 12]];
    for (const [sx, sz] of stakes) {
        const peak = sx < 0 ? [-8.2, 23.2, -8.2] : [8.2, 23.2, -8.2];
        ropes.push(tubeBetween(peak, [sx, 0.4, sz], 0.035));
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.7, 5), gold);
        stake.position.set(sx, 0.35, sz);
        ropes.push(stake);
    }
    const ropeMesh = new THREE.Mesh(mergeMeshes(ropes), toon(0xf0d8a0));
    scene.add(ropeMesh);
    ropes.forEach(m => m.geometry.dispose());

    const sign = makeMarquee("HIGH WIRE", 8.8, 2.2);
    sign.position.set(0, 16.35, 12.2);
    scene.add(sign);
}

function makeValance() {
    const group = new THREE.Group();
    const shape = new THREE.Shape();
    const width = 52;
    shape.moveTo(-width / 2, 0);
    const scallops = 16;
    for (let i = 0; i <= scallops; i++) {
        const x = -width / 2 + (i / scallops) * width;
        const y = -0.55 - Math.abs(Math.sin(i * Math.PI)) * 0.55;
        shape.lineTo(x, y);
    }
    shape.lineTo(width / 2, 0.7);
    shape.lineTo(-width / 2, 0.7);
    const cloth = new THREE.Mesh(
        new THREE.ShapeGeometry(shape),
        toon(0xffd24a, { side: THREE.DoubleSide, emissive: 0x6a3a00, emissiveIntensity: 0.2 })
    );
    cloth.position.set(0, 14.35, 12.4);
    group.add(cloth);
    const tassels = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.08, 0.38, 5),
        toon(0xff3b6b),
        scallops
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < scallops; i++) {
        const x = -width / 2 + ((i + 0.5) / scallops) * width;
        dummy.position.set(x, 13.15, 12.4);
        dummy.rotation.x = Math.PI;
        dummy.updateMatrix();
        tassels.setMatrixAt(i, dummy.matrix);
    }
    group.add(tassels);
    const back = cloth.clone();
    back.position.set(0, 14.9, -17.2);
    group.add(back);
    return group;
}

function tubeBetween(a, b, radius) {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 5));
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
}

function addRing(scene, tex, low) {
    const sawdust = new THREE.Mesh(
        new THREE.CircleGeometry(11.5, 28),
        toon(0xffffff, { map: tex.sawdust })
    );
    sawdust.rotation.x = -Math.PI / 2;
    sawdust.position.y = -2.4;
    sawdust.receiveShadow = !low;
    scene.add(sawdust);

    const curb = new THREE.Mesh(
        new THREE.TorusGeometry(11.6, 0.38, 8, 32),
        toon(0xff3b6b, { emissive: 0x6a1028, emissiveIntensity: 0.25 })
    );
    curb.rotation.x = Math.PI / 2;
    curb.position.y = -2.15;
    scene.add(curb);
    const curbGold = new THREE.Mesh(
        new THREE.TorusGeometry(12.15, 0.16, 6, 32),
        toon(0xffe27a, { emissive: 0x6a4a10, emissiveIntensity: 0.3 })
    );
    curbGold.rotation.x = Math.PI / 2;
    curbGold.position.y = -2.08;
    scene.add(curbGold);

    const net = new THREE.Mesh(
        new THREE.RingGeometry(4.2, 10.8, 24, 6),
        new THREE.MeshBasicMaterial({ color: 0xfff1c8, wireframe: true, transparent: true, opacity: 0.28 })
    );
    net.rotation.x = -Math.PI / 2;
    net.position.y = -1.55;
    scene.add(net);

    const floorGeo = new THREE.CircleGeometry(30, 24);
    paintGradient(floorGeo, 0.42, 1);
    const floor = new THREE.Mesh(floorGeo, toon(0x1a0a32, { vertexColors: true }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -3.2;
    scene.add(floor);
    const pit = new THREE.Mesh(new THREE.CircleGeometry(9.4, 24), toon(0x0c0618));
    pit.rotation.x = -Math.PI / 2;
    pit.position.y = -2.55;
    scene.add(pit);

    const props = [];
    const ballA = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), toon(0xff4d8a));
    ballA.position.set(-4.5, -1.7, 1.2);
    const ballB = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), toon(0x3ec6ff));
    ballB.position.set(3.8, -1.85, -2.2);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.08, 6, 16), toon(0xffe27a));
    hoop.position.set(0.4, -1.5, 3.4);
    hoop.rotation.x = 0.4;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 1.1, 10), toon(0xff8a3a));
    barrel.position.set(-2.2, -1.85, -3.6);
    props.push(ballA, ballB, hoop, barrel);
    props.forEach(p => scene.add(p));

    const spots = [];
    const colors = [0xff4d8a, 0x3ec6ff, 0xffe27a, 0xc084fc];
    colors.slice(0, low ? 0 : 2).forEach((color, i) => {
        const spot = new THREE.SpotLight(color, 8, 22, 0.5, 0.45, 1.1);
        const a = (i / colors.length) * Math.PI * 2;
        spot.position.set(Math.cos(a) * 8, 11, Math.sin(a) * 6);
        spot.target.position.set(Math.cos(a) * 3, -2.2, Math.sin(a) * 2);
        scene.add(spot, spot.target);
        spots.push(spot);
    });
    scene.userData.spots = spots;

    const glow = new THREE.PointLight(0xffb060, low ? 4 : 8, 28);
    glow.position.set(0, -0.4, 0);
    scene.add(glow);
}

function addBleachers(scene, low) {
    const parts = [];
    const paints = [0x6a3a58, 0x3a4a68, 0x6a5a38, 0x4a3a62];
    for (const side of [-1, 1]) {
        for (let tier = 0; tier < 4; tier++) {
            const seat = new THREE.Mesh(
                new THREE.BoxGeometry(34, 0.32, 1.2),
                toon(paints[tier])
            );
            const z = side < 0 ? -11.4 - tier * 1.05 : 12.6 + tier * 0.9;
            const y = side < 0 ? 1.15 + tier * 0.62 : 0.35 + tier * 0.45;
            seat.position.set(0, y, z);
            parts.push({ mesh: seat, color: paints[tier] });
            const riser = new THREE.Mesh(
                new THREE.BoxGeometry(34, 0.62, 0.18),
                toon(0x241038)
            );
            riser.position.set(0, y - 0.38, z + (side < 0 ? 0.55 : -0.5));
            parts.push({ mesh: riser, color: 0x241038 });
        }
    }
    const geos = [];
    for (const part of parts) {
        const g = bake(part.mesh);
        const col = new THREE.Color(part.color);
        const arr = new Float32Array(g.attributes.position.count * 3);
        for (let i = 0; i < g.attributes.position.count; i++) {
            arr[i * 3] = col.r;
            arr[i * 3 + 1] = col.g;
            arr[i * 3 + 2] = col.b;
        }
        g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
        geos.push(g);
        part.mesh.geometry.dispose();
    }
    const merged = mergeGeometries(geos, false);
    geos.forEach(g => g.dispose());
    const bleachers = new THREE.Mesh(merged, toon(0xffffff, { vertexColors: true }));
    bleachers.receiveShadow = !low;
    scene.add(bleachers);

    const band = new THREE.Mesh(
        new THREE.PlaneGeometry(40, 4.2),
        new THREE.MeshBasicMaterial({ color: 0x1a0c32, transparent: true, opacity: 0.72, depthWrite: false })
    );
    band.position.set(0, 5.5, -8.6);
    scene.add(band);
}

function addMidway(scene, tex, low) {
    const tentMat = toon(0xffffff, { map: tex.canvasStripe });
    const boothMat = toon(0x3a1868);
    const far = new THREE.Group();

    for (const [x, z, s, hue] of [[-22, -28, 1.5, 0], [ -8, -32, 1.8, 1], [10, -30, 1.6, 2], [24, -26, 1.3, 3]]) {
        const tent = new THREE.Mesh(new THREE.ConeGeometry(3.1 * s, 4.4 * s, 8), tentMat);
        tent.position.set(x, 1.4 * s, z);
        far.add(tent);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.2 * s, 6), toon(0xfff1d0));
        pole.position.set(x, 2.2 * s, z);
        far.add(pole);
    }

    const wheel = makeWheel();
    wheel.position.set(-12, 9.4, -20.5);
    far.add(wheel);
    scene.userData.wheel = wheel;

    const carousel = makeCarousel();
    carousel.position.set(8.5, 6.4, -16.2);
    far.add(carousel);
    scene.userData.carousel = carousel;

    for (const [x, z, label, color] of [[-2, -24, "GAMES", "#ff3b6b"], [6, -23.5, "PRIZES", "#3ec6ff"], [-20, -22, "TICKETS", "#ffe27a"]]) {
        const booth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 2.2), boothMat);
        booth.position.set(x, 1.3, z);
        far.add(booth);
        const sign = makeMarquee(label, 2.8, 0.8, color);
        sign.position.set(x, 2.8, z + 1.15);
        far.add(sign);
    }

    const haze = new THREE.Mesh(
        new THREE.PlaneGeometry(70, 16),
        new THREE.MeshBasicMaterial({ color: 0x6a38a8, transparent: true, opacity: 0.18, depthWrite: false })
    );
    haze.position.set(0, 4, -20);
    far.add(haze);
    scene.add(far);

    if (!low) {
        const nearHaze = haze.clone();
        nearHaze.material = haze.material.clone();
        nearHaze.material.opacity = 0.1;
        nearHaze.material.color.set(0xff8ad0);
        nearHaze.position.set(0, 2, -14);
        scene.add(nearHaze);
    }
}

function makeWheel() {
    const group = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.12, 6, 24), toon(0xffe27a, { emissive: 0x6a4a10, emissiveIntensity: 0.35 }));
    group.add(rim);
    const spokeMat = toon(0xfff1d0);
    for (let i = 0; i < 10; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 8.6, 0.08), spokeMat);
        spoke.rotation.z = (i / 10) * Math.PI;
        group.add(spoke);
        const car = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, 0.55), toon(i % 2 ? 0xff3b6b : 0x3ec6ff));
        const a = (i / 10) * Math.PI * 2;
        car.position.set(Math.cos(a) * 4.4, Math.sin(a) * 4.4, 0);
        group.add(car);
    }
    const bulbs = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.1, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0xfff1b0 }),
        24
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        dummy.position.set(Math.cos(a) * 4.55, Math.sin(a) * 4.55, 0.12);
        dummy.updateMatrix();
        bulbs.setMatrixAt(i, dummy.matrix);
    }
    group.add(bulbs);
    const standL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 7.2, 0.18), toon(0xfff1d0));
    standL.position.set(-1.3, -3.6, 0);
    standL.rotation.z = 0.28;
    const standR = standL.clone();
    standR.position.x = 1.3;
    standR.rotation.z = -0.28;
    group.add(standL, standR);
    return group;
}

function makeCarousel() {
    const group = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.7, 0.4, 12), toon(0xffe27a));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.5, 10), toon(0xff3b6b));
    roof.position.y = 2.3;
    group.add(base, roof);
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 5), toon(0xfff1d0));
        pole.position.set(Math.cos(a) * 1.7, 1.15, Math.sin(a) * 1.7);
        const horse = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.22), toon(i % 2 ? 0x3ec6ff : 0xffe27a));
        horse.position.set(Math.cos(a) * 1.7, 0.85, Math.sin(a) * 1.7);
        group.add(pole, horse);
    }
    return group;
}

function addPlatforms(scene, postMat, gold, cream, low) {
    for (let lane = 0; lane < 4; lane++) {
        for (const end of [0, 1]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 7.4, 8), postMat);
            post.position.set(worldX(end) + (end === 0 ? -1.15 : 1.15), 2.7, LANE_Z[lane]);
            post.castShadow = !low;
            scene.add(post);
            const cap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), gold);
            cap.position.set(post.position.x, 6.45, post.position.z);
            scene.add(cap);
        }
    }

    addKeep(scene, -21.2, "START", gold, cream, low);
    addKeep(scene, 21.2, "FINISH", gold, cream, low);
}

function addKeep(scene, x, label, gold, cream, low) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.48, 17.2), toon(0xfff1d0));
    deck.position.set(x, 5.85, 0);
    deck.receiveShadow = !low;
    deck.castShadow = !low;
    scene.add(deck);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.7, 17.4), toon(0xff3b6b));
    skirt.position.set(x, 5.35, 0);
    scene.add(skirt);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.4, 2.6), toon(0x3ec6ff));
    tower.position.set(x + (x < 0 ? -1.5 : 1.5), 7.7, x < 0 ? -7.4 : 7.4);
    scene.add(tower);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.3, 6), toon(0xffe27a));
    roof.position.set(tower.position.x, 10.05, tower.position.z);
    scene.add(roof);
    const sign = makeMarquee(label, 3.4, 1.05);
    sign.position.set(x, 8.3, x < 0 ? 8.2 : -8.2);
    scene.add(sign);

    const bunting = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.22, 0.55, 3),
        toon(0xff3b6b),
        10
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 10; i++) {
        dummy.position.set(x, 6.35, -7.6 + i * 1.7);
        dummy.rotation.x = Math.PI;
        dummy.updateMatrix();
        bunting.setMatrixAt(i, dummy.matrix);
        bunting.setColorAt(i, new THREE.Color(i % 2 ? 0xff3b6b : 0xffe27a));
    }
    scene.add(bunting);

    for (let i = 0; i < 4; i++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 2.2), cream);
        step.position.set(x + (x < 0 ? -2.7 : 2.7), 4.6 + i * 0.32, 0);
        scene.add(step);
    }
}

function makeMarquee(text, w, h, fill = "#ffe27a") {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#3a1058";
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = "#ffe27a";
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = fill;
    ctx.font = "72px Bungee, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text, 256, 86);
    const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas) })
    );
    return sign;
}

function makeBulbField(scene, low) {
    const count = low ? 48 : 120;
    const mesh = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.1, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0xfff4c8 }),
        count
    );
    const dummy = new THREE.Object3D();
    const seeds = [];
    for (let i = 0; i < 28; i++) {
        const x = -24 + i * 1.8;
        seeds.push({ x, y: roofHeight(x, 12.2) - 0.25, z: 12.5 });
        seeds.push({ x, y: roofHeight(x, -16.6) - 0.2, z: -16.8 });
    }
    for (let i = 0; i < 16; i++) {
        const z = -15 + i * 1.8;
        seeds.push({ x: -26.4, y: 12.2, z });
        seeds.push({ x: 26.4, y: 12.2, z });
    }
    for (let i = 0; i < 10; i++) {
        seeds.push({ x: -8.2, y: 8 + i * 1.4, z: -7.9 });
        seeds.push({ x: 8.2, y: 8 + i * 1.4, z: -7.9 });
    }
    while (seeds.length < count) seeds.push(seeds[seeds.length % 20]);
    seeds.length = count;
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    scene.add(mesh);
    return {
        mesh,
        update(time) {
            const phase = time * 6;
            seeds.forEach((s, i) => {
                dummy.position.set(s.x, s.y, s.z);
                dummy.updateMatrix();
                mesh.setMatrixAt(i, dummy.matrix);
                const on = ((Math.floor(phase) + i) % 3) !== 0;
                const c = new THREE.Color().setHSL((i * 0.07 + time * 0.05) % 1, 0.85, on ? 0.62 : 0.28);
                mesh.setColorAt(i, c);
            });
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        }
    };
}

function makePennants(low) {
    const count = low ? 16 : 36;
    const mesh = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.28, 0.7, 3),
        toon(0xffffff),
        count
    );
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    const dummy = new THREE.Object3D();
    const spots = [];
    for (let i = 0; i < count; i++) {
        spots.push({
            x: -20 + (i % 18) * 2.3,
            y: 14.4,
            z: i < count / 2 ? 12.8 : -16.2
        });
        mesh.setColorAt(i, new THREE.Color([0xff3b6b, 0xffe27a, 0x3ec6ff, 0xc084fc][i % 4]));
    }
    return {
        mesh,
        update(time) {
            spots.forEach((s, i) => {
                dummy.position.set(s.x, s.y + Math.sin(time * 2 + i) * 0.08, s.z);
                dummy.rotation.set(Math.PI, Math.sin(time * 1.6 + i) * 0.3, 0);
                dummy.updateMatrix();
                mesh.setMatrixAt(i, dummy.matrix);
            });
            mesh.instanceMatrix.needsUpdate = true;
        }
    };
}

function makeCrowd(low) {
    const count = low ? 24 : 48;
    const torsos = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.28, 0.58, 3, 6), toon(0xffffff), count);
    const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 6), toon(0xffffff), count);
    const hair = new THREE.InstancedMesh(new THREE.SphereGeometry(0.25, 7, 5), toon(0xffffff), count);
    const arms = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.08, 0.42, 2, 5), toon(0xffffff), count * 2);
    torsos.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    heads.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    hair.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    arms.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 6), 3);
    const dummy = new THREE.Object3D();
    const seats = [];
    const shirts = [0x8a4a62, 0x4a6a82, 0x8a7a52, 0x6a5478, 0x4a6a5c, 0x8a6248];
    const skins = [0xc4a088, 0xa88870, 0x8a6848, 0xb89878];
    const hairs = [0x2a1830, 0x3a2418, 0x4a4030, 0x1a1020];
    for (let i = 0; i < count; i++) {
        const tier = Math.floor(i / 12) % 4;
        const col = i % 12;
        seats.push({
            x: -16 + col * 2.9 + (tier % 2) * 0.35,
            y: 1.55 + tier * 0.62,
            z: -11.5 - tier * 1.05
        });
        torsos.setColorAt(i, new THREE.Color(shirts[i % shirts.length]));
        heads.setColorAt(i, new THREE.Color(skins[i % skins.length]));
        hair.setColorAt(i, new THREE.Color(hairs[i % hairs.length]));
        arms.setColorAt(i * 2, new THREE.Color(skins[i % skins.length]));
        arms.setColorAt(i * 2 + 1, new THREE.Color(skins[i % skins.length]));
    }
    return {
        torsos, heads, arms, hair,
        update(time, mood) {
            seats.forEach((seat, i) => {
                const cheer = mood > 0.2 || Math.sin(time * 1.7 + i) > 0.82;
                const bounce = Math.sin(time * 3 + i) * (0.03 + mood * 0.12);
                dummy.position.set(seat.x, seat.y + bounce, seat.z);
                dummy.rotation.set(0, 0, 0);
                dummy.scale.setScalar(1.35);
                dummy.updateMatrix();
                torsos.setMatrixAt(i, dummy.matrix);
                dummy.position.y += 0.48;
                dummy.updateMatrix();
                heads.setMatrixAt(i, dummy.matrix);
                dummy.position.y += 0.1;
                dummy.scale.set(1.4, 0.9, 1.4);
                dummy.updateMatrix();
                hair.setMatrixAt(i, dummy.matrix);
                for (const side of [-1, 1]) {
                    dummy.position.set(seat.x + side * 0.38, seat.y + 0.32 + (cheer ? 0.42 : 0.1) + bounce, seat.z);
                    dummy.rotation.set(cheer ? -2.4 : -0.9, 0, side * 0.7);
                    dummy.scale.setScalar(1.25);
                    dummy.updateMatrix();
                    arms.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), dummy.matrix);
                }
            });
            torsos.instanceMatrix.needsUpdate = true;
            heads.instanceMatrix.needsUpdate = true;
            arms.instanceMatrix.needsUpdate = true;
            hair.instanceMatrix.needsUpdate = true;
        }
    };
}

function makeGustFlags(z) {
    const group = new THREE.Group();
    for (let i = 0; i < 5; i++) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.6, 5), toon(0xfff1d0));
        const cloth = new THREE.Mesh(
            new THREE.PlaneGeometry(1.15, 0.7),
            toon(0xffe27a, { side: THREE.DoubleSide, emissive: 0x6a4020, emissiveIntensity: 0.25 })
        );
        pole.position.set(-14 + i * 7, ROPE_Y + 0.9, z + 0.55);
        cloth.position.set(pole.position.x + 0.55, pole.position.y + 0.35, pole.position.z);
        cloth.userData.cloth = true;
        group.add(pole, cloth);
    }
    group.visible = false;
    return group;
}

function makeLauncher(lane, z, low) {
    const group = new THREE.Group();
    const stripe = toon(0xffffff, { map: stripeTexture("#ff3b6b", "#ffe27a", 8) });
    const brass = toon(0xe0b060, { emissive: 0x5a3010, emissiveIntensity: 0.25 });
    const dark = toon(0x3a1860);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 1.4), dark);
    base.position.y = 0.12;
    const carriage = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 1.1), toon(0xff8a3a));
    carriage.position.set(0.1, 0.6, 0);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 6, 12), brass);
    wheel.position.set(0.55, 0.55, 0.7);
    const wheel2 = wheel.clone();
    wheel2.position.z = -0.7;
    const arm = new THREE.Group();
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 1.9, 10), stripe);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.x = -0.9;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 6, 12), brass);
    band.rotation.y = Math.PI / 2;
    band.position.x = -0.3;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.3, 10), brass);
    tip.rotation.z = Math.PI / 2;
    tip.position.x = -1.9;
    arm.add(barrel, band, tip);
    arm.position.set(-0.15, 1.2, 0);
    const bulbs = [];
    for (let i = 0; i < 6; i++) {
        const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.08, 6, 5),
            new THREE.MeshBasicMaterial({ color: 0x553318 })
        );
        const a = (i / 6) * Math.PI * 2;
        bulb.position.set(-2.05, 1.2 + Math.sin(a) * 0.28, Math.cos(a) * 0.28);
        group.add(bulb);
        bulbs.push(bulb);
    }
    const muzzle = new THREE.Mesh(
        new THREE.SphereGeometry(0.3, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.9 })
    );
    muzzle.position.set(-2.4, 1.2, 0);
    muzzle.visible = false;
    group.add(base, carriage, wheel, wheel2, arm, muzzle);
    group.position.set(worldX(1) + 2.8, sag(1) - 0.15, z);
    group.scale.setScalar(1.85);
    group.userData.lane = lane;
    carriage.castShadow = !low;
    function setWind(amount, time) {
        bulbs.forEach((bulb, i) => {
            const on = amount > 0.3 && ((Math.floor(time * 10) + i) % 2 === 0 || amount > 0.8);
            bulb.material.color.set(on ? 0xfff1a0 : 0x553318);
        });
    }
    return { group, arm, wheel, muzzle, setWind };
}

function makeWalker(index) {
    const group = new THREE.Group();
    const clothColor = [0xc4283a, 0xfff4e0, 0x1f6fbf, 0x6d3cc9][index];
    const cloth = toon(clothColor);
    const accent = toon(COLORS[index]);
    const skin = toon(0xffd7b0);
    const shoe = toon(0x2a1830);

    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.28), cloth);
    hips.position.y = 0.52;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.32), accent);
    torso.position.y = 0.86;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), skin);
    head.position.y = 1.28;
    head.castShadow = true;
    const legL = limb(cloth, -0.12);
    const legR = limb(cloth, 0.12);
    const footL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.32), shoe);
    const footR = footL.clone();
    footL.position.set(-0.12, 0.04, 0.04);
    footR.position.set(0.12, 0.04, 0.04);
    const armL = arm(skin, -0.32);
    const armR = arm(skin, 0.32);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), toon(0x1a1020));
    const eyeR = eyeL.clone();
    eyeL.position.set(-0.07, 1.32, 0.18);
    eyeR.position.set(0.07, 1.32, 0.18);
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 6, 10, Math.PI), toon(0x6a2030));
    mouth.position.set(0, 1.18, 0.19);
    mouth.rotation.x = 0.2;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.35, 6), toon(0xffe08a, { emissive: 0x5a3a08, emissiveIntensity: 0.25 }));
    pole.rotation.z = Math.PI / 2;
    pole.position.set(0, 1.02, 0.22);
    group.add(hips, torso, head, legL, legR, footL, footR, armL, armR, eyeL, eyeR, mouth, pole);

    let cape = null;
    let scarf = null;
    if (index === 0) {
        const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.16, 8), accent);
        hat.position.y = 1.5;
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.035, 10), cloth);
        brim.position.y = 1.42;
        const sash = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.1, 0.34), cloth);
        sash.position.y = 0.7;
        group.add(hat, brim, sash);
    } else if (index === 1) {
        scarf = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 6, 12), accent);
        scarf.position.set(0, 1.08, 0.02);
        scarf.rotation.x = Math.PI / 2;
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), toon(0xff3b4a));
        nose.position.set(0, 1.26, 0.22);
        group.add(scarf, nose);
    } else if (index === 2) {
        cape = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.85, 0.06), accent);
        cape.position.set(0, 0.72, -0.22);
        const belt = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.34), toon(0xffe27a));
        belt.position.y = 0.64;
        group.add(cape, belt);
    } else {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 10), accent);
        band.position.y = 1.42;
        band.rotation.x = Math.PI / 2;
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), toon(0xffe27a, { emissive: 0x6a4a10, emissiveIntensity: 0.4 }));
        gem.position.set(0, 1.5, 0.16);
        group.add(band, gem);
    }

    const shield = new THREE.Mesh(
        new THREE.SphereGeometry(0.82, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xb9e4ff, transparent: true, opacity: 0.28, emissive: 0x88c8ff, emissiveIntensity: 0.45 })
    );
    shield.position.y = 0.78;
    shield.visible = false;
    shield.userData.skipOutline = true;
    group.add(shield);

    const flash = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xfff2d8, transparent: true, opacity: 0, depthWrite: false })
    );
    flash.position.y = 0.8;
    flash.userData.skipOutline = true;
    group.add(flash);

    const haste = statusPip(0xffd27a, -0.18);
    const shieldIcon = statusPip(0x9fd4ff, 0.18);
    group.add(haste, shieldIcon);

    let ring = null;
    if (index === 0) {
        ring = new THREE.Mesh(
            new THREE.RingGeometry(0.34, 0.48, 18),
            new THREE.MeshBasicMaterial({ color: 0xf0d7a8, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        ring.userData.skipOutline = true;
        group.add(ring);
    }
    const tag = index === 0 ? makeNameTag("You") : null;
    if (tag) group.add(tag);

    const gauge = makeBalanceGauge();
    gauge.visible = index === 0;
    group.add(gauge);

    if (index === 0) [torso, head, pole].forEach(mesh => outlined(mesh, 1.08));
    group.scale.setScalar(2.2);
    return { group, legL, legR, armL, armR, shield, flash, haste, shieldIcon, ring, cape, scarf, gauge, pole, mouth, eyeL, eyeR, tag, wobble: 0, grin: 0, land: 0, pendingLand: false };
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
    group.position.set(0.95, 1.7, 0);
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
        new THREE.SphereGeometry(0.08, 6, 5),
        new THREE.MeshBasicMaterial({ color })
    );
    pip.position.set(x, 1.72, 0);
    pip.visible = false;
    pip.userData.skipOutline = true;
    return pip;
}

function makeNameTag(text) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 48;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(58,16,88,0.85)";
    ctx.fillRect(8, 6, 112, 36);
    ctx.strokeStyle = "#ffe27a";
    ctx.strokeRect(8, 6, 112, 36);
    ctx.fillStyle = "#fff6e4";
    ctx.font = "28px Bungee, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text, 64, 32);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthTest: false }));
    sprite.position.set(0, 1.95, 0);
    sprite.scale.set(1.15, 0.42, 1);
    sprite.userData.skipOutline = true;
    return sprite;
}

function limb(mat, x) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.46, 7), mat);
    mesh.position.set(x, 0.28, 0);
    mesh.castShadow = true;
    return mesh;
}

function arm(mat, x) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.44, 7), mat);
    mesh.position.set(x, 0.88, 0);
    mesh.rotation.z = x < 0 ? 0.85 : -0.85;
    return mesh;
}

function makeDagger() {
    const group = new THREE.Group();
    const steel = toon(0xf4f0ea, { emissive: 0x331818, emissiveIntensity: 0.25 });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 6), steel);
    tip.rotation.z = Math.PI / 2;
    tip.position.x = -0.52;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.07, 0.15), steel);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.1), toon(0xe0b060));
    guard.position.x = 0.28;
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.08), toon(0xc4283a));
    hilt.position.x = 0.46;
    const trail = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.045, 0.045),
        new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.8 })
    );
    trail.position.x = 1.02;
    trail.userData.skipOutline = true;
    group.add(tip, blade, guard, hilt, trail);
    group.scale.setScalar(2.45);
    return group;
}

function makeCoin() {
    const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.055, 12),
        toon(0xffe27a, { emissive: 0x8a5a10, emissiveIntensity: 0.55 })
    );
    mesh.rotation.x = Math.PI / 2;
    return mesh;
}

function makeRune(kind) {
    const group = new THREE.Group();
    const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22),
        toon(kind === "ward" ? 0x8fd0ff : 0xffd27a, {
            emissive: kind === "ward" ? 0x3a80c8 : 0xc87820,
            emissiveIntensity: 0.9
        })
    );
    group.add(gem);
    return group;
}

function makePendulum() {
    const group = new THREE.Group();
    const pivot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), toon(0xe0b060));
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.3, 6), toon(0xfff1d0));
    rod.position.y = -1.15;
    const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.18, 0.7),
        toon(0xf7f1e6, { emissive: 0xaa3018, emissiveIntensity: 0.4 })
    );
    blade.position.y = -2.35;
    const arc = new THREE.Mesh(
        new THREE.RingGeometry(0.7, 1.35, 20),
        new THREE.MeshBasicMaterial({ color: 0xff7040, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
    );
    arc.rotation.x = -Math.PI / 2;
    arc.position.y = -2.7;
    arc.userData.skipOutline = true;
    group.add(pivot, rod, blade, arc);
    group.userData.arc = arc;
    group.userData.blade = blade;
    group.scale.setScalar(1.45);
    return group;
}
