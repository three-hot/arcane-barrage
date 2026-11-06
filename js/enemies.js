import * as THREE from 'three';
import { clamp, rand, TAU, dist2, damp } from './utils.js';
import { ELEMENTS } from './elements.js';

let idc = 0;

// ---------- 敌人类型定义 ----------
export const ENEMY_TYPES = {
  slime: {
    name: '炎爆史莱姆', el: 'fire', hp: 46, radius: 0.85, speed: 2.9, damage: 9,
    xp: 8, color: 0xff5a2b, emissive: 0xff3a10, height: 0.9,
    behavior: 'charger', telegraph: 0.85, chargeSpeed: 13,
    desc: '蓄力后直线冲锋'
  },
  wisp: {
    name: '风灵', el: 'wind', hp: 32, radius: 0.62, speed: 4.6, damage: 7,
    xp: 7, color: 0x4fe3a1, emissive: 0x2fd88a, height: 1.3,
    behavior: 'orbiter', orbitR: 9, fireCd: 1.9, bulletSpeed: 14,
    desc: '环绕飞行并射击'
  },
  warden: {
    name: '雷卫', el: 'thunder', hp: 74, radius: 1.0, speed: 2.2, damage: 12,
    xp: 13, color: 0xb46cff, emissive: 0x8f3aff, height: 1.6,
    behavior: 'turret', fireCd: 2.4, bulletSpeed: 11, burst: 3,
    desc: '远程三连雷球'
  },
  tide: {
    name: '潮汐兽', el: 'water', hp: 96, radius: 1.15, speed: 3.1, damage: 14,
    xp: 16, color: 0x3aa0ff, emissive: 0x1f7ae0, height: 1.1,
    behavior: 'chaser', shieldHp: 40,
    desc: '带护盾的追击者，需破盾'
  },
  ent: {
    name: '枯木守卫', el: 'wood', hp: 130, radius: 1.3, speed: 1.5, damage: 17,
    xp: 22, color: 0x7ad14a, emissive: 0x4fa82a, height: 2.0,
    behavior: 'tank', slamRange: 4.2, slamCd: 2.8, telegraph: 0.9,
    desc: '缓慢但重击，近身砸地'
  },
  // Boss
  boss: {
    name: '五行聚合体', el: null, hp: 1400, radius: 2.4, speed: 1.9, damage: 22,
    xp: 200, color: 0xffd35c, emissive: 0xffaa22, height: 3.2,
    behavior: 'boss', fireCd: 1.5, bulletSpeed: 13,
    desc: '五系混合，阶段转换'
  }
};

