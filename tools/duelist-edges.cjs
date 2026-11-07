const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.join(__dirname,'../evidence/duelist');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const root=process.env.GAME_ORIGIN||'http://127.0.0.1:8852';
  const game=()=>page.goto(root+'/index.html?duelist=1&debug=1');
  const pick=id=>page.click('[data-loadout="'+id+'"]');
  const gain=async()=>{await page.evaluate(()=>__debug.addXp(__G.xpNext));await page.waitForSelector('[data-loadout="learn-fire"]');};
  const equip=async(type,route,index)=>{
    await gain();await pick('learn-'+type);await pick(route);if(index!==undefined)await pick('slot-'+index);
    await page.waitForFunction(()=>__getRunState().phase==='combat');
  };
  const load=()=>page.evaluate(()=>__duel().loadout);
  const probe=()=>page.evaluate(()=>{
    const e=__debug.spawnEnemy('en_boar',__P.pos.clone().set(__P.pos.x+2,0,__P.pos.z),'fire');
    e.hp=e.maxHp=4000;e.speed=0;e.damage=0;return e.id;
  });
  const mains=[];
  for(const el of ['wind','thunder','water','wood','earth','fire']){
    await game();await page.waitForFunction(()=>document.activeElement?.dataset.school==='fire');
    await page.click('[data-school="'+el+'"]');await probe();
    await page.keyboard.press('x');await page.waitForFunction(()=>__duel().casts>0);
    const m=await page.evaluate(()=>({main:__P.mainEl,form:__debug.spellStats().formId}));
    assert.equal(m.main,el);mains.push(m);
  }
  await game();await page.waitForFunction(()=>window.__charRig?.model);
  const model=await page.evaluate(async()=>{
    const T=await import('/three.module.js'),rig=__charRig,c=__camera;
    const names=[];rig.animationRoot.traverse(n=>names.push(n.name));
    const pos=__P.pos.clone();c.position.copy(pos).add(new T.Vector3(2.6,2.3,3));c.lookAt(pos.x,1.05,pos.z);
    __renderer.render(__scene,c);return {names,rogue:performance.getEntriesByType('resource').some(r=>r.name.endsWith('/Rogue.glb')),png:__renderer.domElement.toDataURL().split(',')[1]};
  });
  assert(model.rogue&&model.names.includes('Duelist_Sword')&&!model.names.some(n=>/Knight|Helmet|Shield/.test(n)));
  await fs.writeFile(path.join(out,'light-outfit.png'),Buffer.from(model.png,'base64'));
  await page.click('[data-school="fire"]');
  for(const [e,r] of [['thunder','sword'],['fire','spell'],['fire','spell'],['water','sword']])await equip(e,r);
  await gain();await pick('up-1');
  let state=await load();assert.equal(state.slots[1].rank,2);
  await equip('wood','spell',1);
  state=await load();assert.equal(state.bag.length,5);assert.deepEqual(state.slots.map(s=>s.type),['thunder','wood','fire','water']);
  await page.keyboard.press('Escape');await page.click('#manageDuelLoadout');await pick('slot-1');
  await pick('bag-2');await pick('sword');await pick('slot-2');await pick('rebind');await pick('slot-3');await pick('remove');
  await pick('slot-3');await pick('bag-4');await pick('spell');
  state=await load();assert.deepEqual(state.slots.map(s=>[s.type,s.rank,s.route]),[['thunder',1,'sword'],['fire',2,'sword'],['fire',1,'sword'],['water',1,'spell']]);
  await page.screenshot({path:path.join(out,'loadout.png')});await pick('back');await page.click('#runResume');
  await probe();await page.keyboard.down('z');await page.waitForFunction(()=>__duel().loadout.tally.sword.fire>0);
  await page.keyboard.up('z');const before=await load();assert(!before.tally.spell.water);
  await page.keyboard.press('x');await page.waitForFunction(()=>__duel().loadout.tally.spell.water>0);
  const after=await load();assert(after.tally.sword.thunder>0);
  // Controlled deadline and fatal hit isolate both losing paths.
  await page.evaluate(()=>{__G.time=180;__debug.step(1/60);});assert.equal(await page.locator('#overTitle').innerText(),'试炼时间已到');
  await game();await page.click('[data-school="wind"]');await page.evaluate(()=>{__P.iframe=0;__debug.damagePlayer(200);__debug.step(1/60);});
  assert.equal(await page.locator('#overTitle').innerText(),'被击败');
  await page.goto(root+'/index.html?kaykit=1&meadow=1');await page.waitForFunction(()=>window.__sample && __P.stats.shots>0);
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'edge-cases.json'),JSON.stringify({mains,lightOutfit:true,after,timeout:true,defeat:true,classic:true,errors},null,2));
  console.log('Six mains, light outfit, stacking, rank-up, replacement, bag re-equip, rebind and route-specific hits passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
