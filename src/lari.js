// How klitih ride: a line through the corner instead of a string of points, brakes before the
// turn, the bike leaning as hard as it corners, a way out of whatever blocks the road.
import {other, edges, roadAt} from './plan.js';
import {Follower, wrap} from './rigs.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Runner extends Follower {
  constructor(off, choose) { super(off, choose, {b: .62, tight: 2.1, grip: 4.6, wide: 4.5}); this.stall = this.tries = 0; this.aim = this.esc = null; this.hot = false; this.calm = this.turned = 9; }
  lane(e) { return e.road.alley ? .5 : Math.min(1.45, e.w / 2 - 2.05); } // the planned line; where in the lane they ride is `off`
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
  // One step of riding. v: the speed they want. see(yaw, reach): clear metres that way.
  ride(dt, v, see) {
    this.turned += dt; this.calm += dt; this.grip = this.hot ? 7.6 : 4.6; this.tight = this.esc ? 1.3 : 2.1; if (this.esc) return this.out(dt, see);
    this.line(dt, v, this.aim ?? (this.wp[0].mid || this.wp[1].mid && this.dist(this.wp[0]) < 6 || this.here.road.alley ? 0 : this.off - this.lane(this.here)), this.hot ? Math.max(2.4, 6.2 - this.speed * .22) : 3, this.hot ? 7.5 : 4.5); return this.speed * dt;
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
    if (o.rev) { const room = see(this.yaw + Math.PI, 2.5) > 1.5; this.move(dt, room ? -2.7 : 0, clamp(err * 3, -2, 2)); if (o.t > 1.3 || (!room && o.t > .25) || (Math.abs(err) < .25 && see(this.yaw, 4) > 3.4)) { o.rev = false; o.t = 0; } }
    else { this.move(dt, 4.6, err * 4, 6); o.go += Math.hypot(this.x - x, this.z - z); if (o.go > 3.6 || o.t > 1.3) { const to = this.wp[0].corner ? this.wp[0].n : null, road = to && this.wp[0].e; this.esc = null; if (to) this.rejoin(this.yaw, to, road); else this.rejoin(o.yaw); this.lat = this.frame().lat; } }
    return this.speed * dt;
  }
}
