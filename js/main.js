import * as THREE from 'three';
import { clamp, damp, rand, randInt, TAU, dist2, fmtTime, lerp, easeOutCubic } from './utils.js';
import { ELEMENTS, ELEMENT_ORDER, getCounterMult } from './elements.js';
import { createWorld, createFX, ARENA_RADIUS } from './world.js';
import { createPlayer } from './player.js';
import { createProjectiles } from './projectiles.js';
import { createEnemies } from './enemies.js';
import { CardSystem } from './cards.js';
import { createUI } from './ui.js';

// ============================================================
// 渲染器 / 场景 / 相机
// ============================================================
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 260);

const world = createWorld(renderer, scene);
const fx = createFX(scene);
const player = createPlayer(scene, fx);
const projectiles = createProjectiles(scene, fx);
const enemies = createEnemies(scene, fx);
const ui = createUI();
const cards = new CardSystem();

// ============================================================
// 游戏状态
// ============================================================
const G = {
  running: false, paused: false, over: false, time: 0,
  wave: 0, totalWaves: 8, waveEnemies: 0, waveSpawned: 0, waveTotal: 0,
  spawnQueue: [], spawnTimer: 0,
  prologue: false, prologueT: 0,
  combo: 0, comboT: 0, maxCombo: 0,
  shakeAmt: 0, shakeT: 0,
  cardOpen: false,
  pendingLevels: 0,
  xpOrbs: [],
  mode: 'menu',      // menu / prologue / run / dead / win
  camTarget: new THREE.Vector3(),
  aimAssist: null,
  difficulty: 1
};

// ============================================================
// 相机
// ============================================================
const CAM = {
  offset: new THREE.Vector3(0, 11.5, 12.5),
  look: new THREE.Vector3(),
  curLook: new THREE.Vector3(),
  dist: 1
};
let camShake = new THREE.Vector3();

function updateCamera(dt) {
  const st = player.state;
  // 目标跟随位置（稍微朝鼠标前方偏移）
  const lead = new THREE.Vector3(st.pos.x, 0, st.pos.z);
  const aimLead = new THREE.Vector3(st.pos.x + Math.sin(st.facing) * 2.2, 0, st.pos.z + Math.cos(st.facing) * 2.2);
  lead.lerp(aimLead, 0.35);

  G.camTarget.lerp(lead, 1 - Math.exp(-6 * dt));

  const camPos = new THREE.Vector3(
    G.camTarget.x + CAM.offset.x,
    CAM.offset.y,
    G.camTarget.z + CAM.offset.z
  );

  // 抖动
  if (G.shakeT > 0) {
    G.shakeT -= dt;
    const k = G.shakeAmt * (G.shakeT / 0.35);
    camShake.set(rand(-k, k), rand(-k, k), rand(-k, k));
  } else {
    camShake.multiplyScalar(0.82);
  }

  camera.position.lerp(camPos.clone().add(camShake), 1 - Math.exp(-9 * dt));

  CAM.look.set(G.camTarget.x + Math.sin(st.facing) * 3.4, 1.4, G.camTarget.z + Math.cos(st.facing) * 3.4);
  CAM.curLook.lerp(CAM.look, 1 - Math.exp(-7 * dt));
  camera.lookAt(CAM.curLook);
}

function shake(amt) {
  G.shakeAmt = Math.max(G.shakeAmt, amt);
  G.shakeT = 0.35;
}

// ============================================================
// 输入
// ============================================================
const mouseNDC = new THREE.Vector2(0, 0);
let mouseScreen = { x: innerWidth / 2, y: innerHeight / 2 };
let firing = false;
let chargeStart = 0;
let charging = false;

addEventListener('keydown', e => {
  player.input.keys[e.code] = true;
  if (e.code === 'Space') { e.preventDefault(); if (G.running && !G.paused) player.dash(); }
  if (e.code === 'KeyE') { e.preventDefault(); tryBurst(); }
  if (e.code === 'KeyQ') { e.preventDefault(); tryBlink(); }
  if (e.code === 'Escape' && G.running) { togglePause(); }
});
addEventListener('keyup', e => { player.input.keys[e.code] = false; });
addEventListener('blur', () => { for (const k in player.input.keys) player.input.keys[k] = false; firing = false; });

