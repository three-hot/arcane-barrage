const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.join(__dirname,'../evidence/duelist');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
    await page.goto((process.env.GAME_ORIGIN||'http://127.0.0.1:8852')+'/index.html?duelist=1&debug=1');
    const start=async()=>{await page.waitForFunction(()=>document.activeElement?.dataset.school==='fire');await page.keyboard.press('Enter');};
    const read=()=>page.evaluate(()=>({...__duel(),time:__G.time,hp:__P.hp,phase:__getRunState().phase,main:__P.mainEl,kills:__P.stats.kills}));
    const select=async id=>{
      for(let i=0;i<24;i++){
        if(await page.evaluate(id=>document.activeElement?.dataset.loadout===id,id)){await page.keyboard.press('Enter');return;}
        await page.keyboard.press('ArrowRight');
      }
      throw Error('Missing keyboard choice '+id);
    };
    await start();await page.waitForTimeout(600);
    assert.equal((await read()).casts,0);
    await page.keyboard.down('z');await page.waitForFunction(()=>__duel().swings>=2);
    await page.keyboard.up('z');await page.keyboard.press('Space');await page.waitForTimeout(200);
    await page.keyboard.press('x');await page.waitForFunction(()=>__duel().casts>0);
    const first=await read();assert(first.retreats>0);
    let bossSeen=false,move=null,last=-1;
    const deadline=Date.now()+255000;
    while(Date.now()<deadline){
      const s=await read();if(s.phase==='over')break;
      if(s.phase==='choices'){
        const items=s.loadout.slots.filter(Boolean);
        const build=[['thunder','sword'],['fire','spell'],['water','sword'],['fire','spell']];
        if(items.length<4){
          const [type,route]=build[items.length];await select('learn-'+type);await select(route);
          if(items.length===3)await page.screenshot({path:path.join(out,'combat.png')});
        }else await select('up-'+items.findIndex(x=>x.rank<5));
      }else if(s.phase==='combat'){
        if(s.bossHp!==null&&!bossSeen){bossSeen=true;await page.screenshot({path:path.join(out,'boss.png')});}
        await page.keyboard.up('z');await page.keyboard.down('z');await page.keyboard.press('x');
        const next=['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'][Math.floor(s.time/1.6)%4];
        if(next!==move){if(move)await page.keyboard.up(move);await page.keyboard.down(next);move=next;}
        if(Math.floor(s.time)%5===0)await page.keyboard.press('Space');
        if(Math.floor(s.time/30)!==last){last=Math.floor(s.time/30);console.log('combat',Math.floor(s.time),s.hp,s.kills);}
      }
      await page.waitForTimeout(300);
    }
    await page.keyboard.up('z');if(move)await page.keyboard.up(move);
    const end=await read();console.log(JSON.stringify(end));
    assert.equal(await page.locator('#overTitle').innerText(),'灰烬卫士已败');
    assert(bossSeen&&end.loadout.slots.filter(Boolean).length===4&&end.loadout.tally.sword.thunder>0&&end.loadout.tally.spell.fire>0);
    await page.screenshot({path:path.join(out,'victory.png')});
    await page.keyboard.press('Enter');await start();const restart=await read();
    assert.deepEqual(restart.loadout.slots,[null,null,null,null]);assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(out,'keyboard.json'),JSON.stringify({first,end,restart,errors},null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