// ---------- 敌人网格工厂 ----------
function buildMesh(type) {
  const cfg = ENEMY_TYPES[type];
  const g = new THREE.Group();
  const col = cfg.color;
  const mat = new THREE.MeshStandardMaterial({
    color: col, emissive: cfg.emissive, emissiveIntensity: 0.85,
    roughness: 0.42, metalness: 0.3
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1428, roughness: 0.8, metalness: 0.2 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  let body, eyeL, eyeR;
  switch (type) {
    case 'slime': {
      body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), mat);
      body.scale.set(1, 0.82, 1);
      body.position.y = 0.7;
      eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), eyeMat);
      eyeL.position.set(-0.26, 0.86, 0.68);
      eyeR = eyeL.clone(); eyeR.position.x = 0.26;
      g.add(eyeL, eyeR);
      break;
    }
    case 'wisp': {
      body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), mat);
      body.position.y = 1.3;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.1, 5), mat);
      tail.position.y = 0.6; tail.rotation.x = Math.PI;
      g.add(tail);
      eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), eyeMat);
      eyeL.position.set(-0.17, 1.35, 0.4);
      eyeR = eyeL.clone(); eyeR.position.x = 0.17;
      g.add(eyeL, eyeR);
      break;
    }
    case 'warden': {
      body = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), mat);
      body.position.y = 1.5;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.8, 1.0, 6), darkMat);
      base.position.y = 0.5;
      g.add(base);
      // 环绕碎片
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.22, 0), mat);
        s.position.set(Math.cos(i / 3 * TAU) * 0.95, 1.5, Math.sin(i / 3 * TAU) * 0.95);
        s.userData.orbit = i / 3 * TAU;
        s.userData.isShard = true;
        g.add(s);
      }
      eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), eyeMat);
      eyeL.position.set(0, 1.5, 0.7);
      g.add(eyeL);
      break;
    }
    case 'tide': {
      body = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), mat);
      body.scale.set(1.15, 0.9, 1.15);
      body.position.y = 0.95;
      // 水壳
      const shell = new THREE.Mesh(new THREE.SphereGeometry(1.3, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0x63d8ff, transparent: true, opacity: 0.22, depthWrite: false }));
      shell.position.y = 0.95;
      shell.userData.isShell = true;
      g.add(shell);
      eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), eyeMat);
      eyeL.position.set(-0.36, 1.15, 0.9);
      eyeR = eyeL.clone(); eyeR.position.x = 0.36;
      g.add(eyeL, eyeR);
      break;
    }
    case 'ent': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.6, 1.9, 7), mat);
      trunk.position.y = 0.95;
      g.add(trunk);
      body = trunk;
      // 枝干
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 1.3, 4), mat);
        br.position.set(Math.cos(a) * 0.5, 2.0, Math.sin(a) * 0.5);
        br.rotation.z = Math.cos(a) * 0.6;
        br.rotation.x = -Math.sin(a) * 0.6;
        g.add(br);
      }
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 0), new THREE.MeshStandardMaterial({
        color: 0x2f6b1f, emissive: 0x1f4a12, emissiveIntensity: 0.6, roughness: 0.9
      }));
      crown.position.y = 2.5;
      g.add(crown);
      eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd35c }));
      eyeL.position.set(-0.22, 1.4, 0.5);
      eyeR = eyeL.clone(); eyeR.position.x = 0.22;
      g.add(eyeL, eyeR);
      break;
    }
    case 'boss': {
      body = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), mat);
      body.position.y = 2.6;
      // 五色环绕
      const cols = [0xff5a2b, 0x4fe3a1, 0xb46cff, 0x3aa0ff, 0x7ad14a];
      for (let i = 0; i < 5; i++) {
        const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0),
          new THREE.MeshBasicMaterial({ color: cols[i] }));
        o.position.set(Math.cos(i / 5 * TAU) * 3.1, 2.6, Math.sin(i / 5 * TAU) * 3.1);
        o.userData.orbit = i / 5 * TAU;
        o.userData.isShard = true;
        o.userData.shardColor = cols[i];
        g.add(o);
      }
      // 底柱
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.6, 1.4, 8), darkMat);
      pillar.position.y = 0.7;
      g.add(pillar);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.07, 8, 40),
        new THREE.MeshBasicMaterial({ color: 0xffd35c, transparent: true, opacity: 0.6 }));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 2.6;
      halo.userData.isHalo = true;
      g.add(halo);
      eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3355 }));
      eyeL.position.set(-0.55, 2.85, 1.7);
      eyeR = eyeL.clone(); eyeR.position.x = 0.55;
      g.add(eyeL, eyeR);
      break;
    }
  }
  g.add(body);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// ---------- 敌人实例 ----------
export function createEnemy(type, pos, opts = {}) {
  const cfg = ENEMY_TYPES[type];
  const scale = opts.scale ?? 1;
  const mesh = buildMesh(type);
  mesh.scale.setScalar(scale);
  mesh.position.copy(pos);

  const e = {
    id: ++idc,
    type, cfg, mesh,
    pos: new THREE.Vector3(pos.x, 0, pos.z),
    vel: new THREE.Vector3(),
    hp: cfg.hp * (opts.hpMul ?? 1) * scale,
    maxHp: cfg.hp * (opts.hpMul ?? 1) * scale,
    shieldHp: (cfg.shieldHp ?? 0) * (opts.hpMul ?? 1) * scale,
    maxShieldHp: (cfg.shieldHp ?? 0) * (opts.hpMul ?? 1) * scale,
    radius: cfg.radius * scale,
    speed: cfg.speed,
    damage: cfg.damage * (opts.dmgMul ?? 1),
    el: cfg.el,
    xp: cfg.xp * scale,
    alive: true,
    slowT: 0, slowMul: 1,
    paralyzeT: 0,
    burnStacks: [],
    hitFlash: 0,
    attackT: rand(0.5, 2),
    state: 'idle',      // idle / telegraph / charge / recover
    stateT: 0,
    chargeDir: new THREE.Vector3(),
    orbitA: rand(TAU),
    slamT: 0,
    bobT: rand(TAU),
    knock: new THREE.Vector3(),
    spawned: 0,
    deadT: 0,
    isBoss: type === 'boss',
    phase: 0
  };
  return e;
}

