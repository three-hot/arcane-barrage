import * as THREE from 'three';
import { addPainterlyShader } from './painterly.js';

// Original toy creatures. +Z is forward, Y=0 is the ground; root transform
// belongs to gameplay. Geometry/materials are shared and live for the module.
const GEO = {
  round: new THREE.SphereGeometry(1, 12, 8),
  toyRound: new THREE.SphereGeometry(1, 8, 6),
  detail: new THREE.SphereGeometry(1, 6, 4),
  rock: new THREE.IcosahedronGeometry(1, 0),
  cone: new THREE.ConeGeometry(1, 1, 8),
  ring: new THREE.TorusGeometry(1, 0.12, 4, 16),
  disc: new THREE.CircleGeometry(1, 20),
  box: new THREE.BoxGeometry(1, 1, 1),
  hex: new THREE.CylinderGeometry(1, 1, 1, 6),
  tri: new THREE.CylinderGeometry(1, 1, 1, 3),
};
// AB09 visual mapping. Colors are lifted for the approved bright toy-world palette.
export const ENEMY_VARIANTS = Object.freeze(Object.fromEntries(Object.entries({"mo_slime":{"enemyRef":"en_slime","threat":"charger","tier":"normal","height":0.9,"color":15899504,"accent":16734763},"mo_boar":{"enemyRef":"en_boar","threat":"charger","tier":"normal","height":1.1,"color":12886635,"accent":13214247},"mo_knight":{"enemyRef":"en_knight","threat":"charger","tier":"elite","height":2.0,"color":9545662,"accent":13214247},"mo_wisp":{"enemyRef":"en_wisp","threat":"orbiter","tier":"normal","height":1.3,"color":9166268,"accent":5235617},"mo_dart":{"enemyRef":"en_dart","threat":"orbiter","tier":"normal","height":1.5,"color":6471335,"accent":8257476},"mo_storm":{"enemyRef":"en_storm","threat":"orbiter","tier":"elite","height":1.8,"color":7720901,"accent":8257476},"mo_warden":{"enemyRef":"en_warden","threat":"barrage","tier":"normal","height":1.6,"color":12098271,"accent":11824383},"mo_prism":{"enemyRef":"en_prism","threat":"barrage","tier":"normal","height":1.4,"color":8634332,"accent":3842303},"mo_turret":{"enemyRef":"en_turret","threat":"barrage","tier":"elite","height":3.0,"color":10128330,"accent":13936127},"mo_sprout":{"enemyRef":"en_sprout","threat":"summoner","tier":"normal","height":1.2,"color":11127922,"accent":8048970},"mo_shaman":{"enemyRef":"en_shaman","threat":"summoner","tier":"normal","height":1.6,"color":9418635,"accent":11595898},"mo_hive":{"enemyRef":"en_hive","threat":"summoner","tier":"elite","height":2.2,"color":9743720,"accent":10873455},"mo_golem":{"enemyRef":"en_golem","threat":"trapper","tier":"normal","height":1.8,"color":12955011,"accent":13214247},"mo_hedge":{"enemyRef":"en_hedge","threat":"trapper","tier":"normal","height":1.0,"color":11781758,"accent":10873455},"mo_mine":{"enemyRef":"en_mine","threat":"trapper","tier":"elite","height":2.6,"color":13863798,"accent":16734763},"mo_mirror":{"enemyRef":"en_mirror","threat":"reflector","tier":"normal","height":1.7,"color":9088709,"accent":8244479},"mo_shell":{"enemyRef":"en_shell","threat":"reflector","tier":"normal","height":1.4,"color":7587794,"accent":6543615},"mo_prismlord":{"enemyRef":"en_prismlord","threat":"reflector","tier":"elite","height":2.2,"color":10203100,"accent":8244479},"mo_boss_five":{"enemyRef":"en_boss_five","threat":"boss","tier":"boss","height":3.2,"color":11639499,"accent":16765788},"mo_boss_guardian":{"enemyRef":"en_boss_guardian","threat":"boss","tier":"boss","height":2.4,"color":12955759,"accent":16765788}}).map(([id, def]) => [id, Object.freeze(def)])));
function resolveVariant(value) {
  if (typeof value !== "string") return null;
  const id = value.startsWith("mo_") ? value : "mo_" + value.replace(/^en_/, "");
  return ENEMY_VARIANTS[id] ? id : null;
}

const COLORS = { fire: 0xf49a64, wind: 0x8bd8bb, thunder: 0xb8a2ed,
  water: 0x7bc8e0, wood: 0xa5ca74, earth: 0xdac08b };
const paletteCache = new Map();
const standard = (color, extra = {}) => new THREE.MeshStandardMaterial({ color,
  roughness: 0.78, metalness: 0, ...extra });
const ink = standard(0x293345);
const cream = standard(0xffefd1);
const blush = standard(0xf39b9d);
const flash = standard(0xffffff, { emissive: 0xffd8ad, emissiveIntensity: 0.7 });
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x394a43, transparent: true,
  opacity: 0.18, depthWrite: false });
