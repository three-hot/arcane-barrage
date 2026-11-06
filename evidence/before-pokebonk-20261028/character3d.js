// Original procedural cartoon mage: soft bean silhouette, folded hat and comet brooch.
// Public rig keys and six elemental accessory families remain compatible.
import * as THREE from 'three';
import { paintMaterial } from './painterly.js';

const TAU = Math.PI * 2;

// ============================================================
// 六系规格（完全取自 AB08-character.json）
// ============================================================
export const ELEMENT_SPEC = {
  fire: {
    name: '炎相',
    robe: 0xf37755, trim: 0xff5a2b, core: 0xff8a4a,
    emissive: 2.2, eyes: 0xff6b3d, eyesName: '橙红',
    floaterKind: 'spark', floaterCount: 3, floaterName: '小火星环绕肩部',
    staffKind: 'burningOrb', staffName: '燃烧的火球'
  },
  wind: {
    name: '风相',
    robe: 0x43c9ac, trim: 0x4fe3a1, core: 0x7dffc4,
    emissive: 1.8, eyes: 0x4fe3a1, eyesName: '翠绿',
    floaterKind: 'blade', floaterCount: 2, floaterName: '风刃绕身旋转',
    staffKind: 'windRing', staffName: '旋转的风环'
  },
  thunder: {
    name: '雷相',
    robe: 0x9874e8, trim: 0xb46cff, core: 0xd4a5ff,
    emissive: 2.6, eyes: 0xe8d8ff, eyesName: '紫白',
    floaterKind: 'arc', floaterCount: 2, floaterName: '电弧在肩与手之间跳动',
    staffKind: 'thunderBall', staffName: '悬浮雷球带电弧'
  },
  water: {
    name: '水相',
    robe: 0x4caee5, trim: 0x3aa0ff, core: 0x7dccff,
    emissive: 1.6, eyes: 0x7dccff, eyesName: '浅蓝',
    floaterKind: 'drop', floaterCount: 3, floaterName: '水滴缓慢漂浮',
    staffKind: 'waterOrb', staffName: '旋转的水球'
  },
  wood: {
    name: '木相',
    robe: 0x91bd4c, trim: 0x7ad14a, core: 0xb0f07a,
    emissive: 1.5, eyes: 0xc8f08a, eyesName: '黄绿',
    floaterKind: 'leaf', floaterCount: 2, floaterName: '叶子绕身飘落',
    staffKind: 'spruit', staffName: '发芽的木质杖头'
  },
  earth: {
    name: '土相',
    robe: 0xe5ae51, trim: 0xc9a227, core: 0xe8c25a,
    emissive: 1.4, eyes: 0xe8c25a, eyesName: '琥珀',
    floaterKind: 'rock', floaterCount: 3, floaterName: '碎石缓慢旋转',
    staffKind: 'rockCluster', staffName: '悬浮的岩块'
  }
};

// ============================================================
// 悬浮物工厂：六系各不同
// ============================================================
function makeFloater(kind, material) {
  let geo;
  switch (kind) {
    case 'spark': geo = new THREE.TetrahedronGeometry(0.045, 0); break;
    case 'blade': geo = new THREE.OctahedronGeometry(0.075, 0); break;
    case 'arc':   geo = new THREE.BoxGeometry(0.02, 0.11, 0.02); break;
    case 'drop':  geo = new THREE.SphereGeometry(0.05, 6, 5); break;
    case 'leaf':  geo = new THREE.TetrahedronGeometry(0.07, 0); break;
    case 'rock':  geo = new THREE.DodecahedronGeometry(0.055, 0); break;
    default:      geo = new THREE.OctahedronGeometry(0.05, 0);
  }
  const m = new THREE.Mesh(geo, material);
  if (kind === 'blade') m.scale.set(0.35, 1, 0.35);
  if (kind === 'leaf') m.scale.set(1, 0.25, 1);
  return m;
}

