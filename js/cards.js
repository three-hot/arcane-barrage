import { ELEMENTS, ELEMENT_ORDER, COMBO_NAMES } from './elements.js';
import { shuffle, pick, rand } from './utils.js';

// ============================================================
// 卡池
// type: main(主位) / sub(辅位) / general(通用) / evolve(进化) / convert(转换)
// ============================================================

const MAIN_CARDS = ELEMENT_ORDER.map(el => ({
  id: `main_${el}`, type: 'main', element: el,
  name: `${ELEMENTS[el].main.name}`,
  icon: ELEMENTS[el].main.icon,
  desc: ELEMENTS[el].main.desc,
  rarity: 'normal', weight: 10
}));

const SUB_CARDS = ELEMENT_ORDER.map(el => ({
  id: `sub_${el}`, type: 'sub', element: el,
  name: `${ELEMENTS[el].sub.name}`,
  icon: ELEMENTS[el].sub.icon,
  desc: ELEMENTS[el].sub.desc,
  rarity: 'normal', weight: 10
}));

// 通用强化
const GENERAL_CARDS = [
  { id: 'g_dmg', name: '元素共鸣', icon: '✨', desc: '所有伤害 +15%', rarity: 'normal', weight: 12,
    apply: m => { m.damage += 0.15; } },
  { id: 'g_rate', name: '急速咏唱', icon: '⚡', desc: '攻击速度 +16%', rarity: 'normal', weight: 12,
    apply: m => { m.fireRate += 0.16; } },
  { id: 'g_speed', name: '轻身术', icon: '💨', desc: '移动速度 +10%', rarity: 'normal', weight: 10,
    apply: m => { m.moveSpeed += 0.1; } },
  { id: 'g_crit', name: '致命精准', icon: '🎯', desc: '暴击率 +8%', rarity: 'normal', weight: 9,
    apply: m => { m.critChance += 0.08; } },
  { id: 'g_critdmg', name: '毁灭之瞳', icon: '👁️', desc: '暴击伤害 +35%', rarity: 'rare', weight: 6,
    apply: m => { m.critMult += 0.35; } },
  { id: 'g_hp', name: '生命结晶', icon: '❤️', desc: '最大生命 +25，立即回复', rarity: 'normal', weight: 9,
    apply: (m, p) => { p.maxHp += 25; p.hp += 25; } },
  { id: 'g_shield', name: '护盾符文', icon: '🛡️', desc: '护盾上限 +20，护盾回复 +50%', rarity: 'normal', weight: 8,
    apply: m => { m.shieldMax += 20; } },
  { id: 'g_dash', name: '疾影步', icon: '🌀', desc: '闪避冷却 -22%', rarity: 'normal', weight: 8,
    apply: m => { m.dashCd *= 0.78; } },
  { id: 'g_splash', name: '扩散增幅', icon: '💫', desc: '溅射范围 +35%', rarity: 'normal', weight: 7,
    apply: m => { m.splash += 0.35; } },
  { id: 'g_pierce', name: '穿甲附魔', icon: '🗡️', desc: '穿透 +1', rarity: 'rare', weight: 5,
    apply: m => { m.pierceBonus += 1; } },
  { id: 'g_speedproj', name: '弹道加速', icon: '🚀', desc: '弹体飞行速度 +22%', rarity: 'normal', weight: 7,
    apply: m => { m.projSpeed += 0.22; } },
  { id: 'g_homing', name: '追踪意志', icon: '🧭', desc: '追踪能力 +60%', rarity: 'normal', weight: 6,
    apply: m => { m.homing += 0.6; } },
  { id: 'g_burn', name: '燃烧催化', icon: '🔥', desc: '灼烧伤害 +45%', rarity: 'normal', weight: 6,
    apply: m => { m.burnDps += 0.45; } },
  { id: 'g_freeze', name: '寒霜延长', icon: '❄️', desc: '控制效果时长 +35%', rarity: 'normal', weight: 6,
    apply: m => { m.freeze += 0.35; } },
  { id: 'g_lifesteal', name: '元素汲取', icon: '🩸', desc: '命中回复 1.5% 生命', rarity: 'rare', weight: 4,
    apply: m => { m.lifesteal += 0.015; } },
  { id: 'g_xp', name: '智慧之核', icon: '📘', desc: '经验获取 +30%', rarity: 'normal', weight: 6,
    apply: m => { m.xpGain += 0.3; } },
  { id: 'g_heal', name: '元素治愈', icon: '💚', desc: '立即回复 45% 最大生命', rarity: 'normal', weight: 5,
    apply: (m, p) => { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.45); } },
  { id: 'g_dmg2', name: '奥术狂怒', icon: '🔮', desc: '伤害 +32%，最大生命 -10', rarity: 'rare', weight: 4,
    apply: (m, p) => { m.damage += 0.32; p.maxHp = Math.max(50, p.maxHp - 10); p.hp = Math.min(p.hp, p.maxHp); } },
  { id: 'g_tank', name: '元素壁垒', icon: '🪨', desc: '最大生命 +40，移速 -6%', rarity: 'normal', weight: 5,
    apply: (m, p) => { p.maxHp += 40; p.hp += 40; m.moveSpeed -= 0.06; } },
  { id: 'g_multishot', name: '分裂咏唱', icon: '✳️', desc: '每次发射额外 +1 弹（伤害 -18%）', rarity: 'rare', weight: 3,
    apply: m => { m.extraShots = (m.extraShots || 0) + 1; m.damage -= 0.18; } }
];

