import { EL, ORDER } from './elements.js';

const types=Object.fromEntries(ORDER.map(el=>[el,{element:el,name:EL[el].sub.name,desc:EL[el].sub.starterHint}]));
types.edge={element:'wind',name:'贯锋',desc:'剑击或主术命中后，沿攻击方向放出一枚可穿透的风刃。'};
types.burst={element:'fire',name:'余爆',desc:'命中时引发小范围爆炸，波及目标和附近敌人。'};
types.seal={element:'fire',name:'剑印',desc:'挂载动作命中两次，为另一动作存一枚强化印，最多两枚。'};
types.ignite={element:'fire',name:'引爆',desc:'命中已灼烧的敌人时消耗灼烧，使周围敌人一起受伤。'};
const routeName={sword:'剑击',spell:'主术'};
const title=id=>EL[types[id].element].name+' · '+types[id].name;
const rankCap=5;

export function createLoadout({pause,finish,back,refresh,feedback}) {
  const bag=[], slots=[null,null,null,null];
  const tally={sword:{},spell:{}},marks={sword:0,spell:0},strikes={sword:0,spell:0},lastHit={sword:null,spell:null};
  let sequence=0;
  const other=route=>route==='sword'?'spell':'sword';
  function total(type,route){
    return slots.reduce((n,item)=>n+(item?.type===type&&item.route===route?item.rank:0),0);
  }
  function reconcile(){
    for(const r of ['sword','spell'])if(!total('seal',r)){marks[other(r)]=0;strikes[r]=0;lastHit[r]=null;}
    refresh();
  }
  function screen(heading,sub,options){
    const row=document.getElementById('runChoiceRow');
    row.replaceChildren();row.classList.add('loadout-choices');
    document.getElementById('runChoicesTitle').textContent=heading;
    document.querySelector('#runChoices .sub').textContent=sub;
    for(const o of options){
      const b=document.createElement('button');b.className='pick';b.type='button';
      b.dataset.loadout=o.id;b.disabled=!!o.disabled;
      const name=document.createElement('b'),d=document.createElement('p');
      name.textContent=o.name;d.textContent=o.desc||'';b.append(name,d);
      if(o.el)b.style.setProperty('--accent',EL[o.el].css);
      b.onclick=()=>{if(b.isConnected&&!b.disabled)o.act();};row.append(b);
    }
    pause();
    row.querySelector('button:not(:disabled)')?.focus();
  }
  const previous=act=>({name:'返回',id:'back',act});
  function selectRoute(kind,done,cancel){
    screen(title(kind)+' · 挂在哪里？',types[kind].desc,[
      ...Object.entries(routeName).map(([r,name])=>({id:r,name:r==='sword'?'Z · 剑击':'X · 主术',desc:name+'直接命中时触发',act:()=>done(r)})),
      previous(cancel)
    ]);
  }
  const summary=item=>item?routeName[item.route]+' · Lv'+item.rank:'空槽';
  const slotOptions=fn=>slots.map((item,i)=>({id:'slot-'+i,name:(i+1)+'　'+(item?title(item.type):'空槽'),desc:summary(item),act:()=>fn(i)}));
  function upgrade(level){
    function choose(kind,route){
      function equip(index){
        const item={id:++sequence,type:kind,rank:1,route};bag.push(item);slots[index]=item;
        reconcile();finish();
      }
      const free=slots.indexOf(null);
      if(free>=0)equip(free);
      else screen('替换哪个辅法？','原辅法会放回背包，可在暂停页重新装备。',[...slotOptions(equip),previous(()=>upgrade(level))]);
    }
    const own=slots.flatMap((item,i)=>item&&item.rank<rankCap?[{
      id:'up-'+i,name:'强化 '+title(item.type),el:types[item.type].element,desc:routeName[item.route]+' · Lv'+item.rank+' → '+(item.rank+1),
      act:()=>{item.rank++;reconcile();finish();}
    }]:[]);
    screen('角色 Lv'+level+' · 选择辅法','强化已装备的辅法，或领取新辅法。相同元素可以重复装备。',[
      ...own,...Object.entries(types).map(([id,def])=>({id:'learn-'+id,name:title(id),desc:def.desc,el:def.element,
        act:()=>selectRoute(id,r=>choose(id,r),()=>upgrade(level))}))
    ]);
  }
  function manage(){
    function edit(index){
      const item=slots[index], reserve=bag.filter(x=>!slots.includes(x));
      const options=[];
      if(item){
        options.push({id:'rebind',name:'改挂到'+routeName[other(item.route)],desc:title(item.type),act:()=>{item.route=other(item.route);reconcile();manage();}});
        options.push({id:'remove',name:'卸回背包',act:()=>{slots[index]=null;reconcile();manage();}});
      }
      for(const stored of reserve)options.push({id:'bag-'+stored.id,name:'装备 '+title(stored.type),desc:summary(stored),
        act:()=>selectRoute(stored.type,r=>{stored.route=r;slots[index]=stored;reconcile();manage();},()=>edit(index))});
      screen('整理第 '+(index+1)+' 槽',item?title(item.type)+' · '+summary(item):'从背包选择已获得的辅法。',[...options,previous(manage)]);
    }
    screen('整理四个辅法槽','选择槽位可换挂、卸下，或从背包重新装备。',[...slotOptions(edit),previous(back)]);
  }
  return {
    upgrade,manage,slots,
    reset(){bag.length=0;slots.fill(null);sequence=0;
      for(const r of ['sword','spell']){tally[r]={};marks[r]=strikes[r]=0;lastHit[r]=null;}refresh();},
    apply(route,enemy,damage,actionId,emit){
      // One mark credit per attack; explosions check the burn that existed before this hit.
      const detonate=total('ignite',route);
      if(detonate && enemy.burn?.length) {emit('ignite',detonate,enemy,damage);tally[route].ignite=(tally[route].ignite||0)+1;}
      for(const el of [...ORDER,'edge','burst']){const rank=total(el,route);if(!rank)continue;
        emit(el,rank,enemy,damage);tally[route][el]=(tally[route][el]||0)+1;}
      if(total('seal',route)&&lastHit[route]!==actionId){
        lastHit[route]=actionId;
        if(++strikes[route]>=2){strikes[route]=0;const dest=other(route);marks[dest]=Math.min(2,marks[dest]+1);
          feedback('获得剑印 · 下次'+routeName[dest]+'强化');refresh();}
      }
    },
    consume(route){if(!marks[route])return 1;marks[route]--;refresh();return 1.8+.3*total('seal',other(route));},
    hud(){
      return slots.map((item,i)=>item?((i+1)+' '+types[item.type].name+' · '+routeName[item.route]+' '+item.rank):((i+1)+' 空槽')).join('　');
    },
    markText(){return [marks.sword?'剑击◆'+marks.sword:'',marks.spell?'主术◆'+marks.spell:''].filter(Boolean).join('　');},
    snapshot(){return {slots:slots.map(x=>x&&{...x}),bag:bag.map(x=>({...x})),marks:{...marks},tally:structuredClone(tally)};}
  };
}
