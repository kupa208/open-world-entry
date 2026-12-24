// Synthesised WebAudio sound: no audio files. A soft pentatonic pad follows the time of day,
// and short effects cover swings, hits, pickups, lighting a lighthouse and quest chimes.
// The context starts on the first key or click, as browsers require, and M mutes everything.

let ctx = null;
let master = null;
let muted = false;
let padTimer = 0;
let padStep = 0;
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, seconds, type, gain, slideTo) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  const now = ctx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + seconds);
  env.gain.setValueAtTime(0, now);
  env.gain.linearRampToValueAtTime(gain, now + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(env).connect(master);
  osc.start(now);
  osc.stop(now + seconds + 0.05);
}

function noise(seconds, gain, filterFreq) {
  if (!ctx || muted) return;
  const buffer = ctx.createBuffer(1, Math.max(1, ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const env = ctx.createGain();
  env.gain.value = gain;
  source.connect(filter).connect(env).connect(master);
  source.start();
}

export const sfx = {
  swing: () => noise(0.14, 0.16, 1400),
  hit: () => { tone(160, 0.12, 'square', 0.12, 70); noise(0.08, 0.1, 700); },
  hurt: () => tone(220, 0.2, 'sawtooth', 0.1, 110),
  pickup: () => { tone(660, 0.12, 'sine', 0.12); setTimeout(() => tone(880, 0.16, 'sine', 0.1), 60); },
  craft: () => { tone(523, 0.14, 'triangle', 0.12); setTimeout(() => tone(784, 0.2, 'triangle', 0.12), 90); },
  light: () => { [392, 523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.7, 'sine', 0.14), i * 110)); noise(0.8, 0.05, 2400); },
  quest: () => { tone(587, 0.16, 'triangle', 0.12); setTimeout(() => tone(880, 0.28, 'triangle', 0.12), 110); },
  flare: () => { noise(0.5, 0.2, 900); tone(880, 0.5, 'sine', 0.08, 1760); },
  talk: () => tone(440 + Math.random() * 120, 0.07, 'triangle', 0.05),
  meow: () => tone(720, 0.28, 'sine', 0.09, 980),
  wolf: () => tone(196, 0.4, 'sawtooth', 0.05, 147),
  crow: () => { tone(1175, 0.09, 'square', 0.05, 880); setTimeout(() => tone(1175, 0.09, 'square', 0.04, 880), 120); },
  victory: () => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.8, 'triangle', 0.14), i * 160)); },
  travel: () => tone(392, 0.6, 'sine', 0.1, 1047),
  denied: () => tone(196, 0.16, 'square', 0.07, 147),
};

/** A gentle plucked pad; sparser and lower at night. Called every frame with delta seconds. */
export function updatePad(dt, darkness) {
  if (!ctx || muted) return;
  padTimer -= dt;
  if (padTimer > 0) return;
  padTimer = darkness > 0.5 ? 2.6 : 1.7;
  padStep += 1;
  const base = darkness > 0.5 ? 0.5 : 1;
  const note = SCALE[(padStep * 2 + (padStep % 3)) % SCALE.length] * base;
  tone(note, 2.2, 'sine', 0.045);
  if (padStep % 4 === 0) tone(note / 2, 3.2, 'triangle', 0.04);
}
