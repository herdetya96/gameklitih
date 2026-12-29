// All sound is synthesised: engines, weather, crickets, radio, and a small pelog ensemble.
let air, A, out, eng, brong, music, noise, on = true, keep = null;
// Phone speakers give almost nothing below 350 Hz: there the engine gets more overtones and the whole mix more level.
const HP = matchMedia('(pointer: coarse)').matches, MIX = HP ? {cut: 2.6, eng: 1.7, bells: .62, all: 1.5} : {cut: 1, eng: 1, bells: .32, all: .8}, IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// iPhones count page sound as a ringtone and drop it when the silent switch is on; a media
// session, or a silent track playing alongside on older ones, makes it count as a game.
function loud() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  if (!IOS || keep) return; const n = 4000, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, t) => [...t].forEach((c, i) => b[o + i] = c.charCodeAt(0)); b.fill(128, 44);
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  keep = new Audio(URL.createObjectURL(new Blob([b], {type: 'audio/wav'}))); keep.loop = true; keep.setAttribute('playsinline', '');
}
// Phones stop the sound for a call, another app or a dark screen, and only a tap may start it again.
export function wake() { if (!A || document.hidden) return; if (A.state !== 'running') A.resume().then(resync, () => {}); if (keep?.paused) keep.play().catch(() => {}); }
export const alive = () => !!A && A.state === 'running';
export function sleep() { if (A?.state === 'running') A.suspend().catch(() => {}); keep?.pause(); }
for (const e of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(e, wake, {capture: true, passive: true});
const lvl = {m: .0};
function osc(type, f, g, dest) { const o = A.createOscillator(), v = A.createGain(); o.type = type; o.frequency.value = f; v.gain.value = g; o.connect(v).connect(dest); o.start(); return {o, v}; }
export function init() {
  if (A) { wake(); return; } loud();
  A = new (window.AudioContext || window.webkitAudioContext)();
  const c = A.createDynamicsCompressor(); out = A.createGain(); out.gain.value = on ? MIX.all : 0;
  if (HP) { const h = A.createBiquadFilter(), up = A.createBiquadFilter(), g = A.createGain(), stop = A.createDynamicsCompressor(); h.type = 'highpass'; h.frequency.value = 130; up.type = 'highshelf'; up.frequency.value = 500; up.gain.value = 5; c.threshold.value = -24; c.ratio.value = 4; c.attack.value = .006; c.release.value = .2; g.gain.value = 1.35; stop.threshold.value = -5; stop.knee.value = 2; stop.ratio.value = 20; stop.attack.value = .001; stop.release.value = .08; out.connect(h).connect(up).connect(c).connect(g).connect(stop).connect(A.destination); }
  else out.connect(c).connect(A.destination); wake();
  const b = A.createBuffer(1, A.sampleRate, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noise = b;
  const mk = (cut, types) => { const f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; const g = A.createGain(); g.gain.value = 0; f.connect(g).connect(out); return {f, g, o: types.map(([t, v]) => osc(t, 60, v, f).o)}; };
  eng = mk(620, [['sawtooth', .30], ['square', .16], ['sine', .5]]); brong = mk(1500, [['sawtooth', .5], ['square', .4], ['sawtooth', .3]]);
  const n = A.createBufferSource(); n.buffer = noise; n.loop = true; const nf = A.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 700; nf.Q.value = .5; eng.w = A.createGain(); eng.w.gain.value = 0; n.connect(nf).connect(eng.w).connect(out); n.start();
  // the night itself: city hum, crickets, voices round the stalls, rain, tyres
  const bed = (type, cut, Q) => { const n = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); n.buffer = noise; n.loop = true; n.playbackRate.value = .8 + Math.random() * .3; f.type = type; f.frequency.value = cut; f.Q.value = Q; g.gain.value = 0; n.connect(f).connect(g).connect(out); n.start(0, Math.random()); return g.gain; };
  air = {hum: bed('lowpass', 170, .4), rain: bed('highpass', 2600, .3), drip: bed('bandpass', 1100, .8), talk: bed('bandpass', 420, 1.6), skid: bed('bandpass', 1500, 3)};
  const lfo = A.createOscillator(), lg = A.createGain(); lfo.frequency.value = 3.1; lg.gain.value = .012; lfo.connect(lg).connect(air.talk); lfo.start(); air.wob = lg.gain;
  air.bug = A.createGain(); air.bug.gain.value = 0; air.bug.connect(out); for (const [f, r2] of [[4180, 13], [4630, 17], [3890, 11]]) { const o = A.createOscillator(), g = A.createGain(), m = A.createOscillator(), mg = A.createGain(), m2 = A.createOscillator(), g2 = A.createGain(), m2g = A.createGain(); o.frequency.value = f; g.gain.value = .5; m.type = 'square'; m.frequency.value = r2; mg.gain.value = .5; m.connect(mg).connect(g.gain); g2.gain.value = .5; m2.frequency.value = .3 + r2 * .02; m2g.gain.value = .5; m2.connect(m2g).connect(g2.gain); o.connect(g).connect(g2).connect(air.bug); for (const q of [o, m, m2]) q.start(); }
  music = A.createGain(); music.gain.value = MIX.bells; music.connect(out); beat = A.currentTime + .1;
}
export function mute(v) { on = !v; if (out) out.gain.setTargetAtTime(on ? MIX.all : 0, A.currentTime, .05); }
// town 0..1 how built-up, talk 0..1 people close by, rain 0..1, skid 0..1
export function ambient(town, talk, rain, skid) {
  if (!A) return; const t = A.currentTime, s = (g, v, k = .4) => g.setTargetAtTime(v, t, k); s(air.hum, .10 + .10 * town); s(air.bug.gain, .016 * (1 - town * .75) * (1 - rain)); s(air.talk, .055 * talk * (1 - rain * .5)); s(air.wob, .03 * talk); s(air.rain, .085 * rain); s(air.drip, .06 * rain); s(air.skid, .22 * skid, .04);
}
let pitch = 1; export const tone = k => { pitch = k; }; // the sport bike revs higher
export function engine(speed, gas, foe, rpm = .3) { // foe: {d, speed} nearest loud exhaust
  if (!A) return; const t = A.currentTime, f = (30 + rpm * 84 + gas * 5) * pitch, s = (o, k, v) => o.o[k].frequency.setTargetAtTime(v, t, .06);
  s(eng, 0, f); s(eng, 1, f * .5); s(eng, 2, f * 1.01); eng.g.gain.setTargetAtTime((.10 + gas * .07) * MIX.eng, t, .08); eng.f.frequency.setTargetAtTime((380 + speed * 34 + gas * 300) * MIX.cut, t, .1); eng.w.gain.setTargetAtTime(Math.min(.16, speed * speed * .00022), t, .1);
  const q = foe ? Math.max(0, 1 - foe.d / 90) ** 2 : 0; if (foe) { const g = 52 + foe.speed * 6.2 + Math.sin(t * 31) * 5; s(brong, 0, g); s(brong, 1, g * .503); s(brong, 2, g * 1.49); } brong.g.gain.setTargetAtTime(q * .17 * MIX.eng, t, .1);
}
export const quiet = () => { if (A) { eng.g.gain.setTargetAtTime(0, A.currentTime, .1); eng.w.gain.setTargetAtTime(0, A.currentTime, .1); for (const k of ['rain', 'drip', 'talk', 'skid', 'hum']) air[k].setTargetAtTime(0, A.currentTime, .2); air.wob.setTargetAtTime(0, A.currentTime, .2); air.bug.gain.setTargetAtTime(0, A.currentTime, .2); brong.g.gain.setTargetAtTime(0, A.currentTime, .1); } };
function hit(f, t, len, v, dest, type = 'sine', mod = 0) { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (mod) o.frequency.exponentialRampToValueAtTime(mod, t + len * .5); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g).connect(dest || out); o.start(t); o.stop(t + len + .02); }
function burst(t, len, v, cut, dest) { const n = A.createBufferSource(), g = A.createGain(), f = A.createBiquadFilter(); n.buffer = noise; f.type = 'bandpass'; f.frequency.value = cut; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); n.connect(f).connect(g).connect(dest || out); n.start(t, Math.random() * .5); n.stop(t + len); }
const go = fn => (...a) => { if (A) fn(A.currentTime, ...a); };
export const sfx = {
  crash: go((t, v) => { burst(t, .35, .5 * v, 900); hit(110, t, .3, .6 * v, out, 'square', 45); }), clang: go(t => { for (const f of [1730, 2310, 3170]) hit(f, t, .5, .16, out, 'square'); burst(t, .12, .4, 3000); }),
  punch: go(t => { burst(t, .10, .8, 520); burst(t, .05, .4, 1900); hit(170, t, .16, .7, out, 'sine', 60); }), kick: go(t => { burst(t, .16, .7, 340); hit(120, t, .24, .8, out, 'sine', 42); }), fall: go(t => { burst(t, .5, .7, 700); hit(90, t, .4, .7, out, 'square', 38); for (let i = 0; i < 7; i++) burst(t + .12 + i * .09, .07, .34 - i * .035, 2600 + i * 130); }),
  thunder: go(t => { for (let i = 0; i < 6; i++) burst(t + .9 + i * .28 + Math.random() * .2, 1.3, .5 - i * .06, 90 + i * 14); hit(46, t + .9, 2.4, .35, out, 'sine', 28); }), gear: go(t => { hit(210, t, .05, .10, out, 'triangle', 120); burst(t, .04, .10, 1400); }), bump: go(t => hit(88, t, .10, .22, out, 'sine', 44)),
  tok: go(t => { burst(t, .05, .7, 1250); hit(410, t, .09, .6, out, 'triangle', 240); hit(150, t, .14, .5, out, 'sine', 70); }), wajan: go(t => { for (const [f, l, v] of [[523, 1.0, .26], [811, .8, .18], [1377, .5, .12], [2210, .3, .07]]) hit(f, t, l, v, out, 'triangle'); burst(t, .05, .5, 1900); }), setrum: go(t => { for (let i = 0; i < 9; i++) burst(t + i * .035 + Math.random() * .012, .02, .55 - i * .04, 3300 + Math.random() * 1800); hit(118, t, .32, .16, out, 'sawtooth'); }),
  gubrak: go((t, v = 1) => { burst(t, .09, .7 * v, 620); hit(205, t, .12, .5 * v, out, 'triangle', 110); burst(t + .16, .10, .4 * v, 1500); hit(150, t + .3, .1, .3 * v, out, 'triangle', 90); burst(t + .32, .07, .3 * v, 900); }),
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
