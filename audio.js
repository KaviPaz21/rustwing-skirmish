/* Every sound is synthesised here, including the small looping tune. No audio files. */
(function () {
'use strict';
let ac = null, out, fx, mus, noise, vol = 0.8, music = 0.5, timer = null, step = 0, next = 0;
function init() {
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  out = ac.createDynamicsCompressor(); out.connect(ac.destination);
  fx = ac.createGain(); fx.gain.value = vol; fx.connect(out); mus = ac.createGain(); mus.gain.value = music * .22; mus.connect(out);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  next = ac.currentTime + .1; timer = setInterval(tune, 60);
}
const live = { n: 0 };
function env(g, t, a, peak, d) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
function dest(v, pan) { const g = ac.createGain(); g.gain.value = v; if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-.8, Math.min(.8, pan)); g.connect(p); p.connect(fx); } else g.connect(fx); return g; }
function hiss(to, t, d, f1, f2, peak, type, q) { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const f = ac.createBiquadFilter(); f.type = type || 'lowpass'; f.Q.value = q || .8; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + d); const g = ac.createGain(); env(g, t, .002, peak, d); s.connect(f); f.connect(g); g.connect(to); s.start(t, Math.random() * .8); s.stop(t + d + .05); live.n++; s.onended = () => live.n--; }
function tone(to, t, d, f1, f2, peak, type) { const o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); const g = ac.createGain(); env(g, t, .003, peak, d); o.connect(g); g.connect(to); o.start(t); o.stop(t + d + .05); }
const GUN = [
  (o, t) => { hiss(o, t, .11, 5200, 500, .5); tone(o, t, .1, 420, 90, .5, 'square'); },
  (o, t) => { hiss(o, t, .06, 6500, 900, .38); tone(o, t, .05, 520, 160, .3, 'square'); },
  (o, t) => { hiss(o, t, .1, 4200, 400, .5); tone(o, t, .09, 300, 70, .5, 'sawtooth'); },
  (o, t) => { hiss(o, t, .3, 3600, 160, .95); tone(o, t, .22, 170, 40, .9); },
  (o, t) => { hiss(o, t, .5, 7800, 180, .9); tone(o, t, .3, 260, 34, .9, 'triangle'); tone(o, t + .28, .05, 1500, 900, .12, 'square'); },
  (o, t) => { hiss(o, t, .5, 900, 2600, .5, 'bandpass'); tone(o, t, .25, 130, 50, .8); },
  (o, t) => { hiss(o, t, .16, 900, 380, .34); },
  (o, t) => { tone(o, t, .32, 2400, 110, .38, 'sawtooth'); tone(o, t, .3, 1200, 60, .35, 'square'); hiss(o, t, .14, 9000, 2000, .25, 'highpass'); },
  (o, t) => { hiss(o, t, .05, 4800, 700, .42); tone(o, t, .05, 240, 80, .42, 'square'); },
  (o, t) => { tone(o, t, .2, 900, 1500, .28, 'triangle'); hiss(o, t, .1, 3000, 1500, .3, 'bandpass', 4); },
  (o, t) => { hiss(o, t, .22, 1600, 4600, .34, 'bandpass', 2); },
];
const FX = {
  boom: (o, t) => { hiss(o, t, .9, 2400, 50, 1.2); tone(o, t, .6, 120, 26, 1.2); hiss(o, t + .05, .4, 700, 90, .7); },
  hit: (o, t) => { tone(o, t, .06, 1250, 1700, .3, 'triangle'); }, head: (o, t) => { tone(o, t, .07, 1700, 2500, .34, 'triangle'); tone(o, t + .06, .1, 2500, 2900, .26, 'triangle'); },
  kill: (o, t) => { [660, 880, 1320].forEach((f, i) => tone(o, t + i * .06, .16, f, f, .24, 'triangle')); },
  hurt: (o, t) => { hiss(o, t, .1, 1200, 200, .5); tone(o, t, .12, 190, 80, .5, 'square'); }, die: (o, t) => { tone(o, t, .6, 500, 50, .45, 'sawtooth'); hiss(o, t, .4, 3000, 200, .6); },
  jump: (o, t) => { tone(o, t, .1, 220, 400, .14, 'triangle'); }, dash: (o, t) => { hiss(o, t, .22, 700, 3800, .4, 'bandpass', 1.5); },
  reload: (o, t) => { hiss(o, t, .03, 3000, 2000, .3, 'bandpass', 5); hiss(o, t + .16, .04, 1900, 2600, .34, 'bandpass', 5); }, swap: (o, t) => { hiss(o, t, .05, 2600, 1700, .3, 'bandpass', 5); },
  toss: (o, t) => { hiss(o, t, .15, 500, 1500, .24, 'bandpass', 2); }, melee: (o, t) => { hiss(o, t, .16, 1100, 3000, .36, 'bandpass', 2); },
  bounce: (o, t) => { tone(o, t, .05, 700, 400, .2, 'triangle'); }, mine: (o, t) => { tone(o, t, .07, 1900, 1900, .2, 'square'); tone(o, t + .11, .07, 2400, 2400, .2, 'square'); },
  item: (o, t) => { [520, 780].forEach((f, i) => tone(o, t + i * .07, .13, f, f * 1.02, .24, 'triangle')); }, gun: (o, t) => { hiss(o, t, .05, 1500, 2500, .4, 'bandpass', 4); tone(o, t + .06, .12, 390, 590, .22, 'triangle'); },
  ping: (o, t) => { hiss(o, t, .04, 5200, 2600, .15, 'bandpass', 6); }, fire: (o, t) => { hiss(o, t, .7, 300, 1300, .6); },
  click: (o, t) => { tone(o, t, .04, 760, 560, .14, 'triangle'); }, tick: (o, t) => { tone(o, t, .1, 560, 560, .26, 'triangle'); }, go: (o, t) => { tone(o, t, .34, 840, 880, .32, 'triangle'); }, end: (o, t) => { [392, 494, 587, 784].forEach((f, i) => tone(o, t + i * .13, .34, f, f, .24, 'triangle')); },
};
function play(k, v, pan) { if (!ac || ac.state !== 'running' || v < .03 || live.n > 42) return; const f = typeof k === 'number' ? GUN[k] : FX[k]; if (f) f(dest(Math.min(1, v) * .55, pan), ac.currentTime + .001); }
let thr = null;
function thrust(on) { // own engine noise
  if (!ac || ac.state !== 'running') return;
  if (!thr) { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 480; f.Q.value = .6; const g = ac.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(fx); s.start(); thr = g; }
  thr.gain.setTargetAtTime(on ? .15 : 0, ac.currentTime, .04);
}
// Eight bars in D dorian: a plucked bass and a clockwork tick that varies each time round
const ROOT = [38, 38, 43, 43, 41, 41, 36, 40], SC = [0, 3, 5, 7, 10, 12, 14]; const hz = n => 440 * Math.pow(2, (n - 69) / 12);
function tune() {
  if (!ac || ac.state !== 'running' || music <= 0) { if (ac) next = Math.max(next, ac.currentTime); return; }
  while (next < ac.currentTime + .2) {
    const s = step % 16, bar = (step >> 4) % 8, r = ROOT[bar], t = next;
    if ([0, 3, 6, 10, 12].includes(s)) tone(mus, t, .26, hz(r + (s === 10 ? 7 : 0)), hz(r), .7, 'triangle');
    if (s % 4 === 2) hiss(mus, t, .035, 7000, 5000, .22, 'highpass'); if (s === 4 || s === 12) hiss(mus, t, .09, 2400, 700, .38, 'bandpass'); if (s === 0 || s === 8) tone(mus, t, .13, 130, 42, .9);
    if ((step * 7 + bar * 3) % 5 < 2 && bar % 4 !== 3) { const n = r + 24 + SC[(step * 5 + bar * 2 + (step >> 7)) % 7]; tone(mus, t, .22, hz(n), hz(n), .16, 'square'); }
    next += 60 / 112 / 4; step++;
  }
}
window.Sound = { init, play, thrust, set(v, m) { vol = v; music = m; if (ac) { fx.gain.value = v; mus.gain.value = m * .22; } } };
})();
