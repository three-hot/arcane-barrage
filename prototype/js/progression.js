import { SOURCE_CARDS } from '../data/cards.js';

export const ELEMENTS = Object.freeze(['fire', 'wind', 'thunder', 'water', 'wood', 'earth']);
// Explicit whitelist: a card must have every advertised effect supported by combat.
export const SUPPORTED_STATS = Object.freeze(['splash', 'pierceBonus', 'projSpeed',
  'bounceBonus', 'bounceFalloff', 'projRadius', 'extraShots', 'homing', 'maxHpMul',
  'damage', 'fireRate', 'moveSpeed', 'critChance', 'critMult', 'maxHp', 'shieldMax',
  'dashCd', 'burnDps', 'lifesteal', 'xpGain', 'healNow', 'dashIframe',
  'sub_level', 'subPower', 'subRadius', 'subDuration', 'subStackMax', 'subLifesteal',
  'mainBurnOnHit', 'fireTrailOnHit', 'slowPower', 'hitShield', 'mainVineOnHit',
  'slotSkillPower', 'resonanceGain', 'subExplode', 'subTargets', 'subRepeatChance', 'overloadDur',
  'staticChance', 'thornArmor', 'pierceVuln', 'consecutiveBonus', 'burstEveryN', 'splashChain',
  'periodicLightning', 'tideEveryN', 'quakeEveryN',
  'boomerang', 'bounceTrail', 'waterVortex', 'earthSpike', 'stoneWall',
  'subInterval', 'subFocus', 'subDetonate', 'subEcho',
  'deepWaterOnHit', 'vineAutoGrow', 'earthRingOnInterval',
  'burnMaxStacks', 'fireSeaOnInterval', 'windRingOnInterval', 'bounceLightning']);