function palette(el) {
  const key = ENEMY_VARIANTS[el] ? el : COLORS[el] ? el : 'fire';
  if (!paletteCache.has(key)) {
    const color = new THREE.Color(ENEMY_VARIANTS[key]?.color ?? COLORS[key]);
    paletteCache.set(key, { body: standard(color), dark: standard(color.clone().multiplyScalar(0.64)),
      light: standard(color.clone().lerp(new THREE.Color(0xffffff), 0.42)),
      core: standard(color, { emissive: color, emissiveIntensity: 0.25 }) });
  }
  return paletteCache.get(key);
}

// One opaque draw per creature. Colors and emissive values are carried by
// vertices; rigid pieces are assigned to a tiny skeleton, preserving every
// original foot/wing/crown/orbit transform without separate mesh draw calls.
const rigGeometryCache = new Map();
const batchedMaterial = standard(0xffffff, { vertexColors: true });
// Each vertex belongs to exactly one rigid bone. Avoid Three's generic four-
// influence texture reads and blends, particularly costly on software WebGL.
function rigidSkinShader(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <skinbase_vertex>', '#ifdef USE_SKINNING\nmat4 boneMatX = getBoneMatrix(skinIndex.x);\n#endif')
    .replace('#include <skinnormal_vertex>', '#ifdef USE_SKINNING\nmat4 skinMatrix = bindMatrixInverse * boneMatX * bindMatrix;\nobjectNormal = (skinMatrix * vec4(objectNormal, 0.0)).xyz;\n#ifdef USE_TANGENT\nobjectTangent = (skinMatrix * vec4(objectTangent, 0.0)).xyz;\n#endif\n#endif')
    .replace('#include <skinning_vertex>', '#ifdef USE_SKINNING\ntransformed = (bindMatrixInverse * boneMatX * bindMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
}
flash.onBeforeCompile = rigidSkinShader;
flash.customProgramCacheKey = () => 'toy-rigid-flash-v1';
batchedMaterial.onBeforeCompile = shader => {
  addPainterlyShader(shader);
  rigidSkinShader(shader);
  shader.vertexShader = 'attribute vec3 toyEmission; varying vec3 vToyEmission;\n' + shader.vertexShader;
  shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvToyEmission = toyEmission;');
  shader.fragmentShader = 'varying vec3 vToyEmission;\n' + shader.fragmentShader;
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vToyEmission;');
};
batchedMaterial.customProgramCacheKey = () => 'painted-rigid-skin-emission-v2';
function consolidateRig(rig, parts, feet, wings, crown, spinners, orbiters, key) {
  const moving = [...new Set([...feet, ...wings, ...(crown ? [crown] : []), ...spinners, ...orbiters.map(o => o.mesh)])];
  const movingSet = new Set(moving), boneMap = new Map();
  const rootBone = new THREE.Bone(); rootBone.name = 'static-parts';
  const bones = [rootBone];
  rig.updateMatrixWorld(true);
  const inverseRig = rig.matrixWorld.clone().invert();
  for (const node of moving) {
    const bone = new THREE.Bone(); bone.name = node.name || 'animated-part';
    boneMap.set(node, bone); bones.push(bone);
  }
  for (const node of moving) {
    let parent = node.parent;
    while (parent && parent !== rig && !movingSet.has(parent)) parent = parent.parent;
    const bone = boneMap.get(node), target = boneMap.get(parent) || rootBone;
    const relative = (boneMap.has(parent) ? parent.matrixWorld.clone().invert() : inverseRig.clone()).multiply(node.matrixWorld);
    relative.decompose(bone.position, bone.quaternion, bone.scale); target.add(bone);
  }
  let geometry = rigGeometryCache.get(key);
  if (!geometry) {
    const chunks = []; let count = 0;
    for (const source of parts) {
      let node = source;
      while (node && node !== rig && !movingSet.has(node)) node = node.parent;
      const boneIndex = boneMap.has(node) ? bones.indexOf(boneMap.get(node)) : 0;
      const local = inverseRig.clone().multiply(source.matrixWorld);
      const chunk = source.geometry.index ? source.geometry.toNonIndexed() : source.geometry.clone();
      chunk.applyMatrix4(local); count += chunk.attributes.position.count;
      chunks.push({ chunk, boneIndex, material: source.material });
    }
    const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3), emissions = new Float32Array(count * 3);
    const indices = new Uint16Array(count * 4), weights = new Float32Array(count * 4);
    let cursor = 0;
    for (const { chunk, boneIndex, material } of chunks) {
      const p = chunk.attributes.position, n = chunk.attributes.normal;
      positions.set(p.array, cursor * 3); normals.set(n.array, cursor * 3);
      const color = material.color, emission = material.emissive, intensity = material.emissiveIntensity || 0;
      for (let i = 0; i < p.count; i++) {
        const v = cursor + i, j = v * 3;
        colors[j] = color.r; colors[j+1] = color.g; colors[j+2] = color.b;
        emissions[j] = (emission?.r || 0) * intensity;
        emissions[j+1] = (emission?.g || 0) * intensity;
        emissions[j+2] = (emission?.b || 0) * intensity;
        indices[v * 4] = boneIndex; weights[v * 4] = 1;
      }
      cursor += p.count; chunk.dispose();
    }
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('toyEmission', new THREE.BufferAttribute(emissions, 3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    geometry.computeBoundingSphere(); rigGeometryCache.set(key, geometry);
  }
  const mesh = new THREE.SkinnedMesh(geometry, batchedMaterial);
  mesh.name = 'batched-toy-rig'; mesh.castShadow = true; mesh.receiveShadow = true;
  // Bones only move short distances from bind pose; use a padded shared bound
  // instead of re-walking all skinned vertices for culling every frame.
  mesh.boundingSphere = geometry.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.4;
  rig.clear(); rig.add(mesh); mesh.add(rootBone); rig.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones); mesh.bind(skeleton);
  for (const array of [feet, wings, spinners]) for (let i = 0; i < array.length; i++) array[i] = boneMap.get(array[i]);
  for (const orbit of orbiters) orbit.mesh = boneMap.get(orbit.mesh);
  parts.splice(0, parts.length, mesh);
  return { crown: crown ? boneMap.get(crown) : null, skeleton };
}

// Variant-specific silhouettes share all meshes/materials with the legacy rigs.
function buildVariantVisual(id, c) {
  const {rig,part,face,pal,feet,wings,spinners,orbiters,area}=c;
  const add=(geo,mat,x,y,z,sx,sy=sx,sz=sx)=>part(rig,geo,mat,x,y,z,sx,sy,sz);
  const legs=(spread=0.4,y=0.14,z=0.15)=>{for(const side of [-1,1])feet.push(add('round',pal.dark,side*spread,y,z,0.23,y,0.29));};
  const spike=(x,y,z,dx,dy,dz,size=0.45,mat=cream)=>{
    const mesh=add('cone',mat,x,y,z,0.12,size,0.12);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx,dy,dz).normalize());return mesh;
  };
  const halo=(x,y,z,r=0.7,flat=false,mat=cream)=>{const m=add('ring',mat,x,y,z,r,r,r);if(flat)m.rotation.x=-Math.PI/2;return m;};
  const nozzle=(x,y,z,size=0.22)=>{add('round',pal.dark,x,y,z,size,size,size*0.7);halo(x,y,z+0.12,size);};
  const staff=()=>{add('box',cream,0.82,1,0.1,0.07,1.8,0.07);add('rock',pal.core,0.82,2.05,0.1,0.24,0.3,0.24);};
  let crown=null;
  switch(id) {
    case 'mo_slime':
      add('round',pal.body,0,0.44,0,0.66,0.44,0.64);add('round',pal.light,-0.2,0.65,0.2,0.18,0.08,0.13);
      spike(0,0.47,0.7,0,0.12,1,0.5);face(0.57,0.54,0.2);break;
    case 'mo_boar':
      add('box',pal.body,0,0.56,-0.12,1.15,0.7,1.6);add('round',pal.light,0,0.64,0.68,0.56,0.34,0.35);
      for(const side of [-1,1]){spike(side*0.42,0.53,0.98,side*0.12,0.3,1,0.6);for(const z of [-0.6,0.45])feet.push(add('round',pal.dark,side*0.47,0.16,z,0.21,0.16,0.25));}
      face(0.89,0.84,0.24);break;
    case 'mo_knight':
      add('box',pal.body,0,0.91,0,0.74,0.86,0.55);add('hex',pal.dark,0,1.58,0,0.42,0.5,0.42);
      add('box',cream,0,1.6,0.38,0.48,0.07,0.09);legs(0.27,0.2);
      for(const side of [-1,1]){add('rock',pal.light,side*0.52,1.22,0,0.34);spike(side*0.58,1.48,0,side,1,0,0.55);spike(side*0.24,1.98,0,side*0.3,1,0,0.55);add('box',pal.dark,side*0.57,0.82,0.04,0.23,0.55,0.26);}
      spike(0.52,0.91,0.72,0,0,1,0.9);break;
    case 'mo_wisp':
      add('rock',pal.body,0,0.91,0,0.55,0.72,0.48);spike(0,0.32,-0.24,0,-0.6,-1,0.7,pal.light);
      face(1.02,0.41,0.18);for(const side of [-1,1])spike(side*0.53,0.92,-0.1,side,0,-0.5,0.6,pal.light);break;
    case 'mo_dart':
      add('cone',pal.dark,0,0.72,-0.12,0.48,1.16,0.34);add('round',pal.body,0,1.28,0.02,0.35,0.39,0.34);
      face(1.35,0.32,0.14);
      for(const side of [-1,1]){
        wings.push(add('box',pal.light,side*0.58,0.96,0,0.62,0.12,0.16));
        const star=add('rock',cream,side*0.99,1.03,0.04,0.25,0.08,0.25);spinners.push(star);
        spike(side*0.22,1.66,-0.04,side*0.3,1,-0.2,0.35,pal.light);
      }break;
    case 'mo_storm':
      add('round',pal.body,0,1,0,0.7);add('round',cream,0,1,0.61,0.42,0.43,0.12);add('round',ink,0,1.04,0.73,0.19,0.25,0.05);
      spinners.push(halo(0,1,0,1.04,true,pal.light));const ring=halo(0,1,0,0.95,false,pal.core);ring.rotation.z=0.5;spinners.push(ring);break;
    case 'mo_warden':
      crown=add('rock',pal.body,0,1.14,0,0.54,0.78,0.5);halo(0,0.12,0,0.7,true,pal.light);nozzle(0,1.08,0.48,0.21);
      for(let k=0;k<3;k++){const a=k*Math.PI*2/3,m=add('rock',pal.light,Math.cos(a)*0.8,0.9,Math.sin(a)*0.8,0.19,0.35,0.19);orbiters.push({mesh:m,angle:a,radius:0.8,y:0.9});}break;
    case 'mo_prism':
      add('hex',pal.dark,0,0.17,0,0.64,0.25,0.64);crown=add('tri',pal.body,0,0.91,0,0.58,1.18,0.58);
      halo(0,0.4,0,0.72,true,pal.light);nozzle(0,0.95,0.57,0.19);face(1.16,0.43,0.16);break;
    case 'mo_turret':
      add('hex',pal.dark,0,1.15,0,0.49,2.1,0.49);add('hex',pal.body,0,0.19,0,0.78,0.3,0.78);
      for(let k=0;k<3;k++){const ring=halo(0,1.4+k*0.46,0,0.85-k*0.08,true,k%2?cream:pal.light);spinners.push(ring);}
      crown=add('rock',pal.core,0,2.65,0,0.3,0.42,0.3);nozzle(0,1.8,0.52,0.22);break;
    case 'mo_sprout':
      add('round',pal.dark,0,0.51,0,0.25,0.5,0.24);add('round',pal.body,0,0.94,0,0.39,0.35,0.33);legs(0.25,0.12);
      for(const side of [-1,1]){const leaf=add('round',pal.light,side*0.28,1.38,0,0.32,0.13,0.17);leaf.rotation.z=side*0.4;wings.push(add('round',pal.body,side*0.4,0.63,0,0.27,0.1,0.16));}face(0.99,0.31,0.16);break;
    case 'mo_shaman':
      add('cone',pal.body,0,0.64,0,0.58,1.2,0.5);add('rock',pal.dark,0,1.3,0,0.47,0.54,0.42);add('round',cream,0,1.26,0.34,0.33,0.3,0.1);face(1.32,0.43,0.15);legs(0.23,0.11);staff();
      for(let k=0;k<3;k++){const a=k*Math.PI*2/3,m=add('rock',pal.light,Math.cos(a)*0.85,1.35,Math.sin(a)*0.85,0.13);orbiters.push({mesh:m,angle:a,radius:0.85,y:1.35});}break;
    case 'mo_hive':
      add('rock',pal.body,0,1,0,0.93,1,0.85);for(let k=0;k<6;k++){const a=k*Math.PI/3;spike(Math.cos(a)*0.9,0.3,Math.sin(a)*0.9,Math.cos(a),-0.3,Math.sin(a),1.1,pal.dark);}
      for(const [x,y] of [[-0.35,1.35],[0.36,1.1],[0,0.62]]){halo(x,y,0.72,0.25,false,pal.light);add('round',ink,x,y,0.73,0.2,0.2,0.08);}crown=add('cone',pal.light,0,2.04,0,0.27,0.48,0.24);break;
    case 'mo_golem':
      add('box',pal.body,0,1,0,0.9,1,0.65);add('box',pal.light,0,1.7,0,0.65,0.55,0.55);face(1.72,0.28,0.17);legs(0.34,0.22);
      for(const side of [-1,1]){wings.push(add('box',pal.dark,side*0.76,0.96,0.07,0.49,0.9,0.58));add('rock',pal.light,side*0.77,0.52,0.18,0.37);}
      add('rock',pal.core,0,1.1,0.38,0.2,0.29,0.1);break;
    case 'mo_hedge':
      add('round',pal.body,0,0.5,0,0.69,0.47,0.75);add('round',pal.light,0,0.5,0.65,0.32,0.24,0.29);face(0.68,0.7,0.19);
      for(let k=0;k<12;k++){const a=k*Math.PI/6,y=k%2?0.8:0.95;spike(Math.cos(a)*0.53,y,Math.sin(a)*0.43-0.15,Math.cos(a),1,Math.sin(a),0.58,pal.dark);}
      legs(0.47,0.13);break;
    case 'mo_mine':
      add('round',pal.body,0,1.6,0,0.7);halo(0,1.6,0,0.72,true,pal.light);face(1.76,0.62,0.24);
      for(let k=0;k<8;k++){const a=k*Math.PI/4,x=Math.cos(a)*0.5,z=Math.sin(a)*0.5;const cord=add('box',pal.dark,x,0.75,z,0.065,1.05,0.065);cord.rotation.z=Math.cos(a)*0.16;add('round',pal.core,x*1.18,0.2,z*1.18,0.12);}break;
    case 'mo_mirror':
      add('box',pal.dark,0,0.88,0,0.56,1,0.38);legs(0.3,0.19);add('round',pal.body,0,1.54,0,0.35,0.3,0.32);face(1.59,0.3,0.14);
      add('box',pal.core,0,0.9,0.46,0.9,1.1,0.12);for(const x of [-0.5,0.5])add('box',cream,x,0.9,0.49,0.08,1.2,0.12);for(const y of [0.3,1.5])add('box',cream,0,y,0.49,1.08,0.08,0.12);
      add('box',pal.light,-0.18,1.08,0.54,0.1,0.55,0.025).rotation.z=-0.35;break;
    case 'mo_shell':
      add('round',pal.dark,0,0.64,-0.1,0.81,0.62,0.78);add('round',pal.body,0,0.53,0.66,0.4,0.32,0.32);face(0.68,0.9,0.16);
      for(const side of [-1,1])for(const z of [-0.46,0.39])feet.push(add('round',pal.light,side*0.62,0.17,z,0.23,0.17,0.3));
      for(let k=0;k<3;k++){const m=halo(0,0.63,-0.1,0.84-k*0.05,false,pal.light);m.rotation.y=k*Math.PI/3;}break;
    case 'mo_prismlord':
      add('hex',pal.dark,0,1,0,0.81,1.7,0.81);add('hex',cream,0,0.17,0,0.9,0.18,0.9);add('hex',cream,0,1.86,0,0.9,0.18,0.9);
      for(let k=0;k<6;k++){const a=k*Math.PI/3,m=add('box',k===0?pal.core:pal.body,Math.sin(a)*0.72,1,Math.cos(a)*0.72,0.68,1.44,0.08);m.rotation.y=a;}
      add('rock',pal.light,0,2.08,0,0.33,0.35,0.33);face(1.18,0.79,0.2);break;
    case 'mo_boss_five':
      add('hex',pal.dark,0,0.4,0,0.85,0.8,0.85);add('round',pal.body,0,1.8,0,0.95,1.08,0.9);face(2.05,0.83,0.28);halo(0,1.8,0,1.05,false,cream);
      for(let k=0;k<5;k++){const a=k*Math.PI*2/5;const mat=palette(['fire','wind','thunder','water','wood'][k]);const m=add(k%2?'rock':'round',mat.core,Math.cos(a)*1.55,1.7,Math.sin(a)*1.55,0.36);orbiters.push({mesh:m,angle:a,radius:1.55,y:1.7});}
      crown=add('rock',cream,0,3.03,0,0.29,0.4,0.29);break;
    case 'mo_boss_guardian': {
      const template=Math.max(1,Math.min(5,Math.trunc(area)));
      if(template===1) { // Volcanic quadruped, forward tusks.
        add('rock',pal.body,0,0.88,-0.12,0.95,0.7,1.1);add('rock',pal.dark,0,1.17,0.76,0.72,0.62,0.59);face(1.37,1.2,0.27);
        for(const side of [-1,1]){spike(side*0.52,1.12,1.36,side*0.2,0.4,1,0.9);for(const z of [-0.7,0.6])feet.push(add('rock',pal.dark,side*0.73,0.25,z,0.32,0.28,0.38));}for(let k=0;k<3;k++)spike(0,1.62,-0.6+k*0.5,0,1,0,0.62,pal.light);
      } else if(template===2) { // Wind eagle, broad sail wings.
        add('round',pal.body,0,1.15,0,0.6,0.85,0.47);add('round',pal.light,0,1.87,0.15,0.47,0.42,0.42);face(1.98,0.5,0.2);spike(0,1.71,0.66,0,-0.15,1,0.44);
        for(const side of [-1,1]){const wing=add('cone',pal.light,side*0.94,1.3,-0.1,0.62,1.85,0.18);wing.rotation.z=side*-1.05;wings.push(wing);spike(side*0.25,2.3,0,side*.2,1,0,0.6);}
        legs(0.27,0.18);halo(0,1.2,-0.35,1.3,false,pal.core);
      } else if(template===3) { // Thunder wheel automaton.
        add('rock',pal.body,0,1.25,0,0.69,0.85,0.5);spinners.push(halo(0,1.35,0,1.22,false,pal.light));add('rock',pal.core,0,1.38,0.55,0.36);face(1.73,0.52,0.2);legs(0.43,0.25);
        for(const side of [-1,1])add('rock',pal.dark,side*1,1.05,0,0.4,0.65,0.4);crown=add('cone',cream,0,2.36,0,0.28,0.5,0.24);
      } else if(template===4) { // Tide lord, tentacles and shell crown.
        add('round',pal.body,0,1.15,0,0.78,1.08,0.69);face(1.6,0.62,0.25);
        for(let k=0;k<6;k++){const a=k*Math.PI/3;spike(Math.cos(a)*0.75,0.34,Math.sin(a)*0.75,Math.cos(a),-0.35,Math.sin(a),1.1,pal.dark);}
        for(let k=-1;k<=1;k++)spike(k*0.4,2.34-Math.abs(k)*0.1,0,0,1,0,0.65,pal.light);halo(0,1.18,0.62,0.49,false,cream);
      } else { // Ancient mother tree, roots and flowering canopy.
        add('hex',pal.dark,0,1.05,0,0.6,1.9,0.6);add('round',pal.body,0,2.05,0,1.18,0.73,0.96);add('round',pal.light,-0.43,2.45,0,0.83,0.58,0.7);face(1.4,0.56,0.21);
        for(let k=0;k<6;k++){const a=k*Math.PI/3;spike(Math.cos(a)*0.67,0.23,Math.sin(a)*0.67,Math.cos(a),-0.15,Math.sin(a),1.15,pal.dark);}for(const side of [-1,1])wings.push(add('rock',pal.body,side*0.95,1.5,0,0.5,0.24,0.32));
      }
      rig.userData.guardianTemplate=template;break;
    }
  }
  return crown;
}

