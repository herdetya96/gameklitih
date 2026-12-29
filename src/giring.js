// After a catch the neighbours clear the road: they get the riders on their feet, walk them to
// the kerb with their hands on their heads, wheel the bike after them and stand guard there.
import * as T from 'three';
import {lib, wrap} from './rigs.js';
import {roads, roadAt} from './plan.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), HIP = .92;
// Every figure has the same bones, so the legs of one clip go with the arms of another.
let made; export function clips() {
  if (made) return made; const get = (n, c) => lib[n].animations.find(a => a.name === c), W = get('ped0', 'walk'), legs = t => /^(hips|spine|chest|thigh|shin|foot)/.test(t.name), still = t => new t.constructor(t.name, [0], t.values.slice(0, t.getValueSize()));
  const mix = (name, arms) => new T.AnimationClip(name, W.duration, [...W.tracks.filter(legs), ...arms.tracks.filter(t => !legs(t)).map(still)]); return made = {lari: get('ped0', 'lari'), giring: mix('giring', get('si_joki', 'nyerah')), dorong: mix('dorong', get('si_joki', 'ride'))};
}
const paved = (x, z, m) => roads.some(r => Math.abs((r.v ? x : z) - r.c) < r.w / 2 + m && (r.v ? z : x) > r.a - 3 && (r.v ? z : x) < r.b + 3);

