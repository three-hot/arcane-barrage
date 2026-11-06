import * as THREE from 'three';
import { GLTFLoader } from './jsm/loaders/GLTFLoader.js';

// ============================================================
// 四种风格的法师模型生成器
// 每个生成器返回一个 Group，共享同一套骨架位置，只改外观
// ============================================================

const TAU = Math.PI * 2;

// ---------- 通用骨架位置 ----------
const SK = {
  footY: 0,
  robeTop: 1.25,
  torsoY: 1.28,
  headY: 1.72,
  hoodY: 1.78,
  handY: 1.0
};

// ============================================================
// 风格 A：低多边形 + 强发光（当前原型风格，打磨版）
// 特征：几何体拼装、无描边、发光靠 emissive
// ============================================================
function buildLowPolyGlow() {
  const g = new THREE.Group();

  const robeMat = new THREE.MeshStandardMaterial({
    color: 0x4a3d70, emissive: 0x1a1030, emissiveIntensity: 0.6, roughness: 0.62, metalness: 0.28, flatShading: true
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xff8a4a, emissive: 0xff5a2b, emissiveIntensity: 4.5, roughness: 0.35, flatShading: true
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x2b2440, roughness: 0.8, flatShading: true });

  // 下摆：8 边锥，比原版 10 边更硬朗
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.3, 8, 1, true), robeMat);
  robe.position.y = 0.65;
  g.add(robe);

  // 镶边：底部发光环
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.035, 6, 16), trimMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.04;
  g.add(hem);

  // 躯干
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.42, 4, 8), robeMat);
  torso.position.y = SK.torsoY;
  g.add(torso);

  // 头部
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), skinMat);
  head.position.y = SK.headY;
  g.add(head);

  // 兜帽：尖锥
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.31, 0.52, 8, 1, true), robeMat);
  hood.position.y = SK.hoodY + 0.04;
  g.add(hood);

  // 兜帽尖的发光点
  const hoodTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), trimMat);
  hoodTip.position.y = SK.hoodY + 0.32;
  g.add(hoodTip);

  // 眼睛：两个发光小球（俯视时唯一能看到的细节）
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd35c });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), eyeMat);
  eyeL.position.set(-0.08, SK.headY + 0.02, 0.21);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.08;
  g.add(eyeL, eyeR);

  // 肩饰
  const shL = new THREE.Mesh(new THREE.OctahedronGeometry(0.15), trimMat);
  shL.position.set(-0.34, 1.5, 0);
  const shR = shL.clone(); shR.position.x = 0.34;
  g.add(shL, shR);

  // 胸口核心
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), trimMat);
  core.position.set(0, 1.34, 0.26);
  g.add(core);

  // 手臂
  const armMat = robeMat;
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.34, 3, 6), armMat);
  arm.position.set(0.34, 1.22, 0);
  arm.rotation.z = -0.22;
  g.add(arm);
  const hand = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), skinMat);
  hand.position.set(0.4, 0.98, 0.06);
  g.add(hand);

  // 法杖
  const staffMat = new THREE.MeshStandardMaterial({ color: 0x1a1428, roughness: 0.9, flatShading: true });
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.035, 1.7, 5), staffMat);
  staff.position.set(0.46, 1.0, 0.06);
  staff.rotation.z = -0.08;
  g.add(staff);
  const staffHead = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), trimMat);
  staffHead.position.set(0.5, 1.88, 0.06);
  g.add(staffHead);

  // 杖头光晕
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xff5a2b, transparent: true, opacity: 0.18, depthWrite: false }));
  halo.position.copy(staffHead.position);
  g.add(halo);

  // 脚下光环
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.68, 28),
    new THREE.MeshBasicMaterial({ color: 0xff5a2b, transparent: true, opacity: 0.5,
      side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  g.add(ring);

  return g;
}

// ============================================================
// 风格 B：扁平色块 + 描边
// 特征：几乎无光影（纯色）、加描边线、色块分明
// ============================================================
function buildFlatOutline() {
  const g = new THREE.Group();

  const C_ROBE = 0x3b2f63;
  const C_TRIM = 0xffd35c;
  const C_SKIN = 0x1f1a30;
  const C_LINE = 0x0a0812;

  const flatMat = (color) => new THREE.MeshBasicMaterial({ color });
  const lineMat = new THREE.LineBasicMaterial({ color: C_LINE, linewidth: 2 });

  // 描边辅助函数：用 EdgesGeometry 加黑线
  function outline(mesh, threshold = 30) {
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, threshold), lineMat);
    edges.position.copy(mesh.position);
    edges.rotation.copy(mesh.rotation);
    edges.scale.copy(mesh.scale);
    return edges;
  }

  // 下摆
  const robeGeo = new THREE.ConeGeometry(0.55, 1.3, 7, 1, true);
  const robe = new THREE.Mesh(robeGeo, flatMat(C_ROBE));
  robe.position.y = 0.65;
  g.add(robe, outline(robe, 20));

  // 躯干
  const torsoGeo = new THREE.CapsuleGeometry(0.3, 0.42, 2, 7);
  const torso = new THREE.Mesh(torsoGeo, flatMat(C_ROBE));
  torso.position.y = SK.torsoY;
  g.add(torso, outline(torso, 25));

  // 头部
  const headGeo = new THREE.IcosahedronGeometry(0.24, 0);
  const head = new THREE.Mesh(headGeo, flatMat(C_SKIN));
  head.position.y = SK.headY;
  g.add(head, outline(head, 20));

  // 兜帽
  const hoodGeo = new THREE.ConeGeometry(0.31, 0.52, 7, 1, true);
  const hood = new THREE.Mesh(hoodGeo, flatMat(C_TRIM));
  hood.position.y = SK.hoodY + 0.04;
  g.add(hood, outline(hood, 20));

  // 眼睛：两个亮色方块
  const eyeMat = flatMat(0xff5a2b);
  const eyeL = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.07), eyeMat);
  eyeL.position.set(-0.08, SK.headY + 0.02, 0.215);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.08;
  g.add(eyeL, eyeR);

  // 肩
  const shL = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), flatMat(C_TRIM));
  shL.position.set(-0.34, 1.5, 0);
  const shR = shL.clone(); shR.position.x = 0.34;
  g.add(shL, outline(shL, 20), shR, outline(shR, 20));

  // 手臂
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.34, 2, 6), flatMat(C_ROBE));
  arm.position.set(0.34, 1.22, 0);
  arm.rotation.z = -0.22;
  g.add(arm, outline(arm, 30));

  // 法杖
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.035, 1.7, 5), flatMat(0x2a2438));
  staff.position.set(0.46, 1.0, 0.06);
  g.add(staff, outline(staff, 30));
  const staffHead = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), flatMat(C_TRIM));
  staffHead.position.set(0.5, 1.88, 0.06);
  g.add(staffHead, outline(staffHead, 20));

  // 地面阴影圈（代替脚下光环）
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  g.add(shadow);

  return g;
}