/** buildEnemy(threat,{el,radius,height,phase}) -> THREE.Group.
 * animateEnemy(root,dt,{time,speed,hitFlash,state,paralyzed}) animates only
 * its inner rig. root can be turned/scaled/positioned by the caller.
 * options.variant accepts AB09 mo_* IDs, en_* refs or short names.
 * Exported ENEMY_VARIANTS lists visual mappings/default heights; no behavior is assigned.
 * options.boss='guardian'|'final', options.area=1..5 select boss silhouettes.
 * threat='guardian'|'boss' are also supported. No HP/collision is assigned.
 * releaseEnemy(root) detaches; NEVER traverse-dispose these shared resources.
 */
export function buildEnemy(threat = 'charger', options = {}) {
  const variant = resolveVariant(options.variant) || resolveVariant(threat);
  const variantDef = ENEMY_VARIANTS[variant];
  if (variantDef) threat = variantDef.threat;
  const defaults = { charger: 'fire', orbiter: 'wind', barrage: 'thunder',
    summoner: 'wood', trapper: 'earth', reflector: 'water' };
  const bossKind = variant === 'mo_boss_guardian' ? 'guardian' : variant === 'mo_boss_five' ? 'final' : options.boss ? (options.boss === 'final' ? 'final' : 'guardian')
    : threat === 'boss' ? 'final' : threat === 'guardian' ? 'guardian' : null;
  const areaElements = ['wood', 'wind', 'thunder', 'water', 'earth'];
  const pal = palette(variant === 'mo_boss_guardian' ? (options.el || ['fire','wind','thunder','water','wood'][Math.max(0,Math.min(4,(options.area || 1)-1))]) : variant || options.el || (bossKind ? areaElements[(options.area || 1) - 1] : defaults[threat]));
  const root = new THREE.Group();
  root.name = `enemy3d:${variant || threat}`;
  const rig = new THREE.Group();
  root.add(rig);
  const parts = [], feet = [], wings = [], spinners = [], orbiters = [];
  function part(parent, geo, mat, x, y, z, sx, sy = sx, sz = sx) {
    const geometry = variant && geo === 'round' ? GEO[sx <= 0.2 ? 'detail' : 'toyRound'] : GEO[geo];
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); parts.push(mesh);
    return mesh;
  }
  function face(y, z, spread = 0.2) {
    for (const side of [-1, 1]) {
      part(rig, 'round', cream, side * spread, y, z, 0.145, 0.17, 0.07);
      part(rig, 'round', ink, side * spread, y + 0.015, z + 0.065, 0.065, 0.09, 0.035);
      part(rig, 'round', blush, side * (spread + 0.17), y - 0.15, z - 0.03, 0.09, 0.045, 0.035);
    }
  }
  let crown = null;
  if (variant) {
    crown = buildVariantVisual(variant, {rig, part, face, pal, feet, wings, spinners, orbiters, area: options.area || 1});
  } else if (bossKind) {
    // Guardian: antlered stone sentinel. Final: crowned, winged astral dragon.
    // Both retain the same root ownership and animation contract as minions.
    const final = bossKind === 'final';
    part(rig, 'rock', pal.dark, 0, 0.96, -0.06, 0.78, 0.88, 0.6);
    part(rig, 'round', pal.light, 0, 1.62, 0.12, 0.58, 0.5, 0.5);
    part(rig, 'rock', pal.core, 0, 1.06, 0.56, 0.31, 0.38, 0.16);
    part(rig, 'ring', cream, 0, 1.08, 0.59, 0.39, 0.42, 0.3);
    face(1.75, 0.55, 0.23);
    for (const side of [-1, 1]) {
      feet.push(part(rig, 'rock', pal.dark, side * 0.46, 0.22, 0.04, 0.33, 0.26, 0.4));
      part(rig, 'rock', pal.body, side * 0.88, 1.12, -0.06, 0.36, 0.47, 0.4);
      part(rig, 'round', pal.light, side * 0.98, 0.65, 0.16, 0.26, 0.32, 0.28);
      if (final) {
        const wing = new THREE.Group(); wing.position.set(side * 0.6, 1.35, -0.35);
        rig.add(wing); wings.push(wing);
        const sail = part(wing, 'cone', pal.body, side * 0.53, 0.24, 0, 0.68, 1.25, 0.15);
        sail.rotation.z = side * -0.7;
        const tip = part(wing, 'cone', cream, side * 1.03, 0.63, 0, 0.14, 0.6, 0.12);
        tip.rotation.z = side * -0.45;
        part(rig, 'cone', cream, side * 0.46, 2.13, -0.03, 0.16, 0.65, 0.16).rotation.z = side * -0.3;
      } else {
        const antler = part(rig, 'cone', cream, side * 0.48, 2.12, 0.04, 0.13, 0.95, 0.13);
        antler.rotation.z = side * -0.35;
        const tine = part(rig, 'cone', cream, side * 0.7, 2.25, 0.04, 0.09, 0.45, 0.09);
        tine.rotation.z = side * -0.9;
        part(rig, 'rock', pal.light, side * 0.84, 1.48, -0.09, 0.48, 0.32, 0.4);
      }
    }
    if (final) {
      // Clearly visible swept tail and three-point crown distinguish the finale.
      part(rig, 'round', pal.body, 0, 0.55, -0.8, 0.3, 0.3, 0.85);
      part(rig, 'rock', cream, 0, 0.66, -1.5, 0.25, 0.25, 0.35);
      crown = part(rig, 'ring', cream, 0, 2.17, 0.12, 0.45, 0.18, 0.4);
      for (let i = -1; i <= 1; i++) part(rig, 'cone', cream, i * 0.29, 2.38, 0.12, 0.12, 0.48, 0.12);
    } else {
      crown = part(rig, 'rock', pal.core, 0, 2.08, 0.25, 0.18, 0.3, 0.16);
    }
  } else if (threat === 'charger') {
    // Round ram-pig: low bean body, oversized nose, two swept cream horns.
    part(rig, 'round', pal.body, 0, 0.65, 0, 0.72, 0.56, 0.83);
    part(rig, 'round', pal.light, 0, 0.65, 0.77, 0.34, 0.24, 0.19);
    for (const side of [-1, 1]) {
      const horn = part(rig, 'cone', cream, side * 0.51, 1.18, 0.24, 0.17, 0.5, 0.17);
      horn.rotation.z = side * -0.35;
      part(rig, 'round', ink, side * 0.12, 0.67, 0.942, 0.045, 0.055, 0.022);
      for (const z of [-0.43, 0.43]) feet.push(part(rig, 'round', pal.dark,
        side * 0.46, 0.19, z, 0.23, 0.2, 0.27));
    }
    face(0.91, 0.66, 0.28);
  } else if (threat === 'barrage') {
    // Mushroom owl: tall stalk and broad spotted cap, little mitten wings.
    part(rig, 'round', cream, 0, 0.78, 0, 0.47, 0.68, 0.44);
    crown = part(rig, 'round', pal.body, 0, 1.48, -0.03, 0.92, 0.39, 0.77);
    for (const side of [-1, 1]) {
      part(rig, 'round', pal.light, side * 0.45, 1.72, 0.29, 0.16, 0.055, 0.14);
      wings.push(part(rig, 'round', pal.dark, side * 0.53, 0.8, 0, 0.19, 0.34, 0.22));
      feet.push(part(rig, 'round', pal.dark, side * 0.26, 0.12, 0.12, 0.23, 0.12, 0.3));
    }
    face(0.98, 0.4);
    part(rig, 'cone', pal.dark, 0, 0.77, 0.48, 0.1, 0.16, 0.1).rotation.x = Math.PI / 2;
    part(rig, 'round', cream, 0, 1.79, 0.1, 0.2, 0.055, 0.16);
  } else if (threat === 'summoner') {
    // Branch-crowned owl mage: upright robe, leaf arms and a tall seed staff.
    part(rig, 'cone', pal.body, 0, 0.65, 0, 0.61, 1.2, 0.52);
    part(rig, 'round', pal.light, 0, 1.22, 0.03, 0.5, 0.43, 0.43);
    part(rig, 'round', cream, 0, 1.22, 0.36, 0.39, 0.29, 0.12);
    face(1.3, 0.45, 0.19);
    for (const side of [-1, 1]) {
      wings.push(part(rig, 'rock', pal.dark, side * 0.62, 0.89, 0, 0.32, 0.19, 0.25));
      const branch = part(rig, 'cone', pal.dark, side * 0.3, 1.75, -0.05, 0.1, 0.7, 0.1);
      branch.rotation.z = side * -0.3;
      part(rig, 'round', pal.light, side * 0.45, 1.9, -0.05, 0.22, 0.12, 0.13);
      feet.push(part(rig, 'round', pal.dark, side * 0.24, 0.11, 0.08, 0.21, 0.11, 0.24));
    }
    part(rig, 'box', cream, 0.79, 0.9, 0.15, 0.07, 1.6, 0.07);
    crown = part(rig, 'rock', pal.core, 0.79, 1.88, 0.15, 0.25, 0.32, 0.25);
    const halo = part(rig, 'ring', cream, 0.79, 1.88, 0.15, 0.36, 0.36, 0.36);
    halo.rotation.y = 0.3;
  } else if (threat === 'trapper') {
    // Squat burrowing mole: broad shovel paws, striped back and three crystals.
    part(rig, 'round', pal.body, 0, 0.57, 0, 0.78, 0.52, 0.74);
    part(rig, 'rock', pal.dark, 0, 0.8, -0.28, 0.77, 0.48, 0.61);
    part(rig, 'round', pal.light, 0, 0.64, 0.62, 0.36, 0.24, 0.28);
    part(rig, 'rock', ink, 0, 0.7, 0.9, 0.12, 0.1, 0.1);
    face(0.91, 0.58, 0.25);
    for (const side of [-1, 1]) {
      feet.push(part(rig, 'round', pal.dark, side * 0.72, 0.21, 0.35, 0.37, 0.17, 0.4));
      for (let k = 0; k < 3; k++) part(rig, 'cone', cream,
        side * 0.72 + (k - 1) * 0.16, 0.23, 0.74, 0.07, 0.25, 0.07).rotation.x = Math.PI / 2;
    }
    for (let k = -1; k <= 1; k++) part(rig, 'rock', pal.core,
      k * 0.3, 1.15 - Math.abs(k) * 0.08, -0.25, 0.16, 0.35, 0.16);
  } else if (threat === 'reflector') {
    // Shield tortoise: wide faceted shell and a vertical front mirror crest.
    part(rig, 'rock', pal.dark, 0, 0.78, -0.12, 0.86, 0.75, 0.79);
    part(rig, 'round', pal.body, 0, 0.65, 0.47, 0.55, 0.5, 0.45);
    const shield = part(rig, 'ring', cream, 0, 0.75, 0.86, 0.62, 0.7, 0.6);
    crown = part(rig, 'round', pal.core, 0, 0.76, 0.85, 0.53, 0.62, 0.11);
    face(0.91, 0.945, 0.22);
    for (const side of [-1, 1]) {
      feet.push(part(rig, 'round', pal.light, side * 0.63, 0.18, 0.1, 0.25, 0.18, 0.37));
      const ear = part(rig, 'cone', pal.light, side * 0.48, 1.44, 0, 0.19, 0.38, 0.19);
      ear.rotation.z = side * -0.4;
    }
    shield.name = 'front-shield';
  } else {
    // Optional wind spirit: a floating teardrop with long leaf ears.
    part(rig, 'round', pal.body, 0, 0.9, 0, 0.55, 0.66, 0.48);
    crown = part(rig, 'cone', pal.light, 0, 1.58, 0, 0.28, 0.58, 0.25);
    for (const side of [-1, 1]) wings.push(part(rig, 'round', pal.dark,
      side * 0.65, 1.03, 0, 0.43, 0.12, 0.24));
    face(1.06, 0.44);
  }
  const nominalHeight = variant ? new THREE.Box3().setFromObject(rig).max.y : bossKind ? (bossKind === 'final' ? 2.65 : 2.6) : threat === 'charger' ? 1.5 : threat === 'trapper' ? 1.5 : 2.1;
  const scale = (options.height || variantDef?.height || (bossKind === 'final' ? 3.5 : bossKind ? 2.8 : 1.8)) / nominalHeight;
  const combined = consolidateRig(rig, parts, feet, wings, crown, spinners, orbiters,
    [variant || threat, bossKind || '', pal.body.uuid, options.area || 1].join(':'));
  crown = combined.crown;
  rig.scale.setScalar(scale);
  const shadow = new THREE.Mesh(GEO.disc, shadowMat);
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.025;
  shadow.scale.setScalar(options.radius || (bossKind === 'final' ? 1.8 : bossKind ? 1.35 : 0.85)); root.add(shadow);
  root.userData.enemyRig = { rig, parts, feet, wings, crown, scale, threat, bossKind, variant, spinners, orbiters, skeleton: combined.skeleton,
    phase: options.phase ?? Math.random() * Math.PI * 2, clock: 0,
    baseMaterials: parts.map(p => p.material), flashing: false,
    footY: feet.map(p => p.position.y), wingZ: wings.map(p => p.rotation.z), crownY: crown?.position.y };
  root.userData.variant = variant;
  root.userData.bossKind = bossKind;
  root.userData.visualClass = variant || bossKind || threat;
  return root;
}

