import assert from 'node:assert/strict';
import { createProgression, rollOffers, firstSubOffers, advancePlayerLevel, applyOffer, advanceArea, defeatFinalBoss,
  canSwitchSub, switchSub, tickProgression, eligibleCards, deriveSpellStats,
  CARD_POOL, DEFERRED_CARDS, effectiveCombatMods, SPECIALIZATIONS, chooseSpecialization } from '../js/progression.js';
let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`PASS ${name}`); };
// Existing effect tests isolate individual cards; branch eligibility is tested separately below.
const take = (state, id) => {
  const path = SPECIALIZATIONS[state.mainElement]?.find(p => p.cards.includes(id));
  const isolated = path ? { ...state, specialization: path.id } : state;
  return applyOffer({ ...isolated, offers: eligibleCards(isolated).filter(c => c.id === id) }, id);
};
check('early starter and level milestones survive region changes', () => {
  const base=createProgression('wood');
  assert.throws(()=>firstSubOffers(base));
  const two=advancePlayerLevel(base,2), options=firstSubOffers(two);
  assert.equal(base.mainLevel,1);
  assert.equal(new Set(options.offers.map(c=>c.element)).size,6);
  const equipped=switchSub(applyOffer(options,'se_water',options.offerSerial),'water');
  assert.equal(equipped.subLevel,1); assert.throws(()=>firstSubOffers(equipped));
  for(const [level,expected] of [[3,2],[4,3],[6,4],[9,5],[12,6],[16,7],[20,7]])
    assert.equal(advancePlayerLevel(equipped,level).mainLevel,expected);
  assert.equal(advanceArea(advancePlayerLevel(equipped,16),1).mainLevel,7);
});
check('input validation', () => assert.throws(() => createProgression('lightning')));
check('initial offers are unique, deterministic, immutable and contain unlock', () => {
  const st = createProgression('fire'), before = JSON.stringify(st);
  const offer = rollOffers(st, () => 0.5);
  assert.equal(JSON.stringify(st), before);
  assert.equal(offer.offers.length, 3);
  assert.equal(new Set(offer.offers.map(c => c.id)).size, 3);
  assert.ok(offer.offers.some(c => c.type === 'sub_element'));
  assert.deepEqual(rollOffers(offer, () => 0), offer);
});
check('unlock does not equip, level zero cannot switch', () => {
  const st = take(createProgression('fire'), 'se_fire');
  assert.deepEqual(st.unlockedSubs, ['fire']);
  assert.equal(st.subElement, null);
  assert.equal(st.subLevel, 0);
  assert.equal(canSwitchSub(st, 'fire').reason, 'main-level');
  assert.throws(() => switchSub(st, 'fire'));
  assert.ok(!eligibleCards(st).some(c => c.type === 'sub_level'));
});
check('main lock, same-element fusion and cooldown', () => {
  let st = advanceArea(take(createProgression('fire'), 'se_fire'), 1);
  st = switchSub(st, 'fire');
  assert.equal(st.subLevel, 1);
  assert.equal(st.switchCooldown, 12);
  assert.equal(st.switchLock, 0.5);
  assert.equal(st.mainElement, 'fire');
  assert.equal(deriveSpellStats(st, { damage: 10, cd: 1, speed: 1, radius: 1 }).fusion, true);
  assert.equal(tickProgression(st, 0.6).switchLock, 0);
});
check('switch retains skill stacks and slot level, clears residual generation', () => {
  let st = advanceArea(take(take(createProgression('fire'), 'se_fire'), 'se_water'), 1);
  st = switchSub(st, 'fire');
  st = take(st, 'ss_12');
  st = switchSub(tickProgression(st, 12), 'water');
  assert.equal(st.subLevel, 1);
  assert.equal(st.mods.subPower, 0.15);
  assert.equal(st.cardStacks.ss_12, 1);
  assert.equal(st.clearResidualSerial, 2);
});
check('maxStack and stale choice reject; not a Set', () => {
  let st = take(take(createProgression('fire'), 'g_01'), 'g_01');
  assert.equal(st.cardStacks.g_01, 2);
  assert.ok(!eligibleCards(st).some(c => c.id === 'g_01'));
  assert.throws(() => applyOffer(st, 'g_01'));
  assert.throws(() => applyOffer(rollOffers(st, () => 0), 'not-offered'));
});
check('sub effects are offered only for elements that can realize every effect', () => {
  let st = switchSub(advanceArea(take(createProgression('fire'), 'se_water'), 1), 'water');
  let ids = eligibleCards(st).map(c => c.id);
  assert.ok(!ids.includes('ss_02'));
  assert.ok(!ids.includes('ss_06'));
  assert.ok(!ids.includes('ss_07'));
  assert.ok(ids.includes('ss_12'));
  st = advanceArea(st, 2);
  assert.ok(!eligibleCards(st).some(c => c.id === 'sl_05'));
});
check('sub-level cap, +2 headroom, full slot still offers skills', () => {
  let st = switchSub(advanceArea(take(createProgression('earth'), 'se_water'), 1), 'water');
  assert.ok(!eligibleCards(st).some(c => c.type === 'sub_level'));
  assert.ok(eligibleCards(st).some(c => c.type === 'sub_skill'));
  st = advanceArea(st, 2);
  assert.ok(!eligibleCards(st).some(c => c.id === 'sl_03'));
  st = advanceArea(st, 3);
  assert.ok(eligibleCards(st).some(c => c.id === 'sl_03'));
  st = take(st, 'sl_03');
  assert.equal(st.subLevel, 3);
});
check('ordered and idempotent region rewards plus final boss', () => {
  let st = createProgression('wood');
  assert.throws(() => advanceArea(st, 2));
  assert.throws(() => defeatFinalBoss(st));
  for (let i = 1; i <= 5; i++) st = advanceArea(st, i);
  assert.equal(st.mainLevel, 6);
  assert.equal(advanceArea(st, 5).mainLevel, 6);
  st = defeatFinalBoss(st);
  assert.equal(st.mainLevel, 7);
  assert.equal(defeatFinalBoss(st).mainLevel, 7);
});
check('health changes are effective and bounded', () => {
  let st = { ...createProgression('earth'), hp: 30 };
  st = take(st, 'g_06');
  assert.equal(st.maxHp, 125);
  assert.equal(st.hp, 55);
  st = take(st, 'g_17');
  assert.equal(st.hp, 111.25);
  st = advanceArea(advanceArea(st, 1), 2);
  st = take(st, 'ms_earth_04');
  assert.equal(st.maxHp, 147.5);
  assert.equal(st.hp, 133.75);
});
check('derived attacks honor card descriptions and empty-slot compensation', () => {
  let st = take(take(createProgression('fire'), 'g_02'), 'g_01');
  const stats = deriveSpellStats(st, { damage: 10, cd: 1, speed: 2, radius: 1, splash: 2 });
  assert.equal(stats.cd, 0.86);
  assert.ok(Math.abs(stats.damage - 14.56) < 1e-9);
});
check('six builds have 34 legal upgrades; pool never exposes unsupported effects', () => {
  assert.equal(CARD_POOL.length + DEFERRED_CARDS.length, 78);
  for (const element of ['fire','wind','thunder','water','wood','earth']) {
    let st = createProgression(element), seed = 17;
    const rng = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 34; i++) {
      const area = Math.min(5, Math.floor(i / 6.8));
      if (area > st.completedAreas.length) st = advanceArea(st, area);
      if (!st.subElement && st.unlockedSubs.length && st.mainLevel >= 2) st = switchSub(st, st.unlockedSubs[0]);
      if (st.mainLevel >= 3 && !st.specialization) st = chooseSpecialization(st, SPECIALIZATIONS[element][0].id);
      st = rollOffers(st, rng);
      assert.equal(st.offers.length, 3);
      st = applyOffer(st, st.offers[0].id);
      assert.equal(st.mainElement, element);
      assert.ok(st.subLevel <= st.mainLevel - 1);
    }
  }
});
check('F10 eleven-card expansion remains available with exact effects', () => {
  const additions = {
    ms_fire_02: ['mainBurnOnHit', 1], ms_fire_03: ['fireTrailOnHit', 1],
    ms_water_02: ['slowPower', 0.15], ms_water_04: ['hitShield', 8],
    ms_wood_03: ['mainVineOnHit', 1], sl_04: ['slotSkillPower', 0.1],
    sl_06: ['resonanceGain', 0.1], ss_01: ['subExplode', 1],
    ss_03: ['subTargets', 1], ss_08: ['subRepeatChance', 0.2], g_24: ['overloadDur', 5]
  };
  assert.equal(CARD_POOL.length, 78);
  assert.equal(DEFERRED_CARDS.length, 0);
  for (const [id, [stat, value]] of Object.entries(additions)) {
    const card = CARD_POOL.find(c => c.id === id);
    assert.ok(card, id);
    let st = createProgression(card.require?.mainElement || 'fire');
    for (let area = 1; area <= 4; area++) st = advanceArea(st, area);
    if (card.type === 'sub_skill' || card.type === 'sub_level') {
      st = take(st, 'se_fire');
      st = switchSub(st, 'fire');
    }
    const before = JSON.stringify(st);
    const result = take(st, id);
    assert.equal(JSON.stringify(st), before, `${id}: immutable`);
    assert.equal(result.mods[stat], value, `${id}: exact stat`);
    assert.equal(result.cardStacks[id], 1, `${id}: counted`);
    if (card.type === 'sub_level') assert.equal(result.subLevel, 2, `${id}: level and stat both apply`);
  }
});
check('F10 slot effects survive sub switching without changing main identity', () => {
  let st = createProgression('water');
  for (let area = 1; area <= 3; area++) st = advanceArea(st, area);
  st = take(take(st, 'se_fire'), 'se_wood');
  st = switchSub(st, 'fire');
  st = take(take(take(st, 'ss_01'), 'ss_03'), 'ss_08');
  st = take(take(st, 'sl_04'), 'sl_06');
  st = switchSub(tickProgression(st, 12), 'wood');
  assert.equal(st.subLevel, 3);
  assert.equal(st.mods.subExplode, 1);
  assert.equal(st.mods.subTargets, 1);
  assert.equal(st.mods.subRepeatChance, 0.2);
  assert.equal(st.mods.slotSkillPower, 0.1);
  assert.equal(st.mods.resonanceGain, 0.1);
  assert.equal(st.mainElement, 'water');
  assert.ok(!eligibleCards(st).some(c => c.id === 'ev_fire'));
});
check('evolution foundation is gated by owned card and current same-element sub', () => {
  for (const el of ['fire','wind','thunder','water','wood','earth']) {
    const st = { ...createProgression(el), subElement: el, subLevel: 1,
      cardStacks: { [`ev_${el}`]: 1 }, evolutions: { [el]: `ev_${el}` } };
    const raw = JSON.stringify(st);
    const active = effectiveCombatMods(st);
    const switched = { ...st, subElement: el === 'fire' ? 'water' : 'fire' };
    assert.deepEqual(effectiveCombatMods(switched), st.mods);
    const base = { damage: 10, cd: 1, speed: 1, radius: 1, pierce: 2, bounce: 2 };
    const stats = deriveSpellStats(st, base);
    const inactive = deriveSpellStats(switched, base);
    if (el === 'wind') { assert.equal(stats.pierce, Infinity); assert.equal(inactive.pierce, 2); }
    if (el === 'thunder') { assert.equal(stats.bounce, Infinity); assert.equal(inactive.bounce, 2); }
    if (el === 'water') { assert.ok(Math.abs(stats.radius ** 3 - 1.8) < 1e-9); assert.equal(inactive.radius, 1); }
    assert.ok(Object.keys(active).length > 0);
    assert.equal(JSON.stringify(st), raw);
  }
});
check('F19 batch one exact effects, second stacks and immutable main prerequisites', () => {
  const additions = {
    ms_thunder_04: ['staticChance', 0.25], ms_wood_04: ['thornArmor', 0.3],
    ms_wind_03: ['pierceVuln', 0.15], ms_wind_05: ['consecutiveBonus', 0.12],
    ms_fire_04: ['burstEveryN', 5], ms_fire_05: ['splashChain', 1]
  };
  for (const [id, [stat, value]] of Object.entries(additions)) {
    const card = CARD_POOL.find(c => c.id === id);
    let st = createProgression(card.element);
    assert.ok(!eligibleCards(st).some(c => c.id === id));
    for (let a = 1; a <= 4; a++) st = advanceArea(st, a);
    const before = JSON.stringify(st);
    const first = take(st, id);
    assert.equal(JSON.stringify(st), before);
    assert.equal(first.mods[stat], value);
    if (id === 'ms_fire_04') {
      assert.equal(card.maxStack, 1);
      assert.ok(!eligibleCards(first).some(c => c.id === id));
      assert.throws(() => take(first, id));
    } else {
      const second = take(first, id);
      assert.equal(second.mods[stat], value * 2);
      assert.equal(second.cardStacks[id], 2);
      assert.ok(!eligibleCards(second).some(c => c.id === id));
    }
    assert.equal(first.mainElement, card.element);
  }
});
check('F19 periodic cards are one-time and keep fixed positive intervals', () => {
  for (const [id, stat, interval] of [['ms_thunder_05','periodicLightning',8], ['ms_water_05','tideEveryN',6], ['ms_earth_05','quakeEveryN',10]]) {
    const card = CARD_POOL.find(c => c.id === id);
    let st = createProgression(card.element);
    assert.ok(!eligibleCards(st).some(c => c.id === id));
    for (let area = 1; area <= 4; area++) st = advanceArea(st, area);
    st = take(st, id);
    assert.equal(st.mods[stat], interval);
    assert.equal(card.maxStack, 1);
    assert.ok(!eligibleCards(st).some(c => c.id === id));
    assert.throws(() => take(st, id));
  }
});
check('F19 projectile and zone cards preserve explicit stack limits and source element', () => {
  const cards = { ms_wind_04: 'boomerang', ms_thunder_03: 'bounceTrail', ms_water_03: 'waterVortex', ms_earth_03: 'earthSpike', ms_earth_02: 'stoneWall' };
  for (const [id, stat] of Object.entries(cards)) {
    const card = CARD_POOL.find(c => c.id === id);
    let st = createProgression(card.element);
    if (card.require.mainLevelMin) assert.ok(!eligibleCards(st).some(c => c.id === id));
    for (let area = 1; area <= 4; area++) st = advanceArea(st, area);
    const input = JSON.stringify(st);
    st = take(st, id);
    assert.equal(st.mods[stat], 1);
    assert.equal(JSON.parse(input).cardStacks[id], undefined);
    if (id === 'ms_wind_04') {
      assert.equal(card.maxStack, 1);
      assert.throws(() => take(st, id));
    } else {
      st = take(st, id);
      assert.equal(st.mods[stat], 2);
      assert.throws(() => take(st, id));
    }
    assert.equal(st.mainElement, card.element);
  }
});
check('F19 sub interval and focus stacking, element eligibility and retention', () => {
  for (const element of ['fire','wind','thunder','water','wood','earth']) {
    let st = createProgression('fire');
    for (let area = 1; area <= 3; area++) st = advanceArea(st, area);
    st = switchSub(take(st, `se_${element}`), element);
    assert.ok(eligibleCards(st).some(c => c.id === 'ss_05'));
    const focusAllowed = ['fire','wind','wood','earth'].includes(element);
    assert.equal(eligibleCards(st).some(c => c.id === 'ss_09'), focusAllowed);
    st = take(take(st, 'ss_05'), 'ss_05');
    assert.ok(Math.abs(st.mods.subInterval - 0.7225) < 1e-12);
    assert.throws(() => take(st, 'ss_05'));
    if (focusAllowed) {
      st = take(take(st, 'ss_09'), 'ss_09');
      assert.equal(st.mods.subFocus, 0.4);
      assert.throws(() => take(st, 'ss_09'));
      const other = element === 'earth' ? 'fire' : 'earth';
      if (!st.unlockedSubs.includes(other)) st = take(st, `se_${other}`);
      st = switchSub(tickProgression(st, 12), other);
      assert.equal(st.mods.subFocus, 0.4);
      assert.equal(st.cardStacks.ss_09, 2);
    }
  }
});
check('F19 expiry and echo respect element semantics and selection caps', () => {
  for (const element of ['fire','wind','thunder','water','wood','earth']) {
    let st = advanceArea(take(createProgression('fire'), `se_${element}`), 1);
    st = switchSub(st, element);
    const canDetonate = element !== 'water';
    const canEcho = ['wind','wood','earth'].includes(element);
    assert.equal(eligibleCards(st).some(c => c.id === 'ss_10'), canDetonate);
    assert.equal(eligibleCards(st).some(c => c.id === 'ss_11'), canEcho);
    if (canDetonate) {
      st = take(take(st, 'ss_10'), 'ss_10');
      assert.equal(st.mods.subDetonate, 2);
      assert.throws(() => take(st, 'ss_10'));
    }
    if (canEcho) {
      st = take(st, 'ss_11');
      assert.equal(st.mods.subEcho, 1);
      assert.equal(CARD_POOL.find(c => c.id === 'ss_11').maxStack, 1);
      assert.throws(() => take(st, 'ss_11'));
    }
  }
});
check('F19 water wood earth evolution ownership and active gates are reversible', () => {
  for (const [element, stat] of [['water','deepWaterOnHit'], ['wood','vineAutoGrow'], ['earth','earthRingOnInterval']]) {
    let st = advanceArea(take(createProgression(element), `se_${element}`), 1);
    assert.ok(!eligibleCards(st).some(c => c.id === `ev_${element}`));
    st = switchSub(st, element);
    const before = JSON.stringify(st.mods);
    st = take(st, `ev_${element}`);
    assert.equal(st.evolutions[element], `ev_${element}`);
    assert.equal(st.cardStacks[`ev_${element}`], 1);
    assert.equal(JSON.stringify(st.mods), before);
    assert.equal(effectiveCombatMods(st)[stat], 1);
    assert.throws(() => take(st, `ev_${element}`));
    st = take(st, 'se_fire');
    st = switchSub(tickProgression(st, 12), 'fire');
    assert.equal(effectiveCombatMods(st)[stat], undefined);
    assert.equal(st.cardStacks[`ev_${element}`], 1);
    st = switchSub(tickProgression(st, 12), element);
    assert.equal(effectiveCombatMods(st)[stat], 1);
    assert.ok(!eligibleCards(st).some(c => c.id === `ev_${element}`));
  }
});
check('F19 all six evolutions select once, gate by identity and preserve finite serialized state', () => {
  for (const element of ['fire','wind','thunder','water','wood','earth']) {
    let st = createProgression(element);
    assert.ok(!eligibleCards(st).some(c => c.type === 'evolve'));
    st = switchSub(advanceArea(take(st, `se_${element}`), 1), element);
    const originalMods = JSON.stringify(st.mods);
    st = take(st, `ev_${element}`);
    assert.equal(st.evolutions[element], `ev_${element}`);
    assert.equal(JSON.stringify(st.mods), originalMods);
    assert.throws(() => take(st, `ev_${element}`));
    const active = effectiveCombatMods(st);
    if (element === 'fire') assert.equal(active.burnMaxStacks, Infinity);
    assert.deepEqual(JSON.parse(JSON.stringify(st)), st);
    const other = element === 'fire' ? 'water' : 'fire';
    st = take(st, `se_${other}`);
    st = switchSub(tickProgression(st, 12), other);
    assert.deepEqual(effectiveCombatMods(st), st.mods);
    assert.equal(st.cardStacks[`ev_${element}`], 1);
    st = switchSub(tickProgression(st, 12), element);
    assert.ok(!eligibleCards(st).some(c => c.id === `ev_${element}`));
    assert.equal(st.evolutions[element], `ev_${element}`);
  }
});

check('six elements each offer exclusive specializations and grant the anchor', () => {
  for (const [element, paths] of Object.entries(SPECIALIZATIONS)) {
    const initial = createProgression(element);
    for (const path of paths) for (const id of path.cards) assert.ok(!eligibleCards(initial).some(c => c.id === id));
    assert.throws(() => chooseSpecialization(initial, paths[0].id));
    const ready = advanceArea(advanceArea(initial, 1), 2);
    for (const path of paths) {
      const chosen = chooseSpecialization(ready, path.id);
      assert.equal(chosen.cardStacks[path.cards[0]], 1);
      assert.equal(chosen.choicesTaken, 0);
      assert.throws(() => chooseSpecialization(chosen, path.id));
      for (const other of paths.filter(p => p.id !== path.id)) for (const id of other.cards)
        assert.ok(!eligibleCards(chosen).some(c => c.id === id));
      assert.equal(createProgression(element).specialization, null);
    }
  }
});
console.log(JSON.stringify({ passed, enabled: CARD_POOL.length, deferred: DEFERRED_CARDS.length }));
