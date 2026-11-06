// 五系元素定义：配色、主位弹体参数、辅位残留效果参数
export const ELEMENTS = {
  fire: {
    key: 'fire', name: '火', icon: '🔥', color: 0xff5a2b, cssColor: '#ff5a2b',
    tagline: '灼烧 · 溅射',
    main: {
      name: '爆裂弹', icon: '💥',
      desc: '命中时溅射，站定蓄力1秒可满伤。近距威力更高。',
      speed: 34, radius: 0.42, damage: 26, cooldown: 0.42, range: 42,
      pierce: 0, splash: 2.6, splashRatio: 0.62,
      chargeTime: 1.0, chargeMult: 2.1,
      rangeFalloff: { near: 1.35, far: 0.72, nearDist: 6, farDist: 26 }
    },
    sub: {
      name: '灼烧', icon: '🔥',
      desc: '命中后附加灼烧，每秒持续掉血，可叠加。',
      duration: 3.2, tick: 0.4, dps: 11, maxStacks: 5, perStackDps: 0.6
    }
  },
  wind: {
    key: 'wind', name: '风', icon: '🌪️', color: 0x4fe3a1, cssColor: '#4fe3a1',
    tagline: '穿透 · 分裂',
    main: {
      name: '穿甲弹', icon: '🗡️',
      desc: '高速直线穿透，飞行中不转向。距离越远伤害越高。',
      speed: 62, radius: 0.3, damage: 18, cooldown: 0.3, range: 60,
      pierce: 4, splash: 0, splashRatio: 0,
      chargeTime: 0.75, chargeMult: 1.8,
      rangeFalloff: { near: 0.78, far: 1.45, nearDist: 5, farDist: 32 }
    },
    sub: {
      name: '分裂', icon: '✳️',
      desc: '命中后向周围分裂出小子弹，可再次命中。',
      count: 3, damageRatio: 0.42, speed: 26, radius: 0.22, life: 0.7, spread: 1.1
    }
  },
  thunder: {
    key: 'thunder', name: '雷', icon: '⚡', color: 0xb46cff, cssColor: '#b46cff',
    tagline: '连锁 · 麻痹',
    main: {
      name: '连锁弹', icon: '🔗',
      desc: '弹速慢，命中后向最近的敌人弹跳，可连续跳。',
      speed: 22, radius: 0.38, damage: 20, cooldown: 0.55, range: 40,
      pierce: 0, splash: 0, splashRatio: 0,
      bounce: 3, bounceRange: 9, bounceFalloff: 0.82, bounceDelay: 0.08,
      chargeTime: 1.1, chargeMult: 2.0,
      rangeFalloff: { near: 1.0, far: 1.1, nearDist: 8, farDist: 28 }
    },
    sub: {
      name: '麻痹', icon: '🌀',
      desc: '命中后短暂停止敌人移动，可打断蓄力。',
      duration: 1.1, speedMult: 0, chainChance: 0.35
    }
  },
  water: {
    key: 'water', name: '水', icon: '🌊', color: 0x3aa0ff, cssColor: '#3aa0ff',
    tagline: '重弹 · 护盾',
    main: {
      name: '重弹', icon: '💧',
      desc: '大体积重弹，飞行慢但可撞掉敌方弹幕。近距更强。',
      speed: 26, radius: 0.72, damage: 22, cooldown: 0.6, range: 36,
      pierce: 1, splash: 1.9, splashRatio: 0.5, slow: 0.45, slowDur: 1.6,
      chargeTime: 1.0, chargeMult: 1.9,
      rangeFalloff: { near: 1.3, far: 0.8, nearDist: 6, farDist: 24 }
    },
    sub: {
      name: '护盾', icon: '🛡️',
      desc: '命中回复护盾，护盾先于生命承受伤害。',
      shieldGain: 4, shieldMax: 60, shieldDecay: 1.2, shieldDelay: 4
    }
  },
  wood: {
    key: 'wood', name: '木', icon: '🌿', color: 0x7ad14a, cssColor: '#7ad14a',
    tagline: '追踪 · 缠绕',
    main: {
      name: '追踪弹', icon: '🎯',
      desc: '自动索敌的低伤害多发弹，可边跑边打。',
      speed: 30, radius: 0.26, damage: 11, cooldown: 0.22, range: 44,
      pierce: 0, splash: 0, splashRatio: 0,
      homing: 5.2, homingRange: 22, multi: 2, multiSpread: 0.16,
      chargeTime: 0.9, chargeMult: 1.7,
      rangeFalloff: { near: 1.0, far: 1.12, nearDist: 8, farDist: 30 }
    },
    sub: {
      name: '藤蔓', icon: '🌱',
      desc: '命中处生成藤蔓缠绕，持续伤害并减速。',
      radius: 2.4, duration: 2.6, dps: 7, slow: 0.6, maxCount: 8
    }
  }
};

