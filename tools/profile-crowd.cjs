const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path');
const out=path.resolve(__dirname,'../evidence/kaykit-performance');
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
 try{
 const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1}),page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(process.env.GAME_URL||'http://127.0.0.1:8851/index.html?kaykit=1&crowd=100&debug=1');
 await page.waitForFunction(()=>window.__sample?.snapshot().loadedEnemyModels===100,{timeout:60000});
 const count=Number(process.env.CROWD_COUNT??100);
 const result=await page.evaluate(count=>__sample.measure(count,8,'auto'),count);
 const cdp=await context.newCDPSession(page);await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:1000});await cdp.send('Profiler.start');
 await page.waitForTimeout(6000);const {profile}=await cdp.send('Profiler.stop');
 const nodes=new Map(profile.nodes.map(n=>[n.id,n])),self=new Map();
 for(let i=0;i<profile.samples.length;i++){const n=nodes.get(profile.samples[i]), key=`${n.callFrame.functionName||'(anonymous)'} @ ${n.callFrame.url?.split('/').at(-1)||'native'}:${n.callFrame.lineNumber+1}`;self.set(key,(self.get(key)||0)+(profile.timeDeltas?.[i]||1000));}
 const top=[...self].sort((a,b)=>b[1]-a[1]).slice(0,24).map(([name,us])=>({name,ms:+(us/1000).toFixed(1)}));
 const label=process.env.PROFILE_LABEL||'baseline';
 await fs.writeFile(path.join(out,`${label}.cpuprofile`),JSON.stringify(profile));await fs.writeFile(path.join(out,`${label}.json`),JSON.stringify({result,top,errors},null,2));
 await page.screenshot({path:path.join(out,`${label}.png`)});
 console.log(JSON.stringify({label,fps:result.fps,p95:result.frameMsP95,workMs:result.workMsMean,calls:result.drawCallsMax,top,errors}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
