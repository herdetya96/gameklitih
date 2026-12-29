// Trail bikes and their riders, plus the path follower that drives everyone else.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {lit, shine, personMat, movingMat, motoMat, motoEnv, COMBO, loadMotoTex, loadSportTex, signal, LITE} from './materials.js';
import {other, edges, RAIL_Z} from './plan.js';
import {overlap, carBox} from './physics.js';
import {bend, curve} from './warp.js';
import {clips} from './giring.js';
import {build, RONDA} from './senjata.js';

export const lib = {};
const MATS = {
  g_cloth: lit(new (LITE ? T.MeshLambertMaterial : T.MeshStandardMaterial)({vertexColors: true}), {rough: .8, detail: 11}),
  g_shiny: lit(new T.MeshStandardMaterial({vertexColors: true, metalness: .35, roughness: .30, envMapIntensity: 1.15}), {rough: .25, mir: .25, detail: 9}),
  g_glow: shine(new T.MeshBasicMaterial({vertexColors: true}), 1, 1.7),
};
export const setEnv = t => { MATS.g_shiny.envMap = t; motoEnv(t); };
// The bought trail bike lives in assets/moto, outside the public repository. Without it the
// game falls back to the home-made KLX.
export const moto = {ok: false, lod: null, part: {}};
export async function loadMoto(dir = 'assets/moto') {
  try {
    const [g] = await Promise.all([new GLTFLoader().loadAsync(`${dir}/moto.glb`), loadMotoTex(dir)]); g.scene.updateMatrixWorld(true);
    for (const o of g.scene.children) { moto.part[o.name] = o; o.traverse(m => { if (m.isMesh) { m.receiveShadow = true; m.layers.enable(1); if (MATS[m.material.name]) m.material = MATS[m.material.name]; } }); }
    moto.part.lod.traverse(m => { if (m.isMesh) moto.lod = m.geometry; }); moto.ok = true;
  } catch (e) { console.info('Motor beli tidak ada, pakai KLX bawaan'); }
  return moto.ok;
}
// The sport bike Mas Jaga can buy, fetched the first time it is needed.
export const sport = {ok: false, scene: null, busy: null, none: false};
fetch('assets/moto/sport.glb', {method: 'HEAD'}).then(r => { sport.none = r.status === 404; }, () => {}); // the public site goes without the bought bikes
export const loadSport = (dir = 'assets/moto') => sport.busy ||= (async () => {
  try {
    const [g, M] = await Promise.all([new GLTFLoader().loadAsync(`${dir}/sport.glb`), loadSportTex(dir)]); g.scene.traverse(m => { if (!m.isMesh) return; const k = m.material.name; m.material = M[k] || MATS[k] || MATS.g_cloth; m.receiveShadow = true; if (k !== 'sport_kaca') m.layers.enable(1); }); sport.scene = g.scene; sport.ok = true;
  } catch (e) { sport.busy = null; console.info('Motor sport tidak ada'); }
  return sport.ok;
})();
// Where wrists, ankles and hips sit on the trail bike, and where they go on the sport bike.
const FIT = {hand: [[.391, 1.132, .186], [.290, .885, .235]], foot: [[.190, .418, -.115], [.200, .445, -.385]], hips: [0, -.045, -.095]};
export const LIVERY = {klx_hero: {keep: 1}, klx_klitih: {pal: ['#17181c', '#7a1015', '#d8d8d2', '#1c1d20']}, klx_kid: {}}; // Mas Jaga keeps the original graphics
function motoBike(name) { // same shape as the KLX files: body, front with its wheel, rear wheel
  const b = new T.Group(), lv = name === 'klx_hero' ? 'near' : 'mid', add = (n, to = b) => { const o = moto.part[n].clone(); to.add(o); return o; }, body = add(lv + '_body'), front = add(lv + '_front'), rear = add(lv + '_wheelR'); let fw; front.traverse(o => { if (o.name === lv + '_wheelF') fw = o; });
  body.name = name + '_body'; front.name = name + '_front'; rear.name = name + '_wheelR'; fw.name = name + '_wheelF'; if (name === 'klx_hero') { add('ronda_body'); add('pelat_hero'); const t = moto.part.ronda_front.clone(); t.position.set(0, 0, 0); t.quaternion.identity(); front.add(t); } else if (name === 'klx_klitih') add('pijakan'); else add('pelat_kid');
  const m = motoMat(LIVERY[name]); b.traverse(o => { if (o.isMesh && o.material.name === 'moto') o.material = m; }); return b;
}
export async function loadRigs(names, tick) {
  const L = new GLTFLoader();
  await Promise.all(names.map(async n => {
    const g = await L.loadAsync(`assets/game/${n}.glb`), bike = n.startsWith('klx') || n === 'senjata';
    g.scene.traverse(o => { if (!o.isMesh) return; o.material = bike ? MATS[o.material.name] || MATS.g_cloth : personMat(n); o.receiveShadow = true; o.layers.enable(1); if (o.isSkinnedMesh) o.frustumCulled = false; });
    lib[n] = g; tick?.(n);
  }));
}
// Static posed copies (stand, sit, ride) keyed "ped0/stand".
export function posed(name, pose) { let r; lib[name].scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.name === pose) r = o.geometry; }); return r; }
export function figure(name) { // skinned walker without the posed copies
  const o = clone(lib[name].scene); for (const p of ['stand', 'sit', 'sila']) o.getObjectByName(p)?.removeFromParent();
  const mix = new T.AnimationMixer(o), act = {}; for (const c of lib[name].animations) { const a = act[c.name] = mix.clipAction(c); a.play(); a.time = Math.random(); a.setEffectiveWeight(c.name === 'walk' ? 1 : 0); }
  return {o, mix, act};
}

