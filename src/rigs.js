// Riders and bikes made in Blender, and the path follower that drives everyone else.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {lit} from './materials.js';
import {other, edges, RAIL_Z} from './plan.js';

const lib = {};
const MATS = {
  g_cloth: lit(new T.MeshLambertMaterial({vertexColors: true})),
  g_shiny: lit(new T.MeshPhongMaterial({vertexColors: true, shininess: 70, specular: '#9a9a9a'})),
  g_glow: new T.MeshBasicMaterial({vertexColors: true}),
};
export async function loadRigs(names, tick) {
  const L = new GLTFLoader();
  await Promise.all(names.map(async n => {
    const g = await L.loadAsync(`assets/game/${n}.glb`);
    g.scene.traverse(o => { if (o.isMesh) { o.material = MATS[o.material.name] || MATS.g_cloth; o.castShadow = o.receiveShadow = true; if (o.isSkinnedMesh) o.frustumCulled = false; } });
    lib[n] = g; tick(n);
  }));
}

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
    this.spin += dist / .265; for (const w of this.wheels) w.rotation.x = this.spin;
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

const KINDS = [['mobil', 13, 1.7, .92, 2.15, 7.6], ['pemotor0', 8, 2.6, .4, .95, 8.4], ['pemotor1', 6, 2.6, .4, .95, 8.8], ['pemotor2', 5, 2.6, .4, .95, 8], ['pemotor3', 5, 2.6, .4, .95, 8.8], ['bus', 3, 1.5, 1.2, 4.05, 6.4], ['becak', 4, 3.1, .6, 1.4, 2.8], ['andong', 3, 3.0, .85, 2.7, 2.6]];
export class Traffic {
  constructor(scene, city, mat, colors) {
    this.list = []; this.mesh = {};
    for (const [n, c, off, hw, hl, v] of KINDS) {
      const m = new T.InstancedMesh(city.types[n].geo, mat, c); m.frustumCulled = false; m.receiveShadow = true;
      for (let i = 0; i < c; i++) { m.setColorAt(i, colors[(i * 3 + n.length) % colors.length]); this.list.push({f: new Follower(off), n, i, hw, hl, v: v * (.85 + Math.random() * .3), far: 1e9, honk: 0}); }
      this.mesh[n] = m; scene.add(m);
    }
    this.tmp = new T.Object3D();
  }
  spawn(c, p, near) {
    for (let k = 0; k < 40; k++) {
      const e = edges[Math.floor(Math.random() * edges.length)]; if (e.road.alley || e.len < 30) continue;
      const n = Math.random() < .5 ? e.a : e.b; c.f.start(e, n, .15 + Math.random() * .7);
      const d = Math.hypot(c.f.x - p.x, c.f.z - p.z);
      if (d > (near ? 25 : 130) && d < 230 && !this.list.some(q => q !== c && q.f.e && Math.hypot(q.f.x - c.f.x, q.f.z - c.f.z) < 9)) { c.f.speed = c.v; return; }
    }
  }
  update(dt, p, train, near) {
    for (const c of this.list) {
      const f = c.f, d = f.e ? Math.hypot(f.x - p.x, f.z - p.z) : 1e9; c.far = d;
      if (d > 260) { this.spawn(c, p, near); continue; }
      let v = c.v; const sx = Math.sin(f.yaw), cz = Math.cos(f.yaw);
      const block = (x, z, m) => { const a = (x - f.x) * sx + (z - f.z) * cz, b = Math.abs((x - f.x) * cz - (z - f.z) * sx); if (a > 0 && a < m + c.hl + 5 + f.speed * .7 && b < c.hw + 1) v = Math.min(v, Math.max(0, (a - m - c.hl - 1.6) * .9)); };
      for (const o of this.list) if (o !== c && Math.abs(o.f.x - f.x) < 22 && Math.abs(o.f.z - f.z) < 22) { if (Math.cos(o.f.yaw - f.yaw) > -.3) block(o.f.x, o.f.z, o.hl); }
      if (d < 25) block(p.x, p.z, 1);
      if (train && Math.abs(f.z - RAIL_Z) < 22 && Math.abs(f.z - RAIL_Z) > 5 && (RAIL_Z - f.z) * cz > 0) v = Math.min(v, Math.max(0, (Math.abs(f.z - RAIL_Z) - 7) * .8));
      if (v < .3 && f.speed < .4) { c.stuck = (c.stuck || 0) + dt; if (c.stuck > 9 && d > 60) { this.spawn(c, p); c.stuck = 0; } } else c.stuck = 0;
      f.step(dt, v, 5);
      const t = this.tmp; t.position.set(f.x, 0, f.z); t.rotation.set(0, f.yaw, c.hw < .5 ? -(f.turn || 0) * f.speed * .018 : 0); t.updateMatrix(); this.mesh[c.n].setMatrixAt(c.i, t.matrix);
    }
    for (const m of Object.values(this.mesh)) m.instanceMatrix.needsUpdate = true;
  }
}
