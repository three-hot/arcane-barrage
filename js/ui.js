import * as THREE from 'three';
import { clamp, fmtTime, rand } from './utils.js';
import { ELEMENTS } from './elements.js';

const $ = id => document.getElementById(id);

export function createUI() {
  const el = {
    hud: $('hud'), reticle: $('reticle'),
    hpFill: $('hpFill'), hpText: $('hpText'),
    spFill: $('spFill'), spText: $('spText'),
    xpFill: $('xpFill'), lvNum: $('lvNum'),
    waveInfo: $('waveInfo'), enemyCount: $('enemyCount'), timer: $('timer'),
    mainIcon: $('mainIcon'), mainName: $('mainName'),
    subIcon: $('subIcon'), subName: $('subName'),
    slotMain: $('slotMain'), slotSub: $('slotSub'),
    cdDash: $('cdDash'), cdBurst: $('cdBurst'), cdBlink: $('cdBlink'),
    comboWrap: $('comboWrap'), comboNum: $('comboNum'),
    floatLayer: $('floatLayer'),
    cardScreen: $('cardScreen'), cardRow: $('cardRow'),
    cardTitle: $('cardTitle'), cardSub: $('cardSub'),
    cinematic: $('cinematic'), cineText: $('cineText'),
    menu: $('menu'), result: $('result'),
    resultTitle: $('resultTitle'), resultStats: $('resultStats'),
    loading: $('loading'), chargeRing: $('chargeRing')
  };

  const floats = [];
  const tmp = new THREE.Vector3();
  let combo = 0, comboT = 0;

  function setHudVisible(v) {
    el.hud.classList.toggle('hidden', !v);
    el.reticle.classList.toggle('hidden', !v);
  }

  function updateBars(player) {
    const st = player.state;
    const hpPct = clamp(st.hp / st.maxHp, 0, 1);
    el.hpFill.style.transform = `scaleX(${hpPct})`;
    el.hpText.textContent = `${Math.ceil(st.hp)}/${Math.round(st.maxHp)}`;

    const spMax = Math.max(1, st.maxShield + st.mods.shieldMax);
    const spPct = clamp(st.shield / spMax, 0, 1);
    el.spFill.style.transform = `scaleX(${spPct})`;
    el.spText.textContent = `${Math.ceil(st.shield)}/${Math.round(st.maxShield + st.mods.shieldMax)}`;

    const xpPct = clamp(st.xp / st.xpNext, 0, 1);
    el.xpFill.style.transform = `scaleX(${xpPct})`;
    el.lvNum.textContent = st.level;
  }

  function updateSlots(player) {
    const st = player.state;
    if (st.mainEl) {
      const e = ELEMENTS[st.mainEl];
      el.mainIcon.textContent = e.main.icon;
      el.mainName.textContent = e.main.name;
      el.slotMain.style.setProperty('--accent', e.cssColor);
      el.slotMain.style.borderColor = e.cssColor;
      el.slotMain.style.boxShadow = `0 0 20px ${e.cssColor}55, inset 0 0 22px ${e.cssColor}22`;
    } else {
      el.mainIcon.textContent = '—';
      el.mainName.textContent = '未绑定';
      el.slotMain.style.borderColor = '';
      el.slotMain.style.boxShadow = '';
    }
    if (st.subEl) {
      const e = ELEMENTS[st.subEl];
      el.subIcon.textContent = e.sub.icon;
      el.subName.textContent = e.sub.name;
      el.slotSub.style.borderColor = e.cssColor;
      el.slotSub.style.boxShadow = `0 0 20px ${e.cssColor}44, inset 0 0 22px ${e.cssColor}18`;
    } else {
      el.subIcon.textContent = '+';
      el.subName.textContent = '未绑定';
      el.slotSub.style.borderColor = '';
      el.slotSub.style.boxShadow = '';
    }
  }

  function updateCooldowns(player) {
    const st = player.state;
    el.cdDash.style.height = `${clamp(st.dashCd / (st.dashMax * st.mods.dashCd), 0, 1) * 100}%`;
    el.cdBurst.style.height = `${clamp(st.burstCd / st.burstMax, 0, 1) * 100}%`;
    el.cdBlink.style.height = `${clamp(st.blinkCd / st.blinkMax, 0, 1) * 100}%`;
  }

  function updateTimer(t) { el.timer.textContent = fmtTime(t); }
  function updateWave(w, total) { el.waveInfo.textContent = `波次 ${w} / ${total}`; }
  function updateEnemyCount(n) { el.enemyCount.textContent = `剩余 ${n}`; }

  // ---- 准心 ----
  function updateReticle(x, y, charging) {
    el.reticle.style.transform = `translate(${x}px, ${y}px) translate(-50%,-50%)`;
    el.reticle.classList.toggle('charging', charging > 0);
    if (charging > 0) {
      el.chargeRing.style.background =
        `conic-gradient(var(--gold) ${charging * 360}deg, transparent ${charging * 360}deg)`;
    }
  }

  // ---- 飘字 ----
  function floatDamage(worldPos, amount, elKey, crit, scale = 1) {
    if (amount <= 0) return;
    const cls = crit ? 'crit' : (ELEMENTS[elKey] ? elKey : elKey === 'enemy' ? '' : '');
    const node = document.createElement('div');
    node.className = `dmg ${cls}`;
    node.textContent = (elKey === 'enemy' ? '-' : '') + amount;
    el.floatLayer.appendChild(node);
    floats.push({
      node, pos: worldPos.clone(), t: 0, dur: 0.85, scale,
      vx: rand(-26, 26), vy: rand(-118, -78), world: true
    });
  }

  function floatHeal(worldPos, amount) {
    if (amount <= 0) return;
    const node = document.createElement('div');
    node.className = 'dmg heal';
    node.textContent = `+${amount}`;
    el.floatLayer.appendChild(node);
    floats.push({ node, pos: worldPos.clone(), t: 0, dur: 0.9, scale: 1, vx: rand(-20, 20), vy: -96, world: true });
  }

  function updateFloats(dt, camera, renderer) {
    const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.t += dt;
      if (f.t >= f.dur) { f.node.remove(); floats.splice(i, 1); continue; }
      tmp.copy(f.pos);
      tmp.y += 1.6;
      tmp.project(camera);
      const sx = (tmp.x * 0.5 + 0.5) * w;
      const sy = (-tmp.y * 0.5 + 0.5) * h;
      const k = f.t / f.dur;
      const drift = f.vx * f.t;
      const rise = f.vy * f.t * 0.42;
      const pop = k < 0.18 ? 1 + (0.18 - k) * 3 : 1;
      f.node.style.transform = `translate(${sx + drift}px, ${sy + rise}px) translate(-50%,-50%) scale(${pop * f.scale})`;
      f.node.style.opacity = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
    }
  }

  // ---- 连击 ----
  function setCombo(n) {
    combo = n; comboT = 2.4;
    if (n >= 3) {
      el.comboWrap.classList.add('on');
      el.comboNum.textContent = n;
    }
  }
  function tickCombo(dt) {
    if (comboT > 0) {
      comboT -= dt;
      if (comboT <= 0) { el.comboWrap.classList.remove('on'); combo = 0; }
    }
  }

  // ---- 字幕 ----
  let cineTimer = null;
  function showText(text, opts = {}) {
    return new Promise(resolve => {
      el.cinematic.classList.remove('hidden');
      el.cineText.className = 'cine-text' + (opts.sub ? ' sub' : '');
      el.cineText.textContent = text;
      requestAnimationFrame(() => el.cineText.classList.add('on'));
      clearTimeout(cineTimer);
      cineTimer = setTimeout(() => {
        el.cineText.classList.remove('on');
        setTimeout(() => {
          el.cinematic.classList.add('hidden');
          resolve();
        }, 620);
      }, opts.dur ?? 1900);
    });
  }

  // ---- 选卡 ----
  function showCards(cards, level, onPick) {
    el.cardScreen.classList.remove('hidden');
    el.cardSub.textContent = `升级 · Lv ${level} · 选择一项力量`;
    el.cardRow.innerHTML = '';
    const accents = { fire: '#ff5a2b', wind: '#4fe3a1', thunder: '#b46cff', water: '#3aa0ff', wood: '#7ad14a' };
    const typeLabel = { main: '主位 · 弹体', sub: '辅位 · 残留', general: '通用 · 强化', evolve: '进化', convert: '转换' };

    cards.forEach((c, i) => {
      const d = document.createElement('div');
      d.className = 'card' + (c.rarity === 'rare' || c.rarity === 'legend' ? ' rare' : '');
      const accent = c.element ? accents[c.element] : '#8f7bff';
      d.style.setProperty('--accent', accent);
      d.innerHTML = `
        <div class="c-rarity">${c.rarity === 'legend' ? '质变' : c.rarity === 'rare' ? '稀有' : ''}</div>
        <div class="c-type">${typeLabel[c.type] || ''}</div>
        <div class="c-icon" style="color:${accent}">${c.icon}</div>
        <div class="c-name">${c.name}</div>
        <div class="c-desc">${c.desc}</div>`;
      d.addEventListener('click', () => {
        el.cardScreen.classList.add('hidden');
        onPick(c);
      });
      // 入场动画
      d.style.opacity = '0';
      d.style.transform = 'translateY(28px)';
      setTimeout(() => {
        d.style.transition = 'opacity .32s, transform .32s';
        d.style.opacity = '1';
        d.style.transform = 'translateY(0)';
      }, 60 + i * 90);
      el.cardRow.appendChild(d);
    });
  }

  function hideCards() { el.cardScreen.classList.add('hidden'); }

  // ---- 结算 ----
  function showResult(win, stats, level, combo) {
    el.result.classList.remove('hidden');
    el.resultTitle.textContent = win ? '元素之主归来' : '力量尚未回归';
    el.resultStats.innerHTML = `
      <div>存活时间 <b>${fmtTime(stats.timeAlive)}</b></div>
      <div>击杀 <b>${stats.kills}</b></div>
      <div>造成伤害 <b>${Math.round(stats.damageDealt).toLocaleString()}</b></div>
      <div>最终等级 <b>Lv ${level}</b></div>
      <div>最高连击 <b>${combo}</b></div>`;
  }

  function hideLoading() { el.loading.classList.add('hidden'); }
  function hideMenu() { el.menu.classList.add('hidden'); }
  function showMenu() { el.menu.classList.remove('hidden'); el.result.classList.add('hidden'); }

  return {
    el, setHudVisible, updateBars, updateSlots, updateCooldowns,
    updateTimer, updateWave, updateEnemyCount, updateReticle,
    floatDamage, floatHeal, updateFloats,
    setCombo, tickCombo,
    showText, showCards, hideCards, showResult, hideLoading, hideMenu, showMenu
  };
}
