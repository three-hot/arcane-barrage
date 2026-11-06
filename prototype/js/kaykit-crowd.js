import * as THREE from 'three';

// Full 3D geometry and authored animation, rendered with vertex-animation
// textures. Each actor keeps its own transform, clip phase, blend and hit tint.
// No actor is hidden or replaced by a sprite to reduce the submitted workload.
const batches = new WeakMap(), readyBatches = new WeakMap();
const FPS = 24, CAPACITY = 512;
const v = new THREE.Vector3(), n = new THREE.Vector3();
const v4 = new THREE.Vector4(), temp4 = new THREE.Vector4(), sum4 = new THREE.Vector4();
const boneMatrix = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3();

function skinNormal(mesh, index, target) {
  target.fromBufferAttribute(mesh.geometry.attributes.normal, index);
  if (!mesh.isSkinnedMesh) return target.applyNormalMatrix(normalMatrix);
  v4.set(target.x,target.y,target.z,0).applyMatrix4(mesh.bindMatrix);
  sum4.set(0,0,0,0);
  const ids=mesh.geometry.attributes.skinIndex, weights=mesh.geometry.attributes.skinWeight;
  for(let k=0;k<4;k++){
    const weight=weights.getComponent(index,k);if(!weight)continue;
    boneMatrix.fromArray(mesh.skeleton.boneMatrices,ids.getComponent(index,k)*16);
    temp4.copy(v4).applyMatrix4(boneMatrix).multiplyScalar(weight);sum4.add(temp4);
  }
  sum4.applyMatrix4(mesh.bindMatrixInverse);
  return target.set(sum4.x,sum4.y,sum4.z).applyNormalMatrix(normalMatrix);
}

