// How klitih ride: a line through the corner instead of a string of points, brakes before the
// turn, the bike leaning as hard as it corners, a way out of whatever blocks the road.
import {other, edges, roadAt} from './plan.js';
import {Follower, wrap} from './rigs.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TIGHT = 2.1; // smallest circle a trail bike turns, metres

export class Runner extends Follower {
  constructor(off, choose) { super(off, choose); this.w = this.lat = this.acc = this.stall = this.off0 = 0; this.aim = null; this.hot = false; this.esc = null; this.tries = 0; this.calm = 9; this.from = {x: 0, z: 0}; this.turned = 9; }
  lane(e) { return e.road.alley ? .5 : Math.min(1.45, e.w / 2 - 2.05); } // the planned line; where in the lane they ride is `off`
  start(e, from, f) { super.start(e, from, f); this.from = {x: this.x, z: this.z}; }
  seg(e, n, end) { // turn in earlier and come out wider than a car does
    const o = other(e, n), k = end ? 1 : -1, dx = k * (n.x - o.x) / e.len, dz = k * (n.z - o.z) / e.len, h = Math.min(e.len * .42, (e.road.v ? n.hh : n.hw) + (e.road.alley ? 2.5 : 4.5)), l = this.lane(e);
    return {x: n.x - k * dx * h + dz * l, z: n.z - k * dz * h - dx * l, n, e, turn: 0};
  }
  fill() {
    while (this.wp.length < 7) {
      const A = this.seg(this.e, this.to, true), n = this.to, from = other(this.e, n), q = this.choose(n, this.e), t = other(q, n), a = Math.atan2(n.x - from.x, n.z - from.z), b = Math.atan2(t.x - n.x, t.z - n.z), B = this.seg(q, n, false), turn = Math.abs(wrap(b - a));
      A.corner = true; A.turn = turn; A.side = Math.sign(wrap(b - a)); this.wp.push(A);
      if (turn > .35 && turn < 2.6) {
        const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), det = sa * -cb + ca * sb, k = Math.abs(det) > .1 ? ((B.x - A.x) * -cb + (B.z - A.z) * sb) / det : 0, P = {x: A.x + sa * k, z: A.z + ca * k}, k2 = Math.hypot(B.x - P.x, B.z - P.z);
        A.r = clamp(Math.min(Math.abs(k), k2) / Math.tan(turn / 2) * .85, 2.4, 40);
        for (const f of [.14, .28, .42, .58, .72, .86]) { const g = 1 - f; this.wp.push({x: A.x * g * g + P.x * 2 * f * g + B.x * f * f, z: A.z * g * g + P.z * 2 * f * g + B.z * f * f, n, e: q, turn, side: A.side, r: A.r, mid: true}); }
      }
      this.wp.push(B); this.e = q; this.to = t;
    }
  }
  // Pick up the road again from wherever the bike is, heading for `to` or whichever end lies ahead.
  rejoin(yaw = this.yaw, to = null, road = null) {
    let e = road, bd = 1e9; if (!e) for (const q of edges) { const v = q.road.v, a = v ? q.a.z : q.a.x, b = v ? q.b.z : q.b.x, t = v ? this.z : this.x, s = Math.abs((v ? this.x : this.z) - q.road.c), d = Math.max(0, Math.min(a, b) - t, t - Math.max(a, b)) + Math.max(0, s - q.w / 2) + (Math.abs(v ? Math.cos(yaw) : Math.sin(yaw)) < .5 ? 2.5 : 0) + s * .01; if (d < bd) { bd = d; e = q; } }
    const f = n => (n.x - this.x) * Math.sin(yaw) + (n.z - this.z) * Math.cos(yaw); this.e = e; this.to = to || (f(e.a) > f(e.b) ? e.a : e.b); this.wp = []; this.fill();
    const o = other(e, this.to), dx = (this.to.x - o.x) / e.len, dz = (this.to.z - o.z) / e.len, t = (this.x - o.x) * dx + (this.z - o.z) * dz, l = this.lane(e); this.from = {x: o.x + dx * t + dz * l, z: o.z + dz * t - dx * l};
    while (this.wp.length > 2 && (this.wp[0].x - this.x) * dx + (this.wp[0].z - this.z) * dz < 1) this.from = this.wp.shift(); this.fill();
  }
  get here() { return this.wp[0].e; }
  back() { const e = this.here, to = this.wp[0].corner ? other(e, this.wp[0].n) : null; if (!to || this.turned < 8) return false; this.turned = 0; this.aim = null; this.rejoin(this.yaw, to, e); return true; } // turn round in the road
  rethink() { const w = this.wp[0]; if (!w.corner || w.again || Math.hypot(w.x - this.x, w.z - this.z) < 9) return; this.e = w.e; this.to = w.n; this.wp = []; this.fill(); this.wp[0].again = true; }
  dist(w) { return Math.hypot(w.x - this.x, w.z - this.z); }
  // Along the line, how far to the left of it the bike is now.
  frame() { const w = this.wp[0], a = this.from, dx = w.x - a.x, dz = w.z - a.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, px = this.x - a.x, pz = this.z - a.z; return {ux, uz, l, t: px * ux + pz * uz, lat: px * uz - pz * ux}; }
  // One step of riding. v: the speed they want. see(yaw, reach): clear metres that way.
  ride(dt, v, see, away = 0) {
    this.turned += dt; this.calm += dt; if (this.esc) return this.out(dt, see);
    let f = this.frame(); while (f.t > f.l - .4 || (this.wp[0].mid && this.dist(this.wp[0]) < .9)) { this.from = this.wp.shift(); this.fill(); f = this.frame(); }
    this.off0 = f.lat; const grip = this.hot ? 7.6 : 4.6, brake = this.hot ? 7.5 : 4.5;
    { let d = -f.t, a = this.from; for (const w of this.wp) { d += Math.hypot(w.x - a.x, w.z - a.z); a = w; if (d > 55) break; if (w.r) v = Math.min(v, Math.sqrt(grip * w.r + 2 * brake * Math.max(0, d - 1))); } } // slow down before the corner, not in it
    // a point further along the line, shifted to where in the road they want to be
    const L = 3.2 + this.speed * .55; let left = L + f.t, a = this.from, i = 0; while (i < this.wp.length - 1) { const w = this.wp[i], s = Math.hypot(w.x - a.x, w.z - a.z); if (left <= s) break; left -= s; a = w; i++; }
    const w = this.wp[i], s = Math.hypot(w.x - a.x, w.z - a.z) || 1, ux = (w.x - a.x) / s, uz = (w.z - a.z) / s, k = Math.min(1, left / s), bend = w.mid || this.wp[0].mid;
    const goal = this.aim ?? (bend || this.here.road.alley ? 0 : this.off - this.lane(this.here)); this.lat += clamp(goal - this.lat, -4.2 * dt, 4.2 * dt); const X = a.x + ux * s * k + uz * this.lat, Z = a.z + uz * s * k - ux * this.lat;
    const err = wrap(Math.atan2(X - this.x, Z - this.z) - this.yaw), D = Math.max(1.5, Math.hypot(X - this.x, Z - this.z)); if (Math.abs(err) > 1) v = Math.min(v, 4.2);
    this.move(dt, v, Math.abs(err) > 1.5 ? Math.sign(err) * 9 : 2 * Math.max(1, this.speed) * Math.sin(err) / D); return this.speed * dt;
  }
  move(dt, v, w) {
    const V = Math.abs(this.speed), lim = Math.min(V / TIGHT, (this.hot ? 8.6 : 5.5) / Math.max(V, .5)); w = clamp(w, -lim, lim); this.w += clamp(w - this.w, -9 * dt, 9 * dt); if (V < .3) this.w *= Math.exp(-8 * dt);
    const up = this.hot ? Math.max(2.4, 6.2 - V * .22) : 3, a = clamp((v - this.speed) * 3.2, -9, up); this.acc += (a - this.acc) * Math.min(1, dt * 7); this.speed += a * dt; if (v >= 0 && this.speed < 0 && v === 0) this.speed = Math.min(0, this.speed + 9 * dt);
    this.turn = this.w * Math.sign(this.speed || 1); this.yaw = wrap(this.yaw + this.w * dt); this.x += Math.sin(this.yaw) * this.speed * dt; this.z += Math.cos(this.yaw) * this.speed * dt;
    const r = Math.hypot(this.x, this.z + 680); if (r < 5.6 && r > .1) { this.x *= 5.6 / r; this.z = -680 + (this.z + 680) * 5.6 / r; } // round the Tugu
  }
  // Told every frame how far the bike really got. Wedged for a moment: look for a gap.
  note(dt, moved, v, see, away) {
    if (this.esc) return; this.stall = v > 2 && moved < Math.max(.35, Math.min(v, 3) * .22) * dt ? this.stall + dt : Math.max(0, this.stall - dt * 2); if (this.stall < (this.hot ? .4 : 1.6)) return;
    this.stall = 0; this.tries = this.calm < 7 ? this.tries + 1 : 1; this.calm = 0; if (this.tries > 2 && this.back()) this.tries = 0;
    const line = Math.atan2(this.wp[0].x - this.x, this.wp[0].z - this.z); let best = this.yaw, bs = -1e9;
    for (let i = -7; i <= 8; i++) { const y = this.yaw + i * Math.PI / 8, d = see(y, 9), s = Math.min(d, 8) + 2.6 * Math.cos(y - line) + (this.hot ? 1.6 * Math.cos(y - away) : 0) - Math.abs(i) * .22 - (d < 2.6 ? 9 : 0) + this.fits(y, Math.min(d, 5)); if (s > bs) { bs = s; best = y; } }
    this.esc = {yaw: best, t: 0, rev: see(this.yaw, 3) < 1.9 || Math.abs(wrap(best - this.yaw)) > 1.1, go: 0};
  }
  fits(y, d) { const x = this.x + Math.sin(y) * d, z = this.z + Math.cos(y) * d, r = roadAt(x, z); return r ? 4 : -3; } // stay with the street, not the back yards
  out(dt, see) { // paddle back with the bars over, then drive through the gap
    const o = this.esc, err = wrap(o.yaw - this.yaw), x = this.x, z = this.z; o.t += dt;
    if (o.rev) { const room = see(this.yaw + Math.PI, 2.5) > 1.5; this.move(dt, room ? -2.7 : 0, clamp(err * 3, -1.7, 1.7)); if (this.speed < -.4) this.yaw = wrap(this.yaw + clamp(err, -.9, .9) * dt); if (o.t > 1.15 || (!room && o.t > .35) || (Math.abs(err) < .25 && see(this.yaw, 4) > 3.4)) { o.rev = false; o.t = 0; } } // a push with the feet swings the bike too
    else { this.move(dt, 4.6, err * 4); if (this.speed < 1.5) this.yaw = wrap(this.yaw + clamp(err, -1, 1) * 1.6 * dt); o.go += Math.hypot(this.x - x, this.z - z); if (o.go > 3.6 || o.t > 1.3) { const to = this.wp[0].corner ? this.wp[0].n : null, road = to && this.wp[0].e; this.esc = null; if (to) this.rejoin(this.yaw, to, road); else this.rejoin(o.yaw); this.lat = this.frame().lat; } }
    return this.speed * dt;
  }
}
