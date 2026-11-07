import * as THREE from 'three';
import {duelMode,createDuel} from './duelist.js';
let duel=null;
import { createSpellEffects, projectileArt } from './spell-art.js';
import { shoreScale } from './shore.js';
import { meadowEnabled, createFireEffects } from './meadow.js';
import { buildArea, AREA_DEFS } from './scene.js?v=20261028-f22c';
import { buildCharacter, animateCharacter, applyElement, castCharacter, resetCharacter } from './character3d.js?v=20261028-f22c';
import { EL, ORDER, counterMul, applyMainLevel } from './elements.js?v=20261028-f22c';
import { buildEnemy, animateEnemy, releaseEnemy, ENEMY_VARIANTS } from './enemy3d.js?v=20261028-f22c';
import { audio } from './audio.js?v=20261028-f22c';
import { flushCrowds, crowdOptimized, crowdInstanceCount } from './kaykit.js';
import { createFlatMarker, flushFlatMarkers } from './flat-markers.js';
import { sampleSettings, installSample, recordSampleFrame } from './sample-controls.js';
import { createProgression, rollOffers, firstSubOffers, advancePlayerLevel, MAIN_LEVEL_MILESTONES, applyOffer, advanceArea, defeatFinalBoss,
  canSwitchSub, switchSub, tickProgression, deriveSpellStats, effectiveCombatMods, SPECIALIZATIONS, chooseSpecialization, CARD_POOL } from './progression.js?v=20261028-f22c';

let progression = null;
let phase = 'menu';
let pendingLevels = 0;
let resonance = 0, overload = 0, closeTime = 0, stillTime = 0, overloadPulse = 0;
let dodgeRewarded = false;
let pausedPhase = 'combat';
let qualityMode = 'auto', lowQuality = false, qualityRecovery = 0, visualParticleCount = 0;
// Implementation initial values where AB03 leaves damage, radius, or count unspecified.
const COMBAT_INITIALS = Object.freeze({ vulnerabilitySeconds: 6, lightningDamageRatio: 2,
  tideCount: 12, tideDamageRatio: 0.6, quakeRadius: 8, lightningTrailWidth: 0.8,
  lightningTrailDpsRatio: 0.5, vortexDps: 12, vortexPullSpeed: 4,
  earthSpikeRadius: 2.2, earthSpikeDps: 14, earthSpikePushSpeed: 3, wallLimit: 64, subDetonateDamage: 20, subDetonateRadius: 2.4, deepWaterRadius: 3, deepWaterDps: 12,
  fusionVineRadius: 2.4, fusionVineDps: 7, fusionVineGrowth: 0.1, earthRingInner: 2, earthRingOuter: 4, earthRingDps: 18, fusionBurstCount: 12, fireBurstRatio: 0.5, windBurstRatio: 0.6, bounceLightningRatio: 0.5 });
function freshCombatRuntime() {
  return { budgetDrops: 0, salvoBudgetDrops: 0, shotId: 0, lastTarget: null, streak: 0, burstHits: 0, pendingBurst: false,
    timers: {}, periodTriggers: {}, lastSubTarget: null, subStreak: 0, subCount: 0, subCredit: 0, subTriggers: 0, subElement: null, pendingEcho: false };
}
let combatRuntime = freshCombatRuntime();
const combatMods = () => progression ? effectiveCombatMods(progression) : {};
function primaryHit(p) { return (p.origin || 'main') === 'main' && p.canTrigger !== false && !p.fragment && p.el === P.mainEl; }
function applyControl(enemy, source, kind, strength, duration, options = {}) {
  enemy.controls ||= [];
  const old = enemy.controls.find(c => c.source === source && c.kind === kind);
  if (old) { old.remaining = Math.max(old.remaining, duration); old.strength = Math.max(old.strength, strength); Object.assign(old, options); }
  else enemy.controls.push({ source, kind, strength, remaining: duration, ...options });
  refreshControls(enemy);
}
function refreshControls(enemy) {
  enemy.paralyzeT = Math.max(0, ...(enemy.controls || []).filter(c => c.kind === 'stun').map(c => c.remaining));
  const slows = (enemy.controls || []).filter(c => c.kind === 'slow');
  enemy.slowMul = 1 - Math.max(0, ...slows.map(c => c.strength));
  enemy.slowT = Math.max(0, ...slows.map(c => c.remaining));
}
const deferredShots = [];
const mainSalvos = [];
let pendingFireIgnition = false;
function disposeObject(root) {
  root.removeFromParent();
  root.traverse(o => {
    if (o.userData.sharedFireball) return;
    if (o.userData.spellSprite) { o.material.dispose(); return; }
    if (o.geometry && ![geoSphere, geoRing, geoTet].includes(o.geometry)) o.geometry.dispose();
    const materials = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of materials) m?.dispose();
  });
}
function syncProgression() {
  if (!progression) return;
  P.maxHp = progression.maxHp; P.hp = progression.hp;
  P.maxShield = progression.maxShield; P.shield = progression.shield;
  P.subEl = progression.subElement;
  G.subUnlocked = progression.unlockedSubs;
  G.subSwitchCd = progression.switchCooldown;
  updateSlotUI();
}
function captureVitals() {
  if (progression) progression = { ...progression, hp: P.hp, shield: P.shield };
}
function spellStats() {
  if (!progression) return EL[P.mainEl].main;
  let cfg = deriveSpellStats(progression, EL[P.mainEl].main); const level = progression.mainLevel;
  cfg.damage *= 1 + (level - 1) * 0.22;
  cfg = applyMainLevel(P.mainEl, level, cfg);
  if (P.mainEl === 'water' && progression.mods.slowPower) {
    cfg.slow = Math.min(0.9, (cfg.slow || 0) + progression.mods.slowPower);
    cfg.slowDur = (cfg.slowDur || 0) + Math.round(progression.mods.slowPower / 0.15);
  }
  if (cfg.fusion) { cfg.damage *= 1.2; cfg.radius *= 1.2; if (cfg.waveWidth) { cfg.waveWidth *= 1.2; cfg.waveDepth *= 1.2; } }
  if (resonance >= 80) cfg.damage *= 1.3;
  if (overload > 0) {
    cfg.radius *= 1.6; cfg.cd /= 1.4; if (cfg.waveWidth) { cfg.waveWidth *= 1.6; cfg.waveDepth *= 1.6; }
    if (P.mainEl === 'wind') cfg.pierce = Infinity;
    if (P.mainEl === 'thunder') cfg.bounce *= 2;
  }
  if (phase === 'prologue') { cfg.damage *= 4; cfg.cd *= 0.3; cfg.multi += 3; cfg.radius *= 1.6; }
  return cfg;
}
function hideRunPanels() {
  for (const id of ['runChoices', 'runPause', 'runSwitch']) document.getElementById(id)?.classList.add('hidden');
}
function pauseRun(next = 'pause') {
  if (G.over || !P.alive || phase === 'menu') return;
  duel?.release();
  if (phase === 'prologue' || phase === 'combat') pausedPhase = phase;
  phase = next; G.running = false;
  audio.cancelCombat(); audio.setPaused(next !== 'choices');
  for (const k in keys) keys[k] = false;
  hideRunPanels();
  document.getElementById(next === 'choices' ? 'runChoices' : next === 'switch' ? 'runSwitch' : 'runPause')?.classList.remove('hidden');
  document.getElementById(next === 'choices' ? 'runChoices' : next === 'switch' ? 'runSwitch' : 'runPause')?.querySelector('button:not(:disabled)')?.focus();
}
function resumeRun() {
  for (const k in keys) keys[k] = false;
  hideRunPanels(); phase = pausedPhase === 'prologue' ? 'prologue' : 'combat'; G.running = true;
  audio.setPaused(false);
}
function offerUpgrade() {
  if (!pendingLevels || !P.alive || G.over) return;
  if(duel){duel.loadout.upgrade(G.lv);return;}
  captureVitals();
  const starter = !progression.unlockedSubs.length && progression.mainLevel >= 2;
  progression = starter ? firstSubOffers(progression) : rollOffers(progression);
  const next = MAIN_LEVEL_MILESTONES[progression.mainLevel];
  document.getElementById('runChoicesTitle').textContent = starter ? '选择你的第一个辅位' : '选择一项法术成长';
  document.querySelector('#runChoices .sub').textContent = starter
    ? `主技能已升到 Lv${progression.mainLevel}。任选一系，立即附加到主技能上。`
    : `角色 Lv${G.lv} · 主技能 Lv${progression.mainLevel}。${next ? '角色达到 '+next+' 级时主技能再次强化。' : '主技能已满级。'}`;
  const row = document.getElementById('runChoiceRow');
  row.replaceChildren();
  for (const offer of progression.offers) {
    const button = document.createElement('button'); button.className = 'pick';
    button.dataset.offer = offer.id; button.dataset.serial = progression.offerSerial;
    const name = document.createElement('b'); name.textContent = offer.name;
    const desc = document.createElement('p');
    desc.textContent = offer.effects?.some(e => e.stat === 'subPower') ? offer.desc.replace(/残留伤害/g, '辅位效果强度') : offer.desc;
    if (offer.effects?.some(e => e.stat === 'subPower') && ['water', 'thunder'].includes(P.subEl)) {
      desc.textContent += P.subEl === 'water' ? '（当前提升护盾获取量）' : '（当前延长麻痹时间）';
    }
    if (starter) {
      name.textContent = `${EL[offer.element].name} · ${EL[offer.element].sub.name}`;
      desc.textContent = EL[offer.element].sub.starterHint;
    }
    button.append(name, desc); row.append(button);
  }
  if (!progression.offers.length) { pendingLevels = 0; resumeRun(); return; }
  pauseRun('choices');
  audio.play('progress.levelUp');
}

function offerSpecialization() {
  if (!progression || progression.mainLevel < 3 || progression.specialization || phase !== 'combat' || sampleSettings.stressCount !== null) return;
  const row = document.getElementById('runChoiceRow'); row.replaceChildren();
  document.getElementById('runChoicesTitle').textContent = '选择元素专精';
  document.querySelector('#runChoices .sub').textContent = '两条路线本局互斥；选择立即获得对应技能，之后可继续强化。';
  for (const path of SPECIALIZATIONS[progression.mainElement]) {
    const anchor = CARD_POOL.find(card => card.id === path.cards[0]);
    const button = document.createElement('button'); button.className = 'pick'; button.dataset.specialization = path.id;
    const name = document.createElement('b'); name.textContent = path.name;
    const description = document.createElement('p'); description.textContent = anchor.desc;
    button.append(name, description); row.append(button);
  }
  pauseRun('choices'); audio.play('progress.levelUp');
}

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

// ============================================================
// 渲染器与场景
// ============================================================
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const scene = new THREE.Scene();
const spellEffects = createSpellEffects(scene);
const meadowFire = meadowEnabled ? createFireEffects(scene) : null;
scene.background = new THREE.Color(0xdcecf0);
scene.fog = new THREE.FogExp2(0xdcecf0, 0.010);

// Perspective reveals the depth of the pixel-art world while following the player.
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 240);
camera.position.set(0, 14, 12.5);

// 灯光
scene.add(new THREE.HemisphereLight(0xe6f4ff, 0x8caa83, 1.5));
const key = new THREE.DirectionalLight(0xfff0cf, 2.0);
key.position.set(16, 30, 12);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -38; key.shadow.camera.right = 38;
key.shadow.camera.top = 38; key.shadow.camera.bottom = -38;
key.shadow.camera.far = 80;
key.shadow.bias = -0.0015;
scene.add(key);
const rim = new THREE.PointLight(0xc5e6ff, 0.7, 60, 2);
rim.position.set(0, 12, 0);
scene.add(rim);

// Soft daylight fill for volumetric characters.
const fillLight = new THREE.DirectionalLight(0xe0f2ff, 0.65);
fillLight.position.set(4, 8, 10);
scene.add(fillLight);

// ============================================================
// 场地（地面与场景由 scene.js 的区域系统接管）
// ============================================================
// Other areas use the rectangular arena. The meadow follows the rendered shore.
const ARENA_X = 32, ARENA_Z = 28;
function outsideArena(pos, margin = 0) {
  if (meadowEnabled && G.area === 1) return shoreScale(pos.x,pos.z,margin+0.001) < 1;
  return Math.abs(pos.x) >= ARENA_X - margin || Math.abs(pos.z) >= ARENA_Z - margin;
}
function constrainArena(pos, margin = 0) {
  const x = pos.x, z = pos.z;
  if (meadowEnabled && G.area === 1) {
    const scale = shoreScale(x,z,pos === P.pos ? 0.55 : margin);
    if (scale === 1) return false;
    pos.x *= scale; pos.z *= scale; return true;
  }
  pos.x = clamp(x, -ARENA_X + margin, ARENA_X - margin);
  pos.z = clamp(z, -ARENA_Z + margin, ARENA_Z - margin);
  return x !== pos.x || z !== pos.z;
}
// 占位地面，实际地面在 buildArea 里创建
const ground = new THREE.Object3D();
scene.add(ground);

// ============================================================
// 特效系统
// ============================================================
const fxActive = [];
const geoSphere = new THREE.SphereGeometry(1, 8, 6);
const geoRing = new THREE.RingGeometry(0.8, 1, 24);
const geoTet = new THREE.TetrahedronGeometry(1);

function fxShock(pos, color, radius = 2, dur = 0.4, opacity = 0.85) {
  if (fxActive.length >= 90) return;
  const m = crowdOptimized ? createFlatMarker(scene,'ring',color,opacity) : new THREE.Mesh(geoRing, new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false
  }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(pos.x, Math.max(0.06, pos.y || 0), pos.z);
  m.scale.setScalar(0.2);
  scene.add(m);
  fxActive.push({ kind: 'ring', mesh: m, t: 0, dur, radius });
}

function fxBurst(pos, color, count = 10, speed = 8, size = 0.14, dur = 0.5, up = 0.6) {
  count = Math.max(0, Math.min(count, lowQuality ? 4 : 12, (lowQuality ? 100 : 220) - visualParticleCount));
  if (!count) return;
  visualParticleCount += count;
  const parts = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geoTet, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 1, depthWrite: false
    }));
    m.position.copy(pos);
    m.scale.setScalar(size * rand(0.6, 1.5));
    const a = rand(TAU), e = rand(up, 1);
    const sp = speed * rand(0.5, 1.25);
    parts.push({ m, vx: Math.cos(a) * sp, vy: e * sp * 0.8, vz: Math.sin(a) * sp,
                 rx: rand(-8, 8), ry: rand(-8, 8), life: dur * rand(0.7, 1.3) });
    scene.add(m);
  }
  fxActive.push({ kind: 'parts', parts, t: 0, dur: dur * 1.4 });
}

function fxRise(pos, color, count = 5) {
  count = Math.max(0, Math.min(count, lowQuality ? 2 : 5, (lowQuality ? 100 : 220) - visualParticleCount));
  if (!count) return;
  visualParticleCount += count;
  const parts = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geoSphere, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.9, depthWrite: false
    }));
    const a = rand(TAU), r = rand(0.5);
    m.position.set(pos.x + Math.cos(a) * r, pos.y || 0, pos.z + Math.sin(a) * r);
    m.scale.setScalar(rand(0.05, 0.13));
    parts.push({ m, vy: rand(1.6, 4), life: rand(0.5, 1), drift: rand(-0.5, 0.5) });
    scene.add(m);
  }
  fxActive.push({ kind: 'rise', parts, t: 0, dur: 1.1 });
}

function fxLine(from, to, color, dur = 0.16, jitter = 0.5) {
  const pts = [];
  const segs = 8;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = new THREE.Vector3().lerpVectors(from, to, t);
    if (i > 0 && i < segs) {
      p.x += rand(-1, 1) * jitter;
      p.y += rand(-1, 1) * jitter;
      p.z += rand(-1, 1) * jitter;
    }
    pts.push(p);
  }
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false })
  );
  scene.add(line);
  fxActive.push({ kind: 'line', mesh: line, t: 0, dur });
}

function fxGroundRing(pos, color, r, dur = 0.6, opacity = 0.6) {
  const m = crowdOptimized ? createFlatMarker(scene,'ring',color,opacity) : new THREE.Mesh(geoRing, new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false
  }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(pos.x, 0.05, pos.z);
  m.scale.setScalar(r);
  scene.add(m);
  fxActive.push({ kind: 'groundRing', mesh: m, t: 0, dur, base: r });
}

function fxUpdate(dt) {
  for (let i = fxActive.length - 1; i >= 0; i--) {
    const e = fxActive[i];
    e.t += dt;
    const k = e.t / e.dur;
    if (k >= 1) {
      if (e.kind === 'parts' || e.kind === 'rise') {
        visualParticleCount = Math.max(0, visualParticleCount - e.parts.length);
        for (const p of e.parts) disposeObject(p.m);
      } else {
        disposeObject(e.mesh);
      }
      fxActive.splice(i, 1);
      continue;
    }
    if (e.kind === 'ring') {
      e.mesh.scale.setScalar(e.radius * (0.15 + 0.85 * Math.sqrt(k)));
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
        p.m.material.opacity = clamp(p.life / (e.dur * 0.6), 0, 1);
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
    } else if (e.kind === 'groundRing') {
      e.mesh.scale.setScalar(e.base * (0.7 + 0.5 * k));
      e.mesh.material.opacity = 0.6 * (1 - k);
    }
  }
}

// ============================================================
// 玩家
// ============================================================
// ============================================================
// 玩家：程序化 3D 人形（带骨骼，能转身跑动）
// ============================================================
const playerRoot = new THREE.Group();
scene.add(playerRoot);

let charRig = buildCharacter('fire');
playerRoot.add(charRig.root);

// 脚下光环
const footRingMat = new THREE.MeshBasicMaterial({
  color: 0x8f6bff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false
});
const footRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 32), footRingMat);
footRing.rotation.x = -Math.PI / 2;
footRing.position.y = 0.03;
playerRoot.add(footRing);

// 脚下阴影
const shadowMesh = new THREE.Mesh(
  new THREE.CircleGeometry(0.48, 24),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false })
);
shadowMesh.rotation.x = -Math.PI / 2;
shadowMesh.position.y = 0.02;
shadowMesh.scale.set(1, 0.6, 1);
playerRoot.add(shadowMesh);

const P = {
  pos: new THREE.Vector3(0, 0, 0),
  vel: new THREE.Vector3(),
  facing: 0, bodyYaw: 0,
  speed: 8.4,
  hp: 100, maxHp: 100,
  shield: 0, maxShield: 60, shieldDelay: 0,
  iframe: 0,
  dashCd: 0, dashMax: 1.6, dashActive: 0,
  dashDir: new THREE.Vector3(),
  mainEl: null, subEl: null,
  alive: true,
  hurtFlash: 0,
  castPose: 0,
  stats: { kills: 0, shots: 0, hits: 0, damage: 0, time: 0 }
};

let bobT = 0;

function applyElementColors(mainEl, subEl) {
  const mc = mainEl ? EL[mainEl].color : 0x8f6bff;
  if (mainEl) {
    applyElement(charRig, mainEl);   // 3D 角色换元素材质
  }
  footRingMat.color.setHex(mc);
  footRing.material.color.setHex(mc);
  P.mainEl = mainEl || P.mainEl;
}

const keys = {};
const input = {
  mouse: new THREE.Vector2(0, 0),
  worldMouse: new THREE.Vector3(),
  moveVec: new THREE.Vector3(),
  aimDir: new THREE.Vector3(0, 0, -1)
};

