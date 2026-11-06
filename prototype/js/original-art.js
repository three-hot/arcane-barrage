import * as THREE from 'three';

// Shared texture ownership: individual sprite disposal must not release these maps.
const paths = {
  hero: './assets/art-original/hero-v1.png',
  orbiter: './assets/enemy/orbiter.png',
  barrage: './assets/enemy/barrage.png',
  trapper: './assets/enemy/trapper.png',
  reflector: './assets/enemy/reflector.png'
};
const cache = new Map();
export function artTexture(name) {
  if (!paths[name]) throw new Error(`Unknown art texture: ${name}`);
  if (!cache.has(name)) {
    const tex = new THREE.TextureLoader().load(paths[name]);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    cache.set(name, tex);
  }
  return cache.get(name);
}
