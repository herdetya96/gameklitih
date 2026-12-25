// Small things that move: pedestrians on the pavements, cooking smoke, headlight pools.
import * as T from 'three';
import {walkMat} from './materials.js';
import {edges, other} from './plan.js';
import {sidewalk} from './city.js';

const SHIRTS = ['#b8322a', '#2c6fc9', '#e8a92c', '#3e8e5a', '#7a4fa0', '#f2ebdd', '#c23a78', '#3b4a6b', '#e0681a', '#1f6b57'].map(c => new T.Color(c));
const N = 34, SMOKE = 170;
const roadside = edges.filter(e => !e.road.alley && e.len > 40), busy = roadside.filter(e => sidewalk(e.road) > 5);

function radial(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [s, v] of stops) f.addColorStop(s, v);
  g.fillStyle = f; g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}

export class Life {
  constructor(scene, city) {
    this.city = city; this.o = new T.Object3D(); this.w = []; this.mesh = [];
    for (const n of ['pejalan', 'pejalan2']) {
      const m = new T.InstancedMesh(city.types[n].geo, walkMat, N); m.frustumCulled = false; m.receiveShadow = true;
      for (let i = 0; i < N; i++) { m.setColorAt(i, SHIRTS[(i * 7 + this.mesh.length * 3) % SHIRTS.length]); this.w.push({m, i, d: 1e9}); }
      this.mesh.push(m); scene.add(m);
    }
    // smoke
    const g = new T.BufferGeometry(); this.sp = new Float32Array(SMOKE * 3); this.sa = new Float32Array(SMOKE * 3); this.s = Array.from({length: SMOKE}, () => ({t: 1, x: 0, y: -50, z: 0, k: 1}));
    g.setAttribute('position', new T.BufferAttribute(this.sp, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('color', new T.BufferAttribute(this.sa, 3).setUsage(T.DynamicDrawUsage));
    this.smoke = new T.Points(g, new T.PointsMaterial({size: 1.5, map: radial([[0, 'rgba(255,255,255,.5)'], [.5, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,0)']]), vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending})); this.smoke.frustumCulled = false; scene.add(this.smoke);
    // light thrown on the road by traffic
    const q = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), pm = c => new T.MeshBasicMaterial({map: radial([[0, `rgba(${c},.85)`], [.35, `rgba(${c},.32)`], [1, `rgba(${c},0)`]]), transparent: true, depthWrite: false, blending: T.AdditiveBlending});
    this.front = new T.InstancedMesh(q, pm('255,226,170'), 64); this.back = new T.InstancedMesh(q, pm('255,40,24'), 64);
    for (const m of [this.front, this.back]) { m.frustumCulled = false; m.renderOrder = 2; scene.add(m); }
    this.near = []; this.nt = 0;
  }
  spawn(w, p, first) {
    for (let k = 0; k < 24; k++) {
      const e = (Math.random() < .4 && busy.length ? busy : roadside)[Math.floor(Math.random() * (Math.random() < .4 ? busy.length : roadside.length))] || roadside[0];
      const t = Math.random(), x = e.a.x + (e.b.x - e.a.x) * t, z = e.a.z + (e.b.z - e.a.z) * t, d = Math.hypot(x - p.x, z - p.z);
      if (d > 80 || (!first && d < 38)) continue;
      w.e = e; w.t = t * e.len; w.dir = Math.random() < .5 ? 1 : -1; w.v = .9 + Math.random() * .6; w.s = Math.random() < .5 ? 1 : -1; const sw = sidewalk(e.road); w.off = e.w / 2 + .7 + Math.random() * Math.max(.4, sw - 1.9); w.dodge = 0; w.d = d; return;
    }
    w.e = null; w.d = 1e9;
  }
  update(dt, p, cars, gangs, q) {
    const o = this.o;
    for (const w of this.w) {
      if (!w.e || w.d > 95) this.spawn(w, p, w.e === undefined);
      if (!w.e || w.i >= N * q) { o.position.set(0, -60, 0); o.updateMatrix(); w.m.setMatrixAt(w.i, o.matrix); continue; }
      const e = w.e, r = e.road; w.t += w.v * w.dir * dt;
      if (w.t < e.a.hw + e.a.hh || w.t > e.len - e.b.hw - e.b.hh) { w.dir *= -1; w.t += w.v * w.dir * dt * 2; }
      const f = w.t / e.len, x0 = e.a.x + (e.b.x - e.a.x) * f, z0 = e.a.z + (e.b.z - e.a.z) * f; let off = (w.off + w.dodge) * w.s; const x = x0 + (r.v ? off : 0), z = z0 + (r.v ? 0 : off);
      w.d = Math.hypot(x - p.x, z - p.z); w.dodge += ((w.d < 3.4 && Math.abs(p.v) > 2 ? 1.5 : 0) - w.dodge) * Math.min(1, dt * 6);
      o.position.set(x, .15, z); o.rotation.set(0, Math.atan2((e.b.x - e.a.x) * w.dir, (e.b.z - e.a.z) * w.dir), 0); o.updateMatrix(); w.m.setMatrixAt(w.i, o.matrix);
    }
    for (const m of this.mesh) m.instanceMatrix.needsUpdate = true;
    // smoke rises from the nearest stalls
    this.nt -= dt; if (this.nt < 0) { this.nt = .6; this.near = this.city.steam.filter(s => Math.abs(s[0] - p.x) < 55 && Math.abs(s[2] - p.z) < 55); }
    this.s.forEach((s, i) => {
      s.t += dt * .42; if (s.t >= 1) { const n = this.near[Math.floor(Math.random() * this.near.length)]; if (n) { s.t = Math.random() * .3; s.x = n[0] + (Math.random() - .5) * .5; s.y = n[1]; s.z = n[2] + (Math.random() - .5) * .5; s.k = n[3] || 1; } else { s.t = 0; s.y = -60; } }
      const a = Math.sin(Math.PI * s.t) * .13 * s.k; this.sp.set([s.x + s.t * s.t * .9 + Math.sin(s.t * 6 + i) * .12, s.y + s.t * 2.6, s.z + Math.cos(s.t * 5 + i) * .12], i * 3); this.sa.set([a, a * .86, a * .70], i * 3);
    });
    this.smoke.geometry.attributes.position.needsUpdate = this.smoke.geometry.attributes.color.needsUpdate = true;
    // headlight and tail-light pools
    let n = 0; const put = (x, z, yaw, hl, big) => {
      if (n >= 64) return; const s = Math.sin(yaw), c = Math.cos(yaw), L = big ? 11 : 8, W = big ? 5 : 3;
      o.rotation.set(0, yaw, 0); o.position.set(x + s * (hl + L * .42), .045, z + c * (hl + L * .42)); o.scale.set(W, 1, L); o.updateMatrix(); this.front.setMatrixAt(n, o.matrix);
      o.position.set(x - s * (hl + .7), .045, z - c * (hl + .7)); o.scale.set(big ? 3.2 : 2, 1, 2.4); o.updateMatrix(); this.back.setMatrixAt(n, o.matrix); n++;
    };
    for (const c of cars) if (c.far < 190 && c.v > 3.6) put(c.f.x, c.f.z, c.f.yaw, c.hl, c.hw > .5);
    for (const g of gangs) put(g.x, g.z, g.f.yaw, .9, false);
    o.scale.set(1, 1, 1); this.front.count = this.back.count = n; this.front.instanceMatrix.needsUpdate = this.back.instanceMatrix.needsUpdate = true;
  }
}
void other;
