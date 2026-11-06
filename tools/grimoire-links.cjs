const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage(),errors=[],results=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    const root=process.env.GAME_ORIGIN||'http://127.0.0.1:8850';
    for(const [index,id] of ['fire','wind','thunder','water','wood','earth'].entries()){
      await page.goto(root+'/grimoire/index.html');
      await page.click('[data-school="'+id+'"]');
      const level=index===0?7:index+1;
      await page.selectOption('#rank',String(level));
      await page.waitForFunction(id=>{
        const img=document.querySelector('#plate');return img.src.endsWith('/'+id+'.png')&&img.complete&&img.naturalWidth===1440;
      },id);
      assert((await page.locator('#save').getAttribute('href')).endsWith(id+'.png'));
      await page.click('#play');await page.waitForFunction(()=>window.__sample?.snapshot().crowdInstances===30 && __P.stats.shots>=2);
      const r=await page.evaluate(()=>({element:__P.mainEl,level:__getRunState().progression.mainLevel,phase:__getRunState().phase}));
      assert.deepEqual(r,{element:id,level,phase:'combat'});results.push(r);
    }
    await page.click('#kaykitPanel summary');await page.click('[data-crowd="normal"]');
    await page.waitForFunction(()=>__sample.snapshot().stressCount===null && __getRunState().progression.mainLevel===1);
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(__dirname,'../evidence/spell-gallery/links.json'),JSON.stringify({results,errors},null,2));
    console.log('Verified six images, six playable gallery links and return to normal combat.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
