// KLX bikes and their riders, plus the path follower that drives everyone else.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {lit, personMat, movingMat} from './materials.js';
import {other, edges, RAIL_Z} from './plan.js';

export const lib = {};
const MATS = {
  g_cloth: lit(new T.MeshLambertMaterial({vertexColors: true}), {rough: .8}),
  g_shiny: lit(new T.MeshStandardMaterial({vertexColors: true, metalness: .35, roughness: .30, envMapIntensity: 1.5}), {rough: .25, mir: .25}),
  g_glow: new T.MeshBasicMaterial({vertexColors: true}),
};
export async function loadRigs(names, tick) {
  const L = new GLTFLoader();
  await Promise.all(names.map(async n => {
    const g = await L.loadAsync(`assets/game/${n}.glb`), bike = n.startsWith('klx');
    g.scene.traverse(o => { if (!o.isMesh) return; o.material = bike ? MATS[o.material.name] || MATS.g_cloth : personMat(n); o.castShadow = o.receiveShadow = true; if (o.isSkinnedMesh) o.frustumCulled = false; });
    lib[n] = g; tick?.(n);
  }));
}
// Static posed copies (stand, sit, ride) keyed "ped0/stand".
export function posed(name, pose) { let r; lib[name].scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.name === pose) r = o.geometry; }); return r; }
export function figure(name) { // skinned walker without the posed copies
  const o = clone(lib[name].scene); for (const p of ['stand', 'sit']) o.getObjectByName(p)?.removeFromParent();
  const mix = new T.AnimationMixer(o), a = mix.clipAction(lib[name].animations.find(c => c.name === 'walk')); a.play(); a.time = Math.random(); return {o, mix, a};
}

const WR = .335;
export class Rig {
  constructor(bike, crew) {
    this.root = new T.Group(); this.lean = new T.Group(); this.root.add(this.lean);
    const b = clone(lib[bike].scene); this.lean.add(b);
    this.front = b.getObjectByName(bike + '_front');
    this.wheels = ['F', 'R'].map(w => b.getObjectByName(`${bike}_wheel${w}`));
    this.mix = []; this.spin = 0; this.act = {};
    for (const c of crew) {
      const o = clone(lib[c].scene), m = new T.AnimationMixer(o); this.lean.add(o); this.mix.push(m);
      const A = {}; for (const a of lib[c].animations) A[a.name] = m.clipAction(a);
      A.ride.play(); A.ride.time = Math.random(); this.act[c] = A;
    }
  }
  swing(on) {
    const a = this.act.si_boncenger; if (!a) return;
    if (on) { a.ride_swing.reset().play(); a.ride.fadeOut(.1); } else { a.ride_swing.fadeOut(.2); a.ride.reset().fadeIn(.2).play(); }
  }
  pose(x, z, yaw, lean, steer, dist, dt, y = 0) {
    this.root.position.set(x, y, z); this.root.rotation.y = yaw; this.lean.rotation.z = -lean;
    if (this.front) this.front.rotation.y = steer;
    this.spin += dist / WR; for (const w of this.wheels) w.rotation.x = this.spin;
    for (const m of this.mix) m.update(dt);
  }
}