const supported = new Set(SUPPORTED_STATS);
const clone = state => JSON.parse(JSON.stringify(state));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const CARD_REVISIONS = {
  ev_fire: { desc: '主辅同为火时生效：灼烧不设层数上限，每层自然持续 3.2 秒；每 3 秒喷发 12 向火焰，每发为主伤 50%、速度 18m/s、寿命 0.8 秒、半径 0.35m，不触发主辅特效。换辅位清进化灼烧与弹体并重置计时。' },
  ev_wind: { desc: '主辅同为风时生效：穿透不设次数上限，每敌每弹至多一次；每 2.5 秒喷发 12 向风刃，每发为主伤 60%、速度 30m/s、寿命 1.5 秒、半径 0.3m。换辅位清进化弹体并恢复普通穿透。' },
  ev_thunder: { desc: '主辅同为雷时生效：弹跳不设次数上限，同一目标不回跳；每次找到下一跳目标时，额外落雷造成当时主弹伤害的 50%，不递归触发。换辅位恢复普通弹跳次数。' },
  ev_water: { desc: '主辅同为水时生效：重弹体积 ×1.8（半径约 ×1.216）；命中生成半径 3m、持续 3 秒的深水区，每秒伤害 12、减速 45%。换辅位立即关闭并清除进化区域。' },
  ev_wood: { desc: '主辅同为木时生效：每 4 秒在随机存活敌人脚下生藤蔓，半径 2.4m、持续 2.6 秒、每秒伤害 7、减速 60%；半径每秒增长初始值的 10%。换辅位清除并重置计时。' },
  ev_earth: { desc: '主辅同为土时生效：每 6 秒在脚下生成内半径 2m、外半径 4m 的地刺环，持续 8 秒、每秒伤害 18、减速 50%；重叠取最大伤害。换辅位清除并重置计时。' },
  ss_10: { desc: '残留自然到期时，在 2.4m 内爆发，每张卡造成 20 点伤害；命中提前消失、来源死亡、换辅位或区域卸载不触发。不适用于水盾。' },
  ss_11: { maxStack: 1, desc: '前 5 次顶层残留触发后，第 6 次范围与伤害翻倍，第 7 次重新计数；二次触发不计数，换辅位清零。仅适用于风、木、土，限选一次。' },
  ss_05: { desc: '每次真实主位命中仍触发一次残留，并累计额外触发次数，使平均触发间隔等效乘以 0.85；第二张累乘至 0.7225。没有命中时不会自动产生残留。' },
  ss_09: { desc: '同一目标从第二次顶层残留触发起，每次伤害 +20%，最多 +100%；第二张使每次增量提升至 +40%。换目标或换辅位重置，仅适用于火、风、木、土。' },
  ms_wind_04: { maxStack: 1, desc: '风弹到达射程或耗尽去程穿透后，返回玩家当前位置；每程对同一敌人最多命中一次，返程恢复原穿透次数。仅可选择一次。' },
  ms_thunder_03: { desc: '雷弹弹跳路径留下 0.6 秒、宽 0.8m 的雷痕，每秒伤害为本次直击伤害的 50%；第二张卡使雷痕伤害翻倍。' },
  ms_water_03: { desc: '主位命中处生成半径 2m、持续 2 秒的漩涡，每秒伤害 12，每秒吸附 4m（Boss 为四分之一）；第二张卡使伤害翻倍。' },
  ms_earth_03: { desc: '主位命中处生成半径 2.2m、持续 3 秒的地刺，每秒伤害 14，并每秒径向推挤 3m（Boss 为四分之一）；第二张卡使伤害翻倍。' },
  ms_earth_02: { desc: '主位命中处生成一段宽高各 1.5m、持续 4 秒的石墙，仅阻挡敌方弹幕；第二张卡生成两段。场上最多 64 段，近点同向刷新。' },
  ms_thunder_05: { maxStack: 1, desc: '每 8 秒随机对一名存活敌人落雷，造成当前主位基础弹伤的 2 倍伤害。无额外范围伤害，不触发辅位；仅可选择一次。' },
  ms_water_05: { maxStack: 1, desc: '每 6 秒向 12 个方向发射水弹，每弹为当前主位基础弹伤的 60%，保留撞弹能力；不触发辅位及其他主位命中特效。仅可选择一次。' },
  ms_earth_05: { maxStack: 1, desc: '每 10 秒震地，使 8m 内敌人眩晕 1.2 秒并中断冲锋和前摇，不造成伤害；仅可选择一次。' },
  ms_thunder_04: { desc: '主位雷弹直击时，25% 概率使目标麻痹 0.8 秒；每层增加 25% 概率，最多两层。' },
  ms_wood_04: { desc: '实际生命受损时，向该次伤害的攻击者反弹生命损失的 30%；两层为 60%。护盾、无敌和环境伤害不触发。' },
  ms_wind_03: { desc: '风主直击后为目标施加 6 秒易伤，最多两层；每层令后续风主直击伤害 +15%。第二张卡使每层易伤提升至 +30%。' },
  ms_wind_05: { desc: '对同一目标的连续风主直击，从第二击起每击伤害 +12%，最多 +60%；换目标重置。第二张卡使每击增量提升至 +24%。' },
  ms_fire_04: { maxStack: 1, desc: '每 5 次主位直击后，下一轮发射的所有火弹必定暴击，溅射半径翻倍；仅可选择一次。' },
  ms_fire_05: { desc: '一级溅射命中的敌人各产生一次次级爆炸，伤害为该次溅射的 50%；第二张卡提升至 100%。只扩散一代，每目标每代最多受击一次。' }
};
const adapted = SOURCE_CARDS.map(source => {
  const card = { ...source, ...(CARD_REVISIONS[source.id] || {}) };
  return card.type === 'sub_element' ? {
  ...card, maxStack: 1,
  desc: `解锁【${card.name.replace('辅位 · ', '')}】辅位；不会自动切换。主位 Lv2 后可装备，等级与槽位技能保留。`,
  effects: [{ stat: 'unlockSub', op: 'set', value: card.element }]
  } : card;
});
export const CARD_POOL = Object.freeze(adapted.filter(card => card.type === 'sub_element' ||
  card.effects.every(effect => supported.has(effect.stat))));
export const DEFERRED_CARDS = Object.freeze(adapted.filter(card => !CARD_POOL.includes(card)).map(card => ({
  id: card.id, name: card.name, unsupportedStats: card.effects.filter(e => !supported.has(e.stat)).map(e => e.stat)
})));