function updatePlayer(dt) {
  if (!P.alive) return;

  const previousPosition = P.pos.clone();
  let ix = 0, iz = 0;
  if (keys['KeyW'] || keys['ArrowUp']) iz -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) iz += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) ix += 1;

  const camFwd = new THREE.Vector3();
  camera.getWorldDirection(camFwd);
  camFwd.y = 0; camFwd.normalize();
  // cross(camFwd, up) 已经是屏幕右方向，不需要 negate
  const camRight = new THREE.Vector3().crossVectors(camFwd, new THREE.Vector3(0, 1, 0)).normalize();

  const move = new THREE.Vector3();
  if (ix || iz) {
    move.addScaledVector(camFwd, -iz);
    move.addScaledVector(camRight, ix);
    move.normalize();
  }
  if (progression?.switchLock > 0) move.set(0, 0, 0);
  if (progression?.switchLock > 0) { P.vel.set(0, 0, 0); P.dashActive = 0; }
  input.moveVec.copy(move);

  // 瞄准
  const ray = new THREE.Raycaster();
  ray.setFromCamera(input.mouse, camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.95);
  const hit = new THREE.Vector3();
  if (duel) duel.aim(move);
  else if (ray.ray.intersectPlane(plane, hit)) {
    input.worldMouse.copy(hit);
    const dx = hit.x - P.pos.x, dz = hit.z - P.pos.z;
    if (dx * dx + dz * dz > 0.04) P.facing = Math.atan2(dx, dz);
  }
  input.aimDir.set(Math.sin(P.facing), 0, Math.cos(P.facing));

  // 移动
  if (P.dashActive > 0) {
    P.dashActive -= dt;
    const k = clamp(P.dashActive / 0.18, 0, 1);
    P.vel.copy(P.dashDir).multiplyScalar(34 * (0.45 + 0.55 * k));
    P.pos.addScaledVector(P.vel, dt);
    P.iframe = Math.max(P.iframe, 0.04);
  } else {
    const target = move.clone().multiplyScalar(P.speed);
    P.vel.x += (target.x - P.vel.x) * Math.min(1, dt * 16);
    P.vel.z += (target.z - P.vel.z) * Math.min(1, dt * 16);
    P.pos.addScaledVector(P.vel, dt);
  }

  // 边界
  if (constrainArena(P.pos, 1.6)) P.vel.multiplyScalar(0.2);

  // 朝向

  // 计时器
  if (P.dashCd > 0) P.dashCd -= dt;
  if (P.iframe > 0) P.iframe -= dt;
  if (P.hurtFlash > 0) P.hurtFlash -= dt;
  if (P.shield > 0) {
    if (P.shieldDelay > 0) P.shieldDelay -= dt;
    else P.shield = Math.max(0, P.shield - 1.2 * dt);
  }

  // ---- 3D 骨骼动画 ----
  resolveTerrainSwept(previousPosition, P.pos, 0.55);
  const visualSpeed = dt > 0 ? Math.hypot(P.pos.x - previousPosition.x, P.pos.z - previousPosition.z) / dt : 0;
  const visualYaw = !duel && visualSpeed > 0.08 ? Math.atan2(P.pos.x - previousPosition.x, P.pos.z - previousPosition.z) : P.facing;
  const visualTurn = ((visualYaw - P.bodyYaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
  P.bodyYaw += visualTurn * Math.min(1, dt * 16);
  playerRoot.position.copy(P.pos);
  playerRoot.rotation.y = P.bodyYaw;   // 角色绕 Y 轴转向（真正的 3D 转身）

  // 走路相位
  const isMoving = visualSpeed > 0.08;
  if (isMoving) P.walkPhase = (P.walkPhase || 0) + dt * 11;
  else P.walkPhase = (P.walkPhase || 0) + dt * 1.5;

  if (P.dashActive > 0) P.dashAnimT = 0.18;
  else if (P.dashAnimT > 0) P.dashAnimT -= dt;

  animateCharacter(charRig, dt, {
    time: G.time,
    moving: isMoving,
    speed: visualSpeed,
    aimOffset: ((P.facing - P.bodyYaw + Math.PI) % TAU + TAU) % TAU - Math.PI,
    walkPhase: P.walkPhase,
    casting: P.castPose,
    hurt: P.hurtFlash > 0 ? P.hurtFlash : 0,
    dash: P.dashAnimT || 0,
    dead: 0
  });

  // 施法姿态：自动开火时保持轻施法
  const targetPose = 0.45;
  P.castPose += (targetPose - P.castPose) * Math.min(1, dt * 8);

  // 脚下光环
  footRing.rotation.z += dt * 0.6;
  footRing.material.opacity = 0.32 + Math.sin(G.time * 0.8) * 0.08 + P.castPose * 0.2;

  // 阴影随移动缩放
  shadowMesh.material.opacity = 0.26 + Math.sin(G.time * 3) * 0.03;

  P.stats.time += dt;
}

function damagePlayer(amount, source = {}) {
  if (sampleSettings.stressCount !== null) return 0;
  if (phase === 'prologue') return 0;
  if (P.dashActive > 0 && !dodgeRewarded) { resonance = Math.min(360, resonance + 8 * (1 + (progression?.mods.resonanceGain || 0))); dodgeRewarded = true; }
  if (P.iframe > 0 || !P.alive) return 0;
  let rem = amount;
  if (P.shield > 0) {
    const absorbed = Math.min(P.shield, rem);
    P.shield -= absorbed;
    rem -= absorbed;
    P.shieldDelay = 3.2;
  }
  if (rem > 0) {
    const actualLoss = Math.min(P.hp, rem);
    P.hp -= rem;
    audio.play('player.hurt');
    P.hurtFlash = 0.22;
    P.iframe = 0.32;
    const attacker = source.attackerId ? enemies.find(e => e.id === source.attackerId && e.alive && e.hp > 0) : null;
    if (attacker && combatMods().thornArmor && source.origin !== 'reflect') {
      const reflected = actualLoss * combatMods().thornArmor;
      dealEnemyDamage(attacker, reflected, { origin: 'reflect', canTrigger: false });
      floatDamage(attacker.pos, Math.round(reflected), 'wood', false); fxLine(P.pos.clone().setY(0.8), attacker.pos, EL.wood.color, 0.15);
    }
    if (P.hp <= 0) { P.hp = 0; P.alive = false; P.deathT = 0; }
  }
  return rem;
}

function dashPlayer(direction = null) {
  if (P.dashCd > 0 || !P.alive || progression?.switchLock > 0) return;
  const dir = direction || (input.moveVec.lengthSq() > 0.01 ? input.moveVec.clone() : input.aimDir.clone());
  P.dashDir.copy(dir).normalize();
  P.dashActive = 0.18;
  dodgeRewarded = false;
  P.dashCd = P.dashMax;
  P.iframe = 0.3 + (progression?.mods.dashIframe || 0);
  fxShock(new THREE.Vector3(P.pos.x, 0.12, P.pos.z), 0x9b7bff, 2.6, 0.4);
  fxBurst(new THREE.Vector3(P.pos.x, 0.6, P.pos.z), 0x8f6bff, 10, 7, 0.1);
}

// ============================================================
// 弹体
// ============================================================
const projectiles = [];
const enemyBullets = [];
const zones = [];
const hostileZones = [];
const barriers = [];
let projId = 0;

function makeProjMesh(el, level = 1) {
  // Keep the approved meadow fireball through its first strengthening.
  if (el === 'fire' && level <= 2 && meadowFire) return meadowFire.projectile();
  return projectileArt(el, level);
}

function fireProjectile(charge = 1) {
  if (!P.mainEl) return;
  audio.play('spell.fire', { element: P.mainEl });
  const cfg = spellStats(), shotId = ++combatRuntime.shotId;
  if(charge>1){cfg.damage*=charge;cfg.splash=Math.max(3,cfg.splash)*1.6;cfg.radius*=1.35;fxGroundRing(P.pos,0xffd783,1.65,.35);}
  const burst = combatRuntime.pendingBurst && Boolean(combatMods().burstEveryN);
  if (burst) combatRuntime.pendingBurst = false;
  const count = cfg.burstCount || 1;
  const target = nearestEnemy(P.pos, cfg.range + 4, null);
  for (let sequence = 0; sequence < count; sequence++) {
    const cast = { cfg: { ...cfg }, element: P.mainEl, subEl: P.subEl, shotId, burst, sequence,
      facing: P.facing, target: target?.pos.clone() || P.pos.clone().addScaledVector(input.aimDir, 18),
      lastInRain: cfg.formId === 'fire-rain' && sequence === count - 1,
      delay: sequence * (cfg.burstInterval || 0) };
    if (!sequence) launchMainCast(cast);
    else if (mainSalvos.length < 128) mainSalvos.push(cast);
    else combatRuntime.salvoBudgetDrops++;
  }
}
function updateMainSalvos(dt) {
  for (const cast of mainSalvos) cast.delay -= dt;
  const due = mainSalvos.filter(cast => cast.delay <= 1e-7).sort((a, b) => a.delay - b.delay);
  for (const cast of due) { mainSalvos.splice(mainSalvos.indexOf(cast), 1); if (P.alive) launchMainCast(cast); }
}

function launchMainCast(cast) {
  const { cfg, element: el, shotId, burst } = cast;
  const count = cast.sequence === 0 ? (cfg.multi || 1) : 1;
  const candidates = enemies.filter(e => e.alive && e.hp > 0).sort((a, b) => a.pos.distanceToSquared(P.pos) - b.pos.distanceToSquared(P.pos));
  for (let i = 0; i < count; i++) {
    const spread = (i - (count - 1) / 2) * 0.16;
    const a = cast.facing + (cfg.parallel ? 0 : spread) + (cfg.angleFan ? (cast.sequence - 1) * cfg.angleFan : 0), dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    const start = new THREE.Vector3(P.pos.x, 1, P.pos.z).addScaledVector(dir, 0.65);
    if (cfg.parallel) start.add(new THREE.Vector3(dir.z, 0, -dir.x).multiplyScalar((i - (count - 1) / 2) * 0.7));
    if (cfg.separateTargets && candidates.length) dir.copy(candidates[i % candidates.length].pos).sub(start).setY(0).normalize();
    const mesh = makeProjMesh(el, cfg.level);
    mesh.position.copy(start);
    if (el === 'wind') mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    scene.add(mesh);
    const p = {
      id: ++projId, shotId, evolutionElement: progression?.cardStacks['ev_' + el] && progression.subElement === el ? el : null,
      origin: 'main', generation: 0, canTrigger: true, forceCrit: burst, el, subEl: cast.subEl, mesh,
      pos: start.clone(), dir, speed: cfg.speed, radius: cfg.radius, damage: cfg.damage,
      life: cfg.range / cfg.speed, maxLife: cfg.range / cfg.speed,
      pierce: cfg.pierce || 0, hitIds: new Set(), splash: (cfg.splash || 0) * (burst ? 2 : 1), splashRatio: cfg.splashRatio || 0,
      bounce: cfg.bounce || 0, bounceRange: cfg.bounceRange || 9, bounceFalloff: cfg.bounceFalloff || 0.82,
      homing: cfg.homing || 0, homingRange: cfg.homingRange || 20, slow: cfg.slow || 0, slowDur: cfg.slowDur || 0,
      alive: true, wobble: rand(TAU), boomerang: el === 'wind' && Boolean(combatMods().boomerang), travelPhase: 'outbound', returnPierce: cfg.pierce || 0,
      preferredTargetId: cfg.separateTargets ? candidates[i % Math.max(1, candidates.length)]?.id : null,
      formId: cfg.formId, visualLevel: cfg.level, waveWidth: cfg.waveWidth, waveDepth: cfg.waveDepth, levelPush: cfg.levelPush,
      podLeaves: cfg.podLeaves, canopyVine: cfg.canopyVine, nodePulses: cfg.nodePulses,
      nodeBounce: cfg.bounce, nodeFalloff: cfg.bounceFalloff, ridgeWaves: cfg.ridgeWaves, seismicRing: cfg.seismicRing,
      levelSparks: cfg.levelSparks || 0, meteorSplits: cfg.meteorSplits || 0, lastInRain: cast.lastInRain && i === 0
    };
    if (cfg.meteor || cfg.earthArc) {
      const landing = cast.target.clone().setY(0.15);
      landing.x += (i - (count - 1) / 2) * 1.8;
      if (cfg.landingFan) landing.add(new THREE.Vector3(dir.z, 0, -dir.x).multiplyScalar((cast.sequence - 1) * cfg.landingFan));
      if (cfg.earthArc) { const delta = landing.clone().sub(start).setY(0); if (delta.length() > 24) landing.copy(start).add(delta.normalize().multiplyScalar(24)).setY(0.15); }
      resolveTerrainCollision(landing, cfg.radius);
      p.pos.copy(cfg.meteor ? landing.clone().setY(12) : start); p.arc = { start: p.pos.clone(), target: landing, elapsed: 0, duration: cfg.meteor ? 0.65 : Math.max(0.35, start.distanceTo(landing) / cfg.speed), height: cfg.meteor ? 0 : 4 }; 
      p.life = p.maxLife = p.arc.duration + 0.1;
      fxGroundRing(landing, EL[el].color, Math.max(1.2, p.splash), 0.65);
    }
    if (admitProjectile(p)) {
      if (el === 'fire' && meadowFire) meadowFire.cast(start);
      else spellEffects.cast(el,start,cfg.level);
    }
    P.stats.shots++;
  }
}
function igniteFireTraces() {
  if (!pendingFireIgnition) return; pendingFireIgnition = false;
  for (let i = zones.length - 1; i >= 0; i--) {
    const z = zones[i]; if (!z.fireTrace) continue;
    fxShock(z.pos, EL.fire.color, z.radius, 0.35);
    for (const e of enemies) if (e.alive && e.hp > 0 && zoneContains(z, e.pos, e.radius)) dealEnemyDamage(e, z.dps * 2);
    disposeObject(z.mesh); zones.splice(i, 1);
  }
}
function projectileContains(p, pos, padding = 0) {
  const from = p.previousPosition || p.pos, dx = p.pos.x - from.x, dz = p.pos.z - from.z;
  const length = Math.hypot(dx, dz);
  if (!p.waveWidth) {
    const t = clamp(((pos.x - from.x) * dx + (pos.z - from.z) * dz) / Math.max(0.00001, length * length), 0, 1);
    return dist2(pos.x, pos.z, from.x + dx * t, from.z + dz * t) < p.radius + padding;
  }
  const facing = length > 0.0001 ? { x: dx / length, z: dz / length } : p.dir;
  const px = pos.x - from.x, pz = pos.z - from.z, along = px * facing.x + pz * facing.z;
  return Math.abs(px * facing.z - pz * facing.x) < p.waveWidth / 2 + padding &&
    along > -p.waveDepth / 2 - padding && along < length + p.waveDepth / 2 + padding;
}

function impactArc(p) {
  spellEffects.hit(p,p.pos);
  if (p.el === 'fire') meadowFire?.hit(p.pos);
  const targets = enemies.filter(e => e.alive && e.hp > 0 && !p.hitIds.has(e.id) &&
    dist2(e.pos.x, e.pos.z, p.pos.x, p.pos.z) < p.radius + (p.splash || 0) + e.radius)
    .sort((a, b) => a.pos.distanceToSquared(p.pos) - b.pos.distanceToSquared(p.pos));
  const limit = 1 + Math.min(8, Math.max(0, p.pierce || 0));
  if (!targets.length) applyLevelHit(p, null, p.damage);
  else for (const target of targets.slice(0, limit)) { onHit(p, target); if (!p.alive) break; }
  p.alive = false;
}

function applyLevelHit(p, enemy, damage) {
  if (p.origin !== 'main' || p.canTrigger === false) return;
  if (p.levelPush && enemy) {
    enemy.pos.addScaledVector(p.dir, p.levelPush * (enemy.boss ? 0.25 : 1)); resolveTerrainCollision(enemy.pos, enemy.radius);
  }
  if (p.nodePulses && !p.levelImpactDone) {
    p.levelImpactDone = true;
    const old = zones.filter(z => z.lightningNode);
    if (old.length >= 12) { disposeObject(old[0].mesh); zones.splice(zones.indexOf(old[0]), 1); }
    addZone(p.pos, 'thunder', 0.8, p.nodePulses * 0.2 + 0.02, 0, 0, 'main',
      { lightningNode: true, nodeClock: 0, nodeRemaining: p.nodePulses, nodeDamage: damage * 0.35, nodeBounce: p.nodeBounce, nodeFalloff: p.nodeFalloff });
  }
  if (p.podLeaves && !p.levelImpactDone) {
    p.levelImpactDone = true;
    const targets = enemies.filter(e => e.alive && e.hp > 0 && e !== enemy).sort((a,b) => a.pos.distanceToSquared(p.pos) - b.pos.distanceToSquared(p.pos));
    for (let i = 0; i < p.podLeaves; i++) {
      const target = targets[i % Math.max(1, targets.length)] || enemy;
      const dir = target ? target.pos.clone().sub(p.pos).setY(0).normalize() : new THREE.Vector3(Math.sin(i * TAU / p.podLeaves), 0, Math.cos(i * TAU / p.podLeaves));
      spawnSecondaryProjectile('wood', p.pos.clone().setY(0.8), dir, damage * 0.4,
        { origin: 'main-form', speed: 25, life: 0.7, maxLife: 0.7, homing: 5, homingRange: 25 });
    }
    if (p.canopyVine) {
      const old = zones.filter(z => z.canopyVine);
      if (old.length >= 12) { disposeObject(old[0].mesh); zones.splice(zones.indexOf(old[0]), 1); }
      addZone(p.pos, 'wood', 2.4, 2.6, 7, 0.6, 'main', { canopyVine: true });
    }
  }
  if (p.ridgeWaves && !p.levelImpactDone) {
    p.levelImpactDone = true;
    for (let i = 1; i <= p.ridgeWaves; i++) {
      const pos = p.pos.clone().addScaledVector(p.dir, i * 1.8).setY(0.4);
      spawnSecondaryProjectile('earth', pos, p.dir.clone(), damage * 0.4,
        { origin: 'main-form', speed: 5, radius: 0.9, life: 0.35, maxLife: 0.35, pierce: 2 });
      fxShock(pos, EL.earth.color, 1.4, 0.4);
    }
    if (p.seismicRing) addZone(p.pos, 'earth', 5, 2, damage * 0.25, 0.4, 'main', { innerRadius: 1.5, levelRing: true });
  }
  if (p.levelSparks) for (let i = 0; i < p.levelSparks; i++) {
    const a = i * Math.PI + rand(-0.35, 0.35);
    spawnSecondaryProjectile('fire', p.pos.clone().setY(0.8), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), damage * 0.25,
      { origin: 'level', radius: 0.18, speed: 22, life: 0.5, maxLife: 0.5 });
  }
  if (p.formId === 'fire-meteor' || p.formId === 'fire-rain') {
    if (p.levelImpactDone) return; p.levelImpactDone = true;
    addZone(p.pos, 'fire', 2.5, 3, damage * 0.12, 0, 'main', { fireTrace: true });
    for (let i = 0; i < p.meteorSplits; i++) {
      const a = i * TAU / p.meteorSplits;
      const landing = p.pos.clone().add(new THREE.Vector3(Math.sin(a) * 2.8, 0, Math.cos(a) * 2.8)).setY(0.15);
      const child = spawnSecondaryProjectile('fire', p.pos.clone().setY(1), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), damage * 0.35,
        { origin: 'level', radius: 0.3, life: 0.5, maxLife: 0.5, splash: 1.3, splashRatio: 0.5 });
      child.arc = { start: child.pos.clone(), target: landing, elapsed: 0, duration: 0.4, height: 2 };
    }
    if (p.lastInRain) pendingFireIgnition = true;
  }
}

function nearestEnemy(pos, range, exclude) {
  let best = null, bd = range;
  for (const e of enemies) {
    if (!e.alive || e.hp <= 0) continue;
    if (exclude && exclude.has(e.id)) continue;
    const d = dist2(e.pos.x, e.pos.z, pos.x, pos.z);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function onHit(p, enemy) {
  if (!enemy?.alive || enemy.hp <= 0) return;
  if (!p.arc) spellEffects.hit(p,p.pos);
  if (p.el === 'fire') meadowFire?.hit(p.pos);
  const primary = primaryHit(p), hitMods = combatMods();
  if (enemy.wardShield > 0) {
    const amount = p.damage * (counterMul(p.el, enemy.el) > 1 || counterMul(p.subEl, enemy.el) > 1 ? 2 : 0.15);
    enemy.wardShield = Math.max(0, enemy.wardShield - amount);
    fxShock(enemy.pos, EL.water.color, enemy.radius * 1.6, 0.25);
    p.alive = false; return;
  }
  const shellUp = enemy.variant === 'en_shell' && enemy.age % 5 < 3;
  const relativeAngle = Math.atan2(p.pos.x - enemy.pos.x, p.pos.z - enemy.pos.z);
  const weakDelta = Math.abs(((relativeAngle - (enemy.weakFace || 0) + Math.PI) % TAU + TAU) % TAU - Math.PI);
  const prismBlock = enemy.variant === 'en_prismlord' && weakDelta > Math.PI / 6;
  if (shellUp || prismBlock) {
    spawnEnemyBullet(new THREE.Vector3(enemy.pos.x, 0.9, enemy.pos.z), p.dir.clone().negate(),
      { speed: 8, damage: p.damage * 0.4, color: EL.water.color, life: 3, ownerId: enemy.id, origin: 'reflect' });
    fxShock(enemy.pos, EL.water.color, enemy.radius * 1.5, 0.25);
    p.alive = false; enemy.actionCount++; return;
  }
  // 反射型：正面减伤 80%，必须绕背
  if (enemy.variant === 'en_mirror') {
    const toP = new THREE.Vector3(p.pos.x - enemy.pos.x, 0, p.pos.z - enemy.pos.z).normalize();
    const facing = new THREE.Vector3(Math.sin(enemy.mesh.rotation.y), 0, Math.cos(enemy.mesh.rotation.y));
    if (toP.dot(facing) > 0.5) {
      const reduced = p.damage * 0.2 * counterMul(p.el, enemy.el);
      dealEnemyDamage(enemy, reduced);
      if(duel && primary)duel.loadout.apply('spell',enemy,reduced,p.shotId,applyDuelProc);
      enemy.hitFlash = 0.12;
      P.stats.damage += reduced;
      floatDamage(enemy.pos, Math.round(reduced), p.el, false, 0.85);
      fxBurst(p.pos, 0xd0f0ff, 6, 5, 0.1, 0.3);
      if (p.pierce > 0) { p.hitIds.add(enemy.id); p.pierce--; return; }
      p.alive = false;
      return;
    }
  }

  const cm = counterMul(p.el, enemy.el);
  const crit = p.forceCrit || Math.random() < Math.min(1, 0.08 + (hitMods.critChance || 0));
  let directMultiplier = 1;
  if (primary && p.el === 'wind') {
    if (enemy.vulnerability?.remaining > 0) directMultiplier += enemy.vulnerability.stacks * (hitMods.pierceVuln || 0);
    if (combatRuntime.lastTarget === enemy.id) combatRuntime.streak++;
    else { combatRuntime.lastTarget = enemy.id; combatRuntime.streak = 0; }
    directMultiplier *= 1 + Math.min(0.6, combatRuntime.streak * (hitMods.consecutiveBonus || 0));
  }
  const dmg = p.damage * cm * directMultiplier * (crit ? 1.9 + (hitMods.critMult || 0) : 1);
  dealEnemyDamage(enemy, dmg, { critical: crit });
  if(duel && primary)duel.loadout.apply('spell',enemy,dmg,p.shotId,applyDuelProc);
  if (primary) {
    if (hitMods.staticChance && p.el === 'thunder' && Math.random() < Math.min(1, hitMods.staticChance)) applyControl(enemy, 'main', 'stun', 1, 0.8);
    if (hitMods.pierceVuln && p.el === 'wind' && p.pierce > 0) enemy.vulnerability = { stacks: Math.min(2, (enemy.vulnerability?.stacks || 0) + 1), remaining: COMBAT_INITIALS.vulnerabilitySeconds };
    if (hitMods.burstEveryN && p.el === 'fire') {
      combatRuntime.burstHits++;
      if (combatRuntime.burstHits >= 5) { combatRuntime.burstHits -= 5; combatRuntime.pendingBurst = true; }
    }
  }
  applyLevelHit(p, enemy, dmg);
  enemy.hitFlash = 0.12;
  P.stats.hits++;
  P.stats.damage += dmg;
  if (resonance >= 200 && primary) {
    for (let i = 0; i < 4; i++) {
      const angle = i * TAU / 4;
      emitFragment(p.el, p.pos, new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)), dmg * 0.4);
    }
  }
  P.hp = Math.min(P.maxHp, P.hp + P.maxHp * (progression?.mods.lifesteal || 0));
  const mainMods = primary ? hitMods : {};
  if (mainMods.mainBurnOnHit && p.el === 'fire') {
    for (let n = 0; n < mainMods.mainBurnOnHit; n++) {
      if (mainMods.burnMaxStacks || enemy.burn.filter(b => b.source === 'main').length < 5) appendBurn(enemy, { source: mainMods.burnMaxStacks ? 'fusion' : 'main', dps: 11 * (1 + (mainMods.burnDps || 0)), t: 3.2, tick: 0 }, Boolean(mainMods.burnMaxStacks));
    }
  }
  if (mainMods.fireTrailOnHit && p.el === 'fire') addZone(enemy.pos, 'fire', 2.2, 3, 10 * mainMods.fireTrailOnHit, 0, 'main', { fireTrace: true });
  if (mainMods.mainVineOnHit && p.el === 'wood') addZone(enemy.pos, 'wood', 2.4, 2.6, 7 * mainMods.mainVineOnHit, 0.6, 'main');
  if (mainMods.hitShield && p.el === 'water') { P.shield = Math.min(P.maxShield, P.shield + mainMods.hitShield); P.shieldDelay = 1.2; }
  if (mainMods.waterVortex && p.el === 'water') addZone(enemy.pos, 'water', 2, 2,
    COMBAT_INITIALS.vortexDps * mainMods.waterVortex, 0, 'main', { pullSpeed: COMBAT_INITIALS.vortexPullSpeed });
  if (mainMods.earthSpike && p.el === 'earth') addZone(enemy.pos, 'earth', COMBAT_INITIALS.earthSpikeRadius, 3,
    COMBAT_INITIALS.earthSpikeDps * mainMods.earthSpike, 0, 'main', { radialPush: COMBAT_INITIALS.earthSpikePushSpeed });
  if (mainMods.deepWaterOnHit && p.el === 'water') addZone(enemy.pos, 'water', COMBAT_INITIALS.deepWaterRadius, 3, COMBAT_INITIALS.deepWaterDps, 0.45, 'fusion');
  if (mainMods.stoneWall && p.el === 'earth') addStoneWall(enemy.pos, p.dir, Math.min(2, mainMods.stoneWall));

  floatDamage(enemy.pos, Math.round(dmg), p.el, crit);
  const col = EL[p.el].color;
  fxBurst(p.pos, col, crit ? 14 : 7, crit ? 10 : 6.5, 0.12, 0.4);
  fxShock(p.pos, col, crit ? 1.9 : 1.1, 0.3, 0.7);

  // 溅射
  if (p.splash > 0) {
    const secondaryExplosions = [];
    fxShock(new THREE.Vector3(p.pos.x, 0.1, p.pos.z), col, p.splash, 0.42);
    for (const e of enemies) {
      if (!e.alive || e === enemy) continue;
      const d = dist2(e.pos.x, e.pos.z, p.pos.x, p.pos.z);
      if (d < p.splash + e.radius) {
        const sd = dmg * p.splashRatio * (1 - d / (p.splash + e.radius) * 0.5);
        dealEnemyDamage(e, sd);
        e.hitFlash = 0.1;
        P.stats.damage += sd;
        floatDamage(e.pos, Math.round(sd), p.el, false, 0.8);
        applySub(p.subEl, e, p, sd);
        if (primary && hitMods.splashChain) secondaryExplosions.push({ enemy: e, damage: sd * Math.min(1, hitMods.splashChain * 0.5) });
      }
    }
    const secondaryHits = new Set();
    for (const explosion of secondaryExplosions.slice(0, 60)) {
      fxShock(explosion.enemy.pos, col, p.splash, 0.3);
      for (const target of enemies) {
        if (!target.alive || target.hp <= 0 || target === enemy || target === explosion.enemy || secondaryHits.has(target.id)) continue;
        if (dist2(target.pos.x, target.pos.z, explosion.enemy.pos.x, explosion.enemy.pos.z) < p.splash + target.radius) {
          secondaryHits.add(target.id); dealEnemyDamage(target, explosion.damage, { origin: 'secondary', generation: 1, canTrigger: false });
        }
      }
    }
  }

  // 雷弹弹跳
    if (p.el === 'thunder' && p.bounce > 0) {
    p.hitIds.add(enemy.id);
    applySub(p.subEl, enemy, p, dmg);
    const next = nearestEnemy(p.pos, p.bounceRange, p.hitIds);
    if (next) {
      fxLine(p.pos, next.pos, EL.thunder.color);
      if (primary && hitMods.bounceLightning) {
        dealEnemyDamage(next, p.damage * COMBAT_INITIALS.bounceLightningRatio);
        fxLine(next.pos.clone().setY(8), next.pos.clone().setY(0.5), EL.thunder.color, 0.2);
      }
      if (primary && hitMods.bounceTrail) addZone(p.pos.clone().lerp(next.pos, 0.5), 'thunder', 1, 0.6,
        dmg * COMBAT_INITIALS.lightningTrailDpsRatio * hitMods.bounceTrail, 0, 'main',
        { shape: 'line', from: p.pos.clone(), to: next.pos.clone(), halfWidth: COMBAT_INITIALS.lightningTrailWidth / 2 });
      p.bounce--;
      p.hitIds.add(enemy.id);
      p.dir.set(next.pos.x - p.pos.x, 0, next.pos.z - p.pos.z).normalize();
      p.damage *= p.bounceFalloff || 0.82;
      p.pos.y = 0.9;
      p.life = 0.8; p.maxLife = 0.8;
      return;
    }
  }

  if (p.el === 'water' && p.slow) {
    applyControl(enemy, p.origin === 'sub' ? 'sub' : 'main', 'slow', p.slow, p.slowDur);
  }
  if (p.el === 'earth' && p.slow) {
    applyControl(enemy, p.origin === 'sub' ? 'sub' : 'main', 'slow', p.slow, p.slowDur);
  }

  if (!(p.el === 'thunder' && p.hitIds.has(enemy.id))) applySub(p.subEl, enemy, p, dmg);

  if (p.pierce > 0 && !p.hitIds.has(enemy.id)) {
    p.hitIds.add(enemy.id);
    p.pierce--;
    return;
  }
  if (p.boomerang) {
    p.hitIds.add(enemy.id);
    if (p.travelPhase === 'outbound') beginReturn(p);
    else p.returnSpent = true;
    return;
  }
  p.alive = false;
}