export function animateEnemy(root, dt, state = {}) {
  const data = root.userData.enemyRig;
  if (!data) return;
  data.clock += Math.max(0, dt);
  const { rig, feet, wings, crown, scale, threat } = data;
  const t = (state.time ?? data.clock) + data.phase;
  const moving = state.paralyzed ? 0 : Math.min(1, Math.max(0, state.speed || 0) / 2.5);
  const step = t * (state.state === 'charge' ? 19 : 9);
  const hop = Math.abs(Math.sin(step));
  const hit = Math.min(1, Math.max(0, (state.hitFlash || 0) / 0.12));
  rig.position.y = (threat === 'orbiter' || ['mo_mine','mo_warden'].includes(data.variant)) ? 0.13 + Math.sin(t * 3) * 0.11 : hop * moving * 0.07;
  rig.rotation.z = Math.sin(step) * 0.055 * moving + Math.sin(t * 42) * hit * 0.1;
  rig.rotation.x = state.state === 'telegraph' ? -0.2 : state.state === 'charge' ? 0.15 : 0;
  const squash = Math.sin(step * 2) * moving * 0.035;
  rig.scale.set(scale * (1 + squash + hit * 0.1), scale * (1 - squash - hit * 0.12), scale);
  for (let i = 0; i < feet.length; i++) {
    feet[i].position.y = data.footY[i] + Math.max(0, Math.sin(step + i * Math.PI)) * moving * 0.16;
  }
  for (let i = 0; i < wings.length; i++) wings[i].rotation.z =
    data.wingZ[i] + (i ? 1 : -1) * (0.12 + Math.sin(t * 5) * 0.13 + moving * 0.12);
  for (const spinner of data.spinners) spinner.rotation.y = t * 0.65;
  for (const orbit of data.orbiters) {
    const angle = orbit.angle + t * 0.4;
    orbit.mesh.position.set(Math.cos(angle) * orbit.radius, orbit.y + Math.sin(t * 1.4 + orbit.angle) * 0.08, Math.sin(angle) * orbit.radius);
  }
  if (crown) crown.position.y = data.crownY + Math.sin(t * 4) * 0.025;
  const flashing = hit > 0;
  if (flashing !== data.flashing) {
    data.parts.forEach((part, i) => { part.material = flashing ? flash : data.baseMaterials[i]; });
    data.flashing = flashing;
  }
}

// Per-instance scene nodes are collected by JS; shared GPU resources must stay
// alive while other enemies exist. No per-enemy geometry/material disposal.
export function releaseEnemy(root) {
  // Bone textures belong to this instance; geometry and palette stay cached.
  root.userData.enemyRig?.skeleton.dispose();
  root.removeFromParent();
}