// Each specialization grants one existing card and excludes the other path.
export const SPECIALIZATIONS = Object.freeze({
  fire: [{id:'burst', name:'炎爆', cards:['ms_fire_01','ms_fire_04','ms_fire_05']}, {id:'burn', name:'灼烧', cards:['ms_fire_03','ms_fire_02']}],
  wind: [{id:'return', name:'回旋', cards:['ms_wind_04']}, {id:'hunt', name:'追猎', cards:['ms_wind_03','ms_wind_05']}],
  thunder: [{id:'net', name:'雷网', cards:['ms_thunder_03','ms_thunder_05']}, {id:'stun', name:'麻痹', cards:['ms_thunder_04']}],
  water: [{id:'vortex', name:'漩涡', cards:['ms_water_03','ms_water_05']}, {id:'screen', name:'水幕', cards:['ms_water_04']}],
  wood: [{id:'parasite', name:'寄生', cards:['ms_wood_03','ms_wood_05']}, {id:'armor', name:'藤甲', cards:['ms_wood_04']}],
  earth: [{id:'quake', name:'地裂', cards:['ms_earth_03','ms_earth_05']}, {id:'wall', name:'石壁', cards:['ms_earth_02','ms_earth_04']}]
});

export function createProgression(mainElement) {
  if (!ELEMENTS.includes(mainElement)) throw new RangeError('Invalid main element');
  return {
    mainElement, mainLevel: 1, specialization: null, subElement: null, subLevel: 0, unlockedSubs: [],
    completedAreas: [], finalBossDefeated: false, cardStacks: {}, mods: {}, evolutions: {},
    hp: 100, maxHp: 100, shield: 0, maxShield: 60,
    offers: [], offerSerial: 0, choicesTaken: 0, exhausted: false,
    switchCooldown: 0, switchLock: 0, clearResidualSerial: 0
  };
}

export function eligibleCards(state) {
  return CARD_POOL.filter(card => {
    const paths = SPECIALIZATIONS[state.mainElement] || [];
    const owner = paths.find(path => path.cards.includes(card.id));
    if (owner && owner.id !== state.specialization) return false;
    if ((state.cardStacks[card.id] || 0) >= card.maxStack) return false;
    const r = card.require || {};
    if (r.mainElement && r.mainElement !== state.mainElement) return false;
    if (r.mainLevelMin && state.mainLevel < r.mainLevelMin) return false;
    if (card.type === 'sub_element') return !state.unlockedSubs.includes(card.element);
    if (r.subElement === 'any' && !state.subElement) return false;
    if (r.subElement && r.subElement !== 'any' && r.subElement !== state.subElement) return false;
    if (card.type === 'sub_level') {
      const increment = card.effects.find(e => e.stat === 'sub_level')?.value || 1;
      if (!state.subElement || state.mainLevel - 1 - state.subLevel < Math.max(increment, r.subLevelHeadroom || 1)) return false;
    }
    // Slot skills remain legal when the slot has reached its level cap.
    if (card.type === 'sub_skill' && !state.subElement) return false;
    // Every advertised effect must do something for the currently equipped element.
    const subApplicability = {
      subRadius: ['wood', 'earth', 'wind'],
      subDuration: ['fire', 'thunder', 'wood', 'earth', 'wind'],
      subStackMax: ['fire']
    };
    if (card.effects.some(effect => effect.stat === 'subFocus') &&
      !['fire', 'wind', 'wood', 'earth'].includes(state.subElement)) return false;
    if (card.effects.some(effect => effect.stat === 'subDetonate') &&
      !['fire', 'wind', 'thunder', 'wood', 'earth'].includes(state.subElement)) return false;
    if (card.effects.some(effect => effect.stat === 'subEcho') &&
      !['wind', 'wood', 'earth'].includes(state.subElement)) return false;
    if (card.effects.some(effect => subApplicability[effect.stat] &&
      !subApplicability[effect.stat].includes(state.subElement))) return false;
    if (card.id === 'g_09' && !['fire', 'water', 'earth'].includes(state.mainElement)) return false;
    if (card.id === 'g_13' && state.subElement !== 'fire') return false;
    if (card.id === 'g_17' && state.hp >= state.maxHp) return false;
    return true;
  });
}