function applyDuelProc(type,rank,enemy,damage){
  const power=1+.45*(rank-1), at=enemy.pos.clone().setY(.8);
  if(type==='edge'){
    const direction=at.clone().sub(P.pos).setY(0);
    if(direction.lengthSq()<.001)direction.copy(input.aimDir);else direction.normalize();
    spawnSecondaryProjectile('wind',at,direction,damage*.55*power,
      {origin:'sub',speed:31,life:.48,maxLife:.48,pierce:2,radius:.45,hitIds:new Set([enemy.id])});
    spellEffects.sub('wind',at,rank);return;
  }
  if(type==='ignite'||type==='burst'){
    if(type==='ignite')enemy.burn.length=0;
    const radius=(type==='ignite'?3.5:2.4)+.12*Math.min(rank-1,8);
    const amount=damage*(type==='ignite' ? .95 : .35)*power;
    fxShock(at,EL.fire.color,radius,.3);spellEffects.sub('fire',at,rank);
    for(const e of enemies)if(e.alive && e.pos.distanceTo(enemy.pos)<=radius+e.radius){
      dealEnemyDamage(e,amount,{origin:'sub'});P.stats.damage+=amount;e.hitFlash=.12;
    }
    return;
  }
  applySub(type,enemy,{pos:at},damage,true,{power,echo:1,visualRank:rank});
}
function applySub(subEl, enemy, p, dmg, secondary = false, context = null) {
  if (!subEl) return;
  const base = EL[subEl].sub, mods = combatMods();
  if (!secondary) {
    if (combatRuntime.subElement !== subEl) {
      combatRuntime.lastSubTarget = null; combatRuntime.subStreak = 0;
      combatRuntime.subCredit = 0; combatRuntime.subCount = 0; combatRuntime.subElement = subEl;
    }
    combatRuntime.subStreak = combatRuntime.lastSubTarget === enemy.id ? combatRuntime.subStreak + 1 : 0;
    combatRuntime.lastSubTarget = enemy.id;
    context = { power: 1 + (['fire', 'wind', 'wood', 'earth'].includes(subEl) ? Math.min(1, (mods.subFocus || 0) * combatRuntime.subStreak) : 0) };
  }
  context ||= { power: 1, echo: 1 };
  if (!secondary) {
    context.echo = 1;
    if (mods.subEcho && ['wind', 'wood', 'earth'].includes(subEl)) {
      if (combatRuntime.subCount >= 5) { context.echo = 2; combatRuntime.subCount = 0; }
      else combatRuntime.subCount++;
    }
  }
  context.echo ||= 1;
  const expiry = mods.subDetonate && subEl !== 'water' ?
    { ownerId: enemy.id, el: subEl, damage: COMBAT_INITIALS.subDetonateDamage * mods.subDetonate,
      radius: COMBAT_INITIALS.subDetonateRadius } : null;
  combatRuntime.subTriggers++;
  spellEffects.sub(subEl,(subEl === 'water' ? P.pos : enemy.pos).clone().setY(.95),context.visualRank||progression?.subLevel);

  const lv = progression?.subLevel || 1;
  const skillPower = 1 + (mods.slotSkillPower || 0);
  const power = (1 + (mods.subPower || 0) * skillPower) * (1 + (lv - 1) * 0.18) * context.power * context.echo;
  const durationScale = 1 + ((mods.subDuration ?? 1) - 1) * skillPower;
  const sc = { ...base, ratio: (base.ratio || 0) * power, life: (base.life || 0) * durationScale,
    radius: (base.radius || 0) * (1 + (mods.subRadius || 0) * skillPower) * context.echo, dps: (base.dps || 0) * power * (subEl === 'fire' ? 1 + (mods.burnDps || 0) : 1),
    duration: (base.duration || 0) * durationScale,
    gain: (base.gain || 0) * power, maxStacks: (base.maxStacks || 1) + Math.round((mods.subStackMax || 0) * skillPower) };
  if (mods.subLifesteal) P.hp = Math.min(P.maxHp, P.hp + P.maxHp * mods.subLifesteal * skillPower);
  switch (subEl) {
    case 'fire':
      if (!enemy.burn) enemy.burn = [];
      if (mods.burnMaxStacks || enemy.burn.filter(b => b.source !== 'main').length < sc.maxStacks) {
        appendBurn(enemy, { source: mods.burnMaxStacks ? 'fusion' : 'sub', dps: sc.dps, t: sc.duration, tick: 0, expiry }, Boolean(mods.burnMaxStacks));
      } else {
        const oldest = enemy.burn.find(b => b.source !== 'main');
        if (oldest) { oldest.t = sc.duration; oldest.expiry = expiry; }
      }
      break;
    case 'wind': {
      const n = sc.count;
      for (let i = 0; i < n; i++) {
        const a = rand(TAU);
        const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const mesh = makeProjMesh('wind');
        mesh.scale.setScalar(0.6);
        mesh.position.copy(p.pos);
        scene.add(mesh);
        admitProjectile({
          id: ++projId, origin: 'sub', generation: 1, canTrigger: false, el: 'wind', subEl: null, mesh, expiry,
          pos: p.pos.clone(), dir, speed: sc.speed, radius: sc.radius,
          damage: dmg * sc.ratio, life: sc.life, maxLife: sc.life,
          pierce: 1, hitIds: new Set(), splash: 0, splashRatio: 0,
          bounce: 0, homing: 0, slow: 0, slowDur: 0, alive: true, wobble: rand(TAU)
        });
      }
      break;
    }
    case 'thunder':
      applyControl(enemy, 'sub', 'stun', 1, sc.duration * power, { expiry });
      break;
    case 'water':
      P.shield = Math.min(P.maxShield, P.shield + sc.gain);
      P.shieldDelay = Math.max(P.shieldDelay, 1.2);
      floatHeal(P.pos, sc.gain);
      break;
    case 'wood':
      addZone(new THREE.Vector3(enemy.pos.x, 0, enemy.pos.z), 'wood', sc.radius, sc.duration, sc.dps, sc.slow, 'sub', { expiry });
      break;
    case 'earth':
      addZone(new THREE.Vector3(enemy.pos.x, 0, enemy.pos.z), 'earth', sc.radius, sc.duration, sc.dps, 0.5, 'sub', { expiry });
      break;
  }
  if (mods.subExplode) {
    fxShock(enemy.pos, EL[subEl].color, 1.8, 0.3);
    for (const e of enemies) if (e.alive && dist2(e.pos.x, e.pos.z, enemy.pos.x, enemy.pos.z) < 1.8 + e.radius) dealEnemyDamage(e, dmg * 0.22 * mods.subExplode * skillPower);
  }
  if (!secondary) {
    // Hit-driven fractional credit increases frequency without changing the existing base trigger.
    const interval = Math.max(0.1, mods.subInterval ?? 1);
    combatRuntime.subCredit += Math.max(0, 1 / interval - 1);
    if (combatRuntime.subCredit >= 1) {
      combatRuntime.subCredit -= 1; applySub(subEl, enemy, p, dmg, true, context);
    }
    let remaining = mods.subTargets || 0;
    for (const e of enemies) {
      if (remaining <= 0) break;
      if (e !== enemy && e.alive && dist2(e.pos.x, e.pos.z, enemy.pos.x, enemy.pos.z) < 6) {
        remaining--; applySub(subEl, e, p, dmg, true, context);
      }
    }
    if (Math.random() < (mods.subRepeatChance || 0) * skillPower) applySub(subEl, enemy, p, dmg, true, context);
  }
}

// Exact same-lifetime cohorts compact unlimited stacks without a numeric stack cap.
function appendBurn(enemy, burn, compact = false) {
  const cohort = compact && enemy.burn.find(b => b.source === burn.source && b.dps === burn.dps &&
    Math.abs(b.t - burn.t) < 1e-8 && (b.expiry?.damage || 0) === (burn.expiry?.damage || 0));
  if (cohort) cohort.stacks = (cohort.stacks || 1) + 1;
  else enemy.burn.push({ ...burn, stacks: 1 });
}
// Only called by natural lifetime expiry, never by cancellation or collision cleanup.
function detonateResidual(payload, position) {
  if (!payload || !enemies.some(e => e.id === payload.ownerId && e.alive && e.hp > 0)) return;
  fxShock(position, EL[payload.el].color, payload.radius, 0.3);
  for (const e of enemies) if (e.alive && e.hp > 0 && dist2(e.pos.x, e.pos.z, position.x, position.z) < payload.radius + e.radius)
    dealEnemyDamage(e, payload.damage);
}
function zoneContains(z, pos, padding = 0) {
  if (z.shape === 'line') {
    const dx = z.to.x - z.from.x, dz = z.to.z - z.from.z;
    const t = clamp(((pos.x - z.from.x) * dx + (pos.z - z.from.z) * dz) / Math.max(0.001, dx * dx + dz * dz), 0, 1);
    return dist2(pos.x, pos.z, z.from.x + dx * t, z.from.z + dz * t) < z.halfWidth + padding;
  }
  const distance = dist2(pos.x, pos.z, z.pos.x, z.pos.z);
  return distance < z.radius + padding && (!z.innerRadius || distance > Math.max(0, z.innerRadius - padding));
}
function addZone(pos, el, radius, duration, dps, slow, source = 'sub', options = {}) {
  if (zones.length >= 80) disposeObject(zones.shift().mesh);
  const col = EL[el].color;
  const m = new THREE.Mesh(
    options.shape === 'line' ? new THREE.PlaneGeometry(Math.hypot(options.to.x - options.from.x, options.to.z - options.from.z), options.halfWidth * 2) : options.innerRadius ? new THREE.RingGeometry(options.innerRadius, radius, 32) : new THREE.CircleGeometry(radius, 20),
    spellEffects.fieldMaterial(el,col)
  );
  m.rotation.x = -Math.PI / 2;
  if (options.shape === 'line') m.rotation.z = -Math.atan2(options.to.z - options.from.z, options.to.x - options.from.x);
  m.position.set(pos.x, 0.04, pos.z);
  scene.add(m);
  const zone = { mesh: m, pos: pos.clone(), el, radius, duration, dps, slow, source, t: 0, tick: 0, ...options };
  zones.push(zone); return zone;
}
function addStoneWall(pos, dir, count = 1) {
  const normal = dir.clone().setY(0).normalize(), tangent = new THREE.Vector3(normal.z, 0, -normal.x);
  for (let i = 0; i < count; i++) {
    const center = pos.clone().addScaledVector(tangent, (i - (count - 1) / 2) * 1.5);
    const old = barriers.find(w => w.pos.distanceTo(center) < 0.6 && Math.abs(w.normal.dot(normal)) > 0.8);
    if (old) { old.t = 0; continue; }
    if (barriers.length >= COMBAT_INITIALS.wallLimit) disposeObject(barriers.shift().mesh);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.25),
      new THREE.MeshStandardMaterial({ color: 0xcdb475, roughness: 1, transparent: true, opacity: 0.85 }));
    mesh.position.copy(center).setY(0.75); mesh.rotation.y = Math.atan2(normal.x, normal.z); scene.add(mesh);
    barriers.push({ mesh, pos: center, normal, tangent, halfWidth: 0.75, halfDepth: 0.125, t: 0, duration: 4, source: 'main' });
  }
}
function wallBlocksBullet(b) {
  return barriers.some(w => {
    const dx = b.pos.x - w.pos.x, dz = b.pos.z - w.pos.z;
    return Math.abs(dx * w.tangent.x + dz * w.tangent.z) <= w.halfWidth + b.radius &&
      Math.abs(dx * w.normal.x + dz * w.normal.z) <= w.halfDepth + b.radius;
  });
}
function beginReturn(p) {
  p.travelPhase = 'return'; p.hitIds = new Set(); p.pierce = p.returnPierce || 0; p.returnSpent = false;
  p.life = 3; p.maxLife = 3;
}

function addHostileZone(pos, radius, damage, warning = 1, duration = 2, options = {}) {
  if (hostileZones.length >= 80) disposeObject(hostileZones.shift().mesh);
  const mesh = new THREE.Mesh(new THREE.RingGeometry(radius * 0.88, radius, 32),
    new THREE.MeshBasicMaterial({ color: 0xff4466, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(pos.x, 0.08, pos.z); scene.add(mesh);
  hostileZones.push({ pos, radius, damage, warning, duration, mesh, t: 0, tick: 0, ...options });
}
function updateHostileZones(dt) {
  for (let i = hostileZones.length - 1; i >= 0; i--) {
    const z = hostileZones[i]; z.t += dt;
    z.mesh.material.opacity = z.t < z.warning ? 0.25 + Math.sin(z.t * 16) * 0.2 : 0.8;
    if (z.t >= z.warning) {
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick = 0.55;
        if (z.mine) {
          const triggered = dist2(P.pos.x, P.pos.z, z.pos.x, z.pos.z) < z.radius + 0.4 || enemies.some(e => e.alive && dist2(e.pos.x, e.pos.z, z.pos.x, z.pos.z) < z.radius + e.radius);
          if (!triggered) {
            if (z.t >= z.warning + z.duration) { disposeObject(z.mesh); hostileZones.splice(i, 1); }
            continue;
          }
          for (const e of enemies) if (e.alive && dist2(e.pos.x, e.pos.z, z.pos.x, z.pos.z) < z.radius + e.radius) dealEnemyDamage(e, z.damage * 1.5);
          z.duration = 0; fxShock(z.pos, 0xff7355, z.radius * 2, 0.4);
        }
        if (dist2(P.pos.x, P.pos.z, z.pos.x, z.pos.z) < z.radius + 0.4) {
          const damage = damagePlayer(z.damage, { attackerId: z.ownerId, origin: 'zone' });
          if (damage > 0) {
            floatDamage(P.pos, Math.round(damage), 'hurt', false);
            if (z.knockback) knockPlayerAway(z.pos, z.knockback);
            if (z.slow) P.hinderT = 1.5;
          }
        }
      }
    }
    if (z.t >= z.warning + z.duration) { disposeObject(z.mesh); hostileZones.splice(i, 1); }
  }
}
function updateProjectiles(dt) {
  for (let i = barriers.length - 1; i >= 0; i--) {
    const wall = barriers[i]; wall.t += dt;
    wall.mesh.material.opacity = Math.min(0.85, Math.max(0, (wall.duration - wall.t) * 1.7));
    if (wall.t >= wall.duration) { disposeObject(wall.mesh); barriers.splice(i, 1); }
  }
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    if (!p.alive) {
      disposeObject(p.mesh);
      projectiles.splice(i, 1);
      continue;
    }
    p.life -= dt;
    if (p.arc) {
      p.arc.elapsed += dt;
      const t = clamp(p.arc.elapsed / p.arc.duration, 0, 1);
      p.pos.lerpVectors(p.arc.start, p.arc.target, t); p.pos.y += Math.sin(t * Math.PI) * p.arc.height;
      p.mesh.position.copy(p.pos); p.mesh.rotation.y += dt * 3; p.mesh.scale.setScalar(p.radius / EL[p.el].main.radius);
      spellEffects.travel(p, dt, camera);
      if (p.el === 'fire') meadowFire?.trail(p, dt);
      if (t >= 1) impactArc(p);
      continue;
    }
    if (p.boomerang && p.travelPhase === 'return') {
      const distance = dist2(p.pos.x, p.pos.z, P.pos.x, P.pos.z);
      if (distance < 0.65) { p.alive = false; continue; }
      p.dir.set(P.pos.x - p.pos.x, 0, P.pos.z - p.pos.z).normalize();
    }

    if (p.homing > 0) {
      const target = enemies.find(e => e.id === p.preferredTargetId && e.alive && e.hp > 0) || nearestEnemy(p.pos, p.homingRange, null);
      if (target) {
        const desired = new THREE.Vector3(target.pos.x - p.pos.x, 0, target.pos.z - p.pos.z).normalize();
        p.dir.lerp(desired, clamp(p.homing * dt, 0, 1)).normalize();
      }
    }

    const previousPosition = p.pos.clone(); p.previousPosition = previousPosition;
    p.pos.addScaledVector(p.dir, p.speed * dt);
    spellEffects.travel(p, dt, camera);
    if (p.el === 'fire') meadowFire?.trail(p, dt);
    if (resolveTerrainSwept(previousPosition, p.pos, p.waveDepth ? p.waveDepth / 2 : p.radius, true)) { p.alive = false; continue; }
    p.mesh.position.copy(p.pos);
    if (p.el === 'earth') {
      const progress = clamp(1 - p.life / p.maxLife, 0, 1);
      p.mesh.position.y = 1 + Math.sin(progress * Math.PI) * 2.2;
    }
    if (p.el === 'water') {
      for (let j = enemyBullets.length - 1; j >= 0; j--) {
        const b = enemyBullets[j];
        if (projectileContains(p, b.pos, b.radius)) {
          disposeObject(b.mesh); enemyBullets.splice(j, 1);
        }
      }
    }

    if (p.waveWidth) { p.mesh.rotation.y = Math.atan2(p.dir.x, p.dir.z); }
    else if (p.el === 'wind') {
      p.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.dir);
    } else {
      p.mesh.rotation.y += dt * 6;
      p.mesh.rotation.x += dt * 4;
    }
    const pulse = 1 + Math.sin((p.maxLife - p.life) * 22 + p.wobble) * 0.08;
    p.mesh.scale.setScalar(p.waveWidth ? 1 : pulse * p.radius / (EL[p.el].main.radius || 0.4));

    if (outsideArena(p.pos) && !p.boomerang) p.alive = false;

    for (const e of enemies) {
      if (!e.alive || e.hp <= 0 || p.hitIds.has(e.id) || p.returnSpent) continue;
      if (projectileContains(p, e.pos, e.radius)) {
        onHit(p, e);
        if (!p.alive) break;
      }
    }

    if (p.life <= 0 && p.alive) {
      if (p.podLeaves) applyLevelHit(p, null, p.damage);
      if (p.expiry) { detonateResidual(p.expiry, p.pos); p.expiry = null; }
      if (p.boomerang && p.travelPhase === 'outbound') beginReturn(p);
      else p.alive = false;
    }
  }

  // 区域
  igniteFireTraces();
  for (const e of enemies) e.fusionRingCooldown = Math.max(0, (e.fusionRingCooldown || 0) - dt);
  for (let i = zones.length - 1; i >= 0; i--) {
    const z = zones[i];
    z.t += dt;
    if (z.lightningNode) {
      z.nodeClock += dt;
      if (z.nodeClock >= 0.2 - 1e-7 && z.nodeRemaining > 0) {
        z.nodeClock = Math.max(0, z.nodeClock - 0.2); z.nodeRemaining--;
        const target = nearestEnemy(z.pos, 25, null);
        if (target) spawnSecondaryProjectile('thunder', z.pos.clone().setY(0.9), target.pos.clone().sub(z.pos).setY(0).normalize(), z.nodeDamage,
          { origin: 'main-form', speed: 36, life: 0.8, maxLife: 0.8, bounce: z.nodeBounce || 0, bounceFalloff: z.nodeFalloff || 0.82, bounceRange: 9 });
      }
    }
    if (z.growthPerSecond) {
      z.baseRadius ??= z.radius;
      const scale = 1 + Math.min(z.t, z.duration) * z.growthPerSecond;
      z.radius = z.baseRadius * scale; z.mesh.scale.setScalar(scale);
    }
    z.tick += dt;
    z.mesh.material.opacity = 0.3 * (1 - z.t / z.duration) + 0.05;
    if ((z.pullSpeed || z.radialPush) && z.t <= z.duration) for (const e of enemies) {
      if (!e.alive || e.hp <= 0 || !zoneContains(z, e.pos, e.radius)) continue;
      let dx = e.pos.x - z.pos.x, dz = e.pos.z - z.pos.z, distance = Math.hypot(dx, dz);
      if (distance < 0.001) { dx = Math.sin(e.id); dz = Math.cos(e.id); distance = 1; }
      const speed = (z.pullSpeed || z.radialPush) * (e.boss ? 0.25 : 1);
      const move = z.pullSpeed ? -Math.min(speed * dt, Math.max(0, distance - 0.2)) : speed * dt;
      e.pos.x += dx / distance * move; e.pos.z += dz / distance * move;
      resolveTerrainCollision(e.pos, e.radius);
      constrainArena(e.pos, Math.max(1, e.radius));
    }
    if (z.tick >= 0.35) {
      z.tick = 0;
      for (const e of enemies) {
        if (!e.alive || e.hp <= 0) continue;
        if (zoneContains(z, e.pos, e.radius)) {
          if (!z.fusionRing || !e.fusionRingCooldown) {
            dealEnemyDamage(e, z.dps * 0.35);
            if (z.fusionRing) e.fusionRingCooldown = 0.35;
          }
          if (z.slow) {
            applyControl(e, z.source, 'slow', z.slow, 0.6);
          }
        }
      }
    }
    if (z.t >= z.duration) {
      detonateResidual(z.expiry, z.pos);
      disposeObject(z.mesh);
      zones.splice(i, 1);
    }
  }

  // 敌方弹幕
  for (let i = enemyBullets.length - 1; i >= 0; i--) {
    const b = enemyBullets[i];
    b.life -= dt;
    if (b.homing) {
      const desired = P.pos.clone().sub(b.pos).setY(0).normalize();
      b.dir.lerp(desired, Math.min(1, b.homing * dt)).normalize();
    }
    const previousPosition = b.pos.clone();
    b.pos.addScaledVector(b.dir, b.speed * dt);
    if (resolveTerrainSwept(previousPosition, b.pos, b.radius, true) || wallBlocksBullet(b)) b.life = 0;
    b.mesh.position.copy(b.pos);
    b.mesh.rotation.y += dt * 4;
    if (outsideArena(b.pos) || b.life <= 0) {
      disposeObject(b.mesh);
      enemyBullets.splice(i, 1);
      continue;
    }
    if (P.alive && dist2(b.pos.x, b.pos.z, P.pos.x, P.pos.z) < b.radius + 0.55) {
      const dealt = damagePlayer(b.damage, { attackerId: b.ownerId, origin: b.origin || 'enemy-bullet' });
      if (dealt > 0) {
        floatDamage(P.pos, Math.round(dealt), 'hurt', false);
        shake(0.35);
        fxBurst(new THREE.Vector3(P.pos.x, 1, P.pos.z), 0xff3355, 10, 7, 0.12);
      } else {
        fxBurst(new THREE.Vector3(P.pos.x, 1, P.pos.z), 0x63d8ff, 5, 5, 0.09);
      }
      disposeObject(b.mesh);
      enemyBullets.splice(i, 1);
    }
  }
}