export const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// Drives along the road graph, keeping left like Indonesian traffic does.
export class Follower {
  constructor(off, choose) { this.off = off; this.choose = choose || this.random; this.wp = []; this.speed = 0; this.yaw = 0; this.x = this.z = 0; }
  random(n, e) { const o = n.out.filter(q => q !== e && !q.road.alley); return o.length ? o[Math.floor(Math.random() * o.length)] : e; }
  start(e, from, f = .5) {
    this.e = e; this.to = other(e, from); this.wp = [];
    const dx = (this.to.x - from.x) / e.len, dz = (this.to.z - from.z) / e.len, o = this.lane(e);
    this.x = from.x + dx * e.len * f + dz * o; this.z = from.z + dz * e.len * f - dx * o; this.yaw = Math.atan2(dx, dz); this.fill();
  }
  lane(e) { return e.road.alley ? Math.min(.9, this.off * .4) : Math.min(this.off, e.w / 2 - 1.2); }
  seg(e, n, end) { // lane point near node n, on edge e, driving towards (end) or away from it
    const o = other(e, n), k = end ? 1 : -1, dx = k * (n.x - o.x) / e.len, dz = k * (n.z - o.z) / e.len, h = (e.road.v ? n.hh : n.hw) + 1.5, l = this.lane(e);
    return {x: n.x - k * dx * h + dz * l, z: n.z - k * dz * h - dx * l, n, turn: 0};
  }
  fill() {
    while (this.wp.length < 3) {
      this.wp.push(this.seg(this.e, this.to, true));
      const q = this.choose(this.to, this.e), last = this.wp[this.wp.length - 1];
      const a = Math.atan2(this.to.x - other(this.e, this.to).x, this.to.z - other(this.e, this.to).z), t = other(q, this.to), b = Math.atan2(t.x - this.to.x, t.z - this.to.z);
      last.turn = Math.abs(wrap(b - a)); last.corner = true;
      this.wp.push(this.seg(q, this.to, false)); this.e = q; this.to = t;
    }
  }
  step(dt, v, acc = 8) {
    let w = this.wp[0], dx = w.x - this.x, dz = w.z - this.z, d = Math.hypot(dx, dz);
    if (w.corner && w.turn > .5) v = Math.min(v, 5 + d * .5);
    this.speed += Math.max(-acc * 2.2, Math.min(acc, (v - this.speed) * 3)) * dt;
    const want = Math.atan2(dx, dz), err = wrap(want - this.yaw), rate = 1.3 + this.speed * .16;
    const t = Math.max(-rate, Math.min(rate, err * 5)); this.turn = t; this.yaw = wrap(this.yaw + t * dt);
    const s = this.speed * dt; this.x += Math.sin(this.yaw) * s; this.z += Math.cos(this.yaw) * s;
    const r = Math.hypot(this.x, this.z + 680); if (r < 5.6 && r > .1) { this.x *= 5.6 / r; this.z = -680 + (this.z + 680) * 5.6 / r; }
    if (d < 2 + this.speed * .14 || (d < 9 && Math.abs(err) > 1.7)) { this.wp.shift(); this.fill(); }
    return s;
  }
}

