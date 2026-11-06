const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path');
const out=path.resolve(__dirname,'../evidence/kaykit-sample');
(async()=>{
 const headed=process.argv.includes('--headed');
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:!headed,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
 const results=[],errors=[];
 const auto=process.argv.includes('--auto');
 for(const mode of process.argv.includes('--kaykit-only')?['kaykit']:['original','kaykit']){
  const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1}),page=await context.newPage();
  page.on('pageerror',e=>errors.push({mode,message:e.message}));
  page.on('console',m=>{if(m.type()==='error')errors.push({mode,message:m.text()});});
  await page.goto(`http://127.0.0.1:8850/index.html?${mode==='kaykit'?'kaykit=1':'sample=1'}`);
  await page.waitForFunction(()=>window.__sample&&window.__charRig?.model,{timeout:60000});
  for(const count of [30,60,100,150]){
   const result=await page.evaluate(async({count,quality})=>await __sample.measure(count,10,quality),{count,quality:auto?'auto':'high'});
   if(result.actualCountMin!==count||result.actualCountMax!==count)throw Error('Crowd count drift');
   if(mode==='kaykit'&&result.snapshot.loadedEnemyModels!==count)throw Error('Model missing');
   results.push(result);await fs.writeFile(path.join(out,headed?'benchmark-desktop.json':auto?'benchmark-auto.json':process.argv.includes('--kaykit-only')?'benchmark-optimized.json':'benchmark.json'),JSON.stringify({results,errors},null,2));
   console.log(JSON.stringify({mode,count,fps:+result.fps.toFixed(1),p95:+result.frameMsP95.toFixed(1),over50msPercent:+result.over50msPercent.toFixed(1),calls:result.drawCallsMax,renderer:result.environment.renderer}));
   if(count===100)await page.screenshot({path:path.join(out,`${mode}-100.png`)});
  }
  await context.close();
 }
 await browser.close();if(errors.length)throw Error(JSON.stringify(errors));
})().catch(e=>{console.error(e);process.exit(1)});
