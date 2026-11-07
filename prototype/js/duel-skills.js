const skills = [
  { id:'step', name:'踏步斩', branch:'sword', max:2, needs:[],
    description:'第一剑会向近处敌人踏步，再接挥斩。升阶增加突进距离。' },
  { id:'split', name:'分流术', branch:'spell', max:2, needs:[],
    description:'按 X 施法时向两侧打出元素弹。升阶提高侧弹伤害。' },
  { id:'heavy', name:'重断斩', branch:'sword', max:2, needs:['step'],
    description:'Z 连斩追加第三剑，横扫大范围并打断普通敌人。升阶扩大范围。' },
  { id:'pierce', name:'贯脉术', branch:'spell', max:2, needs:['split'],
    description:'元素弹额外贯穿一个目标，落岩也能击中更多目标。升阶增加贯穿次数。' },
  { id:'wave', name:'回风剑', branch:'sword', max:2, needs:['step'],
    description:'第二剑挥出一道可贯穿敌人的剑气，升阶提高剑气伤害。' },
  { id:'echo', name:'回响术', branch:'spell', max:2, needs:['split'],
    description:'每第三次手动施法后自动再放一道回响。升阶改为每两次回响。' },
  { id:'weave', name:'剑术共鸣', branch:'mixed', max:2, needs:['step','split'],
    description:'剑击命中后强化下一发主术，主术命中后强化下一剑。两次攻击须相隔三秒以内。' }
];
const names=Object.fromEntries(skills.map(skill=>[skill.id,skill.name]));

export function createSkillTree({ pause, refresh }) {
  const ranks={};
  let points=0,close;
  const rank=id=>ranks[id]||0;

  function render(focusedId) {
    const row=document.getElementById('runChoiceRow');
    row.replaceChildren();
    row.classList.add('duel-skill-tree');
    document.getElementById('runChoicesTitle').textContent='魔剑士技能树';
    document.querySelector('#runChoices .sub').textContent=
      '可用技能点 '+points+'　·　方向键选择，回车加点。未用技能点可留到之后。';
    function makeNode(skill){
      const current=rank(skill.id), locked=skill.needs.some(parent=>!rank(parent));
      const status=locked?'待解锁':current===skill.max?'已满':current?'已学':'可学';
      const node=document.createElement('button');
      node.type='button';node.className='pick tree-node '+skill.branch;
      node.dataset.skill=skill.id;node.dataset.state=status;
      const prereq=skill.needs.map(id=>names[id]+' 1级').join(' + ');
      const heading=document.createElement('b');
      heading.textContent=skill.name+'　'+current+'/'+skill.max;
      const detail=document.createElement('p');detail.textContent=skill.description;
      const footer=document.createElement('small');
      footer.textContent=prereq?status+' · '+prereq:status+' · 开局可学';
      node.append(heading,detail,footer);
      node.onclick=()=>{
        if(!node.isConnected)return;
        if(!locked&&current<skill.max&&points>0){
          ranks[skill.id]=current+1;points--;refresh();
          render(points ? skill.id : 'tree-done');
        }else{
          document.querySelector('#runChoices .sub').textContent=locked?'先学习 '+prereq+'。':
            current===skill.max?'这项技能已升满。':'当前技能点已用完。';
        }
      };
      return node;
    }
    for(const [branch,label] of [['sword','剑术　Z · 轻斩'],['spell','远程术法　X · 元素弹']]){
      const column=document.createElement('section');
      column.className='tree-branch';
      const root=document.createElement('h2');
      root.className='tree-root '+branch;root.textContent=label;
      const [trunk,...leaves]=skills.filter(skill=>skill.branch===branch);
      const fork=document.createElement('div');
      fork.className='tree-fork';
      fork.append(...leaves.map(makeNode));
      column.append(root,makeNode(trunk),fork);
      row.append(column);
    }
    row.append(makeNode(skills.find(skill=>skill.branch==='mixed')));
    const done=document.createElement('button');
    done.type='button';done.className='action-button tree-done';done.dataset.skill='tree-done';
    done.textContent=points?'保留技能点 · 返回':'完成加点 · 返回';
    done.onclick=()=>close();row.append(done);
    row.querySelector('[data-skill="'+(focusedId|| (points?'step':'tree-done'))+'"]')?.focus();
  }

  return {
    rank, open(onClose){close=onClose;pause();render();},
    grant(amount){points+=amount;refresh();},
    reset(){for(const id of Object.keys(ranks))delete ranks[id];points=0;refresh();},
    snapshot(){return {points,ranks:{...ranks}};}
  };
}