// ============================================================
// 风格 C：抽象几何 + 粒子
// 特征：角色不是一个「人」，而是一组漂浮的几何体 + 光带
// ============================================================
function buildAbstractGeo() {
  const g = new THREE.Group();

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xff9a5a, emissive: 0xff5a2b, emissiveIntensity: 5.0,
    roughness: 0.2, metalness: 0.6, flatShading: true
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1a1028, roughness: 0.5, metalness: 0.8, flatShading: true
  });

  // 主体：竖立的八面体，代替躯干
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), coreMat);
  body.position.y = 1.15;
  body.scale.set(1, 1.5, 1);
  g.add(body);

  // 外部壳：更大的透明八面体
  const shell = new THREE.Mesh(new THREE.OctahedronGeometry(0.78, 0),
    new THREE.MeshBasicMaterial({ color: 0xff8a4a, transparent: true, opacity: 0.12,
      wireframe: false, depthWrite: false }));
  shell.position.y = 1.15;
  shell.scale.set(1, 1.4, 1);
  g.add(shell);

  // 外壳线框
  const wire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.82, 0)),
    new THREE.LineBasicMaterial({ color: 0xffb07a, transparent: true, opacity: 0.55 })
  );
  wire.position.y = 1.15;
  wire.scale.set(1, 1.4, 1);
  g.add(wire);

  // 环绕碎片：三个小四面体
  const shards = [];
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.11, 0), darkMat);
    s.userData.orbit = (i / 3) * TAU;
    s.userData.r = 0.75;
    s.userData.y = 1.3 + i * 0.15;
    g.add(s);
    shards.push(s);
  }

  // 顶部核心（「头」的位置）
  const topCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), coreMat);
  topCore.position.y = 1.95;
  g.add(topCore);

  // 顶部光束
  const beamGeo = new THREE.CylinderGeometry(0.02, 0.16, 0.9, 6, 1, true);
  const beam = new THREE.Mesh(beamGeo,
    new THREE.MeshBasicMaterial({ color: 0xff5a2b, transparent: true, opacity: 0.28,
      side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 2.5;
  g.add(beam);

  // 底部能量盘
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 32),
    new THREE.MeshBasicMaterial({ color: 0xff5a2b, transparent: true, opacity: 0.22,
      side: THREE.DoubleSide, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.02;
  g.add(disc);

  const discRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd35c, transparent: true, opacity: 0.6,
      side: THREE.DoubleSide, depthWrite: false }));
  discRing.rotation.x = -Math.PI / 2;
  discRing.position.y = 0.03;
  g.add(discRing);

  // 粒子云
  const pCount = 40;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const a = Math.random() * TAU;
    const r = 0.4 + Math.random() * 0.7;
    pPos[i * 3] = Math.cos(a) * r;
    pPos[i * 3 + 1] = 0.3 + Math.random() * 2.0;
    pPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({
    color: 0xffb07a, size: 0.07, transparent: true, opacity: 0.8, depthWrite: false
  }));
  g.add(pts);

  g.userData.animate = (t) => {
    shards.forEach((s, i) => {
      s.userData.orbit += 0.012;
      s.position.x = Math.cos(s.userData.orbit) * s.userData.r;
      s.position.z = Math.sin(s.userData.orbit) * s.userData.r;
      s.position.y = s.userData.y + Math.sin(t * 2 + i) * 0.08;
      s.rotation.x += 0.02;
      s.rotation.y += 0.03;
    });
    wire.rotation.y += 0.004;
    shell.rotation.y -= 0.003;
    pts.rotation.y += 0.006;
  };

  return g;
}