function spawnEnemyBullet(pos, dir, opts = {}) {
  if (enemyBullets.length >= 240) disposeObject(enemyBullets.shift().mesh);
  const radius = opts.radius || 0.3;
  const color = opts.color || 0xff4466;
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 10, 8),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 })
  );
  mesh.position.copy(pos);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.9, 8, 6),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false }));
  mesh.add(halo);
  scene.add(mesh);
  enemyBullets.push({
    mesh, pos: pos.clone(), dir: dir.clone().normalize(),
    speed: opts.speed || 12, damage: opts.damage || 8,
    life: opts.life || 4.5, radius, homing: opts.homing || 0, ownerId: opts.ownerId, origin: opts.origin || 'enemy-bullet'
  });
}

// ============================================================
// 敌人（原型只做三种：冲撞 / 弹幕 / 反射）
// ============================================================
const enemies = [];
// Element identity rings share one GPU draw; this does not change collision or AI.
const elementInstances = new THREE.InstancedMesh(geoRing, new THREE.MeshBasicMaterial({ color: 0xffffff,
  transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }), 256);
elementInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
elementInstances.count = 0; elementInstances.frustumCulled = false; scene.add(elementInstances);
const elementMatrix = new THREE.Matrix4(), elementPosition = new THREE.Vector3(), elementScale = new THREE.Vector3();
const elementRotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
function syncElementInstances() {
  let count = 0;
  for (const e of enemies) if (e.alive && count < 256) {
    elementPosition.set(e.pos.x, 0.06, e.pos.z); elementScale.setScalar(e.radius * 1.15);
    elementMatrix.compose(elementPosition, elementRotation, elementScale);
    elementInstances.setMatrixAt(count, elementMatrix); elementInstances.setColorAt(count, new THREE.Color(EL[e.el].color)); count++;
  }
  elementInstances.count = count; elementInstances.instanceMatrix.needsUpdate = true;
  if (elementInstances.instanceColor) elementInstances.instanceColor.needsUpdate = true;
}

// AB04/AB05 source snapshots, 2026-10-26. Runtime adaptation is explicit below.
const ENEMY_SOURCE = [
  {
    "id": "en_slime",
    "name": "炎爆史莱姆",
    "threat": "charger",
    "tier": "normal",
    "element": "fire",
    "hp": 48,
    "radius": 0.85,
    "speed": 3,
    "damage": 9,
    "xp": 8,
    "behavior": "靠近到 11m 内蓄力 0.85 秒，然后直线冲锋（13 m/s，持续 0.55 秒）",
    "readable": "身体膨胀 + 地面红色箭头指示冲锋方向",
    "counterplay": "横向移动，不要直线后退",
    "punish": "直线后退必被追上；冲锋命中伤害 ×1.6",
    "telegraph": 0.85,
    "cooldown": 2.2,
    "notes": "最基础的冲撞型，教会玩家「侧移」"
  },
  {
    "id": "en_boar",
    "name": "裂地蛮牛",
    "threat": "charger",
    "tier": "normal",
    "element": "earth",
    "hp": 78,
    "radius": 1.05,
    "speed": 3.4,
    "damage": 13,
    "xp": 12,
    "behavior": "锁定玩家后蓄力 1.1 秒，冲锋 16 m/s 持续 0.7 秒，撞墙则眩晕 1.5 秒",
    "readable": "前蹄刨地 + 鼻孔喷气 + 冲锋路径地面碎裂",
    "counterplay": "横向拉开后引它撞墙，撞墙眩晕期间是输出窗口",
    "punish": "被撞到扣 13 血并击退 4m",
    "telegraph": 1.1,
    "cooldown": 2.8,
    "notes": "教玩家「利用地形」——撞墙眩晕"
  },
  {
    "id": "en_knight",
    "name": "铁甲冲骑士",
    "threat": "charger",
    "tier": "elite",
    "element": "earth",
    "hp": 220,
    "radius": 1.3,
    "speed": 3.8,
    "damage": 20,
    "xp": 45,
    "behavior": "连续三次冲锋，每次间隔 0.4 秒，第三次冲锋路径带石刺",
    "readable": "三次独立的冲锋箭头依次亮起",
    "counterplay": "三次都要横移，第三次尤其要远离",
    "punish": "第三次命中额外附加 1.5 秒减速",
    "telegraph": 0.9,
    "cooldown": 3.5,
    "notes": "精英版冲撞，叠加「多次冲锋」威胁"
  },
  {
    "id": "en_wisp",
    "name": "风灵",
    "threat": "orbiter",
    "tier": "normal",
    "element": "wind",
    "hp": 34,
    "radius": 0.62,
    "speed": 4.8,
    "damage": 7,
    "xp": 7,
    "behavior": "保持 9m 距离环绕玩家，每 1.9 秒发射一枚追踪弹",
    "readable": "环绕轨迹有淡绿色尾迹；发射前身体后仰",
    "counterplay": "持续改变移动方向，打乱它的环绕半径",
    "punish": "如果你一直绕圈，它会保持稳定距离持续输出",
    "telegraph": 0,
    "cooldown": 1.9,
    "notes": "教玩家「不要一直同方向绕圈」"
  },
  {
    "id": "en_dart",
    "name": "飞镖使",
    "threat": "orbiter",
    "tier": "normal",
    "element": "wind",
    "hp": 44,
    "radius": 0.7,
    "speed": 5.2,
    "damage": 8,
    "xp": 9,
    "behavior": "高速环绕，每 1.4 秒向玩家当前位置投掷飞镖（预判提前量）",
    "readable": "投掷前手臂抬起 0.3 秒",
    "counterplay": "急停或反向，利用它的预判落空",
    "punish": "保持匀速移动会被预判命中",
    "telegraph": 0,
    "cooldown": 1.4,
    "notes": "教玩家「急停」这个动作"
  },
  {
    "id": "en_storm",
    "name": "风暴之眼",
    "threat": "orbiter",
    "tier": "elite",
    "element": "wind",
    "hp": 180,
    "radius": 1.2,
    "speed": 4,
    "damage": 16,
    "xp": 40,
    "behavior": "环绕同时在自身周围生成风墙，玩家靠近会被弹开",
    "readable": "风墙有可见的半透明环",
    "counterplay": "远程消耗，不要贴脸；利用风墙弹开小怪",
    "punish": "贴脸会被弹开并短暂失控",
    "telegraph": 0,
    "cooldown": 2,
    "notes": "精英环绕，叠加「近身排斥」"
  },
  {
    "id": "en_warden",
    "name": "雷卫",
    "threat": "barrage",
    "tier": "normal",
    "element": "thunder",
    "hp": 76,
    "radius": 1,
    "speed": 2.2,
    "damage": 12,
    "xp": 13,
    "behavior": "保持 10-13m 距离，每 2.4 秒发射三连雷球（间隔 0.11 秒）",
    "readable": "法杖蓄光，三颗雷球依次成型",
    "counterplay": "穿缝或直接贴脸打断",
    "punish": "站在正面不动必中三连",
    "telegraph": 0,
    "cooldown": 2.4,
    "notes": "最基础的弹幕型"
  },
  {
    "id": "en_prism",
    "name": "棱镜炮台",
    "threat": "barrage",
    "tier": "normal",
    "element": "water",
    "hp": 92,
    "radius": 1.1,
    "speed": 1.4,
    "damage": 14,
    "xp": 15,
    "behavior": "固定位置，每 3.2 秒发射一圈 12 发环形弹幕，中间有 2 个缺口",
    "readable": "旋转的棱镜对准缺口位置，缺口处不发亮",
    "counterplay": "找到缺口穿过去，或贴脸打掉它",
    "punish": "撞到弹幕扣 14 血",
    "telegraph": 0,
    "cooldown": 3.2,
    "notes": "教玩家「找缺口穿缝」"
  },
  {
    "id": "en_turret",
    "name": "千雷塔",
    "threat": "barrage",
    "tier": "elite",
    "element": "thunder",
    "hp": 260,
    "radius": 1.4,
    "speed": 0,
    "damage": 18,
    "xp": 52,
    "behavior": "固定不动，交替释放：①环形弹幕 ②扇形扫射 ③追踪弹",
    "readable": "塔顶符文切换颜色对应三种模式",
    "counterplay": "根据符文颜色预判模式，环形穿缝、扇形贴边、追踪绕柱",
    "punish": "三种模式各自有不同的秒杀组合",
    "telegraph": 0,
    "cooldown": 2.6,
    "notes": "精英弹幕，叠加「模式切换」"
  },
  {
    "id": "en_sprout",
    "name": "木精",
    "threat": "summoner",
    "tier": "normal",
    "element": "wood",
    "hp": 64,
    "radius": 0.8,
    "speed": 2.6,
    "damage": 8,
    "xp": 11,
    "behavior": "每 4 秒召唤 2 只藤蔓幼体（HP 12，会缓慢追击）",
    "readable": "身体发光并在地上撒下种子",
    "counterplay": "优先击杀木精本体，或快速清掉幼体",
    "punish": "不管的话 20 秒后场上有 10 只幼体",
    "telegraph": 0,
    "cooldown": 4,
    "notes": "教玩家「优先目标」概念"
  },
  {
    "id": "en_shaman",
    "name": "巫祝",
    "threat": "summoner",
    "tier": "normal",
    "element": "wood",
    "hp": 88,
    "radius": 0.9,
    "speed": 2,
    "damage": 10,
    "xp": 14,
    "behavior": "每 5 秒给附近敌人套护盾（+30% 最大生命），并召唤 1 只护卫",
    "readable": "法杖举过头顶，绿光扩散到周围敌人",
    "counterplay": "打断它（用控制效果）或先集火它",
    "punish": "不处理会让整波敌人越来越硬",
    "telegraph": 0,
    "cooldown": 5,
    "notes": "教玩家「控制优先」"
  },
  {
    "id": "en_hive",
    "name": "万木母巢",
    "threat": "summoner",
    "tier": "elite",
    "element": "wood",
    "hp": 320,
    "radius": 1.6,
    "speed": 1.2,
    "damage": 12,
    "xp": 60,
    "behavior": "持续召唤幼体（每 2.5 秒 1 只），血量低于 50% 时召唤加速",
    "readable": "巢体脉动频率随召唤加快",
    "counterplay": "必须在它血量掉到 50% 前打掉，否则场面失控",
    "punish": "幼体累积到 15 只以上基本必死",
    "telegraph": 0,
    "cooldown": 2.5,
    "notes": "精英召唤，有时间压力"
  },
  {
    "id": "en_golem",
    "name": "土傀儡",
    "threat": "trapper",
    "tier": "normal",
    "element": "earth",
    "hp": 140,
    "radius": 1.3,
    "speed": 1.5,
    "damage": 17,
    "xp": 20,
    "behavior": "缓慢移动，每 2.8 秒在玩家脚下生成 2m 半径的地刺（0.9 秒预警）",
    "readable": "地面出现褐色圆圈并逐渐填满",
    "counterplay": "看到圈就离开，不要恋战",
    "punish": "站在圈里会被地刺击飞并扣 17 血",
    "telegraph": 0.9,
    "cooldown": 2.8,
    "notes": "教玩家「注意脚下」"
  },
  {
    "id": "en_hedge",
    "name": "刺猬兽",
    "threat": "trapper",
    "tier": "normal",
    "element": "earth",
    "hp": 110,
    "radius": 1.1,
    "speed": 2.8,
    "damage": 15,
    "xp": 17,
    "behavior": "移动时在身后留下尖刺（持续 5 秒），尖刺会伤害踩到的玩家",
    "readable": "尖刺有明显的绿色发光尖端",
    "counterplay": "不要跟着它的路径走，绕开尖刺",
    "punish": "追击时踩到自己踩过的尖刺",
    "telegraph": 0,
    "cooldown": 0,
    "notes": "教玩家「不要无脑追」"
  },
  {
    "id": "en_mine",
    "name": "地雷母体",
    "threat": "trapper",
    "tier": "elite",
    "element": "earth",
    "hp": 240,
    "radius": 1.4,
    "speed": 1.8,
    "damage": 22,
    "xp": 55,
    "behavior": "全场随机埋设地雷（0.8 秒显形），同时缓慢追击玩家",
    "readable": "地面出现闪烁的红色小点",
    "counterplay": "记住地雷位置，把敌人引到雷上",
    "punish": "踩雷扣 22 血并击退",
    "telegraph": 0.8,
    "cooldown": 1.5,
    "notes": "精英陷阱，可反过来利用"
  },
  {
    "id": "en_mirror",
    "name": "镜影",
    "threat": "reflector",
    "tier": "normal",
    "element": "water",
    "hp": 96,
    "radius": 1,
    "speed": 2.4,
    "damage": 11,
    "xp": 16,
    "behavior": "正面有 80% 减伤护盾，背面和侧面无护盾",
    "readable": "正面有明显的镜面反光，背面是暗色",
    "counterplay": "绕到背面或侧面攻击",
    "punish": "一直正面打，伤害只有 20%",
    "telegraph": 0,
    "cooldown": 0,
    "notes": "教玩家「走位绕背」——这是最纯粹的走位考验"
  },
  {
    "id": "en_shell",
    "name": "护盾兽",
    "threat": "reflector",
    "tier": "normal",
    "element": "water",
    "hp": 130,
    "radius": 1.2,
    "speed": 2.2,
    "damage": 13,
    "xp": 18,
    "behavior": "周期性开启护盾（3 秒开 / 2 秒关），开盾时反弹 40% 伤害",
    "readable": "护盾有可见的蓝色球壳，开启时有音效",
    "counterplay": "开盾时停手或换目标，关盾时集火",
    "punish": "开盾时硬打会反弹伤害到自己",
    "telegraph": 0,
    "cooldown": 5,
    "notes": "教玩家「看节奏打」"
  },
  {
    "id": "en_prismlord",
    "name": "棱镜领主",
    "threat": "reflector",
    "tier": "elite",
    "element": "water",
    "hp": 300,
    "radius": 1.5,
    "speed": 2,
    "damage": 18,
    "xp": 58,
    "behavior": "全身 6 面棱镜，只有一面是弱点，每 4 秒轮换一次",
    "readable": "弱点面会发亮，其余面是暗色",
    "counterplay": "跟着发亮的面移动，保持攻击角度",
    "punish": "打到非弱点面会反弹并扣自己血",
    "telegraph": 0,
    "cooldown": 4,
    "notes": "精英反射，走位与输出的双重考验"
  },
  {
    "id": "en_boss_five",
    "name": "五行聚合体",
    "threat": "boss",
    "tier": "boss",
    "element": null,
    "hp": 1600,
    "radius": 2.4,
    "speed": 1.9,
    "damage": 22,
    "xp": 200,
    "behavior": "三阶段：①冲撞+环绕（100%-66%）②弹幕+召唤（66%-33%）③全类型混合（33%-0%）",
    "readable": "阶段转换时全身变色并发出全屏冲击波",
    "counterplay": "每阶段用不同的走位策略；第三阶段需要全部技巧",
    "punish": "任何单一策略都会在第三阶段失效",
    "telegraph": 1.2,
    "cooldown": 1.8,
    "notes": "终局 Boss，验证玩家是否真的学会了六种走位"
  },
  {
    "id": "en_boss_guardian",
    "name": "区域守护者",
    "threat": "boss",
    "tier": "boss",
    "element": null,
    "hp": 600,
    "radius": 1.8,
    "speed": 2.4,
    "damage": 18,
    "xp": 80,
    "behavior": "从五种守护者模板中随机抽取一种（焚岩巨兽/风神鹰/雷轮巨像/深渊之主/万木母树）",
    "readable": "出场时展示专属机制提示",
    "counterplay": "按对应模板的机制应对",
    "punish": "机制不熟会被压制",
    "telegraph": 1,
    "cooldown": 2,
    "notes": "每区域随机抽取，配合盲盒设计"
  }
];
const ENCOUNTER_SOURCE = {
  "seed": 20261026,
  "areas": [
    {
      "areaId": 1,
      "areaName": "炼狱残墟",
      "durationSec": 180,
      "waves": [
        {
          "wave": 1,
          "type": "normal",
          "enemies": [
            {
              "threat": "charger",
              "count": 10,
              "element": "earth",
              "tier": "normal"
            },
            {
              "threat": "orbiter",
              "count": 10,
              "element": "wind",
              "tier": "normal"
            }
          ],
          "total": 20,
          "primaryThreat": "charger",
          "areaId": 1,
          "globalWave": 1
        },
        {
          "wave": 2,
          "type": "normal",
          "enemies": [
            {
              "threat": "trapper",
              "count": 13,
              "element": "wood",
              "tier": "normal"
            },
            {
              "threat": "summoner",
              "count": 13,
              "element": "wind",
              "tier": "normal"
            }
          ],
          "total": 26,
          "primaryThreat": "trapper",
          "areaId": 1,
          "globalWave": 2
        },
        {
          "wave": 3,
          "type": "guardian",
          "areaId": 1,
          "enemies": [
            {
              "enemyId": "en_boss_guardian",
              "count": 1,
              "element": null
            }
          ],
          "total": 1
        }
      ]
    },
    {
      "areaId": 2,
      "areaName": "风啼峡谷",
      "durationSec": 180,
      "waves": [
        {
          "wave": 1,
          "type": "normal",
          "enemies": [
            {
              "threat": "barrage",
              "count": 14,
              "element": "earth",
              "tier": "normal"
            },
            {
              "threat": "reflector",
              "count": 14,
              "element": "fire",
              "tier": "normal"
            }
          ],
          "total": 28,
          "primaryThreat": "barrage",
          "areaId": 2,
          "globalWave": 4
        },
        {
          "wave": 2,
          "type": "normal",
          "enemies": [
            {
              "threat": "orbiter",
              "count": 17,
              "element": "water",
              "tier": "normal"
            },
            {
              "threat": "summoner",
              "count": 17,
              "element": "wood",
              "tier": "normal"
            }
          ],
          "total": 34,
          "primaryThreat": "orbiter",
          "areaId": 2,
          "globalWave": 5
        },
        {
          "wave": 6,
          "type": "guardian",
          "areaId": 2,
          "enemies": [
            {
              "enemyId": "en_boss_guardian",
              "count": 1,
              "element": null
            }
          ],
          "total": 1
        }
      ]
    },
    {
      "areaId": 3,
      "areaName": "雷罚回廊",
      "durationSec": 210,
      "waves": [
        {
          "wave": 1,
          "type": "normal",
          "enemies": [
            {
              "threat": "reflector",
              "count": 17,
              "element": "thunder",
              "tier": "normal"
            },
            {
              "threat": "trapper",
              "count": 17,
              "element": "water",
              "tier": "normal"
            }
          ],
          "total": 34,
          "primaryThreat": "reflector",
          "areaId": 3,
          "globalWave": 7
        },
        {
          "wave": 2,
          "type": "normal",
          "enemies": [
            {
              "threat": "barrage",
              "count": 20,
              "element": "wind",
              "tier": "normal"
            },
            {
              "threat": "charger",
              "count": 20,
              "element": "earth",
              "tier": "normal"
            }
          ],
          "total": 40,
          "primaryThreat": "barrage",
          "areaId": 3,
          "globalWave": 8
        },
        {
          "wave": 3,
          "type": "elite",
          "enemies": [
            {
              "threat": "reflector",
              "count": 22,
              "element": "fire",
              "tier": "normal"
            },
            {
              "threat": "summoner",
              "count": 23,
              "element": "wind",
              "tier": "normal"
            },
            {
              "threat": "reflector",
              "count": 1,
              "element": "fire",
              "tier": "elite"
            }
          ],
          "total": 46,
          "primaryThreat": "reflector",
          "areaId": 3,
          "globalWave": 9
        },
        {
          "wave": 10,
          "type": "guardian",
          "areaId": 3,
          "enemies": [
            {
              "enemyId": "en_boss_guardian",
              "count": 1,
              "element": null
            }
          ],
          "total": 1
        }
      ]
    },
    {
      "areaId": 4,
      "areaName": "渊海遗迹",
      "durationSec": 210,
      "waves": [
        {
          "wave": 1,
          "type": "normal",
          "enemies": [
            {
              "threat": "barrage",
              "count": 14,
              "element": "thunder",
              "tier": "normal"
            },
            {
              "threat": "orbiter",
              "count": 13,
              "element": "wood",
              "tier": "normal"
            },
            {
              "threat": "trapper",
              "count": 13,
              "element": "thunder",
              "tier": "normal"
            }
          ],
          "total": 40,
          "primaryThreat": "barrage",
          "areaId": 4,
          "globalWave": 11
        },
        {
          "wave": 2,
          "type": "normal",
          "enemies": [
            {
              "threat": "charger",
              "count": 24,
              "element": "wind",
              "tier": "normal"
            },
            {
              "threat": "reflector",
              "count": 24,
              "element": "earth",
              "tier": "normal"
            }
          ],
          "total": 48,
          "primaryThreat": "charger",
          "areaId": 4,
          "globalWave": 12
        },
        {
          "wave": 3,
          "type": "elite",
          "enemies": [
            {
              "threat": "trapper",
              "count": 27,
              "element": "thunder",
              "tier": "normal"
            },
            {
              "threat": "charger",
              "count": 26,
              "element": "earth",
              "tier": "normal"
            },
            {
              "threat": "charger",
              "count": 1,
              "element": "fire",
              "tier": "elite"
            }
          ],
          "total": 54,
          "primaryThreat": "trapper",
          "areaId": 4,
          "globalWave": 13
        },
        {
          "wave": 14,
          "type": "guardian",
          "areaId": 4,
          "enemies": [
            {
              "enemyId": "en_boss_guardian",
              "count": 1,
              "element": null
            }
          ],
          "total": 1
        }
      ]
    },
    {
      "areaId": 5,
      "areaName": "朽木神域",
      "durationSec": 240,
      "waves": [
        {
          "wave": 1,
          "type": "normal",
          "enemies": [
            {
              "threat": "barrage",
              "count": 16,
              "element": "fire",
              "tier": "normal"
            },
            {
              "threat": "summoner",
              "count": 16,
              "element": "water",
              "tier": "normal"
            },
            {
              "threat": "orbiter",
              "count": 16,
              "element": "fire",
              "tier": "normal"
            }
          ],
          "total": 48,
          "primaryThreat": "barrage",
          "areaId": 5,
          "globalWave": 15
        },
        {
          "wave": 2,
          "type": "normal",
          "enemies": [
            {
              "threat": "trapper",
              "count": 28,
              "element": "wind",
              "tier": "normal"
            },
            {
              "threat": "barrage",
              "count": 28,
              "element": "earth",
              "tier": "normal"
            }
          ],
          "total": 56,
          "primaryThreat": "trapper",
          "areaId": 5,
          "globalWave": 16
        },
        {
          "wave": 3,
          "type": "elite",
          "enemies": [
            {
              "threat": "charger",
              "count": 22,
              "element": "thunder",
              "tier": "normal"
            },
            {
              "threat": "summoner",
              "count": 20,
              "element": "thunder",
              "tier": "normal"
            },
            {
              "threat": "reflector",
              "count": 21,
              "element": "water",
              "tier": "normal"
            },
            {
              "threat": "summoner",
              "count": 1,
              "element": "water",
              "tier": "elite"
            }
          ],
          "total": 64,
          "primaryThreat": "charger",
          "areaId": 5,
          "globalWave": 17
        },
        {
          "wave": 4,
          "type": "boss",
          "enemies": [
            {
              "enemyId": "en_boss_five",
              "count": 1,
              "element": null
            }
          ],
          "total": 1,
          "areaId": 5,
          "globalWave": 18
        }
      ]
    }
  ]
};
const ENEMY_DEFS = Object.fromEntries(ENEMY_SOURCE.map(raw => [raw.id, { ...raw, el: raw.element || 'earth', color: EL[raw.element || 'earth'].color, fireCd: raw.cooldown || 2, bulletSpeed: 11, chargeSpeed: raw.id === 'en_boar' ? 16 : 13, chargeDuration: raw.id === 'en_boar' ? 0.7 : 0.55 }]));
const ENEMY_TYPES = Object.fromEntries(['charger','orbiter','barrage','summoner','trapper','reflector'].map(threat => [threat, ENEMY_SOURCE.find(e => e.threat === threat).id]));

