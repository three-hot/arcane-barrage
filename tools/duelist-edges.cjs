const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.join(__dirname,'../evidence/duelist');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const root=process.env.GAME_ORIGIN||'http://127.0.0.1:8850';
    const start=async()=>{
      await page.goto(root+'/index.html?duelist=1&debug=1');
      await page.waitForFunction(()=>document.activeElement?.dataset.school==='fire');
      await page.keyboard.press('Enter');
      await page.waitForFunction(()=>__getRunState().phase==='combat');
    };
    const choose=id=>page.locator('[data-skill="'+id+'"]').press('Enter');
    const read=()=>page.evaluate(()=>__duel());
    const points=async amount=>{
      await page.evaluate(n=>__debug.addXp(n),amount);
      await page.waitForSelector('[data-skill="step"]');
    };
    const dummy=async distance=>page.evaluate(d=>{
      for(const foe of __enemies)if(foe.alive)foe.pos.set(-27,0,-23);
      const foe=__debug.spawnEnemy('en_boar',__P.pos.clone().set(d,0,0),'fire');
      foe.hp=foe.maxHp=1e6;foe.damage=0;foe.speed=0;foe.attackT=100;
    },distance);
    await start();
    await points(20);
    await choose('heavy');
    assert.deepEqual((await read()).tree,{points:1,ranks:{}});
    await choose('tree-done');
    await page.keyboard.press('Escape');
    await page.locator('#openDuelSkillTree').press('Enter');
    assert.equal((await read()).tree.points,1);
    await choose('step');
    await choose('weave');
    assert.deepEqual((await read()).tree,{points:0,ranks:{step:1}});
    await choose('tree-done');
    await page.locator('#runResume').press('Enter');
    await points(170);
    await choose('heavy');await choose('wave');await choose('step');
    await choose('step');
    const meleeTree=(await read()).tree;
    assert.deepEqual(meleeTree.ranks,{step:2,heavy:1,wave:1});
    await choose('tree-done');await dummy(5.7);
    await page.keyboard.down('z');
    await page.waitForFunction(()=>__duel().steps>0&&__duel().heavySlashes>0&&__duel().waves>0);
    await page.keyboard.up('z');const melee=await read();
    assert.equal(melee.casts,0);
    await start();await points(120);
    await choose('split');await choose('pierce');await choose('echo');await choose('tree-done');
    await dummy(11);
    await page.keyboard.press('x');
    await page.waitForFunction(()=>__projectiles.filter(p=>p.origin==='main'&&p.pierce>=1).length>=3);
    const projectiles=await page.evaluate(()=>__projectiles.filter(p=>p.origin==='main').length);
    for(let i=0;i<2;i++){await page.waitForTimeout(520);await page.keyboard.press('x');}
    await page.waitForFunction(()=>__duel().echoes>0);
    const ranged=await read();assert.equal(ranged.swings,0);
    await start();await points(120);
    await choose('step');await choose('split');await choose('weave');
    await page.screenshot({path:path.join(out,'skill-tree.png')});
    await choose('tree-done');await dummy(2.4);
    await page.keyboard.press('z');await page.waitForFunction(()=>__duel().swings>0);
    await page.keyboard.press('x');
    await page.waitForFunction(()=>__duel().linkedSpells>0&&document.querySelector('[data-marks]').textContent.includes('下次剑击'));
    await page.keyboard.down('z');await page.waitForFunction(()=>__duel().linkedSwords>0);await page.keyboard.up('z');
    const mixed=await read();
    await page.goto(root+'/index.html?kaykit=1&meadow=1');
    await page.waitForFunction(()=>window.__sample&&__P.stats.shots>0);
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(out,'edge-cases.json'),JSON.stringify({
      prerequisiteBlocked:true,reservedPoint:true,rankCap:true,melee,projectiles,ranged,mixed,classic:true,errors
    },null,2));
    console.log('Prerequisites, stored points, ranks and three distinct combat builds verified.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