export function rollOffers(state, rng = Math.random) {
  if (state.offers.length) return clone(state);
  const next = clone(state);
  const pool = eligibleCards(state).slice();
  const offers = [];
  while (offers.length < 3 && pool.length) {
    const total = pool.reduce((sum, card) => sum + card.weight, 0);
    const value = rng();
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('rng must return [0,1)');
    let cursor = value * total;
    let index = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      cursor -= pool[i].weight;
      if (cursor < 0) { index = i; break; }
    }
    offers.push(pool.splice(index, 1)[0]);
  }
  // First two opportunities include an unlock, but never silently equip it.
  if (!state.unlockedSubs.length && state.choicesTaken < 2 && !offers.some(c => c.type === 'sub_element')) {
    const unlock = eligibleCards(state).find(c => c.type === 'sub_element');
    if (unlock) offers[Math.max(0, offers.length - 1)] = unlock;
  }
  next.offers = clone(offers);
  next.offerSerial++;
  next.exhausted = offers.length === 0;
  return next;
}

export function applyOffer(state, offerId, expectedSerial = state.offerSerial) {
  if (expectedSerial !== state.offerSerial) throw new RangeError('Stale offer serial');
  const offered = state.offers.find(card => card.id === offerId);
  const card = eligibleCards(state).find(card => card.id === offerId);
  if (!offered || !card) throw new RangeError('Card is not an eligible current offer');
  const next = clone(state);
  if (card.type === 'evolve') {
    next.evolutions = { ...(next.evolutions || {}), [card.element]: card.id };
  }
  for (const effect of card.type === 'evolve' ? [] : card.effects) {
    const { stat, op, value } = effect;
    if (stat === 'unlockSub') next.unlockedSubs.push(value);
    else if (stat === 'sub_level') next.subLevel += value;
    else if (stat === 'healNow') next.hp = Math.min(next.maxHp, next.hp + next.maxHp * value);
    else if (stat === 'maxHp') {
      next.maxHp = Math.max(1, next.maxHp + value);
      next.hp = clamp(next.hp + Math.max(0, value), 0, next.maxHp);
    } else if (stat === 'maxHpMul') {
      const increase = next.maxHp * value / (1 + (next.mods[stat] || 0));
      next.maxHp += increase;
      next.hp += increase;
      next.mods[stat] = (next.mods[stat] || 0) + value;
    } else if (stat === 'shieldMax') next.maxShield += value;
    else {
      const old = next.mods[stat] ?? (op === 'mul' ? 1 : 0);
      next.mods[stat] = op === 'mul' ? old * value : op === 'set' ? value : old + value;
    }
  }
  next.cardStacks[card.id] = (next.cardStacks[card.id] || 0) + 1;
  next.choicesTaken++;
  next.offers = [];
  return next;
}

export function chooseSpecialization(state, id) {
  if (state.mainLevel < 3 || state.specialization) throw new RangeError('Specialization unavailable');
  const path = SPECIALIZATIONS[state.mainElement]?.find(item => item.id === id);
  if (!path) throw new RangeError('Invalid specialization');
  const next = clone(state);
  next.specialization = id;
  // Apply the anchor through the same effect engine, without consuming a level choice.
  const card = eligibleCards(next).find(item => item.id === path.cards[0]);
  if (!card) throw new RangeError('Specialization anchor unavailable');
  const savedOffers = next.offers, savedChoices = next.choicesTaken;
  next.offers = [clone(card)];
  const result = applyOffer(next, card.id);
  result.offers = savedOffers; result.choicesTaken = savedChoices;
  return result;
}

export const MAIN_LEVEL_MILESTONES = Object.freeze([1, 2, 4, 6, 9, 12, 16]);

export function advancePlayerLevel(state, playerLevel) {
  const earned = MAIN_LEVEL_MILESTONES.filter(level => level <= playerLevel).length;
  return { ...state, mainLevel: Math.max(state.mainLevel, earned) };
}

export function firstSubOffers(state) {
  if (state.mainLevel < 2 || state.unlockedSubs.length || state.subElement) throw new RangeError('Starter unavailable');
  return { ...state, offers: eligibleCards(state).filter(card => card.type === 'sub_element'), offerSerial: state.offerSerial + 1 };
}

