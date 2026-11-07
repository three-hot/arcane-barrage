const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.join(__dirname,'../evidence/duelist');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto((process.env.GAME_ORIGIN||'http://127.0.0.1:8850')+'/index.html?duelist=1&debug=1');
    const start=async()=>{await page.waitForFunction(()=>document.activeElement?.dataset.school==='fire');await page.keyboard.press('Enter');};
    const read=()=>page.evaluate(()=>({...__duel(),time:__G.time,hp:__P.hp,phase:__getRunState().phase,kills:__P.stats.kills}));
    const select=async id=>{
      for(let i=0;i<16;i++){
        if(await page.evaluate(id=>document.activeElement?.dataset.skill===id,id)){await page.keyboard.press('Enter');return;}
        await page.keyboard.press('ArrowRight');
      }
      throw Error('Missing keyboard choice '+id);
    };
    await start();await page.waitForTimeout(400);
    assert.equal((await read()).casts,0);
    const plan=['step','split','weave','heavy','wave','pierce','echo'];
    let bossSeen=false,move=null,last=-1;
    const deadline=Date.now()+240000;
    while(Date.now()<deadline){
      const s=await read();if(s.phase==='over')break;
      if(s.phase==='choices'){
        const next=plan.find(id=>!s.tree.ranks[id])||'step';
        if(s.tree.points&&s.tree.ranks[next]!==2)await select(next);
        if(s.tree.ranks.weave&&!s.tree.ranks.heavy&&s.tree.points)await page.screenshot({path:path.join(out,'skill-tree.png')});
        await select('tree-done');
      }else if(s.phase==='combat'){
        if(s.bossHp!==null&&!bossSeen){bossSeen=true;await page.screenshot({path:path.join(out,'boss.png')});}
        await page.keyboard.up('z');await page.keyboard.down('z');await page.keyboard.press('x');
        const next=['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'][Math.floor(s.time/1.6)%4];
        if(next!==move){if(move)await page.keyboard.up(move);await page.keyboard.down(next);move=next;}
        if(Math.floor(s.time)%5===0)await page.keyboard.press('Space');
        if(Math.floor(s.time/30)!==last){last=Math.floor(s.time/30);console.log('combat',Math.floor(s.time),s.hp,s.kills);}
      }
      await page.waitForTimeout(280);
    }
    await page.keyboard.up('z');if(move)await page.keyboard.up(move);
    const end=await read();console.log(JSON.stringify(end));
    assert.equal(await page.locator('#overTitle').innerText(),'灰烬卫士已败');
    assert(bossSeen&&end.tree.ranks.weave&&end.linkedSwords>0&&end.linkedSpells>0);
    await page.screenshot({path:path.join(out,'victory.png')});
    await page.keyboard.press('Enter');await start();const restart=await read();
    assert.deepEqual(restart.tree,{points:0,ranks:{}});assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(out,'keyboard.json'),JSON.stringify({end,restart,errors},null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
