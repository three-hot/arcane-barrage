// 六系定义（原型版，参数取自 AB02 / AB03）
export const EL = {
  fire: {
    key: 'fire', name: '火', icon: '🔥', color: 0xff5a2b, css: '#ff5a2b',
    main: { name: '爆裂弹', speed: 32, radius: 0.42, damage: 26, cd: 0.42, range: 40,
            pierce: 0, splash: 2.6, splashRatio: 0.62 },
    sub:  { name: '灼烧', starterHint: '命中后点燃敌人，持续造成伤害。', duration: 3.2, dps: 11, maxStacks: 5 }
  },
  wind: {
    key: 'wind', name: '风', icon: '🌪️', color: 0x4fe3a1, css: '#4fe3a1',
    main: { name: '穿甲弹', speed: 58, radius: 0.3, damage: 18, cd: 0.30, range: 55,
            pierce: 4, splash: 0, splashRatio: 0 },
    sub:  { name: '分裂', starterHint: '命中后分裂出小型风弹。', count: 3, ratio: 0.42, speed: 26, radius: 0.22, life: 0.7 }
  },
  thunder: {
    key: 'thunder', name: '雷', icon: '⚡', color: 0xb46cff, css: '#b46cff',
    main: { name: '连锁弹', speed: 24, radius: 0.38, damage: 20, cd: 0.55, range: 38,
            pierce: 0, splash: 0, splashRatio: 0, bounce: 3, bounceRange: 9 },
    sub:  { name: '麻痹', starterHint: '命中后麻痹敌人，短暂打断行动。', duration: 1.1 }
  },
  water: {
    key: 'water', name: '水', icon: '🌊', color: 0x3aa0ff, css: '#3aa0ff',
    main: { name: '重弹', speed: 26, radius: 0.72, damage: 22, cd: 0.60, range: 34,
            pierce: 1, splash: 1.9, splashRatio: 0.5, slow: 0.45, slowDur: 1.6 },
    sub:  { name: '护盾', starterHint: '命中时为自己积攒护盾。', gain: 4, max: 60 }
  },
  wood: {
    key: 'wood', name: '木', icon: '🌿', color: 0x7ad14a, css: '#7ad14a',
    main: { name: '追踪弹', speed: 28, radius: 0.26, damage: 11, cd: 0.22, range: 42,
            pierce: 0, splash: 0, splashRatio: 0, homing: 5.2, homingRange: 22, multi: 2 },
    sub:  { name: '藤蔓', starterHint: '在命中处生成藤蔓，减速并持续伤害敌人。', radius: 2.4, duration: 2.6, dps: 7, slow: 0.6 }
  },
  earth: {
    key: 'earth', name: '土', icon: '🪨', color: 0xc9a227, css: '#c9a227',
    main: { name: '岩锤弹', speed: 22, radius: 0.6, damage: 30, cd: 0.78, range: 30,
            pierce: 0, splash: 2.2, splashRatio: 0.55, slow: 0.3, slowDur: 1.2 },
    sub:  { name: '地刺', starterHint: '在命中处生成地刺，持续造成范围伤害。', radius: 2.0, duration: 2.0, dps: 9 }
  }
};

export const ORDER = ['fire', 'wind', 'thunder', 'water', 'wood', 'earth'];

// 物理克制（AB02 §6）
export const COUNTER = {
  water: ['fire'],
  fire: ['wood'],
  wood: ['earth'],
  earth: ['water', 'wind', 'thunder'],
  wind: [],
  thunder: []
};
export const COUNTER_MULT = 1.35;

export function counterMul(attackEl, defendEl) {
  if (!attackEl || !defendEl) return 1;
  const list = COUNTER[attackEl] || [];
  return list.includes(defendEl) ? COUNTER_MULT : 1;
}