export class Giring {
  constructor(g, men, w) { // men: neighbours' userData, w: {city, taken()}
    Object.assign(this, {g, men, w, t: 0, phase: 0, done: false}); this.spot(); const [a, b, c, d] = men; this.pusher = a; this.guard = [b, c]; this.extra = d; this.plan();
  }
  spot() { // a free strip of pavement close by: the bike, then the riders next to it
    const g = this.g, x = g.x, z = g.z, r = roadAt(x, z); if (!r) return; const v = r.v, t0 = v ? z : x, s0 = Math.sign((v ? x : z) - r.c) || 1, at = (t, l) => v ? [r.c + l, t] : [t, r.c + l], C = this.w.city.col;
    const place = (t, s, l) => { const p = o => { const [X, Z] = at(t + o, s * l); return {x: X, z: Z}; }; return {bike: p(0), seat: [p(1.75), p(2.7)], yaw: v ? 0 : Math.PI / 2, road: v ? -s * Math.PI / 2 : s > 0 ? Math.PI : 0, s, v}; };
    if (!r.alley) for (let i = 0; i < 34; i++) for (const s of [s0, -s0]) for (const e of [.95, 1.5, 2.1]) {
      const t = t0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.2, l = r.w / 2 + e, [ax, az] = at(t - 1.05, s * (l - .42)), [bx, bz] = at(t + 3.1, s * (l + .42)), box = [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)];
      if (t < r.a + 6 || t > r.b - 8 || C.hits(...box, () => true)) continue; let ok = true; for (const o of [-1.2, 0, 1.7, 3.3]) if (paved(...at(t + o, s * l), .2)) ok = false; const q = place(t, s, l); if (!ok || this.w.taken().some(p => Math.hypot(p.bike.x - q.bike.x, p.bike.z - q.bike.z) < 5)) continue; this.to = q; return;
    }
    this.to = place(t0, s0, r.w / 2 - .5); // an alley, or no room: as close to the wall as it gets
  }
  plan() { // where everyone runs to first
    const g = this.g, R = g.rig, b = R.bodies, m = R.root.position; this.men.forEach(u => u.push = false);
    const near = (u, x, z, d) => { if (!u) return; const a = Math.atan2(u.o.position.x - x, u.o.position.z - z); u.to = {x: x + Math.sin(a) * d, z: z + Math.cos(a) * d}; u.look = {x, z}; };
    near(this.pusher, m.x, m.z, .95); b.forEach((q, i) => near(this.guard[i], q.g.position.x, q.g.position.z, .85)); near(this.extra, g.x, g.z, 2.4);
  }
  update(dt) {
    const g = this.g, R = g.rig, B = R.bodies, m = R.root; this.t += dt; if (!this.to) return false;
    if (!this.phase) { // still tumbling to rest, help on the way
      const here = this.men.every(u => u === this.extra || Math.hypot(u.o.position.x - u.to.x, u.o.position.z - u.to.z) < .45); if (this.t < 1.1 || !(here && B.every(b => b.calm > .5)) && this.t < 7.5) { this.plan(); return false; }
      this.phase = 1; this.t = 0; R.lift(); R.carry(null); R.show(); this.men.forEach(u => u.look = null); this.walk = B.map((b, i) => ({b, to: this.to.seat[i] || this.to.seat[0], v: 0, sat: 0})); this.bike = {v: 0, yaw: m.rotation.y, in: false};
    }
    const C = this.w.city, curb = (x, z) => C.onCurb(x, z) ? .15 : 0, T0 = this.to; let busy = false;
    this.walk.forEach((w, i) => {
      const P = w.b.g.position, G = w.b.g, dx = w.to.x - P.x, dz = w.to.z - P.z, d = Math.hypot(dx, dz), stuck = this.t > 16; w.in ||= d < .12 || stuck;
      const want = w.in || this.t < .9 + i * .35 ? 0 : Math.min(1.35, .35 + d * 1.1); w.v += (want - w.v) * Math.min(1, dt * 5); if (d > .01) { const s = Math.min(d, w.v * dt); P.x += dx / d * s; P.z += dz / d * s; const q = C.col.resolve({x: P.x, z: P.z}, .24); if (!w.in) { P.x += q.x; P.z += q.z; } }
      const y = w.in ? T0.road : Math.atan2(dx, dz); G.rotation.y = wrap(G.rotation.y + clamp(wrap(y - G.rotation.y) * 6, -3.4, 3.4) * dt); if (w.in && Math.abs(wrap(y - G.rotation.y)) < .3) w.sat += dt; R.up(w.b.who, w.sat <= .15, w.v); if (w.sat < 1.2) busy = true;
      G.rotation.x += (Math.round(G.rotation.x / (2 * Math.PI)) * 2 * Math.PI - G.rotation.x) * Math.min(1, dt * 6); P.y += (HIP + curb(P.x, P.z) - P.y) * Math.min(1, dt * 9);
      const u = this.guard[i]; if (u) { const s = Math.sin(G.rotation.y), c = Math.cos(G.rotation.y); if (w.in) { const k = T0.s * .95, e = i ? .55 : -.55; u.to = T0.v ? {x: w.to.x + k, z: w.to.z + e * .4} : {x: w.to.x + e * .4, z: w.to.z + k}; u.look = {x: P.x, z: P.z}; if (C.col.hits(u.to.x - .2, u.to.z - .2, u.to.x + .2, u.to.z + .2, () => true)) u.to = {x: w.to.x + (T0.v ? 0 : 1.1), z: w.to.z + (T0.v ? 1.1 : 0)}; } else { const e = i ? -.55 : .55; u.to = {x: P.x - s * .45 + c * e, z: P.z - c * .45 - s * e}; u.look = {x: P.x + s * 3, z: P.z + c * 3}; } u.sp = 2.6; }
    });
    { // the bike: upright, then wheeled over, backwards if that is shorter
      const b = this.bike, dx = T0.bike.x - m.position.x, dz = T0.bike.z - m.position.z, d = Math.hypot(dx, dz); if (this.t > 16) b.in = true; R.stand(dt, b.in); const held = !this.pusher || Math.hypot(this.pusher.o.position.x - m.position.x, this.pusher.o.position.z - m.position.z) < 1.6;
      if (!b.in && this.t > 1.2 && held) {
        const y = Math.atan2(dx, dz); let e = wrap(y - b.yaw), k = 1; if (Math.abs(e) > 1.75) { k = -1; e = wrap(y + Math.PI - b.yaw); } b.yaw = wrap(b.yaw + clamp(e * 3, -1.3, 1.3) * dt); const want = k * Math.min(1.2, .25 + d) * Math.max(0, Math.cos(e) * 1.25 - .25); b.v += (want - b.v) * Math.min(1, dt * 4); const s = Math.min(d, Math.abs(b.v) * dt); m.position.x += dx / (d || 1) * s; m.position.z += dz / (d || 1) * s; R.roll(b.v * dt); if (d < .15) b.in = true;
      } else if (b.in) { b.v = 0; const f = [T0.yaw, T0.yaw + Math.PI].map(q => wrap(q - b.yaw)).sort((p, q) => Math.abs(p) - Math.abs(q))[0]; b.yaw = wrap(b.yaw + clamp(f * 4, -1.2, 1.2) * dt); if (Math.abs(f) > .05) busy = true; } if (!b.in) busy = true;
      m.rotation.y = b.yaw; m.position.y += (curb(m.position.x, m.position.z) - m.position.y) * Math.min(1, dt * 8);
      const u = this.pusher; if (u) { const s = Math.sin(b.yaw), c = Math.cos(b.yaw); u.sp = 2.6; if (b.in && !busy) { u.push = false; u.look = {x: g.x, z: g.z}; } else { u.push = this.t > .2; u.to = {x: m.position.x + c * .52 - s * .30, z: m.position.z - s * .52 - c * .30}; u.look = {x: m.position.x + s * 9 + c * .5, z: m.position.z + c * 9 - s * .5}; } }
    }
    if (this.extra) { const [q] = T0.seat; this.extra.to = {x: q.x + (T0.v ? -T0.s * 1.5 : -1.6), z: q.z + (T0.v ? -1.6 : -T0.s * 1.5)}; if (paved(this.extra.to.x, this.extra.to.z, -.3)) this.extra.to = {x: q.x + (T0.v ? 0 : 2.4), z: q.z + (T0.v ? 2.4 : 0)}; this.extra.look = {x: q.x, z: q.z}; }
    if (!busy) this.done = true; R.layers(dt); return true;
  }
}
// The other ending: a rider with fight left in him picks himself up, runs to the bike and is gone.
// Returns true once everyone is back in the saddle.
export function bangkit(g, dt, col) {
  const R = g.rig, m = R.root, B = R.bodies; if (!R.tegak) { R.rise(); g.up = 0; } g.up += dt; let ready = 0, first = 9; const s = Math.sin(m.rotation.y), c = Math.cos(m.rotation.y);
  B.forEach((b, i) => {
    const P = b.g.position, G = b.g, side = i ? -.42 : .42, X = m.position.x + c * side - s * (i ? .45 : .05), Z = m.position.z - s * side - c * (i ? .45 : .05), dx = X - P.x, dz = Z - P.z, d = Math.hypot(dx, dz), go = g.up > .75 + i * .15, want = !go || d < .1 ? 0 : Math.min(3.1, .8 + d * 2.2); b.run = (b.run || 0) + (want - (b.run || 0)) * Math.min(1, dt * 7);
    const step = Math.min(d, b.run * dt); if (d > .01) { P.x += dx / d * step; P.z += dz / d * step; if (d > .9) { const q = col.resolve({x: P.x, z: P.z}, .24); P.x += q.x; P.z += q.z; } } const l = R.top[b.who]; l.up = true; l.b.timeScale = b.run < .15 ? 0 : b.run / 3.2;
    const y = d > .5 ? Math.atan2(dx, dz) : m.rotation.y; G.rotation.y = wrap(G.rotation.y + clamp(wrap(y - G.rotation.y) * 7, -7, 7) * dt); G.rotation.x += (Math.round(G.rotation.x / (2 * Math.PI)) * 2 * Math.PI - G.rotation.x) * Math.min(1, dt * 6); P.y += (HIP - P.y) * Math.min(1, dt * 7); if (!i) first = d; if (d < .22) ready++;
  });
  if (first < .8) R.stand(dt * 1.6, false); m.position.y += (0 - m.position.y) * Math.min(1, dt * 8); R.layers(dt); return g.up > 1.2 && (ready === B.length && Math.abs(R.lean.rotation.z) < .12 || g.up > 7);
}