// ============================================================
// 法杖头工厂：六系各不同
// ============================================================
function makeStaffHead(kind, trimMat, glowMat) {
  const g = new THREE.Group();
  let core;

  switch (kind) {
    case 'burningOrb': {
      core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.10, 1), glowMat);
      g.add(core);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 4), trimMat);
        flame.position.set(Math.cos(a) * 0.09, 0.05, Math.sin(a) * 0.09);
        flame.rotation.x = Math.sin(a) * 0.5;
        flame.rotation.z = Math.cos(a) * 0.5;
        g.add(flame);
      }
      break;
    }
    case 'windRing': {
      core = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), glowMat);
      g.add(core);
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 4, 14), trimMat);
      const ring2 = ring1.clone();
      ring2.rotation.x = Math.PI / 2;
      g.add(ring1, ring2);
      g.userData.spinRings = [ring1, ring2];
      break;
    }
    case 'thunderBall': {
      core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.095, 0), glowMat);
      g.add(core);
      const arcs = [];
      for (let i = 0; i < 4; i++) {
        const arc = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.14, 0.014), trimMat);
        const a = (i / 4) * TAU;
        arc.position.set(Math.cos(a) * 0.11, 0, Math.sin(a) * 0.11);
        arc.rotation.z = Math.PI / 2;
        arc.rotation.y = a;
        g.add(arc);
        arcs.push(arc);
      }
      g.userData.arcs = arcs;
      break;
    }
    case 'waterOrb': {
      core = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), glowMat);
      g.add(core);
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.135, 10, 8),
        new THREE.MeshBasicMaterial({ color: trimMat.color, transparent: true, opacity: 0.3, depthWrite: false })
      );
      g.add(shell);
      g.userData.shell = shell;
      break;
    }
    case 'spruit': {
      const woodMat = paintMaterial(new THREE.MeshStandardMaterial({ color: 0x3a2a18, roughness: 0.9, flatShading: true }));
      core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), woodMat);
      g.add(core);
      for (let i = 0; i < 2; i++) {
        const leaf = new THREE.Mesh(new THREE.TetrahedronGeometry(0.075, 0), trimMat);
        leaf.scale.set(1, 0.2, 1);
        leaf.position.set(i === 0 ? 0.10 : -0.10, 0.06, 0);
        leaf.rotation.z = i === 0 ? -0.5 : 0.5;
        g.add(leaf);
      }
      break;
    }
    case 'rockCluster': {
      const rockMat = paintMaterial(new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 0.95, flatShading: true }));
      core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), rockMat);
      g.add(core);
      for (let i = 0; i < 2; i++) {
        const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.05, 0), rockMat);
        const a = i * Math.PI;
        r.position.set(Math.cos(a) * 0.13, Math.sin(a) * 0.06, Math.sin(a) * 0.13);
        g.add(r);
      }
      const glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), trimMat);
      g.add(glow);
      break;
    }
    default:
      core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), glowMat);
      g.add(core);
  }

  g.userData.core = core;
  return g;
}

