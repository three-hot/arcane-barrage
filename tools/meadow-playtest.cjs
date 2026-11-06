const {chromium} = require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const out = path.join(__dirname,'../evidence/meadow-fire');
(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    const root = process.env.GAME_ORIGIN || 'http://127.0.0.1:8850';
    await page.goto(root+'/index.html?kaykit=1&meadow=1&crowd=30&debug=1');
    await page.waitForFunction(()=>window.__sample?.snapshot().meadow?.hits>0);
    assert.equal(await page.locator('#kaykitPanel strong').textContent(),'魔法草地 · 火系试玩');
    const initial = await page.evaluate(()=>__sample.snapshot());
    assert.equal(initial.crowdInstances,30);
    assert.equal(initial.meadow.forestBatches,5);
    await page.locator('#kaykitPanel summary').click();
    await page.click('[data-crowd="normal"]');
    await page.waitForFunction(()=>__sample.snapshot().stressCount===null && __P.stats.kills>0);
    await page.keyboard.down('KeyA'); await page.waitForTimeout(650); await page.keyboard.up('KeyA');
    const distance=await page.evaluate(()=>Math.hypot(__P.pos.x,__P.pos.z));
    assert(distance>1);
    await page.keyboard.press('Space');
    assert(await page.evaluate(()=>__P.dashCd>0));
    await page.click('#btnPause');assert.equal(await page.evaluate(()=>__getRunState().phase),'pause');
    await page.click('#runResume');
    const normal=await page.evaluate(()=>({state:__sample.snapshot(),kills:__P.stats.kills}));
    assert.equal(normal.state.phase,'combat');
    // Read the WebGL canvas just after an actual rendered fireball has left the caster.
    const action = await page.evaluate(() => new Promise((resolve,reject) => {
      const started=performance.now();
      function capture() {
        if (performance.now()-started>12000) return reject(Error('No fireball crossed the clearing'));
        const shot=__projectiles.find(p=>p.el==='fire' && p.alive && p.pos.distanceTo(__P.pos)>3);
        if (!shot) return requestAnimationFrame(capture);
        const ndc=shot.pos.clone().project(__camera);
        if (Math.abs(ndc.x)>0.83 || Math.abs(ndc.y)>0.8) return requestAnimationFrame(capture);
        __renderer.render(__scene,__camera);
        resolve(__renderer.domElement.toDataURL('image/png').split(',')[1]);
      }
      requestAnimationFrame(capture);
    }));
    await fs.writeFile(path.join(out,'play.png'),Buffer.from(action,'base64'));
    const switchAreas=await page.evaluate(()=>{
      const next=__debug.getWaves().findIndex(w=>w.area===2)+1;
      __debug.startWave(next);
      const other=__sample.snapshot().meadow.forestBatches;
      __debug.startRun();
      return [other,__sample.snapshot().meadow.forestBatches];
    });
    assert.deepEqual(switchAreas,[0,5]);
    await page.click('[data-crowd="100"]');
    await page.waitForFunction(()=>__sample.snapshot().crowdInstances===100 && __sample.snapshot().meadow.hits>0);
    const repeat=await page.evaluate(()=>__sample.snapshot());
    await page.goto(root+'/index.html');
    await page.waitForSelector('#prologueBegin');
    const ordinary=await page.evaluate(()=>({samplePanel:!!document.querySelector('#kaykitPanel'),
      meadowFetches:performance.getEntriesByType('resource').filter(r=>r.name.includes('/assets/meadow/')).length}));
    assert.deepEqual(ordinary,{samplePanel:false,meadowFetches:0});
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(out,'playtest.json'),JSON.stringify({initial,normal,distance,switchAreas,repeat,ordinary,errors},null,2));
    console.log(JSON.stringify({passed:true,distance,kills:normal.kills,switchAreas,ordinary}));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
