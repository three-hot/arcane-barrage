const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const path=require('node:path'),fs=require('node:fs/promises'),assert=require('node:assert/strict');
const out=path.join(__dirname,'../evidence/shore');
(async()=>{
  await fs.mkdir(out,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    await page.goto((process.env.GAME_ORIGIN||'http://127.0.0.1:8850')+'/index.html?kaykit=1&meadow=1&debug=1');
    await page.waitForFunction(()=>window.__sample?.snapshot().meadow?.hits>0,null,{timeout:45000});
    assert.equal(await page.locator('#kaykitPanel').getAttribute('open'),null);
    await page.screenshot({path:path.join(out,'clearing.png')});
    await page.click('#btnPause');await page.waitForSelector('#runPause:not(.hidden)');
    await page.screenshot({path:path.join(out,'pause.png')});await page.click('#runResume');
    await page.click('#kaykitPanel summary');await page.click('[data-crowd="30"]');await page.click('#kaykitPanel summary');
    await page.waitForFunction(()=>__sample.snapshot().crowdInstances===30);
    const results=[];
    for(const [key,x,z] of [['KeyW',0,-1],['KeyS',0,1],['KeyA',-1,0],['KeyD',1,0]]) {
      await page.evaluate(([x,z])=>{__P.pos.set(x*22,0,z*20);__P.vel.set(0,0,0);},[x,z]);
      await page.waitForTimeout(700);
      await page.keyboard.down(key);await page.waitForTimeout(2400);await page.keyboard.press('Space');
      await page.waitForTimeout(370);await page.keyboard.up(key);
      const result=await page.evaluate(async()=>{
        const {shoreScale}=await import('/js/shore.js');
        const {x,z}=__P.pos, d=Math.hypot(x,z);
        const edge=shoreScale(x/d*80,z/d*80)*80;
        return {x,z,distanceToRim:edge-d,inside:shoreScale(x,z)===1,phase:__getRunState().phase};
      });
      results.push(result);
      if(key==='KeyS')await page.screenshot({path:path.join(out,'bank.png')});
    }
    assert(results.every(r=>r.inside&&r.distanceToRim>0&&r.distanceToRim<1.5),JSON.stringify(results));
    const transition=await page.evaluate(()=>{
      const next=__debug.getWaves().findIndex(w=>w.area===2)+1;
      __debug.startWave(next);const nextLake=!!__scene.getObjectByName('Lake');
      __debug.startRun();return [nextLake,!!__scene.getObjectByName('Lake'),__sample.snapshot().meadow.forestBatches];
    });assert.deepEqual(transition,[false,true,5]);
    await page.setViewportSize({width:440,height:750});await page.waitForTimeout(150);
    const left=await page.locator('.top-left').boundingBox(),right=await page.locator('.top-right').boundingBox();
    assert(left.x+left.width<right.x);
    await page.goto((process.env.GAME_ORIGIN||'http://127.0.0.1:8850')+'/index.html');
    await page.waitForSelector('#prologueSkip');
    await page.click('#prologueSkip');
    assert.equal(await page.locator('#mainRow .pick').count(),6);
    await page.locator('#mainRow .pick').first().click();
    await page.waitForFunction(()=>__getRunState().phase==='combat');
    assert.deepEqual(errors,[]);await fs.writeFile(path.join(out,'playtest.json'),JSON.stringify({results,transition,errors},null,2));
    console.log(JSON.stringify({results,transition,errors}));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
