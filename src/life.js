// Things that move on the pavements: animated walkers, cooking smoke, headlight pools.
import * as T from 'three';
import {figure, moto} from './rigs.js';
import {dim} from './materials.js';
import {bendGLSL} from './warp.js';
import {edges} from './plan.js';
import {sidewalk} from './city.js';
import {overlap, BIKE} from './physics.js';

const SMOKE = 170, PEDS = 9;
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
    this.city = city; this.o = new T.Object3D(); this.w = [];
    for (let i = 0; i < 18; i++) { const f = figure('ped' + (i * 4 + 1) % PEDS); f.o.scale.setScalar(.97 + (i % 4) * .025); f.o.visible = false; scene.add(f.o); this.w.push({f, d: 1e9}); }
    const g = new T.BufferGeometry(); this.sp = new Float32Array(SMOKE * 3); this.sa = new Float32Array(SMOKE * 3); this.s = Array.from({length: SMOKE}, () => ({t: 1, x: 0, y: -50, z: 0, k: 1}));
    g.setAttribute('position', new T.BufferAttribute(this.sp, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('color', new T.BufferAttribute(this.sa, 3).setUsage(T.DynamicDrawUsage));
    this.smoke = new T.Points(g, new T.PointsMaterial({size: 1.7, map: radial([[0, 'rgba(255,255,255,.45)'], [.5, 'rgba(255,255,255,.14)'], [1, 'rgba(255,255,255,0)']]), vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending})); this.smoke.frustumCulled = false; scene.add(this.smoke);
    const q = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), pm = c => new T.MeshBasicMaterial({map: radial([[0, `rgba(${c},.34)`], [.35, `rgba(${c},.12)`], [1, `rgba(${c},0)`]]), transparent: true, depthWrite: false, blending: T.AdditiveBlending});
    this.front = new T.InstancedMesh(q, pm('255,238,210'), 64); this.back = new T.InstancedMesh(q, pm('200,24,16'), 64);
    for (const m of [this.front, this.back]) { m.frustumCulled = false; m.renderOrder = 2; scene.add(m); }
    this.back.setColorAt(0, new T.Color(1, 1, 1)); this.nf = 420; this.fp = new Float32Array(this.nf * 3); this.fc = new Float32Array(this.nf * 3); this.fs = new Float32Array(this.nf); const fg = new T.BufferGeometry(); for (const [k, a, n] of [['position', this.fp, 3], ['color', this.fc, 3], ['size', this.fs, 1]]) fg.setAttribute(k, new T.BufferAttribute(a, n).setUsage(T.DynamicDrawUsage));
    this.flare = new T.Points(fg, new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: {uH: {value: 800}},
      vertexShader: bendGLSL + 'attribute vec3 color; attribute float size; uniform float uH; varying vec3 c; void main(){ c=color; vec4 m=viewMatrix*vec4(vec3(bend(position.xz),position.y).xzy,1.); m.xyz*=1.-.25/max(length(m.xyz),1.); gl_Position=projectionMatrix*m; gl_PointSize=min(uH*.22,size*uH/max(-m.z,.5)); }',
      fragmentShader: 'varying vec3 c; void main(){ vec2 q=gl_PointCoord-.5; float d=length(q)*2.; if(d>1.) discard; float core=smoothstep(.20,.0,d),halo=pow(1.-d,3.); float ray=pow(max(0.,1.-abs(q.y)*26.),2.)*pow(1.-min(1.,abs(q.x)*2.),2.); float k=core*2.2+halo*.40+ray*.28,a=min(1.,k); gl_FragColor=vec4(c*k/max(a,1e-3),a); }'})); this.flare.frustumCulled = false; this.flare.renderOrder = 5; scene.add(this.flare);
    const sg = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.shade = new T.InstancedMesh(sg, new T.MeshBasicMaterial({map: radial([[0, 'rgba(0,0,0,.74)'], [.45, 'rgba(0,0,0,.52)'], [.78, 'rgba(0,0,0,.16)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3}), 460); this.shade.frustumCulled = false; this.shade.renderOrder = 1; scene.add(this.shade);
    for (const o of [this.smoke, this.front, this.back]) dim(o.material);
    this.near = []; this.nt = 0; this.obst = [];
  }
  puff(x, y, z, k) { const s = this.s[this.pi = ((this.pi || 0) + 1) % 60]; if (s.t < .9 && s.k > .8) return; s.t = .12; s.x = x; s.y = y; s.z = z; s.k = k; }
  spawn(w, p, first) {
    for (let k = 0; k < 26; k++) {
      const pool = Math.random() < .4 && busy.length ? busy : roadside, e = pool[Math.floor(Math.random() * pool.length)], t = Math.random();
      const x = e.a.x + (e.b.x - e.a.x) * t, z = e.a.z + (e.b.z - e.a.z) * t, d = Math.hypot(x - p.x, z - p.z);
      if (d > 62 || (!first && d < 30)) continue;
      w.e = e; w.t = t * e.len; w.dir = Math.random() < .5 ? 1 : -1; w.v = 1.05 + Math.random() * .35; w.s = Math.random() < .5 ? 1 : -1; const sw = sidewalk(e.road); w.off = e.w / 2 + .7 + Math.random() * Math.max(.4, sw - 1.9); w.lat = w.s * w.off; w.aim = w.off; w.st = 'walk'; w.k = 0; w.next = 3 + Math.random() * 12; w.d = d; w.yaw = 0; w.clip = 'walk'; w.y = .15; return;
    }
    w.e = null; w.d = 1e9;
  }
  // Everything on wheels near a stretch of road, as (along, across, speed along).
  movers(w, p, cars, gangs) {
    const r = w.e.road, a = w.e.a, out = [], put = (x, z, yaw, v, hw, car) => { const t = r.v ? z - a.z : x - a.x, l = r.v ? x - a.x : z - a.z; if (Math.abs(l) < r.w / 2 + 1 && Math.abs(t - w.t) < 60) out.push({t, l, v: v * (r.v ? Math.cos(yaw) : Math.sin(yaw)) * w.up, hw, car}); };
    w.up = 1; put(p.x, p.z, p.yaw, p.v, .5, false); for (const c of cars) if (c.far < 110) put(c.f.x, c.f.z, c.f.yaw, c.f.speed, c.hw, true); for (const g of gangs) if (g.state !== 'down' && g.state !== 'stop') put(g.x, g.z, g.f.yaw, g.f.speed, .5, false);
    return out;
  }
  person(w, dt, p, cars, gangs) {
    const e = w.e, r = e.road, len = e.len, H = r.w / 2, ea = r.v ? e.a.hh : e.a.hw, eb = r.v ? e.b.hh : e.b.hw, lo = ea + 1.7, hi = len - eb - 1.7, sg = (r.v ? e.b.z - e.a.z : e.b.x - e.a.x) > 0 ? 1 : -1;
    let clip = 'walk', rate = w.v / 1.15, vt = 0, vl = 0, face = null; w.k += dt; const kerb = H + .45, side = () => Math.sign(w.lat) || 1, risk = () => this.movers(w, p, cars, gangs).map(m => ({...m, t: m.t * sg, v: m.v * sg}));
    if (w.st === 'walk') {
      vt = w.dir * w.v; w.next -= dt; w.probe = (w.probe || 0) - dt; const at = this.at(w);
      if (w.probe < 0) { w.probe = .35; const f = 1.1 * w.dir, x = at.x + (r.v ? 0 : f * sg), z = at.z + (r.v ? f * sg : 0), hit = (o = 0) => { const l = o * side(), X = x + (r.v ? l : 0), Z = z + (r.v ? 0 : l); return this.city.col.hits(X - .28, Z - .28, X + .28, Z + .28, () => true); }; // walk round stalls, poles and parked bikes
        if (hit()) { const sw = sidewalk(r), opt = [-.7, .7, -1.4, 1.4, -2.2, 2.2].filter(o => w.aim + o > H + .35 && w.aim + o < H + sw - .3 && !hit(w.aim + o - Math.abs(w.lat))); if (opt.length) { w.aim += opt[0]; w.jam = 0; } else if (++w.jam > 2) { w.dir *= -1; w.jam = 0; } } else w.jam = 0; }
      vl = Math.max(-.9, Math.min(.9, (w.aim - Math.abs(w.lat)) * 3)) * side();
      if ((w.t < lo && w.dir < 0) || (w.t > hi && w.dir > 0)) { w.t = Math.max(lo, Math.min(hi, w.t)); if (Math.random() < .7) { w.st = 'wait'; w.k = 0; } else w.dir *= -1; } else if (w.next < 0) { w.next = 9 + Math.random() * 14; if (Math.random() < .4) { w.st = 'wait'; w.k = 0; } }
      if (w.d < 4 && Math.abs(p.v) > 3 && w.st === 'walk') { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), a = (at.x - p.x) * s + (at.z - p.z) * c, b = (at.x - p.x) * c - (at.z - p.z) * s; if (a > -.5 && Math.abs(b) < 1.3) { vl = 3 * side() * (Math.abs(w.lat) < H + sidewalk(r) - .4 ? 1 : 0); clip = 'lari'; rate = 1; } }
    } else if (w.st === 'wait') { // at the kerb: look, wait for a gap, cars give way
      const g = kerb - Math.abs(w.lat); face = -side(); if (Math.abs(g) > .08) { vl = Math.max(-1.2, Math.min(1.2, g * 4)) * side(); clip = 'walk'; } else { clip = 'diam'; rate = 1; }
      if (w.k > 1.1 && Math.abs(g) < .15) { const ok = risk().every(m => { const gap = w.t - m.t, tt = gap * m.v > 0 ? Math.abs(gap / m.v) : 99; return m.car ? !(Math.abs(gap) < 3.4 || (tt < 1.9 && Math.abs(gap) < 14)) : !(Math.abs(gap) < 3 || tt < (H * 2) / 1.5 + .6); }); if (ok) { w.st = 'cross'; w.go = -side(); w.k = 0; } else if (w.k > 14) { w.st = 'walk'; w.dir *= -1; w.next = 12; } }
    } else if (w.st === 'cross') {
      let sp = 1.45; face = w.go; clip = 'walk'; rate = 1.2; let hold = false, dash = false;
      for (const m of risk()) { if (Math.abs(m.v) < 1) continue; const tt = (w.t - m.t) / m.v; if (tt < 0 || tt > 2.2) continue; const ahead = (m.l - w.lat) * w.go; if (Math.abs(m.l - (w.lat + w.go * sp * tt)) < m.hw + .9) { if (ahead > .7 + m.hw * .4) hold = true; else dash = true; } }
      if (dash) { sp = 3.3; clip = 'lari'; rate = 1.05; } else if (hold) { sp = 0; clip = 'diam'; rate = 1.4; }
      vl = w.go * sp; if (w.lat * w.go > kerb) { w.st = 'walk'; w.aim = Math.min(w.off, H + sidewalk(r) - .5); w.next = 14 + Math.random() * 14; w.dir = w.t < lo + 2 ? 1 : w.t > hi - 2 ? -1 : w.dir; }
    } else { // knocked over, then up and off the road
      clip = 'diam'; rate = .3; vt = w.fx * Math.exp(-w.k * 3.2); vl = w.fz * Math.exp(-w.k * 3.2); { const a = this.at(w); if (this.city.col.hits(a.x - .3, a.z - .3, a.x + .3, a.z + .3, () => true)) { w.fx = w.fz = 0; } } if (w.k > 4.2) { w.st = Math.abs(w.lat) < H + .3 ? 'cross' : 'walk'; w.go = Math.sign(w.lat) || 1; w.k = 0; }
    }
    w.t += vt * dt; w.lat += vl * dt; if (w.clip !== clip) w.clip = clip;
    const yaw = w.st === 'down' ? w.yaw : face !== null ? Math.atan2(r.v ? face : 0, r.v ? 0 : face) : Math.atan2(r.v ? vl : vt * sg, r.v ? vt * sg : vl), dy = Math.atan2(Math.sin(yaw - w.yaw), Math.cos(yaw - w.yaw)); w.yaw += dy * Math.min(1, dt * 8);
    w.y += ((Math.abs(w.lat) > H + .02 ? .15 : 0) - w.y) * Math.min(1, dt * 12);
    const lie = w.st === 'down' ? Math.min(1, w.k / .42) ** 1.7 * (1 - Math.max(0, Math.min(1, (w.k - 2.8) / 1.2))) : 0, q = this.at(w), o = w.f.o; o.rotation.order = 'YXZ'; o.position.set(q.x, w.y + .11 * lie, q.z); o.rotation.set(Math.PI / 2 * lie, w.yaw, 0);
    for (const n in w.f.act) { const a = w.f.act[n], g = n === clip ? 1 : 0, v = a.getEffectiveWeight() + (g - a.getEffectiveWeight()) * Math.min(1, dt * 9); a.setEffectiveWeight(v < .01 ? 0 : v); if (g) a.timeScale = rate; }
    w.f.mix.update(dt); w.x = q.x; w.z = q.z; w.d = Math.hypot(q.x - p.x, q.z - p.z);
  }
  at(w) { const e = w.e, f = w.t / e.len; return {x: e.a.x + (e.b.x - e.a.x) * f + (e.road.v ? w.lat : 0), z: e.a.z + (e.b.z - e.a.z) * f + (e.road.v ? 0 : w.lat)}; }
  knock(w, vx, vz) { const e = w.e, r = e.road, sg = (r.v ? e.b.z - e.a.z : e.b.x - e.a.x) > 0 ? 1 : -1; w.st = 'down'; w.k = 0; w.fx = (r.v ? vz : vx) * sg; w.fz = r.v ? vx : vz; w.yaw = Math.atan2(vx, vz); }
  update(dt, p, cars, gangs, q, onHit, cam = p, folk = []) {
    const o = this.o, max = q > .9 ? 18 : q > .6 ? 9 : 6; this.obst.length = 0;
    this.w.forEach((w, i) => {
      if (i >= max) { w.f.o.visible = false; return; }
      if (!w.e || w.d > 70) this.spawn(w, p, w.e === undefined);
      w.f.o.visible = !!w.e; if (!w.e) return;
      this.person(w, dt, p, cars, gangs); const H = w.e.w / 2; if ((w.st === 'cross' || w.st === 'down') && Math.abs(w.lat) < H + .2) this.obst.push({x: w.x, z: w.z, m: .4, w: .75, ped: w});
      if (onHit && w.st !== 'down' && w.d < 2.2 && !p.down) { const m = overlap({x: p.x, z: p.z, yaw: p.yaw, ...BIKE}, {x: w.x, z: w.z, yaw: p.yaw, hw: .22, hl: .22}); if (m) onHit(w, m); }
    });
    this.nt -= dt; if (this.nt < 0) { this.nt = .6; this.near = this.city.steam.filter(s => Math.abs(s[0] - p.x) < 55 && Math.abs(s[2] - p.z) < 55); }
    this.s.forEach((s, i) => {
      s.t += dt * .42; if (s.t >= 1) { const n = this.near[Math.floor(Math.random() * this.near.length)]; if (n) { s.t = Math.random() * .3; s.x = n[0] + (Math.random() - .5) * .5; s.y = n[1]; s.z = n[2] + (Math.random() - .5) * .5; s.k = n[3] || 1; } else { s.t = 0; s.y = -60; } }
      const a = Math.sin(Math.PI * s.t) * .09 * s.k; this.sp.set([s.x + s.t * s.t * .9 + Math.sin(s.t * 6 + i) * .12, s.y + s.t * 2.6, s.z + Math.cos(s.t * 5 + i) * .12], i * 3); this.sa.set([a, a * .92, a * .82], i * 3);
    });
    this.smoke.geometry.attributes.position.needsUpdate = this.smoke.geometry.attributes.color.needsUpdate = true;
    let n = 0, nf = 0; const C = this.col ||= new T.Color(), blinkOn = (this.bt = (this.bt || 0) + dt) % .72 < .4;
    const lamp = (x, y, z, r, g, b, size) => { if (nf >= this.nf) return; this.fp.set([x, y, z], nf * 3); this.fc.set([r, g, b], nf * 3); this.fs[nf++] = size; };
    // pools on the road plus the lamps themselves: head, tail, brake, indicators
    const put = (x, z, yaw, hl, big, brake = 0, blink = 0, y = .72, hw = .4, y0 = 0, lift = true) => {
      if (n >= 64) return; const s = Math.sin(yaw), c = Math.cos(yaw), L = big ? 11 : 8, W = big ? 5 : 3, B = .75 + 1.5 * brake;
      if (lift) { o.rotation.set(0, yaw, 0); o.position.set(x + s * (hl + L * .42), .045, z + c * (hl + L * .42)); o.scale.set(W, 1, L); o.updateMatrix(); this.front.setMatrixAt(n, o.matrix);
      o.position.set(x - s * (hl + .7), .045, z - c * (hl + .7)); o.scale.set(big ? 3 : 1.6, 1, 2.2); o.updateMatrix(); this.back.setMatrixAt(n, o.matrix); this.back.setColorAt(n, C.setRGB(B, B, B)); n++; }
      const dx = cam.x - x, dz = cam.z - z, d = Math.hypot(dx, dz) || 1, f = (dx * s + dz * c) / d, h = Math.max(0, f), t = Math.max(0, -f); if (d > 130) return;
      const nose = big ? hl + .02 : moto.ok ? .52 : .62, tail = big ? hl + .02 : moto.ok ? .93 : .98; for (const k of big ? [-1, 1] : [0]) { const lx = c * hw * .74 * k, lz = -s * hw * .74 * k; if (h > .06) { const q = .25 + 1.5 * h * h; lamp(x + s * nose + lx, y + y0, z + c * nose + lz, q, q * .93, q * .78, big ? .95 : .85); } if (t > .06) { const q = (.35 + .9 * brake) * (.4 + t); lamp(x - s * tail + lx, y + y0 + (big ? .12 : moto.ok ? -.07 : -.02), z - c * tail + lz, q, q * .06, q * .03, .42 + .38 * brake); } }
      if (blink && blinkOn) for (const e of [-1, 1]) { const w = hw * (big ? .92 : .8) * blink; if ((e > 0 ? h : t) > .03) lamp(x + s * (big ? hl : .62) * e + c * w, y + y0, z + c * (big ? hl : .62) * e - s * w, 1.3, .55, .05, .55); }
    };
    for (const c of cars) if (c.far < 190 && c.v > 3.6) put(c.f.x + Math.sin(c.f.yaw) * c.cz, c.f.z + Math.cos(c.f.yaw) * c.cz, c.f.yaw, c.hl, c.hw > .5, c.brake || 0, c.blink || 0, c.n === 'mobil_bus' ? .82 : c.hw > .5 ? .70 : .95, c.hw);
    for (const g of gangs) if (g.state !== 'down' && g.state !== 'stop') { g.br = (g.br || 0) * Math.exp(-5 * dt); if ((g.pv || 0) - g.f.speed > 2 * dt) g.br = 1; g.pv = g.f.speed; put(g.x, g.z, g.f.yaw, 1, false, g.br, 0, .95); }
    if (!p.down) put(p.x, p.z, p.yaw + (p.drift || 0), 1, false, p.bk > .15 ? 1 : 0, Math.abs(p.w || 0) > .5 ? Math.sign(p.w) : 0, .95, .4, p.y || 0, false);
    this.flare.geometry.setDrawRange(0, nf); for (const k of ['position', 'color', 'size']) this.flare.geometry.attributes[k].needsUpdate = true;
    let ns = 0; const dark = (x, y, z, yaw, a, b) => { if (ns >= 460) return; o.position.set(x, y + .02, z); o.rotation.set(0, yaw, 0); o.scale.set(a, 1, b); o.updateMatrix(); this.shade.setMatrixAt(ns++, o.matrix); };
    if (!p.down) dark(p.x, p.y || 0, p.z, p.yaw, .55, 1.25); for (const c of cars) if (c.far < 70) dark(c.f.x + Math.sin(c.f.yaw) * c.cz, 0, c.f.z + Math.cos(c.f.yaw) * c.cz, c.f.yaw, c.hw * 1.32, c.hl * 1.14);
    for (const g of gangs) if (g.d < 70) { if (g.rig?.bodies) for (const b of g.rig.wreck) dark(b.x, 0, b.z, b.yaw, b.hw * 1.3, b.hl * 1.15); else dark(g.x, 0, g.z, g.f.yaw, .55, 1.25); }
    for (const w of this.w) if (w.e && w.f.o.visible && w.d < 40) dark(w.x, w.y, w.z, w.yaw, .34, .32); for (const m of folk) if (m.visible) dark(m.position.x, m.position.y, m.position.z, 0, .34, .32);
    const G = this.city.contact; for (let i = 0; i < G.length; i += 2) { const r = G[i], h = G[i + 1], M = r.m; dark(r.x + M[0] * h[2] + M[8] * h[3], M[13], r.z + M[2] * h[2] + M[10] * h[3], Math.atan2(M[8], M[10]), h[0], h[1]); }
    this.shade.count = ns; this.shade.instanceMatrix.needsUpdate = true; if (this.back.instanceColor) this.back.instanceColor.needsUpdate = true;
    o.scale.set(1, 1, 1); this.front.count = this.back.count = n; this.front.instanceMatrix.needsUpdate = this.back.instanceMatrix.needsUpdate = true;
  }
}
