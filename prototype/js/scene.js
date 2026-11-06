// ============================================================
// 场景系统：五区域 + 地形物件
// 区域定义来自 AB06，地形元素来自 AB06 的 16 种
// ============================================================
import * as THREE from 'three';
import { meadowEnabled, plantMeadow, meadowGroundTexture } from './meadow.js';
import { buildShore } from './shore.js';

export const AREA_DEFS = [
  {
    id: 1, name: '魔法草地',
    ground: 0x95c95b, accent: 0xffcf65, fog: 0xd7edbd,
    sky: 0xc4e8e5,
    deco: 'lava',
    traps: [ { kind: 'spike', count: 4, color: 0xff6b3d },
             { kind: 'lava', count: 3, color: 0xff3a10 } ],
    covers: [ { kind: 'ember', count: 5, color: 0xff8a4a },
              { kind: 'stone', count: 3, color: 0x4a3a2a } ],
    elevation: [ { kind: 'ramp', count: 2 } ]
  },
  {
    id: 2, name: '风啼峡谷',
    ground: 0xc5ddaa, accent: 0x6fcfb8, fog: 0xe1f1d8,
    sky: 0xd3eeee,
    deco: 'wind',
    traps: [ { kind: 'quicksand', count: 3, color: 0xc9a227 } ],
    covers: [ { kind: 'stone', count: 6, color: 0x2a4a4a },
              { kind: 'wood', count: 4, color: 0x5a4a2a } ],
    elevation: [ { kind: 'platform', count: 2 }, { kind: 'ramp', count: 3 } ]
  },
  {
    id: 3, name: '雷罚回廊',
    ground: 0xc2bcdd, accent: 0x9c85e8, fog: 0xe7def5,
    sky: 0xdedaf1,
    deco: 'thunder',
    traps: [ { kind: 'lightning', count: 5, color: 0xd4a5ff },
             { kind: 'spike', count: 4, color: 0xb46cff } ],
    covers: [ { kind: 'stone', count: 8, color: 0x3a3050 },
              { kind: 'pillar', count: 4, color: 0x2a2040 } ],
    elevation: [ { kind: 'platform', count: 3 } ]
  },
  {
    id: 4, name: '渊海遗迹',
    ground: 0x9cd3cb, accent: 0x53bbd6, fog: 0xd5f1ec,
    sky: 0xd1edef,
    deco: 'water',
    traps: [ { kind: 'poison', count: 4, color: 0x4fe3a1 },
             { kind: 'quicksand', count: 3, color: 0x2f6b8a } ],
    covers: [ { kind: 'crystal', count: 6, color: 0x63d8ff },
              { kind: 'stone', count: 4, color: 0x2a3a4a } ],
    elevation: [ { kind: 'pit', count: 3 } ]
  },
  {
    id: 5, name: '朽木神域',
    ground: 0xc9d08a, accent: 0xe0b75e, fog: 0xf4e8c8,
    sky: 0xf2e6c8,
    deco: 'wood',
    traps: [ { kind: 'poison', count: 6, color: 0x7ad14a },
             { kind: 'lava', count: 2, color: 0xff5a2b } ],
    covers: [ { kind: 'wood', count: 8, color: 0x3a5a20 },
              { kind: 'ember', count: 4, color: 0xff8a4a } ],
    elevation: [ { kind: 'platform', count: 2 } ]
  }
];

