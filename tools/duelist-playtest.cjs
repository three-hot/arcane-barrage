const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.join(__dirname,'../evidence/duelist');
(async()=>{
  await fs.mkdir(out,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.message);});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    const read=()=>page.evaluate(()=>({...__duel(),time:__G.time,hp:__P.hp,phase:__getRunState().phase,sub:__P.subEl,
      knight:!!__charRig.animationRoot?.getObjectByName('1H_Sword'),kills:__P.stats.kills,pos:[__P.pos.x,__P.pos.z]}));
    await page.goto((process.env.GAME_ORIGIN||'http://127.0.0.1:8850')+'/index.html?duelist=1&debug=1');
    await page.waitForFunction(()=>document.activeElement?.id==='duelBegin',null,{timeout:30000});
    await page.keyboard.press('Enter');await page.waitForTimeout(600);
    const idle=await read();assert(idle.knight && idle.casts===0 && idle.swings===0 && idle.phase==='combat',JSON.stringify(idle));
    await page.keyboard.down('z');await page.waitForFunction(()=>__duel().marks>0,null,{timeout:5000});
    await page.keyboard.up('z');await page.keyboard.press('Space');await page.waitForTimeout(200);
    const backstep=await read();assert(backstep.retreats>0);
    await page.keyboard.down('x');await page.waitForFunction(()=>__duel().empowered>0);
    await page.keyboard.up('x');
    await page.keyboard.press('Escape');const paused=await read();assert.equal(paused.phase,'pause');
    await page.keyboard.press('Enter');await page.screenshot({path:path.join(out,'combat.png')});
    let bossSeen=false, move=null, sections=new Set();const started=Date.now();
    while(Date.now()-started<245000){
      const s=await read();if(s.phase==='over')break;
      if(s.phase==='choices'){
        const branch=await page.locator('[data-blade]:visible').count();
        if(branch)await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
      }else if(s.phase==='combat'){
        if(s.bossHp!==null&&!bossSeen){bossSeen=true;await page.screenshot({path:path.join(out,'boss.png')});}
        // Refresh held actions after a paused choice clears the input state.
        for(const k of ['z','x']){await page.keyboard.up(k);await page.keyboard.down(k);}
        const step=Math.floor(s.time/1.6)%4,next=['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'][step];
        if(move!==next){if(move)await page.keyboard.up(move);await page.keyboard.down(next);move=next;}
        if(Math.floor(s.time)%5===0)await page.keyboard.press('Space');
        if(!sections.has(Math.floor(s.time/30))){sections.add(Math.floor(s.time/30));console.log('combat',Math.floor(s.time),s.hp,s.kills,s.branch);}
      }
      await page.waitForTimeout(350);
    }
    for(const k of ['z','x',move].filter(Boolean))await page.keyboard.up(k);
    const end=await read(),title=await page.locator('#overTitle').innerText();
    console.log(JSON.stringify({end,title,errors}));
    assert.equal(title,'灰烬卫士已败');assert(end.sub && end.branch && bossSeen && end.empowered>0);
    await page.screenshot({path:path.join(out,'victory.png')});
    await page.keyboard.press('Enter');await page.waitForFunction(()=>__getRunState().phase==='combat'&&__G.time<3);
    const restart=await read();assert.equal(restart.marks,0);assert.equal(restart.branch,null);assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(out,'keyboard.json'),JSON.stringify({idle,backstep,paused,end,title,restart,errors},null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
