// Road-rage combat: blows between moving bikes, shoves into the scenery, grabbed weapons.
import * as T from 'three';
import {sfx} from './audio.js';
import {toast} from './ui.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// at: moment of impact, cd: time until the next blow, push: sideways shove in m/s
export const ARMS = {
  tangan: {name: 'Tangan kosong', clip: 'pukul', dmg: 13, reach: 1.7, at: .20, cd: .46, push: .8},
  pentung: {name: 'Pentungan', clip: 'pentung', dmg: 21, reach: 2.05, at: .20, cd: .56, push: 1.6, uses: 14, snd: 'tok'},
  baseball: {name: 'Tongkat baseball', clip: 'pentung', dmg: 29, reach: 2.1, at: .24, cd: .76, push: 4.4, uses: 12, snd: 'tok', slow: .84}, // hard and slow
  bambu: {name: 'Galah bambu', clip: 'pentung', dmg: 18, reach: 2.8, at: .22, cd: .62, push: 2.4, uses: 12, snd: 'tok'}, // reaches across a lane
  wajan: {name: 'Wajan', clip: 'pentung', dmg: 20, reach: 1.9, at: .20, cd: .5, push: 2.6, uses: 18, snd: 'wajan', stun: .8}, // leaves them dizzy
  raket: {name: 'Raket nyamuk', clip: 'pentung', dmg: 12, reach: 2.0, at: .18, cd: .44, push: .6, uses: 12, snd: 'setrum', stun: 2.2}, // hardly hurts, but the bike loses way
  gir: {name: 'Gir', clip: 'pentung', dmg: 25, reach: 2.1, at: .20, cd: .56, push: 1.6, uses: 12},
};
const KICK = {clip: 'tendang', dmg: 9, reach: 1.8, at: .22, cd: .74, push: 8.2};

// Where a point sits relative to a heading: ahead (+front), side (+left).
export const rel = (x, z, ox, oz, yaw) => { const dx = x - ox, dz = z - oz, s = Math.sin(yaw), c = Math.cos(yaw); return {ahead: dx * s + dz * c, side: dx * c - dz * s}; };

// Sparks and dust, one small pool.
export class Sparks {
  constructor(scene, n = 200) {
    this.n = n; this.i = 0; this.s = Array.from({length: n}, () => ({t: 9, l: 1, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, c: [0, 0, 0]}));
    const g = new T.BufferGeometry(); this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 3);
    g.setAttribute('position', new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('color', new T.BufferAttribute(this.c, 3).setUsage(T.DynamicDrawUsage));
    this.o = new T.Points(g, new T.PointsMaterial({size: .075, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending})); this.o.frustumCulled = false; scene.add(this.o);
  }
  burst(x, y, z, n, v, c = [3, 1.9, .7], vx = 0, vz = 0) {
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, e = Math.random(), s = this.s[this.i = (this.i + 1) % this.n]; Object.assign(s, {t: 0, l: .22 + Math.random() * .4, x, y, z, vx: Math.cos(a) * v * e + vx, vy: Math.random() * v * .8, vz: Math.sin(a) * v * e + vz, c}); }
  }
  update(dt) {
    this.s.forEach((s, i) => { s.t += dt; const on = s.t < s.l; if (on) { s.vy -= 9 * dt; s.x += s.vx * dt; s.y = Math.max(.02, s.y + s.vy * dt); s.z += s.vz * dt; } const k = on ? 1 - s.t / s.l : 0; this.p[i * 3] = s.x; this.p[i * 3 + 1] = on ? s.y : -50; this.p[i * 3 + 2] = s.z; for (let j = 0; j < 3; j++) this.c[i * 3 + j] = s.c[j] * k; });
    this.o.geometry.attributes.position.needsUpdate = this.o.geometry.attributes.color.needsUpdate = true;
  }
}

