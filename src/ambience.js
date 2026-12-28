// Night air: drizzle, lamp haze, moths, litter in the wind, skid marks.
import * as T from 'three';
import {U, dim} from './materials.js';
import {bendGLSL} from './warp.js';
import {edges} from './plan.js';

const BOX = 30, TALL = 13;
export class Ambience {
  constructor(scene, city, calm) {
    this.city = city; this.calm = calm; this.rain = 0; this.want = 0; this.flash = 0; this.nextFlash = 9; this.t = 0; this.pick = 0;
    const u = this.u = {uTime: U.uTime, uCam: {value: new T.Vector3()}, uRain: {value: 0}};
    // streaks: two vertices a drop, wrapped into a box round the camera on the GPU
    const N = 900, a = new Float32Array(N * 6), e = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const x = Math.random() * BOX, y = Math.random() * TALL, z = Math.random() * BOX; a.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a, 3)); g.setAttribute('e', new T.BufferAttribute(e, 1));
    this.drops = new T.LineSegments(g, new T.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `attribute float e; uniform float uTime,uRain; uniform vec3 uCam; varying float a;
        void main(){ float s=fract(position.x*7.13+position.z*3.71),v=10.+3.*s; vec3 b=vec3(${BOX}.,${TALL}.,${BOX}.),p=position+vec3(1.4,-v,.6)*uTime; p=mod(p-uCam+b*.5,b)-b*.5+uCam; p-=vec3(1.4,-v,.6)*.034*e; a=(1.-e*.8)*step(s,uRain)*smoothstep(15.,5.,length(p-uCam)); if(p.y<.02) a=0.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(vec3(.62,.68,.78)*a*.34,1.); }'}));
    // splashes jump to a new spot every quarter second
    const M = 420, q = new Float32Array(M * 3); for (let i = 0; i < q.length; i++) q[i] = Math.random(); const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(q, 3));
    this.splash = new T.Points(sg, new T.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `uniform float uTime,uRain; uniform vec3 uCam; varying float a; float h(float n){return fract(sin(n)*43758.5453);}
        void main(){ float c=uTime*4.+position.z*7.,k=floor(c),f=fract(c); vec2 b=vec2(h(position.x*91.7+k*1.7),h(position.y*47.3+k*2.3))*24.; vec2 p=mod(b-uCam.xz+12.,24.)-12.+uCam.xz; a=(1.-f)*step(position.z,uRain)*.5; vec4 m=viewMatrix*vec4(p.x,.03+f*.05,p.y,1.); gl_PointSize=min(14.,(6.+46.*f)/-m.z*2.); gl_Position=projectionMatrix*m; }`,
      fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.6,.66,.75)*a*smoothstep(.5,.40,d)*smoothstep(.22,.40,d)*.7,1.); }'}));
    for (const o of [this.drops, this.splash]) { o.frustumCulled = false; o.visible = false; scene.add(o); }
    // cones of lit haze under the tall street lamps
    const L = city.halo, tall = this.lamps = []; for (let i = 0; i < L.length; i += 3) tall.push([L[i], L[i + 1], L[i + 2]]);
    const cg = new T.CylinderGeometry(.16, 2.6, 1, 18, 1, true).translate(0, -.5, 0); this.haze = new T.InstancedMesh(cg, new T.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      vertexShader: bendGLSL + 'varying float h,f; varying vec3 w; void main(){ h=-position.y; vec4 p=instanceMatrix*vec4(position,1.); w=p.xyz; vec3 n=normalize(mat3(instanceMatrix)*vec3(normal.x,0.,normal.z)); f=abs(dot(n,normalize(cameraPosition-p.xyz))); p.xz=bend(p.xz); gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: 'uniform float uTime,uRain; varying float h,f; varying vec3 w; void main(){ float s=.75+.25*sin(w.y*1.7+uTime*.5+w.x*2.+sin(w.z*1.3+uTime*.3)); gl_FragColor=vec4(vec3(1.,.86,.66)*pow(1.-h,1.7)*f*f*s*(.050+.07*uRain),1.); }'}), 26);
    // moths circle the nearest lamps
    this.nm = 78; this.mp = new Float32Array(this.nm * 3).fill(-50); const mg = new T.BufferGeometry(); mg.setAttribute('position', new T.BufferAttribute(this.mp, 3).setUsage(T.DynamicDrawUsage)); this.moths = new T.Points(mg, new T.PointsMaterial({size: .045, color: '#ffe9c4', transparent: true, opacity: .85, depthWrite: false}));
    // leaves and paper
    this.bits = Array.from({length: 90}, (_, i) => ({x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, a: Math.random() * 6, s: 0, r: Math.random() * 6, k: i % 4 ? .05 + Math.random() * .05 : .09 + Math.random() * .06, off: true}));
    this.litter = new T.InstancedMesh(new T.PlaneGeometry(1, .62).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({side: T.DoubleSide}), this.bits.length); this.bits.forEach((b, i) => this.litter.setColorAt(i, new T.Color(i % 4 ? ['#5b4322', '#6f5a26', '#3f4a20', '#7a4a1e'][i % 5 % 4] : ['#a9a69c', '#8f9a9e', '#a58f86'][i % 3]).multiplyScalar(.75)));
    // tyre marks
    this.nk = 220; this.ki = 0; this.kp = new Float32Array(this.nk * 12).fill(-9); this.kc = new Float32Array(this.nk * 16); const kg = new T.BufferGeometry(), ix = []; for (let i = 0; i < this.nk; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    kg.setIndex(ix); kg.setAttribute('position', new T.BufferAttribute(this.kp, 3).setUsage(T.DynamicDrawUsage)); kg.setAttribute('color', new T.BufferAttribute(this.kc, 4).setUsage(T.DynamicDrawUsage)); this.marks = new T.Mesh(kg, new T.MeshBasicMaterial({color: '#050506', vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: T.DoubleSide}));
    for (const o of [this.drops, this.splash, this.haze]) dim(o.material);
    for (const o of [this.haze, this.moths, this.litter, this.marks]) { o.frustumCulled = false; scene.add(o); } this.o = new T.Object3D(); this.last = new Map();
  }
  skid(id, x, z, y, on) { // extend the strip belonging to one wheel
    const l = this.last.get(id); if (!on) { this.last.delete(id); return; } if (!l) { this.last.set(id, {x, z}); return; } const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz); if (d < .22) return; if (d > 2.5) { this.last.set(id, {x, z}); return; }
    const w = .055, nx = dz / d * w, nz = -dx / d * w, i = this.ki = (this.ki + 1) % this.nk, h = y + .022; this.kp.set([l.x + nx, h, l.z + nz, l.x - nx, h, l.z - nz, x + nx, h, z + nz, x - nx, h, z - nz], i * 12); for (let k = 0; k < 4; k++) this.kc.set([1, 1, 1, .62], i * 16 + k * 4); this.last.set(id, {x, z}); this.marks.geometry.attributes.position.needsUpdate = true;
  }
  update(dt, cam, p, movers, q) {
    this.t += dt; this.rain += Math.sign(this.want - this.rain) * Math.min(Math.abs(this.want - this.rain), dt * .09); const wet = U.uWet.value; U.uWet.value += (this.rain - wet) * Math.min(1, dt * (this.rain > wet ? .10 : .02));
    this.u.uCam.value.copy(cam); this.u.uRain.value = this.rain * (q > .6 ? 1 : .5); this.drops.visible = this.splash.visible = this.rain > .02;
    this.flash = Math.max(0, this.flash - dt * 2.6); let thunder = false; if (this.rain > .5 && !this.calm) { this.nextFlash -= dt; if (this.nextFlash < 0) { this.nextFlash = 14 + Math.random() * 22; this.flash = 1; thunder = true; } }
    this.pick -= dt; if (this.pick < 0) { this.pick = .5; const near = this.lamps.filter(l => Math.abs(l[0] - p.x) < 80 && Math.abs(l[2] - p.z) < 80).sort((a, b) => Math.hypot(a[0] - p.x, a[2] - p.z) - Math.hypot(b[0] - p.x, b[2] - p.z)); this.close = near.filter(l => l[1] > 2.6).slice(0, 13); const T2 = near.filter(l => l[1] > 7).slice(0, q > .6 ? 26 : 10); T2.forEach((l, i) => { this.o.position.set(l[0], l[1] - .1, l[2]); this.o.rotation.set(0, 0, 0); this.o.scale.set(1, l[1] - .1, 1); this.o.updateMatrix(); this.haze.setMatrixAt(i, this.o.matrix); }); this.haze.count = T2.length; this.haze.instanceMatrix.needsUpdate = true; }
    const c = this.close || []; for (let i = 0; i < this.nm; i++) { const l = c[Math.floor(i / 6)]; if (!l || this.rain > .4) { this.mp[i * 3 + 1] = -50; continue; } const s = this.t * (2.2 + i % 5 * .5) + i * 2.4, r = .28 + .22 * Math.sin(this.t * 1.7 + i); this.mp[i * 3] = l[0] + Math.cos(s) * r; this.mp[i * 3 + 1] = l[1] - .12 + Math.sin(s * 1.7 + i) * .22; this.mp[i * 3 + 2] = l[2] + Math.sin(s * 1.13) * r; } this.moths.geometry.attributes.position.needsUpdate = true;
    // wind plus the wake of whatever rides past
    const gust = Math.max(0, Math.sin(this.t * .33) + Math.sin(this.t * .81 + 2) - .6) * (1 - this.rain * .8), o = this.o;
    this.bits.forEach((b, i) => {
      if (b.off || Math.abs(b.x - p.x) > 48 || Math.abs(b.z - p.z) > 48) { const e = edges[Math.floor(Math.random() * edges.length)], f = Math.random(), x = e.a.x + (e.b.x - e.a.x) * f, z = e.a.z + (e.b.z - e.a.z) * f; if (Math.hypot(x - p.x, z - p.z) > 46) { b.off = true; b.y = -9; } else { const w = (Math.random() < .7 ? .5 - Math.random() * .12 : Math.random() * .5) * e.w * (Math.random() < .5 ? 1 : -1); b.x = x + (e.road.v ? w : 0); b.z = z + (e.road.v ? 0 : w); b.y = .02; b.vx = b.vy = b.vz = 0; b.off = false; } }
      if (!b.off) {
        for (const m of movers) { if (Math.abs(m.v) < 4) continue; const dx = b.x - m.x, dz = b.z - m.z; if (dx * dx + dz * dz > 4.4) continue; const f = Math.abs(m.v) * dt * 1.5, l = Math.hypot(dx, dz) || 1; b.vx += (Math.sin(m.yaw) * .6 + dx / l * .5) * f; b.vz += (Math.cos(m.yaw) * .6 + dz / l * .5) * f; b.vy += f * .5; b.s = 6; }
        if (gust > .2 && b.k < .1) { b.vx += gust * dt * 1.6 * (.5 + (i % 7) / 7); b.vz += gust * dt * .7; if (Math.random() < dt * .8) b.vy += .7 * gust; b.s = Math.max(b.s, gust * 3); }
        b.vy -= 3.2 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const dr = Math.exp(-(b.y < .03 ? 4.5 : 1.1) * dt); b.vx *= dr; b.vz *= dr; if (b.y < .02) { b.y = .02; b.vy = Math.max(0, b.vy); b.s *= Math.exp(-5 * dt); } b.a += b.s * dt; b.r += b.s * .4 * dt;
      }
      const air = Math.min(1, (b.y - .02) * 5); o.position.set(b.x, b.y, b.z); o.rotation.set(Math.sin(b.a) * air, b.r, Math.cos(b.a * 1.3) * air); o.scale.setScalar(b.off ? 0 : b.k); o.updateMatrix(); this.litter.setMatrixAt(i, o.matrix);
    }); this.litter.instanceMatrix.needsUpdate = true;
    for (let i = 3; i < this.kc.length; i += 4) if (this.kc[i] > 0) this.kc[i] = Math.max(0, this.kc[i] - dt * .035); this.marks.geometry.attributes.color.needsUpdate = true; return thunder;
  }
}