// ---------- 敌人系统 ----------
export function createEnemies(scene, fx) {
  let enemies = [];

  function spawn(type, pos, opts) {
    const e = createEnemy(type, pos, opts);
    scene.add(e.mesh);
    // 出生特效
    const col = e.cfg.color;
    fx.shockwave(new THREE.Vector3(pos.x, 0.1, pos.z), col, e.radius * 2.4, 0.5);
    fx.burst(new THREE.Vector3(pos.x, 0.6, pos.z), col, 10, { speed: 6, size: 0.12 });
    e.spawned = 0.4;
    enemies.push(e);
    return e;
  }

  function addBurn(e, dps, dur, maxStacks, game) {
    if (e.burnStacks.length >= maxStacks) {
      // 刷新最短的
      e.burnStacks.sort((a, b) => a.t - b.t);
      e.burnStacks[0].t = dur;
      e.burnStacks[0].dps = dps;
    } else {
      e.burnStacks.push({ dps, t: dur, tick: 0 });
    }
  }

  function applySlow(e, mul, dur) {
    e.slowMul = Math.min(e.slowMul, 1 - mul);
    e.slowT = Math.max(e.slowT, dur);
  }

  function applyParalyze(e, dur) {
    if (e.isBoss) dur *= 0.35;
    e.paralyzeT = Math.max(e.paralyzeT, dur);
  }

  function damage(e, amount, el, game) {
    if (!e.alive) return 0;
    let dmg = amount;
    // 护盾
    if (e.shieldHp > 0) {
      const absorbed = Math.min(e.shieldHp, dmg);
      e.shieldHp -= absorbed;
      dmg -= absorbed;
      if (e.shieldHp <= 0) {
        fx.shockwave(e.pos, 0x63d8ff, e.radius * 2.2, 0.4);
        fx.burst(e.pos, 0x63d8ff, 14, { speed: 8, size: 0.12 });
      }
    }
    e.hp -= dmg;
    e.hitFlash = 0.12;
    // 击退
    if (el && game) {
      const st = game.player.state;
      const dx = e.pos.x - st.pos.x, dz = e.pos.z - st.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const kb = e.isBoss ? 0.6 : 1.6;
      e.knock.x += dx / d * kb;
      e.knock.z += dz / d * kb;
    }
    if (e.hp <= 0) kill(e, game);
    return dmg;
  }

  function kill(e, game) {
    if (!e.alive) return;
    e.alive = false;
    e.deadT = 0;
    const col = e.cfg.color;
    fx.burst(new THREE.Vector3(e.pos.x, e.radius, e.pos.z), col, e.isBoss ? 60 : 18, {
      speed: e.isBoss ? 22 : 10, size: e.isBoss ? 0.3 : 0.16, dur: e.isBoss ? 1.2 : 0.6
    });
    fx.shockwave(new THREE.Vector3(e.pos.x, 0.1, e.pos.z), col, e.isBoss ? 12 : e.radius * 2.6, e.isBoss ? 1.2 : 0.45);
    fx.rise(new THREE.Vector3(e.pos.x, 0.2, e.pos.z), 0xffd35c, e.isBoss ? 30 : 6, {});
    if (game) {
      game.player.state.stats.kills++;
      game.addCombo();
      game.dropXp(new THREE.Vector3(e.pos.x, 0, e.pos.z), e.xp);
      game.shake(e.isBoss ? 1.2 : 0.16);
      if (e.isBoss) game.onBossDeath(e);
    }
  }

  // 碰撞分离：敌人之间不重叠
  function separate() {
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
          const wA = b.isBoss ? 1 : a.isBoss ? 0 : 0.5;
          const wB = a.isBoss ? 1 : b.isBoss ? 0 : 0.5;
          a.pos.x -= nx * push * wA * 2; a.pos.z -= nz * push * wA * 2;
          b.pos.x += nx * push * wB * 2; b.pos.z += nz * push * wB * 2;
        }
      }
    }
  }

  function update(dt, game) {
    const st = game.player.state;
    const time = game.time;

    for (const e of enemies) {
      if (!e.alive) {
        // 死亡动画
        e.deadT += dt;
        const k = clamp(e.deadT / 0.45, 0, 1);
        e.mesh.scale.setScalar((1 - k) * (e.isBoss ? 1 : 1));
        e.mesh.rotation.y += dt * 8;
        e.mesh.position.y = -k * 0.8;
        continue;
      }

      // 出生无敌
      if (e.spawned > 0) {
        e.spawned -= dt;
        const k = 1 - clamp(e.spawned / 0.4, 0, 1);
        e.mesh.scale.setScalar(k * 1.05);
      }

      // 状态计时
      if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowMul = 1; }
      if (e.paralyzeT > 0) e.paralyzeT -= dt;
      if (e.hitFlash > 0) e.hitFlash -= dt;

      // 灼烧
      if (e.burnStacks.length) {
        let totalDps = 0;
        for (let i = e.burnStacks.length - 1; i >= 0; i--) {
          const b = e.burnStacks[i];
          b.t -= dt;
          b.tick += dt;
          totalDps += b.dps;
          if (b.tick >= 0.4) {
            b.tick = 0;
            e.hp -= b.dps * 0.4;
            game.ui.floatDamage(e.pos, Math.round(b.dps * 0.4), 'fire', false, 0.65);
            if (Math.random() < 0.3) {
              fx.rise(new THREE.Vector3(e.pos.x + rand(-0.4, 0.4), 0.4, e.pos.z + rand(-0.4, 0.4)), 0xff5a2b, 1, {});
            }
          }
          if (b.t <= 0) e.burnStacks.splice(i, 1);
        }
        if (e.hp <= 0) { kill(e, game); continue; }
      }

      // 视觉
      e.mesh.position.set(e.pos.x, 0, e.pos.z);
      e.bobT += dt * 3;
      const bob = Math.sin(e.bobT) * 0.06;
      e.mesh.position.y = bob;

      // 朝向玩家
      const dxp = st.pos.x - e.pos.x, dzp = st.pos.z - e.pos.z;
      const distP = Math.hypot(dxp, dzp) || 1;
      const targetYaw = Math.atan2(dxp, dzp);
      if (e.paralyzeT <= 0 || e.isBoss) {
        e.mesh.rotation.y = damp(e.mesh.rotation.y, targetYaw, 6, dt);
      }

      // 受击闪白
      const bodyMeshes = e.mesh.children.filter(c => c.isMesh);
      for (const m of bodyMeshes) {
        if (m.material && m.material.emissiveIntensity !== undefined) {
          m.material.emissiveIntensity = e.hitFlash > 0 ? 3.2 : 0.85;
        }
      }

      // 环绕碎片动画
      e.mesh.traverse(o => {
        if (o.userData.isShard) {
          o.userData.orbit += dt * (e.isBoss ? 0.8 : 2.2);
          const R = e.isBoss ? 3.1 : 0.95;
          o.position.x = Math.cos(o.userData.orbit) * R;
          o.position.z = Math.sin(o.userData.orbit) * R;
          o.position.y = (e.isBoss ? 2.6 : 1.5) + Math.sin(o.userData.orbit * 2) * 0.3;
        }
        if (o.userData.isHalo) {
          o.rotation.z += dt * 1.2;
          o.rotation.x = Math.PI / 2 + Math.sin(time * 0.8) * 0.2;
        }
        if (o.userData.isShell) {
          const s = e.maxShieldHp > 0 ? clamp(e.shieldHp / e.maxShieldHp, 0, 1) : 0;
          o.material.opacity = 0.08 + s * 0.2;
          o.scale.setScalar(1 + Math.sin(time * 2) * 0.03);
        }
      });

      // 击退衰减
      e.pos.x += e.knock.x * dt * 8;
      e.pos.z += e.knock.z * dt * 8;
      e.knock.multiplyScalar(Math.exp(-9 * dt));

      // 麻痹/减速
      const canMove = e.paralyzeT <= 0;
      const spd = e.speed * (canMove ? 1 : 0) * e.slowMul;

      // ---- 行为 ----
      const beh = e.cfg.behavior;
      if (beh === 'charger') {
        e.attackT -= dt;
        if (e.state === 'idle') {
          // 靠近
          e.pos.x += dxp / distP * spd * dt;
          e.pos.z += dzp / distP * spd * dt;
          if (e.attackT <= 0 && distP < 12) {
            e.state = 'telegraph'; e.stateT = e.cfg.telegraph;
            fx.groundRing(new THREE.Vector3(e.pos.x, 0, e.pos.z), 0xff5a2b, e.radius * 2.2, e.cfg.telegraph);
          }
        } else if (e.state === 'telegraph') {
          e.stateT -= dt;
          e.mesh.scale.setScalar(1 + Math.sin(e.stateT * 30) * 0.08);
          if (e.stateT <= 0) {
            e.state = 'charge'; e.stateT = 0.55;
            e.chargeDir.set(dxp / distP, 0, dzp / distP);
            fx.burst(new THREE.Vector3(e.pos.x, 0.5, e.pos.z), 0xff5a2b, 12, { speed: 8, size: 0.12 });
          }
        } else if (e.state === 'charge') {
          e.stateT -= dt;
          e.pos.x += e.chargeDir.x * e.cfg.chargeSpeed * dt;
          e.pos.z += e.chargeDir.z * e.cfg.chargeSpeed * dt;
          // 冲锋拖尾
          if (Math.random() < 0.7) fx.rise(new THREE.Vector3(e.pos.x, 0.3, e.pos.z), 0xff5a2b, 1, {});
          if (e.stateT <= 0) { e.state = 'idle'; e.attackT = rand(1.6, 2.6); e.mesh.scale.setScalar(1); }
        }
        // 碰撞玩家
        if (distP < e.radius + 0.6) {
          const dealt = game.player.damage(e.damage * (e.state === 'charge' ? 1.6 : 1));
          if (dealt > 0) { game.shake(0.4); game.ui.floatDamage(st.pos, Math.round(dealt), 'enemy', false); }
        }
      } else if (beh === 'orbiter') {
        // 环绕
        e.orbitA += dt * 0.7 * (e.slowMul);
        const targetR = e.cfg.orbitR;
        const curR = distP;
        const radialErr = targetR - curR;
        const tx = Math.cos(e.orbitA) * targetR;
        const tz = Math.sin(e.orbitA) * targetR;
        const dxT = st.pos.x + tx - e.pos.x;
        const dzT = st.pos.z + tz - e.pos.z;
        const dT = Math.hypot(dxT, dzT) || 1;
        e.pos.x += dxT / dT * spd * dt;
        e.pos.z += dzT / dT * spd * dt;

        e.attackT -= dt;
        if (e.attackT <= 0 && canMove) {
          e.attackT = e.cfg.fireCd;
          const bdir = new THREE.Vector3(dxp, 0, dzp).normalize();
          game.projectiles.spawnEnemyBullet(
            new THREE.Vector3(e.pos.x, 1.3, e.pos.z), bdir,
            { speed: e.cfg.bulletSpeed, damage: e.damage * 0.7, color: 0x4fe3a1, radius: 0.26 }
          );
        }
      } else if (beh === 'turret') {
        // 保持中距离
        if (distP > 13) { e.pos.x += dxp / distP * spd * dt; e.pos.z += dzp / distP * spd * dt; }
        else if (distP < 8) { e.pos.x -= dxp / distP * spd * dt; e.pos.z -= dzp / distP * spd * dt; }

        e.attackT -= dt;
        if (e.attackT <= 0 && canMove) {
          e.attackT = e.cfg.fireCd;
          const n = e.cfg.burst;
          for (let i = 0; i < n; i++) {
            setTimeout(() => {
              if (!e.alive) return;
              const bdir = new THREE.Vector3(
                game.player.state.pos.x - e.pos.x, 0, game.player.state.pos.z - e.pos.z
              ).normalize();
              bdir.x += rand(-0.06, 0.06); bdir.z += rand(-0.06, 0.06);
              game.projectiles.spawnEnemyBullet(
                new THREE.Vector3(e.pos.x, 1.6, e.pos.z), bdir,
                { speed: e.cfg.bulletSpeed, damage: e.damage * 0.55, color: 0xb46cff, radius: 0.3 }
              );
            }, i * 110);
          }
        }
      } else if (beh === 'chaser') {
        e.pos.x += dxp / distP * spd * dt;
        e.pos.z += dzp / distP * spd * dt;
        if (distP < e.radius + 0.7) {
          const dealt = game.player.damage(e.damage);
          if (dealt > 0) { game.shake(0.35); game.ui.floatDamage(st.pos, Math.round(dealt), 'enemy', false); }
        }
      } else if (beh === 'tank') {
        if (distP > e.cfg.slamRange * 0.85) {
          e.pos.x += dxp / distP * spd * dt;
          e.pos.z += dzp / distP * spd * dt;
        }
        e.attackT -= dt;
        if (e.attackT <= 0 && distP < e.cfg.slamRange && canMove) {
          e.state = 'telegraph'; e.stateT = e.cfg.telegraph;
          e.attackT = e.cfg.slamCd;
          fx.groundRing(new THREE.Vector3(e.pos.x, 0, e.pos.z), 0x7ad14a, e.cfg.slamRange, e.cfg.telegraph);
        }
        if (e.state === 'telegraph') {
          e.stateT -= dt;
          if (e.stateT <= 0) {
            e.state = 'idle';
            fx.shockwave(new THREE.Vector3(e.pos.x, 0.1, e.pos.z), 0x7ad14a, e.cfg.slamRange, 0.5);
            fx.burst(new THREE.Vector3(e.pos.x, 0.3, e.pos.z), 0x7ad14a, 18, { speed: 10, size: 0.16 });
            game.shake(0.5);
            if (distP < e.cfg.slamRange + 0.6) {
              const dealt = game.player.damage(e.damage);
              if (dealt > 0) game.ui.floatDamage(st.pos, Math.round(dealt), 'enemy', false);
            }
          }
        }
      } else if (beh === 'boss') {
        // Boss：阶段化
        const hpPct = e.hp / e.maxHp;
        const newPhase = hpPct > 0.66 ? 0 : hpPct > 0.33 ? 1 : 2;
        if (newPhase !== e.phase) {
          e.phase = newPhase;
          fx.shockwave(new THREE.Vector3(e.pos.x, 0.2, e.pos.z), 0xffd35c, 18, 1.2);
          fx.burst(new THREE.Vector3(e.pos.x, 2.6, e.pos.z), 0xffd35c, 40, { speed: 20, size: 0.28, dur: 1 });
          game.shake(1.0);
        }

        // 缓慢逼近
        if (distP > 6) {
          e.pos.x += dxp / distP * spd * dt;
          e.pos.z += dzp / distP * spd * dt;
        }
        e.attackT -= dt;
        if (e.attackT <= 0 && canMove) {
          e.attackT = e.cfg.fireCd - e.phase * 0.28;
          const pattern = Math.floor(rand(0, e.phase >= 1 ? 3 : 2));
          if (pattern === 0) {
            // 环形弹幕
            const n = 14 + e.phase * 6;
            for (let i = 0; i < n; i++) {
              const a = (i / n) * TAU + time * 0.5;
              const bdir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
              game.projectiles.spawnEnemyBullet(
                new THREE.Vector3(e.pos.x, 2.4, e.pos.z), bdir,
                { speed: e.cfg.bulletSpeed, damage: e.damage * 0.42, color: 0xffd35c, radius: 0.32 }
              );
            }
            fx.shockwave(new THREE.Vector3(e.pos.x, 0.2, e.pos.z), 0xffd35c, 6, 0.5);
          } else if (pattern === 1) {
            // 三连追踪
            for (let i = 0; i < 3; i++) {
              setTimeout(() => {
                if (!e.alive) return;
                const bdir = new THREE.Vector3(
                  game.player.state.pos.x - e.pos.x, 0, game.player.state.pos.z - e.pos.z
                ).normalize();
                game.projectiles.spawnEnemyBullet(
                  new THREE.Vector3(e.pos.x, 2.4, e.pos.z), bdir,
                  { speed: e.cfg.bulletSpeed * 0.8, damage: e.damage * 0.5, color: 0xff6b3d, radius: 0.4, homing: 0.5 }
                );
              }, i * 220);
            }
          } else {
            // 召唤
            for (let i = 0; i < 3; i++) {
              const a = rand(TAU);
              const p = new THREE.Vector3(e.pos.x + Math.cos(a) * 4, 0, e.pos.z + Math.sin(a) * 4);
              game.spawnEnemy(rand() < 0.5 ? 'slime' : 'wisp', p);
            }
          }
        }
        if (distP < e.radius + 0.9) {
          const dealt = game.player.damage(e.damage * 0.6 * dt * 3);
          if (dealt > 0) game.shake(0.2);
        }
      }

      // 边界约束
      const r = Math.hypot(e.pos.x, e.pos.z);
      const LIM = 32;
      if (r > LIM) { e.pos.x *= LIM / r; e.pos.z *= LIM / r; }
    }

    separate();
  }

  function clear() {
    for (const e of enemies) scene.remove(e.mesh);
    enemies = [];
  }

  function aliveList() { return enemies.filter(e => e.alive); }

  return { spawn, damage, update, clear, aliveList, addBurn, applySlow, applyParalyze, get list() { return enemies; } };
}
