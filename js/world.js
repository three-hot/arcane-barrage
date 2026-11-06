import * as THREE from 'three';
import { rand, clamp, TAU } from './utils.js';

// ---------- 竞技场 ----------
export const ARENA_RADIUS = 34;

export function createWorld(renderer, scene) {
  scene.background = new THREE.Color(0x08060f);
  scene.fog = new THREE.FogExp2(0x0a0716, 0.018);

  // 灯光
  const hemi = new THREE.HemisphereLight(0x8f7bff, 0x1a1030, 0.85);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffe6c0, 1.15);
  key.position.set(18, 34, 14);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -40; key.shadow.camera.right = 40;
  key.shadow.camera.top = 40; key.shadow.camera.bottom = -40;
  key.shadow.camera.far = 90;
  key.shadow.bias = -0.0016;
  scene.add(key);

  const rim = new THREE.PointLight(0x5a3cff, 2.2, 70, 2);
  rim.position.set(0, 12, 0);
  scene.add(rim);

  // 地面
  const groundGeo = new THREE.CircleGeometry(ARENA_RADIUS + 8, 96);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x151024, roughness: 0.86, metalness: 0.18
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // 地面法阵纹理（用线条环表现）
  const runeGroup = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x6a4dff, transparent: true, opacity: 0.28, side: THREE.DoubleSide });
  for (const r of [8, 16, 24, ARENA_RADIUS]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.055, r + 0.055, 128), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.012;
    runeGroup.add(ring);
  }
  // 放射线
  const spokeMat = new THREE.MeshBasicMaterial({ color: 0x4a35c8, transparent: true, opacity: 0.16, side: THREE.DoubleSide });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const len = ARENA_RADIUS;
    const g = new THREE.PlaneGeometry(0.05, len);
    const m = new THREE.Mesh(g, spokeMat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -a;
    m.position.set(Math.cos(a) * len / 2, 0.01, Math.sin(a) * len / 2);
    runeGroup.add(m);
  }
  // 中央六芒星
  const starMat = new THREE.MeshBasicMaterial({ color: 0x8a5cff, transparent: true, opacity: 0.34, side: THREE.DoubleSide });
  for (let k = 0; k < 2; k++) {
    const pts = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + k * Math.PI / 3 - Math.PI / 2;
      pts.push(new THREE.Vector3(Math.cos(a) * 5.2, 0, Math.sin(a) * 5.2));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: 0xa07cff, transparent: true, opacity: 0.42 }));
    line.position.y = 0.02;
    runeGroup.add(line);
    // 填充三角
    const tri = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(pts), starMat);
    tri.position.y = 0.015;
    runeGroup.add(tri);
  }
  scene.add(runeGroup);

  // 外圈立柱
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x221a38, roughness: 0.7, metalness: 0.4, emissive: 0x1a0f3a, emissiveIntensity: 0.5 });
  const pillarTopMat = new THREE.MeshBasicMaterial({ color: 0x8f6bff });
  const pillars = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const R = ARENA_RADIUS + 2.4;
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    const h = 5.2 + rand(-0.7, 0.7);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, h, 6), pillarMat);
    p.position.set(x, h / 2, z);
    p.castShadow = true; p.receiveShadow = true;
    scene.add(p);
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), pillarTopMat);
    cap.position.set(x, h + 0.5, z);
    scene.add(cap);
    pillars.push({ mesh: cap, base: h + 0.5, phase: i * 0.7 });
  }

  // 悬浮尘埃
  const dustCount = 420;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const a = rand(TAU), r = rand(ARENA_RADIUS + 6);
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = rand(0.4, 16);
    dustPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ color: 0x9f86ff, size: 0.14, transparent: true, opacity: 0.5, depthWrite: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  // 星点背景
  const skyCount = 800;
  const skyPos = new Float32Array(skyCount * 3);
  for (let i = 0; i < skyCount; i++) {
    const a = rand(TAU), b = Math.acos(rand(0.05, 1));
    const R = 90;
    skyPos[i * 3] = Math.sin(b) * Math.cos(a) * R;
    skyPos[i * 3 + 1] = Math.cos(b) * R * 0.75 + 6;
    skyPos[i * 3 + 2] = Math.sin(b) * Math.sin(a) * R;
  }
  const skyGeo = new THREE.BufferGeometry();
  skyGeo.setAttribute('position', new THREE.BufferAttribute(skyPos, 3));
  const sky = new THREE.Points(skyGeo, new THREE.PointsMaterial({ color: 0xbfaeff, size: 0.42, transparent: true, opacity: 0.7, depthWrite: false }));
  scene.add(sky);

  // 边界光墙
  const wallGeo = new THREE.CylinderGeometry(ARENA_RADIUS + 0.6, ARENA_RADIUS + 0.6, 6, 96, 1, true);
  const wallMat = new THREE.MeshBasicMaterial({
    color: 0x5c3cff, transparent: true, opacity: 0.075, side: THREE.BackSide, depthWrite: false
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.y = 3;
  scene.add(wall);

  let t = 0;
  return {
    scene, ground, dust, sky, pillars, rim, key,
    update(dt, camPos) {
      t += dt;
      dust.rotation.y += dt * 0.014;
      sky.rotation.y += dt * 0.004;
      rim.position.set(camPos.x * 0.3, 12, camPos.z * 0.3);
      rim.intensity = 2.0 + Math.sin(t * 1.6) * 0.35;
      for (const p of pillars) {
        p.mesh.rotation.y += dt * 0.5;
        p.mesh.position.y = p.base + Math.sin(t * 1.1 + p.phase) * 0.22;
      }
    }
  };
}

// ---------- 受击/命中特效系统 ----------
export function createFX(scene) {
  const active = [];
  const geoCache = {};

  function getGeo(type) {
    if (geoCache[type]) return geoCache[type];
    let g;
    if (type === 'sphere') g = new THREE.SphereGeometry(1, 10, 8);
    else if (type === 'ring') g = new THREE.RingGeometry(0.8, 1, 24);
    else if (type === 'shard') g = new THREE.TetrahedronGeometry(1);
    else g = new THREE.SphereGeometry(1, 8, 6);
    geoCache[type] = g;
    return g;
  }

  // 冲击波环
  function shockwave(pos, color, radius = 2, dur = 0.42, opts = {}) {
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: opts.opacity ?? 0.85, side: THREE.DoubleSide, depthWrite: false
    });
    const m = new THREE.Mesh(getGeo('ring'), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.copy(pos);
    m.position.y = Math.max(0.06, pos.y);
    m.scale.setScalar(0.15);
    scene.add(m);
    active.push({ kind: 'ring', mesh: m, t: 0, dur, radius, color });
  }

  // 爆散粒子
  function burst(pos, color, count = 12, opts = {}) {
    const speed = opts.speed ?? 9;
    const size = opts.size ?? 0.16;
    const dur = opts.dur ?? 0.55;
    const up = opts.up ?? 0.5;
    const group = new THREE.Group();
    const parts = [];
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(getGeo('shard'), mat.clone());
      m.position.copy(pos);
      m.scale.setScalar(size * rand(0.6, 1.5));
      const a = rand(TAU), e = rand(up, 1);
      const sp = speed * rand(0.45, 1.25);
      parts.push({
        m, vx: Math.cos(a) * sp, vy: e * sp * 0.85, vz: Math.sin(a) * sp,
        rx: rand(-8, 8), ry: rand(-8, 8), life: dur * rand(0.7, 1.3)
      });
      group.add(m);
    }
    scene.add(group);
    active.push({ kind: 'parts', group, parts, t: 0, dur: dur * 1.4 });
  }

  // 上升光点
  function rise(pos, color, count = 6, opts = {}) {
    const group = new THREE.Group();
    const parts = [];
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(getGeo('sphere'), mat.clone());
      const a = rand(TAU), r = rand(0.5);
      m.position.set(pos.x + Math.cos(a) * r, pos.y, pos.z + Math.sin(a) * r);
      m.scale.setScalar(rand(0.05, 0.14));
      parts.push({ m, vy: rand(1.6, 4.2), life: rand(0.5, 1.1), drift: rand(-0.5, 0.5) });
      group.add(m);
    }
    scene.add(group);
    active.push({ kind: 'rise', group, parts, t: 0, dur: 1.2 });
  }

  // 闪电折线
  function lightning(from, to, color = 0xb46cff, segs = 8, dur = 0.18, width = 0.1) {
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(from, to, t);
      if (i > 0 && i < segs) {
        p.x += rand(-1, 1) * 0.55;
        p.y += rand(-1, 1) * 0.55;
        p.z += rand(-1, 1) * 0.55;
      }
      pts.push(p);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
      color, transparent: true, opacity: 1, linewidth: 1, depthWrite: false
    }));
    scene.add(line);
    active.push({ kind: 'line', mesh: line, t: 0, dur });
    // 伴随辉光点
    burst(to, color, 4, { speed: 5, size: 0.1, dur: 0.22, up: 0.3 });
  }

  // 地面光圈标记
  function groundRing(pos, color, r, dur = 0.7) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(getGeo('ring'), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, 0.05, pos.z);
    m.scale.setScalar(r);
    scene.add(m);
    active.push({ kind: 'groundRing', mesh: m, t: 0, dur, baseScale: r });
  }

  // 光束（弹道拖尾用的细长柱）
  function beam(from, to, color, dur = 0.14, thick = 0.16) {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    if (len < 0.001) return;
    const geo = new THREE.CylinderGeometry(thick, thick * 0.4, len, 6, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(from).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    scene.add(m);
    active.push({ kind: 'beam', mesh: m, t: 0, dur });
  }

  function update(dt) {
    for (let i = active.length - 1; i >= 0; i--) {
      const e = active[i];
      e.t += dt;
      const k = e.t / e.dur;
      if (k >= 1) { dispose(e); active.splice(i, 1); continue; }
      if (e.kind === 'ring') {
        const s = e.radius * (0.15 + 0.85 * Math.sqrt(k));
        e.mesh.scale.setScalar(s);
        e.mesh.material.opacity = 0.85 * (1 - k) ** 1.5;
      } else if (e.kind === 'parts') {
        for (const p of e.parts) {
          p.life -= dt;
          p.m.position.x += p.vx * dt;
          p.m.position.y += p.vy * dt;
          p.m.position.z += p.vz * dt;
          p.vy -= 14 * dt;
          p.vx *= 0.96; p.vz *= 0.96;
          p.m.rotation.x += p.rx * dt;
          p.m.rotation.y += p.ry * dt;
          const lk = clamp(p.life / (e.dur * 0.6), 0, 1);
          p.m.material.opacity = lk;
          p.m.scale.multiplyScalar(0.985);
        }
      } else if (e.kind === 'rise') {
        for (const p of e.parts) {
          p.life -= dt;
          p.m.position.y += p.vy * dt;
          p.m.position.x += p.drift * dt;
          p.vy *= 0.98;
          p.m.material.opacity = clamp(p.life, 0, 1) * 0.9;
        }
      } else if (e.kind === 'line') {
        e.mesh.material.opacity = 1 - k;
        e.mesh.material.color.multiplyScalar(0.92);
      } else if (e.kind === 'groundRing') {
        e.mesh.scale.setScalar(e.baseScale * (0.7 + 0.5 * k));
        e.mesh.material.opacity = 0.6 * (1 - k);
      } else if (e.kind === 'beam') {
        e.mesh.material.opacity = 0.9 * (1 - k) ** 2;
        e.mesh.scale.x = e.mesh.scale.z = 1 - k * 0.6;
      }
    }
  }

  function dispose(e) {
    scene.remove(e.mesh || e.group);
    const kill = o => { if (o.material) o.material.dispose?.(); };
    if (e.kind === 'parts' || e.kind === 'rise') {
      for (const p of e.parts) kill(p.m);
    } else kill(e.mesh);
  }

  function clear() {
    for (const e of active) dispose(e);
    active.length = 0;
  }

  return { shockwave, burst, rise, lightning, groundRing, beam, update, clear };
}
