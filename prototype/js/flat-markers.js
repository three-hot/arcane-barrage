import * as THREE from 'three';

// Flat combat cues keep their individual transform, colour and alpha, but
// share two GPU draws instead of allocating a renderable mesh per cue.
const scenes=new WeakMap(),CAPACITY=2048;
function poolFor(scene,kind){
  if(!scenes.has(scene))scenes.set(scene,new Map());
  const pools=scenes.get(scene);if(pools.has(kind))return pools.get(kind);
  const geometry=kind==='ring'?new THREE.RingGeometry(.8,1,24):new THREE.PlaneGeometry(1,1);
  const alpha=new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY),1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('markerAlpha',alpha);
  const material=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:1,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float markerAlpha;varying float vMarkerAlpha;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvMarkerAlpha=markerAlpha;');
    shader.fragmentShader='varying float vMarkerAlpha;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vMarkerAlpha;');
  };
  material.customProgramCacheKey=()=> 'flat-marker-alpha-1';
  const mesh=new THREE.InstancedMesh(geometry,material,CAPACITY);mesh.name=`BatchedCombatCue_${kind}`;mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0,new THREE.Color(0xffffff));mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);scene.add(mesh);
  const pool={mesh,alpha,actors:new Set()};pools.set(kind,pool);return pool;
}
export function createFlatMarker(scene,kind,color,opacity){
  const pool=poolFor(scene,kind),marker=new THREE.Object3D();marker.name=`CombatCue_${kind}`;
  marker.material=new THREE.MeshBasicMaterial({color,opacity,transparent:true});
  pool.actors.add(marker);return marker;
}
export function flushFlatMarkers(scene){
  for(const pool of scenes.get(scene)?.values()||[]){
    let i=0;
    for(const marker of pool.actors){
      if(!marker.parent){pool.actors.delete(marker);continue;}
      if(!marker.visible||marker.material.opacity<=0)continue;
      if(i>=CAPACITY)throw Error('Combat cue batch capacity exceeded');
      marker.updateWorldMatrix(true,false);pool.mesh.setMatrixAt(i,marker.matrixWorld);pool.mesh.setColorAt(i,marker.material.color);pool.alpha.setX(i,marker.material.opacity);i++;
    }
    pool.mesh.count=i;pool.mesh.instanceMatrix.needsUpdate=true;pool.mesh.instanceColor.needsUpdate=true;pool.alpha.needsUpdate=true;
  }
}
