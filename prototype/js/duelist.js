import * as THREE from 'three';

export const duelMode = new URLSearchParams(location.search).has('duelist');
export const BOSS_AT = 132, LIMIT = 180;
const ink = [0xffd99b,0xff9753,0xa6f4db];
const rosters = [
  ['en_mirror','en_mirror','en_boar'],
  ['en_boar','en_mirror','en_warden','en_mirror'],
  ['en_warden','en_boar','en_mirror','en_boar','en_warden']
];

export function createDuel(api) {
  const {scene,player}=api;
  let strikes=0,beat=0,comboUntil=0,nextSword=0,nextSpell=0,meleeQueued=false,spellQueued=false;
  let nextSpawn=0,spawnIndex=0,boss=null,lastNotice=0,marks=0,branch=null,retreatUntil=0;
  let stats={};
  const arcs=[];
  const panel=document.createElement('div');panel.id='duelBar';
  panel.innerHTML='<b>剑印 <span data-marks>◇ ◇</span></b><span data-next></span>';
  document.getElementById('hud').append(panel);
  const hint=document.createElement('div');hint.id='duelMessage';document.getElementById('hud').append(hint);
  const message=(s,t=1.4)=>{hint.textContent=s;lastNotice=api.time()+t;};
  function gain(){
    marks=Math.min(2,marks+1);stats.earned++;message(marks===2?'剑印已满 · X 强化火球':'获得剑印 · X 强化火球');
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
    const radius=type===2?3.7:3.25, yaw=player.facing,now=api.time();
    const fwd=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
    const weight=type===2?1.15:type===1?1.35:1;
    const damage=(24+4*api.level())*weight;
    let hit=false;
    for(const e of api.enemies){
      if(!e.alive||e.hp<=0)continue;
      const delta=e.pos.clone().sub(player.pos).setY(0),dist=delta.length();
      if(dist>radius+e.radius||delta.normalize().dot(fwd)<(type===2?-.15:.12))continue;
      const actual=api.hit(e,damage);
      if(actual>0)hit=true;
    }
    arc(yaw,radius,type);api.animate(type);stats.swings++;
    if(type===2){stats.retreats++;if(hit&&branch==='pursuit')nextSword=now;}
    else if(hit){
      strikes++;if(strikes===2){strikes=0;gain();}
      if(type===1)stats.comboHits++;
    }
    return hit;
  }
  function retreat(move){
    if(player.dashCd>0||player.dashActive>0||!player.alive||api.switchLock())return;
    const e=target(3.9);
    if(e || api.time()<comboUntil){
      slash(2);retreatUntil=api.time()+1.4;
      api.dodge(new THREE.Vector3(-Math.sin(player.facing),0,-Math.cos(player.facing)));
      if (branch==='pursuit') {nextSword=api.time();comboUntil=api.time()+1.4;beat=1;}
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
    get branch(){return branch;}, setBranch(id){branch=id;message(id==='pursuit'?'追斩：后撤后第一剑突进':'回火：后撤后火球威力提升');},
    aim,retreat,gain, get focus(){return target();},
    queue(key){if(key==='KeyZ')meleeQueued=true;if(key==='KeyX')spellQueued=true;},
    release(){meleeQueued=false;spellQueued=false;},
    reset(){
      strikes=beat=nextSword=nextSpell=comboUntil=spawnIndex=retreatUntil=marks=0;nextSpawn=2.5;boss=null;branch=null;
      meleeQueued=spellQueued=false;stats={swings:0,comboHits:0,earned:0,empowered:0,casts:0,retreats:0,interrupts:0};
      for(const {m} of arcs){scene.remove(m);m.geometry.dispose();m.material.dispose();}arcs.length=0;
      spawn('en_mirror',49,true);message('按住 Z 连斩，命中两剑获得剑印',5);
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
        if(branch==='pursuit'&&now<retreatUntil){api.lunge();retreatUntil=0;}
        slash(beat);nextSword=now+(beat ? .40 : .28);beat=1-beat;comboUntil=now+.85;
      }
      if(spellQueued&&now>=nextSpell){
        const charged=marks>0, after=branch==='return'&&now<retreatUntil;
        if(charged){marks--;stats.empowered++;}
        api.cast(charged,after);stats.casts++;nextSpell=now+(after ? .4 : .75);
        if(charged)message('剑印释放 · 强化火球',.9);
      }
      meleeQueued=spellQueued=false;
      for(let i=arcs.length-1;i>=0;i--){const a=arcs[i];a.t+=dt;a.m.material.opacity=Math.max(0,.85-a.t*4);a.m.rotation.y+=a.sign*dt*2;
        if(a.t>=.22){scene.remove(a.m);a.m.geometry.dispose();a.m.material.dispose();arcs.splice(i,1);}}
      if(now>lastNotice)hint.textContent='';
      panel.querySelector('[data-marks]').textContent=['◇ ◇','◆ ◇','◆ ◆'][marks];
      panel.querySelector('[data-next]').textContent=marks?'X 强化火球':strikes?'再中一剑获得剑印':'两次剑击命中获得剑印';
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
    snapshot(){return {...stats,marks,strikes,branch,bossHp:boss?.hp??null};}
  };
}
