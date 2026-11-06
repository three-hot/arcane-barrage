import { kaykitEnabled, kaykitStats, preloadKaykit } from './kaykit.js';
import { meadowEnabled } from './meadow.js';
export const sampleSettings={enabled:kaykitEnabled||new URLSearchParams(location.search).has('sample'),stressCount:null,collect:null};
let api, panel, readings=[], lastHud=0;
const percentile=(a,p)=>a[Math.min(a.length-1,Math.floor(a.length*p))]||0;
export function recordSampleFrame(ms,workMs,renderer,now) {
  if(!sampleSettings.enabled||!Number.isFinite(ms)||ms<=0)return;
  readings.push(ms);if(readings.length>120)readings.shift();
  const run=sampleSettings.collect;
  if(run){run.frames.push(ms);run.work.push(workMs);run.counts.push(api.count());run.instances.push(api.drawn());run.drawCalls.push(renderer.info.render.calls);run.triangles.push(renderer.info.render.triangles);}
  if(panel&&now-lastHud>500){lastHud=now;
    const avg=readings.reduce((a,b)=>a+b,0)/readings.length;
    panel.querySelector('[data-readout]').textContent=`${Math.round(1000/avg)} FPS · ${api.count()} 只怪`;
    panel.querySelector('[data-assets]').textContent=kaykitEnabled?(kaykitStats.failed.length?'素材加载失败，请查看控制台':`KayKit 法师${kaykitStats.loaded.mage?' ✓':'加载中'} · 骷髅${kaykitStats.loaded.skeleton?' ✓':'加载中'}`):'原版模型对照';
  }
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function installSample(controls) {
  if(!sampleSettings.enabled)return;
  api=controls;
  panel=document.createElement('section');panel.id='kaykitPanel';
  panel.style.cssText='position:fixed;left:20px;top:252px;z-index:12;width:230px;padding:14px;border:1px solid #d4dccd;border-radius:14px;background:#fffffff0;color:#283d32;font:13px/1.5 system-ui;box-shadow:0 6px 24px #203a2020';
  panel.innerHTML=`<strong style="font-size:16px">${meadowEnabled?'魔法草地 · 火系试玩':kaykitEnabled?'KayKit 免费素材小样':'原版性能对照'}</strong><div data-assets>正在加载素材…</div><p style="margin:8px 0" data-readout>正在统计帧率…</p><div data-buttons style="display:flex;flex-wrap:wrap;gap:6px"></div><p data-note style="margin:8px 0 0;font-size:12px">正常战斗保留伤害和升级；怪潮模式无敌，怪物不会死亡。</p><a style="display:inline-block;margin-top:8px;color:#466b51" href="${kaykitEnabled?'?sample=1':'?kaykit=1&meadow=1'}">${kaykitEnabled?'查看原版对照':'切到 KayKit 小样'}</a>`;
  document.body.append(panel);
  const row=panel.querySelector('[data-buttons]');
  for(const count of [null,30,60,100,150]){
    const b=document.createElement('button');b.type='button';b.textContent=count===null?'正常战斗':`${count}只怪`;b.dataset.crowd=count??'normal';
    b.style.cssText='border:1px solid #b4c6af;background:#edf4e8;padding:6px 9px;border-radius:7px;color:#2c4934;cursor:pointer';
    b.onclick=async()=>{if(sampleSettings.collect)return;await choose(count);if(document.activeElement===b)b.blur();};row.append(b);
  }
  const gl=api.renderer.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
  const environment={userAgent:navigator.userAgent,viewport:[innerWidth,innerHeight],devicePixelRatio,antialias:gl.getContextAttributes().antialias,renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),vendor:ext?gl.getParameter(ext.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR),assetMode:kaykitEnabled?'kaykit':'original'};
  async function choose(count){
    if(kaykitEnabled)await preloadKaykit();
    if(count===null)api.play();else await api.stress(count);
    panel.querySelector('[data-note]').textContent=count===null?'正常战斗：WASD 移动，空格闪避，法术自动攻击。':`怪潮测试：固定 ${count} 只怪，真实走动、碰撞与自动施法；无敌且怪物不会死亡。`;
  }
  window.__sample={environment,stats:kaykitStats,choose,snapshot:()=>({...api.snapshot(),assets:kaykitStats,environment}),
    async measure(count,seconds=10,quality='high'){
      if(sampleSettings.collect)throw Error('Another measurement is active');
      await choose(count);api.quality(quality);await delay(3000);readings=[];
      const data={frames:[],work:[],counts:[],instances:[],drawCalls:[],triangles:[]};sampleSettings.collect=data;
      const began=performance.now();await delay(seconds*1000);sampleSettings.collect=null;
      if(document.hidden||data.frames.length<10)throw Error('Page hidden or too few frames');
      const sorted=[...data.frames].sort((a,b)=>a-b),sum=data.frames.reduce((a,b)=>a+b,0), n=data.frames.length;
      const perSecond=[];let frameClock=0;
      for(const ms of data.frames){frameClock+=ms;const bin=Math.floor(frameClock/1000);perSecond[bin]=(perSecond[bin]||0)+1;}
      const fullSeconds=Array.from({length:Math.floor(frameClock/1000)},(_,i)=>perSecond[i]||0);
      return {environment,count,actualCountMin:Math.min(...data.counts),actualCountMax:Math.max(...data.counts),drawnInstancesMin:Math.min(...data.instances),drawnInstancesMax:Math.max(...data.instances),quality,pixelRatio:api.renderer.getPixelRatio(),shadows:api.renderer.shadowMap.enabled,warmupSeconds:3,requestedSeconds:seconds,wallSeconds:(performance.now()-began)/1000,frames:n,fps:n*1000/sum,frameMsMean:sum/n,frameMsP95:percentile(sorted,.95),frameMsP99:percentile(sorted,.99),frameMsMax:sorted.at(-1),over33msPercent:data.frames.filter(x=>x>33.34).length/n*100,over50msPercent:data.frames.filter(x=>x>50).length/n*100,perSecondFPS:fullSeconds,worstSecondFPS:fullSeconds.length?Math.min(...fullSeconds):null,frameSamplesMs:data.frames,workMsMean:data.work.reduce((a,b)=>a+b,0)/n,drawCallsMax:Math.max(...data.drawCalls),trianglesMin:Math.min(...data.triangles),trianglesMax:Math.max(...data.triangles),snapshot:api.snapshot()};
    }};
  const initialCrowd=Number(new URLSearchParams(location.search).get('crowd'));
  choose([30,60,100,150].includes(initialCrowd)?initialCrowd:null).catch(error=>{panel.querySelector('[data-note]').textContent=`加载失败：${error.message}`;});
}
