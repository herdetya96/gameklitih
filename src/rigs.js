// KLX bikes and their riders, plus the path follower that drives everyone else.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {lit, personMat, movingMat} from './materials.js';
import {other, edges, RAIL_Z} from './plan.js';
import {overlap, carBox} from './physics.js';

export const lib = {};
const MATS = {
  g_cloth: lit(new T.MeshLambertMaterial({vertexColors: true}), {rough: .8}),
  g_shiny: lit(new T.MeshStandardMaterial({vertexColors: true, metalness: .35, roughness: .30, envMapIntensity: 1.5}), {rough: .25, mir: .25}),
  g_glow: new T.MeshBasicMaterial({vertexColors: true}),
};
export async function loadRigs(names, tick) {
  const L = new GLTFLoader();
  await Promise.all(names.map(async n => {
    const g = await L.loadAsync(`assets/game/${n}.glb`), bike = n.startsWith('klx') || n === 'senjata';
    g.scene.traverse(o => { if (!o.isMesh) return; o.material = bike ? MATS[o.material.name] || MATS.g_cloth : personMat(n); o.castShadow = o.receiveShadow = true; if (o.isSkinnedMesh) o.frustumCulled = false; });
    lib[n] = g; tick?.(n);
  }));
}
// Static posed copies (stand, sit, ride) keyed "ped0/stand".
export function posed(name, pose) { let r; lib[name].scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.name === pose) r = o.geometry; }); return r; }
export function figure(name) { // skinned walker without the posed copies
  const o = clone(lib[name].scene); for (const p of ['stand', 'sit']) o.getObjectByName(p)?.removeFromParent();
  const mix = new T.AnimationMixer(o), act = {}; for (const c of lib[name].animations) { const a = act[c.name] = mix.clipAction(c); a.play(); a.time = Math.random(); a.setEffectiveWeight(c.name === 'walk' ? 1 : 0); }
  return {o, mix, act};
}

