import * as THREE from '../three.module.js';
import { createHero as createOriginalHero } from './hero.js';
import { createHero as createVroidHero } from './hero-vroid.js';
const legacy = new URLSearchParams(location.search).has('legacy');
const createHero = legacy ? createOriginalHero : createVroidHero;
const container = document.querySelector('#game');
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xb9cec2); scene.fog = new THREE.Fog(0xb9cec2, 28, 65);
const camera = new THREE.PerspectiveCamera(42, 1, .1, 120);
const renderer = new THREE.WebGLRenderer({antialias:true}); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.1; container.append(renderer.domElement); document.querySelector('#loading').remove();
scene.add(new THREE.HemisphereLight(0xfff5e4,0x768e72,2));
const sun=new THREE.DirectionalLight(0xffe5c2,3); sun.position.set(-12,20,10); sun.castShadow=true; sun.shadow.mapSize.set(2048,2048); Object.assign(sun.shadow.camera,{left:-24,right:24,top:24,bottom:-24,near:1,far:60}); sun.shadow.bias=-.0004; scene.add(sun);
const mat=(color,roughness=1)=>new THREE.MeshStandardMaterial({color,roughness});
const grass=mat(0x93ae7d), road=mat(0xc4ad8d), stone=mat(0xc5b7a1), dark=mat(0x626e5c), wood=mat(0x896a54), roof=mat(0xa66e67), leaf=mat(0x719d72), leaf2=mat(0x94b984);
function box(w,h,d,m,x,y,z){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);return mesh}
function cone(r,h,m,x,y,z,segments=7){const o=new THREE.Mesh(new THREE.ConeGeometry(r,h,segments),m);o.position.set(x,y,z);o.castShadow=true;scene.add(o);return o}
box(46,.35,38,grass,0,-.2,0);
// A winding road through a small village, with a junction and uneven paving.
box(5,.04,38,road,0,.01,0);box(15,.05,3.2,road,5,.025,-4);
const rng=(()=>{let n=13579;return()=>((n=(n*16807)%2147483647)-1)/2147483646})();
for(let i=0;i<110;i++){let x=(rng()-.5)*4.5,z=(rng()-.5)*36;let p=box(.35+rng()*.6,.035,.3+rng()*.7,stone,x,.055,z);p.rotation.y=rng()*.4;}
function house(x,z,s=1){box(4*s,2.65*s,3.5*s,stone,x,1.325*s,z);let r=box(2.95*s,.26*s,4.2*s,roof,x-1.05*s,3.27*s,z);r.rotation.z=.62;r=box(2.95*s,.26*s,4.2*s,roof,x+1.05*s,3.27*s,z);r.rotation.z=-.62;box(1*s,1.5*s,.12*s,wood,x,.75*s,z+1.8*s);box(.75*s,.75*s,.13*s,mat(0xf1d293),x-1.2*s,1.55*s,z+1.8*s);box(.5*s,1*s,.5*s,stone,x+1.1*s,3.47*s,z-.7*s)}
house(-7,-8,1.2);house(9,-9,1);house(-8,7,.85);house(11,6,1.15);
function tree(x,z,s){box(.42*s,1.8*s,.42*s,wood,x,.9*s,z);const crown=new THREE.Mesh(new THREE.SphereGeometry(1.4*s,12,8),leaf);crown.position.set(x,2.6*s,z);crown.scale.set(1,.85,1);crown.castShadow=true;scene.add(crown);const top=new THREE.Mesh(new THREE.SphereGeometry(.95*s,12,8),leaf2);top.position.set(x-.2*s,3.35*s,z);top.scale.set(1,.85,1);top.castShadow=true;scene.add(top)}
[[-14,-14,1.3],[-15,-4,1.1],[-13,12,1.4],[-7,15,1],[16,-15,1.3],[17,-1,1.1],[17,14,1.4],[8,15,.9],[-18,7,1]].forEach(a=>tree(...a));
function lamp(x,z){box(.18,2.5,.18,dark,x,1.25,z);box(.5,.55,.5,wood,x,2.65,z);const glow=new THREE.Mesh(new THREE.BoxGeometry(.35,.4,.35),new THREE.MeshStandardMaterial({color:0xffd387,emissive:0xffa52e,emissiveIntensity:2}));glow.position.set(x,2.65,z);scene.add(glow);let l=new THREE.PointLight(0xffb867,5,8);l.position.set(x,2.6,z);scene.add(l)}lamp(-3.5,-3);lamp(3.5,6);
for(let i=0;i<55;i++){let x=(rng()-.5)*40,z=(rng()-.5)*33;if(Math.abs(x)<3.4 || (Math.abs(z+4)<2.7&&x>0))continue;let o=new THREE.Mesh(new THREE.IcosahedronGeometry(.18+rng()*.25,0),i%3?leaf2:stone);o.position.set(x,.2,z);o.scale.y=.5;scene.add(o)}
const hero=createHero(THREE); scene.add(hero.group); hero.group.position.set(0,0,3);
const keys=new Set(); addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(e.code)){e.preventDefault();keys.add(e.code)}});addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());
let facing=new THREE.Vector3(0,0,-1), bolts=[];
// Shared geometry/materials keep repeated casts inexpensive.
const orbGeometry = new THREE.SphereGeometry(.16, 14, 10);
const haloGeometry = new THREE.TorusGeometry(.26, .024, 7, 24);
const sparkGeometry = new THREE.OctahedronGeometry(.055, 0);
const orbMaterial = new THREE.MeshBasicMaterial({color:0xe0faff});
const haloMaterial = new THREE.MeshBasicMaterial({color:0x59d9ff, transparent:true, opacity:.8, depthWrite:false});
const sparkMaterial = new THREE.MeshBasicMaterial({color:0x8ceaff});
function launch(origin) {
  const dir = facing.clone(), effect = new THREE.Group();
  effect.position.copy(origin).addScaledVector(dir, .16);
  const orb = new THREE.Mesh(orbGeometry, orbMaterial); effect.add(orb);
  const halo = new THREE.Mesh(haloGeometry, haloMaterial); effect.add(halo);
  halo.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1), dir);
  const sparks = [];
  for(let i=0;i<4;i++){const spark=new THREE.Mesh(sparkGeometry,sparkMaterial);effect.add(spark);sparks.push(spark)}
  scene.add(effect); bolts.push({mesh:effect,halo,sparks,dir,life:1.5,age:0});
}
container.addEventListener('pointerdown',()=>{
  if (legacy) { hero.cast(); launch(hero.group.position.clone().add(new THREE.Vector3(0,1.2,0)).addScaledVector(facing,.5)); }
  else hero.cast(launch);
});
hero.ready.catch(error => { console.error('Character failed to load:', error); });
function resize(){let w=container.clientWidth,h=container.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}addEventListener('resize',resize);resize();
const clock=new THREE.Clock();const target=new THREE.Vector3();
function frame(){requestAnimationFrame(frame);let dt=Math.min(clock.getDelta(),.05);let x=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));let z=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));let move=new THREE.Vector3(x,0,z);if(move.lengthSq()){move.normalize();facing.copy(move);hero.group.position.addScaledVector(move,4*dt);hero.group.position.x=THREE.MathUtils.clamp(hero.group.position.x,-21,21);hero.group.position.z=THREE.MathUtils.clamp(hero.group.position.z,-17,17)}hero.update(dt,!!move.lengthSq(),facing);for(let i=bolts.length-1;i>=0;i--){let b=bolts[i];b.mesh.position.addScaledVector(b.dir,12*dt);b.age+=dt;b.life-=dt;b.halo.rotateZ(dt*5);b.sparks.forEach((spark,j)=>{const a=b.age*7+j*Math.PI/2;spark.position.set(Math.cos(a)*.27,Math.sin(a)*.27,-.18-j*.08)});if(b.life<=0){scene.remove(b.mesh);bolts.splice(i,1)}}target.copy(hero.group.position).add(new THREE.Vector3(0,1,0));camera.position.lerp(new THREE.Vector3(target.x+7*(new URLSearchParams(location.search).has('inspect')?.25:1),target.y+9*(new URLSearchParams(location.search).has('inspect')?.25:1),target.z+11*(new URLSearchParams(location.search).has('inspect')?.25:1)),1-Math.exp(-4*dt));camera.lookAt(target);renderer.render(scene,camera)}camera.position.set(7,10,14);frame();

