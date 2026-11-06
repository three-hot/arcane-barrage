import * as THREE from 'three';
import { makeSprite, makeShadow } from './pixel-sprites.js';
import { artTexture } from './original-art.js';
import { GLTFLoader } from '../style-lab/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from '../style-lab/jsm/utils/BufferGeometryUtils.js';
import { kaykitEnabled, buildKaykitCharacter, animateKaykit, castKaykit, resetKaykit, elementKaykit } from './kaykit.js';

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

const hurtTint = new THREE.Color(1, .38, .38);
const upAxis = new THREE.Vector3(0, 1, 0);
const aimTurn = new THREE.Quaternion();

// Keep the original illustration as a safe fallback for model load failure.
export function buildCharacter(el = 'fire') {
  if (kaykitEnabled) return buildKaykitCharacter(el);
  const element = ELEMENT_SPEC[el] ? el : 'fire';
  const root = new THREE.Group(); root.name = 'OriginalMage';
  const sprite = makeSprite(artTexture('hero'), 1.60, 1.75);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.53, 32),
    new THREE.MeshBasicMaterial({color:ELEMENT_SPEC[element].core, transparent:true, opacity:0.78, depthWrite:false, side:THREE.DoubleSide}));
  ring.rotation.x = -Math.PI/2; ring.position.y = 0.035;
  root.add(makeShadow(0.42), ring, sprite);
  const rig = {root, sprite, ring, spec:ELEMENT_SPEC[element], element, model:null, mixer:null,
    cloakParts:[], cloakClock:0, cloakMotion:0, cloakNormalFrame:0, castRemaining:0, materials:[]};
  // Keep the original character visible until all required model clips exist.
  const characterAsset = new URLSearchParams(location.search).has('previous_mage') ? 'mage-acceptance.glb' : 'mage-anime-rounded.glb';
  rig.ready = new GLTFLoader().loadAsync(new URL('../3d-sample/hero-assets/' + characterAsset, import.meta.url).href)
    .then(gltf => {
      const clips = Object.fromEntries(gltf.animations.map(clip => [clip.name, clip]));
      if (!clips.idle || !clips.walk || !clips.cast) throw new Error('Character animation clips missing');
      const upper = clips.cast.clone();
      upper.tracks = upper.tracks.filter(t => /^J_Bip_(?:C_(?:Spine|Chest|UpperChest|Neck|Head)|[LR]_(?:Shoulder|UpperArm|LowerArm|Hand|Thumb[123]|Index[123]|Middle[123]|Ring[123]|Little[123]))\.quaternion$/.test(t.name));
      if (!upper.tracks.length) throw new Error('Character cast bones missing');
      THREE.AnimationUtils.makeClipAdditive(upper, 0, upper, 24);
      const figure = new THREE.Group(); figure.rotation.y = Math.PI; figure.scale.setScalar(1.7);
      figure.add(gltf.scene);
      gltf.scene.traverse(o => {
        if (!o.isMesh) return;
        // The game already draws the player's soft ground shadow. Avoid a
        // second skinned shadow pass for every small costume mesh.
        o.castShadow = false; o.receiveShadow = false;
        const clone = m => { const c = m.clone(); if (c.color) rig.materials.push({material:c, color:c.color.clone()}); return c; };
        o.material = Array.isArray(o.material) ? o.material.map(clone) : clone(o.material);
        if (/^Cloak(?:$|_)/.test(o.name) && o.isSkinnedMesh && o.geometry?.attributes.position) {
          o.geometry = o.geometry.clone();
          const position = o.geometry.attributes.position;
          position.setUsage(THREE.DynamicDrawUsage);
          rig.cloakParts.push({geometry:o.geometry, position, base:new Float32Array(position.array)});
          o.frustumCulled = false;
        }
      });
      // Batch matching small, single-material costume pieces sharing one
      // skeleton and coordinate space. Keep animated cape pieces separate
      // from stationary costume pieces, while merging like cape trims.
      const batches = new Map();
      gltf.scene.traverse(o => {
        if (!o.isSkinnedMesh || Array.isArray(o.material) || !o.material.name.startsWith('Mage | ') || o.geometry.morphAttributes.position) return;
        if (!o.parent || o.position.lengthSq() || o.quaternion.x || o.quaternion.y || o.quaternion.z || o.quaternion.w !== 1 || !o.scale.equals(new THREE.Vector3(1,1,1))) return;
        const cloak = o.name.startsWith('Cloak');
        const key = [o.parent.uuid, o.material.name, cloak, Boolean(o.geometry.index), Object.keys(o.geometry.attributes).sort().join(',')].join('|');
        if (!batches.has(key)) batches.set(key, []);
        batches.get(key).push(o);
      });
      for (const pieces of batches.values()) {
        if (pieces.length < 2) continue;
        const first = pieces[0];
        if (pieces.some(o => !o.bindMatrix.equals(first.bindMatrix) || o.skeleton.bones.length !== first.skeleton.bones.length || o.skeleton.bones.some((bone, i) => bone !== first.skeleton.bones[i]))) continue;
        const geometry = mergeGeometries(pieces.map(o => o.geometry));
        if (!geometry) continue;
        const merged = new THREE.SkinnedMesh(geometry, first.material);
        merged.name = first.name.startsWith('Cloak') ? 'Cloak_batched' : 'Costume_batched';
        merged.bind(first.skeleton, first.bindMatrix); merged.frustumCulled = false;
        first.parent.add(merged);
        const removed = new Set(pieces.slice(1).map(o => o.material));
        rig.materials = rig.materials.filter(item => !removed.has(item.material));
        if (first.name.startsWith('Cloak')) {
          const geometries = new Set(pieces.map(o => o.geometry));
          rig.cloakParts = rig.cloakParts.filter(part => !geometries.has(part.geometry));
          const position = geometry.attributes.position; position.setUsage(THREE.DynamicDrawUsage);
          rig.cloakParts.push({geometry, position, base:new Float32Array(position.array)});
        }
        pieces.forEach(o => o.removeFromParent());
      }
      rig.spine = gltf.scene.getObjectByName('J_Bip_C_Spine');
      rig.mixer = new THREE.AnimationMixer(gltf.scene);
      rig.idle = rig.mixer.clipAction(clips.idle); rig.walk = rig.mixer.clipAction(clips.walk);
      rig.walk.timeScale = .906;
      rig.castAction = rig.mixer.clipAction(upper); rig.castAction.setLoop(THREE.LoopOnce, 1); rig.castAction.clampWhenFinished = true;
      rig.current = rig.idle; rig.idle.play(); rig.model = figure;
      root.add(figure); sprite.visible = false;
      return true;
    }).catch(error => { console.warn('3D character unavailable; using illustration.', error); return false; });
  return rig;
}
export function animateCharacter(rig, dt, state = {}) {
  if (rig.kaykit) return animateKaykit(rig, dt, state);
  const dead = state.dead || 0, hurt = state.hurt || 0, dash = state.dash || 0;
  const moving = !!state.moving, casting = (state.casting || 0) > 0.1;
  if (rig.model) {
    // Calibrated against support phases at model scale 1.7 and speed 8.4.
    if (Number.isFinite(state.speed)) rig.walk.timeScale = Math.min(2.5, Math.max(0, state.speed) * .906 / 8.4);
    const next = moving && !dead ? rig.walk : rig.idle;
    if (next !== rig.current) { rig.current.fadeOut(.12); next.reset().fadeIn(.12).play(); rig.current = next; }
    if (dead && rig.castRemaining) { rig.castAction.stop(); rig.castRemaining = 0; }
    rig.mixer.update(Math.max(0, Math.min(dt || 0, .1)));
    if (moving && rig.castRemaining > 0 && rig.spine && Number.isFinite(state.aimOffset)) {
      aimTurn.setFromAxisAngle(upAxis, THREE.MathUtils.clamp(state.aimOffset, -.65, .65));
      rig.spine.quaternion.multiply(aimTurn);
    }
    if (rig.castRemaining > 0) {
      rig.castRemaining = Math.max(0, rig.castRemaining - dt);
      if (!rig.castRemaining) rig.castAction.fadeOut(.12);
    }
    const size = dead ? Math.max(.01, 1 - Math.max(0, dead / 1.2 - .45) / .55) : 1;
    rig.model.scale.setScalar(1.7 * size);
    rig.model.rotation.z = dead ? Math.min(1, dead / 1.2) * 1.1 : dash ? -.16 : 0;
    for (const entry of rig.materials) { entry.material.color.copy(entry.color); if (hurt > 0) entry.material.color.multiply(hurtTint); }
    rig.cloakClock += dt;
    const target = rig.castRemaining > 0 ? .8 : moving ? 1 : .12;
    rig.cloakMotion += (target - rig.cloakMotion) * (1 - Math.exp(-7 * dt));
    const back = rig.cloakMotion * (.025 + .016 * Math.sin(rig.cloakClock * 7));
    const side = rig.cloakMotion * .018 * Math.sin(rig.cloakClock * 5.5);
    const updateNormals = (++rig.cloakNormalFrame % 4) === 0;
    for (const part of rig.cloakParts) {
      for (let i = 0; i < part.position.count; i++) {
        const k = i * 3, w = Math.max(0, Math.min(1, (1.38 - part.base[k + 1]) / .705)), bend = w * w;
        part.position.setXYZ(i, part.base[k] + side * bend, part.base[k + 1], part.base[k + 2] + back * bend);
      }
      part.position.needsUpdate = true;
      if (updateNormals) part.geometry.computeVertexNormals();
    }
  }
  const phase = state.walkPhase || 0;
  rig.sprite.position.y = moving ? Math.abs(Math.sin(phase))*0.055 : Math.sin((state.time || 0)*2)*0.015;
  rig.sprite.material.color.setHex(hurt > 0 ? 0xff7777 : 0xffffff);
  rig.sprite.material.rotation = dead ? Math.min(1, dead/1.2)*1.1 : dash ? -0.16 : casting ? 0.08 : moving ? Math.sin(phase)*0.035 : 0;
  const size = dead ? Math.max(0.01, 1-Math.max(0, dead/1.2-0.45)/0.55) : 1;
  const castPulse = casting ? 1.06 : 1;
  rig.sprite.scale.set(1.60*size*castPulse, 1.75*size*castPulse, 1);
}
export function applyElement(rig, el) {
  if (rig.kaykit) return elementKaykit(rig, el);
  if (!ELEMENT_SPEC[el] || rig.element === el) return;
  rig.element = el; rig.spec = ELEMENT_SPEC[el];
  rig.ring.material.color.setHex(rig.spec.core);
}

// Visual-only event; combat launches its projectiles on its own clock.
export function castCharacter(rig) {
  if (rig.kaykit) return castKaykit(rig);
  if (!rig.castAction) return;
  // Combat fires immediately. Start the visual at its existing release pose
  // instead of postponing the projectile for the animation's wind-up.
  const release = Math.min(10 / 24, rig.castAction.getClip().duration * .9);
  rig.castAction.reset().setEffectiveWeight(1).play();
  rig.castAction.time = release;
  rig.castRemaining = rig.castAction.getClip().duration - release;
  rig.mixer.update(0);
}

export function resetCharacter(rig) {
  if (rig.kaykit) return resetKaykit(rig);
  if (!rig.mixer) return;
  rig.castAction.stop(); rig.castRemaining = 0;
  rig.current.stop(); rig.idle.reset().setEffectiveWeight(1).play(); rig.current = rig.idle;
  rig.cloakClock = 0; rig.cloakMotion = 0;
}
