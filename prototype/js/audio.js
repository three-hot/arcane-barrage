// Original Web Audio synthesis. All failure paths are silent and non-blocking.
const SETTINGS_KEY = 'arcane.audio.v1';
const EVENTS = {
  'ui.confirm': { priority: 2, bus: 'ui', cooldown: 0.08, notes: [[0, 660, 880, 0.07, 0.09, 'sine']] },
  'spell.fire': { priority: 1, bus: 'combat', cooldown: 0.10, notes: [[0, 420, 760, 0.075, 0.055, 'triangle']] },
  'combat.hit': { priority: 1, bus: 'combat', cooldown: 0.12, notes: [[0, 240, 150, 0.055, 0.065, 'triangle']] },
  'player.hurt': { priority: 4, bus: 'important', cooldown: 0.20, notes: [[0, 280, 140, 0.16, 0.13, 'triangle'], [0, 0, 0, 0.035, 0.025, 'noise']] },
  'progress.levelUp': { priority: 3, bus: 'important', cooldown: 0.60, notes: [[0, 523, 523, 0.1, 0.085, 'sine'], [0.08, 659, 659, 0.1, 0.085, 'sine'], [0.16, 784, 784, 0.18, 0.085, 'sine']] },
  'run.victory': { priority: 6, bus: 'important', cooldown: 1, notes: [[0, 523, 523, 0.15, 0.1, 'triangle'], [0.12, 659, 659, 0.15, 0.1, 'triangle'], [0.24, 784, 784, 0.15, 0.1, 'triangle'], [0.36, 1047, 1047, 0.30, 0.1, 'triangle']] },
  'run.defeat': { priority: 6, bus: 'important', cooldown: 1, notes: [[0, 392, 392, 0.16, 0.09, 'triangle'], [0.14, 330, 330, 0.16, 0.09, 'triangle'], [0.28, 262, 262, 0.28, 0.09, 'triangle']] },
  'boss.warning': { priority: 5, bus: 'important', cooldown: 0.80, notes: [[0, 330, 330, 0.1, 0.12, 'triangle'], [0.17, 440, 440, 0.1, 0.12, 'triangle']] }
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let muted = false, volume = 0.5;
try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
  if (saved) { muted = saved.muted === true; if (Number.isFinite(saved.volume)) volume = clamp(saved.volume, 0, 1); }
} catch {}
let context, master, compressor, analyser, buses, noise, unlocking;
let paused = false, endingPlayed = false, cancelEpoch = 0, warningUntil = 0, hurtUntil = 0;
const voices = new Set(), timers = new Set(), lastPlayed = new Map(), bossIds = new Set();
let ordinaryTimes = [];
const metrics = { played: {}, dropped: {}, maxVoices: 0, maxOrdinaryVoices: 0, unlockFailures: 0 };
const drop = reason => { metrics.dropped[reason] = (metrics.dropped[reason] || 0) + 1; return false; };
function persist() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ muted, volume })); } catch {} }
function notify() { try { document.dispatchEvent(new CustomEvent('arcane-audio-change')); } catch {} }
function hold(param, now) {
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
  else { const value = param.value; param.cancelScheduledValues(now); param.setValueAtTime(value, now); }
}
function release(voice) {
  if (!voices.delete(voice)) return;
  try { voice.source.disconnect(); voice.envelope.disconnect(); voice.filter?.disconnect(); } catch {}
}
function stopVoices(predicate, fade = 0.03) {
  if (!context) return;
  const now = context.currentTime;
  for (const voice of voices) if (predicate(voice) && !voice.stopping) {
    voice.stopping = true;
    try {
      hold(voice.envelope.gain, now);
      voice.envelope.gain.linearRampToValueAtTime(0, now + fade);
      voice.source.stop(voice.start > now ? now : now + fade + 0.001);
    } catch { release(voice); }
  }
}
function clearTimers() { for (const timer of timers) clearTimeout(timer); timers.clear(); }
function ready(event) { return context?.state === 'running' && !muted && volume > 0 && (!paused || event === 'ui.confirm'); }
function configureContext() {
  const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContextClass) return false;
  context = new AudioContextClass();
  master = context.createGain(); master.gain.value = muted ? 0 : volume;
  compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -18; compressor.knee.value = 12;
  compressor.ratio.value = 8; compressor.attack.value = 0.003; compressor.release.value = 0.12;
  analyser = context.createAnalyser(); analyser.fftSize = 256;
  master.connect(compressor); compressor.connect(analyser); analyser.connect(context.destination);
  buses = {};
  for (const [name, value] of Object.entries({ ui: 0.7, combat: 0.65, important: 0.85 })) {
    const gain = context.createGain(); gain.gain.value = value; gain.connect(master); buses[name] = gain;
  }
  noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.1), context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * 0.25;
  return true;
}
function unlock() {
  try {
    if (!context && !configureContext()) return Promise.resolve(false);
    if (context.state === 'running') return Promise.resolve(true);
    if (!unlocking) unlocking = context.resume().then(() => context.state === 'running').catch(() => {
      metrics.unlockFailures++; return false;
    }).finally(() => { unlocking = null; });
    return unlocking;
  } catch { metrics.unlockFailures++; return Promise.resolve(false); }
}
function note(def, event, spec, options, offset) {
  const now = context.currentTime;
  const [delay, f0, f1, duration, peak, type] = def;
  const start = now + delay + offset, end = start + duration;
  const source = type === 'noise' ? context.createBufferSource() : context.createOscillator();
  const envelope = context.createGain(); let filter;
  if (type === 'noise') {
    source.buffer = noise; filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 1800;
    source.connect(filter); filter.connect(envelope);
  } else {
    source.type = type;
    const elementRatio = event === 'spell.fire' ? ({ fire: 0.85, wind: 1.2, thunder: 1.1, water: 0.95, wood: 0.75, earth: 0.65 }[options.element] || 1) : 1;
    const micro = spec.priority <= 1 ? 0.98 + Math.random() * 0.04 : 1;
    source.frequency.setValueAtTime(clamp(f0 * elementRatio * micro, 40, 2200), start);
    source.frequency.linearRampToValueAtTime(clamp(f1 * elementRatio * micro, 40, 2200), end);
    source.connect(envelope);
  }
  envelope.connect(buses[spec.bus]); envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(peak, start + Math.min(0.005, duration * 0.2));
  envelope.gain.linearRampToValueAtTime(0, end);
  const voice = { source, envelope, filter, start, end, priority: spec.priority, event, ordinary: spec.priority <= 2, stopping: false };
  voices.add(voice); source.onended = () => release(voice);
  source.start(start); source.stop(end + 0.004);
  metrics.maxVoices = Math.max(metrics.maxVoices, voices.size);
  metrics.maxOrdinaryVoices = Math.max(metrics.maxOrdinaryVoices, [...voices].filter(v => v.ordinary).length);
}
function duck(event) {
  const now = context.currentTime;
  if (event === 'player.hurt') hurtUntil = Math.max(hurtUntil, now + 0.18);
  if (event === 'boss.warning') warningUntil = Math.max(warningUntil, now + 0.42);
  const factor = now < warningUntil ? 0.25 : now < hurtUntil ? 0.35 : 1;
  const until = Math.max(hurtUntil, warningUntil, now);
  hold(buses.combat.gain, now); buses.combat.gain.linearRampToValueAtTime(0.65 * factor, now + 0.01);
  buses.combat.gain.setValueAtTime(0.65 * factor, until); buses.combat.gain.linearRampToValueAtTime(0.65, until + 0.08);
  const bothUntil = Math.min(hurtUntil, warningUntil);
  hold(buses.important.gain, now); buses.important.gain.linearRampToValueAtTime(now < bothUntil ? 0.85 * 0.75 : 0.85, now + 0.01);
  if (bothUntil > now) buses.important.gain.linearRampToValueAtTime(0.85, bothUntil + 0.03);
}
function schedule(event, options, spec, notes, epoch, offset = 0) {
  if (epoch !== cancelEpoch || !ready(event)) return drop('cancelled');
  const ordinaryCount = [...voices].filter(v => v.ordinary).length;
  if (voices.size + notes.length > 12 || spec.priority <= 2 && ordinaryCount + notes.length > 6) return drop('voices');
  try {
    for (const def of notes) note(def, event, spec, options, offset);
    metrics.played[event] = (metrics.played[event] || 0) + 1;
    if (event === 'player.hurt' || event === 'boss.warning') duck(event);
    return true;
  } catch { return drop('audio-failure'); }
}
function play(event, options = {}) {
  try {
    const spec = EVENTS[event]; if (!spec) return drop('unknown-event');
    if (!ready(event)) return drop('not-ready');
    const now = context.currentTime;
    if (event.startsWith('run.') && endingPlayed) return drop('duplicate-ending');
    if (now - (lastPlayed.get(event) ?? -Infinity) < spec.cooldown) return drop('cooldown');
    if (event === 'boss.warning' && options.bossAttackId && bossIds.has(options.bossAttackId)) return drop('duplicate-boss');
    ordinaryTimes = ordinaryTimes.filter(t => now - t < 1);
    if (spec.priority <= 2 && ordinaryTimes.length >= 20) return drop('event-rate');
    let offset = 0;
    if (event === 'progress.levelUp' && warningUntil > now) { offset = warningUntil - now; if (offset > 0.4) return drop('warning-priority'); }
    let notes = spec.notes;
    if (event === 'combat.hit' && options.critical) notes = [...notes, [0, 900, 900, 0.045, 0.025, 'sine']];
    lastPlayed.set(event, now);
    if (spec.priority <= 2) ordinaryTimes.push(now);
    if (event === 'boss.warning' && options.bossAttackId) { bossIds.add(options.bossAttackId); if (bossIds.size > 128) bossIds.delete(bossIds.values().next().value); }
    if (event.startsWith('run.')) { endingPlayed = true; cancelEpoch++; clearTimers(); stopVoices(v => v.event !== 'ui.confirm', 0.01); }
    const epoch = cancelEpoch;
    if (voices.size + notes.length > 12 || event.startsWith('run.')) {
      if (spec.priority <= 2) return drop('voices');
      const candidates = [...voices].filter(v => v.priority < spec.priority && !v.stopping).sort((a, b) => a.priority - b.priority);
      const needed = Math.max(0, voices.size + notes.length - 12);
      const selected = new Set(candidates.slice(0, needed)); stopVoices(v => selected.has(v), 0.01);
      const timer = setTimeout(() => { timers.delete(timer); schedule(event, options, spec, notes, epoch, offset); }, 18);
      timers.add(timer); return true;
    }
    return schedule(event, options, spec, notes, epoch, offset);
  } catch { return drop('audio-failure'); }
}
function setMuted(value) {
  muted = Boolean(value); persist(); notify();
  if (master) { const now = context.currentTime; hold(master.gain, now); master.gain.linearRampToValueAtTime(muted ? 0 : volume, now + 0.02); }
  if (muted) { cancelEpoch++; clearTimers(); stopVoices(() => true, 0.02); }
}
function setVolume(value) {
  if (!Number.isFinite(value)) return;
  volume = clamp(value, 0, 1); persist(); notify();
  if (master) { const now = context.currentTime; hold(master.gain, now); master.gain.linearRampToValueAtTime(muted ? 0 : volume, now + 0.02); }
  if (!volume) { cancelEpoch++; clearTimers(); stopVoices(() => true, 0.02); }
}
function cancelCombat() {
  cancelEpoch++; clearTimers(); stopVoices(v => v.event !== 'ui.confirm', 0.03);
  if (buses) { const now = context.currentTime; hold(buses.combat.gain, now); buses.combat.gain.linearRampToValueAtTime(0.65, now + 0.03); }
  if (buses) { const now = context.currentTime; hold(buses.important.gain, now); buses.important.gain.linearRampToValueAtTime(0.85, now + 0.03); }
  warningUntil = 0; hurtUntil = 0;
}
function setPaused(value) { paused = Boolean(value); if (paused) cancelCombat(); }
function resetRun() {
  cancelCombat(); endingPlayed = false; bossIds.clear(); paused = false;
  for (const event of Object.keys(EVENTS)) if (EVENTS[event].priority > 2) lastPlayed.delete(event);
}
function getState() {
  return { supported: Boolean(globalThis.AudioContext || globalThis.webkitAudioContext), state: context?.state || 'locked', muted, volume, paused,
    voices: voices.size, ordinaryVoices: [...voices].filter(v => v.ordinary).length, pendingEvents: timers.size,
    ...metrics, played: { ...metrics.played }, dropped: { ...metrics.dropped } };
}
function samplePeak() {
  if (!analyser) return 0;
  const data = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(data);
  return data.reduce((peak, v) => Math.max(peak, Math.abs(v)), 0);
}
export const audio = { unlock, play, setMuted, setVolume, cancelCombat, setPaused, resetRun, getState, samplePeak };