const [Q1, Q2, Q3] = [0, 0, 0].map(() => new T.Quaternion()), [V1, V2, V3, V4, V5, V6, V7, V8] = Array.from({length: 8}, () => new T.Vector3());
const WR = .335, HIP = .92, back = new T.Matrix4().makeRotationZ(2.5).setPosition(.17, 1.44, -.19), slung = {gir: new T.Matrix4().makeRotationZ(2.5 - Math.PI).multiply(new T.Matrix4().makeRotationY(Math.PI * .4)).setPosition(.13, 1.43, -.215), bambu: back.clone().multiply(new T.Matrix4().makeTranslation(0, -.2, 0))}; // the sprocket hangs from its handle, the rest stand on theirs
// Put a weapon on a bone. m places it in the figure's rest pose.
function attach(fig, bone, m, kind) {
  let sk; fig.traverse(o => { if (o.isSkinnedMesh) sk = o.skeleton; }); const i = sk.bones.findIndex(b => b.name.replace(/\W/g, '') === bone.replace(/\W/g, ''));
  const o = build(kind, MATS.g_cloth, MATS.g_shiny) || lib.senjata.scene.getObjectByName(kind).clone(); o.matrixAutoUpdate = false; o.matrix.copy(sk.boneInverses[i]).multiply(m); o.visible = false; sk.bones[i].add(o); return o;
}
export class Rig {
  constructor(bike, crew) {
    this.root = new T.Group(); this.lean = new T.Group(); this.root.add(this.lean);
    const b = moto.ok ? motoBike(bike) : clone(lib[bike].scene); this.lean.add(b);
    this.front = b.getObjectByName(bike + '_front');
    this.wheels = ['F', 'R'].map(w => b.getObjectByName(`${bike}_wheel${w}`));
    this.mix = []; this.spin = 0; this.act = {}; this.crew = {}; this.top = {}; this.arms = {}; this.held = null; this.use = null; this.stop = this.back = 0;
    for (const c of crew) {
      const o = clone(lib[c].scene), m = new T.AnimationMixer(o); this.lean.add(o); this.mix.push(m); this.crew[c] = o;
      const A = {}; for (const a of lib[c].animations) A[a.name] = m.clipAction(a);
      A.ride.play(); A.ride.time = Math.random(); for (const k of ['henti', 'mundur']) if (A[k]) { A[k].play(); A[k].setEffectiveWeight(0); } this.act[c] = A;
      let grip; o.traverse(q => { if (q.userData.grip) grip = JSON.parse(q.userData.grip); });
      if (grip) for (const t of c === 'mas_jaga' ? ['L', 'R'] : ['R']) {
        const [g, d] = grip[t].map(([x, y, z]) => new T.Vector3(x, z, -y)), up = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
        this.arms[t + 'gir'] = attach(o, 'hand.' + t, new T.Matrix4().setPosition(g), 'gir'); for (const k of c === 'mas_jaga' ? RONDA : ['pentung']) this.arms[t + k] = attach(o, 'hand.' + t, new T.Matrix4().compose(g, up, new T.Vector3(1, 1, 1)), k);
      }
      if (c === 'mas_jaga') for (const k of ['gir', ...RONDA]) this.arms['back' + k] = attach(o, 'chest', slung[k] || back, k);
    }
    if (crew.includes('si_boncenger')) this.carry('gir', 'R');
  }
  // Swap the bike under the rider.
  mount(kind) {
    const s = kind === 'sport' && sport.ok; if (!!this.fit === s) return; this.old ||= {b: this.lean.children[0], front: this.front, wheels: this.wheels};
    if (s && !this.neu) { const b = clone(sport.scene), n = k => b.getObjectByName(k); this.neu = {b, front: n('front'), wheels: [n('wheelF'), n('wheelR')]}; b.updateMatrixWorld(true); this.neu.grip = [1, -1].map(k => this.neu.front.worldToLocal(new T.Vector3(FIT.hand[1][0] * k, FIT.hand[1][1], FIT.hand[1][2]))); }
    const q = s ? this.neu : this.old; this.lean.remove(this.lean.children[0]); this.lean.add(q.b); this.lean.children.unshift(this.lean.children.pop()); this.front = q.front; this.wheels = q.wheels; this.fit = s ? q : null;
  }
  carry(kind, at = 'back') { this.held = kind && kind !== 'tangan' ? [at, kind] : null; this.show(); }
  show() { const on = this.use || this.held; for (const k in this.arms) this.arms[k].visible = !!on && k === on[0] + on[1]; }
  // One-shot move layered over the riding loop. use: [hand, weapon] shown while it lasts.
  once(who, clip, speed = 1, use = null, loop = false) {
    const A = this.act[who], a = A?.[clip]; if (!a) return; const old = this.top[who]; if (old && old.a !== a) old.a.stop();
    a.reset().play(); a.timeScale = speed; this.top[who] = {a, t: 0, w: old ? old.w : 0, end: loop ? 1e9 : a.getClip().duration / speed}; if (who === 'mas_jaga') { this.use = use; this.show(); }
  }
  swing(on) { if (on) this.once('si_boncenger', 'ride_swing', 1.03); else if (this.top.si_boncenger) this.top.si_boncenger.end = Math.min(this.top.si_boncenger.end, this.top.si_boncenger.t + .15); }
  // Boots: up on the pegs when rolling, down when standing, paddling when pushed backwards.
  feet(v, dt) {
    const h = Math.abs(v) < (this.stop > .5 ? 1.5 : .8) && v > -.25 ? 1 : 0, b = v <= -.25 ? 1 : 0, k = Math.min(1, dt * 6); this.stop += (h - this.stop) * k; this.back += (b - this.back) * k;
    for (const A of Object.values(this.act)) if (A.mundur) A.mundur.timeScale = Math.max(.3, Math.abs(v) * .75);
  }
  base(who, w) { const A = this.act[who], b = A.mundur ? this.back : 0, h = A.henti ? Math.min(1 - b, this.stop + (A.mundur ? 0 : this.back)) : 0; A.ride.setEffectiveWeight(w * (1 - h - b)); A.henti?.setEffectiveWeight(w * h); A.mundur?.setEffectiveWeight(w * b); }
  layers(dt) {
    for (const who in this.act) {
      const l = this.top[who]; if (!l) { this.base(who, 1); continue; } l.t += dt; l.w = Math.max(0, Math.min(1, l.w + (l.t > l.end - .11 ? -dt / .11 : dt / .07)));
      if (l.b) { l.m += Math.max(-dt * 1.5, Math.min(dt * 1.5, (l.up ? 1 : 0) - l.m)); const e = l.m * l.m * (3 - 2 * l.m); l.a.setEffectiveWeight(l.w * (1 - e)); l.b.setEffectiveWeight(l.w * e); this.base(who, 1 - l.w); continue; }
      if (l.t >= l.end) { l.a.stop(); this.top[who] = null; this.base(who, 1); if (who === 'mas_jaga') { this.use = null; this.show(); } } else { l.a.setEffectiveWeight(l.w); this.base(who, 1 - l.w); }
    }
    // The turn of the head goes on top of the clip. Take last frame's turn off first: the mixer
    // skips bones whose clip value did not change, and the turns would pile up.
    if (!this.neck) { const who = Object.keys(this.crew)[0], f = n => { let b; this.crew[who].traverse(o => { if (o.isBone && o.name === n) b = o; }); return b; }; this.neck = [f('neck'), f('head')].filter(Boolean).map(b => ({b, q: b.quaternion.clone()})); this.look = 0; }
    for (const n of this.neck) n.b.quaternion.copy(n.q); if (this.bent) for (const n of this.bent) { n.b.quaternion.copy(n.q); if (n.p) n.b.position.copy(n.p); }
    for (const m of this.mix) m.update(dt);
    for (const n of this.neck) n.q.copy(n.b.quaternion); if (this.bent) for (const n of this.bent) { n.q.copy(n.b.quaternion); if (n.p) n.p.copy(n.b.position); }
    const l = this.top[Object.keys(this.crew)[0]], want = (this.gaze || 0) * (l ? 1 - l.w : 1) * (1 - this.back) * (this.down ? 0 : 1); { const step = (want - this.look) * Math.min(1, dt * 5), lim = 2.4 * dt; this.look += Math.max(-lim, Math.min(lim, step)); } // a neck, not a turret
    if (Math.abs(this.look) > .005) this.neck.forEach((n, i) => n.b.rotateY(this.look * (i ? .55 : .38)));
    this.low = (this.low || 0) + ((this.down || this.bodies ? 0 : this.tuck || 0) * (1 - Math.max(this.stop, this.back)) - (this.low || 0)) * Math.min(1, dt * 4.5); if (this.low > .02 || this.fit && !this.bodies) this.crouch(this.low);
  }
  // Head down behind the bars: the back folds forwards, the eyes stay on the road, and the arms
  // are solved again so that both hands keep hold of what they were holding.
  crouch(k) {
    if (!this.bent) { this.bent = []; this.limb = Object.entries(this.crew).map(([who, o], i) => { const f = n => { let b; o.traverse(q => { if (q.isBone && q.name === n) b = q; }); return b; }, L = {who, o, i, spine: f('spine'), chest: f('chest'), neck: f('neck'), head: f('head'), arm: ['L', 'R'].map(t => [f('upperarm' + t), f('forearm' + t), f('hand' + t)]), leg: ['L', 'R'].map(t => [f('thigh' + t), f('shin' + t), f('foot' + t)]), hips: f('hips')}; for (const b of [L.spine, L.chest, ...(i ? [L.neck, L.head] : []), ...L.arm.flat(), ...L.leg.flat()]) if (b) this.bent.push({b, q: b.quaternion.clone()}); this.bent.push({b: L.hips, q: L.hips.quaternion.clone(), p: L.hips.position.clone()}); return L; }); }
    const turn = (b, q) => { b.parent.getWorldQuaternion(Q1); Q2.copy(Q1).invert().multiply(q).multiply(Q1); b.quaternion.premultiply(Q2); b.updateMatrixWorld(true); };
    this.root.updateWorldMatrix(true, true);
    for (const L of this.limb) {
      const l = this.top[L.who], fit = L.i ? null : this.fit, a = (fit ? (1 - .35 * this.stop) * (l ? 1 - .3 * l.w : 1) + .28 * k : k * (l ? 1 - .55 * l.w : 1)) * (L.i ? .8 : 1); if (a < .02 || !L.spine) continue; const grab = b => b.map(([, , h]) => [h.getWorldPosition(new T.Vector3()), h.getWorldQuaternion(new T.Quaternion())]), hold = grab(L.arm), feet = fit && grab(L.leg), X = V1.set(1, 0, 0).transformDirection(L.o.matrixWorld).clone(), R = g => Q3.setFromAxisAngle(X, g);
      if (fit) { // another bike: whatever rests on the old bars and pegs moves to the new ones, whatever is busy elsewhere stays there
        const shift = (h, j, [from, to], grip) => { const k = j ? -1 : 1, q = L.o.worldToLocal(V2.copy(h[0])), w = 1 - clamp((Math.hypot(q.x - from[0] * k, q.y - from[1], q.z - from[2]) - .06) / .26, 0, 1); if (grip) L.o.worldToLocal(fit.front.localToWorld(V3.copy(grip[j]))); else V3.set(to[0] * k, to[1], to[2]); h[0].copy(L.o.localToWorld(q.add(V3.sub(V4.set(from[0] * k, from[1], from[2])).multiplyScalar(w * w * (3 - 2 * w))))); return w; };
        hold.forEach((h, j) => shift(h, j, FIT.hand, fit.grip)); feet.forEach((h, j) => { h[1].premultiply(R(.42 * shift(h, j, FIT.foot))); }); L.hips.position.x += FIT.hips[0]; L.hips.position.y += FIT.hips[1]; L.hips.position.z += FIT.hips[2]; L.hips.updateMatrixWorld(true);
      }
      turn(L.spine, R(.32 * a)); turn(L.chest, R(.30 * a)); turn(L.neck, R(-.18 * a)); turn(L.head, R(-.24 * a));
      const reach = ([u, f, h], j, hold, out) => {
        const S = u.getWorldPosition(V2), E = f.getWorldPosition(V3), W = h.getWorldPosition(V4), t = hold[j][0], p = S.distanceTo(E), q = E.distanceTo(W), D = V5.subVectors(t, S), d = Math.min(D.length(), (p + q) * .998), n = (p * p - q * q + d * d) / (2 * d), up = Math.sqrt(Math.max(0, p * p - n * n)); D.normalize();
        const P = V6.subVectors(E, S).addScaledVector(X, (j ? -1 : 1) * out); P.addScaledVector(D, -P.dot(D)); if (P.lengthSq() < 1e-6) return; P.normalize(); // elbows go out a little as the chest comes down
        const N = V7.copy(D).multiplyScalar(n).addScaledVector(P, up); Q3.setFromUnitVectors(V8.subVectors(E, S).normalize(), N.normalize()); turn(u, Q3);
        f.getWorldPosition(E); h.getWorldPosition(W); Q3.setFromUnitVectors(V8.subVectors(W, E).normalize(), V7.subVectors(t, E).normalize()); turn(f, Q3);
        h.parent.getWorldQuaternion(Q1); h.quaternion.copy(Q1.invert().multiply(hold[j][1]));
      };
      L.arm.forEach((q, j) => reach(q, j, hold, .12 * a)); if (feet) L.leg.forEach((q, j) => reach(q, j, feet, .03));
    }
  }
  pose(x, z, yaw, lean, steer, dist, dt, y = 0) {
    if (dt > 0) this.feet(dist / dt, dt); this.root.position.set(x, y, z); this.root.rotation.y = yaw; this.lean.rotation.z = -lean - .075 * this.stop; { const w = this.wheelie || 0; this.lean.rotation.x = (this.pitch || 0) - w; this.lean.position.set(0, .634 * Math.sin(w), .634 * (Math.cos(w) - 1)); } // front wheel up, turning about the rear tyre
    if (this.front) this.front.rotation.y = steer;
    this.spin += dist / WR; for (const w of this.wheels) w.rotation.x = this.spin;
    this.layers(dt);
  }
  // Everybody off: the bike slides on its side, the riders tumble. side: +1 falls left.
  fall(v, side) {
    const r = this.root, yaw = r.rotation.y, s = Math.sin(yaw), c = Math.cos(yaw); this.down = {t: 0, v, vx: s * v * .8 + c * side * 1.5, vz: c * v * .8 - s * side * 1.5, side, still: 0}; this.lean.rotation.order = 'ZXY'; this.lean.rotation.x = 0; this.lean.position.set(0, 0, 0);
    this.bodies = Object.keys(this.crew).map((who, i) => {
      const o = this.crew[who], g = new T.Group(); g.rotation.order = 'YXZ'; g.position.set(r.position.x - s * i * .5, r.position.y + HIP + .1, r.position.z - c * i * .5); g.rotation.y = yaw; r.parent.add(g); g.add(o); o.position.set(0, -HIP, 0); this.once(who, 'jatuh', 1.2, null, true);
      const k = .72 - i * .16, l = side * (1.4 + i * 1.5); return {who, g, vx: s * v * k + c * l, vy: 2.6 + i * .6, vz: c * v * k - s * l, w: 3.5 + v * .3, air: true, calm: 0, hit: 0};
    });
  }
  // world: anything with resolve(point, radius), i.e. scenery plus vehicles.
  tumble(dt, world, sparks, sit = true) {
    const d = this.down, r = this.root; d.t += dt; const slow = (o, k) => { const v = Math.hypot(o.vx, o.vz), n = Math.max(0, v - k * dt); if (v > 0) { o.vx *= n / v; o.vz *= n / v; } return n; };
    // keep a point of a body outside solids and take the speed into the surface out of it
    const free = (pos, o, dx, dz, R) => { const q = world.resolve({x: pos.x + dx, z: pos.z + dz}, R), l = Math.hypot(q.x, q.z); if (l < 1e-4) return 0; const k = Math.min(1, .6 / l); pos.x += q.x * k; pos.z += q.z * k; const n = (o.vx * q.x + o.vz * q.z) / l; if (n < 0) { o.vx -= q.x / l * n * 1.25; o.vz -= q.z / l * n * 1.25; } return l; };
    const v = slow(d, 6), k = Math.min(1, dt * 9); r.position.x += d.vx * dt; r.position.z += d.vz * dt; r.rotation.y += d.side * v * .22 * dt; this.lean.rotation.z += (-d.side * 1.21 - this.lean.rotation.z) * k; r.position.y += (.05 - r.position.y) * k; this.spin += v * dt / WR; for (const w of this.wheels) w.rotation.x = this.spin;
    const s = Math.sin(r.rotation.y), c = Math.cos(r.rotation.y), lay = Math.min(1, Math.abs(this.lean.rotation.z) / 1.2) * d.side; let hit = 0; for (const [a, b] of [[.68, .12], [-.68, .12], [.35, .72], [-.35, .72]]) hit += free(r.position, d, s * a + c * b * lay, c * a - s * b * lay, .33); if (hit > .02) d.spinOff = 1;
    if (v > 1.5 && Math.random() < dt * 40) sparks.burst(r.position.x + c * lay * .6, .06, r.position.z - s * lay * .6, 3, 2, [3.2, 1.8, .6], d.vx * .5, d.vz * .5);
    for (const b of this.bodies) {
      const g = b.g, P = g.position; P.x += b.vx * dt; P.z += b.vz * dt; const sy = Math.sin(g.rotation.y), cy = Math.cos(g.rotation.y);
      const low = () => { const q = Math.cos(g.rotation.x); return .15 * Math.abs(Math.sin(g.rotation.x)) + (q > 0 ? .92 * q : -.74 * q) * (b.air ? .72 : 1); }; // limbs fold in the air
      const probe = R => { const f = Math.sin(g.rotation.x), u = Math.cos(g.rotation.x); for (const o of [0, .66, -.74]) if (P.y + u * o < 2.1) free(P, b, sy * f * o, cy * f * o, R); };
      if (b.air) {
        b.vy -= 13 * dt; P.y += b.vy * dt; g.rotation.x += b.w * dt; probe(.24); const m = low();
        if (P.y < m) { P.y = m; if (!b.hit) { sparks.burst(P.x, .1, P.z, 8, 1.6, [.5, .45, .4]); b.vx *= .75; b.vz *= .75; } b.hit += dt; b.vy = b.vy < -1.5 ? -b.vy * .25 : Math.max(0, b.vy); b.w *= Math.exp(-5 * dt); if (b.hit > .16 || b.w < 1.6) b.air = false; }
        continue;
      }
      // slide out flat, face down or on the back, whichever is nearer
      const u = slow(b, 7.5), lie = Math.round((g.rotation.x - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;
      if (u > .4 || !sit || b.hit < .9) { b.hit += dt; g.rotation.x += (lie - g.rotation.x) * Math.min(1, dt * 8); P.y += (low() + .02 - P.y) * Math.min(1, dt * 16); probe(.24); if (u < .4 && this.top[b.who]) this.top[b.who].a.timeScale = .12; }
      else { if (!b.calm) this.once(b.who, 'nyerah', 1, null, true); b.calm += dt; const up = Math.round(lie / (2 * Math.PI) + (Math.sin(lie) > 0 ? -.25 : .25)) * 2 * Math.PI; g.rotation.x += (up - g.rotation.x) * Math.min(1, dt * 5); P.y += (HIP - P.y) * Math.min(1, dt * 5); free(P, b, 0, 0, .34); free(P, b, sy * .5, cy * .5, .22); }
    }
    // riders and their bike do not lie inside each other
    const L = this.bodies; if (L.length > 1) { const a = L[0].g.position, b = L[1].g.position, x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z) || 1; if (l < .85) { const m = (.85 - l) * .5 * Math.min(1, dt * 10); a.x -= x / l * m; a.z -= z / l * m; b.x += x / l * m; b.z += z / l * m; } }
    const bike = {x: r.position.x + c * lay * .5, z: r.position.z - s * lay * .5, yaw: r.rotation.y, hw: .5, hl: .98};
    if (d.t > .22) for (const b of L) { const P = b.g.position; if (P.y > .95) continue; const f = Math.abs(Math.sin(b.g.rotation.x)), m = overlap({x: P.x, z: P.z, yaw: b.g.rotation.y, hw: .24, hl: .26 + .46 * f}, bike); if (m) { const q = Math.min(m.d, 4.5 * dt); P.x += m.nx * q; P.z += m.nz * q; const n = b.vx * m.nx + b.vz * m.nz; if (n < 0) { b.vx -= m.nx * n; b.vz -= m.nz * n; } } }
    this.layers(dt); return L.every(b => !b.air && Math.hypot(b.vx, b.vz) < .4);
  }
  // Picked up by the neighbours: riders walk or sit, the bike stands again.
  // Back on their feet after a spill, and running for the bike.
  rise() { this.tegak = true; for (const b of this.bodies) { b.air = false; b.calm = 1; b.vx = b.vz = 0; let l = this.top[b.who]; if (!l) { this.once(b.who, 'jatuh', 1, null, true); l = this.top[b.who]; } l.a.timeScale = 0; l.w = 1; l.b = this.mix[Object.keys(this.crew).indexOf(b.who)].clipAction(clips().lari); l.b.reset().play(); l.b.setEffectiveWeight(0); l.m = 0; } }
  sit() { this.tegak = false; for (const b of this.bodies) { const l = this.top[b.who]; l?.b?.stop(); this.once(b.who, 'nyerah', 1, null, true); b.calm = 1; b.hit = 1; } } // caught before they got away
  lift() { this.tegak = true; for (const b of this.bodies) { b.air = false; if (!b.calm) { this.once(b.who, 'nyerah', 1, null, true); b.calm = 1; } b.vx = b.vz = 0; const l = this.top[b.who]; l.b = this.mix[Object.keys(this.crew).indexOf(b.who)].clipAction(clips().giring); l.b.reset().play(); l.b.setEffectiveWeight(0); l.m = 0; } }
  up(who, on, v) { const l = this.top[who]; if (l?.b) { l.up = on; l.b.timeScale = v < .12 ? 0 : v / 1.15; } }
  stand(dt, parked) { const L = this.lean, k = Math.min(1, dt * 3.2); L.rotation.z += ((parked ? -.16 : 0) - L.rotation.z) * k; L.rotation.x += -L.rotation.x * k; }
  roll(d) { this.spin += d / WR; for (const w of this.wheels) w.rotation.x = this.spin; }
  // Solid boxes left on the road after a fall.
  get wreck() { if (!this.bodies) return []; const r = this.root, d = this.tegak ? 0 : this.down.side; return [{kind: 'motor', x: r.position.x + Math.cos(r.rotation.y) * d * .5, z: r.position.z - Math.sin(r.rotation.y) * d * .5, yaw: r.rotation.y, hw: this.tegak ? .32 : .5, hl: .95}, ...this.bodies.filter(b => !b.air).map(b => ({kind: 'orang', x: b.g.position.x, z: b.g.position.z, yaw: b.g.rotation.y, hw: .28, hl: b.calm > .5 ? .35 : .75}))]; }
  remount() { this.tegak = false; for (const w in this.top) this.top[w]?.b?.stop(); for (const b of this.bodies || []) { this.lean.add(b.g.children[0]); this.crew[b.who].position.set(0, 0, 0); b.g.removeFromParent(); this.top[b.who]?.a.stop(); this.top[b.who] = null; this.base(b.who, 1); } this.bodies = null; this.stop = 1; this.back = 0; this.down = null; this.lean.rotation.set(0, 0, 0); this.use = null; this.show(); }
  // Springs: wheels stay on the road, the rest of the bike and its rider ride up and down.
  sag(y) { for (const o of this.lean.children) o.position.y = y; const w = -y; this.wheels.forEach(q => { q.userData.y0 ??= q.position.y; q.position.y = q.userData.y0 + w; }); }
  reset() { if (this.bodies) this.remount(); for (const w in this.top) if (this.top[w]) { this.top[w].a.stop(); this.top[w] = null; this.base(w, 1); } this.stop = this.back = 0; this.pitch = this.wheelie = this.gaze = this.look = this.tuck = this.low = 0; this.use = null; this.lean.rotation.set(0, 0, 0); this.show(); }
  free() { for (const b of this.bodies || []) b.g.removeFromParent(); this.root.removeFromParent(); }
}

export const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// Drives along the road graph, keeping left like Indonesian traffic does. It steers the way a
// real vehicle does: the back wheel only ever rolls forwards, the front one swings the nose
// round it, nothing turns on the spot and nothing slides sideways.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Follower {
  // b: back axle to middle; tight: smallest turning circle; grip: sideways pull they dare, m/s2; wide: how early they turn in
  constructor(off, choose, {b = .62, tight = 2.1, grip = 3.6, wide = 3.6} = {}) { Object.assign(this, {off, b, tight, grip, wide, wp: [], from: {x: 0, z: 0}, x: 0, z: 0, yaw: 0, speed: 0, w: 0, turn: 0, lat: 0, shift: 0, off0: 0, acc: 0, k: 0, k2: 0, n: 0}); this.choose = choose || this.random; }
  random(n, e) { const o = n.out.filter(q => q !== e && !q.road.alley); return o.length ? o[Math.floor(Math.random() * o.length)] : e; }
  start(e, from, f = .5) {
    this.e = e; this.to = other(e, from); this.wp = []; this.w = this.lat = this.shift = this.off0 = this.acc = 0;
    const dx = (this.to.x - from.x) / e.len, dz = (this.to.z - from.z) / e.len, o = this.lane(e);
    this.x = from.x + dx * e.len * f + dz * o; this.z = from.z + dz * e.len * f - dx * o; this.yaw = Math.atan2(dx, dz); this.from = {x: this.x, z: this.z}; this.fill();
  }
  lane(e) { return e.road.alley ? Math.min(.9, this.off * .4) : Math.min(this.off, e.w / 2 - 2.05); }
  seg(e, n, end) { // lane point near node n, on edge e, driving towards (end) or away from it
    const o = other(e, n), k = end ? 1 : -1, dx = k * (n.x - o.x) / e.len, dz = k * (n.z - o.z) / e.len, h = Math.min(e.len * .42, (e.road.v ? n.hh : n.hw) + (e.road.alley ? 2.5 : this.wide)), l = this.lane(e);
    return {x: n.x - k * dx * h + dz * l, z: n.z - k * dz * h - dx * l, n, e, turn: 0};
  }
  fill() {
    while (this.wp.length < 7) {
      const A = this.seg(this.e, this.to, true), n = this.to, from = other(this.e, n), q = this.choose(n, this.e), t = other(q, n), a = Math.atan2(n.x - from.x, n.z - from.z), b = Math.atan2(t.x - n.x, t.z - n.z), B = this.seg(q, n, false), turn = Math.abs(wrap(b - a));
      A.corner = true; A.turn = turn; A.side = Math.sign(wrap(b - a)); this.wp.push(A);
      if (turn > .35 && turn < 2.6) { // round the corner: bend through the crossing of the two lanes
        const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), det = sa * -cb + ca * sb, k = Math.abs(det) > .1 ? ((B.x - A.x) * -cb + (B.z - A.z) * sb) / det : 0, P = {x: A.x + sa * k, z: A.z + ca * k}, k2 = Math.hypot(B.x - P.x, B.z - P.z);
        A.r = clamp(Math.min(Math.abs(k), k2) / Math.tan(turn / 2) * .85, 2.4, 40);
        for (const f of [.14, .28, .42, .58, .72, .86]) { const g = 1 - f; this.wp.push({x: A.x * g * g + P.x * 2 * f * g + B.x * f * f, z: A.z * g * g + P.z * 2 * f * g + B.z * f * f, n, e: q, turn, side: A.side, r: A.r, mid: true}); }
      }
      this.wp.push(B); this.e = q; this.to = t;
    }
  }
  dist(w) { return Math.hypot(w.x - this.x, w.z - this.z); }
  // Along the line, how far to the left of it the vehicle is now.
  frame() { const w = this.wp[0], a = this.from, dx = w.x - a.x, dz = w.z - a.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, px = this.x - a.x, pz = this.z - a.z; return {ux, uz, l, t: px * ux + pz * uz, lat: px * uz - pz * ux}; }
  step(dt, v, acc = 8) { this.line(dt, v, this.shift, acc); return this.speed * dt; }
  // Steer at a point further along the line, moved `goal` metres to the left of it.
  line(dt, v, goal, up = 8, brake = 5) {
    let f = this.frame(); while (f.t > f.l - .4 || (this.wp[0].mid && this.dist(this.wp[0]) < .9)) { this.from = this.wp.shift(); this.fill(); f = this.frame(); }
    this.off0 = f.lat; if (this.n++ % 4 === 0) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.k = curve(this.x, this.z, this.yaw); this.k2 = curve(this.x + s * 9, this.z + c * 9, this.yaw); } // how hard the street itself bends here and just ahead
    { let d = -f.t, a = this.from; for (const w of this.wp) { d += Math.hypot(w.x - a.x, w.z - a.z); a = w; if (d > 55) break; if (w.r) v = Math.min(v, Math.sqrt(this.grip * w.r + 2 * brake * Math.max(0, d - 1))); } const k = Math.max(Math.abs(this.k), Math.abs(this.k2)); if (k > .01) v = Math.min(v, Math.max(3.5, Math.sqrt(this.grip * 1.5 / k))); } // slow down before the corner, not in it
    const L = 2.2 + this.tight * .5 + this.speed * .55; let left = L + f.t, a = this.from, i = 0; while (i < this.wp.length - 1) { const w = this.wp[i], s = Math.hypot(w.x - a.x, w.z - a.z); if (left <= s) break; left -= s; a = w; i++; }
    const w = this.wp[i], s = Math.hypot(w.x - a.x, w.z - a.z) || 1, ux = (w.x - a.x) / s, uz = (w.z - a.z) / s, k = Math.min(1, left / s), most = Math.min(4.2, .3 + this.speed * .35) * dt; this.lat += clamp(goal - this.lat, -most, most); const X = a.x + ux * s * k + uz * this.lat, Z = a.z + uz * s * k - ux * this.lat;
    const err = wrap(Math.atan2(X - this.x, Z - this.z) - this.yaw), D = Math.max(1.5, Math.hypot(X - this.x, Z - this.z)); if (Math.abs(err) > 1) v = Math.min(v, 4.2);
    this.move(dt, v, Math.abs(err) > 1.5 ? Math.sign(err) * 9 : 2 * Math.max(1, this.speed) * Math.sin(err) / D, up);
  }
  move(dt, v, w, up = 8) {
    const a = clamp((v - this.speed) * 3.2, -Math.max(9, up * 1.8), up); this.acc += (a - this.acc) * Math.min(1, dt * 7); this.speed += a * dt; if (v === 0 && Math.abs(this.speed) < .03) this.speed = 0;
    const V = Math.abs(this.speed), lim = Math.min(V / this.tight, this.grip * 1.25 / Math.max(V, .5)); this.w += clamp(clamp(w, -lim, lim) - this.w, -9 * dt, 9 * dt); this.w = clamp(this.w, -lim, lim); this.turn = this.w;
    this.yaw = wrap(this.yaw + this.w * dt); const s = Math.sin(this.yaw), c = Math.cos(this.yaw), q = this.w * this.b; this.x += (s * this.speed + c * q) * dt; this.z += (c * this.speed - s * q) * dt; // the nose swings, the tail follows
    const r = Math.hypot(this.x, this.z + 680); if (r < 5.6 && r > .1) { this.x *= 5.6 / r; this.z = -680 + (this.z + 680) * 5.6 / r; } // round the Tugu
  }
  get bank() { return Math.atan((this.w + this.k * this.speed) * this.speed / 9.8); } // the lean that balances the turn, bend of the street included
}

