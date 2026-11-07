const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
  const page=await browser.newPage(),results=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto((process.env.GAME_ORIGIN||'http://127.0.0.1:8852')+'/index.html?duelist=1&debug=1');
  await page.click('[data-school="fire"]');
  const gear=async(type,route)=>{
    await page.evaluate(()=>__debug.addXp(__G.xpNext));
    await page.locator('[data-loadout="learn-'+type+'"]').press('Enter');
    await page.locator('[data-loadout="'+route+'"]').press('Enter');
  };
  const setup=()=>page.evaluate(()=>{
    __debug.startRun(); for(const e of __enemies.slice())if(e.alive)__debug.killEnemy(e);
    const e=__debug.spawnEnemy('en_boar',__P.pos.clone().set(1.8,0,0),'fire');
    e.hp=e.maxHp=1e6;e.speed=0;e.damage=0;e.attackT=99;e.spawned=0;window.targetId=e.id;
  });
  const report=()=>page.evaluate(()=>{
    const e=__enemies.find(e=>e.id===targetId);
    return {hp:e.hp,burn:e.burn?.length||0,shield:__P.shield,
      stunned:e.controls.some(c=>c.kind==='stun'),zones:__debug.getZones().map(z=>z.el),
      fragments:__projectiles.filter(p=>p.origin==='sub'&&p.el==='wind').length,loadout:__duel().loadout};
  });
  const sword=async()=>{await page.keyboard.down('z');await page.waitForTimeout(125);await page.keyboard.up('z');};
  async function spell(){
    // Use the production launch, movement and collision code without frame-timing ambiguity.
    await page.evaluate(()=>{__P.facing=Math.PI/2;__debug.fireProjectile();for(let i=0;i<5;i++)__debug.updateProjectiles(1/60);});
  }
  for(const el of ['fire','wind','thunder','water','wood','earth','edge','burst']){
    console.log('Testing',el);await setup();await gear(el,'sword');await gear(el,'spell');
    await sword();let s=await report();assert(s.loadout.tally.sword[el]>0 && !s.loadout.tally.spell[el],el);
    await spell();s=await report();assert(s.loadout.tally.spell[el]>0,el+' spell');
    if(el==='fire')assert(s.burn>0);
    if(el==='thunder')assert(s.stunned);
    if(el==='water')assert(s.shield>0);
    if(el==='wood'||el==='earth')assert(s.zones.includes(el));
    if(el==='wind'||el==='edge')assert(s.fragments>0);
    results.push({el,sword:s.loadout.tally.sword[el],spell:s.loadout.tally.spell[el]});
  }
  await setup();await gear('fire','sword');await gear('ignite','spell');await sword();
  assert((await report()).burn>0);await spell();
  const ignited=await report();assert(ignited.loadout.tally.spell.ignite>0&&ignited.burn===0);
  await setup();await gear('seal','sword');await page.keyboard.down('z');
  await page.waitForFunction(()=>__duel().loadout.marks.spell>0);await page.keyboard.up('z');
  await page.keyboard.press('x');await page.waitForFunction(()=>__duel().empowered>0);
  await setup();await gear('seal','spell');await spell();await spell();
  assert((await report()).loadout.marks.sword>0);await sword();
  assert.equal((await report()).loadout.marks.sword,0);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(__dirname,'../evidence/duelist/affix-triggers.json'),JSON.stringify({results,ignite:true,bothSealDirections:true,errors},null,2));
  console.log('Confirmed eight routed effects, burn detonation and both sword-seal directions.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
