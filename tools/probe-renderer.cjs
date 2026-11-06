const {chromium}=require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
 try{
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
 await page.goto('http://127.0.0.1:8851/index.html?kaykit=1&crowd=100&debug=1');
 await page.waitForFunction(()=>__sample?.snapshot().loadedEnemyModels===100,{timeout:60000});
 const results=[];
 for(const mode of ['empty','full','crowd-hidden','render-disabled']){
  const result=await page.evaluate(async mode=>{
   await __sample.choose(mode==='empty'?0:100);await new Promise(r=>setTimeout(r,2000));
   const renderer=__renderer,gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
   const render=renderer.render.bind(renderer),gpu=[],queries=[];
   const crowd=__scene.getObjectByName('KayKit_AnimatedCrowd');if(mode==='crowd-hidden')crowd.visible=false;
   renderer.render=(scene,camera)=>{
    if(mode==='render-disabled')return;
    let q;if(ext&&queries.length<8){q=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,q);}
    render(scene,camera);if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);queries.push(q);}
    while(queries.length&&gl.getQueryParameter(queries[0],gl.QUERY_RESULT_AVAILABLE)){const query=queries.shift();if(!gl.getParameter(ext.GPU_DISJOINT_EXT))gpu.push(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6);gl.deleteQuery(query);}
   };
   const frames=[];await new Promise(resolve=>{let last=performance.now(),start=last;function frame(now){frames.push(now-last);last=now;if(now-start>=4000)resolve();else requestAnimationFrame(frame);}requestAnimationFrame(frame);});
   renderer.render=render;if(crowd)crowd.visible=true;queries.forEach(q=>gl.deleteQuery(q));
   return {mode,frames:frames.length,fps:frames.length*1000/frames.reduce((a,b)=>a+b,0),gpuMsMean:gpu.length?gpu.reduce((a,b)=>a+b,0)/gpu.length:null,gpuSamples:gpu.length,ext:!!ext};
  },mode);results.push(result);console.log(JSON.stringify(result));
 }
 await fs.writeFile(path.resolve(__dirname,'../evidence/kaykit-performance/renderer-diagnostic.json'),JSON.stringify({purpose:'Diagnostic ablations only; hidden/render-disabled cases are NOT acceptance results',results},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