// ============================================================
// 构建角色（严格按规格的部件划分）
// ============================================================
export function buildCharacter(el = 'fire') {
  const spec = ELEMENT_SPEC[el] || ELEMENT_SPEC.fire;
  const root = new THREE.Group();
  root.name = 'CometBeanMage';
  const cloth = color => paintMaterial(new THREE.MeshStandardMaterial({ color, roughness: 0.96, metalness: 0 }));
  const M = {
    robe: cloth(spec.robe), trim: paintMaterial(new THREE.MeshStandardMaterial({ color: spec.trim,
      emissive: spec.trim, emissiveIntensity: spec.emissive, roughness: 0.78 })),
    glow: new THREE.MeshBasicMaterial({ color: spec.core }),
    skin: cloth(0xffd8ad), wood: cloth(0x77517d),
    cream: cloth(0xffefcb), ink: cloth(0x292b54), pink: cloth(0xf6959b)
  };
  // Shared low-resolution smooth geometry keeps the toy-like volumes inexpensive.
  const ball = new THREE.SphereGeometry(1, 8, 5);
  function bean(parent, mat, x, y, z, sx, sy, sz) {
    const m = new THREE.Mesh(ball, mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    m.castShadow = true; parent.add(m); return m;
  }
  function ring(parent, mat, radius, tube, y) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 4, 12), mat);
    m.rotation.x = Math.PI / 2; m.position.y = y; parent.add(m); return m;
  }
  const hips = new THREE.Group(); hips.position.y = 0.92; root.add(hips);
  const skirt = bean(hips, M.robe, 0, -0.09, 0, 0.37, 0.34, 0.30);
  ring(hips, M.cream, 0.31, 0.035, -0.27);
  const spine = new THREE.Group(); hips.add(spine);
  bean(spine, M.robe, 0, 0.23, 0, 0.29, 0.31, 0.25);
  bean(spine, M.cream, 0, 0.37, 0.02, 0.34, 0.095, 0.28);
  // A little asymmetric scarf tail and luminous comet clasp identify this mage.
  const scarfTail = bean(spine, M.cream, -0.19, 0.20, 0.25, 0.085, 0.20, 0.035);
  scarfTail.rotation.z = -0.25;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.075), M.glow);
  core.position.set(0.04, 0.31, 0.265); spine.add(core);
  const coreHalo = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.018, 6, 14), M.cream);
  coreHalo.position.copy(core.position); spine.add(coreHalo);
  const neck = new THREE.Group(); neck.position.y = 0.47; spine.add(neck);
  const headGroup = new THREE.Group(); neck.add(headGroup);
  bean(headGroup, M.skin, 0, 0.17, 0.015, 0.30, 0.285, 0.26);
  bean(headGroup, M.wood, 0, 0.34, -0.04, 0.30, 0.14, 0.23);
  for (const side of [-1, 1]) {
    bean(headGroup, M.skin, side * 0.29, 0.16, 0, 0.065, 0.09, 0.075);
    bean(headGroup, M.wood, side * 0.21, 0.32, 0.13, 0.10, 0.13, 0.10);
    bean(headGroup, M.pink, side * 0.18, 0.115, 0.225, 0.065, 0.035, 0.015);
  }
  const eyes = [];
  for (const side of [-1, 1]) {
    bean(headGroup, M.ink, side * 0.105, 0.19, 0.248, 0.041, 0.063, 0.018);
    const iris = bean(headGroup, new THREE.MeshBasicMaterial({ color: spec.eyes }),
      side * 0.105, 0.19, 0.264, 0.022, 0.036, 0.009);
    eyes.push(iris);
    bean(headGroup, M.cream, side * 0.105 - 0.009, 0.211, 0.273, 0.009, 0.012, 0.005);
  }
  bean(headGroup, M.skin, 0, 0.12, 0.273, 0.044, 0.038, 0.041);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.009, 4, 10, Math.PI), M.wood);
  smile.rotation.z = Math.PI; smile.position.set(0, 0.062, 0.258); headGroup.add(smile);
  bean(headGroup, M.robe, 0, 0.405, -0.005, 0.43, 0.065, 0.36);
  ring(headGroup, M.cream, 0.275, 0.032, 0.47);
  // A bent soft cone ends in an oversized cream pom, rather than a rigid needle.
  const hatCone = new THREE.Group(); hatCone.position.set(0, 0.45, -0.015); headGroup.add(hatCone);
  const hatBase = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.28, 0.33, 14), M.robe);
  hatBase.position.set(-0.04, 0.13, 0); hatBase.rotation.z = 0.24; hatBase.castShadow = true; hatCone.add(hatBase);
  const fold = bean(hatCone, M.robe, -0.15, 0.29, 0, 0.19, 0.115, 0.115);
  fold.rotation.z = -0.45;
  bean(hatCone, M.cream, -0.29, 0.235, 0.015, 0.085, 0.085, 0.085);
  const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.075), M.trim);
  badge.position.set(0.09, 0.51, 0.245); badge.scale.set(1, 1, 0.3); headGroup.add(badge);
  // Cape stays behind the legs so the alternating boot poses remain visible.
  const cape = bean(spine, M.robe, 0, -0.04, -0.20, 0.40, 0.37, 0.16);
  const capeTrim = bean(spine, M.cream, 0, -0.31, -0.22, 0.31, 0.055, 0.10);
  function makeArm(side) {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 0.29, 0.32, 0); spine.add(shoulder);
    bean(shoulder, M.robe, side * 0.025, -0.11, 0, 0.13, 0.19, 0.13);
    const elbow = new THREE.Group(); elbow.position.y = -0.23; shoulder.add(elbow);
    bean(elbow, M.robe, 0, -0.08, 0, 0.105, 0.13, 0.10);
    ring(elbow, M.cream, 0.082, 0.026, -0.16);
    const hand = bean(elbow, M.skin, 0, -0.21, 0.01, 0.085, 0.085, 0.08);
    return { shoulder, elbow, hand };
  }
  const armL = makeArm(-1), armR = makeArm(1);
  function makeLeg(side) {
    const hip = new THREE.Group(); hip.position.set(side * 0.16, -0.24, 0); hips.add(hip);
    bean(hip, M.ink, 0, -0.10, 0, 0.08, 0.145, 0.08);
    const knee = new THREE.Group(); knee.position.y = -0.21; hip.add(knee);
    bean(knee, M.cream, 0, -0.20, 0, 0.075, 0.18, 0.075);
    const boot = bean(knee, M.wood, 0, -0.35, 0.045, 0.12, 0.10, 0.18);
    bean(knee, M.cream, 0, -0.285, 0, 0.105, 0.045, 0.10);
    return { hip, knee, boot };
  }
  const legL = makeLeg(-1), legR = makeLeg(1);
  const staff = new THREE.Group(); staff.position.set(0, -0.18, 0.045); armR.elbow.add(staff);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.035, 1.26, 10), M.wood);
  shaft.position.y = 0.35; shaft.castShadow = true; staff.add(shaft);
  ring(staff, M.cream, 0.038, 0.014, 0.12);
  const staffHead = makeStaffHead(spec.staffKind, M.trim, M.glow); staffHead.position.y = 1.04; staff.add(staffHead);
  const staffHalo = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8),
    new THREE.MeshBasicMaterial({ color: spec.core, transparent: true, opacity: 0.14, depthWrite: false }));
  staffHalo.position.y = 1.04; staff.add(staffHalo);
  const staffLight = new THREE.PointLight(spec.trim, 1.1, 5, 2); staffLight.position.y = 1.04; staff.add(staffLight);
  const floaters = [];
  for (let i = 0; i < spec.floaterCount; i++) {
    const f = makeFloater(spec.floaterKind, M.trim);
    Object.assign(f.userData, { orbit: i / spec.floaterCount * TAU, r: 0.58, baseY: 1.10 + i * 0.14, phase: i * 1.7 });
    root.add(f); floaters.push(f);
  }
  armL.shoulder.rotation.z = 0.14; armR.shoulder.rotation.z = -0.14; armR.elbow.rotation.x = -0.40;
  return { root, hips, spine, neck, headGroup, armL, armR, legL, legR,
    staff, staffHead, staffLight, staffHalo, core, coreHalo,
    skirt, cape, capeTrim, hatCone, floaters, materials: M, spec, eyes };
}