addEventListener('mousemove', e => {
  mouseScreen.x = e.clientX; mouseScreen.y = e.clientY;
  mouseNDC.x = (e.clientX / innerWidth) * 2 - 1;
  mouseNDC.y = -(e.clientY / innerHeight) * 2 + 1;
  player.input.mouse.copy(mouseNDC);
  if (G.running && !G.paused && !G.cardOpen) ui.updateReticle(e.clientX, e.clientY, charging ? getCharge() : 0);
});
addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  if (!G.running || G.paused || G.cardOpen) return;
  firing = true;
  player.input.firing = true;
  // 蓄力型主位：按下开始蓄力
  const mainEl = player.state.mainEl;
  if (mainEl && ELEMENTS[mainEl].main.chargeTime) {
    charging = true; chargeStart = performance.now();
  }
});
addEventListener('mouseup', e => {
  if (e.button !== 0) return;
  firing = false;
  player.input.firing = false;
  charging = false;
});
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

function getCharge() {
  const mainEl = player.state.mainEl;
  if (!mainEl) return 0;
  const ct = ELEMENTS[mainEl].main.chargeTime ?? 1;
  return clamp((performance.now() - chargeStart) / (ct * 1000), 0, 1);
}

// ============================================================
// 战斗逻辑
// ============================================================
let shootTimer = 0;

function tryShoot(dt) {
  const st = player.state;
  if (!st.mainEl) return;
  const cfg = ELEMENTS[st.mainEl].main;
  const rate = cfg.cooldown / (st.mods.fireRate || 1);
  shootTimer -= dt;

  if (!firing) {
    // 松开后如果蓄力满，触发一次满蓄力射击
    return;
  }
  if (shootTimer > 0) return;

  const charge = charging ? getCharge() : 0;
  // 只有满蓄力或短按
  if (charging && charge < 0.35) return;

  shootTimer = rate;
  projectiles.fire(player, { charge, multiBonus: st.mods.extraShots || 0 });
  if (charge > 0.9) shake(0.16);
}

function tryBurst() {
  const st = player.state;
  if (!G.running || G.paused || G.cardOpen) return;
  if (st.burstCd > 0 || !st.mainEl) return;
  st.burstCd = st.burstMax;
  projectiles.elementalBurst(player, G);
  ui.showText('元素爆发', { sub: true, dur: 800 });
}

function tryBlink() {
  const st = player.state;
  if (!G.running || G.paused || G.cardOpen) return;
  if (st.blinkCd > 0) return;
  // 朝鼠标位置闪现（限制距离）
  const target = player.input.worldMouse.clone();
  const dx = target.x - st.pos.x, dz = target.z - st.pos.z;
  const d = Math.hypot(dx, dz);
  const maxD = 9;
  const f = d > maxD ? maxD / d : 1;
  player.blinkTo(new THREE.Vector3(st.pos.x + dx * f, 0, st.pos.z + dz * f));
}

function addCombo() {
  G.combo++;
  G.comboT = 2.6;
  G.maxCombo = Math.max(G.maxCombo, G.combo);
  ui.setCombo(G.combo);
}

function dropXp(pos, amount) {
  // 简化为直接给经验（配一个飞向玩家的视觉）
  const gained = player.addXp(amount);
  if (gained > 0) {
    G.pendingLevels += gained;
    queueCards();
  }
  ui.floatHeal(pos, 0); // noop guard
}

function queueCards() {
  if (G.cardOpen) return;
  if (G.pendingLevels <= 0) return;
  if (!G.running || G.paused) return;
  G.pendingLevels--;
  openCards();
}

function openCards() {
  G.cardOpen = true;
  G.paused = true;
  firing = false;
  charging = false;
  player.input.firing = false;
  const offer = cards.roll(player, 3);
  ui.showCards(offer, player.state.level, card => {
    cards.take(card, player);
    ui.updateSlots(player);
    G.cardOpen = false;
    G.paused = false;
    // 卡片反馈
    fx.shockwave(new THREE.Vector3(player.state.pos.x, 0.1, player.state.pos.z), 0xffd35c, 4, 0.6);
    fx.rise(new THREE.Vector3(player.state.pos.x, 0.3, player.state.pos.z), 0xffd35c, 16, {});
    shake(0.3);
    if (G.pendingLevels > 0) setTimeout(queueCards, 260);
  });
}

function togglePause() {
  if (G.cardOpen) return;
  G.paused = !G.paused;
  if (G.paused) {
    ui.showText('暂停', { dur: 99999 });
  }
}