let enemyId = 0;
function dealEnemyDamage(e, amount, options = {}) {
  if(duel && amount>0)duel.interrupt(e);
  const absorbed = Math.min(e.shield || 0, amount);
  e.shield = Math.max(0, (e.shield || 0) - absorbed);
  e.hp -= amount - absorbed;
  if (amount - absorbed > 0) audio.play('combat.hit', options);
}
function releaseRuntimeEnemy(e) {
  releaseEnemy(e.mesh);
  if (e.marker) { disposeObject(e.marker); e.marker = null; }
  if (e.arrow) { disposeObject(e.arrow); e.arrow = null; }
  if (e.elementMarker) { disposeObject(e.elementMarker); e.elementMarker = null; }
}
function enemyMarker(e, kind = 'ring') {
  if (e.marker) return e.marker;
  const material = new THREE.MeshBasicMaterial({ color: EL[e.el].color, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
  e.marker = new THREE.Mesh(kind === 'sphere' ? geoSphere : geoRing, material);
  if (kind !== 'sphere') e.marker.rotation.x = -Math.PI / 2;
  scene.add(e.marker); return e.marker;
}
function warnCharge(e, duration) {
  if (e.boss) audio.play('boss.warning', { bossAttackId: `${e.id}:charge:${e.chargeCount}:${e.actionCount}:${G.time}` });
  if (e.arrow) disposeObject(e.arrow);
  const length = e.cfg.chargeSpeed * e.cfg.chargeDuration;
  e.chargeDir.set(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z).normalize();
  e.arrow = crowdOptimized ? createFlatMarker(scene,'plane',0xff7355,0.4) : new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.7, e.radius), length),
    new THREE.MeshBasicMaterial({ color: 0xff7355, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
  if(crowdOptimized)e.arrow.scale.set(Math.max(0.7,e.radius),length,1);
  e.arrow.rotation.x = -Math.PI / 2; e.arrow.rotation.z = -Math.atan2(e.chargeDir.x, e.chargeDir.z);
  e.arrow.position.copy(e.pos).addScaledVector(e.chargeDir, length / 2); e.arrow.position.y = 0.1;
  scene.add(e.arrow); fxGroundRing(e.pos, 0xff7355, e.radius * 1.5, duration);
}

function spawnEnemy(key, pos, elOverride, options = {}) {
  const variant = ENEMY_DEFS[key] ? key : ENEMY_TYPES[key];
  const t = ENEMY_DEFS[variant];
  if (!t) throw new RangeError('Unknown enemy: ' + key);
  pos = pos.clone();
  constrainArena(pos, Math.max(1, t.radius));
  resolveTerrainCollision(pos, t.radius);
  constrainArena(pos, Math.max(1, t.radius));
  const el = elOverride || t.el;
  const threat = t.threat === 'boss' ? options.threat || 'charger' : t.threat;
  const g = buildEnemy(threat, { variant, el, radius: t.radius,
    boss: variant === 'en_boss_five' ? 'final' : variant === 'en_boss_guardian' ? 'guardian' : undefined,
    area: options.template || G.area || 1 });
  g.position.copy(pos); scene.add(g);
  const e = { id: ++enemyId, variant, threat, cfg: t, el, mesh: g,
    pos: new THREE.Vector3(pos.x, 0, pos.z), hp: t.hp, maxHp: t.hp, radius: t.radius,
    speed: t.speed, damage: t.damage, shield: 0, alive: true, slowT: 0, slowMul: 1,
    paralyzeT: 0, burn: [], hitFlash: 0, attackT: rand(0.6, 1.8), state: 'idle', stateT: 0,
    chargeDir: new THREE.Vector3(), bobT: rand(TAU), spawned: 0.35, deadT: 0,
    age: 0, trailT: 0, shotsTaken: 0, chargeCount: 0, attackMode: 0, weakFace: 0,
    boss: variant === 'en_boss_five' ? 'final' : variant === 'en_boss_guardian' ? 'guardian' : null,
    bossArea: options.template || 1, bossT: 2.5, combatPhase: 1, actionCount: 0 };
  if (e.boss) {
    e.threat = e.boss === 'final' ? 'charger' : ['charger','orbiter','barrage','reflector','summoner'][e.bossArea-1];
    e.spawned = 0;
    if (e.bossArea === 4 && e.boss !== 'final') e.wardShield = t.hp * 0.3;
  }
  enemies.push(e); return e;
}

function knockPlayerAway(origin, distance, slow = 0) {
  const direction = P.pos.clone().sub(origin).setY(0);
  if (direction.lengthSq() < 0.001) direction.set(1, 0, 0);
  P.pos.addScaledVector(direction.normalize(), distance);
  resolveTerrainCollision(P.pos, 0.55);
  constrainArena(P.pos, 1.6);
  P.hinderT = Math.max(P.hinderT || 0, slow ? 1.5 : 0);
}
function fireAtPlayer(e, opts = {}, lead = 0) {
  const target = P.pos.clone().addScaledVector(P.vel, lead);
  spawnEnemyBullet(new THREE.Vector3(e.pos.x, 1, e.pos.z), target.sub(e.pos).setY(0),
      { color: EL[e.el].color, damage: e.damage, ownerId: e.id, ...opts });
}
function fireRing(e, count = 12, gaps = 2) {
  for (let i = 0; i < count; i++) {
    if (gaps && (i === e.attackMode % count || i === (e.attackMode + count / 2) % count)) continue;
    const a = i * TAU / count;
    spawnEnemyBullet(new THREE.Vector3(e.pos.x, 1, e.pos.z), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
      { damage: e.damage, speed: 8, color: EL[e.el].color, ownerId: e.id });
  }
}
function summonChild(e, variant, count, hp = 12) {
  const available = Math.max(0, 55 - enemies.filter(x => x.alive).length);
  for (let i = 0; i < Math.min(count, available); i++) {
    const a = (i + G.time) * 2.4;
    const child = spawnEnemy(variant, e.pos.clone().add(new THREE.Vector3(Math.cos(a) * 2.5, 0, Math.sin(a) * 2.5)), 'wood');
    child.hp = child.maxHp = hp; child.radius *= 0.6; child.speed = 2;
    child.cfg = { ...child.cfg, xp: 2 }; child.summoned = true;
  }
}
function addEnemyZone(e, pos, radius, damage, warning, duration, options = {}) {
  return addHostileZone(pos, radius, damage, warning, duration, { ...options, ownerId: e.id });
}
function updateEnemyAI(e, dt, dx, dz, distance, mobile, speed) {
  if (e.phaseLock > 0) { e.phaseLock = Math.max(0, e.phaseLock - dt); return; }
  if (!mobile) return;
  e.attackT -= dt;
  e.trailT -= dt;
  if (e.threat === 'charger') {
    if (e.summoned) {
      e.pos.x += dx / distance * speed * dt; e.pos.z += dz / distance * speed * dt;
    } else if (e.state === 'idle') {
      e.pos.x += dx / distance * speed * dt; e.pos.z += dz / distance * speed * dt;
      if (distance < 11 && e.attackT <= 0) {
        e.state = 'telegraph'; e.stateT = e.cfg.telegraph || 0.9; e.chargeCount = 0; warnCharge(e, e.stateT);
      }
    } else if (e.state === 'telegraph') {
      e.stateT -= dt;
      if (e.arrow) e.arrow.material.opacity = 0.25 + Math.sin(G.time * 18) * 0.12;
      if (e.stateT <= 0) {
        if (e.arrow) { disposeObject(e.arrow); e.arrow = null; }
        e.state = 'charge'; e.stateT = e.cfg.chargeDuration; e.chargeCount++; e.actionCount++;
      }
    } else if (e.state === 'charge') {
      e.stateT -= dt;
      e.pos.addScaledVector(e.chargeDir, e.cfg.chargeSpeed * dt);
      if (e.boss && e.bossArea === 1 && e.trailT <= 0) { e.trailT = 0.4; addEnemyZone(e, e.pos.clone(), 1.2, e.damage * 0.4, 0.7, 2); }
      const wallHit = resolveTerrainCollision(e.pos, e.radius) || outsideArena(e.pos, Math.max(1, e.radius));
      if (e.variant === 'en_boar' && wallHit) { applyControl(e, 'environment', 'stun', 1, 1.5); e.stateT = 0; }
      if (e.variant === 'en_knight' && e.chargeCount === 3 && e.trailT <= 0) {
        e.trailT = 0.18; addEnemyZone(e, e.pos.clone(), 0.9, e.damage * 0.5, 0.4, 2.5, { slow: 0.4 });
      }
      if (e.stateT <= 0) {
        if (e.variant === 'en_knight' && e.chargeCount < 3) { e.state = 'telegraph'; e.stateT = 0.4; warnCharge(e, 0.4); }
        else { e.state = 'idle'; e.attackT = e.cfg.cooldown || 2.2; }
      }
    }
    if (distance < e.radius + 0.6) {
      const dealt = damagePlayer(e.damage * (e.state === 'charge' ? 1.6 : 1), { attackerId: e.id });
      if (dealt > 0) {
        floatDamage(P.pos, Math.round(dealt), 'hurt', false); shake(0.35);
        if (e.variant === 'en_boar') knockPlayerAway(e.pos, 4);
        if (e.variant === 'en_knight' && e.chargeCount === 3) P.hinderT = 1.5;
      }
    }
  } else if (e.threat === 'orbiter') {
    const tangent = e.id % 2 ? 1 : -1;
    const radial = clamp((distance - 9) / 4, -0.8, 0.8);
    e.pos.x += (dx / distance * radial - dz / distance * tangent * 0.8) * speed * dt;
    e.pos.z += (dz / distance * radial + dx / distance * tangent * 0.8) * speed * dt;
    if (e.variant === 'en_storm') {
      const marker = enemyMarker(e); marker.position.copy(e.pos); marker.position.y = 0.15; marker.scale.setScalar(3.4);
      if (distance < 3.4 && e.trailT <= 0 && P.dashActive <= 0) {
        e.trailT = 1; knockPlayerAway(e.pos, 3); e.actionCount++;
      }
    }
    if (e.attackT <= 0 && e.state !== 'aim') { e.state = 'aim'; e.stateT = 0.3; fxRise(e.pos, EL.wind.color, 3); }
    if (e.state === 'aim') {
      e.stateT -= dt;
      if (e.stateT <= 0) {
        fireAtPlayer(e, { speed: e.variant === 'en_dart' ? 17 : 11, homing: e.variant === 'en_wisp' ? 1.8 : 0 }, e.variant === 'en_dart' ? 0.5 : 0);
        e.state = 'idle'; e.attackT = e.cfg.cooldown || 2; e.actionCount++;
      }
    }
  } else if (e.threat === 'barrage') {
    if (e.variant !== 'en_prism' && e.variant !== 'en_turret') {
      const sign = distance > 13 ? 1 : distance < 8 ? -1 : 0;
      e.pos.x += dx / distance * speed * sign * dt; e.pos.z += dz / distance * speed * sign * dt;
    }
    if (e.attackT <= 0 && e.state !== 'aim') {
      e.state = 'aim'; e.stateT = 0.55; fxGroundRing(e.pos, EL[e.el].color, e.radius * 1.6, 0.55);
      if (e.variant === 'en_turret') {
        const marker = enemyMarker(e); marker.position.copy(e.pos).setY(0.12); marker.scale.setScalar(e.radius * 1.6);
        marker.material.color.setHex([EL.water.color, EL.fire.color, EL.thunder.color][e.attackMode % 3]);
      }
      if (e.variant === 'en_prism') for (const index of [e.attackMode % 12, (e.attackMode + 6) % 12]) {
        const angle = index * TAU / 12;
        fxLine(e.pos.clone().setY(0.15), e.pos.clone().add(new THREE.Vector3(Math.cos(angle) * 5, 0.15, Math.sin(angle) * 5)), 0xa5ffcc, 0.55, 0);
      }
    }
    if (e.state === 'aim') {
      e.stateT -= dt;
      if (e.stateT <= 0) {
        if (e.variant === 'en_prism' || e.variant === 'en_turret' && e.attackMode % 3 === 0) fireRing(e);
        else if (e.variant === 'en_turret' && e.attackMode % 3 === 1) {
          const base = Math.atan2(dx, dz);
          for (let n = -3; n <= 3; n++) spawnEnemyBullet(e.pos.clone().setY(1.2), new THREE.Vector3(Math.sin(base + n * 0.18), 0, Math.cos(base + n * 0.18)), { damage: e.damage, speed: 10, color: EL[e.el].color, ownerId: e.id });
        } else if (e.variant === 'en_turret') fireAtPlayer(e, { homing: 1.3, speed: 9 });
        else for (let n = 0; n < 3; n++) deferredShots.push({ enemy: e, t: n * 0.11, fire: () => { if (e.paralyzeT <= 0 && dist2(e.pos.x, e.pos.z, P.pos.x, P.pos.z) > 2.8) fireAtPlayer(e, { speed: 11, damage: e.damage * 0.55 }); } });
        e.attackMode++; e.actionCount++; e.state = 'idle'; e.attackT = e.cfg.cooldown || 2.4;
      }
    }
  } else if (e.threat === 'summoner') {
    const sign = distance < 10 ? -1 : distance > 16 ? 0.5 : 0;
    e.pos.x += dx / distance * speed * sign * dt; e.pos.z += dz / distance * speed * sign * dt;
    if (e.attackT <= 0) {
      if (e.variant === 'en_shaman') {
        for (const other of enemies) if (other !== e && other.alive && dist2(e.pos.x, e.pos.z, other.pos.x, other.pos.z) < 9) {
          other.shield = Math.min(other.maxHp * 0.6, (other.shield || 0) + other.maxHp * 0.3); fxShock(other.pos, EL.wood.color, other.radius * 1.5, 0.5);
        }
        summonChild(e, 'en_boar', 1, 30);
      } else summonChild(e, 'en_slime', e.variant === 'en_hive' ? 1 : 2, 12);
      e.attackT = (e.cfg.cooldown || 4) * (e.variant === 'en_hive' && e.hp < e.maxHp * 0.5 ? 0.5 : 1);
      e.actionCount++; fxRise(e.pos, EL.wood.color, 8);
    }
  } else if (e.threat === 'trapper') {
    if (e.variant === 'en_hedge' || distance > 9) { e.pos.x += dx / distance * speed * dt; e.pos.z += dz / distance * speed * dt; }
    if (e.variant === 'en_hedge' && e.trailT <= 0) {
      e.trailT = 0.9; addEnemyZone(e, e.pos.clone(), 0.8, e.damage, 0.5, 5); e.actionCount++;
    } else if (e.attackT <= 0 && e.variant !== 'en_hedge') {
      if (e.variant === 'en_mine') {
        const angle = rand(TAU), radius = rand(5, 24);
        addEnemyZone(e, new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius), 1.4, e.damage, 0.8, 10, { mine: true, knockback: 3 });
      } else addEnemyZone(e, P.pos.clone(), 2, e.damage, 0.9, 0.25, { knockback: 2 });
      e.attackT = e.cfg.cooldown || 2.8; e.actionCount++;
    }
  } else if (e.threat === 'reflector') {
    e.pos.x += dx / distance * speed * dt; e.pos.z += dz / distance * speed * dt;
    if (e.variant === 'en_shell') {
      const marker = enemyMarker(e, 'sphere'); marker.position.copy(e.pos).setY(0.8); marker.scale.setScalar(e.radius * 1.4); marker.visible = e.age % 5 < 3;
    }
    if (e.variant === 'en_prismlord') {
      e.weakFace = Math.floor(e.age / 4) * Math.PI / 3;
      const marker = enemyMarker(e, 'sphere'); marker.scale.setScalar(0.27);
      marker.position.set(e.pos.x + Math.sin(e.weakFace) * (e.radius + 0.3), 0.6, e.pos.z + Math.cos(e.weakFace) * (e.radius + 0.3));
      marker.material.color.setHex(0xffef8a);
    }
    if (e.boss && e.bossArea === 4) {
      const marker = enemyMarker(e, 'sphere'); marker.position.copy(e.pos).setY(1); marker.scale.setScalar(e.radius * 1.4); marker.visible = e.wardShield > 0;
    }
    if (distance < e.radius + 0.7) { const hit = damagePlayer(e.damage, { attackerId: e.id }); if (hit > 0) floatDamage(P.pos, Math.round(hit), 'hurt', false); }
  }
}
function updateBoss(e, dt) {
  if (e.paralyzeT > 0 || e.hp <= 0) return;
  if (e.boss === 'final') {
    const nextPhase = e.hp > e.maxHp * 0.66 ? 1 : e.hp > e.maxHp * 0.33 ? 2 : 3;
    if (nextPhase !== e.combatPhase) {
      e.combatPhase = nextPhase; e.phaseLock = 1.2; e.state = 'idle'; e.attackT = 1.2;
      e.threat = nextPhase === 2 ? 'barrage' : 'charger';
      e.el = ['fire', 'thunder', 'earth'][nextPhase - 1];
      fxShock(e.pos, EL[e.el].color, 10, 1.2); showEncounterHint(e);
      audio.play('boss.warning', { bossAttackId: `${e.id}:phase:${nextPhase}` });
    }
  }
  if (e.phaseLock > 0) return;
  e.bossT -= dt;
  if (e.bossT > 0) return;
  e.bossT = e.boss === 'final' ? 3 : 4.5;
  const phase = e.combatPhase;
  if (e.boss === 'final' && phase === 3 || e.boss !== 'final' && [1, 3, 4].includes(e.bossArea)) {
    audio.play('boss.warning', { bossAttackId: `${e.id}:ability:${e.actionCount}` });
  }
  if (e.boss === 'final') {
    if (phase === 1) {
      const direction = P.pos.clone().sub(e.pos).normalize();
      e.pos.add(new THREE.Vector3(-direction.z, 0, direction.x).multiplyScalar(2));
      fxGroundRing(e.pos, EL.fire.color, 4, 0.8);
    }
    if (phase >= 2) { fireRing(e, 12, 2); summonChild(e, 'en_slime', 2, 18); }
    if (phase === 3) {
      addEnemyZone(e, P.pos.clone(), 2.5, e.damage * 0.7, 1.2, 0.5);
      fireAtPlayer(e, { speed: 9, homing: 1.2 });
    }
  } else if (e.bossArea === 1) {
    addEnemyZone(e, P.pos.clone(), 2.5, e.damage * 0.6, 1.1, 3);
  } else if (e.bossArea === 2) {
    const base = Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
    for (let n = -2; n <= 2; n++) spawnEnemyBullet(e.pos.clone().setY(1), new THREE.Vector3(Math.sin(base+n*.2),0,Math.cos(base+n*.2)), { damage:e.damage*.6,speed:11,color:EL.wind.color,ownerId:e.id });
  } else if (e.bossArea === 3) {
    fireRing(e); addEnemyZone(e, P.pos.clone(), 2.5, e.damage * 0.8, 1.25, 0.3);
  } else if (e.bossArea === 4) {
    for (let n = -1; n <= 1; n++) addEnemyZone(e, P.pos.clone().add(new THREE.Vector3(n*4.5,0,0)), 2, e.damage*.6, 1.2, 2);
  } else if (e.bossArea === 5) summonChild(e, 'en_boar', 2, 35);
  e.actionCount++;
}
function updateEnemies(dt) {
  const time = G.time;

  for (const e of enemies) {
    if (!e.alive) {
      e.deadT += dt;
      const k = clamp(e.deadT / 0.45, 0, 1);
      e.mesh.scale.setScalar(1 - k);
      e.mesh.rotation.y += dt * 8;
      e.mesh.position.y = -k * 0.8;
      // 死亡动画播完后从场景移除，否则 mesh 永久堆积导致帧率下降
      if (e.deadT >= 0.5 && !e.removed) {
        e.removed = true;
        releaseRuntimeEnemy(e);
      }
      continue;
    }

    e.age += dt;
    if (e.boss) updateBoss(e, dt);
    if (e.boss && e.alive) e.mesh.scale.setScalar(1);
    if (e.spawned > 0) {
      e.spawned -= dt;
      const k = 1 - clamp(e.spawned / 0.35, 0, 1);
      e.mesh.scale.setScalar(k * 1.05);
    }

    for (const control of e.controls || []) {
      control.remaining -= dt;
      if (control.remaining <= 0) detonateResidual(control.expiry, e.pos);
    }
    e.controls = (e.controls || []).filter(c => c.remaining > 0); refreshControls(e);
    if (e.vulnerability) { e.vulnerability.remaining -= dt; if (e.vulnerability.remaining <= 0) e.vulnerability = null; }
    if (e.hitFlash > 0) e.hitFlash -= dt;

    // 灼烧
    if (e.burn.length) {
      for (let i = e.burn.length - 1; i >= 0; i--) {
        const b = e.burn[i];
        b.t -= dt; b.tick += dt;
        if (b.tick >= 0.4) {
          b.tick = 0;
          dealEnemyDamage(e, b.dps * (b.stacks || 1) * 0.4);
          floatDamage(e.pos, Math.round(b.dps * (b.stacks || 1) * 0.4), 'fire', false, 0.65);
        }
        if (b.t <= 0) { detonateResidual(b.expiry && { ...b.expiry, damage: b.expiry.damage * (b.stacks || 1) }, e.pos); e.burn.splice(i, 1); }
      }
    }

    if (e.hp <= 0) { killEnemy(e); continue; }
    const oldX = e.pos.x, oldZ = e.pos.z;
    const dxp = P.pos.x - e.pos.x, dzp = P.pos.z - e.pos.z;
    const distP = Math.hypot(dxp, dzp) || 1;
    // +Z model front matches the reflector directional block test.
    const faceX = e.state === 'charge' ? e.chargeDir.x : dxp;
    const faceZ = e.state === 'charge' ? e.chargeDir.z : dzp;
    const targetYaw = Math.atan2(faceX, faceZ);
    if (e.threat === 'reflector') {
      const delta = ((targetYaw - e.mesh.rotation.y + Math.PI) % TAU + TAU) % TAU - Math.PI;
      e.mesh.rotation.y += clamp(delta, -dt * 1.4, dt * 1.4);
    } else e.mesh.rotation.y = targetYaw;

    const canMove = e.paralyzeT <= 0;
    const spd = e.speed * (canMove ? 1 : 0) * e.slowMul;

    if(duel && e.variant==='en_warden')duel.caster(e,dt,dxp,dzp,distP,canMove,spd);
    else updateEnemyAI(e, dt, dxp, dzp, distP, canMove, spd);
    const intendedX = e.pos.x - oldX, intendedZ = e.pos.z - oldZ;
    const hitCover = resolveTerrainCollision(e.pos, e.radius);
    // Walk tangentially around cover instead of indefinitely pushing against it.
    // Charges keep their existing impact behavior in updateEnemyAI.
    if (hitCover && canMove && e.state !== 'charge' && Math.hypot(intendedX, intendedZ) > 0.0001) {
      e._avoidTime = (e._avoidTime || 0) - dt;
      if (e._avoidTime <= 0) {
        const cross = intendedX * dzp - intendedZ * dxp;
        e._avoidSide = Math.abs(cross) > 0.01 ? Math.sign(cross) : (e.id % 2 ? 1 : -1);
        e._avoidTime = 1.2;
      }
      const length = Math.hypot(intendedX, intendedZ);
      e.pos.x += -intendedZ / length * spd * dt * e._avoidSide;
      e.pos.z += intendedX / length * spd * dt * e._avoidSide;
      resolveTerrainCollision(e.pos, e.radius);
    }

    constrainArena(e.pos, Math.max(1, e.radius));

    // 死亡
    e.mesh.position.set(e.pos.x, 0, e.pos.z);
    if (e.elementMarker) { e.elementMarker.position.set(e.pos.x, 0.06, e.pos.z); e.elementMarker.material.color.setHex(EL[e.el].color); }
    animateEnemy(e.mesh, dt, { time, speed: Math.hypot(e.pos.x - oldX, e.pos.z - oldZ) / Math.max(dt, 0.001),
      hitFlash: e.hitFlash, state: e.state, paralyzed: !canMove });

    if (e.hp <= 0 && e.alive) killEnemy(e);
  }

  // 清理已完全移除的敌人
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (enemies[i].removed) enemies.splice(i, 1);
  }

  // 敌人间分离
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j];
      if (!b.alive) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const d = Math.hypot(dx, dz);
      const minD = a.radius + b.radius;
      if (d < minD && d > 0.001) {
        const push = (minD - d) * 0.5;
        const nx = dx / d, nz = dz / d;
        a.pos.x -= nx * push; a.pos.z -= nz * push;
        b.pos.x += nx * push; b.pos.z += nz * push;
      }
    }
  }
  // Pair separation must not push an enemy through a wall or out of bounds.
  for (const e of enemies) if (e.alive) {
    resolveTerrainCollision(e.pos, e.radius);
    constrainArena(e.pos, Math.max(1, e.radius));
  }
}

