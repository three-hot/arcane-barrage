const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.resolve(__dirname,'../evidence/spell-gallery');
(async()=>{
  await fs.mkdir(out,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    await page.goto((process.env.GAME_ORIGIN||'http://127.0.0.1:8850')+'/index.html?kaykit=1&meadow=1&debug=1');
    await page.waitForFunction(()=>window.__sample?.snapshot().playerLoaded);
    const results=[];
    for(const el of ['fire','wind','thunder','water','wood','earth']) for(let lv=1;lv<=7;lv++){
      const r=await page.evaluate(async ({el,lv})=>{
        const {createProgression}=await import('/js/progression.js');
        await __sample.choose(0);
        __debug.setMain(el);
        const aux=['water','earth','wood','thunder','fire','wind'][['fire','wind','thunder','water','wood','earth'].indexOf(el)];
        const st={...createProgression(el),mainLevel:lv,subLevel:1,unlockedSubs:[aux],subElement:aux};
        __debug.setProgression(st);
        const targets=[];
        for(const [x,z] of [[10,0],[10,1.2],[11,-1],[9.5,2.2]]){
          const e=__debug.spawnEnemy('en_boar',__P.pos.clone().set(x,0,z),'fire');
          e.hp=e.maxHp=100000; e.spawned=0;e.mesh.scale.setScalar(1);targets.push(e);
        }
        await Promise.all(targets.map(e=>e.mesh.userData.kaykitRig?.ready));
        __P.facing=Math.PI*.5;
        const cfg=__debug.spellStats(), hpBefore=targets.reduce((n,e)=>n+e.hp,0);
        const before=__debug.getCombatRuntime().subTriggers;
        __debug.fireProjectile();
        const meshes=__projectiles.filter(p=>p.el===el && p.origin==='main');
        const head=meshes.at(-1),visual=head?.mesh.userData.spell;
        const variant=visual ? [visual.element,visual.level,visual.tier] : 'original-fire';
        let frame=null, maxBatch=0,maxShots=0;
        for(let i=0;i<138;i++){
          __debug.updateMainSalvos(1/60);__debug.updateProjectiles(1/60);__debug.updateEffects(1/60);
          maxBatch=Math.max(maxBatch,__scene.getObjectByName('Spell traces').count);
          maxShots=Math.max(maxShots,__projectiles.filter(p=>p.el===el && p.alive).length);
          if(lv===7 && i===({fire:24,wind:12,thunder:17,water:37,wood:7,earth:16})[el]){
            __camera.position.set(4.5,12.5,12.9);__camera.lookAt(4.5,2.3,0);__camera.updateMatrixWorld();
            __renderer.render(__scene,__camera);frame=__renderer.domElement.toDataURL('image/png').split(',')[1];
          }
        }
        return {el,lv,aux,form:cfg.formId,name:cfg.name,variant,maxShots,maxBatch,hits:hpBefore-targets.reduce((n,e)=>n+e.hp,0),
          subTriggers:__debug.getCombatRuntime().subTriggers-before,frame};
      },{el,lv});
      const {frame,...record}=r;
      assert(r.hits>0 && r.maxShots>0,JSON.stringify(record));
      assert(r.maxBatch>0,JSON.stringify(record));
      if(el!=='fire'||lv>2)assert.deepEqual(r.variant,[el,lv,Math.floor((lv-1)/2)]);
      if(frame)await fs.writeFile(path.join(out,el+'.png'),Buffer.from(frame,'base64'));
      results.push(record);
    }
    assert.deepEqual(errors,[]);
    for(const aux of ['fire','wind','thunder','water','wood','earth'])assert(results.some(r=>r.aux===aux && r.subTriggers>0));
    await fs.writeFile(path.join(out,'checks.json'),JSON.stringify({results,errors},null,2)+'\n');
    console.log('Verified '+results.length+' element × level combinations, 6 auxiliary triggers and 6 live captures.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