// kind, count, lane offset, half width, half length, speed, riders drawn with it
const KINDS = [['mobil_mpv', 6, 1.7, .92, 2.1, 7.6], ['mobil_van', 5, 1.7, .86, 1.86, 7.2], ['mobil_sedan', 4, 1.7, .92, 2.2, 8], ['mobil_bus', 2, 1.6, 1.10, 3.2, 6.2], ['klx', 16, 2.6, .42, 1.05, 8.6], ['becak', 3, 3.1, .5, 1.4, 2.8], ['andong', 2, 3.0, .85, 2.7, 2.6]];
const DRIVE = {klx: {b: .62, tight: 2.2, grip: 4.4}, becak: {b: .7, tight: 2.4, grip: 2}, andong: {b: 1.2, tight: 3.8, grip: 1.6, wide: 4.2}, mobil_bus: {b: 1.9, tight: 5, grip: 2, wide: 5}}, CAR = {b: 1.3, tight: 3.9, grip: 2.8, wide: 4.4};
export class Traffic {
  constructor(scene, city, colors) {
    this.list = []; this.mesh = {}; this.riders = []; this.world = city.col;
    const spinner = geo => { const g = new T.BufferGeometry(); Object.assign(g.attributes, geo.attributes); g.index = geo.index; g.boundingBox = geo.boundingBox; return g; }; // same data, room for a per-vehicle attribute
    const M = (geo, mat, c) => { const m = new T.InstancedMesh(geo, mat, c); m.frustumCulled = false; m.receiveShadow = true; m.layers.enable(1); scene.add(m); return m; };
    for (const [n, c, off, hw, hl, v] of KINDS) {
      const own = n === 'klx' && moto.ok, gm = spinner(own ? moto.lod : city.types[n].geo); gm.setAttribute('roll', new T.InstancedBufferAttribute(new Float32Array(c), 1).setUsage(T.DynamicDrawUsage)); const m = M(gm, own ? motoMat({lod: true, moving: true}) : movingMat, c); this.mesh[n] = m; city.types[n].geo.computeBoundingBox(); const bb = city.types[n].geo.boundingBox, W = Math.min(hw, bb.max.x), L = (bb.max.z - bb.min.z) / 2 - .04, cz = (bb.max.z + bb.min.z) / 2;
      const seats = city.types[n].people || [];
      for (let i = 0; i < c; i++) { m.setColorAt(i, colors[(i * 3 + n.length) % colors.length]); this.list.push({f: new Follower(off, null, DRIVE[n] || CAR), n, i, hw: n === 'klx' ? .36 : W, hl: L, cz, v: v * (.85 + Math.random() * .3), far: 1e9, col: own ? new T.Color(i % COMBO.length, 0, 0) : colors[(i * 3 + n.length) % colors.length]}); }
      if (n === 'klx') for (let k = 0; k < 4; k++) for (const pose of ['ride', 'henti']) this.riders.push({n, m: M(posed('rider' + k, pose), personMat('rider' + k), Math.ceil(c / 4)), pick: (i, still) => i % 4 === k && still === (pose === 'henti'), at: null});
      seats.forEach(([x, y, z, r, p], k) => { const g = 'ped' + (k * 2 + n.length) % 7; this.riders.push({n, m: M(posed(g, p === 'sit' ? 'sit' : 'stand'), personMat(g), c), pick: () => true, at: new T.Matrix4().makeRotationY(r * Math.PI / 180).setPosition(x, z, -y)}); });
    }
    this.tmp = new T.Object3D(); this.mt = new T.Matrix4();
  }
  spawn(c, p, near) {
    const v = this.view, unseen = (x, z, d) => { if (d > 125 || !v) return true; const a = (x - v.x) * v.dx + (z - v.z) * v.dz, b = Math.abs((x - v.x) * v.dz - (z - v.z) * v.dx); return a < -8 || b > a * 1.9 + 20; }; // may appear close by, but only out of sight
    for (let k = 0; k < 40; k++) {
      const e = edges[Math.floor(Math.random() * edges.length)]; if (e.road.alley || e.len < 30) continue;
      const n = Math.random() < .5 ? e.a : e.b; c.f.start(e, n, .15 + Math.random() * .7);
      const d = Math.hypot(c.f.x - p.x, c.f.z - p.z);
      if (d > (near ? 25 : 48) && d < 185 && (near || unseen(c.f.x, c.f.z, d)) && !this.list.some(q => q !== c && q.f.e && Math.hypot(q.f.x - c.f.x, q.f.z - c.f.z) < q.hl + c.hl + 6)) { c.f.speed = c.v; return; }
    }
    c.f.e = null; // nowhere free: stay away and try again
  }
  // Junction manners: only one stream at a time, and turning vehicles go alone.
  junction(c) {
    const f = c.f, w = f.wp[0]; if (!w) return 1e9; const n = w.n;
    if (c.node && c.node !== n && Math.hypot(f.x - c.node.x, f.z - c.node.z) > Math.max(c.node.hw, c.node.hh) + c.hl + 1) this.leave(c);
    if (!w.corner || c.node === n) return 1e9; const d = Math.hypot(w.x - f.x, w.z - f.z); if (d > 8 + c.hl + f.speed) return 1e9;
    const q = n.q ||= new Set(), turn = w.turn > .5, axis = Math.abs(Math.sin(f.yaw)) > .7; if (n.signal) { const s = signal(axis ? 0 : 1); if (s === 2 || (s === 1 && d > c.hl + 4)) { c.red = true; return Math.max(0, (d - c.hl - .2) * .9); } } c.red = false; for (const o of q) if (o.f.speed < .2 && (o.stuck || 0) > 5) q.delete(o);
    if ([...q].every(o => o.axis === axis && !o.turning && !turn)) { this.leave(c); q.add(c); c.node = n; c.axis = axis; c.turning = turn; return 1e9; }
    return Math.max(0, (d - c.hl - .2) * .9);
  }
  leave(c) { c.node?.q?.delete(c); c.node = null; }
  update(dt, p, train, near, view, extra = []) {
    const world = this.world; this.view = view;
    for (const m of Object.values(this.mesh)) m.count = 0;
    for (const r of this.riders) r.m.count = 0;
    for (const c of this.list) {
      const f = c.f, d = f.e ? Math.hypot(f.x - p.x, f.z - p.z) : 1e9; c.far = d;
      if (d > 205) { this.leave(c); this.spawn(c, p, near); continue; }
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
      for (const o of extra) if (o.box && Math.abs(o.box.x - f.x) < 7 && Math.abs(o.box.z - f.z) < 7) { const m = overlap(carBox(c), o.box); if (m && (f.x - ox) * m.nx + (f.z - oz) * m.nz < 0) { f.x = ox; f.z = oz; f.yaw = oy; f.speed = Math.min(f.speed, 1); break; } }
      if (d < 140) { // see what stands at the roadside in time and steer wide of it
        const s = Math.sin(f.yaw), k = Math.cos(f.yaw); if (f.n % 5 === 0) { let best = 0; for (const a of [c.hl * .4, c.hl + 1.5, c.hl + 4, c.hl + 7]) { const q = world.resolve({x: f.x + s * a, z: f.z + k * a}, c.hw + .18), l = q.x * k - q.z * s; if (Math.abs(l) > Math.abs(best)) best = l; } if (Math.abs(best) > .02) { f.shift = clamp(f.off0 + best, -1.8, 1.8); c.keep = 1.2; } else if ((c.keep = (c.keep || 0) - dt * 5) < 0) f.shift = 0; }
        const R = c.hw, L = Math.max(0, c.hl - R), m = Math.max(1, Math.ceil(L / R)); let px = 0, pz = 0; for (let i = -m; i <= m; i++) { const o = c.cz + L * i / m, q = world.resolve({x: f.x + s * o, z: f.z + k * o}, R); px = Math.abs(q.x) > Math.abs(px) ? q.x : px; pz = Math.abs(q.z) > Math.abs(pz) ? q.z : pz; }
        const l = Math.hypot(px, pz); if (l > .04) { const g = Math.min(1, (l > .35 ? 2.6 : .7) * dt / l); f.x += px * g; f.z += pz * g; f.speed *= 1 - Math.min(.5, dt * 2 * Math.min(1, l * 3)); } // already touching: scrape past
      }
      { const go = (f.x - ox) * Math.sin(f.yaw) + (f.z - oz) * Math.cos(f.yaw); if (Math.abs(go) < 2) c.roll = ((c.roll || 0) + go) % 5000; } // metres rolled, for the wheels
      c.stuck = Math.hypot(f.x - ox, f.z - oz) < .25 * dt && !c.red ? (c.stuck || 0) + dt : 0; c.brake = (c.brake || 0) * Math.exp(-5 * dt); if (c.was - f.speed > 1.4 * dt || f.speed < .3) c.brake = 1; c.was = f.speed; { const w = f.wp[0], q = f.wp[1]; c.blink = (w.mid || (w.corner && w.turn > .5 && Math.hypot(w.x - f.x, w.z - f.z) < 24)) ? w.side : 0; } c.seen = false;
      const t = this.tmp; t.position.set(f.x, 0, f.z); const still = f.speed < .7, tilt = still ? -.075 : -clamp(f.bank * .9, -.5, .5); c.tilt = (c.tilt || 0) + (tilt - (c.tilt || 0)) * Math.min(1, dt * 7); t.rotation.set(0, f.yaw, c.n === 'klx' ? c.tilt : 0); t.updateMatrix();
      if (view) { const e = bend(f.x, f.z), x = e[0] - view.x, z = e[1] - view.z, a = x * view.dx + z * view.dz; if (d > view.R || a < -5 || Math.abs(x * view.dz - z * view.dx) > a * 1.5 + 9) continue; } // draw only what the camera can see
      c.seen = true; const m = this.mesh[c.n]; m.setMatrixAt(m.count, t.matrix); m.geometry.attributes.roll.array[m.count] = c.roll || 0; m.setColorAt(m.count++, c.col);
      for (const r of this.riders) if (r.n === c.n && r.pick(c.i, still)) r.m.setMatrixAt(r.m.count++, r.at ? this.mt.multiplyMatrices(t.matrix, r.at) : t.matrix);
    }
    for (const m of Object.values(this.mesh)) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.geometry.attributes.roll.needsUpdate = true; }
    for (const r of this.riders) { r.m.visible = r.m.count > 0; r.m.instanceMatrix.needsUpdate = true; }
  }
}
