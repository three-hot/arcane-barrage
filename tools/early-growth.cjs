const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const path=require('node:path'),fs=require('node:fs/promises'),assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto((process.env.GAME_ORIGIN||'http://127.0.0.1:8850')+'/index.html?kaykit=1&meadow=1&debug=1');
    const read=()=>page.evaluate(()=>({
      kills:__P.stats.kills, xp:__G.xp, lv:__G.lv, main:__getRunState().progression.mainLevel, time:__G.time,
      area:__G.area, sub:__P.subEl, triggers:__debug.getCombatRuntime().subTriggers,
      pos:[__P.pos.x,__P.pos.z], phase:__getRunState().phase, form:__debug.spellStats().formId
    }));
    await page.waitForFunction(()=>window.__sample?.snapshot().phase==='combat');
    const initial=await read();
    assert.equal(initial.lv,1);
    await page.waitForFunction(()=>__G.xp>0 && __G.lv===1,null,{timeout:60000});
    const firstKill=await read();
    await page.waitForSelector('[data-offer="se_water"]',{timeout:60000});
    assert.equal(await page.locator('[data-offer]').count(),6);
    const firstLevel=await read();
    assert.equal(firstLevel.main,2);assert.equal(firstLevel.lv,2);assert.equal(firstLevel.area,1);
    assert(firstKill.kills>0 && firstKill.xp>0); // No movement input; enemy knockback can move the player.
    await page.click('[data-offer="se_water"]');
    await page.waitForFunction(()=>__P.subEl==='water' && __debug.getCombatRuntime().subTriggers>0);
    const equipped=await read();
    // Advance the remaining XP threshold explicitly to isolate the next form from survival RNG.
    await page.evaluate(()=>__debug.addXp(__G.xpNext + Math.round(30*Math.pow(1.24,2))));
    for (;;) {
      await page.waitForSelector('#runChoiceRow button:visible',{timeout:60000});
      const choice=page.locator('#runChoiceRow button:visible').first();
      const specialized=await choice.getAttribute('data-specialization');
      await choice.click();
      if (specialized) break;
    }
    await page.waitForFunction(()=>__getRunState().progression.specialization!==null);
    const third=await read();
    assert.equal(third.form,'fire-twin');assert.equal(third.area,1);assert.deepEqual(errors,[]);
    await page.evaluate(()=>__sample.choose(null));
    const remoteAward=await page.evaluate(()=>{
      const enemy=__debug.spawnEnemy('en_boar',__P.pos.clone().addScalar(12),'fire');
      const before=__G.xp; __debug.killEnemy(enemy); const after=__G.xp; __debug.killEnemy(enemy);
      return {before,after,again:__G.xp,value:enemy.cfg.xp};
    });
    assert.equal(remoteAward.after-remoteAward.before,remoteAward.value);
    assert.equal(remoteAward.again,remoteAward.after);
    const report={initial,firstKill,firstLevel,equipped,third,remoteAward,laterMilestone:'controlled XP grant after natural first level and auxiliary proc',errors};
    const out=path.join(__dirname,'../evidence/early-growth');
    await fs.mkdir(out,{recursive:true});
    await fs.writeFile(path.join(out,'normal-combat.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