async function bake(gltf) {
  const model=gltf.scene, parts=[], skeletons=new Set();
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model);
  let vertexCount=0;
  model.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.visible)return;
    if(Array.isArray(mesh.material))throw Error('Unexpected multi-material crowd source');
    parts.push({mesh,offset:vertexCount,count:mesh.geometry.attributes.position.count});
    vertexCount+=mesh.geometry.attributes.position.count;
    if(mesh.isSkinnedMesh)skeletons.add(mesh.skeleton);
  });
  const width=1024,rows=Math.ceil(vertexCount/width);
  const clips=['Idle','Running_A'].map(name=>gltf.animations.find(c=>c.name===name));
  if(clips.some(c=>!c))throw Error('Crowd clips missing');
  let frameCount=0;
  const ranges=clips.map(clip=>{const count=Math.max(2,Math.ceil(clip.duration*FPS));const info={start:frameCount,count,duration:clip.duration};frameCount+=count+1;return info;});
  const positionData=new Float32Array(width*rows*frameCount*4),normalData=new Float32Array(positionData.length);
  const uv=new Float32Array(vertexCount*2),glow=new Float32Array(vertexCount),ids=new Float32Array(vertexCount),indices=[];
  let mainMaterial;
  for(const part of parts){
    const g=part.mesh.geometry,emissive=part.mesh.material.emissive;
    if(part.mesh.material.map)mainMaterial=part.mesh.material;
    for(let i=0;i<part.count;i++){
      const id=part.offset+i;ids[id]=id;glow[id]=emissive&&emissive.r+emissive.g+emissive.b>0?1:0;
      if(g.attributes.uv){uv[id*2]=g.attributes.uv.getX(i);uv[id*2+1]=g.attributes.uv.getY(i);}
    }
    for(let i=0;i<(g.index?.count??part.count);i++)indices.push(part.offset+(g.index?g.index.getX(i):i));
  }
  if(!mainMaterial?.map)throw Error('Crowd source texture missing');
  const mixer=new THREE.AnimationMixer(model);
  for(let c=0;c<clips.length;c++){
    mixer.stopAllAction();const action=mixer.clipAction(clips[c]);action.reset().play();
    for(let frame=0;frame<=ranges[c].count;frame++){
      action.time=(frame%ranges[c].count)/ranges[c].count*clips[c].duration;mixer.update(0);
      model.updateMatrixWorld(true);skeletons.forEach(s=>s.update());
      const base=(ranges[c].start+frame)*rows*width*4;
      for(const part of parts){
        const mesh=part.mesh;normalMatrix.getNormalMatrix(mesh.matrixWorld);
        for(let i=0;i<part.count;i++){
          mesh.getVertexPosition(i,v);v.applyMatrix4(mesh.matrixWorld);skinNormal(mesh,i,n);
          const k=base+(part.offset+i)*4;
          positionData[k]=v.x;positionData[k+1]=v.y;positionData[k+2]=v.z;positionData[k+3]=1;
          normalData[k]=n.x;normalData[k+1]=n.y;normalData[k+2]=n.z;
        }
      }
      // Loading stays responsive; sampling begins only after the bake is ready.
      if(frame%8===7)await new Promise(resolve=>setTimeout(resolve,0));
    }
  }
  mixer.stopAllAction();mixer.uncacheRoot(model);model.updateMatrixWorld(true);
  const texture=data=>{
    const half=new Uint16Array(data.length);for(let i=0;i<data.length;i++)half[i]=THREE.DataUtils.toHalfFloat(data[i]);
    const t=new THREE.DataTexture(half,width,rows*frameCount,THREE.RGBAFormat,THREE.HalfFloatType);t.minFilter=t.magFilter=THREE.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true;return t;
  };
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positionData.slice(0,vertexCount*4).filter((_,i)=>i%4!==3),3));
  geometry.setAttribute('normal',new THREE.BufferAttribute(normalData.slice(0,vertexCount*4).filter((_,i)=>i%4!==3),3));
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  geometry.setAttribute('crowdVertex',new THREE.BufferAttribute(ids,1));
  geometry.setAttribute('crowdGlow',new THREE.BufferAttribute(glow,1));
  geometry.setIndex(indices);
  const animation=new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY*4),4).setUsage(THREE.DynamicDrawUsage);
  const state=new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY*2),2).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('crowdAnimation',animation);geometry.setAttribute('crowdState',state);
  const positions=texture(positionData),normals=texture(normalData);
  const material=mainMaterial.clone();material.roughness=1;
  material.onBeforeCompile=shader=>{
    shader.uniforms.crowdPositions={value:positions};shader.uniforms.crowdNormals={value:normals};
    shader.uniforms.crowdRows={value:rows};shader.uniforms.crowdWidth={value:width};
    shader.vertexShader=`
      attribute float crowdVertex;
      attribute float crowdGlow;
      attribute vec4 crowdAnimation;
      attribute vec2 crowdState;
      varying float vCrowdGlow;
      varying vec3 vCrowdTint;
      uniform sampler2D crowdPositions;
      uniform sampler2D crowdNormals;
      uniform float crowdRows;
      uniform float crowdWidth;
      vec3 crowdTex(sampler2D map,float frame){
        int id=int(crowdVertex);return texelFetch(map,ivec2(id%int(crowdWidth),int(frame)*int(crowdRows)+id/int(crowdWidth)),0).xyz;
      }
      vec3 crowdFrame(sampler2D map,float frame){
        return mix(crowdTex(map,floor(frame)),crowdTex(map,floor(frame)+1.0),fract(frame));
      }
      vec3 crowdPose(sampler2D map){
        if(crowdAnimation.z<0.001)return crowdFrame(map,crowdAnimation.x);
        if(crowdAnimation.z>0.999)return crowdFrame(map,crowdAnimation.y);
        return mix(crowdFrame(map,crowdAnimation.x),crowdFrame(map,crowdAnimation.y),crowdAnimation.z);
      }
    `+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>','vec3 objectNormal=normalize(crowdPose(crowdNormals));');
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`vec3 transformed=crowdPose(crowdPositions);vCrowdGlow=crowdGlow;vCrowdTint=mix(vec3(1.0),vec3(.6,.75,1.0),crowdState.y)*(1.0+0.5*crowdState.x);`);
    shader.fragmentShader='varying float vCrowdGlow;varying vec3 vCrowdTint;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.0),vCrowdGlow)*vCrowdTint;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.0,1.0,.18575)*vCrowdGlow;');
  };
  material.customProgramCacheKey=()=> 'kaykit-crowd-vat-1';
  const fastMaterial=new THREE.MeshLambertMaterial({color:mainMaterial.color.clone(),map:mainMaterial.map,side:mainMaterial.side});
  fastMaterial.onBeforeCompile=material.onBeforeCompile;fastMaterial.customProgramCacheKey=()=> 'kaykit-crowd-vat-lambert-1';
  const mesh=new THREE.InstancedMesh(geometry,material,CAPACITY);mesh.name='KayKit_AnimatedCrowd';mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const ringGeometry=new THREE.RingGeometry(.42,.49,24);ringGeometry.rotateX(-Math.PI/2);ringGeometry.translate(0,.025,0);
  const ring=new THREE.InstancedMesh(ringGeometry,new THREE.MeshBasicMaterial({color:0xbd6043,transparent:true,opacity:.7,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false}),CAPACITY);
  ring.name='KayKit_CrowdGroundRings';ring.count=0;ring.frustumCulled=false;ring.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const rigs=new Set(),matrix=new THREE.Matrix4();
  return {mesh,ring,rigs,ranges,bounds,vertices:vertexCount,triangles:indices.length/3,bytes:positions.image.data.byteLength+normals.image.data.byteLength,
    reference:{gltf,parts,positions,normals,width,rows},
    flush(lowQuality=false){
      mesh.material=lowQuality?fastMaterial:material;
      let i=0;
      for(const rig of rigs){
        rig.root.updateWorldMatrix(true,false);
        matrix.multiplyMatrices(rig.root.matrixWorld,rig.normalizer);mesh.setMatrixAt(i,matrix);ring.setMatrixAt(i,rig.root.matrixWorld);
        const frame=(range,clock)=>range.start+(clock%range.duration)/range.duration*range.count;
        const idle=frame(ranges[0],rig.idleClock),run=frame(ranges[1],rig.runClock);
        animation.setXYZW(i,idle,run,rig.walkWeight,0);state.setXY(i,rig.hit?1:0,rig.paralyzed?1:0);
        rig.renderIndex=i++;
      }
      mesh.count=ring.count=i;mesh.instanceMatrix.needsUpdate=true;ring.instanceMatrix.needsUpdate=true;
      animation.needsUpdate=true;state.needsUpdate=true;
    }
  };
}