export class Fight {
  // w: {p, hero, gangs(), city, traffic, sparks, add(points), hurt(n, why), drop(gang, side, how), wrong(gang), calm}
  constructor(w) { this.w = w; this.reset(); }
  reset() { this.cd = 0; this.blow = null; this.combo = 0; this.ct = 0; this.kind = 'tangan'; this.uses = 0; this.side = 1; this.hold = 0; this.next = null; this.landed = 0; this.tilt = 0; this.lean = 0; this.n = 0; this.glide = 0; this.pair = null; this.w.hero.carry('tangan'); }
  take(kind) { this.kind = kind; this.uses = ARMS[kind].uses || 0; this.w.hero.carry(kind); }
  // Closest rider within arm's length, or about to be.
  near(r = 3.6) {
    const p = this.w.p; let b = null, bd = r;
    for (const g of this.w.gangs()) if (g.state !== 'stop' && g.state !== 'down' && g.d < r) { const q = rel(g.x, g.z, p.x, p.z, p.yaw), s = this.w.steer(), k = g.d + (Math.abs(s) > .3 && Math.sign(s) !== Math.sign(q.side) ? 1.2 : 0); if (q.ahead > -2 && q.ahead < 2.6 && k < bd) { bd = k; b = g; b.q = q; } }
    return b;
  }
  strike(kick) {
    const p = this.w.p; if (p.down) return; this.hold = .9; if (this.cd > 0) { if (this.cd < .28) this.next = [kick]; return; }
    const a = kick ? KICK : ARMS[this.kind], g = this.near(); if (g && Math.abs(g.q.side) > .3) this.side = Math.sign(g.q.side); const t = this.side > 0 ? 'L' : 'R';
    const clip = a.clip === 'pukul' && this.n++ % 3 === 2 ? 'hantam' : a.clip; this.w.hero.once('mas_jaga', `${clip}_${t}`, 1.35 * (a.slow || 1), kick || this.kind === 'tangan' ? null : [t, this.kind]); this.cd = a.cd; this.blow = {t: a.at, a, kick, side: this.side}; this.lean = this.side * (kick ? -.13 : .10); sfx.whoosh(); this.parry(g, kick);
  }
  // A punch thrown while the sprocket is already swinging grabs it.
  parry(g, kick) {
    if (kick || !g || !g.armed || g.swing > -.30 || g.d > 3.4) return;
    g.armed = false; g.swing = -.01; g.rig.swing(false); g.rig.carry(null); this.take('gir'); sfx.clang(); this.w.sparks.burst(g.x, 1.2, g.z, 26, 4, [2.2, 2.6, 3.4], 0, 0); this.w.add(150); this.w.stat.grab++; toast('Girnya direbut!', 'ok'); this.w.freeze(.09);
  }
  land(b) {
    const p = this.w.p, g = this.near(3.4); if (!g) return; const q = g.q; if (Math.abs(q.ahead) > 1.5 || Math.abs(q.side) > b.a.reach || Math.sign(q.side || b.side) !== b.side && Math.abs(q.side) > .4) return;
    if (!g.real) { this.w.wrong(g); return; }
    if (g.state === 'cruise') g.reveal();
    this.combo++; this.ct = 2.4; this.landed++; const m = 1 + .1 * Math.min(6, this.combo - 1); g.bal -= b.a.dmg * m * this.w.power(); this.w.stat.hit++; this.w.stat.combo = Math.max(this.w.stat.combo, this.combo); this.w.buzz(b.kick ? 35 : 22); g.wob = 1; g.shove(b.side * b.a.push); g.tip = b.side * (b.kick ? .34 : .20); { const t = b.side > 0 ? 'R' : 'L'; g.foot = 0; g.rig.once('si_joki', 'kena_' + t, 1.15); if (g.swing > 0) g.rig.once('si_boncenger', 'kena_' + t, 1.0); } g.f.speed *= b.kick ? .97 : .94;
    if (b.a.stun) g.zap = Math.max(g.zap || 0, b.a.stun); (b.kick ? sfx.kick : this.kind === 'tangan' ? sfx.punch : sfx[b.a.snd] || sfx.clang)(); this.w.sparks.burst(p.x + (g.x - p.x) * .8, b.kick ? .78 : 1.45, p.z + (g.z - p.z) * .8, 14, 3, b.kick ? [1.2, 1.1, 1] : [3, 2, .8], Math.sin(p.yaw) * p.v * .7, Math.cos(p.yaw) * p.v * .7);
    this.w.freeze(b.kick ? .06 : .045); if (!this.w.calm) p.shake = Math.max(p.shake, .3); this.w.add(10 * this.combo);
    if (!b.kick && this.uses && --this.uses === 0) { toast(ARMS[this.kind].name + ' lepas dari tangan'); this.take('tangan'); }
    if (g.bal <= 0) this.w.drop(g, b.side, b.kick ? 'tendang' : 'pukul');
  }
  update(dt) {
    this.cd = Math.max(0, this.cd - dt); this.hold = Math.max(0, this.hold - dt); this.ct -= dt; if (this.ct < 0) this.combo = 0; this.tilt += ((this.blow ? this.lean : 0) - this.tilt) * Math.min(1, dt * (this.blow ? 14 : 5));
    if (this.blow && (this.blow.t -= dt) < 0) { const b = this.blow; this.blow = null; if (!this.w.p.down) this.land(b); }
    if (this.next && this.cd === 0) { const [k] = this.next; this.next = null; this.strike(k); }
  }
  // Riding alongside: match speed and hold a fighting distance while the throttle is open.
  assist(dt, c) {
    const p = this.w.p, was = this.pair; if (!was) this.glide *= Math.exp(-8 * dt); this.pair = null; if (c.brake || !(c.gas || this.hold)) return; let g = null, bd = 6;
    for (const q of this.w.gangs()) if (q.state === 'flee' && q.d < 6) { const s = rel(q.x, q.z, p.x, p.z, p.yaw).side, k = q.d - (q === was ? 1.4 : 0) + (Math.abs(c.steer) > .3 && Math.sign(c.steer) !== Math.sign(s) ? 1.5 : 0); if (k < bd) { bd = k; g = q; } } if (!g) return;
    const y = g.f.yaw, q = rel(p.x, p.z, g.x, g.z, y); if (Math.abs(Math.atan2(Math.sin(p.yaw - y), Math.cos(p.yaw - y))) > .8 || Math.abs(q.side) > 3.6 || q.ahead > 4.5) return; this.pair = g;
    const want = g.f.speed + clamp(-q.ahead * 1.7, -3.5, 5); if (q.ahead > -4) p.v += clamp((want - p.v) * 4, -9, want > p.v ? 9 : 0) * dt;
    if (Math.abs(c.steer) < .25) {
      p.yaw += Math.atan2(Math.sin(y - p.yaw), Math.cos(y - p.yaw)) * Math.min(1, dt * 2.2);
      const s = Math.abs(q.side) < .25 ? (this.lane ||= 1) : Math.sign(q.side), lunge = this.blow || this.cd > .2, gap = s * (lunge ? 1.04 : 1.30) - q.side, m = clamp(gap * (lunge ? 7 : 2.4), lunge ? -4.5 : -2.4, lunge ? 4.5 : 2.4); this.glide += (m - this.glide) * Math.min(1, dt * (lunge ? 16 : 7)); p.x += Math.cos(y) * this.glide * dt; p.z -= Math.sin(y) * this.glide * dt;
    } else this.lane = Math.sign(c.steer);
  }
}