// ============================================================
// 风格 D：赛璐璐 3D
// 特征：分层次明暗（两个色阶）、有描边、色彩饱和
// 用自定义 ShaderMaterial 模拟赛璐璐着色
// ============================================================
function buildCelShaded() {
  const g = new THREE.Group();

  // 赛璐璐着色 shader
  const celVertex = `
    varying vec3 vNormal;
    varying vec3 vViewPos;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vViewPos = mv.xyz;
      gl_Position = projectionMatrix * mv;
    }
  `;
  const celFragment = `
    uniform vec3 uBase;
    uniform vec3 uShadow;
    uniform vec3 uLight;
    uniform vec3 uRim;
    varying vec3 vNormal;
    varying vec3 vViewPos;
    void main() {
      vec3 N = normalize(vNormal);
      vec3 L = normalize(uLight);
      vec3 V = normalize(-vViewPos);

      float ndl = dot(N, L);
      // 两阶色：明 / 暗
      vec3 col = ndl > 0.15 ? uBase : uShadow;

      // 边缘光
      float rim = 1.0 - max(0.0, dot(N, V));
      rim = smoothstep(0.55, 0.95, rim);
      col += uRim * rim * 1.4;

      // 硬高光
      vec3 H = normalize(L + V);
      float spec = dot(N, H);
      if (spec > 0.92) col += vec3(1.0) * 0.55;

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function celMat(base, shadow, rim) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uBase: { value: new THREE.Color(base) },
        uShadow: { value: new THREE.Color(shadow) },
        uLight: { value: new THREE.Vector3(0.5, 0.9, 0.6).normalize() },
        uRim: { value: new THREE.Color(rim) }
      },
      vertexShader: celVertex,
      fragmentShader: celFragment
    });
  }

  const robeMat = celMat(0x7a63b8, 0x2a2450, 0xff8a4a);
  const trimMat = celMat(0xff8a4a, 0xa03018, 0xffe88a);
  const skinMat = celMat(0x6a5a8a, 0x2a2440, 0xa898d8);

  const lineMat = new THREE.LineBasicMaterial({ color: 0x05030a });

  function outline(mesh, threshold = 25) {
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, threshold), lineMat);
    edges.position.copy(mesh.position);
    edges.rotation.copy(mesh.rotation);
    edges.scale.copy(mesh.scale);
    return edges;
  }

  // 下摆
  const robeGeo = new THREE.ConeGeometry(0.55, 1.3, 9, 2, true);
  const robe = new THREE.Mesh(robeGeo, robeMat);
  robe.position.y = 0.65;
  g.add(robe, outline(robe, 22));

  // 躯干
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.42, 3, 9), robeMat);
  torso.position.y = SK.torsoY;
  g.add(torso, outline(torso, 28));

  // 头部
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skinMat);
  head.position.y = SK.headY;
  g.add(head, outline(head, 30));

  // 兜帽
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.31, 0.52, 9, 1, true), robeMat);
  hood.position.y = SK.hoodY + 0.04;
  g.add(hood, outline(hood, 22));

  // 兜帽边缘发光条
  const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.022, 5, 18), trimMat);
  hoodRim.rotation.x = Math.PI / 2;
  hoodRim.position.y = SK.hoodY - 0.14;
  g.add(hoodRim);

  // 眼睛：发光
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd35c });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), eyeMat);
  eyeL.position.set(-0.08, SK.headY + 0.02, 0.215);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.08;
  g.add(eyeL, eyeR);

  // 肩
  const shL = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), trimMat);
  shL.position.set(-0.35, 1.5, 0);
  const shR = shL.clone(); shR.position.x = 0.35;
  g.add(shL, outline(shL, 20), shR, outline(shR, 20));

  // 胸核
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), trimMat);
  core.position.set(0, 1.34, 0.26);
  g.add(core, outline(core, 20));

  // 手臂
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.34, 3, 7), robeMat);
  arm.position.set(0.34, 1.22, 0);
  arm.rotation.z = -0.22;
  g.add(arm, outline(arm, 32));
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), skinMat);
  hand.position.set(0.4, 0.98, 0.06);
  g.add(hand);

  // 法杖
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 1.7, 6), celMat(0x2a2438, 0x120f1a, 0x5a4a80));
  staff.position.set(0.46, 1.0, 0.06);
  g.add(staff, outline(staff, 30));
  const staffHead = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), trimMat);
  staffHead.position.set(0.5, 1.88, 0.06);
  g.add(staffHead, outline(staffHead, 18));

  // 法杖光晕
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xff5a2b, transparent: true, opacity: 0.14, depthWrite: false }));
  halo.position.copy(staffHead.position);
  g.add(halo);

  // 脚下光环
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.7, 32),
    new THREE.MeshBasicMaterial({ color: 0xff8a4a, transparent: true, opacity: 0.55,
      side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  g.add(ring);

  return g;
}

// ============================================================
// 场景搭建
// ============================================================
// ============================================================
// 风格 E：真实人形模型（Kenney CC0，带 32 个骨骼动画）
// ============================================================
const gltfLoader = new GLTFLoader();
const modelCache = {};
let modelMixer = null;
let modelAction = null;

function loadModel(path) {
  return new Promise((resolve, reject) => {
    if (modelCache[path]) { resolve(modelCache[path]); return; }
    gltfLoader.load(path, (gltf) => {
      modelCache[path] = gltf;
      resolve(gltf);
    }, undefined, reject);
  });
}

function buildRealModel(modelPath, animName = 'idle') {
  const g = new THREE.Group();
  g.userData.pendingLoad = { modelPath, animName };
  return g;
}

const STYLES = [
  {
    id: 'lowpoly',
    name: '低多边形 + 强发光',
    desc: '几何体拼装、flatShading、发光靠材质自发光。最省资源，特效最容易突出。',
    build: buildLowPolyGlow,
    accent: 0xff5a2b,
    ambient: 0xa08cff,
    ambientI: 1.8
  },
  {
    id: 'real',
    name: 'Kenney 迷你人形 · 男',
    desc: '带骨骼的人形，32 个动作。1259 顶点 / 250KB。CC0 可商用。',
    build: () => buildRealModel('models/character-male-a.glb', 'idle'),
    accent: 0x8fd0ff, ambient: 0xa0b0ff, ambientI: 1.6, isRealModel: true
  },
  {
    id: 'real-f',
    name: 'Kenney 迷你人形 · 女',
    desc: '同系列女性模型，32 个动作。1576 顶点 / 252KB。',
    build: () => buildRealModel('models/character-female-a.glb', 'idle'),
    accent: 0xffb0d0, ambient: 0xffc0e0, ambientI: 1.6, isRealModel: true
  },
  {
    id: 'blocky',
    name: 'Kenney 方块人',
    desc: '纯方块拼装的人形，27 个动作。6 个 mesh / 113KB。风格最统一。',
    build: () => buildRealModel('models/character-a.glb', 'idle'),
    accent: 0xffd35c, ambient: 0xffe0a0, ambientI: 1.7, isRealModel: true
  },
  {
    id: 'orc',
    name: 'Kenney 兽人（可做怪物）',
    desc: '地牢怪物风，32 个动作。2 个 mesh / 200KB。可当精英怪。',
    build: () => buildRealModel('models/character-orc.glb', 'idle'),
    accent: 0x8fe08f, ambient: 0xa0ffa0, ambientI: 1.6, isRealModel: true
  },
  {
    id: 'flat',
    name: '扁平色块 + 描边',
    desc: '无光影、纯色块、黑色描边。辨识度最高，像漫画。但不吃元素发光。',
    build: buildFlatOutline,
    accent: 0xffd35c,
    ambient: 0xffffff,
    ambientI: 2.2
  },
  {
    id: 'abstract',
    name: '抽象几何 + 粒子',
    desc: '角色不是人，是漂浮的几何体 + 光带 + 粒子。最省美术，最吃特效。',
    build: buildAbstractGeo,
    accent: 0xff5a2b,
    ambient: 0x8a6dff,
    ambientI: 1.4
  },
  {
    id: 'cel',
    name: '赛璐璐 3D',
    desc: '两阶明暗 + 边缘光 + 硬高光 + 描边。像动画片，比低模更有质感。',
    build: buildCelShaded,
    accent: 0xff8a4a,
    ambient: 0xffffff,
    ambientI: 1.3
  }
];

// ============================================================
// Three.js 初始化
// ============================================================
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x161029);
scene.fog = new THREE.FogExp2(0x1a1230, 0.014);

const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 200);

// 灯光组（切换风格时调整）
const hemi = new THREE.HemisphereLight(0xa08cff, 0x2a2050, 1.8);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff0d8, 2.6);
key.position.set(6, 12, 8);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -8; key.shadow.camera.right = 8;
key.shadow.camera.top = 8; key.shadow.camera.bottom = -8;
key.shadow.camera.far = 30;
scene.add(key);
const rimLight = new THREE.PointLight(0x7a5cff, 3.2, 24, 2);
rimLight.position.set(-4, 3, -3);
scene.add(rimLight);

// 补光：从相机方向打向角色，保证正面可见（解决「角色太暗」问题）
const fillLight = new THREE.DirectionalLight(0xc8b8ff, 1.5);
fillLight.position.set(3, 6, 9);
scene.add(fillLight);

// 地面
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(20, 64),
  new THREE.MeshStandardMaterial({ color: 0x2c2350, roughness: 0.82, metalness: 0.2 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// 地面法阵
const runeMat = new THREE.MeshBasicMaterial({ color: 0x8a6dff, transparent: true, opacity: 0.42, side: THREE.DoubleSide });
for (const r of [3, 6, 10]) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.03, r + 0.03, 96), runeMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.01;
  scene.add(ring);
}

// 参照物：几个小立方体，用来判断角色比例
const refMat = new THREE.MeshStandardMaterial({ color: 0x4a3d70, roughness: 0.7, metalness: 0.3 });
for (let i = 0; i < 6; i++) {
  const a = (i / 6) * TAU;
  const r = 4.5;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), refMat);
  box.position.set(Math.cos(a) * r, 0.3, Math.sin(a) * r);
  box.castShadow = true;
  scene.add(box);
}

// 敌人的占位（同尺寸，用来对比）
const enemyMat = new THREE.MeshStandardMaterial({ color: 0xff5a2b, emissive: 0xff5a2b, emissiveIntensity: 0.85, roughness: 0.42 });
const enemyPlaceholder = new THREE.Group();
const eBody = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), enemyMat);
eBody.scale.set(1, 0.82, 1);
eBody.position.y = 0.7;
eBody.castShadow = true;
const eEye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
eEye.position.set(-0.26, 0.86, 0.68);
const eEye2 = eEye.clone(); eEye2.position.x = 0.26;
enemyPlaceholder.add(eBody, eEye, eEye2);
enemyPlaceholder.position.set(2.4, 0, 1.2);
scene.add(enemyPlaceholder);

// ============================================================
// 状态
// ============================================================
let currentStyle = null;
let currentModel = null;
let camAngle = 0;        // 水平角
let camElev = 0.72;      // 俯仰（弧度）
let camDist = 6.2;
let dragging = false;
let lastX = 0, lastY = 0;
let autoRotate = true;
let time = 0;

function applyStyle(style) {
  if (currentModel) {
    scene.remove(currentModel);
    currentModel.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material.dispose();
      }
    });
  }
  currentStyle = style;

  // 清理旧的动画混合器
  if (modelMixer) { modelMixer.stopAllAction(); modelMixer = null; }
  modelAction = null;

  currentModel = style.build();
  scene.add(currentModel);

  if (style.isRealModel && currentModel.userData.pendingLoad) {
    const { modelPath, animName } = currentModel.userData.pendingLoad;
    const holder = currentModel;
    loadModel(modelPath).then(gltf => {
      // 切换风格后可能已经不用这个模型了
      if (currentModel !== holder) return;
      const clone = gltf.scene.clone(true);
      clone.traverse(o => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = false;
          // 复制材质，避免多实例共享
          if (o.material) o.material = o.material.clone();
        }
      });
      // Kenney 模型是 Y 向上、约 1.7m 高，直接可用
      holder.add(clone);

      // 播放动画
      if (gltf.animations && gltf.animations.length) {
        modelMixer = new THREE.AnimationMixer(clone);
        const clip = gltf.animations.find(a => a.name === animName) || gltf.animations[0];
        modelAction = modelMixer.clipAction(clip);
        modelAction.play();
      }
      // 加一个脚下光环，和其他风格统一
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.55, 28),
        new THREE.MeshBasicMaterial({ color: style.accent, transparent: true,
          opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      holder.add(ring);
    }).catch(err => {
      console.error('模型加载失败', err);
    });
  } else {
    currentModel.traverse(o => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; }
    });
  }

  hemi.color.setHex(style.ambient);
  hemi.intensity = style.ambientI;
  rimLight.color.setHex(style.accent);

  document.getElementById('styleName').textContent = style.name;
  document.getElementById('styleDesc').textContent = style.desc;

  document.querySelectorAll('.card').forEach(c => {
    c.classList.toggle('on', c.dataset.id === style.id);
  });
}

// ============================================================
// UI
// ============================================================
const row = document.getElementById('row');
STYLES.forEach(s => {
  const d = document.createElement('div');
  d.className = 'card';
  d.dataset.id = s.id;
  d.innerHTML = `<h3>${s.name}</h3><p>${s.desc}</p>`;
  d.onclick = () => applyStyle(s);
  row.appendChild(d);
});

// ============================================================
// 交互
// ============================================================
canvas.addEventListener('mousedown', e => {
  dragging = true;
  lastX = e.clientX; lastY = e.clientY;
  autoRotate = false;
});
addEventListener('mouseup', () => { dragging = false; });
addEventListener('mousemove', e => {
  if (!dragging) return;
  camAngle -= (e.clientX - lastX) * 0.006;
  camElev = Math.max(0.18, Math.min(1.35, camElev + (e.clientY - lastY) * 0.005));
  lastX = e.clientX; lastY = e.clientY;
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  camDist = Math.max(3, Math.min(14, camDist + e.deltaY * 0.006));
}, { passive: false });

addEventListener('keydown', e => {
  if (e.code === 'Digit1') applyStyle(STYLES[0]);
  if (e.code === 'Digit2') applyStyle(STYLES[1]);
  if (e.code === 'Digit3') applyStyle(STYLES[2]);
  if (e.code === 'Digit4') applyStyle(STYLES[3]);
  if (e.code === 'Space') { e.preventDefault(); autoRotate = !autoRotate; }
});

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ============================================================
// 主循环
// ============================================================
let last = performance.now();

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  time += dt;

  if (autoRotate) camAngle += dt * 0.18;

  // 相机：绕角色旋转
  const cx = Math.sin(camAngle) * Math.cos(camElev) * camDist;
  const cz = Math.cos(camAngle) * Math.cos(camElev) * camDist;
  const cy = Math.sin(camElev) * camDist + 0.9;
  camera.position.set(cx, cy, cz);
  camera.lookAt(0, 1.0, 0);

  // 骨骼动画
  if (modelMixer) modelMixer.update(dt);

  // 角色动画
  if (currentModel) {
    // 真实模型不额外做漂浮，否则和骨骼动画打架
    if (!currentStyle || !currentStyle.isRealModel) {
      currentModel.position.y = Math.sin(time * 1.8) * 0.03;
    }
    if (currentModel.userData.animate) currentModel.userData.animate(time);
    // 脚下光环旋转
    currentModel.children.forEach(c => {
      if (c.geometry && (c.geometry.type === 'RingGeometry')) {
        c.rotation.z = time * 0.5;
        c.material.opacity = 0.42 + Math.sin(time * 2) * 0.12;
      }
    });
  }

  enemyPlaceholder.rotation.y += dt * 0.6;
  enemyPlaceholder.position.y = Math.abs(Math.sin(time * 2.2)) * 0.06;

  rimLight.position.set(Math.sin(time * 0.5) * 5, 3, Math.cos(time * 0.5) * 5);

  renderer.render(scene, camera);
}

// 启动
applyStyle(STYLES[0]);
requestAnimationFrame(loop);

window.__getModel = () => currentModel;
window.__applyStyle = (id) => {
  const s = STYLES.find(x => x.id === id);
  if (s) applyStyle(s);
};
window.__setCam = (angle, elev, dist) => {
  camAngle = angle; camElev = elev; camDist = dist; autoRotate = false;
};
