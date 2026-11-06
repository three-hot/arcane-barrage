import * as THREE from 'three';
import { shoreScale } from './shore.js';
import { GLTFLoader } from '../style-lab/jsm/loaders/GLTFLoader.js';

const params = new URLSearchParams(location.search);
export const meadowEnabled = params.has('duelist') || (params.has('kaykit') && params.has('meadow'));
export let meadowGroundTexture;
const forest = new Map();
const textures = {};
const base = new URL('../assets/meadow/', import.meta.url);
const models = {
  oak: 'Tree_1_A_Color1', pine: 'Tree_3_A_Color1', bush: 'Bush_2_A_Color1',
  rock: 'Rock_1_A_Color1', grass: 'Grass_2_A_Color1'
};

if (meadowEnabled) {
  const loader = new GLTFLoader(), textureLoader = new THREE.TextureLoader();
  const loadModels = async () => {
    const loaded = await Promise.all(Object.entries(models).map(async ([key, name]) => {
      const gltf = await loader.loadAsync(new URL('kaykit/' + name + '.gltf', base).href);
      return [key, gltf.scene.getObjectByProperty('isMesh', true)];
    }));
    const atlas = loaded[0][1].material.map;
    // Retone the author's shared atlas once: olive foliage, cool shadow, warm bark.
    const painted=document.createElement('canvas'); painted.width=atlas.image.width; painted.height=atlas.image.height;
    const brush=painted.getContext('2d'); brush.drawImage(atlas.image,0,0);
    const pixels=brush.getImageData(0,0,painted.width,painted.height);
    for(let i=0;i<pixels.data.length;i+=4) {
      const [red,green,blue]=[pixels.data[i],pixels.data[i+1],pixels.data[i+2]];
      if(green<=red || green<=blue) continue;
      const t=Math.min(1,(green*.65+red*.35)/185);
      pixels.data[i]=40+133*t; pixels.data[i+1]=74+104*t; pixels.data[i+2]=65+49*t;
    }
    brush.putImageData(pixels,0,0);
    const palette=atlas.clone();palette.image=painted;palette.needsUpdate=true;
    const sharedMaterial = new THREE.MeshLambertMaterial({map:palette});
    sharedMaterial.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 brushPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nbrushPos=position;');
      shader.fragmentShader='varying vec3 brushPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 q=brushPos.xz*4.0+vec2(brushPos.y*.78,brushPos.y*1.6);
        vec2 cells=fract(q+vec2(floor(q.y)*.37,0.))-.5;
        float stroke=1.-smoothstep(.22,.50,length(cells*vec2(.95,1.6)));
        diffuseColor.rgb*=.975+.05*stroke;
      `);
    };
    atlas.dispose();
    for (const [key, mesh] of loaded) {
      forest.set(key, {geometry: mesh.geometry, material: sharedMaterial});
      if (mesh.material.map !== atlas) mesh.material.map.dispose();
      mesh.material.dispose();
    }
  };
  try {
    const ground = textureLoader.loadAsync(new URL('grassland.webp',base).href).then(texture => {
      texture.colorSpace=THREE.SRGBColorSpace; texture.anisotropy=4; meadowGroundTexture=texture;
    });
    await Promise.all([loadModels(), ground, ...['flame_01', 'spark_01'].map(async name => {
      textures[name] = await textureLoader.loadAsync(new URL('kenney/' + name + '.png', base).href);
      // Kenney supplies opaque grayscale masks. The green channel drives alpha.
    })]);
  } catch (error) {
    const note = document.createElement('p');
    note.textContent = '魔法草地素材加载失败，请刷新试玩页面。';
    note.style.cssText = 'position:fixed;inset:30% 20% auto;z-index:999;background:white;padding:20px';
    document.body.append(note);
    throw error;
  }
}

// Every instance uses the original mesh and atlas. The area owns only the instance buffers.
export function plantMeadow(group, colliders) {
  const layout = Object.fromEntries(Object.keys(models).map(key => [key, []]));
  let seed = 15491;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const place = (key, x, z, scale) => layout[key].push([x, z, scale, random() * Math.PI * 2]);
  for (const cover of colliders) {
    if (cover.kind === 'tree') place('oak', cover.x, cover.z, 1.45);
    if (!cover.kind && cover.radius) place('rock', cover.x, cover.z, cover.radius * 2);
  }
  // The silhouettes follow anchored trunks. Every tree stands on walkable land.
  for (const c of colliders.filter(c=>c.kind==='tree')) {
    place('pine',c.x+.48,c.z-.46,0.65+random()*.35);
    place('bush',c.x-.7,c.z+.3,1.35);
  }
  for (let i=0;i<46;i++) {
    const a=random()*Math.PI*2, x=Math.cos(a)*50, z=Math.sin(a)*50;
    const scale=shoreScale(x,z,.85+random()*1.2);
    place(i%3?'bush':'rock',x*scale,z*scale,1.2+random()*1.75);
  }
  for (const [x,z] of [[-12,-8],[13,5],[-11,13],[8,17],[-23,-15],[19,-20],[22,-7]]) {
    for (let j = 0; j < 4; j++) {
      const a = random() * Math.PI * 2;
      place('bush', x + 1.6 * Math.cos(a), z + 1.6 * Math.sin(a), 0.8 + random() * 1.5);
    }
  }
  for (let i = 0; i < 100; i++) {
    const x = (random() - 0.5) * 61, z = (random() - 0.5) * 50;
    if (shoreScale(x,z,1)<1) continue;
    for (let j = 0; j < 3; j++) place('grass', x + random() * 0.5, z + random() * 0.5, 0.35 + random() * 0.42);
  }
  const transform = new THREE.Object3D();
  for (const [key, places] of Object.entries(layout)) {
    const {geometry, material} = forest.get(key);
    const mesh = new THREE.InstancedMesh(geometry, material, places.length);
    mesh.name = 'KayKit Forest · ' + key;
    mesh.userData.sharedForest = true;
    places.forEach(([x,z,scale,angle], i) => {
      transform.position.set(x, 0.02, z); transform.rotation.y = angle; transform.scale.setScalar(scale);
      transform.updateMatrix(); mesh.setMatrixAt(i, transform.matrix);
      if (key !== 'rock') mesh.setColorAt(i,new THREE.Color([0x9bc5af,0xb7cfa6,0xd6cb9c,0x98cfc4][i%4]));
    });
    mesh.computeBoundingSphere(); mesh.castShadow = key === 'oak' || key === 'pine'; mesh.receiveShadow = true;
    group.add(mesh);
  }
}

// Two GPU batches for the entire battle. Each particle is a camera-facing quad.
export function createFireEffects(scene) {
  const capacity = 96;
  // Bake a warm ramp into the artist's grayscale flame once. The outline stays
  // readable on bright grass while the hot centre reads yellow at game scale.
  const mask = textures.flame_01.image;
  const canvas = document.createElement('canvas');
  canvas.width = mask.width; canvas.height = mask.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(mask, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const heat = Math.min(1, pixels.data[i] / 195);
    pixels.data[i] = 255;
    pixels.data[i+1] = 40 + 215 * heat;
    pixels.data[i+2] = 8 + 178 * heat * heat * heat;
    pixels.data[i+3] = 255 * Math.min(1, heat * 2.8);
  }
  ctx.putImageData(pixels, 0, 0);
  const flameMap = new THREE.CanvasTexture(canvas);
  flameMap.colorSpace = THREE.SRGBColorSpace;
  const fireballMaterial = new THREE.SpriteMaterial({map:flameMap, depthWrite:false, toneMapped:false});
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  const plane = new THREE.PlaneGeometry(1, 1);
  const stats = { casts: 0, hits: 0, trails: 0 };
  function makeBatch(texture) {
    const mat = new THREE.MeshBasicMaterial({alphaMap:texture, transparent:true, depthWrite:false,
      toneMapped:false, opacity:0.92});
    const mesh = new THREE.InstancedMesh(plane, mat, capacity);
    mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 3;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return {mesh, particles: []};
  }
  const flames = makeBatch(textures.flame_01), sparks = makeBatch(textures.spark_01);
  function emit(batch, pos, size, life, vx, vy, vz, tint) {
    if (batch.particles.length >= capacity) return;
    batch.particles.push({x:pos.x,y:pos.y,z:pos.z,size,life,age:0,vx,vy,vz,tint,rotation:Math.random()*Math.PI*2});
  }
  return {
    stats,
    projectile() {
      const sprite = new THREE.Sprite(fireballMaterial);
      sprite.scale.setScalar(2.55); sprite.userData.sharedFireball = true;
      const root = new THREE.Group(); root.add(sprite);
      return root;
    },
    cast(pos) { stats.casts++; emit(flames,pos,1.6,0.19,0,1.3,0,0xffa52f); },
    trail(p, dt) {
      p.emberClock = (p.emberClock || 0) - dt;
      if (p.emberClock > 0) return;
      p.emberClock = 0.035; stats.trails++;
      emit(flames,p.pos,1.15,0.24,0,0.85,0,0xff7224);
    },
    hit(pos) {
      stats.hits++;
      emit(flames,pos,2.65,0.32,0,2,0,0xff6a0a);
      emit(flames,pos,1.75,0.18,0,1.5,0,0xffeb99);
      for (let i=0; i<7; i++) {
        const a=i*Math.PI*2/7 + Math.random()*0.3;
        emit(sparks,pos,0.68,0.26+Math.random()*0.15,Math.cos(a)*4,1+Math.random()*3,Math.sin(a)*4,0xffb331);
      }
    },
    clear() {
      for (const b of [flames,sparks]) { b.particles.length=0; b.mesh.count=0; }
      stats.casts=stats.hits=stats.trails=0;
    },
    update(dt, camera) {
      for (const {particles,mesh} of [flames,sparks]) {
        let live=0;
        for (const p of particles) {
          p.age+=dt;
          if (p.age >= p.life) continue;
          p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt;
          dummy.position.set(p.x,p.y,p.z); dummy.quaternion.copy(camera.quaternion); dummy.rotateZ(p.rotation);
          dummy.scale.setScalar(p.size*(1-p.age/p.life)); dummy.updateMatrix();
          mesh.setMatrixAt(live,dummy.matrix); mesh.setColorAt(live,colour.setHex(p.tint));
          particles[live++]=p;
        }
        particles.length=live; mesh.count=live;
        if (live) { mesh.instanceMatrix.needsUpdate=true; mesh.instanceColor.needsUpdate=true; }
      }
    }
  };
}