// ============================================================
// 卡牌系统
// ============================================================
export class CardSystem {
  constructor() {
    this.taken = new Set();      // 已获得的卡 id
    this.offered = [];           // 本次三张
    this.pendingLevels = 0;
  }

  reset() {
    this.taken.clear();
    this.offered = [];
    this.pendingLevels = 0;
  }

  has(id) { return this.taken.has(id); }

  // 抽卡
  roll(player, count = 3) {
    const st = player.state;
    const pool = [];

    // 主位卡：未绑定主位时必须给，已绑定则给其它系
    for (const c of MAIN_CARDS) {
      if (st.mainEl === c.element) continue;
      if (this.has(c.id)) continue;
      // 已绑定主位时，主位卡权重降低（换系）
      const w = st.mainEl ? c.weight * 0.55 : c.weight * 2.2;
      pool.push({ ...c, _w: w, _apply: this.makeApply(c) });
    }
    // 辅位卡
    for (const c of SUB_CARDS) {
      if (st.subEl === c.element) continue;
      if (this.has(c.id)) continue;
      // 辅位不能与主位相同（除同系进化）
      const isSameAsMain = st.mainEl === c.element;
      if (isSameAsMain) continue;
      const w = st.subEl ? c.weight * 0.7 : c.weight * 1.6;
      pool.push({ ...c, _w: w, _apply: this.makeApply(c) });
    }
    // 通用卡
    for (const c of GENERAL_CARDS) {
      if (c.id === 'g_critdmg' && st.mods.critChance < 0.12) continue;
      if (c.id === 'g_lifesteal' && st.mainEl !== 'water' && st.mainEl !== 'wood') continue;
      const copies = [...this.taken].filter(t => t === c.id).length;
      if (copies >= 3) continue;
      pool.push({ ...c, type: 'general', _w: c.weight, _apply: c.apply });
    }
    // 同系进化卡（主辅同系）
    if (st.mainEl && st.subEl && st.mainEl === st.subEl) {
      const combo = COMBO_NAMES[`${st.mainEl}|${st.subEl}`];
      if (combo && !this.has('evo_same')) {
        pool.push({
          id: 'evo_same', type: 'evolve', element: st.mainEl,
          name: combo.name, icon: '👑', desc: combo.desc + '（质变）',
          rarity: 'legend', weight: 4, _w: 4,
          _apply: (p) => {
            const m = p.state.mods;
            m.damage += 0.3; m.fireRate += 0.25; m.splash += 0.5;
            m.evo = true;
          }
        });
      }
    }

    if (pool.length === 0) {
      // 兜底
      return [{ ...GENERAL_CARDS[0], type: 'general', _apply: GENERAL_CARDS[0].apply }];
    }

    // 加权抽取，不重复
    const out = [];
    const used = new Set();
    const n = Math.min(count, pool.length);
    while (out.length < n) {
      let total = 0;
      for (const c of pool) if (!used.has(c.id)) total += c._w;
      let r = Math.random() * total;
      let chosen = null;
      for (const c of pool) {
        if (used.has(c.id)) continue;
        r -= c._w;
        if (r <= 0) { chosen = c; break; }
      }
      if (!chosen) chosen = pool.find(c => !used.has(c.id));
      if (!chosen) break;
      used.add(chosen.id);
      out.push(chosen);
    }
    this.offered = out;
    return out;
  }

  makeApply(card) {
    if (card.type === 'main') {
      return (p) => {
        const prev = p.state.mainEl;
        p.state.mainEl = card.element;
        p.state.mainTier = prev === card.element ? p.state.mainTier + 1 : 0;
        p.setElementVisual(p.state.mainEl, p.state.subEl, ELEMENTS);
        // 主位伤害修正
        p.state.mods.damage += 0.06;
      };
    }
    if (card.type === 'sub') {
      return (p) => {
        const prev = p.state.subEl;
        p.state.subEl = card.element;
        p.state.subTier = prev === card.element ? p.state.subTier + 1 : 0;
        p.setElementVisual(p.state.mainEl, p.state.subEl, ELEMENTS);
      };
    }
    return card.apply;
  }

  take(card, player) {
    if (!card) return;
    this.taken.add(card.id);
    const fn = card._apply || (card.type === 'main' || card.type === 'sub' ? this.makeApply(card) : card.apply);
    if (fn) fn(player);
  }

  // 生成"元素转换"卡：把主位换成另一系
  makeConvertCard(fromEl, toEl) {
    return {
      id: `conv_${fromEl}_${toEl}`, type: 'convert', element: toEl,
      name: `${ELEMENTS[fromEl].name}→${ELEMENTS[toEl].name}`,
      icon: '🔄',
      desc: `将主位【${ELEMENTS[fromEl].main.name}】转化为【${ELEMENTS[toEl].main.name}】，保留当前强化。`,
      rarity: 'rare',
      _apply: (p) => {
        p.state.mainEl = toEl;
        p.setElementVisual(p.state.mainEl, p.state.subEl, ELEMENTS);
      }
    };
  }
}

// 组合名称查询（给 UI 用）
export function getComboLabel(mainEl, subEl) {
  if (!mainEl) return '未绑定元素';
  if (!subEl) return `${ELEMENTS[mainEl].main.name} · 单系专精`;
  const c = COMBO_NAMES[`${mainEl}|${subEl}`];
  return c ? c.name : `${ELEMENTS[mainEl].main.name} + ${ELEMENTS[subEl].sub.name}`;
}
