import * as THREE from 'three';
import { ORDER } from './elements.js';

// Projectile illustrations and small, short-lived marks share two texture atlases.
const atlas = await new THREE.TextureLoader().loadAsync(new URL('../assets/spells/projectiles.webp',import.meta.url).href);
atlas.colorSpace=THREE.SRGBColorSpace;
const art = new Map();
for (const [row,element] of ORDER.entries()) {
  const frames=[];
  for(let tier=0;tier<4;tier++) {
    const texture=atlas.clone();texture.repeat.set(1/4,1/6);texture.offset.set(tier/4,1-(row+1)/6);
    frames.push(texture);
  }
  art.set(element,frames);
}
export function projectileArt(element,level=1) {
  const tier=Math.min(3,Math.floor((level-1)/2));
  const texture=art.get(element)[tier];
  const visual=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));
  visual.userData.spellSprite=true;visual.renderOrder=4;
  const root=new THREE.Group();root.add(visual);
  root.userData.spell={visual,element,level,tier};
  return root;
}

const palette=['#ff8a3c','#8aefce','#ce9cff','#6bd8ff','#b2e77e','#e9b369'];
function markAtlas() {
  const tile=112,canvas=document.createElement('canvas');canvas.width=tile*3;canvas.height=tile*6;
  const c=canvas.getContext('2d');
  const stroke=(path,width,colour)=>{c.lineWidth=width;c.strokeStyle=colour;c.stroke(path);};
  const path=s=>new Path2D(s);
  // Columns: a travelling accent, a contact burst, an auxiliary spell signature.
  const accents=[
    'M-29 12Q-5 8 1-28Q16-8 9 3Q29-1 27-18Q35 21 9 27Q-8 34-29 12Z',
    'M-38 16Q-1 13 34-25Q20 7-1 16Q-16 23-38 16Z',
    'M-33 20L0-7L-7-10L28-29L10-7L20-8Z',
    'M-20 13Q-23-3 16-31Q10-18 20-2Q23 14 7 20Q-7 28-20 13Z',
    'M-31 20Q-20-17 29-23Q23 14-31 20Z',
    'M-26 8L-12-19L9-28L25-5L11 22L-13 26Z'
  ];
  function line(s,w,colour){stroke(path(s),w,colour);}
  for(let e=0;e<6;e++) for(let column=0;column<3;column++){
    c.save();c.translate((column+.5)*tile,(e+.5)*tile);c.lineJoin='round';c.lineCap='round';
    const accent=path(accents[e]),tint=palette[e];
    if(column===0){
      c.fillStyle=tint;c.fill(accent);stroke(accent,2.2,'#eaffdf');
      line('M-20 14Q2 4 15-13',2.5,'#ffffdf');
    } else {
      const sub=column===2;
      if(e===0){
        for(let i=0;i<(sub?3:7);i++){c.save();c.rotate(i*2*Math.PI/(sub?3:7));c.translate(0,-15);c.scale(.42,.63);c.fillStyle=tint;c.fill(accent);stroke(accent,2,'#fff2be');c.restore();}
      } else if(e===1){
        for(let i=0;i<3;i++){c.rotate(Math.PI*2/3);line('M-29 16Q-44-18-6-33Q13-39 35-27Q4-28-7-10',sub?5:3,tint);line('M-25 11Q-37-19-3-29',1.5,'#f6fff1');}
      } else if(e===2){
        for(let i=0;i<(sub?3:6);i++){c.rotate(Math.PI*2/(sub?3:6));const s='M0 4L8-11L3-12L22-31L14-16L20-18';line(s,5,tint);line(s,1.6,'#fff6ff');}
      } else if(e===3){
        for(let i=0;i<3;i++){c.beginPath();c.ellipse(0,4-i*5,16+i*11,8+i*7,.16,0.3+i,5.5+i);c.lineWidth=3.5;c.strokeStyle=i===1?'#e7ffff':tint;c.stroke();}
        if(sub)line('M0-32Q11-23 23-22Q24 1 0 17Q-23 2-23-22Q-10-23 0-32Z',3,'#d0fffb');
      } else if(e===4){
        for(let i=0;i<(sub?5:7);i++){c.save();c.rotate(i*2*Math.PI/(sub?5:7));line('M0 4Q-12-6 0-28',2.3,tint);c.translate(6,-22);c.rotate(-.4);c.scale(.34,.34);c.fillStyle=i%2?tint:'#e0ed90';c.fill(accent);c.restore();}
      } else {
        for(let i=0;i<6;i++){c.rotate(Math.PI/3);line('M2 0L-4-12L2-18L-3-26L4-40',3.8,tint);line('M1-18L10-23L13-30',2,'#fff2c5');}
        if(sub){c.fillStyle='#d9ad74';c.fill(path('M-8 0L0-31L9-2L2 12Z'));}
      }
    }
    c.restore();
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}

export function createSpellEffects(scene){
  const limit=192;
  const shape=new THREE.PlaneGeometry(1,1);
  const cells=new THREE.InstancedBufferAttribute(new Float32Array(limit*3),3);
  shape.setAttribute('cellFade',cells);
  const marks=markAtlas();
  const fields=ORDER.map((element,row)=>{
    const texture=marks.clone();texture.repeat.set(1/3,1/6);texture.offset.set(2/3,1-(row+1)/6);
    return texture;
  });
  const material=new THREE.MeshBasicMaterial({map:marks,transparent:true,depthWrite:false,toneMapped:false});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 cellFade; varying float glyphAlpha;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv=(vMapUv + cellFade.xy)/vec2(3.,6.);glyphAlpha=cellFade.z;');
    shader.fragmentShader='varying float glyphAlpha;\n'+shader.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\ndiffuseColor.a*=glyphAlpha;');
  };
  const batch=new THREE.InstancedMesh(shape,material,limit);batch.count=0;batch.frustumCulled=false;
  batch.name='Spell traces';batch.renderOrder=3;batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);cells.setUsage(THREE.DynamicDrawUsage);scene.add(batch);
  const particles=[],pose=new THREE.Object3D(),cameraRight=new THREE.Vector3(),cameraUp=new THREE.Vector3(),direction=new THREE.Vector3();
  function mark(element,cell,pos,size,life,rotation=0,vx=0,vy=0,vz=0){
    if(particles.length>=limit)return;
    particles.push({row:5-ORDER.indexOf(element),cell,x:pos.x,y:pos.y,z:pos.z,size,life,age:0,rotation,vx,vy,vz});
  }
  function burst(element,pos,level,sub){
    const count=sub?3:2+Math.floor(level/2);
    mark(element,sub?2:1,pos,(sub?2.8:2.05)+.18*level,sub ? .46 : .32);
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count+.28;
      mark(element,0,pos,.38+level*.045,.22+.02*i,a,Math.cos(a)*(2+level*.3),1.4+i*.26,Math.sin(a)*(2+level*.3));
    }
  }
  return {
    cast:(el,pos,lv)=>mark(el,1,pos,1.1+(lv||1)*.1,.14),
    fieldMaterial(element,color){
      const mat=new THREE.MeshBasicMaterial({map:fields[ORDER.indexOf(element)],color,transparent:true,opacity:.3,side:THREE.DoubleSide,depthWrite:false});
      mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 motif=texture2D(map,vMapUv);
        diffuseColor.rgb=mix(diffuseColor.rgb,motif.rgb,motif.a);
        diffuseColor.a*=.45+2.*motif.a;`);};
      return mat;
    },
    hit(p,pos){
      // The meadow starter already supplies its own flame and seven embers.
      if(p.el==='fire' && !p.mesh.userData.spell && (p.visualLevel||1)===1)return;
      burst(p.el,pos,p.visualLevel||1,false);
    },
    sub:(element,pos,level)=>burst(element,pos,level||1,true),
    clear(){particles.length=0;batch.count=0;},
    travel(p,dt,camera){
      const spell=p.mesh.userData.spell;
      if(!spell){
        if(p.visualLevel===2 && p.el==='fire') {
          p.glintClock=(p.glintClock||0)-dt;
          if(p.glintClock<=0){mark('fire',0,p.pos,.64,.18);p.glintClock=.09;}
        }
        return;
      }
      const {visual,level,element}=spell;
      cameraRight.setFromMatrixColumn(camera.matrixWorld,0);cameraUp.setFromMatrixColumn(camera.matrixWorld,1);
      direction.copy(p.dir);
      if(p.arc){
        direction.copy(p.arc.target).sub(p.arc.start);
        direction.y+=Math.PI*p.arc.height*Math.cos(Math.PI*p.arc.elapsed/p.arc.duration);
      }
      if(p.waveWidth) direction.set(p.dir.z,0,-p.dir.x);
      const angle=Math.atan2(direction.dot(cameraUp),direction.dot(cameraRight));
      visual.material.rotation=angle;
      const pulse=1+.045*Math.sin((p.maxLife-p.life)*22+p.wobble);
      // Keep the target readable when high tiers also enlarge the collision radius.
      const scaleCompensation=Math.sqrt(Math.max(1,p.mesh.scale.x));
      const size=(2.3+.075*level)/scaleCompensation;
      if(p.waveWidth)visual.scale.set(p.waveWidth*1.18,p.waveWidth*.73,1);
      else visual.scale.set(size*pulse,size*pulse,1);
      p.traceClock=(p.traceClock||0)-dt;
      if(p.traceClock>0)return;
      p.traceClock=level%2===0 ? .044 : .058;
      mark(element,0,p.pos,(p.waveWidth?1.35:.82)+level*.055,.24,angle);
      if(level>=4)mark(element,0,p.pos,.65,.28,angle+.5,-direction.z*.06,1.1,direction.x*.06);
    },
    update(dt,camera){
      let live=0;
      for(const p of particles){
        p.age+=dt;if(p.age>=p.life)continue;
        const progress=p.age/p.life;
        p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
        pose.position.set(p.x,p.y,p.z);pose.quaternion.copy(camera.quaternion);pose.rotateZ(p.rotation);
        pose.scale.setScalar(p.size*(p.cell===0?1-.65*progress:.65+.8*progress));pose.updateMatrix();
        batch.setMatrixAt(live,pose.matrix);cells.setXYZ(live,p.cell,p.row,1-progress*progress);particles[live++]=p;
      }
      batch.count=particles.length=live;batch.visible=live>0;
      if(live){batch.instanceMatrix.needsUpdate=true;cells.needsUpdate=true;}
    }
  };
}