// ============================================================
// 波次
// ============================================================
const WAVE_DEFS = [
  { count: 10, types: ['slime'], interval: 0.55 },
  { count: 14, types: ['slime', 'wisp'], interval: 0.5 },
  { count: 18, types: ['wisp', 'warden'], interval: 0.45 },
  { count: 20, types: ['slime', 'tide'], interval: 0.42 },
  { count: 22, types: ['wisp', 'warden', 'tide'], interval: 0.4 },
  { count: 26, types: ['tide', 'ent'], interval: 0.42 },
  { count: 28, types: ['slime', 'wisp', 'warden', 'tide', 'ent'], interval: 0.36 },
  { count: 1, types: ['boss'], interval: 1, boss: true }
];

function startWave(w) {
  G.wave = w;
  const def = WAVE_DEFS[w - 1];
  if (!def) { winGame(); return; }
  G.waveTotal = def.count;
  G.waveSpawned = 0;
  G.spawnQueue = [];
  G.spawnTimer = 0;
  ui.updateWave(w, G.totalWaves);

  // 预生成生成点
  for (let i = 0; i < def.count; i++) {
    G.spawnQueue.push(def.types[randInt(0, def.types.length - 1)]);
  }
  if (def.boss) {
    G.spawnQueue = ['boss'];
    ui.showText('五行聚合体', { dur: 2000 });
    setTimeout(() => spawnBoss(), 1200);
  } else {
    ui.showText(`第 ${w} 波`, { sub: true, dur: 1400 });
  }
}

function spawnBoss() {
  const a = rand(TAU);
  const p = new THREE.Vector3(Math.cos(a) * 16, 0, Math.sin(a) * 16);
  enemies.spawn('boss', p, { hpMul: 1 });
  G.waveSpawned = 1;
  shake(1.0);
}

function updateSpawns(dt) {
  if (!G.spawnQueue.length) return;
  G.spawnTimer -= dt;
  if (G.spawnTimer > 0) return;
  const def = WAVE_DEFS[G.wave - 1];
  if (!def || def.boss) return;
  G.spawnTimer = def.interval;

  const type = G.spawnQueue.shift();
  if (!type) return;
  // 在玩家周围环上生成
  const a = rand(TAU);
  const r = rand(16, 26);
  const p = new THREE.Vector3(
    clamp(player.state.pos.x + Math.cos(a) * r, -30, 30), 0,
    clamp(player.state.pos.z + Math.sin(a) * r, -30, 30)
  );
  const hpMul = 1 + (G.wave - 1) * 0.14;
  enemies.spawn(type, p, { hpMul });
  G.waveSpawned++;
}

function checkWaveClear() {
  const alive = enemies.aliveList().length;
  ui.updateEnemyCount(alive + G.spawnQueue.length);
  if (G.spawnQueue.length === 0 && alive === 0 && G.wave > 0 && G.wave <= G.totalWaves) {
    if (G.waveTimer === undefined) G.waveTimer = 1.6;
    G.waveTimer -= 1 / 60;
    if (G.waveTimer <= 0) {
      G.waveTimer = undefined;
      if (G.wave >= G.totalWaves) winGame();
      else {
        startWave(G.wave + 1);
        // 波次奖励：回血
        player.heal(player.state.maxHp * 0.12);
        fx.rise(new THREE.Vector3(player.state.pos.x, 0.3, player.state.pos.z), 0x7dffa8, 14, {});
      }
    }
  } else {
    G.waveTimer = undefined;
  }
}