// AB02 specifies only fire. Other named forms and all unspecified magnitudes are implementation initials.
// extraShots adds primary projectiles to the first cast, never recursively to derived children.
export function applyMainLevel(element, level, input) {
  const cfg = { ...input, element, level, formId: element + '-base', burstCount: 1, burstInterval: 0 };
  const damage = input.damage;
  if (level >= 2) cfg.cd *= 0.85;
  if (element === 'fire') {
    if (level >= 2) cfg.splash *= 1.5;
    if (level >= 3) { cfg.formId = 'fire-twin'; cfg.name = '双联火球'; cfg.burstCount = 2; cfg.burstInterval = 0.1; }
    if (level >= 4) cfg.levelSparks = 2;
    if (level >= 5) { cfg.formId = 'fire-meteor'; cfg.name = '陨石'; cfg.burstCount = 1; cfg.radius *= 1.9; cfg.splash *= 1.45; cfg.damage *= 1.5; cfg.cd *= 1.7; cfg.meteor = true; }
    if (level >= 6) cfg.meteorSplits = 3;
    if (level >= 7) { cfg.formId = 'fire-rain'; cfg.name = '焚天陨石雨'; cfg.burstCount = 5; cfg.burstInterval = 0.16; cfg.cd *= 2; }
  } else if (element === 'wind') {
    if (level >= 2) cfg.speed *= 1.1;
    if (level >= 3) { cfg.formId = 'wind-twin'; cfg.name = '双轨风针'; cfg.multi = input.multi + 1; cfg.parallel = true; cfg.damage = damage * 0.65; }
    if (level >= 4) cfg.pierce += 1;
    if (level >= 5) { cfg.formId = 'wind-blade'; cfg.name = '裂空刃'; cfg.multi = input.multi; cfg.parallel = false; cfg.radius *= 2.33; cfg.damage = damage * 1.35; cfg.pierce += 2; }
    if (level >= 6) { cfg.speed *= 1.15; cfg.pierce += 1; }
    if (level >= 7) { cfg.formId = 'wind-corridor'; cfg.name = '三叠风廊'; cfg.burstCount = 3; cfg.burstInterval = 0.12; cfg.damage = damage * 0.65; cfg.angleFan = 0.14; }
  } else if (element === 'thunder') {
    if (level >= 2) cfg.bounceRange += 1;
    if (level >= 3) { cfg.formId = 'thunder-fork'; cfg.name = '双叉雷链'; cfg.multi = input.multi + 1; cfg.damage = damage * 0.65; }
    if (level >= 4) cfg.bounce += 2;
    if (level >= 5) { cfg.formId = 'thunder-core'; cfg.name = '脉冲雷核'; cfg.multi = input.multi; cfg.radius *= 1.8; cfg.speed *= 0.7; cfg.damage = damage * 0.8; cfg.nodePulses = 4; }
    if (level >= 6) { cfg.bounceRange += 2; cfg.cd *= 0.9; }
    if (level >= 7) { cfg.formId = 'thunder-array'; cfg.name = '三重雷阵'; cfg.burstCount = 3; cfg.burstInterval = 0.2; cfg.nodePulses = 2; cfg.angleFan = 0.2; cfg.cd *= 1.5; }
  } else if (element === 'water') {
    if (level >= 2) cfg.slowDur += 0.4;
    if (level >= 3) { cfg.formId = 'water-twin'; cfg.name = '双涡重弹'; cfg.multi = input.multi + 1; cfg.damage = damage * 0.65; }
    if (level >= 4) { cfg.slow = Math.min(0.9, cfg.slow + 0.1); cfg.pierce += 1; }
    if (level >= 5) { cfg.formId = 'water-wall'; cfg.name = '推进潮墙'; cfg.multi = input.multi; cfg.damage = damage * 1.4; cfg.speed = 12 * input.speed / EL.water.main.speed; cfg.range = 24; cfg.waveWidth = 4 * input.radius / EL.water.main.radius; cfg.waveDepth = input.radius / EL.water.main.radius; cfg.pierce += 4; }
    if (level >= 6) { cfg.waveWidth *= 1.15; cfg.slowDur += 0.5; }
    if (level >= 7) { cfg.formId = 'water-triple'; cfg.name = '三重潮汐'; cfg.burstCount = 3; cfg.burstInterval = 0.22; cfg.damage = damage * 0.6; cfg.levelPush = 1; }
  } else if (element === 'wood') {
    if (level >= 2) cfg.homing *= 1.2;
    if (level >= 3) { cfg.formId = 'wood-leaves'; cfg.name = '三叶追魂'; cfg.multi = input.multi + 1; cfg.damage = damage * 0.8; cfg.separateTargets = true; }
    if (level >= 4) { cfg.speed *= 1.15; cfg.homingRange += 5; }
    if (level >= 5) { cfg.formId = 'wood-pod'; cfg.name = '追踪种荚'; cfg.multi = Math.max(1, input.multi - 1); cfg.damage = damage * 0.8; cfg.podLeaves = 4; cfg.radius *= 1.5; }
    if (level >= 6) { cfg.homing *= 1.3; cfg.cd *= 0.9; }
    if (level >= 7) { cfg.formId = 'wood-canopy'; cfg.name = '森冠双荚'; cfg.multi += 1; cfg.damage = damage * 0.52; cfg.canopyVine = true; }
  } else if (element === 'earth') {
    cfg.earthArc = true;
    if (level >= 2) cfg.splash *= 1.15;
    if (level >= 3) { cfg.formId = 'earth-triple'; cfg.name = '三岩落'; cfg.burstCount = 3; cfg.burstInterval = 0.1; cfg.damage = damage * 0.55; cfg.landingFan = 1.6; }
    if (level >= 4) cfg.splash *= 1.25;
    if (level >= 5) { cfg.formId = 'earth-ridge'; cfg.name = '重岩震脊'; cfg.burstCount = 1; cfg.radius *= 1.6; cfg.damage = damage * 1.5; cfg.cd *= 1.3; cfg.ridgeWaves = 3; }
    if (level >= 6) cfg.splash *= 1.2;
    if (level >= 7) { cfg.formId = 'earth-rift'; cfg.name = '地裂震环'; cfg.seismicRing = true; cfg.damage = damage * 1.7; cfg.cd *= 1.3; }
  }
  return cfg;
}
