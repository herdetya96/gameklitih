// All sound is synthesised: engines, kentongan, radio, and a small pelog ensemble.
let A, out, eng, brong, music, noise, on = true;
const lvl = {m: .0};
function osc(type, f, g, dest) { const o = A.createOscillator(), v = A.createGain(); o.type = type; o.frequency.value = f; v.gain.value = g; o.connect(v).connect(dest); o.start(); return {o, v}; }
export function init() {
  if (A) { A.resume(); return; }
  A = new (window.AudioContext || window.webkitAudioContext)();
  const c = A.createDynamicsCompressor(); out = A.createGain(); out.gain.value = on ? .8 : 0; out.connect(c).connect(A.destination);
  const b = A.createBuffer(1, A.sampleRate, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noise = b;
  const mk = (cut, types) => { const f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; const g = A.createGain(); g.gain.value = 0; f.connect(g).connect(out); return {f, g, o: types.map(([t, v]) => osc(t, 60, v, f).o)}; };
  eng = mk(620, [['sawtooth', .30], ['square', .16], ['sine', .5]]); brong = mk(1500, [['sawtooth', .5], ['square', .4], ['sawtooth', .3]]);
  const n = A.createBufferSource(); n.buffer = noise; n.loop = true; const nf = A.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 700; nf.Q.value = .5; eng.w = A.createGain(); eng.w.gain.value = 0; n.connect(nf).connect(eng.w).connect(out); n.start();
  music = A.createGain(); music.gain.value = .32; music.connect(out); beat = A.currentTime + .1;
}
export function mute(v) { on = !v; if (out) out.gain.setTargetAtTime(on ? .8 : 0, A.currentTime, .05); }
export function engine(speed, gas, foe) { // foe: {d, speed} nearest loud exhaust
  if (!A) return; const t = A.currentTime, f = 34 + speed * 4.1 + gas * 12, s = (o, k, v) => o.o[k].frequency.setTargetAtTime(v, t, .06);
  s(eng, 0, f); s(eng, 1, f * .5); s(eng, 2, f * 1.01); eng.g.gain.setTargetAtTime(.10 + gas * .07, t, .08); eng.f.frequency.setTargetAtTime(380 + speed * 34 + gas * 300, t, .1); eng.w.gain.setTargetAtTime(Math.min(.16, speed * speed * .00022), t, .1);
  const q = foe ? Math.max(0, 1 - foe.d / 90) ** 2 : 0; if (foe) { const g = 52 + foe.speed * 6.2 + Math.sin(t * 31) * 5; s(brong, 0, g); s(brong, 1, g * .503); s(brong, 2, g * 1.49); } brong.g.gain.setTargetAtTime(q * .17, t, .1);
}
export const quiet = () => { if (A) { eng.g.gain.setTargetAtTime(0, A.currentTime, .1); eng.w.gain.setTargetAtTime(0, A.currentTime, .1); brong.g.gain.setTargetAtTime(0, A.currentTime, .1); } };
function hit(f, t, len, v, dest, type = 'sine', mod = 0) { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (mod) o.frequency.exponentialRampToValueAtTime(mod, t + len * .5); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g).connect(dest || out); o.start(t); o.stop(t + len + .02); }
function burst(t, len, v, cut, dest) { const n = A.createBufferSource(), g = A.createGain(), f = A.createBiquadFilter(); n.buffer = noise; f.type = 'bandpass'; f.frequency.value = cut; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); n.connect(f).connect(g).connect(dest || out); n.start(t, Math.random() * .5); n.stop(t + len); }
const go = fn => (...a) => { if (A) fn(A.currentTime, ...a); };
export const sfx = {
  kentong: go(t => { for (let i = 0; i < 9; i++) { const k = t + [0, .16, .32, .52, .62, .72, .92, 1.02, 1.12][i]; hit(i % 3 ? 640 : 520, k, .13, .5, out, 'triangle', 420); burst(k, .03, .3, 1900); } }),
  crash: go((t, v) => { burst(t, .35, .5 * v, 900); hit(110, t, .3, .6 * v, out, 'square', 45); }), clang: go(t => { for (const f of [1730, 2310, 3170]) hit(f, t, .5, .16, out, 'square'); burst(t, .12, .4, 3000); }),
  punch: go(t => { burst(t, .10, .8, 520); burst(t, .05, .4, 1900); hit(170, t, .16, .7, out, 'sine', 60); }), kick: go(t => { burst(t, .16, .7, 340); hit(120, t, .24, .8, out, 'sine', 42); }), fall: go(t => { burst(t, .5, .7, 700); hit(90, t, .4, .7, out, 'square', 38); for (let i = 0; i < 7; i++) burst(t + .12 + i * .09, .07, .34 - i * .035, 2600 + i * 130); }),
  whoosh: go(t => burst(t, .4, .28, 500)), radio: go(t => { burst(t, .16, .16, 2200); hit(1180, t + .15, .09, .09, out, 'square'); hit(1570, t + .25, .1, .09, out, 'square'); }),
  good: go(t => [588, 700, 882, 1176].forEach((f, i) => bell(f, t + i * .11, .30))), bad: go(t => [392, 330, 262].forEach((f, i) => hit(f, t + i * .16, .35, .16, out, 'triangle'))), tick: go(t => hit(980, t, .05, .10, out, 'triangle')),
  crossing: go(t => { hit(860, t, .35, .10, out, 'triangle'); hit(700, t + .45, .35, .10, out, 'triangle'); }), horn: go(t => { for (const f of [311, 392, 466]) hit(f, t, 1.6, .10, out, 'sawtooth'); }), klakson: go(t => { hit(415, t, .28, .12, out, 'square'); hit(523, t, .28, .10, out, 'square'); }),
};
function bell(f, t, v) { hit(f, t, 1.1, v, music); hit(f * 2.76, t, .35, v * .32, music); hit(f * 5.4, t, .12, v * .16, music); }
// pelog-like scale and two interlocking lines
const P = [294, 316, 349, 415, 440, 470, 554], BAL = [[0, 1, 4, 3, 4, 1, 0, 1], [4, 5, 4, 3, 1, 0, 1, 3], [6, 5, 4, 3, 4, 5, 3, 1], [0, 3, 1, 0, 4, 3, 1, 0]];
let beat = 0, step = 0;
export function tune(heat) { // heat 0 = cruising, 1 = in pursuit
  if (!A || A.state !== 'running') return; lvl.m += (heat - lvl.m) * .05;
  while (beat < A.currentTime + .18) {
    const bpm = 78 + 62 * (heat > .5 ? 1 : 0), dt = 60 / bpm / 4, bar = BAL[(step >> 5) % 4], n = bar[(step >> 2) % 8], h = lvl.m;
    if (step % 4 === 0) bell(P[n], beat, .16); if (step % 2 === 0) bell(P[(n + (step % 4 ? 2 : 0)) % 7] * 2, beat, .055 + .05 * h); if (h > .25 && step % 2) bell(P[(n + 1) % 7] * 2, beat, .06 * h);
    if (step % 32 === 0) { hit(73, beat, 3.2, .5, music); hit(110, beat, 2.4, .18, music); } else if (step % 16 === 8) hit(147, beat, 1.3, .20, music);
    if (h > .2) { const k = step % 16; if ([0, 3, 6, 10, 11, 14].includes(k)) hit(150, beat, .20, .55 * h, music, 'sine', 62); if ([2, 5, 8, 9, 13].includes(k)) { hit(330, beat, .09, .26 * h, music, 'triangle', 210); burst(beat, .05, .14 * h, 2400, music); } }
    beat += dt; step++;
  }
}
export const resync = () => { if (A) beat = Math.max(beat, A.currentTime + .05); };