export async function buildCrowdRig(root,gltf,height,rig={}) {
  let scene=root.parent;while(scene&&!scene.isScene)scene=scene.parent;
  if(!scene)throw Error('Crowd actor must belong to a scene');
  if(!batches.has(scene))batches.set(scene,bake(gltf).then(batch=>{scene.add(batch.mesh,batch.ring);readyBatches.set(scene,batch);return batch;}));
  const batch=await batches.get(scene);
  if(rig.released)return rig;
  if(batch.rigs.size>=CAPACITY)throw Error('Crowd capacity exceeded');
  const size=height/(batch.bounds.max.y-batch.bounds.min.y),normalizer=new THREE.Matrix4().makeScale(size,size,size);
  normalizer.setPosition(-(batch.bounds.min.x+batch.bounds.max.x)*size/2,-batch.bounds.min.y*size,-(batch.bounds.min.z+batch.bounds.max.z)*size/2);
  Object.assign(rig,{vat:true,root,model:batch.mesh,batch,normalizer,renderIndex:-1,idleClock:Math.random()*batch.ranges[0].duration,runClock:Math.random()*batch.ranges[1].duration,walkWeight:0,hit:false,paralyzed:false});
  batch.rigs.add(rig);return rig;
}
export function animateCrowdRig(rig,dt,state){
  const moving=!state.paralyzed&&(state.speed||0)>.08;
  if(!state.paralyzed){rig.idleClock+=dt;rig.runClock+=dt*Math.min(2.4,Math.max(.15,(state.speed||4.2)/4.2));}
  rig.walkWeight=THREE.MathUtils.clamp(rig.walkWeight+(moving?1:-1)*dt/.12,0,1);
  rig.hit=(state.hitFlash||0)>0;rig.paralyzed=!!state.paralyzed;
}
export function flushCrowds(scene,lowQuality=false){readyBatches.get(scene)?.flush(lowQuality);}
export function crowdInstanceCount(scene){return readyBatches.get(scene)?.mesh.count||0;}
export function releaseCrowdRig(rig){rig.batch.rigs.delete(rig);rig.model=null;}
