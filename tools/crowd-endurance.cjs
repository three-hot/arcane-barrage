const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.resolve(__dirname,'../evidence/kaykit-performance');
(async()=>{
 const headless=process.argv.includes('--headless');
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion']});
 try{
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1}),errors=[],results=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto('http://127.0.0.1:8851/index.html?kaykit=1&crowd=100&debug=1');
 await page.waitForFunction(()=>window.__sample?.snapshot().crowdInstances===100,{timeout:60000});
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:true});
 await page.click('#btnSound');await page.mouse.click(940,330);
 const selected=process.argv.find(x=>x.startsWith('--trial='))?.split('=')[1];
 const trials=[{name:'empty-control',count:0,seconds:8},{name:'100-stationary',count:100,seconds:60},{name:'100-moving-and-dashing',count:100,seconds:60}].filter(t=>!selected||(selected==='moving'?t.name.includes('moving'):t.name==='100-stationary'));
 for(const trial of trials){
  await page.bringToFront();
  const measurement=page.evaluate(async trial=>{
    const before={time:__G.time,shots:__P.stats.shots};
    const measured=await __sample.measure(trial.count,trial.seconds,'auto');
    return {...measured,name:trial.name,simulationTime:__G.time,shots:__P.stats.shots,playerPosition:{x:__P.pos.x,z:__P.pos.z},hp:__P.hp,before};
  },trial);
  if(trial.name.includes('moving')){
    await page.waitForTimeout(3200);
    const keys=['KeyD','KeyS','KeyA','KeyW'];
    for(let i=0;i<48;i++){
      const key=keys[i%4];await page.keyboard.down(key);if(i%3===0)await page.keyboard.press('Space');
      await page.waitForTimeout(1100);await page.keyboard.up(key);
    }
  }
  const result=await measurement;
  result.activePlayVerified=result.snapshot.phase==='combat'&&result.simulationTime>=trial.seconds+2.5;
  result.targetMet=result.activePlayVerified&&result.fps>=59&&result.frameMsP95<=20&&result.over33msPercent<1&&result.worstSecondFPS>=55;
  const filename=selected?`endurance-${selected}-confirmation.json`:headless?'endurance-headless.json':'endurance.json';
  results.push(result);await fs.writeFile(path.join(out,filename),JSON.stringify({context:{headless,nativeOcclusionDisabled:true,focusEmulation:true,frameRateLimitDisabled:false},results,errors},null,2));
  assert.equal(result.actualCountMin,trial.count);assert.equal(result.actualCountMax,trial.count);assert.equal(result.drawnInstancesMin,trial.count);assert.equal(result.drawnInstancesMax,trial.count);
  assert(result.activePlayVerified,'Simulation must advance in real time; background throttling is not a valid active-play test');
  if(trial.count)assert(result.trianglesMin>=5934*trial.count,'Full monster geometry must actually be drawn');
  console.log(JSON.stringify({name:trial.name,fps:+result.fps.toFixed(2),p95:+result.frameMsP95.toFixed(2),p99:+result.frameMsP99.toFixed(2),worstSecondFPS:result.worstSecondFPS,longFramePercent:+result.over33msPercent.toFixed(3),calls:result.drawCallsMax,workMs:+result.workMsMean.toFixed(2),drawnInstancesMin:result.drawnInstancesMin,trianglesMin:result.trianglesMin,hp:result.hp}));
 }
 await page.screenshot({path:path.join(out,'100-monsters-final.png')});
 assert.equal(errors.length,0,JSON.stringify(errors));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
