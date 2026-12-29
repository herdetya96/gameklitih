// Neighbours who ride along from the fourth night. They follow the trail Mas Jaga leaves,
// so they never need a route of their own, and break off to box in klitih close by.
import {rel} from './fight.js';
import {curve} from './warp.js';
import {overlap, carBox, scenery, BIKE} from './physics.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), STEP = .8;
export class Trail { // where the player has been, one crumb every 80 cm
  constructor() { this.c = []; }
  clear() { this.c.length = 0; }
  drop(p) { const l = this.c[0]; if (l && Math.hypot(l.x - p.x, l.z - p.z) > 9) this.c.length = 0; if (!this.c.length || Math.hypot(this.c[0].x - p.x, this.c[0].z - p.z) >= STEP) { this.c.unshift({x: p.x, z: p.z, yaw: p.yaw}); if (this.c.length > 90) this.c.pop(); } }
  at(d) { return this.c[Math.min(this.c.length - 1, Math.max(0, Math.round(d / STEP)))]; }
}
export class Buddy {
  // w: {p, trail, city, gangs(), cars(), obst(), mates(), drop, sparks, sfx, toast, roadAt, busy()}
  constructor(w, spec, i, rig) {
    Object.assign(this, {w, k: spec, i, rig, x: w.p.x, z: w.p.z, v: 0, yaw: w.p.yaw, turn: 0, lean: 0, d: 0, state: 'kawan', cd: 1 + i, blow: null, hp: 100, tired: 0, wob: 0, foe: null, look: 0, stuck: 0, lost: 0, lane: i % 2 ? 1 : -1, said: 0}); this.f = {x: 0, z: 0, yaw: 0, speed: 0}; this.place(4 + 3 * i, true);
  }
  get box() { return {x: this.x, z: this.z, yaw: this.yaw, ...BIKE}; }
  place(back, first) { // on the road behind the player
    const p = this.w.p, t = this.w.trail.at(back), y = t && !first ? t.yaw : p.yaw, x = t && !first ? t.x : p.x - Math.sin(y) * back, z = t && !first ? t.z : p.z - Math.cos(y) * back; Object.assign(this, {x: x + Math.cos(y) * this.lane * .8, z: z - Math.sin(y) * this.lane * .8, yaw: y, v: Math.max(0, p.v), stuck: 0, lost: 0, foe: null});
  }
  pick() { // nearest runaway nobody else is working on
    const w = this.w, p = w.p; if (this.tired > 0 || p.down) return null; let b = null, bd = 34;
    for (const g of w.gangs()) { if (g.state !== 'flee' || Math.hypot(g.x - p.x, g.z - p.z) > 58) continue; const d = Math.hypot(g.x - this.x, g.z - this.z) + (g === this.foe ? -9 : 0) + (g === w.busy() ? 10 : 0) + (w.mates().some(m => m !== this && m.foe === g) ? 14 : 0); if (d < bd) { bd = d; b = g; } } return b;
  }
  update(dt) {
    const w = this.w, p = w.p; this.tired = Math.max(0, this.tired - dt); this.wob = Math.max(0, this.wob - dt * 1.6); this.cd -= dt; if ((this.look -= dt) < 0) { this.look = .4; this.foe = this.pick(); if (this.tired <= 0 && this.hp < 100) this.hp = Math.min(100, this.hp + 4); }
    let gx, gz, gy, gv, q = null; const g = this.foe, c0 = Math.cos(this.yaw), s0 = Math.sin(this.yaw);
    if (g) { // pull level, on the side the player leaves free
      const y = g.f.yaw, me = rel(this.x, this.z, g.x, g.z, y), pl = rel(p.x, p.z, g.x, g.z, y), crowded = Math.abs(pl.ahead) < 4 && Math.abs(pl.side) < 3; if (!this.side || crowded || Math.abs(me.ahead) > 5) this.side = crowded ? -Math.sign(pl.side || 1) : Math.sign(me.side) || 1;
      const r = w.roadAt(g.x, g.z), room = k => !r || Math.abs((r.v ? g.x + Math.cos(y) * k : g.z - Math.sin(y) * k) - r.c) < r.w / 2 - .3; if (!room(this.side * 1.2)) this.side *= -1; const off = this.side * (this.blow ? 1.0 : 1.28);
      gx = g.x + Math.cos(y) * off; gz = g.z - Math.sin(y) * off; gy = y; gv = g.f.speed; q = rel(g.x, g.z, this.x, this.z, this.yaw);
    } else { // formation behind the player
      // flanking Mas Jaga where the camera sees them, single file where the street is too tight
      const r = w.roadAt(p.x, p.z), room = k => r && !r.alley && Math.abs((r.v ? p.x + Math.cos(p.yaw) * k : p.z - Math.sin(p.yaw) * k) - r.c) < r.w / 2 - .5, k = this.i < 2 && room(this.lane * 1.9) ? this.lane * 1.9 : 0, back = k ? .6 + this.i * .9 : 6.5 + 2.9 * this.i, t = w.trail.at(back) || {x: p.x, z: p.z, yaw: p.yaw}, off = k || this.lane * (r?.alley ? .4 : .9); gx = t.x + Math.cos(t.yaw) * off; gz = t.z - Math.sin(t.yaw) * off; gy = t.yaw; gv = Math.max(0, p.v);
    }
    // aim ahead of the goal along its heading: the line closes in smoothly instead of darting
    const e = rel(gx, gz, this.x, this.z, gy), near = Math.hypot(gx - this.x, gz - this.z), L = 3 + this.v * .45 + near * .15; let ax = gx + Math.sin(gy) * L, az = gz + Math.cos(gy) * L; if (e.ahead < 0) { ax = this.x + Math.sin(gy) * L + Math.cos(gy) * e.side; az = this.z + Math.cos(gy) * L - Math.sin(gy) * e.side; }
    let v = gv + clamp(e.ahead * 1.5, -9, 8); if (!g && gv < .6 && e.ahead < 1) v = 0;
    let dodge = 0; const reach = 5 + this.v * 1.1; const see = (x, z, V, hw, hl) => { const o = rel(x, z, this.x, this.z, this.yaw), a = o.ahead - hl - BIKE.hl; if (o.ahead < 0 || a > reach || Math.abs(o.side) > hw + .7 || this.v < V + .3) return; dodge = -(Math.sign(o.side) || this.lane) * 2.6; if (a < (this.v - V) * .45) v = Math.min(v, Math.max(0, V + a * 1.6)); };
    for (const t of w.cars()) if (t.f.e && Math.abs(t.f.x - this.x) < 26 && Math.abs(t.f.z - this.z) < 26) { const b = carBox(t); see(b.x, b.z, t.f.speed * Math.cos(t.f.yaw - this.yaw), t.hw, t.hl); } for (const o of w.obst()) see(o.x, o.z, 0, .4, .4);
    v = clamp(v, 0, this.k.v); this.v += clamp((v - this.v) * 3.5, -13, 7.5) * dt; if (this.v < .05 && v === 0) this.v = 0;
    const want = wrap(Math.atan2(ax - this.x, az - this.z) + dodge * .13 - this.yaw), most = Math.min(this.v / 1.75, 12.5 / Math.max(this.v, 1)), rate = clamp(want * 4.8, -most, most); this.turn = clamp(this.turn + (rate - this.turn) * Math.min(1, dt * 12), -most, most); this.yaw = wrap(this.yaw + this.turn * dt);
    const ox = this.x, oz = this.z; { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), q = this.turn * .62; this.x += (s * this.v + c * q) * dt; this.z += (c * this.v - s * q) * dt; } // the tail follows the nose
    const px = this.x, pz = this.z, hit = scenery(w.city.col, this, this.yaw); if (hit.rec && this.v > 2) { this.x = px; this.z = pz; w.city.knock(hit.rec, Math.sin(this.yaw), Math.cos(this.yaw), this.v); this.v *= .9; this.wob = .6; if (this.d < 40) w.sfx.gubrak(.6); } else if (hit.hard) this.v *= Math.exp(-3 * dt);
    const out = (b, k = 1) => { const m = overlap(this.box, b); if (m) { this.x += m.nx * m.d * k; this.z += m.nz * m.d * k; } return m; };
    for (const t of w.cars()) if (t.f.e && Math.abs(t.f.x - this.x) < 6 && Math.abs(t.f.z - this.z) < 6 && out(carBox(t))) this.v *= Math.exp(-5 * dt);
    for (const o of w.gangs()) if (o.state === 'flee' || o.state === 'cruise') out(o.box); for (const m of w.mates()) if (m !== this) out(m.box, .5); if (!p.down) out({x: p.x, z: p.z, yaw: p.yaw, ...BIKE}); // Mas Jaga always has right of way
    // hopelessly behind or wedged: rejoin out of sight, further back on the trail
    this.d = Math.hypot(this.x - p.x, this.z - p.z); const moved = Math.hypot(this.x - ox, this.z - oz); this.stuck = v > 1.5 && moved < .4 * dt ? this.stuck + dt : 0; this.lost = this.d > 48 ? this.lost + dt : 0; if (this.d > 85 || this.lost > 4 || this.stuck > 2.5) this.place(26 + this.i * 3);
    if (g && q) this.brawl(dt, g, q);
    const bend = curve(this.x, this.z, this.yaw); this.lean += (clamp(Math.atan((this.turn + bend * this.v) * this.v / 9.8) * .92, -.62, .62) - this.lean) * Math.min(1, dt * 8); Object.assign(this.f, {x: this.x, z: this.z, yaw: this.yaw, speed: this.v});
    const y = w.city.onCurb(this.x, this.z) ? .15 : 0; this.y = (this.y || 0) + (y - (this.y || 0)) * Math.min(1, dt * 14); const at = g || p; this.rig.gaze = g || this.v < 1 ? clamp(wrap(Math.atan2(at.x - this.x, at.z - this.z) - this.yaw), -1.1, 1.1) : 0; this.rig.root.visible = this.d < 150;
    this.rig.tuck = clamp((this.v - 6.5) / 7, 0, 1); if (this.d < 150) this.rig.pose(this.x, this.z, this.yaw, this.lean + Math.sin(this.d + performance.now() / 70) * .08 * this.wob, clamp((this.turn / Math.max(this.v, 2) + bend) * 2, -.5, .5), (rel(this.x, this.z, ox, oz, this.yaw)).ahead, dt, this.y);
  }
  brawl(dt, g, q) {
    const w = this.w, k = this.k, level = Math.abs(q.ahead) < 1.25 && Math.abs(q.side) < 1.85 && Math.abs(q.side) > .4;
    if (level && this.cd <= 0 && !this.blow) { const kick = Math.random() < k.kick, s = Math.sign(q.side); this.blow = {t: .24, kick, s}; this.rig.once('warga', (kick ? 'tendang_' : 'pukul_') + (s > 0 ? 'L' : 'R'), 1.3); this.cd = 1.3 + Math.random() * .8; }
    if (this.blow && (this.blow.t -= dt) < 0) {
      const b = this.blow; this.blow = null; if (level && Math.sign(q.side) === b.s) {
        g.bal -= b.kick ? k.dmg * .7 : k.dmg; g.wob = 1; g.shove(b.s * (b.kick ? k.push : .7)); g.tip = b.s * (b.kick ? .3 : .18); g.rig.once('si_joki', 'kena_' + (b.s > 0 ? 'R' : 'L'), 1.15); if (this.d < 40) { w.sfx[b.kick ? 'kick' : 'punch'](); w.sparks.burst((this.x + g.x) / 2, b.kick ? .8 : 1.4, (this.z + g.z) / 2, 10, 3); }
        if (g.bal <= 0) { w.drop(g, b.s, b.kick ? 'tendang' : 'pukul'); w.toast(`Dijatuhkan ${k.name}!`, 'ok'); this.foe = null; return; }
      }
    }
    if (level && Math.random() < dt * .13) { // the other side hits back
      this.hp -= 26 + 14 * Math.random(); this.wob = 1; this.rig.once('warga', 'kena_' + (q.side > 0 ? 'L' : 'R'), 1.15); if (this.hp <= 0) { this.hp = 100; this.tired = 14; this.foe = null; this.v *= .7; w.toast(`${k.name} mundur dulu`, 'bad'); }
    }
  }
}
