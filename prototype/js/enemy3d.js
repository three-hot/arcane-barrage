import * as THREE from 'three';
import { makeSprite, makeShadow } from './pixel-sprites.js';
import { artTexture } from './original-art.js';
import { kaykitEnabled, buildKaykitEnemy, animateKaykit, releaseKaykit } from './kaykit.js';

export const ENEMY_VARIANTS = Object.freeze(Object.fromEntries(Object.entries({"mo_slime":{"enemyRef":"en_slime","threat":"charger","tier":"normal","height":0.9,"color":15899504,"accent":16734763},"mo_boar":{"enemyRef":"en_boar","threat":"charger","tier":"normal","height":1.1,"color":12886635,"accent":13214247},"mo_knight":{"enemyRef":"en_knight","threat":"charger","tier":"elite","height":2.0,"color":9545662,"accent":13214247},"mo_wisp":{"enemyRef":"en_wisp","threat":"orbiter","tier":"normal","height":1.3,"color":9166268,"accent":5235617},"mo_dart":{"enemyRef":"en_dart","threat":"orbiter","tier":"normal","height":1.5,"color":6471335,"accent":8257476},"mo_storm":{"enemyRef":"en_storm","threat":"orbiter","tier":"elite","height":1.8,"color":7720901,"accent":8257476},"mo_warden":{"enemyRef":"en_warden","threat":"barrage","tier":"normal","height":1.6,"color":12098271,"accent":11824383},"mo_prism":{"enemyRef":"en_prism","threat":"barrage","tier":"normal","height":1.4,"color":8634332,"accent":3842303},"mo_turret":{"enemyRef":"en_turret","threat":"barrage","tier":"elite","height":3.0,"color":10128330,"accent":13936127},"mo_sprout":{"enemyRef":"en_sprout","threat":"summoner","tier":"normal","height":1.2,"color":11127922,"accent":8048970},"mo_shaman":{"enemyRef":"en_shaman","threat":"summoner","tier":"normal","height":1.6,"color":9418635,"accent":11595898},"mo_hive":{"enemyRef":"en_hive","threat":"summoner","tier":"elite","height":2.2,"color":9743720,"accent":10873455},"mo_golem":{"enemyRef":"en_golem","threat":"trapper","tier":"normal","height":1.8,"color":12955011,"accent":13214247},"mo_hedge":{"enemyRef":"en_hedge","threat":"trapper","tier":"normal","height":1.0,"color":11781758,"accent":10873455},"mo_mine":{"enemyRef":"en_mine","threat":"trapper","tier":"elite","height":2.6,"color":13863798,"accent":16734763},"mo_mirror":{"enemyRef":"en_mirror","threat":"reflector","tier":"normal","height":1.7,"color":9088709,"accent":8244479},"mo_shell":{"enemyRef":"en_shell","threat":"reflector","tier":"normal","height":1.4,"color":7587794,"accent":6543615},"mo_prismlord":{"enemyRef":"en_prismlord","threat":"reflector","tier":"elite","height":2.2,"color":10203100,"accent":8244479},"mo_boss_five":{"enemyRef":"en_boss_five","threat":"boss","tier":"boss","height":3.2,"color":11639499,"accent":16765788},"mo_boss_guardian":{"enemyRef":"en_boss_guardian","threat":"boss","tier":"boss","height":2.4,"color":12955759,"accent":16765788}}).map(([id, def]) => [id, Object.freeze(def)])));
function resolveVariant(value) {
  if (typeof value !== 'string') return null;
  const id = value.startsWith('mo_') ? value : 'mo_' + value.replace(/^en_/, '');
  return ENEMY_VARIANTS[id] ? id : null;
}
const defaults = {charger:'mo_boar', orbiter:'mo_wisp', barrage:'mo_warden', summoner:'mo_shaman', trapper:'mo_golem', reflector:'mo_mirror', boss:'mo_boss_five', guardian:'mo_boss_guardian'};
// Four checked illustrations are reused by threat family; size still reflects variant.
const artByThreat = {charger:'trapper', orbiter:'orbiter', barrage:'barrage', summoner:'orbiter', trapper:'trapper', reflector:'reflector', boss:'barrage'};
const aspect = {orbiter:564/512, barrage:642/512, trapper:749/512, reflector:555/512};
export function buildEnemy(threat = 'charger', options = {}) {
  const variant = resolveVariant(options.variant) || resolveVariant(threat) || defaults[threat] || 'mo_wisp';
  const def = ENEMY_VARIANTS[variant];
  const bossKind = variant === 'mo_boss_guardian' ? 'guardian' : variant === 'mo_boss_five' ? 'final' : options.boss || null;
  const height = options.height || def.height;
  // Only one enemy appearance is replaced in this sample: ordinary chargers.
  if (kaykitEnabled && def.threat === 'charger' && !bossKind) return buildKaykitEnemy({ ...options, variant, height: Math.max(1.65, height) });
  const art = bossKind === 'guardian' ? 'reflector' : (artByThreat[def.threat] || 'orbiter');
  const root = new THREE.Group(); root.name = `enemy3d:${variant}`;
  const sprite = makeSprite(artTexture(art), height * aspect[art], height);
  const shadow = makeShadow(options.radius || (bossKind ? 1.1 : 0.65));
  root.add(shadow, sprite);
  root.userData.enemyRig = {sprite, variant, def, height, art, phase:options.phase ?? Math.random()*Math.PI*2, clock:0};
  root.userData.variant=variant; root.userData.bossKind=bossKind; root.userData.visualClass=variant;
  return root;
}
export function animateEnemy(root, dt, state = {}) {
  if (root.userData.kaykitRig) return animateKaykit(root.userData.kaykitRig, dt, state);
  const data = root.userData.enemyRig; if (!data) return;
  data.clock += Math.max(0, dt);
  const time = (state.time ?? data.clock) + data.phase;
  const moving = !state.paralyzed && (state.speed || 0) > 0.05;
  const hovering = data.art === 'orbiter' || data.art === 'barrage';
  data.sprite.position.y = hovering ? 0.08 + Math.sin(time*3)*0.06 : moving ? Math.abs(Math.sin(time*9))*0.05 : 0;
  data.sprite.material.rotation = state.state === 'telegraph' ? -0.10 : state.state === 'charge' ? 0.12 : moving ? Math.sin(time*9)*0.025 : 0;
  data.sprite.material.color.setHex((state.hitFlash || 0) > 0 ? 0xff8888 : state.paralyzed ? 0xb4d6ff : 0xffffff);
}
export function releaseEnemy(root) {
  if (root.userData.kaykitRig) return releaseKaykit(root.userData.kaykitRig);
  if (root.userData.enemyRig) root.userData.enemyRig.sprite.material.dispose();
  root.removeFromParent();
}