export function advanceArea(state, completedArea) {
  if (!Number.isInteger(completedArea) || completedArea < 1 || completedArea > 5) throw new RangeError('Invalid completed area');
  if (!state.completedAreas.includes(completedArea) && completedArea !== state.completedAreas.length + 1) throw new RangeError('Areas must complete in order');
  const next = clone(state);
  if (!next.completedAreas.includes(completedArea)) next.completedAreas.push(completedArea);
  next.mainLevel = Math.max(next.mainLevel, 1 + next.completedAreas.length);
  next.switchCooldown = 0;
  next.switchLock = 0;
  return next;
}

export function defeatFinalBoss(state) {
  if (state.completedAreas.length !== 5) throw new RangeError('Complete five areas before final boss');
  const next = clone(state);
  next.finalBossDefeated = true;
  next.mainLevel = 7;
  return next;
}

export function canSwitchSub(state, element) {
  if (!state.unlockedSubs.includes(element)) return { ok: false, reason: 'locked' };
  if (state.mainLevel < 2) return { ok: false, reason: 'main-level' };
  if (state.subElement === element) return { ok: false, reason: 'already-equipped' };
  if (state.switchCooldown > 0 || state.switchLock > 0) return { ok: false, reason: 'cooldown' };
  return { ok: true, reason: null };
}

export function switchSub(state, element) {
  const check = canSwitchSub(state, element);
  if (!check.ok) throw new RangeError(`Cannot switch sub: ${check.reason}`);
  const next = clone(state);
  next.subElement = element;
  next.subLevel = Math.max(1, next.subLevel);
  next.switchCooldown = 12;
  next.switchLock = 0.5;
  next.clearResidualSerial++;
  return next;
}

export function tickProgression(state, dt) {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Invalid dt');
  const next = clone(state);
  next.switchCooldown = Math.max(0, next.switchCooldown - dt);
  next.switchLock = Math.max(0, next.switchLock - dt);
  return next;
}

export function deriveSpellStats(state, baseMain) {
  const m = state.mods;
  const evolution = activeEvolution(state);
  return {
    ...baseMain,
    damage: baseMain.damage * Math.max(0.1, 1 + (m.damage || 0)) * (state.subElement ? 1 : 1.3),
    cd: baseMain.cd * Math.max(0.2, 1 - (m.fireRate || 0)),
    speed: baseMain.speed * (1 + (m.projSpeed || 0)),
    // AB03 text promises volume x1.8, so radius scales by its cube root.
    radius: baseMain.radius * (m.projRadius ?? 1) * (evolution?.element === 'water' ? Math.cbrt(1.8) : 1),
    splash: (baseMain.splash || 0) * (1 + (m.splash || 0)),
    pierce: evolution?.element === 'wind' ? Infinity : (baseMain.pierce || 0) + (m.pierceBonus || 0),
    bounce: evolution?.element === 'thunder' ? Infinity : (baseMain.bounce || 0) + (m.bounceBonus || 0),
    bounceFalloff: Math.min(1, 0.82 + (m.bounceFalloff || 0)),
    multi: (baseMain.multi || 1) + (m.extraShots || 0),
    homing: (baseMain.homing || 0) * (m.homing ?? 1),
    fusion: state.subElement !== null && state.mainElement === state.subElement
  };
}

function activeEvolution(state) {
  if (!state.subElement || state.mainElement !== state.subElement) return null;
  return SOURCE_CARDS.find(card => card.type === 'evolve' && card.element === state.mainElement &&
    (state.cardStacks[card.id] || 0) > 0) || null;
}

// Special combat consumers use this view. Numeric spell modifiers above are not
// duplicated here, so main.js must not apply evolutionary radius/pierce twice.
export function effectiveCombatMods(state) {
  const result = { ...state.mods };
  const card = activeEvolution(state);
  for (const { stat, op, value } of card?.effects || []) {
    if (['projRadius', 'pierceBonus', 'bounceBonus'].includes(stat)) continue;
    const old = result[stat] ?? (op === 'mul' ? 1 : 0);
    result[stat] = op === 'mul' ? old * value : op === 'set' ? value : old + value;
  }
  if (card?.element === 'fire') result.burnMaxStacks = Infinity;
  return result;
}

export const rollChoices = rollOffers;
export const applyChoice = applyOffer;
