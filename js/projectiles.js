import * as THREE from 'three';
import { clamp, rand, TAU, dist2 } from './utils.js';
import { ELEMENTS, getCounterMult } from './elements.js';

// ---------- 弹体视觉工厂 ----------
function makeProjectileMesh(el) {
  let geo, mat;
  const cfg = ELEMENTS[el];
  const color = cfg ? cfg.color : 0xffffff;
  switch (el) {
    case 'fire':
      geo = new THREE.IcosahedronGeometry(0.42, 1);
      mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      break;
    case 'wind':
      geo = new THREE.ConeGeometry(0.24, 1.5, 5);
      mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
      break;
    case 'thunder':
      geo = new THREE.OctahedronGeometry(0.4, 0);
      mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      break;
    case 'water':
      geo = new THREE.SphereGeometry(0.68, 12, 10);
      mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, transparent: true, opacity: 0.92, roughness: 0.15, metalness: 0.1 });
      break;
    case 'wood':
      geo = new THREE.TetrahedronGeometry(0.3, 0);
      mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      break;
    default:
      geo = new THREE.SphereGeometry(0.3, 8, 6);
      mat = new THREE.MeshBasicMaterial({ color });
  }
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = false;
  // 辉光外壳
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false })
  );
  halo.scale.setScalar((cfg?.main?.radius ?? 0.4) * 2.6);
  m.add(halo);
  return m;
}

