const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.resolve(__dirname,'../evidence/kaykit-performance');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto('http://127.0.0.1:8851/index.html?kaykit=1&crowd=100&debug=1');
 await page.waitForFunction(()=>window.__sample?.snapshot().crowdInstances===100,{timeout:60000});
 await page.waitForTimeout(500);await page.click('#btnPause');
 const poses=await page.evaluate(async()=>{
  const THREE=await import('./three.module.js'),crowd=await import('./js/kaykit-crowd.js');
  const rigs=__enemies.map(e=>e.mesh.userData.kaykitRig),batch=rigs[0].batch,ref=batch.reference;
  const phaseBefore=batch.mesh.geometry.getAttribute('crowdAnimation');
  const phases=rigs.map(r=>phaseBefore.getY(r.renderIndex));
  const mixer=new THREE.AnimationMixer(ref.gltf.scene),vector=new THREE.Vector3();let exactMax=0,interpolatedMax=0,checked=0;
  const sample=(range,frame,id)=>{const start=((range.start+frame)*ref.rows*ref.width+id)*4,data=ref.positions.image.data;return new THREE.Vector3(...[0,1,2].map(k=>data instanceof Uint16Array?THREE.DataUtils.fromHalfFloat(data[start+k]):data[start+k]));};
  for(let c=0;c<2;c++){
   mixer.stopAllAction();const clip=ref.gltf.animations.find(a=>a.name===(c?'Running_A':'Idle')),action=mixer.clipAction(clip).reset().play(),range=batch.ranges[c];
   for(const frame of [0,Math.min(3,range.count-1),Math.floor(range.count/2)]){
    for(const fraction of [0,.5]){
     action.time=(frame+fraction)/range.count*clip.duration;mixer.update(0);ref.gltf.scene.updateMatrixWorld(true);
     for(const part of ref.parts){
      for(const index of [0,Math.floor(part.count/3),part.count-1]){
       const expected=part.mesh.getVertexPosition(index,vector).applyMatrix4(part.mesh.matrixWorld).clone();
       const actual=sample(range,frame,part.offset+index).lerp(sample(range,frame+1,part.offset+index),fraction);
       const error=actual.distanceTo(expected);if(fraction)interpolatedMax=Math.max(interpolatedMax,error);else exactMax=Math.max(exactMax,error);checked++;
      }
     }
    }
   }
  }
  mixer.stopAllAction();mixer.uncacheRoot(ref.gltf.scene);
  const a=rigs[0],b=rigs[1];crowd.animateCrowdRig(a,0,{hitFlash:1,speed:0});crowd.animateCrowdRig(b,0,{hitFlash:0,speed:0});crowd.flushCrowds(__scene);
  const state=batch.mesh.geometry.getAttribute('crowdState'),hitA=state.getX(a.renderIndex),hitB=state.getX(b.renderIndex);
  const clock=a.runClock;crowd.animateCrowdRig(a,.5,{paralyzed:true,speed:4});crowd.flushCrowds(__scene);
  const freeze=a.runClock===clock,paralyzed=state.getY(a.renderIndex);
  const matrices=new THREE.Matrix4(),expectedMatrix=new THREE.Matrix4().multiplyMatrices(a.root.matrixWorld,a.normalizer);batch.mesh.getMatrixAt(a.renderIndex,matrices);
  const transformError=Math.max(...matrices.elements.map((x,i)=>Math.abs(x-expectedMatrix.elements[i])));
  return {vertices:batch.vertices,triangles:batch.triangles,instances:batch.mesh.count,independentPhases:new Set(phases).size,exactMax,interpolatedMax,checked,hitA,hitB,freeze,paralyzed,transformError,geometryVisible:batch.mesh.visible,opacity:batch.mesh.material.opacity};
 });
 assert.equal(poses.instances,100);assert.equal(poses.independentPhases,100);assert(poses.checked>=50);assert(poses.exactMax<.002);assert(poses.interpolatedMax<.04);assert.equal(poses.hitA,1);assert.equal(poses.hitB,0);assert(poses.freeze);assert.equal(poses.paralyzed,1);assert(poses.transformError<1e-5);assert(poses.geometryVisible);assert.equal(poses.opacity,1);
 await page.click('#runResume');const start=await page.evaluate(()=>({x:__P.pos.x,z:__P.pos.z}));
 await page.keyboard.down('KeyD');await page.waitForTimeout(600);await page.keyboard.up('KeyD');await page.keyboard.press('Space');
 const move=await page.evaluate(start=>({distance:Math.hypot(__P.pos.x-start.x,__P.pos.z-start.z),dash:__P.dashCd,hp:__P.hp}),start);assert(move.distance>2);assert(move.dash>0);assert.equal(move.hp,100);
 await page.evaluate(()=>__debug.killEnemy(__enemies[0]));await page.waitForTimeout(700);
 const death=await page.evaluate(()=>__sample.snapshot());assert.equal(death.enemies,99);assert.equal(death.crowdInstances,99);
 await page.evaluate(()=>__sample.choose(100));await page.waitForTimeout(300);
 const before=await page.evaluate(()=>({textures:__renderer.info.memory.textures,geometries:__renderer.info.memory.geometries}));
 for(let i=0;i<4;i++){await page.evaluate(()=>__sample.choose(100));await page.waitForTimeout(200);}
 const after=await page.evaluate(()=>({...__sample.snapshot(),live:__sample.stats.liveSkeletons}));assert.equal(after.live,100);assert.equal(after.crowdInstances,100);assert(after.textures<=before.textures+1);assert(after.geometries<=before.geometries+6);
 await page.screenshot({path:path.join(out,'100-monsters-verified.png')});
 assert.equal(errors.length,0,JSON.stringify(errors));
 const result={passed:true,poses,move,death,before,after,errors};await fs.writeFile(path.join(out,'regression.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({passed:true,poses,move,deathInstances:death.crowdInstances,before,after:{instances:after.crowdInstances,textures:after.textures,geometries:after.geometries},errors}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
