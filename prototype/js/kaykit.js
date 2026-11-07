import * as THREE from 'three';
import { GLTFLoader } from '../style-lab/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from '../style-lab/jsm/utils/BufferGeometryUtils.js';
import { buildCrowdRig, animateCrowdRig, releaseCrowdRig } from './kaykit-crowd.js';
export { flushCrowds, crowdInstanceCount } from './kaykit-crowd.js';

const knightTrial = new URLSearchParams(location.search).has('duelist');
export const kaykitEnabled = knightTrial || new URLSearchParams(location.search).has('kaykit');
export const crowdOptimized = kaykitEnabled && !new URLSearchParams(location.search).has('legacyCrowd');
const assets = {
  mage: new URL(knightTrial?'../assets/kaykit/adventurers/Rogue.glb':'../assets/kaykit/adventurers/Mage.glb', import.meta.url).href,
  skeleton: new URL('../assets/kaykit/skeletons/Skeleton_Warrior.glb', import.meta.url).href
};
const cache = new Map();
export const kaykitStats = { loaded: {}, failed: [], liveSkeletons: 0 };
const colours = {fire:0xff7848,wind:0x50d7b1,thunder:0xb996ff,water:0x69c6ff,wood:0xa6d46a,earth:0xebc278};

// Merge compatible costume parts once, before cloning. Animation still drives
// the original bones; shared geometry/textures are never disposed per enemy.
function batchSkinParts(scene) {
  const groups = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isSkinnedMesh || Array.isArray(o.material) || o.geometry.morphAttributes.position) return;
    if (o.position.lengthSq() || o.quaternion.angleTo(new THREE.Quaternion()) > 1e-5 || !o.scale.equals(new THREE.Vector3(1,1,1))) return;
    const key = `${o.parent.uuid}:${o.material.uuid}:${Object.keys(o.geometry.attributes).sort()}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });
  for (const parts of groups.values()) {
    if (parts.length < 2) continue;
    const first = parts[0];
    if (parts.some(o => !o.bindMatrix.equals(first.bindMatrix) || o.skeleton.bones.some((b,i)=>b!==first.skeleton.bones[i]))) continue;
    const geometry = mergeGeometries(parts.map(o=>o.geometry));
    if (!geometry) continue;
    const merged = new THREE.SkinnedMesh(geometry, first.material);
    merged.name = 'KayKit_BatchedBody'; merged.bind(first.skeleton, first.bindMatrix);
    merged.frustumCulled = false; first.parent.add(merged);
    parts.forEach(o=>o.removeFromParent());
  }
}
function template(kind) {
  if (!cache.has(kind)) cache.set(kind, new GLTFLoader().loadAsync(assets[kind]).then(gltf=>{
    if (!gltf.animations.some(c=>c.name==='Idle') || !gltf.animations.some(c=>c.name==='Running_A')) throw Error(`Missing ${kind} animations`);
    if (kind==='mage') for (const name of ['Spellbook','Spellbook_open','1H_Wand']) {
      const o=gltf.scene.getObjectByName(name); if(o)o.visible=false;
    }
    if (kind==='mage' && knightTrial) for(const name of ['Knife_Offhand','1H_Crossbow','2H_Crossbow','Throwable','Rogue_Cape']) gltf.scene.getObjectByName(name)?.removeFromParent();
    batchSkinParts(gltf.scene);
    let meshes=0,triangles=0;
    gltf.scene.traverse(o=>{if(o.isMesh&&o.visible){meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
    kaykitStats.loaded[kind]={meshes,triangles,clips:gltf.animations.map(c=>c.name)};
    return gltf;
  }).catch(error=>{kaykitStats.failed.push(`${kind}: ${error.message}`); throw error;}));
  return cache.get(kind);
}
// Clone bone bindings as well as the object hierarchy. Object3D.clone alone
// would make all enemies share a skeleton and corrupt independent animations.
function cloneRig(source) {
  const clone=source.clone(true), sourceByClone=new Map(), cloneBySource=new Map(), skeletonCopies=new Map();
  function pair(a,b){sourceByClone.set(b,a);cloneBySource.set(a,b);a.children.forEach((c,i)=>pair(c,b.children[i]));}
  pair(source,clone);
  clone.traverse(o=>{if(o.isSkinnedMesh){const original=sourceByClone.get(o);
    if(!skeletonCopies.has(original.skeleton)){
      const skeleton=original.skeleton.clone();skeleton.bones=original.skeleton.bones.map(b=>cloneBySource.get(b));skeletonCopies.set(original.skeleton,skeleton);
    }
    o.skeleton=skeletonCopies.get(original.skeleton);o.bind(o.skeleton,original.bindMatrix);o.frustumCulled=false;
  }});
  return clone;
}
function create(kind,height) {
  const root=new THREE.Group(); root.name=`KayKit_${kind}`;
  const ring=new THREE.Mesh(new THREE.RingGeometry(.42,.49,24),new THREE.MeshBasicMaterial({color:kind==='mage'?0xff7848:0xbd6043,transparent:true,opacity:.7,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;ring.position.y=.025;root.add(ring);
  const rig={kaykit:true,kind,root,ring,model:null,mixer:null,current:null,materials:[],castRemaining:0,released:false};
  if(kind==='skeleton')kaykitStats.liveSkeletons++;
  rig.ready=template(kind).then(gltf=>{
    if(rig.released)return false;
    const model=cloneRig(gltf.scene), materialCopies=new Map();
    model.traverse(o=>{if(!o.isMesh)return;o.castShadow=false;o.receiveShadow=false;
      const copy=m=>{if(!materialCopies.has(m)){const c=m.clone();c.roughness=1;materialCopies.set(m,c);rig.materials.push({material:c,color:c.color.clone()});}return materialCopies.get(m);};
      o.material=Array.isArray(o.material)?o.material.map(copy):copy(o.material);
    });
    const box=new THREE.Box3().setFromObject(model), scale=height/(box.max.y-box.min.y);
    const figure=new THREE.Group();figure.add(model);figure.scale.setScalar(scale);figure.position.set(-(box.min.x+box.max.x)*scale/2,-box.min.y*scale,-(box.min.z+box.max.z)*scale/2);
    root.add(figure);rig.model=figure;rig.scale=scale;
    if(kind==='mage'&&knightTrial){
      const sword=model.getObjectByName('Knife');
      if(!sword)throw Error('Light swordsman blade attachment missing');
      sword.name='Duelist_Sword';sword.scale.set(1.18,1.48,1);
      const inlay=new THREE.Mesh(new THREE.OctahedronGeometry(1),new THREE.MeshBasicMaterial({color:0x8fffe3,toneMapped:false}));
      inlay.name='Rune inlay';inlay.position.y=.53;inlay.scale.set(.034,.36,.077);
      sword.add(inlay);
    }
    rig.mixer=new THREE.AnimationMixer(model);rig.animationRoot=model;
    const clips=Object.fromEntries(gltf.animations.map(c=>[c.name,c]));
    rig.idle=rig.mixer.clipAction(clips.Idle);rig.walk=rig.mixer.clipAction(clips.Running_A);
    rig.current=rig.idle;rig.idle.play();rig.idle.time=Math.random()*clips.Idle.duration;
    if(kind==='mage') {
      if(knightTrial){
        rig.swordActions=['1H_Melee_Attack_Slice_Horizontal','1H_Melee_Attack_Slice_Diagonal','1H_Melee_Attack_Stab'].map(name=>{
          const clip=clips[name].clone();
          clip.tracks=clip.tracks.filter(t=>/^(?:spine|chest|head|(?:upperarm|lowerarm|wrist|hand|handslot)[._]?[lr])\./.test(t.name));
          const act=rig.mixer.clipAction(clip);act.setLoop(THREE.LoopOnce,1);return act;
        });
      }
      const upper=clips.Spellcast_Shoot.clone();
      // Three sanitizes author names such as upperarm.l to upperarml.
      upper.tracks=upper.tracks.filter(t=>/^(?:spine|chest|head|(?:upperarm|lowerarm|wrist|hand|handslot)[._]?[lr])\./.test(t.name));
      if(!upper.tracks.length)throw Error('Mage upper-body casting tracks missing');
      THREE.AnimationUtils.makeClipAdditive(upper,0,clips.Idle,30);
      rig.castAction=rig.mixer.clipAction(upper);rig.castAction.setLoop(THREE.LoopOnce,1);rig.castAction.clampWhenFinished=true;
    }
    rig.mixer.update(0);return true;
  }).catch(error=>{rig.error=error.message;console.error('KayKit asset failed',error);return false;});
  return rig;
}
export function buildKaykitCharacter(element='fire') {const rig=create('mage',2.05);rig.element=element;rig.ring.material.color.setHex(colours[element]);return rig;}
export function buildKaykitEnemy(options={}) {
  if(new URLSearchParams(location.search).has('legacyCrowd')){const rig=create('skeleton',options.height||1.85);rig.variant=options.variant;rig.root.userData.kaykitRig=rig;return rig.root;}
  const root=new THREE.Group();root.name='KayKit_skeleton';
  const rig={kaykit:true,kind:'skeleton',root,variant:options.variant,model:null,released:false};root.userData.kaykitRig=rig;kaykitStats.liveSkeletons++;
  rig.ready=template('skeleton').then(async gltf=>{
    if(rig.released)return false;
    await buildCrowdRig(root,gltf,options.height||1.85,rig);
    if(rig.released)return false;
    kaykitStats.crowd={vertices:rig.batch.vertices,triangles:rig.batch.triangles,textureBytes:rig.batch.bytes,clipFrames:rig.batch.ranges.map(r=>r.count),mode:'instanced-vertex-animation'};
    return !!rig.model;
  }).catch(error=>{rig.error=error.message;kaykitStats.failed.push(error.message);console.error('KayKit crowd unavailable',error);return false;});
  return root;
}
export function animateKaykit(rig,dt,state={}) {
  if(!rig.model||rig.released)return;
  if(rig.vat)return animateCrowdRig(rig,dt,state);
  const moving=state.moving??((state.speed||0)>.08&&!state.paralyzed);
  const next=moving&&!state.dead?rig.walk:rig.idle;
  if(next!==rig.current){rig.current.fadeOut(.12);next.reset().fadeIn(.12).play();rig.current=next;}
  rig.walk.timeScale=Math.min(2.4,Math.max(.15,(state.speed||4.2)/4.2));
  rig.mixer.update(Math.max(0,Math.min(dt,.1)));
  if(rig.castRemaining>0){rig.castRemaining-=dt;if(rig.castRemaining<=0)rig.castAction.fadeOut(.12);}
  for(const entry of rig.materials){entry.material.color.copy(entry.color);if((state.hurt||state.hitFlash||0)>0)entry.material.color.multiplyScalar(1.5);if(state.paralyzed)entry.material.color.multiply(new THREE.Color(.6,.75,1));}
  rig.model.rotation.z=state.dead?Math.min(1,state.dead/1.2)*1.1:state.dash?-.12:0;
}
export function castKaykit(rig) {if(!rig.castAction)return;rig.castAction.reset().setEffectiveWeight(1).play();rig.castRemaining=rig.castAction.getClip().duration;}
export function resetKaykit(rig) {if(!rig.mixer)return;rig.mixer.stopAllAction();rig.castRemaining=0;rig.idle.reset().play();rig.current=rig.idle;rig.model.rotation.z=0;}
export function elementKaykit(rig,element){rig.element=element;rig.ring.material.color.setHex(colours[element]||colours.fire);}
export function releaseKaykit(rig){if(rig.released)return;rig.released=true;if(rig.kind==='skeleton')kaykitStats.liveSkeletons--;if(rig.vat){releaseCrowdRig(rig);rig.root.removeFromParent();return;}if(!rig.materials){rig.root.removeFromParent();return;}rig.mixer?.stopAllAction();if(rig.mixer)rig.mixer.uncacheRoot(rig.animationRoot);rig.materials.forEach(x=>x.material.dispose());const skeletons=new Set();rig.root.traverse(o=>{if(o.isSkinnedMesh)skeletons.add(o.skeleton);});skeletons.forEach(s=>s.dispose());rig.ring.geometry.dispose();rig.ring.material.dispose();rig.root.removeFromParent();}
export const preloadKaykit = () => Promise.all([template('mage'),template('skeleton')]);