// kind, count, lane offset, half width, half length, speed, riders drawn with it
const KINDS = [['mobil_mpv', 6, 1.7, .86, 2.1, 7.6], ['mobil_van', 5, 1.7, .76, 1.86, 7.2], ['mobil_sedan', 4, 1.7, .86, 2.2, 8], ['mobil_bus', 2, 1.5, 1.02, 3.2, 6.2], ['klx', 16, 2.6, .42, 1.05, 8.6], ['becak', 3, 3.1, .6, 1.4, 2.8], ['andong', 2, 3.0, .85, 2.7, 2.6]];
export class Traffic {
  constructor(scene, city, colors) {
    this.list = []; this.mesh = {}; this.riders = [];
    const M = (geo, mat, c) => { const m = new T.InstancedMesh(geo, mat, c); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m; };
    for (const [n, c, off, hw, hl, v] of KINDS) {
      const m = M(city.types[n].geo, movingMat, c); this.mesh[n] = m;
      const seats = city.types[n].people || [];
      for (let i = 0; i < c; i++) { m.setColorAt(i, colors[(i * 3 + n.length) % colors.length]); this.list.push({f: new Follower(off), n, i, hw, hl, v: v * (.85 + Math.random() * .3), far: 1e9, col: colors[(i * 3 + n.length) % colors.length]}); }
      if (n === 'klx') for (let k = 0; k < 4; k++) this.riders.push({n, m: M(posed('rider' + k, 'ride'), personMat('rider' + k), Math.ceil(c / 4)), pick: i => i % 4 === k, at: null});
      seats.forEach(([x, y, z, r, p], k) => { const g = 'ped' + (k * 2 + n.length) % 7; this.riders.push({n, m: M(posed(g, p === 'sit' ? 'sit' : 'stand'), personMat(g), c), pick: () => true, at: new T.Matrix4().makeRotationY(r * Math.PI / 180).setPosition(x, z, -y)}); });
    }
    this.tmp = new T.Object3D(); this.mt = new T.Matrix4();
  }
  spawn(c, p, near) {
    for (let k = 0; k < 40; k++) {
      const e = edges[Math.floor(Math.random() * edges.length)]; if (e.road.alley || e.len < 30) continue;
      const n = Math.random() < .5 ? e.a : e.b; c.f.start(e, n, .15 + Math.random() * .7);
      const d = Math.hypot(c.f.x - p.x, c.f.z - p.z);
      if (d > (near ? 25 : 120) && d < 220 && !this.list.some(q => q !== c && q.f.e && Math.hypot(q.f.x - c.f.x, q.f.z - c.f.z) < 9)) { c.f.speed = c.v; return; }
    }
  }
  update(dt, p, train, near, view) {
    for (const m of Object.values(this.mesh)) m.count = 0;
    for (const r of this.riders) r.m.count = 0;
    for (const c of this.list) {
      const f = c.f, d = f.e ? Math.hypot(f.x - p.x, f.z - p.z) : 1e9; c.far = d;
      if (d > 250) { this.spawn(c, p, near); continue; }
      let v = c.v; const sx = Math.sin(f.yaw), cz = Math.cos(f.yaw);
      const block = (x, z, m) => { const a = (x - f.x) * sx + (z - f.z) * cz, b = Math.abs((x - f.x) * cz - (z - f.z) * sx); if (a > 0 && a < m + c.hl + 5 + f.speed * .7 && b < c.hw + 1) v = Math.min(v, Math.max(0, (a - m - c.hl - 1.6) * .9)); };
      for (const o of this.list) if (o !== c && Math.abs(o.f.x - f.x) < 22 && Math.abs(o.f.z - f.z) < 22) { if (Math.cos(o.f.yaw - f.yaw) > -.3) block(o.f.x, o.f.z, o.hl); }
      if (d < 25) block(p.x, p.z, 1);
      if (train && Math.abs(f.z - RAIL_Z) < 22 && Math.abs(f.z - RAIL_Z) > 5 && (RAIL_Z - f.z) * cz > 0) v = Math.min(v, Math.max(0, (Math.abs(f.z - RAIL_Z) - 7) * .8));
      if (v < .3 && f.speed < .4) { c.stuck = (c.stuck || 0) + dt; if (c.stuck > 9 && d > 60) { this.spawn(c, p); c.stuck = 0; } } else c.stuck = 0;
      f.step(dt, v, 5);
      const t = this.tmp; t.position.set(f.x, 0, f.z); t.rotation.set(0, f.yaw, c.hw < .5 ? -(f.turn || 0) * f.speed * .018 : 0); t.updateMatrix();
      if (view) { const x = f.x - view.x, z = f.z - view.z, a = x * view.dx + z * view.dz; if (d > view.R || a < -5 || Math.abs(x * view.dz - z * view.dx) > a * 1.5 + 9) continue; } // draw only what the camera can see
      const m = this.mesh[c.n]; m.setMatrixAt(m.count, t.matrix); m.setColorAt(m.count++, c.col);
      for (const r of this.riders) if (r.n === c.n && r.pick(c.i)) r.m.setMatrixAt(r.m.count++, r.at ? this.mt.multiplyMatrices(t.matrix, r.at) : t.matrix);
    }
    for (const m of Object.values(this.mesh)) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    for (const r of this.riders) { r.m.visible = r.m.count > 0; r.m.instanceMatrix.needsUpdate = true; }
  }
}