export const ELEMENT_ORDER = ['fire', 'wind', 'thunder', 'water', 'wood'];

// 五行克制环：火→木→土(无)→水→火，这里用五系环
// 火克风、风克雷、雷克水、水克木、木克火
export const COUNTER = {
  fire: 'wind',
  wind: 'thunder',
  thunder: 'water',
  water: 'wood',
  wood: 'fire'
};
export const COUNTER_MULT = 1.35;   // 克制
export const WEAK_MULT = 0.78;      // 被克

export function getCounterMult(attackEl, defendEl) {
  if (!attackEl || !defendEl) return 1;
  if (COUNTER[attackEl] === defendEl) return COUNTER_MULT;
  if (COUNTER[defendEl] === attackEl) return WEAK_MULT;
  return 1;
}

// 主辅组合命名
export const COMBO_NAMES = {
  'fire|fire':   { name: '焚天流火', desc: '同系进化：爆裂弹额外留下持续火海，灼烧上限翻倍。' },
  'fire|wind':   { name: '燃烧旋风', desc: '爆裂弹命中溅射时向四周抛出火旋，穿透灼烧。' },
  'fire|thunder':{ name: '雷鸣爆弹', desc: '爆炸后附加连锁电弧，麻痹周围敌人。' },
  'fire|water':  { name: '蒸腾弹', desc: '爆炸产生蒸汽云，持续造成范围伤害并减速。' },
  'fire|wood':   { name: '灰烬藤', desc: '爆炸留下灰烬地，敌人站在其中受持续伤害。' },
  'wind|fire':   { name: '火风弹', desc: '穿甲弹拖出火痕，穿过的敌人全部点燃。' },
  'wind|wind':   { name: '千刃风暴', desc: '同系进化：穿甲弹分裂为刃风暴，穿透数翻倍。' },
  'wind|thunder':{ name: '疾雷弹', desc: '穿甲弹命中带电，额外跳跃至附近敌人。' },
  'wind|water':  { name: '冰刃弹', desc: '穿甲弹命中减速，被穿过的敌人移动变慢。' },
  'wind|wood':   { name: '荆棘穿击', desc: '穿甲弹沿路留下荆棘，敌人经过受伤。' },
  'thunder|fire':{ name: '雷火弹', desc: '连锁弹每次弹跳留下小爆炸。' },
  'thunder|wind':{ name: '风暴雷', desc: '连锁弹弹跳速度提升，弹跳范围扩大。' },
  'thunder|thunder': { name: '万雷天牢', desc: '同系进化：连锁弹弹跳次数翻倍，每次弹跳落下雷击。' },
  'thunder|water':{ name: '导电水域', desc: '连锁弹命中处生成水域，在水中的敌人导电。' },
  'thunder|wood':{ name: '雷藤', desc: '连锁弹命中处生成藤蔓，藤蔓周期性放电。' },
  'water|fire':  { name: '沸水弹', desc: '重弹撞出蒸汽，范围伤害提升。' },
  'water|wind':  { name: '浪刃弹', desc: '重弹附加穿透，飞行时加速。' },
  'water|thunder':{ name: '雷暴重弹', desc: '重弹命中引发连锁闪电。' },
  'water|water': { name: '深海之怒', desc: '同系进化：重弹变为巨型水球，体积与溅射翻倍。' },
  'water|wood':  { name: '生长弹', desc: '重弹命中处生成藤蔓，护盾回复提升。' },
  'wood|fire':   { name: '燃藤弹', desc: '追踪弹命中点燃目标。' },
  'wood|wind':   { name: '疾藤弹', desc: '追踪弹速度与弹量提升。' },
  'wood|thunder':{ name: '雷木弹', desc: '追踪弹命中麻痹目标。' },
  'wood|water':  { name: '润泽弹', desc: '追踪弹命中回复更多护盾。' },
  'wood|wood':   { name: '森罗万象', desc: '同系进化：追踪弹弹量翻倍，藤蔓自动生长。' }
};

export function comboOf(mainEl, subEl) {
  if (!mainEl) return null;
  if (!subEl) return { name: ELEMENTS[mainEl].main.name, desc: '', single: true };
  return COMBO_NAMES[`${mainEl}|${subEl}`] || null;
}