function killEnemy(e) {
  if (!e.alive) return;
  e.alive = false;
  if (e.arrow) { disposeObject(e.arrow); e.arrow = null; }
  if (e.marker) e.marker.visible = false;
  if (e.elementMarker) e.elementMarker.visible = false;
  e.deadT = 0;
  const col = e.cfg.color;
  fxBurst(new THREE.Vector3(e.pos.x, e.radius, e.pos.z), col, 18, 10, 0.16, 0.6);
  fxShock(new THREE.Vector3(e.pos.x, 0.1, e.pos.z), col, e.radius * 2.6, 0.45);
  fxRise(new THREE.Vector3(e.pos.x, 0.2, e.pos.z), 0xffd35c, 6);
  P.stats.kills++;
  addCombo();
  shake(0.16);
  if (phase === 'combat' && sampleSettings.stressCount === null) addXp(e.cfg.xp);
}

// ============================================================
// 波次
// ============================================================
const FIRST_LEVEL_XP = 20;
const G = {
  running: false, over: false, time: 0,
  wave: 0, totalWaves: 3, waveEnemies: [], spawnT: 0,
  combo: 0, comboT: 0, maxCombo: 0,
  shakeAmt: 0, shakeT: 0,
  xp: 0, lv: 1, xpNext: FIRST_LEVEL_XP,
  subUnlocked: [], subSwitchCd: 0, subSwitchMax: 12
};

function shake(a) { G.shakeAmt = Math.max(G.shakeAmt, a); G.shakeT = 0.35; }

function addCombo() {
  G.combo++; G.comboT = 2.6;
  G.maxCombo = Math.max(G.maxCombo, G.combo);
  const el = document.getElementById('combo');
  if (G.combo >= 3) {
    el.classList.add('on');
    el.innerHTML = `<b>${G.combo}</b>`;
  }
}

function addXp(n) {
  G.xp += n * (1 + (progression?.mods.xpGain || 0));
  while (G.xp >= G.xpNext) {
    G.xp -= G.xpNext;
    G.lv++;
    progression = advancePlayerLevel(progression, G.lv);
    updateSlotUI();
    G.xpNext = Math.round(30 * Math.pow(1.24, G.lv - 1));
    pendingLevels++;
  }
}

function setSub(el) {
  P.subEl = el;
  applyElementColors(P.mainEl, P.subEl);
  updateSlotUI();
}

function setMain(el) {
  P.mainEl = el;
  applyElementColors(P.mainEl, P.subEl);
  updateSlotUI();
}