// Runtime states keep the original input units: seconds for hurt/dash/dead,
// normalized casting strength, and radians for the caller-driven walk phase.
export function animateCharacter(rig, dt, state) {
  const t = state.time || 0, casting = state.casting || 0;
  const hurt = state.hurt || 0, dead = state.dead || 0, dash = state.dash || 0;
  if (dead > 0) {
    const k = Math.min(1, dead / 1.2);
    if (k < 0.45) {
      const p = k / 0.45;
      rig.hips.position.y = 0.92 - p * 0.42;
      rig.spine.rotation.x = p * 0.55;
      rig.legL.hip.rotation.x = -p * 1.2; rig.legR.hip.rotation.x = -p;
      rig.legL.knee.rotation.x = p * 1.8; rig.legR.knee.rotation.x = p * 1.6;
    } else {
      const p = (k - 0.45) / 0.55;
      rig.root.scale.setScalar(Math.max(0.01, 1 - p));
      rig.root.position.y = p * 0.4; rig.root.rotation.y += dt * 3;
    }
    return;
  }
  rig.root.scale.setScalar(1); rig.root.position.y = 0;
  const cycle = state.walkPhase || 0, sw = Math.sin(cycle), sw2 = -sw;
  const amp = state.moving ? 1 : 0;
  rig.legL.hip.rotation.x = sw * 0.48 * amp;
  rig.legR.hip.rotation.x = sw2 * 0.48 * amp;
  rig.legL.knee.rotation.x = Math.max(0, -sw) * 1.1 * amp;
  rig.legR.knee.rotation.x = Math.max(0, -sw2) * 1.1 * amp;
  const bob = amp ? Math.abs(Math.sin(cycle * 2)) * 0.045 : Math.sin(t * 1.6) * 0.010;
  rig.hips.position.y = 0.92 + bob; rig.hips.rotation.z = sw * 0.035 * amp;
  rig.spine.rotation.x = amp * 0.09 + casting * 0.05;
  rig.spine.rotation.z = sw * (amp ? 0.045 : 0.018);
  rig.spine.rotation.y = sw * (amp ? 0.10 : 0.02);
  rig.neck.rotation.z = -rig.spine.rotation.z * 0.7;
  rig.neck.rotation.y = -rig.spine.rotation.y * 0.5;
  rig.neck.rotation.x = amp ? -0.04 : Math.sin(t * 0.9) * 0.025;
  rig.hatCone.rotation.z = Math.sin(t * 2.4 + 0.6) * 0.035 + sw * 0.055 * amp;
  rig.cape.rotation.z = sw * (amp ? 0.06 : 0.02); rig.cape.rotation.x = -amp * 0.05;
  rig.capeTrim.rotation.copy(rig.cape.rotation);
  rig.skirt.rotation.z = sw * (amp ? 0.05 : 0.015); rig.skirt.rotation.x = amp * 0.04;
  rig.armL.shoulder.rotation.x = sw2 * 0.55 * amp;
  rig.armL.shoulder.rotation.z = 0.14 + Math.abs(sw) * 0.08 * amp;
  rig.armL.elbow.rotation.x = -0.18 - Math.abs(sw2) * 0.35 * amp;
  const lift = casting * 1.05;
  rig.armR.shoulder.rotation.x = -lift + sw * 0.12 * amp;
  rig.armR.shoulder.rotation.z = -0.14 - lift * 0.22;
  rig.armR.elbow.rotation.x = -0.40 - lift * 0.55;
  rig.staff.rotation.x = -casting * 0.30 + Math.sin(t * 1.4) * 0.02;
  rig.staff.rotation.z = Math.sin(t * 1.1) * 0.025;
  if (dash > 0) {
    const k = Math.min(1, dash / 0.18);
    rig.spine.rotation.x += k * 0.45; rig.root.rotation.z = k * 0.15;
  } else rig.root.rotation.z *= 0.85;
  if (hurt > 0) {
    const k = Math.min(1, hurt / 0.15);
    rig.spine.rotation.x = -0.42 * k; rig.neck.rotation.x = 0.18 * k;
    rig.hatCone.rotation.z -= 0.22 * k; rig.armL.shoulder.rotation.z += 0.28 * k;
    rig.materials.robe.emissive.setRGB(1, 0.08, 0.08);
    rig.materials.robe.emissiveIntensity = k * 1.8;
  } else {
    rig.materials.robe.emissive.setRGB(0, 0, 0); rig.materials.robe.emissiveIntensity = 0;
  }
  rig.core.rotation.y += dt * 2.4; rig.core.rotation.x += dt * 1.2;
  rig.coreHalo.rotation.z += dt * 1.5;
  const sh = rig.staffHead;
  if (sh.userData.spinRings) {
    sh.userData.spinRings[0].rotation.x += dt * 3; sh.userData.spinRings[1].rotation.z += dt * 3;
  }
  if (sh.userData.arcs) sh.userData.arcs.forEach((a, i) => {
    a.material.emissiveIntensity = Math.sin(t * 18 + i) > 0.4 ? 3.5 : 0.5;
  });
  if (sh.userData.shell) sh.userData.shell.rotation.y += dt * 1.2;
  if (sh.userData.core) sh.userData.core.rotation.y += dt * 2;
  for (const f of rig.floaters) {
    const kind = rig.spec.floaterKind;
    f.userData.orbit += dt * (kind === 'blade' ? 2.6 : 1.3);
    f.position.x = Math.cos(f.userData.orbit) * f.userData.r;
    f.position.z = Math.sin(f.userData.orbit) * f.userData.r;
    if (kind === 'leaf') {
      f.position.y = f.userData.baseY - ((t * 0.25 + f.userData.phase) % 0.7) * 0.4;
      f.rotation.x += dt * 1.6; f.rotation.z += dt * 1.1;
    } else if (kind === 'arc') {
      f.position.y = f.userData.baseY + Math.sin(t * 14 + f.userData.phase) * 0.12;
      f.rotation.z = Math.sin(t * 20 + f.userData.phase) * 1.5;
    } else if (kind === 'drop') {
      f.position.y = f.userData.baseY + Math.sin(t * 1.4 + f.userData.phase) * 0.08;
    } else if (kind === 'spark') {
      f.position.y = f.userData.baseY + Math.sin(t * 3.5 + f.userData.phase) * 0.07;
      f.rotation.x += dt * 4; f.rotation.y += dt * 5;
    } else {
      f.position.y = f.userData.baseY + Math.sin(t * 2 + f.userData.phase) * 0.06;
      f.rotation.x += dt * (kind === 'blade' ? 6 : 2); f.rotation.y += dt * (kind === 'blade' ? 8 : 3);
    }
  }
}

