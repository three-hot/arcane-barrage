const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const url=process.env.GAME_ORIGIN||'http://127.0.0.1:8850';
    await page.goto(url+'/index.html?duelist=1&debug=1');
    await page.waitForFunction(()=>document.activeElement?.id==='duelBegin');await page.keyboard.press('Enter');
    await page.keyboard.down('x');await page.waitForTimeout(1300);await page.keyboard.up('x');
    assert.equal(await page.evaluate(()=>__duel().casts),1,'One X press must cast exactly once');
    await page.evaluate(()=>__debug.addXp(20));await page.waitForSelector('#runChoiceRow [data-offer]:focus');await page.keyboard.press('Enter');
    await page.evaluate(()=>__debug.addXp(__G.xpNext));await page.waitForSelector('[data-blade="return"]:focus');await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>__duel().branch),'return');
    await page.waitForFunction(()=>__getRunState().phase==='combat' && __getRunState().progression.switchLock<=0 && __P.dashCd<=0);
    const beforeDodge=await page.evaluate(()=>__duel().earned);
    await page.keyboard.down('Space');
    const perfect=await page.evaluate(before=>{
      if(__P.dashActive<=0)throw Error('Expected active dash during controlled collision');
      __debug.damagePlayer(8);__debug.damagePlayer(8);return __duel().earned-before;
    },beforeDodge);
    await page.keyboard.up('Space');
    assert.equal(perfect,1,'One dodge through repeated hits may yield only one mark');
    await page.evaluate(()=>{__G.time=180;__debug.step(1/60);});
    assert.equal(await page.locator('#overTitle').innerText(),'试炼时间已到');
    await page.keyboard.press('Enter');await page.waitForFunction(()=>__getRunState().phase==='combat');
    await page.evaluate(()=>{__P.iframe=0;__debug.damagePlayer(200);__debug.step(1/60);});
    assert.equal(await page.locator('#overTitle').innerText(),'被击败');
    await page.keyboard.press('Enter');await page.waitForFunction(()=>__getRunState().phase==='combat');
    await page.goto(url+'/index.html?kaykit=1&meadow=1');
    await page.waitForFunction(()=>window.__sample && __P.stats.shots>0);
    assert.equal(await page.locator('#duelBar').count(),0);
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(__dirname,'../evidence/duelist/edge-cases.json'),JSON.stringify({singleCastPerPress:true,returnBranch:true,perfectMarks:perfect,timeout:true,defeat:true,legacyAutoAttack:true,errors},null,2));
    console.log('Single cast per press, alternate branch, precise dodge, timeout, defeat and classic mode passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