// ============================================================
// 序章：满级割草
// ============================================================
async function runPrologue() {
  G.mode = 'prologue';
  G.running = true;
  G.over = false;
  G.prologue = true;
  G.time = 0;
  ui.setHudVisible(true);
  ui.hideMenu();
  ui.updateWave(0, 0);

  // 满级配置：五系全开
  const st = player.state;
  st.mainEl = 'fire';
  st.subEl = 'thunder';
  st.level = 60;
  st.mods.damage = 2.6;
  st.mods.fireRate = 2.1;
  st.mods.projSpeed = 1.3;
  st.mods.splash = 1.5;
  st.mods.critChance = 0.42;
  st.mods.critMult = 2.4;
  st.mods.pierceBonus = 2;
  st.mods.extraShots = 2;
  st.mods.moveSpeed = 1.25;
  st.maxHp = 260; st.hp = 260;
  st.maxShield = 80; st.shield = 80;
  st.burstMax = 3.5; st.dashMax = 0.8; st.blinkMax = 2.2;
  player.setElementVisual(st.mainEl, st.subEl, ELEMENTS);
  ui.updateSlots(player);

  // 序章脚本
  const lines = [
    { t: 0, text: '元素之主', sub: false, dur: 2200 },
    { t: 2.4, text: '五系归一，万物皆为你所御', sub: true, dur: 2200 },
    { t: 5.0, text: '现在，尽情释放', sub: false, dur: 1800 }
  ];
  let li = 0;
  const prologueDuration = 26;

  // 持续刷怪
  let spawnT = 0;
  const prologueSpawn = () => {
    if (!G.prologue) return;
    const types = ['slime', 'wisp', 'warden', 'tide', 'ent'];
    const n = 2 + Math.floor(G.prologueT / 6);
    for (let i = 0; i < n; i++) {
      const a = rand(TAU), r = rand(14, 26);
      const p = new THREE.Vector3(
        clamp(player.state.pos.x + Math.cos(a) * r, -29, 29), 0,
        clamp(player.state.pos.z + Math.sin(a) * r, -29, 29)
      );
      enemies.spawn(types[randInt(0, types.length - 1)], p, { hpMul: 0.35 });
    }
  };

  // 用主循环处理序章计时
  G.prologueTick = (dt) => {
    G.prologueT += dt;
    spawnT -= dt;
    if (spawnT <= 0) { spawnT = 1.5; prologueSpawn(); }
    if (li < lines.length && G.prologueT >= lines[li].t) {
      const l = lines[li++];
      ui.showText(l.text, { sub: l.sub, dur: l.dur });
    }
    // 元素轮换演示
    const phase = Math.floor(G.prologueT / 4) % 5;
    const els = ['fire', 'wind', 'thunder', 'water', 'wood'];
    if (G.prologueT > 1 && st.mainEl !== els[phase]) {
      st.mainEl = els[phase];
      st.subEl = els[(phase + 2) % 5];
      player.setElementVisual(st.mainEl, st.subEl, ELEMENTS);
      ui.updateSlots(player);
      ui.showText(ELEMENTS[st.mainEl].name + ' · ' + ELEMENTS[st.mainEl].main.name, { sub: true, dur: 1200 });
    }
    if (G.prologueT >= prologueDuration) {
      endPrologue();
    }
  };
}

async function endPrologue() {
  if (!G.prologue) return;
  G.prologue = false;
  G.paused = true;
  firing = false;
  charging = false;
  player.input.firing = false;

  // 夺力演出
  ui.showText('力量…被夺走了', { dur: 2400 });
  shake(1.4);
  fx.shockwave(new THREE.Vector3(player.state.pos.x, 0.2, player.state.pos.z), 0xffffff, 30, 1.6);
  fx.burst(new THREE.Vector3(player.state.pos.x, 1.2, player.state.pos.z), 0xffffff, 60, { speed: 26, size: 0.3, dur: 1.4 });
  // 清场
  for (const e of enemies.list) { if (e.alive) enemies.damage(e, 99999, null, G); }
  projectiles.clear();

  await new Promise(r => setTimeout(r, 2600));

  // 重置为初始状态
  const st = player.state;
  st.mainEl = null; st.subEl = null;
  st.level = 1; st.xp = 0; st.xpNext = 30;
  st.maxHp = 100; st.hp = 100;
  st.maxShield = 60; st.shield = 0;
  st.burstMax = 9; st.dashMax = 1.6; st.blinkMax = 5;
  st.mods = {
    damage: 1, fireRate: 1, projSpeed: 1, critChance: 0.08, critMult: 1.9,
    shieldMax: 0, moveSpeed: 1, dashCd: 1, splash: 1, pierceBonus: 0,
    homing: 1, burnDps: 1, freeze: 1, lifesteal: 0, xpGain: 1, extraShots: 0
  };
  player.setElementVisual(null, null, ELEMENTS);
  ui.updateSlots(player);
  cards.reset();
  G.combo = 0; G.maxCombo = 0;

  ui.showText('重新开始 · 从一发基础弹', { sub: true, dur: 2200 });
  await new Promise(r => setTimeout(r, 1800));

  G.mode = 'run';
  G.time = 0;
  G.paused = false;
  G.pendingLevels = 0;
  startWave(1);

  // 开局给一次主位选择
  setTimeout(() => {
    G.pendingLevels = 1;
    queueCards();
  }, 900);
}

