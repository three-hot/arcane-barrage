import * as THREE from 'three';
import { clamp, damp, TAU, rand, lerp } from './utils.js';

export function createPlayer(scene, fx) {
  const root = new THREE.Group();
  scene.add(root);

  // 身体：斗篷法师造型（用简单几何拼出，风格化）
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a2145, roughness: 0.62, metalness: 0.28 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x8f6bff, emissive: 0x5a34ff, emissiveIntensity: 1.6, roughness: 0.4 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x2b2440, roughness: 0.8 });

  const pivot = new THREE.Group();
  root.add(pivot);

  // 下摆（锥形斗篷）
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.25, 10, 1, true), bodyMat);
  robe.position.y = 0.62;
  robe.castShadow = true;
  pivot.add(robe);

  // 躯干
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.42, 4, 10), bodyMat);
  torso.position.y = 1.28;
  torso.castShadow = true;
  pivot.add(torso);

  // 头部
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), skinMat);
  head.position.y = 1.72;
  head.castShadow = true;
  pivot.add(head);

  // 兜帽
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.46, 10, 1, true), bodyMat);
  hood.position.y = 1.78;
  hood.rotation.x = -0.1;
  pivot.add(hood);

  // 肩饰
  const shoulderL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), trimMat);
  shoulderL.position.set(-0.33, 1.5, 0);
  pivot.add(shoulderL);
  const shoulderR = shoulderL.clone();
  shoulderR.position.x = 0.33;
  pivot.add(shoulderR);

  // 悬浮核心（胸口）
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshBasicMaterial({ color: 0xffd35c }));
  core.position.set(0, 1.34, 0.26);
  pivot.add(core);

  // 手臂（施法手）
  const armGroup = new THREE.Group();
  armGroup.position.set(0.34, 1.42, 0);
  pivot.add(armGroup);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.34, 3, 6), bodyMat);
  arm.position.y = -0.2;
  arm.rotation.z = -0.25;
  arm.castShadow = true;
  armGroup.add(arm);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), skinMat);
  hand.position.y = -0.42;
  armGroup.add(hand);

  // 施法光球
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xffd35c, transparent: true, opacity: 0 });
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), orbMat);
  orb.position.y = -0.5;
  armGroup.add(orb);
  const orbLight = new THREE.PointLight(0xffd35c, 0, 6, 2);
  orb.add(orbLight);

  // 脚下光环
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x8f6bff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const footRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 32), ringMat);
  footRing.rotation.x = -Math.PI / 2;
  footRing.position.y = 0.03;
  root.add(footRing);

  // 元素环绕点
  const orbitGroup = new THREE.Group();
  root.add(orbitGroup);
  const orbitOrbs = [];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
    orbitGroup.add(m);
    orbitOrbs.push({ mesh: m, a: (i / 5) * TAU });
  }

  const state = {
    pos: new THREE.Vector3(0, 0, 0),
    vel: new THREE.Vector3(),
    facing: 0,           // 朝向角（朝向鼠标方向）
    bodyYaw: 0,
    moveSpeed: 8.4,
    baseSpeed: 8.4,
    hp: 100, maxHp: 100,
    shield: 0, maxShield: 60,
    shieldDelay: 0,
    iframe: 0,           // 无敌帧
    dashCd: 0, dashMax: 1.6,
    dashActive: 0,
    dashDir: new THREE.Vector3(),
    burstCd: 0, burstMax: 9,
    blinkCd: 0, blinkMax: 5,
    alive: true,
    hurtFlash: 0,
    castPose: 0,         // 施法姿态插值
    recoil: 0,
    level: 1,
    xp: 0,
    xpNext: 30,
    // 元素
    mainEl: null, subEl: null,
    mainTier: 0, subTier: 0,
    // 数值修饰
    mods: {
      damage: 1, fireRate: 1, projSpeed: 1, critChance: 0.08, critMult: 1.9,
      shieldMax: 0, moveSpeed: 1, dashCd: 1, splash: 1, pierceBonus: 0,
      homing: 1, burnDps: 1, freeze: 1, lifesteal: 0, xpGain: 1
    },
    stats: { shots: 0, hits: 0, kills: 0, damageDealt: 0, timeAlive: 0 }
  };

  const keys = {};
  const input = {
    keys, mouse: new THREE.Vector2(0, 0), firing: false,
    moveVec: new THREE.Vector3(), aimDir: new THREE.Vector3(0, 0, -1),
    worldMouse: new THREE.Vector3(), charging: 0, chargeActive: false
  };

  let bobT = 0;

  function setElementVisual(mainEl, subEl, palette) {
    const mainColor = mainEl ? palette[mainEl].color : 0x8f6bff;
    const subColor = subEl ? palette[subEl].color : 0x8f6bff;
    ringMat.color.setHex(mainColor);
    core.material.color.setHex(mainColor);
    orbMat.color.setHex(mainColor);
    orbLight.color.setHex(mainColor);
    trimMat.emissive.setHex(mainColor);
    // 环绕球：主位亮、辅位暗
    let idx = 0;
    if (mainEl) { orbitOrbs[idx].mesh.material.color.setHex(mainColor); orbitOrbs[idx].mesh.visible = true; idx++; }
    if (subEl) { orbitOrbs[idx].mesh.material.color.setHex(subColor); orbitOrbs[idx].mesh.material.opacity = 0.55; orbitOrbs[idx].mesh.scale.setScalar(0.72); idx++; }
    for (let i = idx; i < 5; i++) orbitOrbs[i].mesh.visible = false;
  }

  function update(dt, camera, aimPlaneY = 0.9) {
    if (!state.alive) return;

    // ---- 输入方向（相机相对）----
    let ix = 0, iz = 0;
    if (keys['KeyW'] || keys['ArrowUp']) iz -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) iz += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) ix += 1;

    // 相机朝向投影到地面
    const camFwd = new THREE.Vector3();
    camera.getWorldDirection(camFwd);
    camFwd.y = 0; camFwd.normalize();
    const camRight = new THREE.Vector3().crossVectors(camFwd, new THREE.Vector3(0, 1, 0)).normalize().negate();

    const move = new THREE.Vector3();
    if (ix || iz) {
      move.addScaledVector(camFwd, -iz);
      move.addScaledVector(camRight, ix);
      move.normalize();
    }
    input.moveVec.copy(move);

    // ---- 瞄准：从相机射线打到 y=aimPlaneY 平面 ----
    const ray = new THREE.Raycaster();
    ray.setFromCamera(input.mouse, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -aimPlaneY);
    const hit = new THREE.Vector3();
    if (ray.ray.intersectPlane(plane, hit)) {
      input.worldMouse.copy(hit);
      const dx = hit.x - state.pos.x, dz = hit.z - state.pos.z;
      if (dx * dx + dz * dz > 0.04) {
        state.facing = Math.atan2(dx, dz);
      }
    }
    input.aimDir.set(Math.sin(state.facing), 0, Math.cos(state.facing));

    // ---- 移动 ----
    let speed = state.moveSpeed * state.mods.moveSpeed;
    if (input.charging > 0) speed *= 0.42;          // 蓄力时减速
    if (state.dashActive > 0) speed = 0;            // 冲刺中不响应输入

    if (state.dashActive > 0) {
      state.dashActive -= dt;
      const k = clamp(state.dashActive / 0.18, 0, 1);
      state.vel.copy(state.dashDir).multiplyScalar(34 * (0.45 + 0.55 * k));
      state.pos.addScaledVector(state.vel, dt);
      state.iframe = Math.max(state.iframe, 0.04);
    } else {
      const target = move.clone().multiplyScalar(speed);
      state.vel.x = damp(state.vel.x, target.x, 16, dt);
      state.vel.z = damp(state.vel.z, target.z, 16, dt);
      state.pos.addScaledVector(state.vel, dt);
    }

    // 边界
    const r = Math.hypot(state.pos.x, state.pos.z);
    const LIMIT = 32.4;
    if (r > LIMIT) {
      state.pos.x *= LIMIT / r;
      state.pos.z *= LIMIT / r;
      state.vel.multiplyScalar(0.2);
    }

    // ---- 朝向平滑 ----
    state.bodyYaw = state.bodyYaw + ((((state.facing - state.bodyYaw + Math.PI) % TAU) + TAU) % TAU - Math.PI) * Math.min(1, dt * 16);

    // ---- 计时器 ----
    if (state.dashCd > 0) state.dashCd -= dt;
    if (state.burstCd > 0) state.burstCd -= dt;
    if (state.blinkCd > 0) state.blinkCd -= dt;
    if (state.iframe > 0) state.iframe -= dt;
    if (state.hurtFlash > 0) state.hurtFlash -= dt;
    if (state.recoil > 0) state.recoil -= dt * 6;

    // 护盾衰减
    if (state.shield > 0) {
      if (state.shieldDelay > 0) state.shieldDelay -= dt;
      else state.shield = Math.max(0, state.shield - 1.2 * dt);
    }

    // ---- 视觉 ----
    root.position.copy(state.pos);
    root.rotation.y = state.bodyYaw;

    bobT += dt * (move.lengthSq() > 0.01 ? 11 : 3.2);
    const bob = Math.sin(bobT) * (move.lengthSq() > 0.01 ? 0.055 : 0.018);
    pivot.position.y = bob;
    pivot.rotation.z = Math.sin(bobT * 0.5) * 0.02;
    pivot.rotation.x = move.lengthSq() > 0.01 ? 0.06 : 0;

    // 施法姿态：手臂前伸 + 抬升
    const targetPose = input.charging > 0 ? 1 : (input.firing ? 0.7 : 0.15);
    state.castPose = damp(state.castPose, targetPose, 12, dt);
    armGroup.rotation.x = -1.25 * state.castPose + 0.1;
    armGroup.rotation.z = -0.15 + 0.1 * state.castPose;
    orbMat.opacity = state.castPose * 0.85;
    orb.scale.setScalar(0.6 + state.castPose * (input.charging > 0 ? 1.4 + input.charging * 1.2 : 0.7));

    // 核心旋转
    core.rotation.y += dt * 2.4;
    core.rotation.x += dt * 1.3;

    // 脚下光环
    footRing.material.opacity = 0.35 + Math.sin(bobT * 0.8) * 0.1 + state.castPose * 0.2;
    footRing.rotation.z += dt * 0.6;

    // 环绕球
    orbitGroup.position.y = 1.0 + Math.sin(bobT * 0.7) * 0.06;
    for (let i = 0; i < orbitOrbs.length; i++) {
      const o = orbitOrbs[i];
      if (!o.mesh.visible) continue;
      o.a += dt * (i === 0 ? 1.5 : -1.1);
      const R = i === 0 ? 0.72 : 0.9;
      o.mesh.position.set(Math.cos(o.a) * R, Math.sin(o.a * 2) * 0.12, Math.sin(o.a) * R);
    }

    // 受伤闪红
    if (state.hurtFlash > 0) {
      const f = state.hurtFlash / 0.22;
      bodyMat.emissive.setRGB(f * 0.9, 0, 0);
      bodyMat.emissiveIntensity = f;
    } else {
      bodyMat.emissiveIntensity = 0;
    }

    // 冲刺残影
    if (state.dashActive > 0 && Math.random() < 0.6) {
      fx.rise(new THREE.Vector3(state.pos.x, 0.2, state.pos.z), 0x8f6bff, 2, {});
    }

    state.stats.timeAlive += dt;
  }

  function damage(amount) {
    if (state.iframe > 0 || !state.alive) return 0;
    let remaining = amount;
    if (state.shield > 0) {
      const absorbed = Math.min(state.shield, remaining);
      state.shield -= absorbed;
      remaining -= absorbed;
      state.shieldDelay = 3.2;
    }
    if (remaining > 0) {
      state.hp -= remaining;
      state.hurtFlash = 0.22;
      state.iframe = 0.32;
      if (state.hp <= 0) { state.hp = 0; state.alive = false; }
    }
    return remaining;
  }

  function heal(amount) {
    state.hp = Math.min(state.maxHp, state.hp + amount);
  }

  function addShield(amount) {
    state.shield = Math.min(state.maxShield + state.mods.shieldMax, state.shield + amount);
    state.shieldDelay = Math.max(state.shieldDelay, 1.2);
  }

  function dash() {
    if (state.dashCd > 0 || !state.alive) return false;
    const dir = input.moveVec.lengthSq() > 0.01 ? input.moveVec.clone() : input.aimDir.clone();
    state.dashDir.copy(dir).normalize();
    state.dashActive = 0.18;
    state.dashCd = state.dashMax * state.mods.dashCd;
    state.iframe = 0.3;
    fx.shockwave(new THREE.Vector3(state.pos.x, 0.12, state.pos.z), 0x9b7bff, 2.6, 0.4);
    fx.burst(new THREE.Vector3(state.pos.x, 0.6, state.pos.z), 0x8f6bff, 10, { speed: 7, size: 0.1 });
    return true;
  }

  function blinkTo(target) {
    if (state.blinkCd > 0 || !state.alive) return false;
    fx.shockwave(new THREE.Vector3(state.pos.x, 0.12, state.pos.z), 0x63d8ff, 2.2, 0.35);
    fx.burst(new THREE.Vector3(state.pos.x, 0.9, state.pos.z), 0x63d8ff, 12, { speed: 6, size: 0.1 });
    state.pos.x = target.x; state.pos.z = target.z;
    const r = Math.hypot(state.pos.x, state.pos.z);
    if (r > 32) { state.pos.x *= 32 / r; state.pos.z *= 32 / r; }
    state.blinkCd = state.blinkMax;
    state.iframe = 0.25;
    fx.shockwave(new THREE.Vector3(state.pos.x, 0.12, state.pos.z), 0x9b7bff, 3, 0.45);
    fx.rise(new THREE.Vector3(state.pos.x, 0.3, state.pos.z), 0x63d8ff, 10, {});
    return true;
  }

  function addXp(n) {
    state.xp += n * state.mods.xpGain;
    let leveled = 0;
    while (state.xp >= state.xpNext) {
      state.xp -= state.xpNext;
      state.level++;
      state.xpNext = Math.round(30 * Math.pow(1.24, state.level - 1));
      leveled++;
    }
    return leveled;
  }

  function reset() {
    state.pos.set(0, 0, 0);
    state.vel.set(0, 0, 0);
    state.hp = state.maxHp;
    state.shield = 0;
    state.alive = true;
    state.iframe = 0;
    state.dashCd = 0; state.burstCd = 0; state.blinkCd = 0;
    state.dashActive = 0;
    state.level = 1; state.xp = 0; state.xpNext = 30;
    state.stats = { shots: 0, hits: 0, kills: 0, damageDealt: 0, timeAlive: 0 };
    state.bodyYaw = 0; state.facing = 0;
  }

  return {
    root, state, input, pivot, armGroup,
    update, damage, heal, addShield, dash, blinkTo, addXp, reset,
    setElementVisual, orb, orbMat
  };
}