export function createProjectiles(scene, fx) {
  const list = [];
  const enemyBullets = [];
  const zones = [];   // 藤蔓 / 火海 / 蒸汽 等地面区域
  const pool = [];
  let idc = 0;

  const tmpV = new THREE.Vector3();

  // ---------- 发射 ----------
  function fire(player, opts = {}) {
    const st = player.state;
    const mainEl = opts.mainEl ?? st.mainEl;
    if (!mainEl) return null;
    const cfg = ELEMENTS[mainEl].main;
    const subEl = opts.subEl ?? st.subEl;

    const charge = opts.charge ?? 0;          // 0..1
    const dmgMul = (1 + charge * (cfg.chargeMult - 1)) * st.mods.damage;
    const count = (cfg.multi ?? 1) + (opts.multiBonus ?? 0);
    const baseAngle = st.facing;
    const originY = 1.0;

    const spawned = [];
    for (let i = 0; i < count; i++) {
      const spread = cfg.multi ? (i - (count - 1) / 2) * (cfg.multiSpread ?? 0.16) : 0;
      const a = baseAngle + spread + (opts.angleJitter ? rand(-opts.angleJitter, opts.angleJitter) : 0);
      const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      const start = new THREE.Vector3(st.pos.x, originY, st.pos.z).addScaledVector(dir, 0.65);

      const mesh = makeProjectileMesh(mainEl);
      mesh.position.copy(start);
      // 风弹朝向前方
      if (mainEl === 'wind') {
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      }
      scene.add(mesh);

      const p = {
        id: ++idc,
        el: mainEl,
        subEl,
        mesh,
        pos: start.clone(),
        dir: dir.clone(),
        speed: cfg.speed * st.mods.projSpeed * (1 + charge * 0.25),
        radius: cfg.radius * (1 + charge * 0.3),
        damage: cfg.damage * dmgMul * (opts.damageMul ?? 1),
        baseDamage: cfg.damage,
        dmgMul,
        life: cfg.range / (cfg.speed * st.mods.projSpeed),
        maxLife: cfg.range / (cfg.speed * st.mods.projSpeed),
        pierce: (cfg.pierce ?? 0) + st.mods.pierceBonus + (opts.pierceBonus ?? 0),
        hitIds: new Set(),
        splash: (cfg.splash ?? 0) * st.mods.splash,
        splashRatio: cfg.splashRatio ?? 0,
        bounce: (cfg.bounce ?? 0) + (opts.bounceBonus ?? 0),
        homing: (cfg.homing ?? 0) * st.mods.homing,
        homingRange: cfg.homingRange ?? 20,
        slow: cfg.slow ?? 0,
        slowDur: cfg.slowDur ?? 0,
        rangeFalloff: cfg.rangeFalloff,
        charge,
        trail: [],
        isSub: false,
        wobble: rand(TAU),
        alive: true
      };
      list.push(p);
      spawned.push(p);
    }

    st.stats.shots += spawned.length;
    // 枪口特效
    const col = ELEMENTS[mainEl].color;
    fx.burst(new THREE.Vector3(st.pos.x, 1.05, st.pos.z), col, 4, { speed: 4, size: 0.08, dur: 0.25 });
    st.recoil = 1;
    return spawned;
  }

  // ---------- 命中处理 ----------
  function onHit(p, enemy, game) {
    if (!p.alive) return;
    const st = game.player.state;
    const counter = getCounterMult(p.el, enemy.el);

    // 距离衰减/加成
    let distMul = 1;
    if (p.rangeFalloff) {
      const d = Math.hypot(p.pos.x - st.pos.x, p.pos.z - st.pos.z);
      const f = p.rangeFalloff;
      const t = clamp((d - f.nearDist) / Math.max(0.001, f.farDist - f.nearDist), 0, 1);
      distMul = f.near + (f.far - f.near) * t;
    }

    const crit = Math.random() < st.mods.critChance;
    const dmg = p.damage * distMul * counter * (crit ? st.mods.critMult : 1);
    const dealt = enemy.takeDamage(dmg, p.el, game);
    st.stats.hits++;
    st.stats.damageDealt += dealt;

    // 飘字
    game.ui.floatDamage(enemy.pos, Math.round(dealt), p.el, crit);
    // 命中特效
    const col = ELEMENTS[p.el].color;
    fx.burst(p.pos, col, crit ? 14 : 7, { speed: crit ? 10 : 6.5, size: 0.12, dur: 0.4 });
    fx.shockwave(p.pos, col, crit ? 1.9 : 1.1, 0.3, { opacity: 0.7 });

    // 溅射
    if (p.splash > 0 && p.splashRatio > 0) {
      fx.shockwave(new THREE.Vector3(p.pos.x, 0.1, p.pos.z), col, p.splash, 0.42);
      fx.burst(new THREE.Vector3(p.pos.x, 0.35, p.pos.z), col, 12, { speed: 9, size: 0.14, up: 0.6 });
      for (const e of game.enemies) {
        if (!e.alive || e === enemy) continue;
        const d = dist2(e.pos.x, e.pos.z, p.pos.x, p.pos.z);
        if (d < p.splash + e.radius) {
          const splashDmg = dmg * p.splashRatio * (1 - d / (p.splash + e.radius) * 0.5);
          const sd = e.takeDamage(splashDmg, p.el, game);
          st.stats.damageDealt += sd;
          game.ui.floatDamage(e.pos, Math.round(sd), p.el, false, 0.8);
          applySubOnHit(p.subEl, e, p, game, splashDmg);
        }
      }
    }

    // 元素连锁：雷弹弹跳
    if (p.el === 'thunder' && p.bounce > 0) {
      const next = findNearestEnemy(p.pos, p.bounceRange ?? 9, game, p.hitIds);
      if (next) {
        fx.lightning(p.pos, next.pos, ELEMENTS.thunder.color, 7, 0.16);
        p.bounce--;
        p.hitIds.add(enemy.id);
        p.dir.copy(tmpV.subVectors(next.pos, p.pos).setY(0).normalize());
        p.damage *= 0.82;
        p.pos.y = next.pos.y + 0.9;
        p.life = 0.8;
        p.maxLife = 0.8;
        return; // 不销毁
      }
    }

    // 主位附加效果
    if (p.el === 'water') {
      enemy.applySlow(p.slow, p.slowDur, game);
    }

    // 辅位效果
    applySubOnHit(p.subEl, enemy, p, game, dmg);

    // 同系进化：火主+火辅 灼烧翻倍已由 applySub 处理（栈上限提升）
    // 穿透
    if (p.pierce > 0 && !p.hitIds.has(enemy.id)) {
      p.hitIds.add(enemy.id);
      p.pierce--;
      return; // 继续飞
    }
    p.alive = false;
  }

  // ---------- 辅位命中效果 ----------
  function applySubOnHit(subEl, enemy, p, game, dmg) {
    if (!subEl) return;
    const st = game.player.state;
    const sc = ELEMENTS[subEl].sub;
    const mainEl = p.el;

    switch (subEl) {
      case 'fire': {
        const isFireMain = mainEl === 'fire';
        const maxStacks = sc.maxStacks + (isFireMain ? 5 : 0);
        enemy.addBurn(sc.dps * st.mods.burnDps * (isFireMain ? 1.35 : 1), sc.duration, maxStacks, game);
        break;
      }
      case 'wind': {
        const n = sc.count + (mainEl === 'wind' ? 2 : 0);
        for (let i = 0; i < n; i++) {
          const a = rand(TAU);
          const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
          const mesh = makeProjectileMesh('wind');
          mesh.scale.setScalar(0.6);
          const start = p.pos.clone();
          mesh.position.copy(start);
          scene.add(mesh);
          list.push({
            id: ++idc, el: 'wind', subEl: null, mesh, pos: start.clone(), dir,
            speed: sc.speed, radius: sc.radius,
            damage: dmg * sc.damageRatio, baseDamage: dmg * sc.damageRatio, dmgMul: 1,
            life: sc.life, maxLife: sc.life, pierce: 1, hitIds: new Set(),
            splash: 0, splashRatio: 0, bounce: 0, homing: 0, homingRange: 0,
            slow: 0, slowDur: 0, rangeFalloff: null, charge: 0, trail: [],
            isSub: true, wobble: rand(TAU), alive: true
          });
        }
        break;
      }
      case 'thunder': {
        const dur = sc.duration * st.mods.freeze;
        enemy.applyParalyze(dur, game);
        // 同系：额外落雷
        if (mainEl === 'thunder') {
          fx.lightning(new THREE.Vector3(enemy.pos.x, 9, enemy.pos.z), enemy.pos, ELEMENTS.thunder.color, 6, 0.2);
          const bonus = dmg * 0.4;
          enemy.takeDamage(bonus, 'thunder', game);
        }
        break;
      }
      case 'water': {
        const gain = sc.shieldGain * (mainEl === 'water' ? 1.8 : 1);
        game.player.addShield(gain);
        game.ui.floatHeal(game.player.state.pos, Math.round(gain));
        break;
      }
      case 'wood': {
        addZone({
          kind: 'vine', pos: new THREE.Vector3(enemy.pos.x, 0, enemy.pos.z),
          radius: sc.radius * (mainEl === 'wood' ? 1.3 : 1),
          duration: sc.duration, dps: sc.dps, slow: sc.slow, el: 'wood'
        }, game);
        break;
      }
    }
  }

  // ---------- 地面区域 ----------
  function addZone(z, game) {
    const col = ELEMENTS[z.el] ? ELEMENTS[z.el].color : 0x7ad14a;
    let mesh;
    if (z.kind === 'vine') {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: 0x3f8f2a, emissive: 0x2f6b1f, emissiveIntensity: 0.7, roughness: 0.8 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + rand(-0.3, 0.3);
        const r = rand(0.2, z.radius * 0.85);
        const h = rand(0.7, 1.9);
        const thorn = new THREE.Mesh(new THREE.ConeGeometry(0.1, h, 4), mat);
        thorn.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
        thorn.rotation.z = rand(-0.3, 0.3);
        g.add(thorn);
      }
      const base = new THREE.Mesh(
        new THREE.CircleGeometry(z.radius, 20),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
      );
      base.rotation.x = -Math.PI / 2;
      base.position.y = 0.03;
      g.add(base);
      mesh = g;
    } else {
      mesh = new THREE.Mesh(
        new THREE.CircleGeometry(z.radius, 24),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })
      );
      mesh.rotation.x = -Math.PI / 2;
    }
    mesh.position.copy(z.pos);
    scene.add(mesh);
    zones.push({ ...z, mesh, t: 0, tickT: 0, alive: true });
  }

  function updateZones(dt, game) {
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i];
      z.t += dt;
      z.tickT += dt;
      if (z.mesh.material) z.mesh.material.opacity = 0.3 * (1 - z.t / z.duration) + 0.06;
      else z.mesh.children.forEach(c => { if (c.material && c.material.transparent) c.material.opacity = 0.18 * (1 - z.t / z.duration) + 0.04; });

      if (z.tickT >= 0.35) {
        z.tickT = 0;
        for (const e of game.enemies) {
          if (!e.alive) continue;
          if (dist2(e.pos.x, e.pos.z, z.pos.x, z.pos.z) < z.radius + e.radius) {
            const d = e.takeDamage(z.dps * 0.35, z.el, game);
            game.player.state.stats.damageDealt += d;
            if (z.slow) e.applySlow(z.slow, 0.6, game);
          }
        }
      }
      if (z.t >= z.duration) {
        scene.remove(z.mesh);
        z.alive = false;
        zones.splice(i, 1);
      }
    }
  }

  function findNearestEnemy(pos, range, game, exclude) {
    let best = null, bd = range;
    for (const e of game.enemies) {
      if (!e.alive) continue;
      if (exclude && exclude.has(e.id)) continue;
      const d = dist2(e.pos.x, e.pos.z, pos.x, pos.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // ---------- 每帧更新 ----------
  function update(dt, game) {
    const st = game.player.state;

    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      if (!p.alive) { cleanup(p, i); continue; }
      p.life -= dt;

      // 追踪
      if (p.homing > 0) {
        const target = findNearestEnemy(p.pos, p.homingRange, game, null);
        if (target) {
          const desired = tmpV.subVectors(target.pos, p.pos).setY(0).normalize();
          p.dir.lerp(desired, clamp(p.homing * dt, 0, 1)).normalize();
        }
      }

      // 移动
      p.pos.addScaledVector(p.dir, p.speed * dt);
      p.mesh.position.copy(p.pos);

      // 风弹朝向
      if (p.el === 'wind') {
        p.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.dir);
      } else {
        p.mesh.rotation.y += dt * 6;
        p.mesh.rotation.x += dt * 4;
      }
      // 脉动
      const pulse = 1 + Math.sin((p.maxLife - p.life) * 22 + p.wobble) * 0.08;
      p.mesh.scale.setScalar(pulse);
      if (p.mesh.children[0]) {
        p.mesh.children[0].material.opacity = 0.18 + Math.sin((p.maxLife - p.life) * 15 + p.wobble) * 0.08;
      }

      // 拖尾
      if (Math.random() < 0.85) {
        p.trail.push({ pos: p.pos.clone(), t: 0 });
      }
      for (let k = p.trail.length - 1; k >= 0; k--) {
        p.trail[k].t += dt;
        if (p.trail[k].t > 0.18) p.trail.splice(k, 1);
      }

      // 边界
      const r = Math.hypot(p.pos.x, p.pos.z);
      if (r > 34) p.alive = false;

      // 命中检测
      for (const e of game.enemies) {
        if (!e.alive) continue;
        if (p.hitIds.has(e.id)) continue;
        const d = dist2(p.pos.x, p.pos.z, e.pos.x, e.pos.z);
        if (d < p.radius + e.radius && Math.abs(p.pos.y - e.pos.y - 0.8) < 1.8) {
          onHit(p, e, game);
          if (!p.alive) break;
        }
      }

      // 水弹拦截敌方弹幕
      if (p.el === 'water') {
        for (let b = enemyBullets.length - 1; b >= 0; b--) {
          const eb = enemyBullets[b];
          if (dist2(p.pos.x, p.pos.z, eb.pos.x, eb.pos.z) < p.radius + eb.radius) {
            fx.burst(eb.pos, 0x3aa0ff, 8, { speed: 6, size: 0.1 });
            removeEnemyBullet(b);
            p.pierce = Math.max(0, p.pierce - 1);
          }
        }
      }

      if (p.life <= 0) p.alive = false;
      if (!p.alive) cleanup(p, i);
    }

    updateZones(dt, game);
    updateEnemyBullets(dt, game);
  }

  function cleanup(p, idx) {
    scene.remove(p.mesh);
    p.mesh.traverse?.(o => { if (o.material) o.material.dispose?.(); o.geometry?.dispose?.(); });
    list.splice(idx, 1);
  }

  // ---------- 敌方弹幕 ----------
  function spawnEnemyBullet(pos, dir, opts = {}) {
    const radius = opts.radius ?? 0.32;
    const color = opts.color ?? 0xff4466;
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
      speed: opts.speed ?? 12, damage: opts.damage ?? 8,
      life: opts.life ?? 4.5, radius, color,
      homing: opts.homing ?? 0, turn: 0
    });
  }

  function updateEnemyBullets(dt, game) {
    const st = game.player.state;
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const b = enemyBullets[i];
      b.life -= dt;
      b.turn += dt;
      if (b.homing > 0 && st.alive) {
        const desired = tmpV.set(st.pos.x - b.pos.x, 0, st.pos.z - b.pos.z).normalize();
        b.dir.lerp(desired, clamp(b.homing * dt, 0, 1)).normalize();
      }
      b.pos.addScaledVector(b.dir, b.speed * dt);
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.y += dt * 4;

      const r = Math.hypot(b.pos.x, b.pos.z);
      if (r > 36 || b.life <= 0) { removeEnemyBullet(i); continue; }

      if (st.alive && dist2(b.pos.x, b.pos.z, st.pos.x, st.pos.z) < b.radius + 0.55) {
        const dealt = game.player.damage(b.damage);
        if (dealt > 0) {
          game.ui.floatDamage(st.pos, Math.round(dealt), 'enemy', false);
          game.shake(0.35);
          fx.burst(new THREE.Vector3(st.pos.x, 1, st.pos.z), 0xff3355, 10, { speed: 7, size: 0.12 });
        } else {
          // 被无敌帧躲过
          fx.burst(new THREE.Vector3(st.pos.x, 1, st.pos.z), 0x63d8ff, 5, { speed: 5, size: 0.09 });
        }
        removeEnemyBullet(i);
      }
    }
  }

  function removeEnemyBullet(i) {
    const b = enemyBullets[i];
    scene.remove(b.mesh);
    b.mesh.traverse?.(o => { if (o.material) o.material.dispose?.(); o.geometry?.dispose?.(); });
    enemyBullets.splice(i, 1);
  }

  // ---------- 清空 ----------
  function clear() {
    for (const p of list) scene.remove(p.mesh);
    list.length = 0;
    while (enemyBullets.length) removeEnemyBullet(enemyBullets.length - 1);
    for (const z of zones) scene.remove(z.mesh);
    zones.length = 0;
  }

  // ---------- 爆发技能：全屏元素风暴 ----------
  function elementalBurst(player, game) {
    const st = player.state;
    if (!st.mainEl) return;
    const mainColor = ELEMENTS[st.mainEl].color;
    const subColor = st.subEl ? ELEMENTS[st.subEl].color : mainColor;

    fx.shockwave(new THREE.Vector3(st.pos.x, 0.15, st.pos.z), mainColor, 16, 0.85);
    fx.shockwave(new THREE.Vector3(st.pos.x, 0.2, st.pos.z), subColor, 22, 1.1, { opacity: 0.6 });
    fx.burst(new THREE.Vector3(st.pos.x, 1.2, st.pos.z), mainColor, 40, { speed: 22, size: 0.22, dur: 0.9 });
    fx.rise(new THREE.Vector3(st.pos.x, 0.2, st.pos.z), subColor, 26, {});

    const radius = 16;
    for (const e of game.enemies) {
      if (!e.alive) continue;
      const d = dist2(e.pos.x, e.pos.z, st.pos.x, st.pos.z);
      if (d < radius) {
        const dmg = 90 * st.mods.damage * (1 - d / radius * 0.5);
        const dealt = e.takeDamage(dmg, st.mainEl, game);
        st.stats.damageDealt += dealt;
        game.ui.floatDamage(e.pos, Math.round(dealt), st.mainEl, true);
        e.applyParalyze(1.4, game);
        if (st.subEl) applySubOnHit(st.subEl, e, { el: st.mainEl, subEl: st.subEl, pos: e.pos.clone(), damage: dmg }, game, dmg);
      }
    }
    // 清掉敌方弹幕
    while (enemyBullets.length) {
      const b = enemyBullets[enemyBullets.length - 1];
      fx.burst(b.pos, mainColor, 3, { speed: 4, size: 0.08 });
      removeEnemyBullet(enemyBullets.length - 1);
    }
    game.shake(0.9);
  }

  return {
    list, enemyBullets, zones,
    fire, update, clear, spawnEnemyBullet, elementalBurst, addZone
  };
}
