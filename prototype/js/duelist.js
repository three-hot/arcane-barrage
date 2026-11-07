import * as THREE from 'three';
import {createSkillTree} from './duel-skills.js';

export const duelMode = new URLSearchParams(location.search).has('duelist');
export const BOSS_AT = 132, LIMIT = 180;
const ink = [0xffd99b,0xff9753,0xa6f4db,0xffb350];
const rosters = [
  ['en_mirror','en_mirror','en_boar'],
  ['en_boar','en_mirror','en_warden','en_mirror'],
  ['en_warden','en_boar','en_mirror','en_boar','en_warden']
];

export function createDuel(api) {
  const {scene,player}=api;
  let beat=0,comboUntil=0,nextSword=0,nextSpell=0,meleeQueued=false,spellQueued=false;
  let nextSpawn=0,spawnIndex=0,boss=null,lastNotice=0;
  let stats={}, swordReady=0, spellReady=0, echoMeter=0;
  const arcs=[];
  const panel=document.createElement('div');panel.id='duelBar';
  panel.innerHTML='<b>技能树</b><span data-next></span><span data-marks></span>';
  document.getElementById('hud').append(panel);
  const hint=document.createElement('div');hint.id='duelMessage';document.getElementById('hud').append(hint);
  const message=(s,t=1.4)=>{hint.textContent=s;lastNotice=api.time()+t;};
  const tree=createSkillTree({pause:api.choices,refresh:refreshSkills});
  function refreshSkills(){
    const {points,ranks}=tree.snapshot();
    const count=Object.keys(ranks).length;
    panel.querySelector('[data-next]').textContent=(count?'已学 '+count+' 项　':'')+'技能点 '+points+'　·　Esc 查看';
  }
  function spellHit(){
    if(tree.rank('weave'))swordReady=api.time()+3;
  }
  function target(range=34){
    let best=null, distance=range;
    for(const e of api.enemies){if(!e.alive||e.hp<=0)continue;
      const d=Math.hypot(e.pos.x-player.pos.x,e.pos.z-player.pos.z);
      if(d<distance){best=e;distance=d;}
    }
    return best;
  }
  function aim(move) {
    const e=target(), dx=e?e.pos.x-player.pos.x:move.x,dz=e?e.pos.z-player.pos.z:move.z;
    if(dx*dx+dz*dz>.001)player.facing=Math.atan2(dx,dz);
  }
  function arc(yaw,radius,type){
    const geometry=new THREE.RingGeometry(radius*.72,radius,32,1,0,Math.PI*.89);
    const mat=new THREE.MeshBasicMaterial({color:ink[type],transparent:true,opacity:.82,depthWrite:false,side:THREE.DoubleSide});
    const m=new THREE.Mesh(geometry,mat);m.position.copy(player.pos);m.position.y=.8;
    // A horizontal stroke opens towards the attack heading (+Z at yaw zero).
    m.rotation.set(-Math.PI/2,yaw,-Math.PI*.95,'YXZ');
    scene.add(m);arcs.push({m,t:0,sign:type===0?-1:1});
  }
  function slash(type){
    const heavy=type===3?tree.rank('heavy'):0;
    const radius=heavy?4.15+.45*heavy:type===2?3.7:3.25, yaw=player.facing,now=api.time();
    const fwd=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
    const weight=heavy?1.9:type===2?1.15:type===1?1.35:1;
    const linked=swordReady>now?tree.rank('weave'):0;
    swordReady=0;
    const damage=(24+4*api.level())*weight*(1+.28*linked);
    if(linked){stats.linkedSwords++;message('剑术共鸣 · 术后追斩',.65);}
    let hit=false;
    for(const e of api.enemies){
      if(!e.alive||e.hp<=0)continue;
      const delta=e.pos.clone().sub(player.pos).setY(0),dist=delta.length();
      if(dist>radius+e.radius||delta.normalize().dot(fwd)<(type===2?-.15:.12))continue;
      if(api.hit(e,damage)>0){
        hit=true;
        if(heavy&&!e.boss)api.stagger(e,.32+.13*heavy);
      }
    }
    if(hit&&tree.rank('weave'))spellReady=now+3;
    if(type===1&&tree.rank('wave')){
      api.swordWave(fwd,damage*(.55+.18*tree.rank('wave')));
      stats.waves++;
    }
    if(heavy)stats.heavySlashes++;
    arc(yaw,radius,type);api.animate(type===3?1:type);stats.swings++;
    if(type===2)stats.retreats++;
    else if(hit&&type===1)stats.comboHits++;
    return hit;
  }
  function retreat(move){
    if(player.dashCd>0||player.dashActive>0||!player.alive||api.switchLock())return;
    const e=target(3.9);
    if(e || api.time()<comboUntil){
      slash(2);
      api.dodge(new THREE.Vector3(-Math.sin(player.facing),0,-Math.cos(player.facing)));
    } else {api.dodge(move.lengthSq()>.01?move:null);}
    meleeQueued=false;
  }
  function spawn(kind,hp,first=false,isBoss=false){
    const angle=first?Math.PI*.5:spawnIndex*2.39996, dist=first?2.9:isBoss?12:8+(spawnIndex%4);
    const pos=player.pos.clone().add(new THREE.Vector3(Math.sin(angle)*dist,0,Math.cos(angle)*dist));
    const e=api.spawn(kind,pos,kind==='en_warden'?'thunder':'fire',{template:1});
    e.hp=e.maxHp=hp;e.damage=isBoss?12:kind==='en_mirror'?5:7;
    e.speed=isBoss?2.25:kind==='en_mirror'?2.45:kind==='en_warden'?2.1:3.1;
    e.cfg={...e.cfg,xp:isBoss?0:kind==='en_warden'?10:8,name:isBoss?'灰烬卫士':e.cfg.name};
    if(isBoss){boss=e;message('灰烬卫士出现 · 躲开冲锋，趁停顿反击',3.2);}
    spawnIndex++;return e;
  }
  return {
    tree,aim,retreat,spellHit,
    queue(key){if(key==='KeyZ')meleeQueued=true;if(key==='KeyX')spellQueued=true;},
    release(){meleeQueued=false;spellQueued=false;},
    reset(){
      beat=nextSword=nextSpell=comboUntil=spawnIndex=0;nextSpawn=2.5;boss=null;tree.reset();swordReady=spellReady=echoMeter=0;
      meleeQueued=spellQueued=false;stats={swings:0,comboHits:0,steps:0,heavySlashes:0,waves:0,casts:0,echoes:0,linkedSwords:0,linkedSpells:0,retreats:0,interrupts:0};
      for(const {m} of arcs){scene.remove(m);m.geometry.dispose();m.material.dispose();}arcs.length=0;
      spawn('en_mirror',49,true);message('Z 连斩 · X 主术 · 升级获得技能点',4);
    },
    fight(dt,keys){
      const now=api.time();
      if(now>=BOSS_AT && !boss)spawn('en_boss_guardian',640,false,true);
      const alive=api.enemies.filter(e=>e.alive).length;
      if(now>=nextSpawn && !boss){
        const stage=now<35?0:now<84?1:2, list=rosters[stage];
        if(alive<4+stage)spawn(list[spawnIndex%list.length],44+stage*8);
        nextSpawn=now+[3.5,3.25,3][stage];
      }
      if((meleeQueued||keys.KeyZ)&&now>=nextSword&&player.dashActive<=0){
        if(now>comboUntil)beat=0;
        const step=tree.rank('step'), heavy=tree.rank('heavy');
        if(beat===0&&step){
          const foe=target(6.6+.7*step);
          const distance=foe?.pos.distanceTo(player.pos)||0;
          if(distance>3.35){
            api.advance(foe.pos,Math.min(distance-2.5,1.8+.8*step));
            stats.steps++;
          }
        }
        slash(beat===2?3:beat);
        nextSword=now+(beat===0 ? .28 : beat===1&&heavy ? .30 : .45);
        beat=(beat+1)%(heavy?3:2);comboUntil=now+.85;
      }
      if(spellQueued&&now>=nextSpell){
        const echoRank=tree.rank('echo');
        const echo=echoRank>0&&++echoMeter>=4-echoRank;
        if(echo){echoMeter=0;stats.echoes++;}
        const linked=spellReady>now?tree.rank('weave'):0;
        spellReady=0;
        api.cast({split:tree.rank('split'),pierce:tree.rank('pierce'),echo,linked});
        stats.casts++;nextSpell=now+api.cooldown();
        if(linked){stats.linkedSpells++;message('剑术共鸣 · 剑后施法',.65);}
      }
      panel.querySelector('[data-marks]').textContent=[
        swordReady>now?'下次剑击强化':'',spellReady>now?'下次施法强化':''
      ].filter(Boolean).join('　');
      meleeQueued=spellQueued=false;
      for(let i=arcs.length-1;i>=0;i--){const a=arcs[i];a.t+=dt;a.m.material.opacity=Math.max(0,.85-a.t*4);a.m.rotation.y+=a.sign*dt*2;
        if(a.t>=.22){scene.remove(a.m);a.m.geometry.dispose();a.m.material.dispose();arcs.splice(i,1);}}
      if(now>lastNotice)hint.textContent='';

    },
    caster(e,dt,dx,dz,distance,canMove,speed){
      if(!canMove)return;
      if(e.state==='channel'){
        e.stateT-=dt;const marker=api.marker(e);marker.position.copy(e.pos).setY(.15);marker.scale.setScalar(1.1+.35*(1-e.stateT));marker.visible=true;
        if(e.stateT<=0){api.bolt(e);marker.visible=false;e.state='idle';e.attackT=2.8;}
      }else{
        if(distance>9){e.pos.x+=dx/distance*dt*speed;e.pos.z+=dz/distance*dt*speed;}
        e.attackT-=dt;if(distance<=16 && e.attackT<=0){e.state='channel';e.stateT=1.15;}
      }
    },
    interrupt(e){if(e.state==='channel'){e.state='idle';e.attackT=2.2;if(e.marker)e.marker.visible=false;stats.interrupts++;message('施法已打断',.7);}},
    hud(){const time=api.time();
      document.getElementById('waveText').textContent=boss?'灰烬卫士  '+Math.max(0,Math.ceil(boss.hp))+' / '+boss.maxHp:
        time<35?'林间前哨 · 破盾':time<84?'交错进袭 · 打断施法':'守卫集结 · 准备迎战';
      const left=Math.max(0,Math.ceil(LIMIT-time));document.getElementById('timeText').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
    },
    result(){return boss&&boss.hp<=0?'win':api.time()>=LIMIT?'timeout':null;},
    snapshot(){return {...stats,tree:tree.snapshot(),bossHp:boss?.hp??null};}
  };
}
