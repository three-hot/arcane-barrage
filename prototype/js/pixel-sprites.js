import * as THREE from 'three';

// Original 32 x 32 artwork, drawn on an integer grid. Canvas textures are
// shared across instances and use nearest-neighbour sampling throughout.
const cache = new Map();
const palettes = {
  fire:['#8d3e38','#e56747','#ffcf6a'], wind:['#286e70','#45bba0','#c4f5bc'],
  thunder:['#52427b','#8a6aca','#e8d1ff'], water:['#2f628c','#4ba6ca','#bdefff'],
  wood:['#476c42','#78a858','#dcf3a0'], earth:['#79543b','#c18c4d','#fbe39c']
};
function texture(key, draw) {
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 32;
  const c = canvas.getContext('2d'); c.imageSmoothingEnabled = false;
  const r = (x,y,w,h,color) => { c.fillStyle = color; c.fillRect(x,y,w,h); };
  const poly = (points,color) => { c.fillStyle=color; c.beginPath(); c.moveTo(...points[0]); for (const p of points.slice(1)) c.lineTo(...p); c.closePath(); c.fill(); };
  draw(r,poly);
  const tex = new THREE.CanvasTexture(canvas); tex.magFilter=THREE.NearestFilter; tex.minFilter=THREE.NearestFilter;
  tex.colorSpace=THREE.SRGBColorSpace; tex.generateMipmaps=false; cache.set(key,tex); return tex;
}
export function mageTexture(el='fire', frame=0, cast=false) {
  const p=palettes[el] || palettes.fire;
  return texture(`mage:${el}:${frame}:${cast}`, (r,poly) => {
    const ink='#26243d', skin='#efbd91', shade='#ad745e', cream='#fff0bc', brown='#65483d';
    // Offset boots by one pixel for a readable alternating walk cycle.
    const a=frame===1?1:0, b=frame===2?1:0;
    r(10,27-a,5,3,ink); r(18,27-b,5,3,ink); r(11,27-a,3,2,brown); r(19,27-b,3,2,brown);
    poly([[10,18],[22,18],[25,27],[8,27]],ink); poly([[11,19],[21,19],[23,26],[9,26]],p[0]);
    r(12,19,8,6,p[1]); r(10,25,13,1,p[2]); r(15,20,2,5,cream); r(14,21,4,2,brown); r(15,21,2,1,p[2]);
    // Wide sleeves and a visible staff make the silhouette unmistakable.
    r(7,19,4,6,ink); r(8,20,3,4,p[1]); r(22,19,4,6,ink); r(22,20,3,4,p[1]);
    r(6,23,3,3,skin); r(24,22-(cast?3:0),3,3,skin);
    r(26,9-(cast?3:0),2,18,brown); r(26,10-(cast?3:0),1,17,cream);
    r(24,7-(cast?3:0),6,4,ink); r(25,6-(cast?3:0),4,5,p[2]); r(26,5-(cast?3:0),2,2,cream);
    // Hair, face, eyebrows and scarf are all pixel-aligned.
    r(10,10,12,9,ink); r(11,10,10,8,skin); r(11,10,10,2,brown); r(10,12,2,4,brown); r(20,12,2,4,brown);
    r(13,13,2,3,ink); r(18,13,2,3,ink); r(13,13,1,1,cream); r(18,13,1,1,cream); r(15,17,3,1,shade);
    r(10,18,12,2,ink); r(11,18,10,2,cream); r(18,19,3,3,cream);
    // Crooked pointed hat with broad brim and elemental badge.
    poly([[7,10],[10,8],[12,8],[14,2],[19,2],[20,5],[23,8],[25,10],[25,12],[7,12]],ink);
    poly([[10,9],[13,8],[15,3],[18,3],[19,6],[22,9]],p[0]); r(10,9,13,2,p[1]); r(13,8,7,1,p[2]); r(17,7,2,2,cream);
  });
}
const enemyKinds = ['slime','boar','knight','wisp','dart','storm','warden','prism','turret','sprout','shaman','hive','golem','hedge','mine','mirror','shell','prismlord','boss_five','boss_guardian'];
export function enemyTexture(id, color, accent, frame=0, area=1) {
  const name=id.replace(/^mo_/, ''); const i=Math.max(0,enemyKinds.indexOf(name));
  const body='#'+color.toString(16).padStart(6,'0'), light='#'+accent.toString(16).padStart(6,'0');
  return texture(`enemy:${name}:${color}:${accent}:${frame}:${area}`, (r,poly) => {
    const ink='#29263e', dark='#514654', cream='#fff0c4', eye='#f9f5d6';
    const foot=frame?1:0;
    // Individual silhouettes for each species, in five broad families.
    if (['slime','wisp','prism','mine'].includes(name)) {
      poly([[5,24],[6,15],[10,11],[13,9],[16,4],[19,9],[23,11],[26,15],[27,24],[23,27],[8,27]],ink);
      poly([[7,23],[8,16],[12,12],[15,11],[16,7],[18,11],[21,12],[24,16],[25,23],[22,25],[9,25]],body);
      r(10,15,4,2,light); r(20,14,3,2,light);
      if(name==='prism') { poly([[16,7],[23,16],[16,24],[9,16]],light); r(15,10,2,12,cream); }
      if(name==='mine') { for(let x=7;x<27;x+=5) r(x,25,2,5,ink); r(15,2,2,5,light); }
      if(name==='wisp') { r(3,14,4,2,light); r(25,11,4,2,light); }
    } else if (['boar','hedge','shell','sprout'].includes(name)) {
      r(7,24-foot,5,5,ink); r(20,24-(1-foot),5,5,ink);
      poly([[4,16],[7,10],[12,8],[22,9],[27,15],[27,24],[23,27],[8,27],[4,23]],ink);
      poly([[6,16],[9,12],[13,10],[21,11],[25,16],[25,23],[22,25],[9,25],[6,22]],body);
      if(name==='boar') { r(4,10,4,6,cream); r(24,10,4,6,cream); r(13,21,7,3,light); }
      if(name==='hedge') for(let x=7;x<25;x+=4) {r(x,7,2,6,ink);r(x,8,1,4,light);}
      if(name==='shell') { r(8,12,16,10,dark); r(10,13,12,7,light); r(12,14,8,5,body); }
      if(name==='sprout') { r(15,4,2,8,dark); r(10,4,6,3,light); r(17,2,6,4,light); }
    } else {
      r(8,24-foot,6,5,ink); r(19,24-(1-foot),6,5,ink);
      poly([[8,9],[12,7],[21,7],[25,11],[26,24],[23,27],[9,27],[6,24],[7,12]],ink);
      poly([[10,11],[13,9],[20,9],[23,12],[24,23],[22,25],[10,25],[8,23],[9,12]],body);
      r(10,20,12,3,dark); r(14,19,4,5,light);
      if(['knight','golem','turret'].includes(name)) { r(5,14,5,9,dark); r(23,14,5,9,dark); r(10,7,12,4,light); }
      if(['dart','storm','warden'].includes(name)) { poly([[8,14],[1,9],[4,21],[9,23]],light); poly([[24,14],[31,9],[28,21],[23,23]],light); }
      if(['shaman','hive'].includes(name)) { r(7,7,18,3,dark); r(10,4,12,3,light); r(13,2,6,2,dark); }
      if(['mirror','prismlord'].includes(name)) { r(8,13,16,11,cream); r(10,14,12,9,light); r(12,15,3,6,eye); }
      if(name==='knight') { r(12,4,8,3,ink); r(15,1,3,5,cream); r(6,19,3,8,cream); }
      if(name==='golem') { r(3,17,6,8,ink); r(23,17,6,8,ink); r(4,18,4,5,body); r(24,18,4,5,body); }
      if(name==='turret') { r(3,11,8,4,ink); r(1,12,8,2,light); r(21,11,8,4,ink); r(24,12,7,2,light); }
      if(name==='dart') { r(14,2,4,7,ink); r(15,1,2,6,light); }
      if(name==='storm') { r(3,7,3,5,light); r(5,10,4,2,light); r(23,8,3,5,light); r(25,11,4,2,light); }
      if(name==='warden') { r(12,3,8,4,light); r(14,2,4,2,cream); }
      if(name==='shaman') { r(27,5,2,22,ink); r(26,3,4,4,light); }
      if(name==='hive') { r(5,8,4,4,light); r(23,8,4,4,light); r(14,25,4,3,light); }
      if(name==='prismlord') { r(5,4,3,10,light); r(24,4,3,10,light); r(12,2,8,3,cream); }

      if(name==='boss_five' || name==='boss_guardian') { r(6,4,3,9,cream); r(23,4,3,9,cream); r(11,3,10,5,light); r(14,1,4,5,cream); }
    }
    // Eye position is consistent across shapes, but each face is still readable.
    r(10,16,5,4,ink); r(18,16,5,4,ink); r(11,16,2,2,eye); r(19,16,2,2,eye);
    if(i%3===0) r(14,22,4,1,ink); else if(i%3===1) {r(14,21,4,2,ink); r(15,21,2,1,cream);} else r(15,21,2,3,ink);
    // Accent marks distinguish adjacent variants at small scale.
    r(13,11,2,2,light); r(17,11,2,2,light);
    if(name==='boss_five') {r(2,6,3,3,'#f77955');r(27,6,3,3,'#65d8ba');r(3,24,3,3,'#a78aff');r(26,24,3,3,'#70c9ef');}
    if(name==='boss_guardian') { const colors=['#f68355','#84d7bc','#bca8ff','#70c9ef','#a9d47a'];r(14,5,4,3,colors[(area-1)%5] || colors[0]); }
  });
}
export function makeSprite(tex, width, height) {
  const material = new THREE.SpriteMaterial({map:tex, transparent:true, alphaTest:0.1, depthWrite:true});
  const sprite=new THREE.Sprite(material); sprite.center.set(0.5,0); sprite.scale.set(width,height,1); return sprite;
}
const shadowGeometry = new THREE.CircleGeometry(1, 12);
const shadowMaterial = new THREE.MeshBasicMaterial({color:0x252c39,transparent:true,opacity:0.23,depthWrite:false});
export function makeShadow(radius=0.7) {
  const shadow=new THREE.Mesh(shadowGeometry, shadowMaterial);
  shadow.rotation.x=-Math.PI/2; shadow.position.y=0.025; shadow.scale.setScalar(radius); return shadow;
}

// An opaque white copy preserves the exact silhouette during a hit flash.
const flashCache = new WeakMap();
export function flashTexture(source) {
  if (flashCache.has(source)) return flashCache.get(source);
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=32;
  const c=canvas.getContext('2d'); c.drawImage(source.image,0,0);
  c.globalCompositeOperation='source-in'; c.fillStyle='#ffffff'; c.fillRect(0,0,32,32);
  const tex=new THREE.CanvasTexture(canvas); tex.magFilter=THREE.NearestFilter; tex.minFilter=THREE.NearestFilter;
  tex.colorSpace=THREE.SRGBColorSpace; tex.generateMipmaps=false; flashCache.set(source,tex); return tex;
}