const TAU = Math.PI * 2;
const THEMES = {
  1: { name: 'meadow', patches: [0x9ccd64,0x8fc457,0xa3d16d], path: 0xc9d88b,
    stone: [0xb7bda4,0xcbd0b6,0xd9d9bd], trim: 0x7eab51, leaves: [0x64a64b,0x8bc65d,0x70ae4e], flower: 0xffe6a0 },
  2: { name: 'wind-garden', patches: [0xb5d4a0,0xcce3b8,0xb8d5ad], path: 0xede4ba,
    stone: [0xc4d7c4,0xdce5ce,0xe9ebd5], trim: 0x70bea6, leaves: [0x86c9ae,0xa7dfbe,0x73b69b], flower: 0xfff9d8 },
  3: { name: 'crystal-observatory', patches: [0xcac6e3,0xb7b4d3,0xd3cde7], path: 0xe1d8ef,
    stone: [0xb2aacc,0xd0c6e3,0xe6dcef], trim: 0x9f90c6, leaves: [0xaaa0dc,0xd3b5eb,0x9c9dcc], flower: 0xffe1ae },
  4: { name: 'tide-sanctuary', patches: [0x8fc8bf,0xb2ddd0,0x93d1cc], path: 0xe1dfb7,
    stone: [0xb3d5cc,0xd4e3d0,0xe2ebd8], trim: 0x62bcb3, leaves: [0x69bfb0,0x9bd8bd,0x7ec6c1], flower: 0xf9bdc2 },
  5: { name: 'golden-grove', patches: [0xb8c77f,0xd6d791,0xc2ce87], path: 0xe8d7a0,
    stone: [0xc5b791,0xded0aa,0xeee0bb], trim: 0xb19e61, leaves: [0xd9b856,0xf0d37a,0xc3ae58], flower: 0xffedb5 }
};