// ============================================================
// 波次生成
// ============================================================
// 五区域 × 3 波（原型版，完整设计是 18 波）
// Runtime campaign: eighteen source-style waves plus the missing fifth guardian.
// This playable adaptation is not a claim of exact AB05 scheduling/balance.
const WAVES = [];
for (const area of ENCOUNTER_SOURCE.areas) {
  const ordinary = area.waves.filter(w => w.type !== 'guardian' && w.type !== 'boss');
  for (const wave of ordinary) WAVES.push({ area: area.areaId, kind: 'normal', eliteWave: wave.type === 'elite',
    count: wave.total, groups: wave.enemies, interval: 0.45, duration: area.durationSec / ordinary.length,
    threats: wave.enemies.map(g => g.threat) });
  WAVES.push({ area: area.areaId, kind: 'guardian', count: 1, groups: [], threats: ['boss'], interval: 1 });
}
WAVES.push({ area: 5, kind: 'final', count: 1, groups: [], threats: ['boss'], interval: 1 });
let encounterSerial = 0;
function encounterQueue(def, reinforcement = false) {
  if (def.kind !== 'normal') return [{ variant: def.kind === 'final' ? 'en_boss_five' : 'en_boss_guardian' }];
  const queue = [];
  const groups = reinforcement ? def.groups.map(g => ({ ...g, count: 4 })) : def.groups;
  for (const group of groups) {
    const pool = ENEMY_SOURCE.filter(e => e.threat === group.threat && e.tier === group.tier);
    for (let i = 0; i < group.count; i++) {
      let source = pool[(encounterSerial++) % pool.length];
      // The AB05 file is a sample: timed late-area reinforcements rotate all six elite families.
      if (reinforcement && def.area >= 3 && i === 0) {
        const elites = ENEMY_SOURCE.filter(e => e.tier === 'elite'); source = elites[(encounterSerial++) % elites.length];
      }
      queue.push({ variant: source.id, element: group.element || source.element });
    }
  }
  // Interleave threat groups so a queue never serves a long single-family block.
  for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(rand(i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
  return queue;
}

let currentArea = null;
function resetTerrainState() {
  P.terrainSlow = 0;
  for (const h of currentArea?.hazards || []) {
    h._clock = -2 - (h.phase || 0); h._tick = 0; h.state = 'idle';
    currentArea.setHazardState?.(h.id, 'idle');
  }
}
function resolveTerrainCollision(pos, radius = 0.55, projectile = false) {
  let collided = false;
  for (const c of currentArea?.colliders || []) {
    if (projectile ? !c.blocksProjectiles : !c.blocksMovement) continue;
    if (c.width && c.depth) {
      const nearestX = clamp(pos.x, c.x - c.width / 2, c.x + c.width / 2);
      const nearestZ = clamp(pos.z, c.z - c.depth / 2, c.z + c.depth / 2);
      const dx = pos.x - nearestX, dz = pos.z - nearestZ, length = Math.hypot(dx, dz);
      if (length < radius) {
        collided = true;
        if (length > 0.001) { pos.x += dx / length * (radius - length); pos.z += dz / length * (radius - length); }
        else {
          const axisX = (c.width / 2 + radius) - Math.abs(pos.x - c.x);
          const axisZ = (c.depth / 2 + radius) - Math.abs(pos.z - c.z);
          if (axisX < axisZ) pos.x += Math.sign(pos.x - c.x || 1) * axisX;
          else pos.z += Math.sign(pos.z - c.z || 1) * axisZ;
        }
      }
    } else {
      const dx = pos.x - c.x, dz = pos.z - c.z, length = Math.hypot(dx, dz), minimum = radius + (c.radius || 1);
      if (length < minimum) {
        collided = true;
        const nx = length > 0.001 ? dx / length : 1, nz = length > 0.001 ? dz / length : 0;
        pos.x = c.x + nx * minimum; pos.z = c.z + nz * minimum;
      }
    }
  }
  return collided;
}
function resolveTerrainSwept(from, to, radius, projectile = false) {
  const distance = from.distanceTo(to), steps = Math.min(128, Math.max(1, Math.ceil(distance / Math.max(0.12, Math.min(radius, 0.35)))));
  const sample = new THREE.Vector3();
  for (let i = 1; i <= steps; i++) {
    sample.lerpVectors(from, to, i / steps);
    if (resolveTerrainCollision(sample, radius, projectile)) { to.copy(sample); return true; }
  }
  return false;
}
function updateTerrain(dt) {
  P.terrainSlow = 0;
  for (const h of currentArea?.hazards || []) {
    h._clock = (h._clock ?? -2) + dt;
    const warning = Math.max(0.5, h.telegraph || 1), duration = h.duration || 2;
    const cycle = warning + duration + (h.cooldown || 6);
    const local = h._clock < 0 ? -1 : h._clock % cycle;
    const next = local < 0 || local >= warning + duration ? 'idle' : local < warning ? 'warning' : 'active';
    const previous = h.state;
    h.state = next; currentArea.setHazardState?.(h.id, next);
    if (previous !== 'active' && next === 'active') h._tick = 0;
    if (next !== 'active') continue;
    h._tick = Math.max(0, (h._tick || 0) - dt);
    const inside = dist2(P.pos.x, P.pos.z, h.x, h.z) < h.radius + 0.35;
    if (inside) P.terrainSlow = Math.max(P.terrainSlow, clamp(h.slow || 0, 0, 0.75));
    if (h._tick <= 0) {
      h._tick = h.tickInterval || 0.5;
      if (inside && h.damage > 0) {
        const dealt = damagePlayer(h.damage);
        if (dealt > 0) { floatDamage(P.pos, Math.round(dealt), 'hurt', false); shake(0.15); }
      }
    }
  }
}
function showEncounterHint(enemy) {
  let hint = document.getElementById('encounterHint');
  if (!hint) {
    hint = document.createElement('div'); hint.id = 'encounterHint';
    hint.style.cssText = 'position:fixed;top:110px;left:50%;transform:translateX(-50%);padding:12px 20px;background:#263341ed;color:white;border-radius:14px;z-index:14;pointer-events:none;text-align:center;max-width:70vw';
    document.body.append(hint);
  }
  const tips = ['焚岩巨兽：侧移避冲锋，远离熔岩圈', '风神鹰：反向走位，躲开扇形风刃', '雷轮巨像：穿过环弹缺口，离开落雷警戒圈', '深渊之主：主位或辅位用土系破盾', '万木母树：优先攻击本体，及时清理护卫'];
  hint.textContent = enemy.boss === 'final' ? `五行聚合体 · 第${enemy.combatPhase}阶段：${['侧移避冲锋', '穿弹幕，清幼体', '混合威胁，注意脚下'][enemy.combatPhase - 1]}` : tips[enemy.bossArea - 1];
  G.hintUntil = G.time + 5;
  hint.classList.remove('hidden');
}

function ensureArea(areaId) {
  if (currentArea && currentArea.def.id === areaId) return;
  currentArea = buildArea(scene, areaId, currentArea);
  document.getElementById('regionName').textContent=currentArea.def.name;
  document.body.classList.toggle('painted-meadow',meadowEnabled && areaId === 1);
  resetTerrainState();
}

function startWave(w) {
  G.wave = w;
  const def = WAVES[w - 1];
  if (!def) { win(); return; }
  if (G.area !== def.area) {
    captureVitals(); progression = advanceArea(progression, G.area);
    clearSubResiduals(); deferredShots.length = 0; mainSalvos.length = 0;
    for (const list of [projectiles, enemyBullets, zones, hostileZones, barriers]) { for (const item of list) disposeObject(item.mesh); list.length = 0; }
    G.area = def.area; syncProgression();
  }
  ensureArea(def.area);
  if (def.kind === 'final') {
    captureVitals(); progression = advanceArea(progression, 5); syncProgression();
  }
  G.waveEnemies = encounterQueue(def);
  G.spawnT = 0;
  G.waveStarted = G.time;
  G.waveEnds = G.time + (def.duration || 0);
  document.getElementById('waveText').textContent = `${def.kind === 'final' ? '终局：元素吞噬者' : def.kind === 'guardian' ? '守护者' : '第 ' + w + ' / ' + WAVES.length + ' 波'}`;
}

function updateSpawns(dt) {
  if (sampleSettings.stressCount !== null) return;
  if (!G.waveEnemies.length) return;
  G.spawnT -= dt;
  if (G.spawnT > 0) return;
  const def = WAVES[G.wave - 1];
  G.spawnT = def.interval;

  const encounter = G.waveEnemies.shift();
  if (!encounter) return;
  const position = new THREE.Vector3();
  const spawnRadius = ENEMY_DEFS[encounter.variant].radius;
  // Try several positions before falling back to a collision-resolved point.
  for (let attempt = 0; attempt < 24; attempt++) {
    const angle = rand(TAU), distance = rand(16, 24);
    position.set(P.pos.x + Math.cos(angle) * distance, 0, P.pos.z + Math.sin(angle) * distance);
    constrainArena(position, Math.max(3, spawnRadius));
    const candidate = position.clone();
    const blocked = resolveTerrainCollision(candidate, spawnRadius);
    const unsafe = (currentArea?.hazards || []).some(h => dist2(position.x, position.z, h.x, h.z) < h.radius + spawnRadius);
    if (!blocked && !unsafe && dist2(position.x, position.z, P.pos.x, P.pos.z) >= 10) break;
    if (attempt === 23) position.copy(candidate);
  }
  const template = def.kind === 'guardian' ? 1 + Math.floor(rand(5)) : 1;
  const enemy = spawnEnemy(encounter.variant, position, def.kind === 'guardian' ? ['fire','wind','thunder','water','wood'][template-1] : encounter.element, { template });
  const scale = 1 + (def.area - 1) * (enemy.boss ? 0.22 : 0.2);
  enemy.hp = enemy.maxHp = enemy.cfg.hp * scale;
  enemy.damage = enemy.cfg.damage * (1 + (def.area - 1) * 0.1);
  if (enemy.boss) {
    enemy.wardShield = template === 4 && enemy.boss !== 'final' ? enemy.maxHp * 0.3 : 0;
    fxGroundRing(enemy.pos, EL[enemy.el].color, 5, 2);
    showEncounterHint(enemy);
  }

}

function checkWaveClear(dt) {
  if (G.over || !P.alive) return;
  const alive = enemies.filter(e => e.alive).length;
  const def = WAVES[G.wave - 1];
  if (def?.kind === 'normal' && G.time < G.waveEnds) {
    if (!G.waveEnemies.length && alive < 8) {
      G.waveEnemies = encounterQueue(def, true).slice(0, Math.min(8, 28 - alive));
    }
    return;
  }
  if (!G.waveEnemies.length && alive === 0 && G.wave > 0 && G.wave <= WAVES.length) {
    if (G.waveTimer === undefined) G.waveTimer = 1.8;
    G.waveTimer -= dt;
    if (G.waveTimer <= 0) {
      G.waveTimer = undefined;
      if (G.wave >= WAVES.length) win();
      else {
        startWave(G.wave + 1);
        P.hp = Math.min(P.maxHp, P.hp + 12);
        fxRise(new THREE.Vector3(P.pos.x, 0.3, P.pos.z), 0x7dffa8, 14);
      }
    }
  } else {
    G.waveTimer = undefined;
  }
}

function win() {
  if (G.over) return;
  if(!duel){captureVitals(); progression = advanceArea(progression, 5);
    progression = defeatFinalBoss(progression); syncProgression();}
  phase = 'over'; G.over = true; G.running = false;
  showOver(true);
  audio.play('run.victory');
}

function lose() {
  if (G.over) return;
  phase = 'over'; G.over = true; G.running = false;
  showOver(false);
  audio.play('run.defeat');
}

function showOver(win_) {
  document.getElementById('over').classList.remove('hidden');
  document.getElementById('overTitle').textContent = win_ ? (duel?'灰烬卫士已败':'元素重燃 · 通关') : (duel?.result()==='timeout'?'试炼时间已到':'被击败');
  if(duel)document.getElementById('btnRestart').focus();
  document.getElementById('overStats').innerHTML = `
    <div>存活 <b>${Math.floor(P.stats.time)}s</b></div>
    <div>击杀 <b>${P.stats.kills}</b></div>
    <div>造成伤害 <b>${Math.round(P.stats.damage)}</b></div>
    <div>最高连击 <b>${G.maxCombo}</b></div>
    <div>等级 <b>Lv${G.lv}</b></div>`;
}

// ============================================================
// UI
// ============================================================
function floatDamage(pos, amount, el, crit, scale = 1) {
  if (floats.length >= 60) return;
  if (amount <= 0) return;
  const node = document.createElement('div');
  node.className = 'dmg ' + (crit ? 'crit' : el);
  node.textContent = el === 'hurt' ? '-' + amount : amount;
  document.getElementById('floats').appendChild(node);
  const v = new THREE.Vector3(pos.x, 1.6, pos.z);
  floats.push({ node, world: v, t: 0, dur: 0.85, scale, vx: rand(-24, 24), vy: rand(-110, -70) });
}

function floatHeal(pos, amount) {
  if (amount <= 0) return;
  const node = document.createElement('div');
  node.className = 'dmg heal';
  node.textContent = '+' + amount;
  document.getElementById('floats').appendChild(node);
  floats.push({ node, world: new THREE.Vector3(pos.x, 1.6, pos.z), t: 0, dur: 0.9, scale: 1,
                vx: rand(-20, 20), vy: -90 });
}

const floats = [];
const tmpV = new THREE.Vector3();

function updateFloats(dt) {
  const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    f.t += dt;
    if (f.t >= f.dur) { f.node.remove(); floats.splice(i, 1); continue; }
    tmpV.copy(f.world).project(camera);
    const sx = (tmpV.x * 0.5 + 0.5) * w;
    const sy = (-tmpV.y * 0.5 + 0.5) * h;
    const k = f.t / f.dur;
    const drift = f.vx * f.t;
    const rise = f.vy * f.t * 0.42;
    const pop = k < 0.18 ? 1 + (0.18 - k) * 3 : 1;
    f.node.style.transform = `translate(${sx + drift}px, ${sy + rise}px) translate(-50%,-50%) scale(${pop * f.scale})`;
    f.node.style.opacity = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
  }
}

function updateSlotUI() {
  if (P.mainEl) {
    document.getElementById('mainIcon').textContent = EL[P.mainEl].icon;
    const path = SPECIALIZATIONS[P.mainEl]?.find(item => item.id === progression?.specialization);
    const level = progression?.mainLevel || 1;
    const name = applyMainLevel(P.mainEl, level, EL[P.mainEl].main).name;
    document.getElementById('mainName').textContent = `${name} · Lv${level}`;
    document.getElementById('slotMain').title = path ? `${name} · ${path.name}` : name;
    document.getElementById('slotMain').style.borderColor = EL[P.mainEl].css;
    document.getElementById('slotMain').style.boxShadow = `0 0 18px ${EL[P.mainEl].css}55`;
  }
  if (P.subEl) {
    document.getElementById('subIcon').textContent = EL[P.subEl].icon;
    document.getElementById('subName').textContent = `${EL[P.subEl].sub.name} · Lv${progression?.subLevel || 0}`;
    document.getElementById('slotSub').style.borderColor = EL[P.subEl].css;
    document.getElementById('slotSub').style.boxShadow = `0 0 18px ${EL[P.subEl].css}44`;
  } else {
    document.getElementById('subIcon').textContent = '—';
    document.getElementById('subName').textContent = '2级开启';
    document.getElementById('slotSub').style.borderColor = '';
    document.getElementById('slotSub').style.boxShadow = '';
  }
}

function updateHUD() {
  document.getElementById('hpFill').style.transform = `scaleX(${clamp(P.hp / P.maxHp, 0, 1)})`;
  document.getElementById('hpText').textContent = `${Math.ceil(P.hp)}/${P.maxHp}`;
  document.getElementById('spFill').style.transform = `scaleX(${clamp(P.shield / P.maxShield, 0, 1)})`;
  document.getElementById('spText').textContent = `${Math.ceil(P.shield)}/${P.maxShield}`;
  document.getElementById('xpFill').style.transform = `scaleX(${clamp(G.xp / G.xpNext, 0, 1)})`;
  document.getElementById('lvText').textContent = `Lv${G.lv} · ${Math.floor(G.xp)}/${G.xpNext}`;
  document.getElementById('killText').textContent = `击杀 ${P.stats.kills}`;
  document.getElementById('timeText').textContent = fmt(G.time);
  const def = WAVES[G.wave - 1];
  const boss = enemies.find(e => e.alive && e.boss);
  if (boss) document.getElementById('waveText').textContent = `${boss.cfg.name}${boss.boss === 'final' ? ' · 第' + boss.combatPhase + '阶段' : ''} ${Math.ceil(boss.hp)}/${Math.ceil(boss.maxHp)}`;
  else if (def?.kind === 'normal') document.getElementById('waveText').textContent = `第${G.wave}/${WAVES.length}波 · 增援 ${Math.max(0, Math.ceil(G.waveEnds - G.time))}秒`;
  duel?.hud();
  const switchText = document.getElementById('cdSwitchText');
  if (switchText) switchText.textContent = !G.subUnlocked.length ? '2级开启' : G.subSwitchCd > 0 ? `${Math.ceil(G.subSwitchCd)}秒` : '选择辅位';
  const switchLocked = !G.subUnlocked.length || G.subSwitchCd > 0;
  document.getElementById('skSwitch').setAttribute('aria-disabled', String(switchLocked));
  document.getElementById('skSwitch').style.opacity = switchLocked ? '0.65' : '1';
  document.getElementById('skSwitch').style.filter = switchLocked ? 'grayscale(1)' : 'none';
  document.getElementById('cdDash').style.height = `${clamp(P.dashCd / P.dashMax, 0, 1) * 100}%`;
  document.getElementById('cdSwitch').style.height = `${clamp(G.subSwitchCd / G.subSwitchMax, 0, 1) * 100}%`;
}

function fmt(s) {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

// ============================================================
// 输入
// ============================================================
addEventListener('keydown', e => {
  if(duel && phase!=='combat' && e.code.startsWith('Arrow')){
    const panel=[...document.querySelectorAll('.screen:not(.hidden),#prologueOverlay:not(.hidden)')].find(el=>el.getClientRects().length);
    const choices=panel?[...panel.querySelectorAll('button:not(:disabled),a[href]')].filter(el=>el.getClientRects().length):[];
    if(choices.length){e.preventDefault();const i=choices.indexOf(document.activeElement),back=['ArrowLeft','ArrowUp'].includes(e.code);choices[(i+(back?-1:1)+choices.length)%choices.length].focus();}
    return;
  }
  if (['Space', 'Enter'].includes(e.code) && e.target.closest?.('button,input,select,textarea') && !(duel&&phase==='combat')) return;
  if (phase === 'combat' || phase === 'prologue') {keys[e.code] = true;if(duel && e.code.startsWith('Arrow'))e.preventDefault();}
  if (duel && phase==='combat' && !e.repeat) duel.queue(e.code);
  if (e.code === 'Space' && (phase === 'combat' || phase === 'prologue')) { e.preventDefault(); if (G.running && !e.repeat){if(duel)duel.retreat(input.moveVec);else dashPlayer();} }
  if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { e.preventDefault(); if (phase === 'combat' || phase === 'prologue') pauseRun(); else if (phase === 'pause' || phase === 'switch') resumeRun(); }
  if (e.code === 'KeyQ' && !e.repeat && !duel) { e.preventDefault(); if (G.running) trySwitchSub(); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { audio.cancelCombat(); for (const k in keys) keys[k] = false; if (phase === 'combat' || phase === 'prologue') pauseRun(); });

let mouseScreen = { x: innerWidth / 2, y: innerHeight / 2 };
addEventListener('mousemove', e => {
  mouseScreen.x = e.clientX; mouseScreen.y = e.clientY;
  input.mouse.x = (e.clientX / innerWidth) * 2 - 1;
  input.mouse.y = -(e.clientY / innerHeight) * 2 + 1;
  const r = document.getElementById('reticle');
  r.style.left = e.clientX + 'px';
  r.style.top = e.clientY + 'px';
});
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

function clearSubResiduals() {
  combatRuntime.lastSubTarget = null; combatRuntime.subStreak = 0;
  combatRuntime.subCount = 0; combatRuntime.subCredit = 0; combatRuntime.subElement = null;
  for (const stat of ['vineAutoGrow', 'earthRingOnInterval', 'fireSeaOnInterval', 'windRingOnInterval']) delete combatRuntime.timers[stat];
  for (const e of enemies) {
    e.burn = e.burn.filter(b => b.source === 'main');
    e.controls = (e.controls || []).filter(c => c.source !== 'sub' && c.source !== 'fusion'); refreshControls(e);
  }
  for (let i = zones.length - 1; i >= 0; i--) if (zones[i].source !== 'main') { disposeObject(zones[i].mesh); zones.splice(i, 1); }
  const currentSpell = spellStats();
  for (const cast of mainSalvos) { cast.subEl = null; if (cast.element === P.mainEl) cast.cfg = { ...currentSpell }; }
  for (const z of zones) if (z.lightningNode && !Number.isFinite(z.nodeBounce)) z.nodeBounce = currentSpell.bounce || 0;
  for (const p of projectiles) {
    p.subEl = null;
    if (p.origin === 'sub' || p.origin === 'fusion') { p.expiry = null; p.alive = false; }
    if (p.origin === 'main-form' && !Number.isFinite(p.bounce)) p.bounce = currentSpell.bounce || 0;
    if (p.evolutionElement) {
      if (!Number.isFinite(p.pierce)) p.pierce = currentSpell.pierce || 0;
      if (!Number.isFinite(p.returnPierce)) p.returnPierce = currentSpell.pierce || 0;
      if (!Number.isFinite(p.bounce)) p.bounce = currentSpell.bounce || 0;
      if (p.waveWidth && currentSpell.waveWidth) {
        p.waveWidth = currentSpell.waveWidth; p.waveDepth = currentSpell.waveDepth;
        // The wave illustration reads its live width on the next projectile update.
      }
      p.radius = currentSpell.radius; p.evolutionElement = null;
    }
  }
  P.shield = 0;
}
function trySwitchSub() {
  if (phase !== 'combat' || !progression?.unlockedSubs.length || progression.switchCooldown > 0) return;
  const row = document.getElementById('runSwitchRow'); row.replaceChildren();
  for (const element of ORDER) {
    const check = canSwitchSub(progression, element);
    const button = document.createElement('button'); button.className = 'pick';
    button.dataset.element = element; button.disabled = !check.ok;
    button.textContent = EL[element].icon + ' ' + EL[element].name + (progression.unlockedSubs.includes(element) ? element === P.subEl ? ' · 已装备' : ' · 选择' : ' · 未解锁');
    row.append(button);
  }
  pauseRun('switch');
}
document.addEventListener('click', event => {
  const specialization = event.target.closest('[data-specialization]');
  if (specialization && phase === 'choices') {
    captureVitals(); progression = chooseSpecialization(progression, specialization.dataset.specialization);
    syncProgression(); audio.play('ui.confirm');
    if (pendingLevels) offerUpgrade(); else resumeRun();
  }
  const offer = event.target.closest('[data-offer]');
  if (offer && phase === 'choices') {
    const chosen = progression.offers.find(card => card.id === offer.dataset.offer);
    if (!chosen || Number(offer.dataset.serial) !== progression.offerSerial) return;
    const firstSub = chosen.type === 'sub_element' && !progression.unlockedSubs.length;
    captureVitals(); progression = applyOffer(progression, chosen.id, Number(offer.dataset.serial));
    if (firstSub) {
      progression = switchSub(progression, chosen.element);
      applyElementColors(P.mainEl, chosen.element);
    }
    pendingLevels--; syncProgression();
    audio.play('ui.confirm');
    if (pendingLevels) offerUpgrade(); else resumeRun();
  }
  const sub = event.target.closest('[data-element]');
  if (sub && phase === 'switch' && canSwitchSub(progression, sub.dataset.element).ok) {
    captureVitals(); progression = switchSub(progression, sub.dataset.element);
    clearSubResiduals(); progression.shield = 0; syncProgression(); resumeRun();
    audio.play('ui.confirm');
    fxShock(new THREE.Vector3(P.pos.x, 0.1, P.pos.z), EL[P.subEl].color, 3, 0.5);
  }
  if (event.target.closest('#runResume') && phase === 'pause') { resumeRun(); audio.play('ui.confirm'); }
  if (event.target.closest('#runSwitchClose') && phase === 'switch') { resumeRun(); audio.play('ui.confirm'); }
  if (event.target.closest('#btnPause') && phase === 'combat') { pauseRun(); audio.play('ui.confirm'); }
  if (event.target.closest('#runRestart')) { if(duel){location.reload();return;} hideRunPanels(); startRun(); audio.play('ui.confirm'); }
  if (event.target.closest('[data-audio-toggle]')) { audio.setMuted(!audio.getState().muted); audio.play('ui.confirm'); }
});
function syncAudioControls() {
  const state = audio.getState();
  for (const button of document.querySelectorAll('[data-audio-toggle]')) {
    button.textContent = state.muted ? '♫ 音效：关' : '♫ 音效：开';
    button.setAttribute('aria-pressed', String(state.muted));
    button.setAttribute('aria-label', state.muted ? '开启音效' : '关闭音效');
    button.title = state.muted ? '开启音效' : '关闭音效';
  }
  for (const input of document.querySelectorAll('[data-audio-volume]')) input.value = state.volume;
}
document.addEventListener('pointerdown', () => { void audio.unlock(); }, { capture: true });
document.addEventListener('keydown', e => { if (!e.repeat) void audio.unlock(); }, { capture: true });
document.addEventListener('arcane-audio-change', syncAudioControls);
document.addEventListener('input', e => { if (e.target.matches('[data-audio-volume]')) audio.setVolume(Number(e.target.value)); });

const CAM = { target: new THREE.Vector3(), curLook: new THREE.Vector3(0, 0.8, 0) };
function updateCamera(dt) {
  CAM.target.lerp(P.pos, 1 - Math.exp(-6 * dt));
  const crowdView = sampleSettings.stressCount >= 100 ? 1.45 : 1;
  const target = new THREE.Vector3(CAM.target.x, 14 * crowdView, CAM.target.z + 12.5 * crowdView);
  if (G.shakeT > 0) {
    G.shakeT -= dt;
    target.x += rand(-1, 1) * G.shakeAmt * G.shakeT;
    target.z += rand(-1, 1) * G.shakeAmt * G.shakeT;
  }
  camera.position.lerp(target, 1 - Math.exp(-9 * dt));
  CAM.curLook.lerp(new THREE.Vector3(CAM.target.x, 0.8, CAM.target.z), 1 - Math.exp(-7 * dt));
  camera.lookAt(CAM.curLook);
}
let shootTimer = 0;
// A hard resource budget protects extreme card/monster combinations. Lifetimes still own normal cleanup.
function admitProjectile(projectile) {
  if (projectiles.length >= 512) { combatRuntime.budgetDrops++; projectile.alive = false; disposeObject(projectile.mesh); return false; }
  projectiles.push(projectile); return true;
}
function spawnSecondaryProjectile(el, pos, dir, damage, options = {}) {
  const mesh = makeProjMesh(el); mesh.position.copy(pos); scene.add(mesh);
  const projectile = { id: ++projId, el, subEl: null, mesh, pos: pos.clone(), dir,
    damage, speed: 24, radius: 0.25, life: 0.7, maxLife: 0.7, pierce: 0,
    hitIds: new Set(), splash: 0, bounce: 0, homing: 0, alive: true, wobble: 0, fragment: true,
    origin: 'secondary', generation: 1, canTrigger: false, ...options };
  admitProjectile(projectile); return projectile;
}
function emitFragment(el, pos, dir, damage) {
  return spawnSecondaryProjectile(el, pos, dir, damage);
}
function updateCombatPeriods(dt) {
  const mods = combatMods();
  const definitions = [
    ['periodicLightning', 8, 'thunder'], ['tideEveryN', 6, 'water'], ['quakeEveryN', 10, 'earth'],
    ['vineAutoGrow', 4, 'wood'], ['earthRingOnInterval', 6, 'earth'],
    ['fireSeaOnInterval', 3, 'fire'], ['windRingOnInterval', 2.5, 'wind']
  ];
  for (const [stat, period, element] of definitions) {
    if (!mods[stat] || P.mainEl !== element) { delete combatRuntime.timers[stat]; continue; }
    const previous = combatRuntime.timers[stat] ?? period;
    combatRuntime.timers[stat] = previous - dt;
    if (combatRuntime.timers[stat] > 1e-7) continue;
    combatRuntime.timers[stat] = period; // Never catch up several delayed casts in one tick.
    combatRuntime.periodTriggers[stat] = (combatRuntime.periodTriggers[stat] || 0) + 1;
    const cfg = spellStats();
    if (stat === 'periodicLightning') {
      const alive = enemies.filter(e => e.alive && e.hp > 0);
      if (!alive.length) continue;
      const target = alive[Math.floor(rand(alive.length))];
      const damage = cfg.damage * COMBAT_INITIALS.lightningDamageRatio;
      dealEnemyDamage(target, damage, { origin: 'main-periodic', generation: 1, canTrigger: false });
      floatDamage(target.pos, Math.round(damage), 'thunder', false);
      fxLine(target.pos.clone().setY(8), target.pos.clone().setY(0.5), EL.thunder.color, 0.2);
      fxShock(target.pos, EL.thunder.color, 1.2, 0.3);
    } else if (stat === 'tideEveryN') {
      for (let i = 0; i < COMBAT_INITIALS.tideCount; i++) {
        const angle = i * TAU / COMBAT_INITIALS.tideCount;
        spawnSecondaryProjectile('water', P.pos.clone().setY(1), new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)),
          cfg.damage * COMBAT_INITIALS.tideDamageRatio, { origin: 'main-periodic', radius: cfg.radius, speed: cfg.speed,
            life: cfg.range / cfg.speed, maxLife: cfg.range / cfg.speed, pierce: cfg.pierce || 0, slow: cfg.slow, slowDur: cfg.slowDur });
      }
      fxShock(P.pos, EL.water.color, 3.5, 0.45);
    } else if (stat === 'quakeEveryN') {
      for (const enemy of enemies) if (enemy.alive && enemy.hp > 0 && dist2(enemy.pos.x, enemy.pos.z, P.pos.x, P.pos.z) <= COMBAT_INITIALS.quakeRadius) {
        applyControl(enemy, 'main', 'stun', 1, 1.2);
        enemy.state = 'idle'; enemy.attackT = Math.max(enemy.attackT, 1.2);
        if (enemy.arrow) { disposeObject(enemy.arrow); enemy.arrow = null; }
      }
      fxShock(P.pos, EL.earth.color, COMBAT_INITIALS.quakeRadius, 0.6);
    } else if (stat === 'vineAutoGrow') {
      const alive = enemies.filter(e => e.alive && e.hp > 0);
      if (alive.length) {
        const target = alive[Math.floor(rand(alive.length))];
        addZone(target.pos, 'wood', COMBAT_INITIALS.fusionVineRadius, 2.6, COMBAT_INITIALS.fusionVineDps, 0.6, 'fusion',
          { growthPerSecond: COMBAT_INITIALS.fusionVineGrowth });
      }
    } else if (stat === 'fireSeaOnInterval' || stat === 'windRingOnInterval') {
      const fire = stat === 'fireSeaOnInterval', speed = fire ? 18 : 30, life = fire ? 0.8 : 1.5;
      for (let i = 0; i < COMBAT_INITIALS.fusionBurstCount; i++) {
        const angle = i * TAU / COMBAT_INITIALS.fusionBurstCount;
        spawnSecondaryProjectile(element, P.pos.clone().setY(1), new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)),
          cfg.damage * (fire ? COMBAT_INITIALS.fireBurstRatio : COMBAT_INITIALS.windBurstRatio),
          { origin: 'fusion', speed, life, maxLife: life, radius: fire ? 0.35 : 0.3, pierce: fire ? 0 : Infinity });
      }
      fxShock(P.pos, EL[element].color, 3, 0.4);
    } else if (stat === 'earthRingOnInterval') {
      addZone(P.pos, 'earth', COMBAT_INITIALS.earthRingOuter, 8, COMBAT_INITIALS.earthRingDps, 0.5, 'fusion',
        { innerRadius: COMBAT_INITIALS.earthRingInner, fusionRing: true });
    }
  }
}
function updateResonance(dt, oldPos) {
  const distance = oldPos.distanceTo(P.pos);
  const gain = 1 + (progression?.mods.resonanceGain || 0);
  resonance = Math.min(360, resonance + distance / 10 * gain);
  if (distance < 0.002) {
    stillTime += dt;
    if (stillTime > 2 && overload <= 0) resonance = Math.max(0, resonance - dt * 3);
  } else stillTime = 0;
  if (nearestEnemy(P.pos, 5, null)) {
    closeTime += dt;
    if (closeTime >= 1) { resonance = Math.min(360, resonance + 2 * gain); closeTime -= 1; }
  } else closeTime = 0;
  if (resonance >= 360 && overload <= 0) {
    overload = 10 + (progression?.mods.overloadDur || 0); overloadPulse = 0;
    fxShock(P.pos, EL[P.mainEl].color, 8, 1);
    if (P.mainEl === 'water') { P.maxShield = Math.max(P.maxShield, P.maxHp); P.shield = P.maxHp; P.shieldDelay = 10; }
  }
  if (overload > 0) {
    overload = Math.max(0, overload - dt); overloadPulse -= dt;
    if (overloadPulse <= 0) {
      overloadPulse = 0.75;
      if (P.mainEl === 'thunder') {
        for (const e of enemies.filter(e => e.alive).slice(0, 8)) {
          dealEnemyDamage(e, spellStats().damage * 0.4);
          fxLine(new THREE.Vector3(e.pos.x, 7, e.pos.z), e.pos, EL.thunder.color, 0.2);
        }
      } else if (P.mainEl === 'wood') {
        const target = nearestEnemy(P.pos, 30, null);
        if (target) for (const side of [-1, 1]) {
          const pos = P.pos.clone().add(new THREE.Vector3(side * 2, 0.8, 0));
          fxRise(pos, EL.wood.color, 3);
          emitFragment('wood', pos, target.pos.clone().sub(pos).setY(0).normalize(), spellStats().damage * 0.7);
        }
      } else if (P.mainEl === 'earth') fxGroundRing(P.pos, EL.earth.color, 4, 0.8);
    }
    if (P.mainEl === 'earth') {
      for (const e of enemies) if (e.alive) {
        const d = dist2(e.pos.x, e.pos.z, P.pos.x, P.pos.z);
        if (d < 4 && d > 0.01) { e.pos.x = P.pos.x + (e.pos.x - P.pos.x) / d * 4; e.pos.z = P.pos.z + (e.pos.z - P.pos.z) / d * 4; }
      }
      for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const b = enemyBullets[i];
        if (dist2(b.pos.x, b.pos.z, P.pos.x, P.pos.z) < 4) { disposeObject(b.mesh); enemyBullets.splice(i, 1); }
      }
    }
    if (overload <= 0) { resonance = 0; P.maxShield = progression.maxShield; P.shield = Math.min(P.shield, P.maxShield); }
  }
  const label = document.getElementById('resonanceText');
  if (label) label.textContent = overload > 0 ? `共鸣超载 ${overload.toFixed(1)}秒` : `共鸣 ${Math.floor(resonance)}/360 · ${resonance >= 200 ? '碎片' : resonance >= 80 ? '伤害强化' : '走位积蓄'}`;
}
function autoFire(dt) {
  if (!P.mainEl || !P.alive) return;
  shootTimer -= dt;
  if (shootTimer > 0) return;
  const cfg = spellStats();
  const target = nearestEnemy(P.pos, cfg.range + 4, null);
  if (!target) return;
  P.facing = Math.atan2(target.pos.x - P.pos.x, target.pos.z - P.pos.z);
  shootTimer = cfg.cd;
  castCharacter(charRig);
  fireProjectile();
}
function step(dt) {
  if (phase !== 'combat' || !G.running || G.over) return;
  G.time += dt;
  const mods = progression.mods;
  updateTerrain(dt);
  if (P.hinderT > 0) P.hinderT = Math.max(0, P.hinderT - dt);
  P.speed = 8.4 * (1 + (mods.moveSpeed || 0)) * (overload > 0 && P.mainEl === 'wind' ? 1.6 : 1) * (1 - (P.terrainSlow || 0)) * (P.hinderT > 0 ? 0.6 : 1);
  P.dashMax = 1.6 * (mods.dashCd ?? 1);
  const oldPos = P.pos.clone();
  if(!duel)updateSpawns(dt);
  updatePlayer(dt); if(!duel)updateResonance(dt, oldPos); updateMainSalvos(dt);
  if(duel)duel.fight(dt,keys);else autoFire(dt);
  updateProjectiles(dt); updateEnemies(dt); updateHostileZones(dt);
  updateCombatPeriods(dt);
  for (let i = deferredShots.length - 1; i >= 0; i--) {
    const shot = deferredShots[i]; shot.t -= dt;
    if (shot.t <= 0) {
      deferredShots.splice(i, 1);
      if (shot.enemy.alive && P.alive) shot.fire();
    }
  }
  captureVitals(); progression = tickProgression(progression, dt);
  G.subSwitchCd = progression.switchCooldown;
  if (!P.alive) lose();
  else if(duel?.result()==='win')win();
  else if(duel?.result()==='timeout')lose();
  else if (!duel && progression.mainLevel >= 3 && !progression.specialization) offerSpecialization();
  else if (pendingLevels) offerUpgrade();
  else if (!duel && sampleSettings.stressCount === null) checkWaveClear(dt);
  if (!duel && phase === 'combat' && progression.mainLevel >= 3 && !progression.specialization) offerSpecialization();
  if (G.comboT > 0) {
    G.comboT -= dt;
    if (G.comboT <= 0) { G.combo = 0; document.getElementById('combo').classList.remove('on'); }
  }
  updateHUD();
  if (G.time > (G.hintUntil || 0)) document.getElementById('encounterHint')?.classList.add('hidden');
}
let last = performance.now();
function updateQuality(dt) {
  const population = enemies.filter(e => e.alive).length;
  let desired = qualityMode === 'low';
  if (qualityMode === 'auto') {
    if (population > 32) { desired = true; qualityRecovery = 3; }
    else if (lowQuality && qualityRecovery > 0) { qualityRecovery -= dt; desired = true; }
  }
  if (desired !== lowQuality) {
    lowQuality = desired;
    renderer.shadowMap.enabled = !lowQuality;
    renderer.setPixelRatio(lowQuality ? 1 : Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
  }
  const button = document.getElementById('qualityButton');
  if (button) button.textContent = `画质：${qualityMode === 'auto' ? lowQuality ? '自动 · 流畅' : '自动' : qualityMode === 'low' ? '流畅' : '清晰'}`;
}
function setupQualityControl() {
  try { const saved = localStorage.getItem('arcane-quality'); if (['auto', 'high', 'low'].includes(saved)) qualityMode = saved; } catch {}
  const button = document.createElement('button'); button.id = 'qualityButton';
  button.style.cssText = 'position:absolute;left:22px;top:213px;pointer-events:auto;padding:6px 10px;border-radius:9px;background:#ffffffe0;border:1px solid #b9c9a8;color:#3e5941;font-size:12px';
  button.onclick = () => {
    qualityMode = qualityMode === 'auto' ? 'high' : qualityMode === 'high' ? 'low' : 'auto';
    qualityRecovery = 0; updateQuality(0);
    try { localStorage.setItem('arcane-quality', qualityMode); } catch {}
  };
  document.getElementById('hud').append(button); updateQuality(0);
}
function loop(now) {
  requestAnimationFrame(loop);
  const workStart = performance.now();
  const rawFrameMs = now - last;
  // Bound catch-up after OS stalls. Hidden/blurred pages pause rather than creating another loop.
  let elapsed = Math.min((now - last) / 1000, 0.25); last = now;
  const visualDt = Math.min(elapsed, 0.05);
  updateQuality(visualDt);
  while (elapsed > 0 && (phase === 'combat' || phase === 'prologue')) { const dt = Math.min(elapsed, 1 / 60); if (phase === 'prologue') updatePrologue(dt); else step(dt); elapsed -= dt; }
  if (!P.alive) {
    P.deathT = Math.min(1.2, (P.deathT || 0) + visualDt);
    animateCharacter(charRig, visualDt, { time: G.time, moving: false, casting: 0, hurt: 0, dash: 0, dead: P.deathT });
  }
  if (phase === 'combat' || phase === 'prologue' || phase === 'menu' || phase === 'over') {
    currentArea?.update(G.time, visualDt); fxUpdate(visualDt); updateFloats(visualDt);
    meadowFire?.update(visualDt, camera); spellEffects.update(visualDt, camera);
  }
  updateCamera(visualDt); syncElementInstances(); flushCrowds(scene,lowQuality); flushFlatMarkers(scene); renderer.render(scene, camera);
  recordSampleFrame(rawFrameMs, performance.now() - workStart, renderer, now);
}
function buildPickers() {
  const row = document.getElementById('mainRow'); row.replaceChildren();
  for (const el of ORDER) {
    const button = document.createElement('button'); button.className = 'pick';
    button.style.setProperty('--accent', EL[el].css);
    button.innerHTML = `<b>${EL[el].icon}</b><s>${EL[el].name} · ${EL[el].main.name}</s><p>${EL[el].sub.name}残留</p>`;
    button.onclick = () => { setMain(el); startRun(); audio.play('ui.confirm'); };
    row.append(button);
  }
}
function startRun() {
  meadowFire?.clear(); spellEffects.clear();
  sampleSettings.stressCount = null;
  combatRuntime = freshCombatRuntime(); mainSalvos.length = 0; pendingFireIgnition = false;
  audio.resetRun();
  document.getElementById('prologueOverlay')?.classList.add('hidden');
  document.getElementById('hud').style.visibility = '';
  for (const e of enemies) { e.alive = false; releaseRuntimeEnemy(e); }
  enemies.length = 0; deferredShots.length = 0;
  for (const list of [projectiles, enemyBullets, zones, hostileZones, barriers]) {
    for (const item of list) disposeObject(item.mesh);
    list.length = 0;
  }
  fxUpdate(1000);
  for (const f of floats) f.node.remove(); floats.length = 0;
  for (const k in keys) keys[k] = false;
  hideRunPanels();
  for (const id of ['over', 'pickMain', 'pickSub']) document.getElementById(id).classList.add('hidden');
  document.getElementById('combo').classList.remove('on');
  progression = createProgression(P.mainEl || 'fire');
  phase = 'combat'; pausedPhase = 'combat'; pendingLevels = 0;
  resonance = 0; overload = 0; closeTime = 0; stillTime = 0; overloadPulse = 0;
  encounterSerial = 0; P.hinderT = 0; resetTerrainState();
  document.getElementById('encounterHint')?.classList.add('hidden');
  Object.assign(G, { running: true, over: false, time: 0, wave: 0, area: 1, totalWaves: WAVES.length,
    waveEnemies: [], spawnT: 0, combo: 0, comboT: 0, waveTimer: undefined,
    maxCombo: 0, shakeT: 0, shakeAmt: 0, xp: 0, lv: 1, xpNext: FIRST_LEVEL_XP, subSwitchCd: 0, subUnlocked: [] });
  Object.assign(P, { maxHp: 100, hp: 100, maxShield: 60, shield: 0, shieldDelay: 0,
    alive: true, subEl: null, facing: 0, bodyYaw: 0, iframe: 0, hurtFlash: 0, deathT: 0,
    dashCd: 0, dashActive: 0, dashAnimT: 0, walkPhase: 0, castPose: 0,
    stats: { kills: 0, shots: 0, hits: 0, damage: 0, time: 0 } });
  P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.dashDir.set(0, 0, 0);
  shootTimer = 0; CAM.target.set(0, 0, 0); CAM.curLook.set(0, 0.8, 0);
  camera.position.set(0, 14, 12.5); playerRoot.position.copy(P.pos); playerRoot.rotation.y = 0;
  resetCharacter(charRig);
  animateCharacter(charRig, 0, { time: 0, moving: false, casting: 0, hurt: 0, dash: 0, dead: 0 });
  syncProgression(); if(duel){ensureArea(1);duel.reset();}else startWave(1); updateHUD();
}
document.getElementById('btnRestart').onclick = () => {
  if(duel){location.reload();return;}
  phase = 'menu'; hideRunPanels();
  document.getElementById('over').classList.add('hidden');
  document.getElementById('pickMain').classList.remove('hidden');
};
document.addEventListener('visibilitychange', () => { if (document.hidden) audio.cancelCombat(); if (document.hidden && (phase === 'combat' || phase === 'prologue')) pauseRun(); last = performance.now(); });
let prologueTime = 0, prologueSpawn = 0, prologueElement = null;
const prologueBeats = [
  [0, '一点火光'], [1.2, '元素之主'], [3.2, '六系归一，万物皆为你所御'], [5.6, '现在，尽情释放'],
  [6.6, '火 · 焚天'], [14.6, '风 · 千刃风暴'], [20.6, '雷 · 万雷天牢'], [26.6, '水 · 深渊之怒'],
  [32.6, '木 · 森罗万象'], [38.6, '土 · 大地之怒'], [44.6, '六系齐鸣'], [52.6, '…'],
  [53.2, '力量…被夺走了'], [55.6, '一切归于沉寂'], [57.6, '但你还剩一点火种'], [60, '选一个，重新开始']
];
function finishPrologue() {
  startRun(); phase = 'menu'; G.running = false;
  document.getElementById('pickMain').classList.remove('hidden');
  document.getElementById('prologueOverlay').classList.add('hidden');
  document.getElementById('prologueOverlay').classList.remove('is-playing');
  document.getElementById('hud').style.visibility = '';
  document.getElementById('mainRow').querySelector('button')?.focus();
}
function updatePrologue(dt) {
  prologueTime += dt; G.time = prologueTime;
  if (prologueTime >= 63) { finishPrologue(); return; }
  const beat = [...prologueBeats].reverse().find(b => prologueTime >= b[0]);
  document.getElementById('prologueTitle').textContent = beat[1];
  document.getElementById('prologueHint').textContent = prologueTime < 52.6 ? 'WASD 走位 · 空格闪避 · 全自动魔法' : '从失去一切，到重新掌握元素';
  document.getElementById('hud').style.visibility = prologueTime < 5.6 || prologueTime >= 52.6 ? 'hidden' : '';
  if (prologueTime >= 6.6 && prologueTime < 52.6) {
    const element = prologueTime < 14.6 ? 'fire' : prologueTime < 20.6 ? 'wind' : prologueTime < 26.6 ? 'thunder' :
      prologueTime < 32.6 ? 'water' : prologueTime < 38.6 ? 'wood' : prologueTime < 44.6 ? 'earth' : ORDER[Math.floor(prologueTime * 2) % 6];
    if (element !== prologueElement) {
      prologueElement = element; mainSalvos.length = 0; P.mainEl = element; progression.mainElement = element;
      applyElementColors(element, null); updateSlotUI(); fxShock(P.pos, EL[element].color, 6, 0.8);
    }
    prologueSpawn -= dt;
    if (prologueSpawn <= 0 && enemies.filter(e => e.alive).length < 20) {
      prologueSpawn = 0.32;
      const angle = rand(TAU);
      spawnEnemy(['charger', 'orbiter', 'reflector'][Math.floor(rand(3))], new THREE.Vector3(Math.cos(angle) * 15, 0, Math.sin(angle) * 15));
      enemies[enemies.length - 1].hp = 16;
    }
    updatePlayer(dt); updateMainSalvos(dt); autoFire(dt); updateProjectiles(dt); updateEnemies(dt); updateHostileZones(dt);
  } else if (prologueTime >= 53.2) {
    if (prologueElement !== null) {
      prologueElement = null; mainSalvos.length = 0; pendingFireIgnition = false;
      for (const list of [projectiles, enemyBullets, zones, hostileZones, barriers]) { for (const item of list) disposeObject(item.mesh); list.length = 0; }
      for (const e of enemies) releaseRuntimeEnemy(e); enemies.length = 0;
      fxUpdate(1000); applyElementColors('earth', null);
      fxRise(new THREE.Vector3(0, 1, 0), 0xffb85a, 10);
    }
    animateCharacter(charRig, dt, { time: prologueTime, moving: false, casting: 0, hurt: 0, dash: 0, dead: prologueTime > 55.6 && prologueTime < 57.6 ? 0.6 : 0 });
  }
  updateHUD();
}
function setupPrologue() {
  const root = document.createElement('div'); root.id = 'prologueOverlay';
  root.style.cssText = 'position:fixed;inset:0;z-index:25;display:flex;align-items:center;justify-content:center;pointer-events:none;background:linear-gradient(transparent 40%,#17202999);text-align:center;color:white';
  root.innerHTML = '<div style="align-self:flex-end;margin-bottom:8vh;pointer-events:auto"><h1 id="prologueTitle">元素之主 · 序章</h1><p id="prologueHint">先体验满级魔法，再从一粒火种重来</p><button id="prologueBegin">进入序章</button> <button id="prologueSkip">跳过序章</button></div>';
  const sound = document.createElement('button'); sound.dataset.audioToggle = ''; sound.id = 'prologueSound';
  sound.style.cssText = 'margin:12px;padding:10px 16px;border-radius:12px;background:#ffffffe6;color:#375047;border:1px solid #cad8b9';
  root.firstElementChild.append(sound);
  document.body.append(root);
  document.getElementById('prologueBegin').onclick = () => {
    P.mainEl = 'fire'; startRun(); phase = 'prologue'; pausedPhase = 'prologue';
    prologueTime = 0; prologueSpawn = 0; prologueElement = 'fire';
    progression.mainLevel = 7; G.waveEnemies = [];
    root.classList.remove('hidden'); root.classList.add('is-playing'); document.getElementById('prologueBegin').hidden = true;
    audio.play('ui.confirm');
  };
  document.getElementById('prologueSkip').onclick = () => { finishPrologue(); audio.play('ui.confirm'); };
  if (new URLSearchParams(location.search).has('debug')) root.classList.add('hidden');
  else { document.getElementById('pickMain').classList.add('hidden'); document.getElementById('hud').style.visibility = 'hidden'; }
  const meter = document.createElement('div'); meter.id = 'resonanceText';
  meter.style.cssText = 'position:fixed;left:22px;top:175px;z-index:5;color:#49365b;background:#ffffffe0;padding:7px 12px;border-radius:10px;pointer-events:none;font-size:13px';
  meter.textContent = '共鸣 0/360 · 走位积蓄'; document.getElementById('hud').append(meter);
}
if(duelMode){
  document.body.classList.add('duelist');
  duel=createDuel({scene,player:P,enemies,time:()=>G.time,level:()=>progression?.mainLevel||1,
    switchLock:()=>progression?.switchLock>0,spawn:spawnEnemy,marker:enemyMarker,bolt:e=>fireAtPlayer(e,{speed:9,damage:e.damage}),
    dodge:dashPlayer,cast:charge=>{castCharacter(charRig);fireProjectile(charge);},
    cooldown:()=>Math.max(.24,spellStats().cd),proc:applyDuelProc,
    choices:()=>pauseRun('choices'),back:()=>pauseRun('pause'),
    finish:()=>{pendingLevels--;P.hp=Math.min(P.maxHp,P.hp+8);captureVitals();audio.play('ui.confirm');
      if(pendingLevels>0)offerUpgrade();else resumeRun();},
    hit:(e,raw)=>{
      const dx=P.pos.x-e.pos.x,dz=P.pos.z-e.pos.z, length=Math.hypot(dx,dz)||1;
      const guarded=e.variant==='en_mirror' && (Math.sin(e.mesh.rotation.y)*dx+Math.cos(e.mesh.rotation.y)*dz)/length>.52;
      const amount=raw*(guarded ? .55 : 1);dealEnemyDamage(e,amount,{origin:'sword'});P.stats.damage+=amount;P.stats.hits++;
      e.hitFlash=.16;floatDamage(e.pos,Math.round(amount),guarded?'earth':'fire',false);
      fxBurst(e.pos.clone().setY(.9),guarded?0x9accd2:0xffcf81,4,4,.1,.18);
      return amount;
    },animate:type=>{
      const action=charRig.swordActions?.[type];
      if(!action)return;
      for(const a of charRig.swordActions)if(a!==action)a.stop();
      action.reset().setEffectiveWeight(1.0).setDuration(type===1 ? .38 : .29).play();
    }});
  document.querySelector('.expedition-title strong').textContent='游击魔剑士';
  document.querySelector('.control-hint').innerHTML='<span><kbd>↑↓←→</kbd> 移动</span><span><kbd>Z</kbd> 连斩</span><span><kbd>X</kbd> 主术</span><span><kbd>空格</kbd> 闪避 / 后撤斩</span>';
}
buildPickers();
ensureArea(1);
setupPrologue();
if(duel) {
  const root=document.getElementById('prologueOverlay');
  document.getElementById('pickMain').classList.add('hidden');
  root.classList.remove('hidden');
  root.innerHTML='<div><h1 id="prologueTitle">轻装魔剑士</h1><p id="prologueHint">选择本局主术 · 方向键选择，回车出发</p><p>方向键移动 · Z 连斩 · X 主术 · 空格闪避</p><p>击杀升级后，四个辅法槽均可挂到剑击或主术。三分钟内击败灰烬卫士。</p><div id="duelSchools"></div></div>';
  const choices=document.getElementById('duelSchools');
  for(const el of ORDER){
    const b=document.createElement('button');b.className='action-button';b.type='button';b.disabled=true;b.dataset.school=el;
    b.textContent=EL[el].name+' · '+EL[el].main.name;choices.append(b);
    b.onclick=()=>{b.blur();audio.unlock();setMain(el);startRun();};
  }
  charRig.ready.then(ok=>{if(!ok){document.getElementById('prologueHint').textContent='角色加载失败，请刷新';return;}
    for(const b of choices.children)b.disabled=false;choices.firstElementChild.focus();});
  const manage=document.createElement('button');manage.id='manageDuelLoadout';manage.type='button';manage.className='action-button';
  manage.textContent='整理四个辅法槽';manage.onclick=()=>duel.loadout.manage();document.querySelector('#runPause .action-row').append(manage);

}

setupQualityControl();
syncAudioControls();
camera.lookAt(0, 1.2, 0); requestAnimationFrame(loop);
window.__P = P; window.__G = G; window.__renderer = renderer;
window.__charRig = charRig; window.__scene = scene; window.__camera = camera;
window.__enemies = enemies; window.__projectiles = projectiles;
window.__getRunState = () => ({ phase, progression, area: G.area, pendingLevels,
  wave: G.wave, totalWaves: WAVES.length, resonance, overload, prologueTime, qualityMode, lowQuality, visualParticleCount, enemies: enemies.filter(e => e.alive).length });
if (new URLSearchParams(location.search).has('debug')) {
  if(duel)window.__duel=()=>duel.snapshot();
  window.__audio = audio;
  window.__debug = { step, setMain, startRun, startWave, addXp, onHit, fireProjectile, spellStats, applySub, dashPlayer,
    damagePlayer, applyControl, updateCombatPeriods, getCombatRuntime: () => combatRuntime, getMainSalvos: () => mainSalvos, updateMainSalvos,
    updateEffects: dt => { fxUpdate(dt); updateFloats(dt); meadowFire?.update(dt,camera); spellEffects.update(dt,camera); },
    updateTerrain, resolveTerrainCollision, resolveTerrainSwept, updateEnemies, updateProjectiles,
    killEnemy,
    spawnEnemyBullet, getZones: () => zones, getBarriers: () => barriers, getEnemyBullets: () => enemyBullets,
    getTerrain: () => currentArea, getEnemyDefs: () => ENEMY_DEFS, getWaves: () => WAVES,
    updatePrologue, setResonance: n => { resonance = n; },
    inspectEffects: () => ({ zones: zones.map(z => ({ radius: z.radius, duration: z.duration, dps: z.dps })),
      projectiles: projectiles.map(p => ({ damage: p.damage, speed: p.speed, radius: p.radius, life: p.life, pierce: p.pierce, bounce: p.bounce, homing: p.homing })) }),
    spawnEnemy, switchSub: element => { captureVitals(); progression = switchSub(progression, element); clearSubResiduals(); syncProgression(); },
    setProgression: state => { progression = state; syncProgression(); }, getProgression: () => progression };
}

installSample({renderer,
  drawn: () => crowdInstanceCount(scene),
  play: () => { setMain('fire'); startRun(); },
  count: () => enemies.filter(e=>e.alive).length,
  quality: mode => { qualityMode=mode; updateQuality(0); },
  snapshot: () => ({phase,stressCount:sampleSettings.stressCount,enemies:enemies.filter(e=>e.alive).length,
    loadedEnemyModels:enemies.filter(e=>e.alive&&e.mesh.userData.kaykitRig?.model).length,
    crowdInstances:crowdInstanceCount(scene),
    meadow: meadowFire && {...meadowFire.stats, forestBatches:currentArea?.group.children.filter(o=>o.userData.sharedForest).length},
    playerLoaded:!!charRig.model,playerClips:charRig.kaykit?['Idle','Running_A','Spellcast_Shoot']:['idle','walk','cast'],
    projectiles:projectiles.length,drawCalls:renderer.info.render.calls,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures}),
  stress: async count => {
    const query=new URLSearchParams(location.search), requested=query.get('practice');
    const element=ORDER.includes(requested)?requested:'fire';
    setMain(element);startRun();sampleSettings.stressCount=count;
    const rank=Number(query.get('rank'));
    if (element===requested && Number.isInteger(rank) && rank>=1 && rank<=7) {
      progression.mainLevel=rank; syncProgression();
    }
    for(const e of enemies)releaseRuntimeEnemy(e);enemies.length=0;G.waveEnemies=[];
    P.iframe=1e6;
    const pending=[];
    for(let i=0;i<count;i++){
      const a=i*2.39996323, r=4+Math.sqrt((i+.5)/count)*10;
      const e=spawnEnemy('en_boar',new THREE.Vector3(Math.cos(a)*r,0,Math.sin(a)*r),'fire');
      e.hp=Infinity;e.maxHp=Infinity;e.spawned=0;e.mesh.scale.setScalar(1);
      if(e.mesh.userData.kaykitRig)pending.push(e.mesh.userData.kaykitRig.ready);
    }
    await Promise.all(pending);
  }
});