// ============================================================
// 开始 / 结束
// ============================================================
function startGame(skipPrologue) {
  // 完全重置
  enemies.clear();
  projectiles.clear();
  fx.clear();
  cards.reset();
  player.reset();
  G.combo = 0; G.maxCombo = 0; G.time = 0; G.over = false;
  G.paused = false; G.cardOpen = false; G.pendingLevels = 0;
  G.wave = 0; G.spawnQueue = []; G.spawnTimer = 0; G.waveTimer = undefined;
  G.prologueT = 0; G.prologue = false;
  G.difficulty = 1;

  // 初始数值
  const st = player.state;
  st.maxHp = 100; st.hp = 100;
  st.maxShield = 60; st.shield = 0;
  st.mods = {
    damage: 1, fireRate: 1, projSpeed: 1, critChance: 0.08, critMult: 1.9,
    shieldMax: 0, moveSpeed: 1, dashCd: 1, splash: 1, pierceBonus: 0,
    homing: 1, burnDps: 1, freeze: 1, lifesteal: 0, xpGain: 1, extraShots: 0
  };
  player.setElementVisual(null, null, ELEMENTS);
  ui.updateSlots(player);
  ui.updateBars(player);

  if (skipPrologue) {
    G.mode = 'run';
    G.running = true;
    ui.setHudVisible(true);
    ui.hideMenu();
    startWave(1);
    G.pendingLevels = 1;
    setTimeout(queueCards, 800);
  } else {
    runPrologue();
  }
}

function winGame() {
  if (G.over) return;
  G.over = true;
  G.running = false;
  G.mode = 'win';
  ui.setHudVisible(false);
  ui.showResult(true, player.state.stats, player.state.level, G.maxCombo);
}

function loseGame() {
  if (G.over) return;
  G.over = true;
  G.running = false;
  G.mode = 'dead';
  ui.setHudVisible(false);
  ui.showResult(false, player.state.stats, player.state.level, G.maxCombo);
}

function onBossDeath(e) {
  setTimeout(() => winGame(), 1400);
}

// ============================================================
// 主循环
// ============================================================
let last = performance.now();
let fpsAcc = 0, fpsCount = 0;

function loop(now) {
  requestAnimationFrame(loop);
  let dt = (now - last) / 1000;
  last = now;
  dt = Math.min(dt, 0.05);

  const active = G.running && !G.paused;

  if (active) {
    G.time += dt;
    if (G.prologue && G.prologueTick) G.prologueTick(dt);
    if (!G.prologue) {
      updateSpawns(dt);
      checkWaveClear();
    }

    player.update(dt, camera, 0.95);
    tryShoot(dt);
    projectiles.update(dt, G);
    enemies.update(dt, G);

    // 连击计时
    if (G.comboT > 0) {
      G.comboT -= dt;
      if (G.comboT <= 0) { G.combo = 0; }
    }

    // 死亡检测
    if (!player.state.alive && !G.over) loseGame();

    ui.updateBars(player);
    ui.updateCooldowns(player);
    ui.updateTimer(G.time);
  } else {
    // 暂停时也让相机跟随
    player.update(0.0001, camera, 0.95);
  }

  world.update(dt, camera.position);
  fx.update(dt);
  updateCamera(dt);
  ui.updateFloats(dt, camera, renderer);

  if (G.running && !G.paused) {
    ui.updateReticle(mouseScreen.x, mouseScreen.y, charging ? getCharge() : 0);
  }

  renderer.render(scene, camera);
}

// ============================================================
// 暴露给游戏逻辑的接口
// ============================================================
Object.assign(G, {
  player, enemies, projectiles, fx, ui, camera, scene, cards,
  shake, addCombo, dropXp, spawnEnemy: (t, p) => enemies.spawn(t, p, { hpMul: 1 + (G.wave - 1) * 0.14 }),
  onBossDeath
});

// ============================================================
// 启动
// ============================================================
function boot() {
  ui.hideLoading();
  // 预置相机
  camera.position.set(0, 11.5, 12.5);
  camera.lookAt(0, 1.2, 0);
  G.camTarget.set(0, 0, 0);

  document.getElementById('btnStart').addEventListener('click', () => startGame(false));
  document.getElementById('btnSkipPrologue').addEventListener('click', () => startGame(true));
  document.getElementById('btnRestart').addEventListener('click', () => {
    ui.el.result.classList.add('hidden');
    startGame(false);
  });
  document.getElementById('btnMenu').addEventListener('click', () => {
    ui.el.result.classList.add('hidden');
    enemies.clear();
    projectiles.clear();
    ui.setHudVisible(false);
    ui.showMenu();
    G.mode = 'menu';
    G.running = false;
    G.over = false;
  });

  requestAnimationFrame(loop);
  window.__GAME = G;
}

boot();