// Original scenery; skyline props sit outside the rectangular clearing.
// Only the explicit low cover descriptors block play.
function buildFantasyArea(scene, def) {
  const theme = THEMES[def.id];
  const meadow = meadowEnabled && def.id === 1;
  const group = new THREE.Group(); group.name = theme.name;
  const animated = [], batches = new Map(), materials = new Map();
  // Soft, hand-shaped patches avoid a pixel-grid silhouette.
  const patchShape = new THREE.Shape();
  patchShape.moveTo(-1,0);
  patchShape.bezierCurveTo(-1,-0.65,-0.55,-1,0,-0.9);
  patchShape.bezierCurveTo(0.6,-1,1,-0.6,0.95,0);
  patchShape.bezierCurveTo(1,0.65,0.45,1,0,0.9);
  patchShape.bezierCurveTo(-0.6,1,-1,0.6,-1,0);
  const geometries = {
    patch: new THREE.ShapeGeometry(patchShape), block: new THREE.BoxGeometry(1,1,1),
    leaf: new THREE.DodecahedronGeometry(1,0), rock: new THREE.DodecahedronGeometry(1,0),
    trunk: new THREE.CylinderGeometry(0.7,1,1,7), blade: new THREE.ConeGeometry(1,1,3),
    petal: new THREE.OctahedronGeometry(1,0), crystal: new THREE.OctahedronGeometry(1),
    ring: new THREE.TorusGeometry(1,0.075,4,24),
    cover: new THREE.CylinderGeometry(1,1,1,12), roof:new THREE.ConeGeometry(1,1,4)
  };
  const patchUv = geometries.patch.attributes.uv;
  for(let i=0;i<patchUv.count;i++) patchUv.setXY(i,patchUv.getX(i)*0.42+0.5,patchUv.getY(i)*0.42+0.5);
  let seed = 1639 + def.id * 577;
  const random = () => { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  let brushTexture;
  const material = color => {
    if (!materials.has(color)) materials.set(color,new THREE.MeshStandardMaterial({color,map:brushTexture,roughness:1,metalness:0,flatShading:true}));
    return materials.get(color);
  };
  const dummy = new THREE.Object3D();
  function stamp(kind,color,x,y,z,sx,sy=sx,sz=sx,turn=0,flat=false) {
    const key = kind + ':' + color;
    if (!batches.has(key)) batches.set(key,{kind,color,matrices:[]});
    dummy.position.set(x,y,z);
    dummy.rotation.set(flat ? -Math.PI/2 : 0,flat ? 0 : turn,flat ? turn : 0);
    dummy.scale.set(sx,sy,sz); dummy.updateMatrix();
    batches.get(key).matrices.push(dummy.matrix.clone());
  }
  // Subtle pigment texture shared across the environment.
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e4e1d5'; ctx.fillRect(0,0,64,64);
  for (let i=0;i<420;i++) {
    const x=Math.floor(random()*64), y=Math.floor(random()*64);
    ctx.fillStyle=i%3===0?'rgba(67,59,46,0.13)':'rgba(255,251,231,0.18)';
    ctx.fillRect(x,y,1+Math.floor(random()*3),1+Math.floor(random()*2));
  }
  const groundTexture = new THREE.CanvasTexture(canvas);
  groundTexture.colorSpace = THREE.SRGBColorSpace;
  groundTexture.magFilter = THREE.LinearFilter;
  groundTexture.minFilter = THREE.LinearFilter;
  groundTexture.generateMipmaps = false;
  brushTexture = groundTexture;
  const shore = meadow ? buildShore(group, meadowGroundTexture) : null;
  let ground = shore?.ground;
  if (!ground) {
    ground = new THREE.Mesh(new THREE.PlaneGeometry(120,110),
      new THREE.MeshStandardMaterial({color:def.ground,map:groundTexture,roughness:1,metalness:0}));
    ground.rotation.x = -Math.PI/2; ground.receiveShadow = true; group.add(ground);
  }
  for (let i=0; !meadow && i<60; i++) {
    const a=random()*TAU,r=Math.sqrt(random())*38,size=2+random()*4;
    stamp('patch',theme.patches[i%3],Math.cos(a)*r,0.006+i*0.0001,Math.sin(a)*r,size,size*0.65,1,random()*TAU,true);
  }
  // Two continuous, gently winding roads meet across the traversable area.
  function road(horizontal) {
    const shape = new THREE.Shape(), samples = 34;
    const edges = [[], []];
    for (let i=0;i<=samples;i++) {
      const along = -55+i*110/samples;
      const center = horizontal ? -18-Math.cos(along*0.075)*2.5 : 3+Math.sin(along*0.045)*4;
      const width = horizontal ? 2.25+Math.sin(i*1.7)*0.18 : 2.65+Math.sin(i*1.3)*0.22;
      for (let side=0;side<2;side++) {
        const across=center+(side ? width : -width);
        edges[side].push(horizontal ? [along,across] : [across,along]);
      }
    }
    const points=edges[0].concat(edges[1].reverse());
    shape.moveTo(points[0][0],-points[0][1]);
    for(const point of points.slice(1)) shape.lineTo(point[0],-point[1]);
    shape.closePath();
    const mesh=new THREE.Mesh(new THREE.ShapeGeometry(shape),material(theme.path));
    mesh.rotation.x=-Math.PI/2; mesh.position.y=horizontal?0.022:0.024; group.add(mesh);
  }
  if (!meadow) { road(true); road(false); }
  for (let i=0; !meadow && i<180; i++) {
    const z=-50+random()*100, x=3+Math.sin(z*0.045)*4+(random()-.5)*4.4;
    stamp('rock',theme.stone[i%3],x,0.038,z,0.08+random()*0.16,0.012,0.08+random()*0.16,random()*TAU);
  }
  for (let i=0; !meadow && i<22; i++) {
    const x=-31+i*3,z=-18-Math.cos(x*0.075)*2.5;
    stamp('rock',theme.stone[i%3],x,0.035,z+(random()-.5)*2.8,0.3+random()*0.28,0.018,0.24,random());
  }
  // Irregular rows with overlapping crowns read as woodland, not a fence.
  if (!meadow) for (const side of [-1,1]) for (let layer=0;layer<3;layer++) {
    for (let i=0;i<16;i++) {
      const z=-33+i*4.4+(random()-.5)*2.8, x=side*(33.3+layer*3.1+random()*2.8), h=2.8+random()*2.6;
      stamp('trunk',0x806443,x,h/2,z,0.5+random()*.25,h,0.5);
      stamp('leaf',theme.leaves[(i+layer)%3],x,h+0.8,z,2+random(),1.9+random(),2+random());
      stamp('leaf',theme.leaves[(i+layer+1)%3],x+0.9,h+1.4,z+0.4,1.5,1.4,1.5);
    }
    for (let i=0;i<19;i++) {
      const x=-37+i*4.2+(random()-.5)*3, z=side*(29.4+layer*3.1+random()*2.7), h=2.8+random()*2.6;
      stamp('trunk',0x806443,x,h/2,z,0.5+random()*.25,h,0.5);
      stamp('leaf',theme.leaves[(i+layer)%3],x,h+0.8,z,2+random(),1.9+random(),2+random());
      stamp('leaf',theme.leaves[(i+layer+1)%3],x-0.8,h+1.3,z+0.3,1.5,1.4,1.5);
    }
  }
  // Rectangular perimeter coordinates keep skyline props outside the walls.
  function perimeterPoint(i,count,offset) {
    const t=i/count*4, edge=Math.floor(t), u=(t-edge)*2-1;
    if(edge===0)return {x:u*(32+offset),z:-(28+offset)};
    if(edge===1)return {x:32+offset,z:u*(28+offset)};
    if(edge===2)return {x:-u*(32+offset),z:28+offset};
    return {x:-(32+offset),z:-u*(28+offset)};
  }
  // Each region has a different skyline, beyond the perimeter.
  for(let i=0;i<22 && !meadow;i++) {
    const a=i/22*TAU+0.04, point=perimeterPoint(i,22,4+random()*2), x=point.x,z=point.z,h=2.7+random()*1.5;
    if(def.id===3) {
      stamp('rock',theme.stone[1],x,0.5,z,2,0.8,1.8,a);
      for(let k=0;k<3;k++) stamp('crystal',theme.leaves[k],x+(k-1)*0.85,1.4+k*0.6,z,0.65,2.1+k*0.4,0.65,a+k);
    } else if(def.id===4) {
      stamp('rock',theme.stone[0],x,0.45,z,1.6,0.6,1.2,a);
      for(let k=0;k<3;k++) {
        stamp('trunk',k%2 ? 0xe9b4b2 : 0xf2c9a7,x+(k-1)*0.65,1.3+k*0.3,z,0.26,2.6+k*0.6,0.26,a);
        stamp('leaf',k%2 ? 0xf6d8b8 : 0xe7b2c7,x+(k-1)*0.7,2.4+k*0.3,z,0.75,0.45,0.55,a);
      }
    } else {
      stamp('trunk',0x9c7750,x,h/2,z,0.45,h,0.45);
      stamp('leaf',theme.leaves[i%3],x,h+0.9,z,2.15,2.25,2.05,a);
      stamp('leaf',theme.leaves[1],x-0.9,h+1.65,z-0.25,1.5,1.3,1.35,a);
      stamp('leaf',theme.leaves[0],x+1.0,h+1.2,z+0.35,1.35,1.15,1.3,a);
      stamp('leaf',theme.leaves[2],x+1.25,0.7,z-1.25,1.35,0.85,1.1,a);
    }
  }
  // Area-specific landmarks also lie outside the collision-free arena.
  for(let i=0;i<8;i++) {
    const a=i/8*TAU, point=perimeterPoint(i,8,3), x=point.x,z=point.z;
    if(def.id===2) { // Windmills, floating cloud stones, mint wind vanes.
      stamp('trunk',theme.stone[2],x,2,z,0.28,4,0.28);
      stamp('block',theme.trim,x,3.6,z,3.1,0.25,0.2,a);
      stamp('block',theme.trim,x,3.6,z,0.25,3.1,0.2,a);
      stamp('petal',0xf7f6df,x,4.1,z,0.52,0.52,0.35);
      stamp('rock',theme.stone[1],x,6.6,z,1.8,0.55,1.2,a);
    } else if(def.id===3) { // Broken observatory arches and crystal lanterns.
      stamp('trunk',theme.stone[1],x,2,z,0.65,4,0.65);
      stamp('ring',theme.stone[2],x,4.8,z,1.15,1.15,1.15,a);
      stamp('crystal',0xffdc99,x,4.8,z,0.45,0.7,0.45,a);
    } else if(def.id===4) { // Lily islets and oversized pearl shells.
      stamp('patch',0x68b8a8,x,0.04,z,2.2,1.8,1,a,true);
      stamp('petal',0xf0e4ca,x,1.2,z,1.55,1,0.75,a);
      stamp('petal',0xfcf7df,x,1.25,z+0.6,0.5,0.5,0.5);
    } else if(def.id===5) { // Giant golden mushrooms and ancient root buttresses.
      stamp('trunk',0xe9d5a4,x,1.2,z,0.6,2.4,0.6);
      stamp('petal',i%2 ? 0xd98f68 : 0xe5b761,x,2.55,z,2.1,0.75,1.8,a);
      stamp('petal',0xffe6b1,x-0.55,3.15,z+0.25,0.36,0.09,0.3);
      stamp('rock',0x9c925d,x+1.5,0.75,z,0.7,1.3,0.55,a);
    }
  }
  // Floor motifs change silhouette as well as color; none implies a hazard.
  if(def.id>1) {
    for(let i=0;i<8;i++) {
      const a=i/8*TAU,r=22,x=Math.cos(a)*r,z=Math.sin(a)*r;
      if(def.id===2) {
        stamp('patch',0xe8edce,x,0.04,z,2.3,0.35,1,a,true);
        stamp('patch',0xe8edce,x+0.7,0.041,z+0.6,1.7,0.3,1,a,true);
      } else if(def.id===3) {
        stamp('ring',0xe9dcf6,x,0.04,z,1.4,1.4,0.08,a,true);
        stamp('block',theme.path,x,0.033,z,0.8,0.01,0.8,a);
      } else if(def.id===4) {
        stamp('patch',0x83c7c8,x,0.034,z,3.2,1.9,1,a,true);
        stamp('ring',0xc5e5d9,x,0.04,z,2.1,1.3,0.08,a,true);
      } else {
        stamp('patch',0xe1cc8a,x,0.034,z,2.1,1.4,1,a,true);
        for(let k=0;k<3;k++) stamp('patch',0xefdea3,x+k*0.35,0.04+k*0.001,z+k*0.5,0.7,0.22,1,a,true);
      }
    }
  }
  for(let i=0; !meadow && i<240; i++) {
    const a=random()*TAU,r=7+random()*24,x=Math.cos(a)*r,z=Math.sin(a)*r;
    if(Math.abs(z+17+Math.cos(x*0.09)*3.8)<1.6)continue;
    stamp('blade',theme.leaves[i%3],x,0.06,z,0.12,0.12,0.12,a);
    if(i%4===0) {
      for(let k=0;k<3;k++) {
        const theta=k*TAU/3;
        stamp('petal',theme.flower,x+Math.cos(theta)*0.07,0.105,z+Math.sin(theta)*0.07,0.075,0.035,0.075);
      }
      stamp('petal',0xe9b84c,x,0.13,z,0.04,0.03,0.04);
    }
  }
  if(def.id===1 && !meadow)for(const [x,z] of [[-26,-23],[23,-27],[32,12]]) {
    stamp('block',0xbc945e,x,0.45,z,0.95,0.9,0.95,0.2);
    stamp('block',0xe1bd7d,x,0.8,z,1,0.14,1,0.2);
    stamp('trunk',0xd78d65,x+1.3,0.4,z,0.52,0.8,0.52);
    stamp('leaf',0x7bb356,x+1.3,1,z,0.75,0.65,0.65);
  }
  // Hazard state belongs to main.js. These low markers never apply effects.
  const hazards = [], hazardVisuals = [];
  const hazardKinds = def.traps.map(t => t.kind);
  const markerGeometry = new THREE.RingGeometry(0.89, 1, 40);
  const innerGeometry = new THREE.CircleGeometry(0.87, 32);
  for(let i=0;i<3;i++) {
    const kind=hazardKinds[i%hazardKinds.length],angle=-0.6+i*2.15,r=i===0?14:21;
    const radius=kind==='quicksand'?2.6:kind==='poison'?2.2:1.8;
    const hazard={id:'area-'+def.id+'-hazard-'+i,kind,x:Math.cos(angle)*r,z:Math.sin(angle)*r,
      radius,damage:kind==='quicksand'?0:kind==='lightning'?10:6,tickInterval:0.5,
      slow:kind==='quicksand'?0.35:kind==='poison'?0.15:0,telegraph:1,duration:2,cooldown:6,phase:i*2.1,
      blocksMovement:false,blocksProjectiles:false,state:'idle'};
    const marker=new THREE.Group();marker.name=hazard.id;marker.position.set(hazard.x,0.06,hazard.z);
    const material=new THREE.MeshBasicMaterial({color:0xe8d7a4,transparent:true,opacity:0.12,depthWrite:false,side:THREE.DoubleSide});
    const ring=new THREE.Mesh(markerGeometry,material);ring.rotation.x=-Math.PI/2;ring.scale.setScalar(radius);marker.add(ring);
    const fill=new THREE.Mesh(innerGeometry,new THREE.MeshBasicMaterial({color:0xe8d7a4,transparent:true,opacity:0.025,depthWrite:false,side:THREE.DoubleSide}));
    fill.rotation.x=-Math.PI/2;fill.position.y=-0.003;fill.scale.setScalar(radius);marker.add(fill);
    // Four inward chevrons make danger legible without relying on color alone.
    for(let k=0;k<4;k++) {
      const a=k*Math.PI/2,chevron=new THREE.Mesh(geometries.blade,material);
      chevron.rotation.set(-Math.PI/2,0,a);chevron.scale.set(0.18,0.48,0.01);
      chevron.position.set(Math.sin(a)*radius*0.78,0.004,Math.cos(a)*radius*0.78);marker.add(chevron);
    }
    group.add(marker);hazards.push(hazard);hazardVisuals.push({hazard,material,fill,ring});
  }
  // Four isolated, low battlefield covers. These exact footprints are consumed
  // by main.js; no hidden obstacles, enclosed pockets, or new height physics.
  // Keep the centre radius 8, outer travel ring, and hazard telegraphs clear.
  const colliders = [
    {id:'area-'+def.id+'-cover-0',shape:'circle',x:-12,z:-8,radius:1.25},
    {id:'area-'+def.id+'-cover-1',shape:'box',x:13,z:5,width:3,depth:1.5},
    {id:'area-'+def.id+'-cover-2',shape:'circle',x:-11,z:13,radius:1.45},
    {id:'area-'+def.id+'-cover-3',shape:'box',x:8,z:17,width:2.4,depth:1.8},
    {id:'area-'+def.id+'-house-0',shape:'box',kind:'house',x:-23,z:-15,width:5.6,depth:4.8},
    {id:'area-'+def.id+'-house-1',shape:'box',kind:'house',x:23,z:16,width:5,depth:4.5},
    {id:'area-'+def.id+'-tree-0',shape:'circle',kind:'tree',x:-23,z:5,radius:0.85},
    {id:'area-'+def.id+'-tree-1',shape:'circle',kind:'tree',x:22,z:-7,radius:0.85},
    {id:'area-'+def.id+'-tree-2',shape:'circle',kind:'tree',x:-19,z:22,radius:0.85},
    {id:'area-'+def.id+'-ruin-0',shape:'box',kind:'ruin',x:19,z:-20,width:5,depth:1.3}
  ];
  if (meadow) {
    for (const [i,[x,z]] of [[-24,-4],[-20,-12],[24,4],[21,-19],[-8,-23],[16,22],[-26,13]].entries()) {
      colliders.push({id:'grove-'+i,kind:'tree',shape:'circle',x,z,radius:0.72});
    }
  }
  for(const [i,c] of colliders.entries()) {
    c.blocksMovement=true;c.blocksProjectiles=true;c.visualHeight=i%2?1.1:1;
    if (meadow && c.kind === 'house') {
      // Copper-roofed field cabins are landmarks on opposite banks.
      const {x,z,width:w,depth:d}=c;
      stamp('block',0x8b856f,x,0.18,z,w+0.3,0.36,d+0.3);
      stamp('block',0xd9c698,x,1.25,z,w,2.25,d);
      stamp('roof',0x566a70,x,3.12,z,w*.84,2.05,d*.88,Math.PI/4);
      stamp('block',0x775d52,x+w*.28,3.4,z-d*.2,.53,1.72,.55);
      stamp('block',0x4d5349,x-.4,0.85,z+d/2+.02,.96,1.7,.12);
      for(const side of [-1,1]) {
        stamp('block',0x625a4f,x+side*w*.33,1.39,z+d/2+.04,.7,.84,.1);
        stamp('block',0xffd99a,x+side*w*.33,1.39,z+d/2+.12,.48,.6,.05);
      }
      continue;
    }
    if (meadow && !c.kind && c.shape==='box') {
      const {x,z}=c;
      stamp('block',0x53676a,x,.24,z,c.width,.48,c.depth);
      stamp('block',0x81948b,x,.57,z,c.width*.8,.24,c.depth*.78);
      stamp('crystal',0x6fb7ad,x,1.15,z,.46,.92,.43,.35);
      stamp('ring',0xc4a96b,x,1.26,z,.72,.72,.8,0);
      continue;
    }
    if(c.kind==='house') {
      const h=3.2;
      stamp('block',theme.stone[1],c.x,h/2,c.z,c.width,h,c.depth);
      stamp('block',0x815b4a,c.x,h+0.22,c.z,c.width+0.55,0.45,c.depth+0.55);
      stamp('block',0x624c42,c.x,1,c.z+c.depth/2+0.015,1.15,2,0.04);
      stamp('block',0xe5d7a2,c.x-1.45,1.9,c.z+c.depth/2+0.02,0.6,0.7,0.04);
      continue;
    }
    if (meadow && (c.kind === 'tree' || (!c.kind && c.radius))) continue;
    if(c.kind==='tree') {
      stamp('trunk',0x896b48,c.x,1.6,c.z,c.radius,3.2,c.radius);
      stamp('leaf',theme.leaves[0],c.x,4,c.z,2,2.1,2);
      stamp('leaf',theme.leaves[1],c.x-0.7,4.7,c.z,1.3,1.3,1.3);
      continue;
    }
    if(c.kind==='ruin') {
      stamp('block',theme.stone[0],c.x,0.8,c.z,c.width,1.6,c.depth);
      stamp('block',theme.stone[2],c.x-1.8,1.7,c.z,1.1,1.8,c.depth);
      stamp('block',theme.trim,c.x+1,1.65,c.z,1.2,0.15,c.depth);
      continue;
    }
    const h=c.visualHeight;
    const sx=c.radius || c.width,sz=c.radius || c.depth;
    const kind=c.shape==='circle'?'cover':'block';
    stamp(kind,theme.stone[0],c.x,(h-0.16)/2,c.z,sx,h-0.16,sz);
    stamp(kind,theme.stone[2],c.x,h-0.08,c.z,sx,0.16,sz);
    // Dark belt/seams reinforce the upright sides and cover footprint.
    if(c.shape==='box') {
      stamp('block',theme.trim,c.x,0.45,c.z,c.width+0.006,0.07,c.depth+0.006);
      for(const side of [-1,1])stamp('block',theme.stone[1],c.x+side*c.width*0.3,h/2,c.z+c.depth/2+0.003,0.07,h*0.65,0.012);
    }
    const r=c.radius?c.radius*0.65:Math.min(c.width,c.depth)*0.34;
    if(def.id===3) {
      stamp('crystal',theme.leaves[1],c.x,h+0.055,c.z,r*0.5,0.055,r*0.5);
    } else if(def.id===4) {
      stamp('petal',0xfff1d5,c.x,h+0.04,c.z,r*0.6,0.045,r*0.5);
    } else if(def.id===2||def.id===5) {
      stamp('ring',def.id===5?0xc8a36e:theme.trim,c.x,h+0.012,c.z,r,r,0.08,0,true);
    } else {
      stamp('patch',theme.trim,c.x,h+0.005,c.z,r,r*0.7,1,0.3,true);
    }
  }
  // Reusable batches keep hundreds of props to a few dozen draw calls.
  if (meadow) {
    plantMeadow(group, colliders);
    // An old inlaid compass sits flush with the moss. Its quiet stone tones
    // distinguish the landmark from the amber and red combat warnings.
    const cx=-7.5, cz=-4;
    for(let i=0;i<32;i++) {
      if(i===6 || i===17 || i===18 || i===27) continue;
      const a=i*TAU/32;
      stamp('block',i%4?0x8d9d83:0xc5bea0,cx+Math.sin(a)*2.65,.028,cz+Math.cos(a)*2.65,.44,.055,.19,a);
    }
    for(let i=0;i<8;i++) {
      const a=i*TAU/8, long=i%2?0.65:1;
      stamp('petal',i%2?0x778c7e:0xb7b798,cx+Math.sin(a)*long,.044,cz+Math.cos(a)*long,.27,.045,long,a);
    }
  }
  const usedGeometry = new Set(['blade']);
  for(const {kind,color,matrices} of batches.values()) {
    usedGeometry.add(kind);
    const mesh=new THREE.InstancedMesh(geometries[kind],material(color),matrices.length);
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
    mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;
    mesh.castShadow=!['patch','blade','petal'].includes(kind);
    mesh.name=theme.name+'-'+kind;group.add(mesh);
  }
  for(const [key,geometry] of Object.entries(geometries))if(!usedGeometry.has(key))geometry.dispose();
  const dustGeo=new THREE.BufferGeometry(),pollen=new Float32Array(48*3);
  for(let i=0;i<48;i++) {
    pollen[i*3]=(random()-0.5)*65;pollen[i*3+1]=0.8+random()*5;pollen[i*3+2]=(random()-0.5)*65;
  }
  dustGeo.setAttribute('position',new THREE.BufferAttribute(pollen,3));
  const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:theme.flower,size:0.065,transparent:true,opacity:0.4,depthWrite:false}));
  group.add(dust);scene.add(group);scene.background=new THREE.Color(def.sky);
  scene.fog=new THREE.FogExp2(def.fog,0.008);
  return {def,group,ground,dust,animated,hazards,colliders,
    setHazardState(id,state) {
      const hazard=hazards.find(h=>h.id===id);
      if(hazard&&['idle','warning','active'].includes(state))hazard.state=state;
    },
    update(t,dt) {
      shore?.update(t); dust.rotation.y+=dt*0.008;
      for(const {hazard,material,fill,ring} of hazardVisuals) {
        const warning=hazard.state==='warning',active=hazard.state==='active';
        material.color.setHex(active?0xf27852:warning?0xffc24c:0xe8d7a4);
        material.opacity=active?0.85:warning?0.45+Math.sin(t*12)*0.2:0.12;
        fill.material.color.copy(material.color);fill.material.opacity=active?0.24:warning?0.08:0.025;
        ring.scale.setScalar(hazard.radius*(warning?1+Math.sin(t*8)*0.035:1));
      }
    }
  };
}

export function buildArea(scene,areaId,existing) {
  if(existing?.group) {
    existing.group.removeFromParent();
    const geometries=new Set(),materials=new Set();
    existing.group.traverse(o=>{
      if(o.isInstancedMesh)o.dispose();
      if(o.userData.sharedForest)return;
      if(o.geometry)geometries.add(o.geometry);
      if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);
    });
    const textures=new Set();
    geometries.forEach(g=>g.dispose());materials.forEach(m=>{ if(m.map)textures.add(m.map); m.dispose(); });
    textures.forEach(t=>{if (t !== meadowGroundTexture) t.dispose();});
  }
  const def=AREA_DEFS.find(a=>a.id===areaId)||AREA_DEFS[0];
  return buildFantasyArea(scene,def);
}