const WR = .335, HIP = .92, back = new T.Matrix4().makeRotationZ(2.5).setPosition(.17, 1.44, -.19);
// Put a weapon on a bone. m places it in the figure's rest pose.
function attach(fig, bone, m, kind) {
  let sk; fig.traverse(o => { if (o.isSkinnedMesh) sk = o.skeleton; }); const i = sk.bones.findIndex(b => b.name.replace(/\W/g, '') === bone.replace(/\W/g, ''));
  const o = lib.senjata.scene.getObjectByName(kind).clone(); o.matrixAutoUpdate = false; o.matrix.copy(sk.boneInverses[i]).multiply(m); o.visible = false; sk.bones[i].add(o); return o;
}
export class Rig {
  constructor(bike, crew) {
    this.root = new T.Group(); this.lean = new T.Group(); this.root.add(this.lean);
    const b = clone(lib[bike].scene); this.lean.add(b);
    this.front = b.getObjectByName(bike + '_front');
    this.wheels = ['F', 'R'].map(w => b.getObjectByName(`${bike}_wheel${w}`));
    this.mix = []; this.spin = 0; this.act = {}; this.crew = {}; this.top = {}; this.arms = {}; this.held = null; this.use = null;
    for (const c of crew) {
      const o = clone(lib[c].scene), m = new T.AnimationMixer(o); this.lean.add(o); this.mix.push(m); this.crew[c] = o;
      const A = {}; for (const a of lib[c].animations) A[a.name] = m.clipAction(a);
      A.ride.play(); A.ride.time = Math.random(); this.act[c] = A;
      let grip; o.traverse(q => { if (q.userData.grip) grip = JSON.parse(q.userData.grip); });
      if (grip) for (const t of c === 'mas_jaga' ? ['L', 'R'] : ['R']) {
        const [g, d] = grip[t].map(([x, y, z]) => new T.Vector3(x, z, -y)), up = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
        this.arms[t + 'gir'] = attach(o, 'hand.' + t, new T.Matrix4().setPosition(g), 'gir'); this.arms[t + 'pentung'] = attach(o, 'hand.' + t, new T.Matrix4().compose(g, up, new T.Vector3(1, 1, 1)), 'pentung');
      }
      if (c === 'mas_jaga') for (const k of ['gir', 'pentung']) this.arms['back' + k] = attach(o, 'chest', back, k);
    }
    if (crew.includes('si_boncenger')) this.carry('gir', 'R');
  }
  carry(kind, at = 'back') { this.held = kind && kind !== 'tangan' ? [at, kind] : null; this.show(); }
  show() { const on = this.use || this.held; for (const k in this.arms) this.arms[k].visible = !!on && k === on[0] + on[1]; }
  // One-shot move layered over the riding loop. use: [hand, weapon] shown while it lasts.
  once(who, clip, speed = 1, use = null, loop = false) {
    const A = this.act[who], a = A?.[clip]; if (!a) return; const old = this.top[who]; if (old && old.a !== a) old.a.stop();
    a.reset().play(); a.timeScale = speed; this.top[who] = {a, t: 0, w: old ? old.w : 0, end: loop ? 1e9 : a.getClip().duration / speed}; if (who === 'mas_jaga') { this.use = use; this.show(); }
  }
  swing(on) { if (on) this.once('si_boncenger', 'ride_swing', 1.03); else if (this.top.si_boncenger) this.top.si_boncenger.end = Math.min(this.top.si_boncenger.end, this.top.si_boncenger.t + .15); }
  layers(dt) {
    for (const who in this.top) {
      const l = this.top[who]; if (!l) continue; l.t += dt; l.w = Math.max(0, Math.min(1, l.w + (l.t > l.end - .11 ? -dt / .11 : dt / .07)));
      if (l.t >= l.end) { l.a.stop(); this.top[who] = null; this.act[who].ride.setEffectiveWeight(1); if (who === 'mas_jaga') { this.use = null; this.show(); } } else { l.a.setEffectiveWeight(l.w); this.act[who].ride.setEffectiveWeight(1 - l.w); }
    }
    for (const m of this.mix) m.update(dt);
  }
  pose(x, z, yaw, lean, steer, dist, dt, y = 0) {
    this.root.position.set(x, y, z); this.root.rotation.y = yaw; this.lean.rotation.z = -lean;
    if (this.front) this.front.rotation.y = steer;
    this.spin += dist / WR; for (const w of this.wheels) w.rotation.x = this.spin;
    this.layers(dt);
  }
  // Everybody off: the bike slides on its side, the riders tumble. side: +1 falls left.
  fall(v, side) {
    const r = this.root, yaw = r.rotation.y, s = Math.sin(yaw), c = Math.cos(yaw); this.down = {t: 0, v, vx: s * v * .8 + c * side * 1.5, vz: c * v * .8 - s * side * 1.5, side, still: 0}; this.lean.rotation.order = 'ZXY';
    this.bodies = Object.keys(this.crew).map((who, i) => {
      const o = this.crew[who], g = new T.Group(); g.rotation.order = 'YXZ'; g.position.set(r.position.x - s * i * .5, r.position.y + HIP + .1, r.position.z - c * i * .5); g.rotation.y = yaw; r.parent.add(g); g.add(o); o.position.set(0, -HIP, 0); this.once(who, 'jatuh', 1.2, null, true);
      const k = .72 - i * .16, l = side * (1.4 + i * 1.5); return {who, g, vx: s * v * k + c * l, vy: 2.6 + i * .6, vz: c * v * k - s * l, w: 5 + v * .35, air: true, calm: 0};
    });
  }
  tumble(dt, col, sparks, sit = true) {
    const d = this.down, r = this.root; d.t += dt; const slow = (o, k) => { const v = Math.hypot(o.vx, o.vz), n = Math.max(0, v - k * dt); if (v > 0) { o.vx *= n / v; o.vz *= n / v; } return n; };
    const v = slow(d, 6); r.position.x += d.vx * dt; r.position.z += d.vz * dt; r.rotation.y += d.side * v * .22 * dt; const tilt = -d.side * 1.36; this.lean.rotation.z += (tilt - this.lean.rotation.z) * Math.min(1, dt * 9); r.position.y += (.24 - r.position.y) * Math.min(1, dt * 9); this.spin += v * dt / WR; for (const w of this.wheels) w.rotation.x = this.spin;
    let q = col.resolve(r.position, .6); if (Math.hypot(q.x, q.z) > .02) { d.vx *= .35; d.vz *= .35; } if (v > 1.5 && Math.random() < dt * 40) sparks.burst(r.position.x, .08, r.position.z, 3, 2, [3.2, 1.8, .6], d.vx * .5, d.vz * .5);
    for (const b of this.bodies) {
      const g = b.g; g.position.x += b.vx * dt; g.position.z += b.vz * dt; q = col.resolve(g.position, .35); if (Math.hypot(q.x, q.z) > .02) { b.vx *= .4; b.vz *= .4; }
      if (b.air) { b.vy -= 13 * dt; g.position.y += b.vy * dt; g.rotation.x += b.w * dt; if (g.position.y < .24 && b.vy < 0) { g.position.y = .24; b.vy *= -.32; b.vx *= .72; b.vz *= .72; b.w *= .6; sparks.burst(g.position.x, .1, g.position.z, 8, 1.6, [.5, .45, .4]); if (b.vy < .9) b.air = false; } continue; }
      const u = slow(b, 7.5), lie = Math.round((g.rotation.x - Math.PI / 2) / (2 * Math.PI)) * 2 * Math.PI + Math.PI / 2;
      if (u > .4 || !sit) { g.rotation.x += (lie - g.rotation.x) * Math.min(1, dt * 7); g.position.y += (.17 - g.position.y) * Math.min(1, dt * 8); if (u < .4 && this.top[b.who]) this.top[b.who].a.timeScale = .12; }
      else { if (!b.calm) this.once(b.who, 'nyerah', 1, null, true); b.calm += dt; const up = lie - Math.PI / 2; g.rotation.x += (up - g.rotation.x) * Math.min(1, dt * 5); g.position.y += (HIP - g.position.y) * Math.min(1, dt * 5); }
    }
    this.layers(dt); return this.bodies.every(b => !b.air && Math.hypot(b.vx, b.vz) < .4);
  }
  remount() { for (const b of this.bodies || []) { this.lean.add(b.g.children[0]); this.crew[b.who].position.set(0, 0, 0); b.g.removeFromParent(); this.top[b.who]?.a.stop(); this.top[b.who] = null; this.act[b.who].ride.setEffectiveWeight(1); } this.bodies = null; this.down = null; this.lean.rotation.set(0, 0, 0); this.use = null; this.show(); }
  free() { for (const b of this.bodies || []) b.g.removeFromParent(); this.root.removeFromParent(); }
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
const KINDS = [['mobil_mpv', 6, 1.7, .92, 2.1, 7.6], ['mobil_van', 5, 1.7, .86, 1.86, 7.2], ['mobil_sedan', 4, 1.7, .92, 2.2, 8], ['mobil_bus', 2, 1.6, 1.10, 3.2, 6.2], ['klx', 16, 2.6, .42, 1.05, 8.6], ['becak', 3, 3.1, .5, 1.4, 2.8], ['andong', 2, 3.0, .85, 2.7, 2.6]];
export class Traffic {
  constructor(scene, city, colors) {
    this.list = []; this.mesh = {}; this.riders = [];
    const M = (geo, mat, c) => { const m = new T.InstancedMesh(geo, mat, c); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m; };
    for (const [n, c, off, hw, hl, v] of KINDS) {
      const m = M(city.types[n].geo, movingMat, c); this.mesh[n] = m; city.types[n].geo.computeBoundingBox(); const bb = city.types[n].geo.boundingBox, W = Math.min(hw, bb.max.x), L = (bb.max.z - bb.min.z) / 2 - .04, cz = (bb.max.z + bb.min.z) / 2;
      const seats = city.types[n].people || [];
      for (let i = 0; i < c; i++) { m.setColorAt(i, colors[(i * 3 + n.length) % colors.length]); this.list.push({f: new Follower(off), n, i, hw: n === 'klx' ? .36 : W, hl: L, cz, v: v * (.85 + Math.random() * .3), far: 1e9, col: colors[(i * 3 + n.length) % colors.length]}); }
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
      if (d > (near ? 25 : 120) && d < 220 && !this.list.some(q => q !== c && q.f.e && Math.hypot(q.f.x - c.f.x, q.f.z - c.f.z) < q.hl + c.hl + 6)) { c.f.speed = c.v; return; }
    }
  }
  // Junction manners: only one stream at a time, and turning vehicles go alone.
  junction(c) {
    const f = c.f, w = f.wp[0]; if (!w) return 1e9; const n = w.n;
    if (c.node && c.node !== n && Math.hypot(f.x - c.node.x, f.z - c.node.z) > Math.max(c.node.hw, c.node.hh) + c.hl + 1) this.leave(c);
    if (!w.corner || c.node === n) return 1e9; const d = Math.hypot(w.x - f.x, w.z - f.z); if (d > 8 + c.hl + f.speed) return 1e9;
    const q = n.q ||= new Set(), turn = w.turn > .5, axis = Math.abs(Math.sin(f.yaw)) > .7; for (const o of q) if (o.f.speed < .2 && (o.stuck || 0) > 5) q.delete(o);
    if ([...q].every(o => o.axis === axis && !o.turning && !turn)) { this.leave(c); q.add(c); c.node = n; c.axis = axis; c.turning = turn; return 1e9; }
    return Math.max(0, (d - c.hl - .2) * .9);
  }
  leave(c) { c.node?.q?.delete(c); c.node = null; }
  update(dt, p, train, near, view, extra = []) {
    for (const m of Object.values(this.mesh)) m.count = 0;
    for (const r of this.riders) r.m.count = 0;
    for (const c of this.list) {
      const f = c.f, d = f.e ? Math.hypot(f.x - p.x, f.z - p.z) : 1e9; c.far = d;
      if (d > 250) { this.leave(c); this.spawn(c, p, near); continue; }
      let v = c.v; const sx = Math.sin(f.yaw), cz = Math.cos(f.yaw);
      const block = (x, z, m, w = .45) => { const a = (x - f.x) * sx + (z - f.z) * cz, b = Math.abs((x - f.x) * cz - (z - f.z) * sx); if (a > 0 && a < m + c.hl + 6 + f.speed * .9 && b < c.hw + w + .3) v = Math.min(v, Math.max(0, (a - m - c.hl - 1.3) * .9)); };
      for (const o of this.list) if (o !== c && Math.abs(o.f.x - f.x) < 22 && Math.abs(o.f.z - f.z) < 22) { if (Math.cos(o.f.yaw - f.yaw) > -.3) block(o.f.x, o.f.z, o.hl, o.hw); }
      if (d < 30) block(p.x, p.z, 1); for (const q of extra) if (Math.abs(q.x - f.x) < 24 && Math.abs(q.z - f.z) < 24) block(q.x, q.z, q.m, q.w); c.hit = Math.max(0, (c.hit || 0) - dt); if (c.hit) v = 0;
      v = Math.min(v, this.junction(c));
      if (train && Math.abs(f.z - RAIL_Z) < 22 && Math.abs(f.z - RAIL_Z) > 5 && (RAIL_Z - f.z) * cz > 0) v = Math.min(v, Math.max(0, (Math.abs(f.z - RAIL_Z) - 7) * .8));
      if (c.stuck > 7 && (d > 60 || !c.seen)) { this.leave(c); this.spawn(c, p); c.stuck = 0; continue; }
      const ox = f.x, oz = f.z, oy = f.yaw; f.step(dt, v, 5);
      for (const o of this.list) if (o !== c && o.f.e && Math.abs(o.f.x - f.x) < 9 && Math.abs(o.f.z - f.z) < 9) { // never drive into one another
        const m = overlap(carBox(c), carBox(o)); if (m && (f.x - ox) * m.nx + (f.z - oz) * m.nz < 0) { f.x = ox; f.z = oz; f.yaw = oy; f.speed = 0; break; }
      }
      c.stuck = Math.hypot(f.x - ox, f.z - oz) < .25 * dt ? (c.stuck || 0) + dt : 0; c.seen = false;
      const t = this.tmp; t.position.set(f.x, 0, f.z); t.rotation.set(0, f.yaw, c.hw < .5 ? -(f.turn || 0) * f.speed * .018 : 0); t.updateMatrix();
      if (view) { const x = f.x - view.x, z = f.z - view.z, a = x * view.dx + z * view.dz; if (d > view.R || a < -5 || Math.abs(x * view.dz - z * view.dx) > a * 1.5 + 9) continue; } // draw only what the camera can see
      c.seen = true; const m = this.mesh[c.n]; m.setMatrixAt(m.count, t.matrix); m.setColorAt(m.count++, c.col);
      for (const r of this.riders) if (r.n === c.n && r.pick(c.i)) r.m.setMatrixAt(r.m.count++, r.at ? this.mt.multiplyMatrices(t.matrix, r.at) : t.matrix);
    }
    for (const m of Object.values(this.mesh)) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    for (const r of this.riders) { r.m.visible = r.m.count > 0; r.m.instanceMatrix.needsUpdate = true; }
  }
}
