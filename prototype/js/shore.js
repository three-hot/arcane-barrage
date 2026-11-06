import * as THREE from 'three';

// Movement and the visible lip use the very same polygon, including the little coves.
const count = 144, tau = Math.PI * 2, sector = tau / count;
const rim = Array.from({length:count}, (_,i) => {
  const angle = i * sector, x = Math.cos(angle), z = Math.sin(angle);
  const radius = (Math.abs(x/32)**5 + Math.abs(z/28)**5)**(-0.2)
    + Math.sin(3*angle+0.6)*0.9 + Math.cos(7*angle)*0.62 + Math.sin(13*angle)*0.32;
  return {x:x*radius,z:z*radius};
});

export function shoreScale(x,z,margin=0) {
  if (x*x+z*z < (22-margin)**2) return 1;
  const angle = (Math.atan2(z,x)+tau)%tau;
  const i = Math.min(count-1,Math.floor(angle/sector));
  const a=rim[i], b=rim[(i+1)%count], dx=b.x-a.x, dz=b.z-a.z;
  const edgeRatio=(a.x*dz-a.z*dx)/(x*dz-z*dx);
  return Math.min(1,edgeRatio-margin/Math.hypot(x,z));
}

export function buildShore(group, texture) {
  const vertices=[0,0,0], uvs=[0.5,0.5], indices=[];
  for (const p of rim) {
    vertices.push(p.x,0,p.z); uvs.push(0.5+p.x/70,0.5-p.z/64);
  }
  for(let i=0;i<count;i++) indices.push(0,1+(i+1)%count,1+i);
  const land=new THREE.BufferGeometry();
  land.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  land.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  land.setIndex(indices); land.computeVertexNormals();
  const ground=new THREE.Mesh(land,new THREE.MeshLambertMaterial({map:texture, color:0xf0f1dd}));
  ground.name='Painted meadow';ground.receiveShadow=true;group.add(ground);

  const wall=[], colours=[];
  const rings=[[1,0.002],[1.006,-0.12],[1.016,-0.32],[1.028,-0.94],[1.049,-1.5],[1.085,-1.72]];
  const strata=[0x99ac74,0x807550,0x605d55,0x6a7773,0x98a790];
  function point(i,layer) {
    const p=rim[i%count], [scale,y]=rings[layer];
    const waviness=layer>1?0.11*Math.sin(i*1.75+layer):0;
    return [p.x*scale,y+waviness,p.z*scale];
  }
  for(let i=0;i<count;i++) for(let j=0;j<rings.length-1;j++) {
    const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
    for(const [k,tri] of [[0,[a,b,d]],[1,[d,b,c]]]) {
      const tint=new THREE.Color(strata[j]).multiplyScalar(0.82+0.18*Math.sin(i*3.1+j+k*0.9));
      for(const v of tri){wall.push(...v);colours.push(tint.r,tint.g,tint.b);}
    }
  }
  const cliffs=new THREE.BufferGeometry();
  cliffs.setAttribute('position',new THREE.Float32BufferAttribute(wall,3));
  cliffs.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));cliffs.computeVertexNormals();
  group.add(new THREE.Mesh(cliffs,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})));

  const waterMaterial=new THREE.ShaderMaterial({
    uniforms:{time:{value:0}},
    vertexShader:`varying vec2 world;void main(){vec4 p=modelMatrix*vec4(position,1.);world=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`varying vec2 world;uniform float time;
    void main(){
      vec2 p=world;
      float broad=sin(p.x*.13+p.y*.09)+sin(p.y*.18-p.x*.07);
      float phase=p.y*3.7+.76*sin(p.x*.34+time*.36)+.45*sin(p.x*.64-p.y*.2)+time*.74;
      float streak=smoothstep(.945,.998,sin(phase))*smoothstep(.4,.85,sin(p.x*.72+p.y*.63+time*.14));
      vec3 c=mix(vec3(.10,.33,.36),vec3(.24,.54,.51),.5+broad*.15)+streak*vec3(.17,.19,.16);
      gl_FragColor=vec4(c,1.);
    }`
  });
  const water=new THREE.Mesh(new THREE.PlaneGeometry(480,480),waterMaterial);
  water.name='Lake';water.rotation.x=-Math.PI/2;water.position.y=-1.4;group.add(water);
  // A translucent shallows band lets the coast read from either camera direction.
  const shelf=[],shades=[];
  const shelfTint=new THREE.Color(0x8fbfaf);
  for(let i=0;i<count;i++) {
    for(const [index,outer] of [[i,0],[i+1,0],[i,1],[i,1],[i+1,0],[i+1,1]]) {
      const q=rim[index%count];
      const scale=outer?1.25+.06*Math.sin(index*.2):1.039;
      shelf.push(q.x*scale,-1.395,q.z*scale);
      shades.push(shelfTint.r,shelfTint.g,shelfTint.b,outer?0:.78);
    }
  }
  const shoal=new THREE.BufferGeometry();shoal.setAttribute('position',new THREE.Float32BufferAttribute(shelf,3));
  shoal.setAttribute('color',new THREE.Float32BufferAttribute(shades,4));
  const shallows=new THREE.Mesh(shoal,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide,depthWrite:false}));
  shallows.renderOrder=1;group.add(shallows);

  // Water lilies and a few flowers are scenery, batched across the whole shoreline.
  const pads=[],flowers=[],pose=new THREE.Object3D();
  for(let i=0;i<count;i+=5) {
    const a=rim[i],r=1.13+.08*Math.sin(i*2.4);
    for(let k=0;k<5;k++) {
      const x=a.x*r+Math.cos(k*3.8+i)*k*.49, z=a.z*r+Math.sin(k*3.8+i)*k*.49;
      pose.position.set(x,-1.365,z);pose.rotation.set(-Math.PI/2,0,i+k);pose.scale.setScalar(.24+.13*(1+Math.cos(i+k)));
      pose.updateMatrix();pads.push(pose.matrix.clone());
      if(k===1 && i%2===0) {
        for(let petal=0;petal<5;petal++){
          const angle=petal*2*Math.PI/5;
          pose.position.set(x+.10*Math.sin(angle),-1.30,z+.10*Math.cos(angle));
          pose.rotation.set(0,angle,0);pose.scale.set(.08,.085,.15);pose.updateMatrix();flowers.push(pose.matrix.clone());
        }
      }
    }
  }
  for(const [matrices,geometry,tint] of [[pads,new THREE.CircleGeometry(1,12,.28,5.82),0x729d7a],
    [flowers,new THREE.OctahedronGeometry(1),0xffddda]]) {
    const bed=new THREE.InstancedMesh(geometry,new THREE.MeshLambertMaterial({color:tint,side:THREE.DoubleSide}),matrices.length);
    matrices.forEach((mat,index)=>bed.setMatrixAt(index,mat));group.add(bed);
  }
  // Broken foam strokes follow the actual foot of the cliff, never crossing onto the grass.
  const foam=[];
  for(let i=0;i<count;i++) {
    if(i%9===0 || i%13===0)continue;
    const a=rim[i], b=rim[(i+1)%count], inner=1.055+0.005*Math.sin(i*.7);
    const outer=inner+0.004+0.002*Math.sin(i*1.3);
    const p=(v,s)=>[v.x*s,-1.386,v.z*s];
    foam.push(...p(a,inner),...p(b,inner),...p(a,outer),...p(a,outer),...p(b,inner),...p(b,outer));
  }
  const breaks=new THREE.BufferGeometry();breaks.setAttribute('position',new THREE.Float32BufferAttribute(foam,3));
  group.add(new THREE.Mesh(breaks,new THREE.MeshBasicMaterial({color:0xc0e1c9,side:THREE.DoubleSide,transparent:true,opacity:.76})));
  return {ground,update:t=>{waterMaterial.uniforms.time.value=t;}};
}