export function applyElement(rig, el) {
  const spec = ELEMENT_SPEC[el];
  if (!spec || rig.spec === spec) return;
  rig.spec = spec;
  const M = rig.materials;
  M.robe.color.setHex(spec.robe); M.trim.color.setHex(spec.trim);
  M.trim.emissive.setHex(spec.trim); M.trim.emissiveIntensity = spec.emissive;
  M.glow.color.setHex(spec.core);
  rig.eyes.forEach(e => e.material.color.setHex(spec.eyes));
  rig.staffLight.color.setHex(spec.trim); rig.staffHalo.material.color.setHex(spec.core);
  const old = rig.staffHead, oldPos = old.position.clone();
  rig.staff.remove(old);
  const shared = new Set(Object.values(M));
  const geometries = new Set(), materials = new Set();
  old.traverse(o => { if (o.geometry) geometries.add(o.geometry); if (o.material && !shared.has(o.material)) materials.add(o.material); });
  geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
  rig.staffHead = makeStaffHead(spec.staffKind, M.trim, M.glow);
  rig.staffHead.position.copy(oldPos); rig.staff.add(rig.staffHead);
  rig.floaters.forEach(f => { rig.root.remove(f); f.geometry.dispose(); });
  rig.floaters.length = 0;
  for (let i = 0; i < spec.floaterCount; i++) {
    const f = makeFloater(spec.floaterKind, M.trim);
    Object.assign(f.userData, { orbit: i / spec.floaterCount * TAU, r: 0.58, baseY: 1.10 + i * 0.14, phase: i * 1.7 });
    rig.root.add(f); rig.floaters.push(f);
  }
}


