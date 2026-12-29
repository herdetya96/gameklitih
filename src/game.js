// Kejar Klitih: night-watch motorbike pursuit through a pocket Yogyakarta.
import * as T from 'three';
import {City} from './city.js';
import {cityMat, movingMat, skyDome, loadSurfaces, nightEnv, personMat, motoMat, dim, U} from './materials.js';
import {Film} from './film.js';
import {Life} from './life.js';
import {Ambience} from './ambience.js';
import {career, load, save, wipe, buy, pack, depart, PARTS, BEKAL, KAWAN, AJAK, seats, COST, RIVALS, rival, paint, repaint, dress, rp, SENJATA, GARASI, motorNow, level as lev, ride} from './career.js';
import {RONDA} from './senjata.js';
import {edges, nodes, other, roadAt, RAIL_Z, PLACES} from './plan.js';
import {Runner} from './lari.js';
import {Giring, clips, bangkit} from './giring.js';
import {loadRigs, figure, Rig, Follower, Traffic, wrap, setEnv, loadMoto, loadSport, sport} from './rigs.js';
import {Fight, Sparks, ARMS, rel} from './fight.js';
import {overlap, carBox, scenery, solid, BIKE} from './physics.js';
import {Buddy, Trail} from './kawan.js';
import {look, bend, curve, heading} from './warp.js';
import * as snd from './audio.js';
import {$, minimap, bigmap, route, radio, toast, road, input, readInput, onKey, onTap, VIEW, landscape} from './ui.js';

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pick = a => a[Math.floor(Math.random() * a.length)];
const R = new T.WebGLRenderer({canvas: $('view'), antialias: true, powerPreference: 'high-performance'});
R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; // street lamps cast their own soft shadows, see film.js
const scene = new T.Scene(), cam = new T.PerspectiveCamera(62, 1, .4, 2600);
const hemi = new T.HemisphereLight('#7c869c', '#2c2823', .66);
scene.fog = new T.FogExp2('#08090c', .0040);
scene.add(hemi, skyDome());
const moon = new T.DirectionalLight('#9fb0d0', .38); scene.add(moon, moon.target);
const head = new T.SpotLight('#fff0d8', 210, 58, .50, .85, 1.5), torch = new T.SpotLight('#f4f6ff', 0, 60, .17, .6, 1.35); scene.add(head, head.target, torch, torch.target);

// ------------------------------------------------------------- quality
// Detail (draw distance, crowd, shadows, glow) and sharpness (pixels) are tuned separately.
// Phones start sharp; when frames get slow, far detail goes first and pixels last, never below LO.
const phone = matchMedia('(pointer:coarse)').matches, DPR = devicePixelRatio || 1;
const LV = [{q: .45, b: 0, s: 0}, {q: .68, b: 1, s: 0}, {q: 1, b: 1, s: 1}], PICK = ['auto', 'tajam', 'ringan'];
let gfx = 'auto'; try { gfx = localStorage.getItem('kejar-klitih-gfx') || 'auto'; } catch {} if (!PICK.includes(gfx)) gfx = 'auto';
const HI = () => Math.min(DPR, gfx === 'tajam' ? 2.5 : gfx === 'ringan' ? 1.3 : phone ? 2 : 1.5), LO = () => Math.min(DPR, gfx === 'tajam' ? 1.8 : gfx === 'ringan' ? 1 : phone ? 1.35 : 1);
const first = () => gfx === 'ringan' ? 0 : phone ? 1 : 2;
let level = first(), res = Math.min(HI(), phone ? 1.75 : 1.5), ceil = 9, film, city; if (gfx === 'tajam') res = HI();
function size() {
  const w = VIEW.w, h = VIEW.h, L = LV[level]; res = clamp(res, LO(), HI()); R.setPixelRatio(res); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  $('vig').hidden = !!L.b; if (L.b) { film ||= new Film(R, scene, cam, phone); const b = R.getDrawingBufferSize(new T.Vector2()); film.size(b.x, b.y, !!L.s); }
  if (amb) { amb.haze.visible = !L.b; cone.visible = !L.b; }
  if (city && city.q !== L.q) { city.q = L.q; city.last.x = 1e9; }
}
let acc = 0, frames = 0, grace = 3, good = 0;
function adapt(dt) {
  if (window.__fixed && !window.__adapt) return; if (grace > 0) { grace -= dt; return; } acc += dt; frames++; if (acc < 1.6) return; const f = frames / acc; acc = frames = 0;
  const was = [level, res], keep = gfx === 'tajam' ? 1.8 : phone ? 1.55 : 1.2;
  if (f < 27) { good = 0; ceil = Math.min(ceil, res); if (res > keep + .01) res = Math.max(keep, res * .87); else if (level > 0) level--; else res *= .9; } // slow: trim pixels a little, then distance, then pixels again
  else if (f > 48 && ++good >= 4) { good = 0; if (res < HI() - .01 && res * 1.1 < ceil) res *= 1.1; else ceil += .04; } // room to spare: sharpen again
  size(); if (was[0] !== level || Math.abs(was[1] - res) > .001) grace = 1.2;
}

// --------------------------------------------------------------- world
const p = {wV: 0, wh: 0, wt: 0, humpT: -9, x: 3, z: -60, yaw: 0, v: 0, lean: 0, hp: 100, boost: 100, hurt: 0, slip: 0, y: 0, shake: 0, down: 0, falls: 0, push: 0, slide: 0, th: 0, bk: 0, gear: 0, shift: 0, rpm: .2, w: 0, drift: 0, leanV: 0, pitch: 0, pitchV: 0, sus: 0, susV: 0, y0: 0, squeal: 0};
let fight, sparks, slowmo = 0, stopT = 0, hero, traffic, mode = 'load', gangs = [], crowd = [], night = 1, time = 0, caught = 0, need = 2, score = 0, nextCall = 0, best = 0, cleared = 0, missed = 0, heat = 0, chain = 0, cone, train, auto;
try { best = +localStorage.getItem('kejar-klitih-best') || 0; } catch {}
let lives = 4, kit = [], outro = null, cine = 0; // outro: the unhurried end of a night
const GEAR = [0, 4, 7.4, 11, 14.8, 23], KIND = {mobil_mpv: 'mobil', mobil_van: 'mobil', mobil_sedan: 'mobil', mobil_bus: 'minibus', klx: 'motor warga', becak: 'becak', andong: 'andong'};
let bossOut = false; const stat = {combo: 0, near: 0, grab: 0, hit: 0};
let solids, roleT = 0, amb, rainAt = 1e9, rainEnd = 0, talk = 0, talkT = 0;
const LEN = 390; // seconds of play for 23.00 to 04.00

const WARGA = ['"Matur nuwun, Mas!"', '"Mantap, Mas Jaga!"', '"Aman, tak jaga sini."', '"Pak RT sudah ditelepon."'];
const CALLS = ['Ada rombongan motor bawa gir di {r}. Tolong dicek, Mas.', 'Warga {r} lapor knalpot brong mondar-mandir.', 'Motor tanpa pelat muter-muter di {r}. Hati-hati.', 'Lapor, boncengan mencurigakan arah {r}.'];

const trail = new Trail(); let kawan = []; const MATES = {}; // neighbours riding along tonight
const POOL = {klx_klitih: [], klx_kid: []}; // ready-made bikes, so a new pack never stalls the frame
const buzz = ms => { if (input.touch) try { navigator.vibrate?.(ms); } catch {} };
const makeRig = k => { const r = new Rig(k, k === 'klx_klitih' ? ['si_joki', 'si_boncenger'] : ['si_joki']); r.kind = k; return r; };
const takeRig = k => { const r = POOL[k].pop() || makeRig(k); scene.add(r.root); r.root.visible = true; if (k === 'klx_klitih') r.carry('gir', 'R'); return r; };
function gather(ids) { // put tonight's neighbours on their bikes
  dismissMates(); trail.clear(); trail.drop(p); const w = {p, trail, city, gangs: () => gangs, cars: () => traffic.list, obst: () => life.obst, mates: () => kawan, drop, sparks, sfx: snd.sfx, toast, roadAt, busy: () => fight.pair};
  KAWAN.filter(k => ids.includes(k.id)).forEach((k, i) => { const r = MATES[k.id] ||= new Rig('klx_kid', ['warga']); r.reset(); r.lean.children[0].traverse(o => { if (o.isMesh && o.material.userData.moto) o.material = motoMat({pal: k.pal}); }); dress(r, k.wear || 0); r.root.visible = true; scene.add(r.root); kawan.push(new Buddy(w, k, i, r)); });
}
function dismissMates() { for (const m of kawan) m.rig.root.removeFromParent(); kawan = []; }
const giveRig = r => { r.reset(); r.root.removeFromParent(); POOL[r.kind].push(r); };
class Pack { // riders out together share every turn, so the group holds
  constructor() { this.m = []; this.plan = new Map(); }
  next(n, q, fn) { const k = n.id + '|' + q.id, o = this.plan.get(k); if (o && time - o.t < 14) return o.e; const e = fn(); this.plan.set(k, {e, t: time}); return e; }
}
class Gang { // one two-up trail bike of a pack, or a harmless rider going home
  constructor(e, from, real, pack, i = 0, kind = 'biasa') {
    this.kind = real ? kind : 'biasa'; const K = this.k = RIVALS[this.kind]; this.real = real; this.pack = pack; pack.m.push(this); this.rig = takeRig(real ? 'klx_klitih' : 'klx_kid'); if (real) { paint(this.rig, K.col); dress(this.rig, K.wear); } else repaint(this.rig);
    this.bal = this.max = (82 + Math.min(58, (night - 1) * 11)) * K.bal; this.armed = real; if (real && i % 2 && !K.bold) { this.armed = false; this.rig.carry(null); }
    this.push = 0; this.loose = 0; this.kick = -1 - i; this.foot = 0; this.tip = 0; this.dodge = 0; this.role = 0; this.rest = i * 2; this.own = [1.1, 2.4, 1.0, 2.5][i % 4]; this.f = new Runner(this.own, (n, q) => this.split(n, q) || pack.next(n, q, () => this.route(n, q))); this.see = (y, r) => clear(this, y, r); this.wave = 0; this.puff = 1; this.y = 0; this.seed = Math.random() * 6; this.f.start(e, from, Math.max(.08, .55 - i * 4.6 / e.len));
    this.state = 'cruise'; this.id = 0; this.swing = 1; this.t = 0; this.wob = 0; this.lean = 0; this.hit = false; this.age = 0; this.d = Math.hypot(this.f.x - p.x, this.f.z - p.z);
  }
  split(n, q) { // with Mas Jaga on their tail they scatter: not the street a friend just took
    if (this.state !== 'flee' || this.d > 26 || !this.pack) return null; const T = this.pack.took ||= []; this.pack.took = T.filter(t => time - t.t < 9); const e = this.route(n, q, this.pack.took.filter(t => t.n === n && t.g !== this).map(t => t.e)); this.pack.took.push({n, e, g: this, t: time}); return e;
  }
  route(n, q, busy = []) {
    const o = n.out.filter(e => e !== q); if (!o.length) return q;
    if (this.state !== 'flee') { const m = o.filter(e => !e.road.alley); return pick(m.length ? m : o); }
    let b = o[0], bs = -1e9; const ax = n.x - p.x, az = n.z - p.z, al = Math.hypot(ax, az) || 1;
    for (const e of o) { const t = other(e, n), s = Math.hypot(t.x - p.x, t.z - p.z) * .22 + ((t.x - n.x) * ax + (t.z - n.z) * az) / al / e.len * 34 + Math.random() * 46 - (e.road.alley ? (this.d < 34 ? -10 : 8 * (this.pack.m.length - 1)) : 0) - (busy.includes(e) ? 38 : 0) - (t.x < -600 || t.x > 670 || t.z < -980 || t.z > 940 ? 26 : 0); if (s > bs) { bs = s; b = e; } }
    return b;
  }
  get x() { return this.f.x; } get z() { return this.f.z; } get box() { return {x: this.f.x, z: this.f.z, yaw: this.f.yaw, ...BIKE}; }
  update(dt) {
    const f = this.f, d = this.d = Math.hypot(f.x - p.x, f.z - p.z); this.age += dt; this.wob = Math.max(0, this.wob - dt * 1.6); this.tip *= Math.exp(-4.5 * dt);
    if (this.state === 'down' || this.state === 'stop') {
      this.t += dt; if (this.naik && this.rebound(dt)) return; const led = this.giring?.update(dt), rest = led || this.rig.tumble(dt, solids, sparks, !this.naik), b = this.rig.bodies; f.x = b.reduce((a, q) => a + q.g.position.x, 0) / b.length; f.z = b.reduce((a, q) => a + q.g.position.z, 0) / b.length; f.speed = 0;
      if (this.naik) return; if (this.state === 'down' && this.t > 1.7 && (rest || this.t > 4)) arrest(this); return;
    }
    if (this.state === 'cruise' && this.real && (d < 24 || this.id >= 1)) this.reveal();
    if (this.state === 'cruise' && !this.real && this.id >= 1) { this.state = 'ok'; toast('Cuma anak kos pulang futsal. Santai.', 'ok'); score += 50; snd.sfx.good(); }
    const weak = this.bal / this.max, me = rel(f.x, f.z, p.x, p.z, p.yaw), along = Math.cos(p.yaw - f.yaw) > .8;
    let v = {cruise: 6, ok: 5.8, flee: (8.8 + Math.min(5.4, night * .75) + this.k.v) * (d > 85 ? .66 : d > 42 ? .84 : d < 9 ? 1.04 : 1) * (.80 + .20 * weak)}[this.state], side = 0;
    if (this.role && this.state === 'flee') { // closing in on Mas Jaga from the free side
      v = along ? clamp(Math.max(p.v, 6) - me.ahead * 1.1, Math.max(5.5, p.v * .72), 15.5) : Math.min(v, p.v + (me.ahead > 0 ? -1.5 : 3)); if (along && Math.abs(me.ahead) < 7) side = clamp((this.role * 1.12 - me.side) * 1.8, -2.4, 2.4);
    }
    if (train && Math.abs(f.z - RAIL_Z) < 20 && Math.abs(f.z - RAIL_Z) > 5 && (RAIL_Z - f.z) * Math.cos(f.yaw) > 0 && Math.abs(train.x - f.x) < 95) v = 0; const v0 = v;
    f.hot = this.state === 'flee'; this.puff = Math.min(1, this.puff + dt / 9); if (f.hot && !this.role && d < 13 && this.puff > .3 && me.ahead > -14) { v += Math.min(1.6, .5 + night * .3); this.puff -= dt / 2.6; } // a burst when he is right behind
    const wish = v, ahead = rel(p.x, p.z, f.x, f.z, f.yaw), oldX = f.x, oldZ = f.z; this.bounce = 0;
    if (f.hot && !this.role && !p.down) {
      if (ahead.ahead > 5 && ahead.ahead < 34 && Math.abs(ahead.side) < 7 && f.speed < 13 && Math.cos(p.yaw - f.yaw) < .3 && !f.here.road.alley) f.back(); // he is waiting up ahead: turn round
      else if (d < 45 && f.wp[0].corner && f.dist(f.wp[0]) < 26) f.rethink();
    }
    if (this.zap > 0) { this.zap -= dt; v *= .5; this.wob = Math.max(this.wob, .8); if (d < 40 && Math.random() < dt * 14) sparks.burst(f.x, .9 + Math.random() * .5, f.z, 3, 2, [1.2, 1.9, 3.4]); }
    v = Math.min(v, this.look(dt)); // weave when he sits on the back wheel
    if (f.aim == null && this.role && this.state === 'flee' && side) f.aim = f.off0 + clamp(side, -1.6, 1.6); else if (f.aim == null && f.hot && ahead.ahead < -1 && d < 15 && f.speed > 6 && f.wp[0].corner && f.dist(f.wp[0]) > 10 && !f.here.road.alley) f.aim = f.off - 1.45 + Math.sin(this.age * 2.3 + this.seed) * 1.15;
    const s = f.ride(dt, v, this.see, Math.atan2(f.x - p.x, f.z - p.z));
    if (this.state === 'flee' && d > 25) this.bal = Math.min(this.max, this.bal + 4 * dt);
    if (this.loose > 0) this.slam(dt); else this.push *= Math.exp(-5 * dt); if (d < 130) this.touch(); f.note(dt, (f.x - oldX) * Math.sin(f.yaw) + (f.z - oldZ) * Math.cos(f.yaw), v0 ? wish : 0, this.see, Math.atan2(f.x - p.x, f.z - p.z));
    this.lean += (clamp(f.bank * .92, -.62, .62) - this.push * .07 - this.lean) * Math.min(1, dt * 9); this.rig.pitch = (this.rig.pitch || 0) + (clamp(-f.acc * .0075, -.05, .075) - (this.rig.pitch || 0)) * Math.min(1, dt * 8); this.y += ((d < 150 && city.onCurb(f.x, f.z) ? .15 : 0) - this.y) * Math.min(1, dt * 14); if (weak < .35 && this.state === 'flee') this.wob = Math.max(this.wob, .35);
    { const a = wrap(Math.atan2(p.x - f.x, p.z - f.z) - f.yaw); this.rig.gaze = this.state === 'flee' && d < 20 && (d < 5 || Math.sin(this.age * .9 + this.rest) > .2) ? clamp(a, -1.2, 1.2) : 0; } this.rig.root.visible = d < 150; this.rig.tuck = clamp((f.speed - 6) / 4.5, 0, 1) * (this.role ? .4 : 1); if (d < 150) this.rig.pose(f.x, f.z, f.yaw, clamp(this.lean, -.64, .64) + this.tip + Math.sin(this.age * 13) * .13 * this.wob, clamp((f.w / Math.max(Math.abs(f.speed), 2) + f.k) * 2, -.55, .55), s, dt, this.y);
    if (this.state === 'flee') this.fight(dt, d);
  }
  // Down but not done: up again, unless Mas Jaga gets to them first.
  rebound(dt) {
    const f = this.f, m = this.rig.root; if (this.d < 3.4 && Math.abs(p.v) < 9 && !p.down && this.t > .5) { this.naik = false; this.bal = 0; if (this.rig.tegak) this.rig.sit(); toast('Kena! Keburu ditangkap', 'ok'); arrest(this); return true; }
    if (this.t < 1.9 || !this.rig.bodies.every(b => !b.air)) return false; const done = bangkit(this, dt, city.col); f.x = m.position.x; f.z = m.position.z; if (!done) return true;
    this.rig.remount(); this.rig.carry(this.armed ? 'gir' : null, 'R'); this.naik = false; this.state = 'flee'; f.speed = .5; f.w = f.lat = f.stall = 0; f.esc = f.aim = null; f.yaw = m.rotation.y; f.rejoin(Math.atan2(f.x - p.x, f.z - p.z)); this.push = this.loose = this.lean = this.tip = 0; this.wob = 1; this.puff = 1; this.rest = 3; if (this.d < 90) { toast('Mereka naik motor lagi! Kejar!', 'bad'); snd.sfx.gear(); } return true;
  }
  // Eyes ahead: swerve round vehicles and people, keep a gap to the pack, brake when there is no way through.
  look(dt) {
    const f = this.f, hot = f.hot, far = (hot ? 8 : 5) + f.speed * (hot ? 1.7 : 1.3); let lim = 1e9, bd = 1e9, go = null; const r = roadAt(f.x, f.z), c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    const room = (k, a) => { if (!r) return false; const x = f.x + c * k + s * a, z = f.z - s * k + c * a, l = Math.abs((r.v ? x : z) - r.c); return l < r.w / 2 - .45 || hot && !r.alley && l < r.w / 2 + 1.7 && !city.col.hits(x - .5, z - .5, x + .5, z + .5, o => !o.rec); }; // the pavement will do when they run
    const see = (x, z, yaw, v, hw, hl, same) => {
      const q = rel(x, z, f.x, f.z, f.yaw), t = Math.cos(yaw - f.yaw), L = Math.abs(t) > .6 ? hl : hw, W = Math.abs(t) > .6 ? hw : hl, a = q.ahead - L - BIKE.hl; if (q.ahead < 0 || a > far || Math.abs(q.side) > W + .75) return;
      const close = f.speed - t * v; if (same) { if (Math.abs(q.side) < .6 && a < 1.6) lim = Math.min(lim, Math.max(hot ? 1.5 : 0, v + (a - .8) * 2)); return; } if (close < .3 && !(hot && a < 2)) return;
      if (a < bd) { bd = a; const need = W + .95, k = [q.side - need, q.side + need].sort((m, n) => Math.abs(m) - Math.abs(n)).find(k => room(k, Math.max(0, q.ahead))); go = k ?? null; if (k == null || a < close * .24 && Math.abs(k) > .5) lim = Math.min(lim, Math.max(k == null ? 0 : 2.2, t * v + a * (k == null ? 1.1 : 2.4))); }
    };
    for (const t of traffic.list) if (t.far < 160 && Math.abs(t.f.x - f.x) < 34 && Math.abs(t.f.z - f.z) < 34) { if (hot && !this.k.bold) { const s = (this.seen ||= new WeakMap()).get(t); if (!s || time - s.t > 6) this.seen.set(t, {t: time, miss: Math.random() < (this.d < 16 ? .16 : .06)}); else { if (s.miss && time - s.t > 2.6) s.miss = false; if (s.miss) continue; } } const b = carBox(t); see(b.x, b.z, b.yaw, t.f.speed, t.hw, t.hl); } // looking over the shoulder, they miss a car now and then
    for (const o of life.obst) see(o.x, o.z, f.yaw, 0, .35, .35); for (const g of gangs) if (g !== this) g.state === 'cruise' || g.state === 'flee' ? see(g.x, g.z, g.f.yaw, g.f.speed, .34, 1, true) : see(g.x, g.z, f.yaw, 0, .8, 1);
    this.dodge = Math.max(0, this.dodge - dt); if (go != null) { this.dodge = .4; this.gap = f.off0 + go; } f.aim = this.dodge > 0 ? this.gap : null; return lim; // steer round it, never slide
  }
  // Solid contact with traffic and with each other.
  touch() {
    const f = this.f, s = Math.sin(f.yaw), c = Math.cos(f.yaw); if (this.loose <= 0) { const x = f.x, z = f.z, q = scenery(city.col, f, f.yaw); if (q.rec && f.speed > 1.6) { f.x = x; f.z = z; city.knock(q.rec, Math.sin(f.yaw), Math.cos(f.yaw), f.speed); f.speed *= .88; this.wob = Math.max(this.wob, .6); if (this.d < 45) snd.sfx.gubrak(clamp(1 - this.d / 45, .1, .8)); } else if (q.hard) f.speed *= .97; }
    for (const t of traffic.list) if (Math.abs(t.f.x - f.x) < 6 && Math.abs(t.f.z - f.z) < 6) {
      const m = overlap(this.box, carBox(t)); if (!m) continue; f.x += m.nx * m.d; f.z += m.nz * m.d; const hit = -((s * f.speed + c * this.push - Math.sin(t.f.yaw) * t.f.speed) * m.nx + (c * f.speed - s * this.push - Math.cos(t.f.yaw) * t.f.speed) * m.nz); if (hit < .3) continue; const sp0 = Math.abs(f.speed);
      f.speed = Math.max(0, f.speed + hit * (s * m.nx + c * m.nz)); this.push += hit * (c * m.nx - s * m.nz) * 1.3; if (hit < 2) continue; t.hit = 1.5; this.wob = 1; if (this.d < 60) { snd.sfx.crash(.7); sparks.burst(f.x - m.nx * .5, .7, f.z - m.nz * .5, 18, 4); }
      if (this.state !== 'flee') continue; const fast = Math.hypot(sp0, this.push) > ROBOH, spill = hit > 5 && fast; this.bal -= Math.min(hit * (spill ? 4.5 : 7), this.max * .5); if (!fast) this.bal = Math.max(this.bal, 4); if (this.bal <= 0 || spill) { drop(this, Math.sign(c * m.nx - s * m.nz) || 1, 'nabrak', KIND[t.n], this.bal > this.max * .12); return; } if (this.loose > 0) { add(60); toast(`Nyenggol ${KIND[t.n]}!`, 'ok'); }
    }
    for (const g of gangs) if (g !== this && (g.state === 'cruise' || g.state === 'flee') && Math.abs(g.x - f.x) < 3 && Math.abs(g.z - f.z) < 3) { const m = overlap(this.box, g.box); if (m) { f.x += m.nx * m.d * .5; f.z += m.nz * m.d * .5; g.f.x -= m.nx * m.d * .5; g.f.z -= m.nz * m.d * .5; if (Math.abs(this.push) > 2.5 && g.state === 'flee') { g.bal -= 14; g.wob = 1; g.shove(this.push * .5); this.push *= .3; snd.sfx.crash(.5); if (g.bal <= 0) { if (Math.max(f.speed, g.f.speed) > ROBOH) drop(g, Math.sign(g.push) || 1, 'nabrak', 'temannya sendiri'); else g.bal = 4; } } } }
  }
  reveal() { const m = this.pack.m.filter(g => g.state === 'cruise'); for (const g of m) { g.state = 'flee'; g.id = 1; g.f.rethink(); } toast(m.some(g => g.kind === 'bos') ? 'Bos Klitih ikut keluar! Kejar!' : m.length > 1 ? `Rombongan klitih, ${m.length} motor! Kejar!` : 'Itu klitihnya! Kejar!', 'bad'); snd.sfx.radio(); chain = 0; }
  shove(v) { this.push = clamp(this.push + v * this.k.push, -9, 9); this.loose = 1.6; } // + pushes to their left
  slam(dt) { // sliding sideways after a kick: whatever they meet hurts
    const f = this.f, c = Math.cos(f.yaw), s = Math.sin(f.yaw), P = Math.abs(this.push); this.loose -= dt; f.x += c * this.push * dt; f.z -= s * this.push * dt; let what = '';
    const q = scenery(city.col, f, f.yaw); if (Math.hypot(q.x, q.z) > .015) what = {kios: 'lapak', pos: 'pos ronda', pohon: 'pohon', beringin: 'beringin', tiang: 'tiang', papan: 'papan', motor: 'motor parkir', pagar: 'pagar', tembok: 'tembok', gedung: 'ruko', regol: 'regol', gapura: 'gapura'}[q.tag] || 'pinggir jalan';
    if (q.rec) { city.knock(q.rec, Math.sign(this.push) * c, -Math.sign(this.push) * s, P); snd.sfx.gubrak(.7); } if (what && P > 2.2) { this.bal -= 18 + P * 5; if (q.soft || Math.hypot(f.speed, P) < ROBOH) this.bal = Math.max(this.bal, 4); this.wob = 1; snd.sfx.crash(.8); sparks.burst(f.x, .7, f.z, 24, 4); score += 60; if (this.bal <= 0) drop(this, Math.sign(this.push), 'nabrak', what); else toast(`Nyenggol ${what}!`, 'ok'); this.push *= -.35; }
    this.push *= Math.exp(-2.7 * dt); if (Math.abs(this.push) < .1) this.push = 0;
  }
  fight(dt, d) { // the pillion swings on their right, the rider kicks or punches on the free side
    this.swing += dt; this.kick += dt; const q = rel(p.x, p.z, this.x, this.z, this.f.yaw), level = Math.abs(q.ahead) < 1.5 && !p.down, ease = Math.min(1.3, night * .2) - this.k.cd;
    if (this.armed && this.swing > 3.6 - ease && !this.foot && d < 3.6 && q.ahead < 1.4 && q.side < .4 && !p.down) { this.swing = -1.05; this.hit = false; this.rig.swing(true); snd.sfx.whoosh(); }
    if (this.swing < 0 && !this.hit && this.swing > -.52 && this.armed) { this.hit = true; if (d < 2.6 && q.ahead < 1.5 && q.side < .8 && !p.down) { const k = Math.sign(q.side || -1); hurt((14 + night) * this.k.dmg, 'Kena gir!', -k); snd.sfx.clang(); p.v *= .8; p.slip = .4; p.push = 3 * k; } else add(25); }
    if (!this.foot && this.kick > 3.2 - ease && level && Math.abs(q.side) < 1.9 && Math.abs(q.side) > .5 && this.swing > .4 && (q.side > 0 || !this.armed)) { this.foot = .62; this.legs = Math.sign(q.side); this.fist = Math.random() < .45; }
    if (this.foot) { const a = this.foot; this.foot = Math.max(0, a - dt); if (a > .24 && this.foot <= .24) { this.rig.once('si_joki', (this.fist ? 'pukul_' : 'tendang_') + (this.legs > 0 ? 'L' : 'R'), 1.3); this.tip = this.legs * (this.fist ? .08 : -.10); } if (!this.foot) { this.kick = 0; if (level && Math.abs(q.side) < 1.75 && Math.sign(q.side) === this.legs) { hurt((8 + night * .5) * this.k.dmg, this.fist ? 'Kena pukul!' : 'Kena tendang!', -this.legs); snd.sfx[this.fist ? 'punch' : 'kick'](); p.push = this.legs * (this.fist ? 1.5 : 6); } } }
  }
  get danger() { return this.armed && this.swing < 0 ? 'Awas gir! Pukul buat rebut' : this.foot > 0 ? (this.fist ? 'Awas pukulan!' : 'Awas tendangan!') : ''; }
  free() { if (this.rig) giveRig(this.rig); this.rig = null; }
}
// Who breaks off the escape to gang up on the player, and from which side.
function roles(dt) {
  roleT -= dt; if (roleT > 0) return; roleT = .4; const max = night < 3 ? 1 : 2; let n = 0; const used = [];
  for (const g of gangs) if (g.role) { g.roleAge += .4; if (g.roleAge > (g.k.bold ? 10 : 4.5) || g.d > (g.k.bold ? 24 : 13) || !g.k.bold && g.bal < g.max * .4 || p.down || g.state !== 'flee') { g.role = 0; g.rest = g.k.bold ? 2 : 7; } else { n++; used.push(g.role); } } else g.rest = Math.max(0, g.rest - .4);
  if (p.down) return; const pr = fight.pair; if (pr && !pr.role) used.push(Math.sign(rel(pr.x, pr.z, p.x, p.z, p.yaw).side) || 1);
  for (const g of gangs.filter(g => g.state === 'flee' && g.d < (g.k.bold ? 20 : 9) && (g.k.bold || g.bal > g.max * .5) && !g.role && !g.rest && g !== pr).sort((a, b) => a.d - b.d)) { if (n >= max || used.length > 1) break; g.role = used.length ? -used[0] : Math.sign(rel(g.x, g.z, p.x, p.z, p.yaw).side) || 1; g.roleAge = 0; used.push(g.role); n++; }
}

const add = n => { score += Math.round(n); };
const JATUH = 8.4, ROBOH = 6; // slower than 30 km/h a knock hurts but nobody goes down; klitih from 22 km/h
function hurt(n, why, side = 0, v = 99) { if (outro || p.down || (p.hurt > 0 && n < 30)) return; n *= 1 - .11 * career.up.jaket; buzz(60); p.hp = v < JATUH ? Math.max(Math.min(p.hp, 12), p.hp - n) : p.hp - n; p.hurt = .9; p.shake = calm ? 0 : Math.min(1, n / 22); if (why) toast(why, 'bad'); chain = 0; fight.combo = 0; hero.once('mas_jaga', 'kena_' + (side > 0 ? 'L' : 'R'), 1.15); if (p.hp <= 0) crash(); }
function crash(why, v = Math.abs(p.v)) { // thrown off: slide, get up, ride on; the last one ends the shift
  if (p.down || outro) return; p.wh = 0; buzz([90, 40, 160]); p.falls++; p.down = 3.1; p.hp = 0; hero.fall(Math.max(3, v), Math.random() < .5 ? 1 : -1); fight.take('tangan'); snd.sfx.fall(); if (!calm) { slowmo = .7; p.shake = .8; } toast(p.falls >= lives ? 'Mas Jaga tumbang!' : why ? why + ' Bangun, Mas!' : 'Jatuh! Bangun, Mas!', 'bad'); if (p.falls >= lives) finish(false, 'Terlalu sering jatuh malam ini. Istirahat dulu, besok ronda lagi.');
}
const blink = () => { const f = $('fade'); f.style.transition = 'none'; f.classList.add('on'); void f.offsetWidth; f.style.transition = ''; requestAnimationFrame(() => f.classList.remove('on')); };
// Back to the left lane of the nearest street, clear of traffic.
function toRoad() {
  const e = edges.reduce((a, q) => { if (q.road.alley && !roadAt(p.x, p.z)?.alley) return a; const x = clamp(p.x, Math.min(q.a.x, q.b.x), Math.max(q.a.x, q.b.x)), z = clamp(p.z, Math.min(q.a.z, q.b.z), Math.max(q.a.z, q.b.z)), d = Math.hypot(x - p.x, z - p.z); return d < a.d ? {d, x, z, r: q.road} : a; }, {d: 1e9});
  if (e.d > 60) return; const r = e.r, y = r.v ? (Math.cos(p.yaw) >= 0 ? 0 : PI) : (Math.sin(p.yaw) >= 0 ? PI / 2 : -PI / 2), k = r.alley ? 0 : Math.min(2.6, r.w / 2 - 1.1); p.yaw = y;
  for (const o of [0, 5, -5, 10, -10, 16]) { p.x = e.x + Math.cos(y) * k + Math.sin(y) * o; p.z = e.z - Math.sin(y) * k + Math.cos(y) * o; if (!traffic.list.some(t => t.f.e && Math.hypot(t.f.x - p.x, t.f.z - p.z) < t.hl + 2) && !city.col.hits(p.x - .9, p.z - .9, p.x + .9, p.z + .9, () => true)) break; }
  p.v = p.push = 0; cp.set(p.x - Math.sin(y) * 5, 2.6, p.z - Math.cos(y) * 5); camYaw = y; camW = 0; p.w = p.drift = p.lean = p.leanV = 0; lk.set(p.x + Math.sin(y) * 5.5, 1.35, p.z + Math.cos(y) * 5.5);
}
function downed(dt) {
  p.down -= dt; hero.tumble(dt, solids, sparks, false); const b = hero.bodies[0].g.position; p.x = b.x; p.z = b.z; p.v = 0; p.lean = p.push = 0; $('fade').classList.toggle('on', p.down < .26 && !(outro && !outro.win)); if (outro && !outro.win) { p.down = Math.max(p.down, .3); return; } if (p.down > 0) return; $('fade').classList.remove('on');
  p.down = 0;
  toRoad(); solids.resolve(p, 1.1); hero.remount(); p.hp = 75; p.hurt = 1.6; p.boost = 100;
}
function drop(g, side, how, what, naik = false) { // naik: strength left, so they will be back on the bike
  if (g.state === 'down') return; g.state = 'down'; g.t = 0; g.naik = naik && !outro; g.zap = 0; buzz([30, 30, 70]); g.rig.carry(g.armed ? 'gir' : null, 'R'); g.rig.fall(Math.max(4, g.f.speed), side); const far = g.d > 45; if (!far) snd.sfx.fall(); if (!calm && !far) { slowmo = g.naik ? .5 : 1.0; p.shake = .4; } const b = how === 'nabrak' ? 250 : how === 'tendang' ? 150 : 100; add(b);
  toast(g.naik ? `Nabrak ${what}! Tangkap sebelum mereka bangun!` : how === 'nabrak' ? `Nyungsep kena ${what}! +${rp(b)}` : `Jatuh! +${rp(b)}`, 'ok');
}
function wrong(g) { g.state = 'ok'; g.wob = 1; score = Math.max(0, score - 200); chain = 0; fight.combo = 0; toast(`Salah orang, Mas! -${rp(200)}`, 'bad'); radio('Itu warga biasa. Cek dulu sebelum mukul, Mas.'); snd.sfx.bad(); }

let muted = false, hush; // sound
let calls = 0, lures = 0; // packs since the last innocent rider, innocent riders tonight
function call() {
  let e, k = 0, n; do { e = pick(edges); n = Math.random() < .5 ? e.a : e.b; const d = Math.hypot((e.a.x + e.b.x) / 2 - p.x, (e.a.z + e.b.z) / 2 - p.z); if (!e.road.alley && e.len > 80 && d > 85 && d < (night < 3 ? 165 : 215)) break; } while (++k < 300);
  const live = gangs.filter(g => g.real && (g.state === 'cruise' || g.state === 'flee')), packs = new Set(live.map(g => g.pack)).size, room = packs < (night < 4 ? 1 : 2) && live.length < 5, decoy = gangs.some(g => !g.real && g.state === 'cruise');
  // innocent riders are a rare surprise: never while a pack is out, never two calls running, at most one a night (two from the fifth), none on the first
  const real = !(night > 1 && !live.length && !decoy && calls > 1 && lures < (night < 5 ? 1 : 2) && Math.random() < .18); if (real && !room) return; if (real) calls++; else { calls = 0; lures++; }
  const size = real ? Math.min(4, 5 - live.length + 1, 2 + Math.floor((night - 1) / 2) + (night > 1 && Math.random() < .4 ? 1 : 0)) : 1, pack = new Pack(), boss = real && night % 3 === 0 && !bossOut; if (boss) bossOut = true; for (let i = 0; i < size; i++) gangs.push(new Gang(e, n, real, pack, i, rival(night, i, boss)));
  radio(pick(CALLS).replace('{r}', e.road.name)); snd.sfx.radio(); toast('Panggilan baru: ' + e.road.name);
}
// Clear metres from a bike in some direction, counting walls, vehicles and other bikes.
function clear(g, yaw, reach) {
  const s = Math.sin(yaw), c = Math.cos(yaw), near = [...traffic.list.filter(t => t.f.e && Math.abs(t.f.x - g.x) < 14 && Math.abs(t.f.z - g.z) < 14).map(carBox), ...gangs.filter(o => o !== g && o.d < g.d + 20 && Math.abs(o.x - g.x) < 12 && Math.abs(o.z - g.z) < 12).map(o => o.box)]; if (!p.down) near.push({x: p.x, z: p.z, yaw: p.yaw, ...BIKE});
  for (let d = 1.3; d <= reach; d += .7) { const x = g.x + s * d, z = g.z + c * d; if (city.col.hits(x - .4, z - .4, x + .4, z + .4, o => !o.rec) || near.some(b => overlap({x, z, yaw, hw: .4, hl: .4}, b))) return d - .7; }
  return reach;
}
// Neighbours come running from the pavement; giring.js tells them what to do from there.
const CROWD = [];
function summon(g) {
  const n = LV[level].q > .6 ? 4 : 3, base = Math.random() * 6; let put = 0;
  for (let i = 0; i < 12 && put < n; i++) {
    const a = base + i * 2.4, far = 10 - (i > 6 ? 3 : 0), to = {x: g.x + Math.sin(a) * 2.35, z: g.z + Math.cos(a) * 2.35}, free = (x, z) => !city.col.hits(x - .3, z - .3, x + .3, z + .3, () => true); let ok = free(to.x, to.z);
    for (let r = 2.35; ok && r <= far; r += .6) ok = free(g.x + Math.sin(a) * r, g.z + Math.cos(a) * r); if (!ok || crowd.some(m => m.userData.g === g && Math.hypot(m.userData.to.x - to.x, m.userData.to.z - to.z) < 1.2)) continue;
    let f = CROWD.find(f => !f.busy); if (!f) { if (CROWD.length >= 12) return; f = figure('ped' + (CROWD.length * 4 + 2) % 9); f.o.traverse(o => { o.receiveShadow = true; o.layers.enable(1); }); for (const n in clips()) { const a = f.act[n] = f.mix.clipAction(clips()[n]); a.play(); a.setEffectiveWeight(0); } CROWD.push(f); }
    f.busy = true; const m = f.o; m.position.set(g.x + Math.sin(a) * far, 0, g.z + Math.cos(a) * far); m.rotation.set(0, a + PI, 0); m.userData = {g, f, o: m, to, t: 0, wait: put * .35, v: 0, sp: 3.1 + Math.random() * .7}; m.visible = false; scene.add(m); crowd.push(m); put++;
  }
  g.giring = new Giring(g, crowd.filter(m => m.userData.g === g).map(m => m.userData), {city, taken: () => gangs.filter(o => o !== g && o.giring?.to).map(o => o.giring.to)});
}
function crowdStep(dt) {
  for (const m of crowd) {
    const u = m.userData, f = u.f; u.t += dt; if (u.t < u.wait) continue; m.visible = true;
    const dx = u.to.x - m.position.x, dz = u.to.z - m.position.z, d = Math.hypot(dx, dz), want = d < .08 ? 0 : Math.min(u.sp, .9 + d * .75); u.v += (want - u.v) * Math.min(1, dt * 6); const s = Math.min(d, u.v * dt); if (d > 1e-3) { m.position.x += dx / d * s; m.position.z += dz / d * s; }
    m.position.y += ((city.onCurb(m.position.x, m.position.z) ? .15 : 0) - m.position.y) * Math.min(1, dt * 12); // face the way they go, then the riders on the ground
    const y = d > .5 && !u.push ? Math.atan2(dx, dz) : Math.atan2((u.look || u.g).x - m.position.x, (u.look || u.g).z - m.position.z); m.rotation.y = wrap(m.rotation.y + wrap(y - m.rotation.y) * Math.min(1, dt * 7));
    const clip = u.push ? 'dorong' : u.v > 2.2 ? 'lari' : u.v > .25 ? 'walk' : 'diam'; for (const n in f.act) { const a = f.act[n], w = a.getEffectiveWeight() + ((n === clip ? 1 : 0) - a.getEffectiveWeight()) * Math.min(1, dt * 9); a.setEffectiveWeight(w < .01 ? 0 : w); if (n === clip) a.timeScale = n === 'lari' ? u.v / 3.2 : n === 'walk' ? Math.max(.5, u.v / 1.15) : n === 'dorong' ? u.v / 1.15 : 1; } f.mix.update(dt);
  }
  crowd = crowd.filter(m => { if (!m.userData.g.gone) return true; dismiss(m); return false; });
}
const dismiss = m => { m.userData.f.busy = false; scene.remove(m); };
function arrest(g) {
  g.state = 'stop'; g.t = 0; caught++; chain++; const pts = Math.round((200 + p.hp + chain * 50) * g.k.pts); score += pts; toast(`${g.kind === 'biasa' ? 'Diamankan' : g.k.name + ' diamankan'}! +${rp(pts)}`, 'ok'); radio(pick(WARGA), 'Warga ' + (roadAt(g.x, g.z)?.name || '')); snd.sfx.good();
  summon(g);
  if (caught >= need && !outro) finish(true);
}

// -------------------------------------------------------------- flow
function reset() { calls = lures = 0; for (const g of gangs) g.free(); gangs = []; crowd.forEach(dismiss); crowd = []; if (hero.down) hero.remount(); fight.reset(); slowmo = stopT = 0; rainAt = 40 + Math.random() * 130; rainEnd = rainAt + 75 + Math.random() * 60; if (amb) { amb.rain = amb.want = 0; U.uWet.value = 0; } for (const f of city.food) f.wait = 0; Object.assign(p, {wV: 0, wh: 0, wt: 0, humpT: -9, down: 0, falls: 0, push: 0, th: 0, bk: 0, gear: 0, shift: 0, w: 0, drift: 0, leanV: 0, pitch: 0, pitchV: 0, sus: 0, susV: 0, jam: 0, x: -2.6, z: -14, yaw: PI, v: 0, hp: 100, boost: 100, hurt: 0, slip: 0, lean: 0}); time = 0; caught = 0; missed = 0; need = Math.min(9, 2 + night); nextCall = 2.2; chain = 0; auto = null; traffic.update(.016, p, null, true); }
let from = 0;
function start() {
  kit = depart(); lives = 4 + (kit.includes('jamu') ? 1 : 0); clearStage();
  night = career.night; score = from = career.uang; bossOut = false; Object.assign(stat, {combo: 0, near: 0, grab: 0, hit: 0}); landscape();
  snd.init(); snd.resync(); clearTimeout(hush); hush = setTimeout(() => { if (mode === 'play' && !muted && !snd.alive()) toast('Suara belum nyala. Ketuk layar sekali.', 'bad'); }, 3200); hero.mount(career.motor); snd.tone(motorNow().nada); reset(); const arm = SENJATA.find(a => kit.includes(a.id)); if (arm) fight.take(arm.id); gather(kit); show('play'); toast(night % 3 === 0 ? `Malam ke-${night}: Bos Klitih keluar kandang` : `Malam ke-${night}: jatuhkan ${need} motor klitih`); radio(kawan.length ? `${kawan.map(m => m.k.name).join(' dan ')} siap. Ayo, tak kancani!` : night === 1 && !arm ? 'Selamat bertugas, Mas. Senjata ada di pos ronda, titik biru di peta.' : 'Selamat bertugas, Mas. HT jangan dimatikan.');
}
// The night winds down: play on for a moment, roll to a stop, a slow look round, then the tally.
const HOLD = 2.8;
function finish(win, why) {
  outro = {win, why, t: 0, len: win ? 10 : 5.2, ride: win ? HOLD : .8}; if (win) { slowmo = calm ? 0 : .9; snd.sfx.good(); setTimeout(() => { if (outro?.win) { toast('Target tercapai!', 'ok'); radio('Semua sudah diamankan. Matur nuwun, Mas Jaga!'); } }, 900); }
  for (const g of gangs) { g.role = 0; g.rest = 99; g.foot = 0; }
}
function curtain(dt, c) {
  const o = outro; o.t += dt; if (o.t < o.ride) return c; $('hud').classList.add('off');
  if (!o.said && o.t > o.ride + .9) { o.said = true; $('c-t').textContent = o.win ? `Malam ke-${night} aman` : p.falls >= lives ? 'Mas Jaga tumbang' : 'Sudah subuh'; $('c-s').textContent = o.win ? 'Kopi joss sudah menunggu di angkringan.' : 'Besok malam dicoba lagi.'; $('cap').classList.add('on'); }
  if (o.t > o.len - .55) $('fade').classList.add('on'); if (o.t >= o.len) { const {win, why} = o; end(win, why); return c; }
  return {steer: 0, gas: 0, boost: 0, brake: p.v > .5 && o.t > o.ride + .6 ? 1 : 0, soft: true};
}
const hurry = () => { if (outro && mode === 'play' && outro.t > outro.ride + .5) outro.t = Math.max(outro.t, outro.len - .6); };
const clearStage = () => { outro = null; cine = 0; $('cap').classList.remove('on'); $('hud').classList.remove('off'); $('fade').classList.remove('on'); };
function end(win, why) {
  if (mode !== 'play') return; if (hero.down) hero.remount(); p.down = 0; clearStage(); const bonus = win ? Math.round((LEN - time) * 2) : 0; score += bonus; const upah = score - from; if (upah > best) { best = upah; try { localStorage.setItem('kejar-klitih-best', best); } catch {} }
  career.uang = score; if (win) career.night = night + 1; save();
  $('r-title').textContent = win ? `Malam ke-${night} aman` : time >= LEN ? 'Keburu subuh' : 'Ronda selesai lebih cepat'; $('r-why').textContent = win ? (night === AJAK - 1 ? 'Warga salut! Mulai malam ini tetangga bisa kamu ajak ikut mengejar klitih.' : 'Warga bisa tidur nyenyak. Kopi joss sudah menunggu di angkringan.') : why;
  $('r-list').innerHTML = [['Diamankan', `${caught} dari ${need}`], ['Pukulan beruntun terbanyak', stat.combo], ['Lewat tipis', stat.near], ['Bonus waktu', rp(bonus)], ['Upah malam ini', upah < 0 ? '-' + rp(-upah) : rp(upah)], ['Uang', rp(score)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  $('r-next').textContent = win ? `Siapkan malam ke-${night + 1}` : 'Siapkan lagi'; $('r-next').onclick = prep; snd.quiet(); win ? snd.sfx.good() : snd.sfx.bad(); show('result');
}
// Before every night: Pak Dhe's workshop and a bag to pack.
function prep(keep) {
  const n = career.night, need = Math.min(9, 2 + n); $('s-title').textContent = `Persiapan malam ke-${n}`; $('s-brief').textContent = (n % 3 === 0 ? 'Bos Klitih keluar malam ini. ' : '') + `Targetnya ${need} motor klitih sebelum jam 04.00.` + (n === 1 && !career.main ? ' Ini modal dari Pak RT, pakai seperlunya.' : ''); $('s-uang').textContent = rp(career.uang);
  $('h-list').textContent = career.sport && !sport.none ? `Bengkel Pak Dhe (${motorNow().name.toLowerCase()})` : 'Bengkel Pak Dhe';
  $('h-motor').hidden = sport.none; $('s-motor').innerHTML = GARASI.filter(() => !sport.none).map(m => { const on = career.motor === m.id, punya = !m.cost || career.sport; return `<li><div><b>${m.name}</b><span>${m.d}</span></div><button data-motor="${m.id}" aria-pressed="${on}" aria-label="${m.name}, ${on ? 'dipakai' : punya ? 'pakai' : rp(m.cost)}" ${!punya && career.uang < m.cost ? 'disabled' : ''}>${on ? 'Dipakai' : punya ? 'Pakai' : rp(m.cost)}</button></li>`; }).join('');
  for (const b of $('s-motor').querySelectorAll('button')) b.onclick = async () => { const id = b.dataset.motor; if (id === career.motor) return; snd.init(); if (id === 'sport' && !sport.ok) { b.disabled = true; b.textContent = 'Diantar...'; if (!await loadSport()) { b.textContent = 'Belum ada'; return; } } if (!ride(id)) return; hero.mount(id); snd.tone(motorNow().nada); snd.sfx.gear(); prep(true); $('s-motor').querySelector(`[data-motor=${id}]`)?.focus({preventScroll: true}); };
  $('s-list').innerHTML = PARTS.map(q => { const p = q.id === 'ban' && career.motor === 'sport' ? {...q, name: 'Ban balap'} : q, l = lev(p.id), full = l >= 3, poor = !full && career.uang < COST[l]; return `<li><div><b>${p.name}</b><span>${p.d}</span><i role="img" aria-label="Tingkat ${l} dari 3">${[0, 1, 2].map(k => `<u class="${k < l ? 'on' : ''}"></u>`).join('')}</i></div><button data-buy="${p.id}" aria-label="${full ? p.name + ' sudah mentok' : `Upgrade ${p.name}, ${rp(COST[l])}`}" ${full || poor ? 'disabled' : ''}>${full ? 'Mentok' : rp(COST[l])}</button></li>`; }).join('');
  { const has = SENJATA.find(b => career.bekal.includes(b.id)), purse = career.uang + (has?.cost || 0); $('s-arm').innerHTML = SENJATA.map(b => { const on = b === has; return `<li><div><b>${b.name}</b><span>${b.d}</span></div><button data-pack="${b.id}" aria-pressed="${on}" aria-label="${b.name}, ${rp(b.cost)}" ${!on && purse < b.cost ? 'disabled' : ''}>${on ? 'Dibawa' : rp(b.cost)}</button></li>`; }).join(''); }
  $('s-bag').innerHTML = BEKAL.map(b => { const on = career.bekal.includes(b.id); return `<li><div><b>${b.name}</b><span>${b.d}</span></div><button data-pack="${b.id}" aria-pressed="${on}" aria-label="${b.name}, ${rp(b.cost)}" ${!on && career.uang < b.cost ? 'disabled' : ''}>${on ? 'Dibawa' : rp(b.cost)}</button></li>`; }).join('');
  { const m = seats(n), used = KAWAN.filter(k => career.bekal.includes(k.id)).length; $('s-ajak').textContent = m ? `Ajak warga (${used} dari ${m})` : 'Ajak warga';
    $('s-kawan').innerHTML = m ? KAWAN.map(b => { const on = career.bekal.includes(b.id); return `<li><div><b>${b.name}</b><span>${b.d}</span></div><button data-pack="${b.id}" aria-pressed="${on}" aria-label="Ajak ${b.name}, uang bensin ${rp(b.cost)}" ${!on && (career.uang < b.cost || used >= m) ? 'disabled' : ''}>${on ? 'Ikut' : rp(b.cost)}</button></li>`; }).join('') : `<li><div><span>Selesaikan malam ke-${AJAK - 1} dulu. Setelah itu tetangga mau ikut mengejar klitih.</span></div></li>`; }
  for (const b of $('shop').querySelectorAll('[data-buy],[data-pack]')) b.onclick = () => { const d = b.dataset, ok = d.buy ? buy(d.buy) : pack(d.pack); if (!ok) return; snd.init(); d.buy ? snd.sfx.clang() : snd.sfx.gear(); prep(true); const q = $('shop').querySelector(d.buy ? `[data-buy=${d.buy}]` : `[data-pack=${d.pack}]`); (q.disabled ? $('s-go') : q).focus({preventScroll: true}); };
  if (keep !== true) { show('shop'); $('shop').scrollTop = 0; }
}
function titleText() { $('b-start').textContent = career.main ? `Lanjut malam ke-${career.night}` : 'Mulai ronda'; $('b-new').hidden = !career.main; $('best').textContent = best ? `Upah terbaik semalam ${rp(best)}` : ''; }
function show(m) { mode = m; document.body.dataset.mode = m; if (m === 'title') titleText(); for (const id of ['title', 'pause', 'result', 'shop']) $(id).hidden = id !== m; $('hud').hidden = m !== 'play'; if (m === 'pause') { snd.quiet(); drawBig(); } ({title: $('b-start'), pause: $('b-resume'), result: $('r-next'), shop: $('s-go')})[m]?.focus({preventScroll: true}); }
const marks = () => [...kawan.map(m => ({x: m.x, z: m.z, col: '#37d67a', r: 4.5})), ...gangs.filter(g => g.state !== 'ok').map(g => ({x: g.x, z: g.z, key: g.naik || g.state !== 'stop' && g.state !== 'down', col: g.naik ? '#ff9a2e' : g.state === 'cruise' ? '#ffd23f' : g.state === 'stop' || g.state === 'down' ? '#c6e32b' : '#ff4b3a', r: 6}))];
// The blue line: to the nearest klitih, or the call that just came in.
let way = null, wayT = 0;
const goal = () => gangs.filter(g => g.state === 'cruise' || g.state === 'flee' || g.naik).sort((a, b) => a.d - b.d)[0];
function drawBig() { const g = goal(); bigmap(p, p.yaw, marks(), g && g.d > 25 ? route(p, g) : null); }
const pause = () => { if (mode === 'play') show('pause'); else if (mode === 'pause') { snd.resync(); show('play'); } };

// ------------------------------------------------------------- physics
function drive(dt, c) {
  if (fight.hold && !c.brake) c.gas = Math.max(c.gas, .8); // thumbs leave the throttle to throw a punch
  const road2 = roadAt(p.x, p.z), off = !road2; const bo = c.boost && p.boost > 1 && p.v > 4; if (bo) p.boost = Math.max(0, p.boost - 26 * dt); else p.boost = Math.min(100, p.boost + (kit.includes('bensin') ? 13 : 6.5) * dt);
  // throttle and brake have travel, the engine has gears, and the frame reacts to both
  p.th += (c.gas - p.th) * Math.min(1, dt * (c.gas > p.th ? 3.6 : 4.5)); p.bk += ((c.brake ? 1 : 0) - p.bk) * Math.min(1, dt * (c.brake ? 4.6 : 9)); const wet = 1 - .16 * U.uWet.value * (1 - .3 * lev('ban')), v0 = p.v;
  const M = motorNow(), U3 = {mesin: lev('mesin'), rem: lev('rem'), ban: lev('ban')}, top = (bo ? 21.5 : 15.5) * M.top * (off ? M.off : 1) * (1 + .045 * U3.mesin), G = M.top === 1 ? GEAR : GEAR.map(g => g * M.top), up = p.v > G[p.gear + 1] && p.gear < 4, dn = p.v < G[p.gear] * .74 && p.gear > 0; p.shift = Math.max(0, p.shift - dt); if ((up || dn) && !p.shift) { p.gear += up ? 1 : -1; p.shift = .17; if (up) snd.sfx.gear(); }
  const lo = G[p.gear] * .55, rev = clamp(.22 + .78 * (Math.abs(p.v) - lo) / (G[p.gear + 1] - lo), .16, 1); p.rpm += ((p.shift ? rev * .7 : Math.max(rev, .16 + p.th * .22)) - p.rpm) * Math.min(1, dt * 10);
  const a = p.th * (bo ? 10.5 : 6.4) * M.acc * (1 + .08 * U3.mesin) * Math.max(0, 1 - p.v / top) * (p.shift ? .62 : 1); p.v += a * dt; if (p.v > top) p.v -= (p.v - top) * 1.6 * dt;
  if (c.brake) p.v = p.v > .3 ? Math.max(0, p.v - (c.soft ? 3.4 : 14 * M.rem * (1 + .13 * U3.rem) * wet) * p.bk * dt) : Math.max(-1.9, p.v - 4 * dt); else if (!c.gas) p.v -= Math.sign(p.v) * Math.min(Math.abs(p.v), (1.5 + Math.abs(p.v) * .07) * dt);
  const V = Math.abs(p.v), grip = 1 / (1 + V * .115), low = clamp(V / 3.5, 0, 1), slide = c.brake && !c.soft && V > 6.5 ? Math.abs(c.steer) : 0; p.slip = Math.max(0, p.slip - dt);
  const st = c.steer * (.62 + .38 * Math.abs(c.steer)), most = Math.min(V / M.tight, 11.5 * M.belok * (1 + .06 * U3.ban) * (1 + .45 * slide) / Math.max(V, 1)), w0 = clamp(st * 2.85 * M.belok * (1 + .06 * U3.ban) * grip * low * (1 + .45 * slide), -most, most) * wet * Math.sign(p.v || 1); p.wV += ((w0 - p.w) * 78 - p.wV * 17) * dt; p.w = clamp(p.w + p.wV * dt, -V / 1.7, V / 1.7); const w = p.w + (p.slip ? Math.sin(performance.now() / 45) * .9 * p.slip : 0); p.yaw = wrap(p.yaw + w * dt);
  if (road2 && Math.abs(c.steer) < .06 && V > 2.5 && !fight.pair) { const y = road2.v ? (Math.cos(p.yaw) >= 0 ? 0 : PI) : Math.sin(p.yaw) >= 0 ? PI / 2 : -PI / 2, d = wrap(y - p.yaw); if (Math.abs(d) < .32) p.yaw = wrap(p.yaw + d * Math.min(1, dt * 1.5)); } // hands off: settle along the street
  p.drift += ((slide > .3 ? -c.steer * .34 * clamp((V - 6) / 6, 0, 1) : 0) - p.drift) * Math.min(1, dt * (slide > .3 ? 5 : 7)); // tail steps out under braking
  p.bend = curve(p.x, p.z, p.yaw); const lt = clamp(Math.atan((w0 * .6 + p.w * .4 + p.bend * p.v) * V / 9.8) * .95, -.72, .72); p.leanV += ((lt - p.lean) * 62 - p.leanV * 14) * dt; p.lean += p.leanV * dt; // the bike falls into a bend and springs back out
  const acc = clamp((p.v - v0) / dt, -18, 11), pt = clamp(-acc * .0052, -.05, .085); p.pitchV += ((pt - p.pitch) * 160 - p.pitchV * 14) * dt; p.pitch += p.pitchV * dt;
  fight.assist(dt, c); if (p.push) { p.x += Math.cos(p.yaw) * p.push * dt; p.z -= Math.sin(p.yaw) * p.push * dt; p.lean -= p.push * .25 * dt; p.push *= Math.exp(-3.2 * dt); if (Math.abs(p.push) < .1) p.push = 0; }
  { const s = Math.sin(p.yaw), k = Math.cos(p.yaw), q = w * .62; p.x += (s * p.v + k * q) * dt; p.z += (k * p.v - s * q) * dt; } // the back wheel only rolls, the front one swings the nose round it
  const bx = p.x, bz = p.z, q = scenery(city.col, p, p.yaw);
  if (q.rec && V > 1.6) { // a shop board or a bin: it goes flying, he rides on
    p.x = bx; p.z = bz; city.knock(q.rec, Math.sin(p.yaw) * Math.sign(p.v), Math.cos(p.yaw) * Math.sign(p.v), V); p.v *= .86; p.slip = Math.max(p.slip, .12); p.susV += 1.5; p.shake = calm ? 0 : Math.max(p.shake, .22); snd.sfx.gubrak(clamp(V / 10, .4, 1)); buzz(25); sparks.burst(p.x + Math.sin(p.yaw), .5, p.z + Math.cos(p.yaw), 10, 2.5, [.6, .5, .4]);
  } else if (q.hard) {
    const nx = q.hard.x, nz = q.hard.z, into = -(Math.sin(p.yaw) * nx + Math.cos(p.yaw) * nz) * Math.sign(p.v);
    if (into > 0) { const imp = into * V; if (q.tag === 'orang' && imp > 2 && p.hurt <= 0) { score = Math.max(0, score - 100); radio('Awas, ada warga di pinggir situ!'); } if (imp > 11.5 && !q.soft) { crash('Nabrak!', V * .5); snd.sfx.crash(1); return {road2, bo, w}; } if (imp > 5) { hurt(q.soft ? Math.min(9, imp) : (imp - 3) * 2.2, 'Nabrak!', 0, q.soft ? 0 : V); snd.sfx.crash(clamp(imp / 12, .3, 1)); } p.v *= 1 - Math.min(.92, into * into * 1.1 + .03); const tx = -nz, tz = nx, s = Math.sign(Math.sin(p.yaw) * tx + Math.cos(p.yaw) * tz) || 1; p.yaw = wrap(p.yaw + clamp(wrap(Math.atan2(tx * s, tz * s) - p.yaw), -1, 1) * Math.min(1, dt * 7)); }
    const gone = p.v + ((p.x - bx) * Math.sin(p.yaw) + (p.z - bz) * Math.cos(p.yaw)) / dt; p.v = p.v > 0 ? clamp(gone + .4, 0, p.v) : clamp(gone - .4, p.v, 0); // wedged means stopped
  }
  // vehicles are solid: slow contact stops or scrapes, fast contact throws him off
  const me = () => ({x: p.x, z: p.z, yaw: p.yaw, ...BIKE});
  for (const t of traffic.list) if (t.far < 12) {
    const bx2 = carBox(t), m = overlap(me(), bx2); if (!m) { const r = rel(bx2.x, bx2.z, p.x, p.z, p.yaw), gap = Math.abs(r.side) - t.hw - BIKE.hw, rush = Math.abs(p.v - t.f.speed * Math.cos(t.f.yaw - p.yaw)); if (time - (t.nm || -9) > 5 && Math.abs(r.ahead) < t.hl * .6 && gap < .72 && rush > 6.5 && p.hurt <= 0) { t.nm = time; stat.near++; add(15); p.boost = Math.min(100, p.boost + 10); toast('Tipis! +' + rp(15), 'ok'); snd.sfx.whoosh(); } continue; } t.nm = time; p.x += m.nx * m.d; p.z += m.nz * m.d; const s = Math.sin(p.yaw), k = Math.cos(p.yaw), hit = -((s * p.v + k * p.push - Math.sin(t.f.yaw) * t.f.speed) * m.nx + (k * p.v - s * p.push - Math.cos(t.f.yaw) * t.f.speed) * m.nz), nose = s * m.nx + k * m.nz; if (hit < .15) continue;
    const v0 = Math.abs(p.v); p.v += hit * nose; p.push += hit * (k * m.nx - s * m.nz) * .8; if (Math.abs(nose) < .5) { p.v *= 1 - .8 * dt; p.yaw = wrap(p.yaw + Math.sign(k * m.nx - s * m.nz) * hit * .05); }
    if (hit < 1.6) continue; t.hit = hit > 5 ? 4 : 1.2; sparks.burst(p.x - m.nx * .4 + s * .6, .7, p.z - m.nz * .4 + k * .6, 10 + hit * 2, 3); if (p.hurt <= 0 || hit > 6.5) { snd.sfx.crash(clamp(hit / 9, .3, 1)); snd.sfx.klakson(); }
    if (hit > 7.5 && v0 > JATUH) { crash(`Nabrak ${KIND[t.n]}!`, v0 * .45); return {road2, bo, w}; } if (hit > 2.8) hurt(Math.min(24, hit * 2.8), `Nyerempet ${KIND[t.n]}!`, -Math.sign(k * m.nx - s * m.nz), v0);
  }
  for (const g of gangs) if (g.d < 5 && (g.state === 'cruise' || g.state === 'flee' || g.state === 'ok')) {
    const m = overlap(me(), g.box); if (!m) continue; p.x += m.nx * m.d; p.z += m.nz * m.d; const s = Math.sin(p.yaw), k = Math.cos(p.yaw), hit = -((s * p.v + k * p.push - Math.sin(g.f.yaw) * g.f.speed) * m.nx + (k * p.v - s * p.push - Math.cos(g.f.yaw) * g.f.speed) * m.nz), nose = s * m.nx + k * m.nz, l = k * m.nx - s * m.nz; if (hit < .15) continue; p.v += hit * nose * .7;
    if (g.state === 'flee' && hit > 2.2 && g.wob < .3) { g.bal -= 4 + hit * 2; g.wob = 1; g.shove(-Math.sign(l || 1) * Math.min(4, hit)); snd.sfx.crash(.4); sparks.burst((p.x + g.x) / 2, .6, (p.z + g.z) / 2, 10, 3); p.shake = calm ? 0 : .25; if (g.bal <= 0) { if (Math.max(Math.abs(p.v), g.f.speed) > ROBOH) drop(g, -Math.sign(l || 1), 'tendang'); else g.bal = 4; } }
  }
  // people and things already lying on the road
  for (const g of gangs) if (g.d < 12 && g.t > .5) for (const b of g.rig.wreck) {
    const m = overlap(me(), b); if (!m) continue; p.x += m.nx * m.d; p.z += m.nz * m.d; const s = Math.sin(p.yaw), k = Math.cos(p.yaw), nose = s * m.nx + k * m.nz, hit = -p.v * nose; if (hit < .15) continue; const v0 = Math.abs(p.v); p.v += hit * nose;
    if (b.kind === 'orang') { if (hit > 2 && p.hurt <= 0) { p.hurt = .6; score = Math.max(0, score - 100); toast(`Jangan dilindas, sudah jatuh! -${rp(100)}`, 'bad'); } } else if (hit > JATUH) { crash('Nyangkut motor!', v0 * .4); snd.sfx.crash(1); return {road2, bo, w}; } else if (hit > 2.8) { hurt(hit * 1.6, 'Nyangkut motor!', 0, v0); snd.sfx.crash(.5); }
  }
  for (const u of crowd) if (u.visible && Math.abs(u.position.x - p.x) < 2 && Math.abs(u.position.z - p.z) < 2) { const m = overlap(me(), {x: u.position.x, z: u.position.z, yaw: p.yaw, hw: .22, hl: .22}); if (m) { p.x += m.nx * m.d; p.z += m.nz * m.d; p.v *= .8; } }
  if (train && Math.abs(p.z - RAIL_Z) < 2.3 && p.x < train.x + 9 && p.x > train.x - 104) { p.z = RAIL_Z + Math.sign(p.z - RAIL_Z || 1) * 2.7; if (p.hurt <= 0) { hurt(38, 'Kesrempet kereta!'); snd.sfx.crash(1); } p.v = 0; }
  p.jam = c.gas && !c.brake && Math.abs(p.v) < .9 ? (p.jam || 0) + dt : 0; if (p.jam > 2 && !traffic.list.some(t => t.far < 5)) { p.jam = 0; blink(); toRoad(); toast('Motor ditarik balik ke jalan'); }
  // Gas pol lifts the front wheel, high at first and then held there while the boost lasts.
  const y1 = city.onCurb(p.x, p.z) ? .15 : 0, step = y1 - p.y0, hump = V > 3 && time - p.humpT > .5 && city.humps.find(h => Math.abs((h.v ? p.x : p.z) - h.c) < 2.4 && Math.abs((h.v ? p.z : p.x) - h.t) < .25 + V * dt); if (hump) { p.humpT = time; p.susV += 5 + V * .5; snd.sfx.bump(); }
  p.wt = bo ? p.wt + dt : 0; { const up = bo && !fight.pair ? .46 - .12 * clamp((p.wt - .6) / 1, 0, 1) + Math.sin(p.wt * 3.1) * .02 : 0, was = p.wh; p.wh += (up * clamp((V - 3) / 5, 0, 1) - p.wh) * Math.min(1, dt * (up > p.wh ? 7 : 5.5)); if (was > .06 && p.wh <= .06 && !bo) { p.susV -= 1.2; snd.sfx.bump(); } }
  if (Math.abs(step) > .05) { p.susV += step * (9 + Math.min(14, V)); if (V > 3) { snd.sfx.bump(); if (!calm) p.shake = Math.max(p.shake, .06 + V * .004); } } p.y0 = y1; // kerb: wheels climb, springs take the hit
  p.y += (y1 - p.y) * Math.min(1, dt * 16); p.susV += (-p.sus * 210 - p.susV * 13 + (Math.random() - .5) * V * (off ? 3.4 : .9)) * dt; p.sus = clamp(p.sus + p.susV * dt, -.055, .075);
  { const s = Math.sin(p.yaw), k = Math.cos(p.yaw), on = p.bk > .7 && V > 5 && !off && !c.soft; amb.skid('h', p.x - s * .62 - k * p.drift * .6, p.z - k * .62 + s * p.drift * .6, p.y, on || Math.abs(p.drift) > .10); p.squeal = on || Math.abs(p.drift) > .1 ? clamp(V / 14, .2, 1) * (1 - .5 * U.uWet.value) : 0; }
  return {road2, bo, w};
}
City.prototype.onCurb = function (x, z) { const r = roadAt(x, z); if (!r) return false; const d = Math.abs((r.v ? x : z) - r.c); return d > r.w / 2 && !r.alley && !nodes.some(n => Math.abs(n.x - x) < n.hw && Math.abs(n.z - z) < n.hh + 9 && Math.abs(n.z - z) < n.hh) ; };

// torch: finds the nearest rider ahead, fills the "sorot" meter
let aim = 0, target = null;
function light(dt) {
  target = null; let bd = 34; for (const g of gangs) { if (g.state !== 'cruise' && g.state !== 'flee') continue; const a = wrap(Math.atan2(g.x - p.x, g.z - p.z) - p.yaw); if (Math.abs(a) < (g.d < 6 ? 2.0 : .75) && g.d < bd) { bd = g.d; target = g; } }
  if (target?.state === 'cruise') target.id += dt * (target.d < 22 ? 1.5 : .8);
  aim += ((target ? wrap(Math.atan2(target.x - p.x, target.z - p.z) - p.yaw) : 0) - aim) * Math.min(1, dt * 9);
  const y = p.yaw + aim, ox = p.x + Math.sin(p.yaw) * .50 + Math.cos(p.yaw) * .205, oz = p.z + Math.cos(p.yaw) * .50 - Math.sin(p.yaw) * .205, L = target ? target.d : 15;
  torch.position.set(ox, 1.09 + p.y, oz); torch.target.position.set(p.x + Math.sin(y) * L, target ? 1.15 : .1, p.z + Math.cos(y) * L); torch.intensity = target ? 22 + Math.min(L, 24) * 12 : 190;
  cone.position.copy(torch.position); cone.lookAt(torch.target.position); cone.scale.set(1, 1, Math.min(L, 20) / 10); cone.material.opacity = target ? .05 : .018;
  head.position.set(p.x + Math.sin(p.yaw) * .75, .97 + p.y, p.z + Math.cos(p.yaw) * .75); head.target.position.set(p.x + Math.sin(p.yaw) * 14, -.4, p.z + Math.cos(p.yaw) * 14); head.target.position.y += p.wh * 6;
}

const cp = new T.Vector3(0, 30, 0), cl = new T.Vector3(), cd = new T.Vector3(), v3 = new T.Vector3(); let camYaw = 0, fov = 62, duel = 0, fell = 0, camW = 0, boom = 1, surge = 0, lastV = 0, shakeT = 0, cineR = 4.6, smooth = .016; const lk = new T.Vector3();
function camera(dt, bo) {
  const port = VIEW.h > VIEW.w, V = Math.abs(p.v), ease = k => 1 - Math.exp(-k * dt), dy = wrap(p.yaw - camYaw); camW += (dy * 21 - camW * 9.0) * dt; camYaw = wrap(camYaw + camW * dt); // heading follows with a little weight
  duel += ((fight.pair || p.down ? 1 : 0) - duel) * ease(3); fell += ((p.down ? 1 : 0) - fell) * ease(5); const D0 = (port ? 5.4 : 4.7) + V * .045 + duel * (port ? 1.1 : .5), sh = port ? .25 : .62; let k = 1;
  for (let i = 3; i <= 10; i++) { const f = i / 10, x = p.x - Math.sin(camYaw) * D0 * f, z = p.z - Math.cos(camYaw) * D0 * f; if (city.col.hits(x - .5, z - .5, x + .5, z + .5, o => !o.r && /gedung|tembok|regol|plengkung|mal|spbu/.test(o.tag))) { k = Math.max(.32, f - .12); break; } }
  boom += (k - boom) * ease(k < boom ? 16 : 3.5); const D = D0 * boom, H = 2.45 + V * .012 + duel * .15 + (1 - boom) * 1.3; surge += (clamp((p.v - lastV) / dt, -14, 9) * .022 - surge) * ease(2.6); lastV = p.v;
  v3.set(p.x - Math.sin(camYaw) * (D + surge) - Math.cos(camYaw) * sh * boom, H + p.y * .6, p.z - Math.cos(camYaw) * (D + surge) + Math.sin(camYaw) * sh * boom); cp.x += (v3.x - cp.x) * ease(26); cp.z += (v3.z - cp.z) * ease(26); cp.y += (v3.y - cp.y) * ease(7); p.shake = Math.max(0, p.shake - dt * 2.4);
  shakeT += dt * 26; const q = p.shake * p.shake + (calm ? 0 : Math.max(0, V - 13) * .0016), n = (a, b) => Math.sin(shakeT * a) * .6 + Math.sin(shakeT * b + 1.7) * .4; cam.position.set(cp.x + n(1.1, 1.73) * q * .30, cp.y + n(1.31, 2.07) * q * .26, cp.z + n(.93, 1.57) * q * .30);
  const far = 5.5 * (1 - fell) + .6 * fell, into = p.w * 1.5 * (1 - fell); cl.set(p.x + Math.sin(p.yaw) * far + Math.cos(p.yaw) * into, 1.35 - .75 * fell + p.y * .6 - p.pitch * 1.2, p.z + Math.cos(p.yaw) * far - Math.sin(p.yaw) * into); lk.lerp(cl, lk.distanceTo(cl) > 12 ? 1 : ease(16)); cam.lookAt(lk); cam.rotateZ(p.lean * .13); // eyes go where the bend goes
  cine += ((outro && outro.t > outro.ride ? 1 : 0) - cine) * ease(outro ? 1.1 : 20); if (cine > .002) {
    const e = cine * cine * (3 - 2 * cine), a = camYaw + PI - .35 - Math.max(0, outro ? outro.t - outro.ride : 0) * (calm ? .06 : .20); let R = port ? 6.4 : 4.6; for (; R > 1.8 && city.col.hits(p.x + Math.sin(a) * R - .3, p.z + Math.cos(a) * R - .3, p.x + Math.sin(a) * R + .3, p.z + Math.cos(a) * R + .3, o => !o.r); R -= .4); cineR += (R - cineR) * ease(3);
    v3.set(p.x + Math.sin(a) * cineR, 1.75 + p.y, p.z + Math.cos(a) * cineR); cam.position.lerp(v3, e); v3.set(p.x, (p.down ? .5 : 1.0) + p.y, p.z); v3.lerpVectors(lk, v3, e); cam.lookAt(v3); cam.rotateZ(p.lean * .17 * (1 - e));
  }
  const F = (port ? 70 : 58) + V * .45 + (bo ? 6 : 0); fov += (F - fov) * ease(3); if (Math.abs(cam.fov - fov) > .03) { cam.fov = fov; cam.updateProjectionMatrix(); }
}

const tag = $('tag');
function hud(dt) {
  const m = Math.floor(time / LEN * 300), t = 23 * 60 + m; $('clock').textContent = `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; $('score').textContent = 'Rp' + String(score * 100).padStart(8, '0');
  const st = '★'.repeat(caught) + '☆'.repeat(Math.max(0, need - caught)); if ($('stars').dataset.v !== st) { $('stars').dataset.v = st; $('stars').innerHTML = [...st].map(c => `<i class="${c === '★' ? 'on' : ''}">★</i>`).join(''); $('stars').setAttribute('aria-label', `${caught} dari ${need} diamankan`); }
  $('kmh').textContent = Math.round(Math.abs(p.v) * 3.6); $('hp').style.width = Math.max(0, p.hp) + '%'; $('bo').style.width = p.boost + '%'; $('a-gas').style.setProperty('--isi', p.boost + '%');
  const wk = fight.kind + fight.uses + p.falls + 'x' + lives; if (wk !== wkey) { wkey = wk; $('wp').dataset.w = $('a-pukul').dataset.w = fight.kind; $('wp').setAttribute('aria-label', 'Senjata: ' + ARMS[fight.kind].name); $('w-n').textContent = fight.uses || ''; $('lives').innerHTML = Array.from({length: lives}, (_, i) => `<i class="${i < lives - p.falls ? 'on' : ''}"></i>`).join(''); $('lives').setAttribute('aria-label', `Kesempatan jatuh tersisa ${lives - p.falls}`); }
  $('combo').hidden = fight.combo < 2; if (fight.combo > 1) $('combo').textContent = `${fight.combo}x pukulan`; $('hint').hidden = !(fight.pair && night === 1 && fight.landed < 3);
  $('hurt').style.opacity = clamp(p.hurt, 0, .8);
  const g = gangs.find(q => q.danger && q.d < 6) || fight.pair || target || gangs.filter(q => q.state === 'flee' || q.state === 'cruise').sort((a, b) => a.d - b.d)[0]; tag.hidden = !g;
  if (g) {
    { const e = bend(g.x, g.z); v3.set(e[0], 2.25, e[1]).project(cam); } const beh = v3.z > 1, W = VIEW.w, H = VIEW.h; let x = (v3.x * .5 + .5) * W, y = (-v3.y * .5 + .5) * H; if (beh) { x = W - x; y = H; } const out = beh || x < 40 || x > W - 40 || y < 70 || y > H - 120; if (input.touch && x > W - 240) y = Math.min(y, H * .36); x = clamp(x, 72, W - 72); y = clamp(y, input.touch ? 190 : 110, H - (input.touch ? 260 : 150));
    tag.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; tag.className = (g.state === 'flee' ? 'foe' : 'maybe') + (out ? ' out' : '') + (g.danger && g.d < 8 ? ' danger' : '') + (g.kind === 'bos' && g.state === 'flee' ? ' bos' : ''); $('t-d').textContent = g.danger && g.d < 8 ? g.danger : g.state === 'cruise' ? `Cek? ${Math.round(g.d)} m` : g.kind === 'biasa' ? `${Math.round(g.d)} m` : `${g.k.name}, ${Math.round(g.d)} m`; tag.style.setProperty('--c', g.state === 'flee' && g.k.col || ''); $('t-b').style.width = (g.state === 'cruise' ? Math.min(1, g.id) : Math.max(0, g.bal / g.max)) * 100 + '%';
  }
  if ((wayT -= dt) < 0) { wayT = .35; const g = goal(); way = g && g.d > 25 ? route(p, g) : null; } if (way) way[0] = [p.x, p.z]; mt -= dt; if (mt < 0) { mt = .05; minimap(p, p.yaw, [...city.food.filter(f => Math.abs(f.x - p.x) < 150 && Math.abs(f.z - p.z) < 150).map(f => ({x: f.x, z: f.z, col: f.n === 'pos' ? '#4aa8ff' : '#ff9b3d', r: f.n === 'pos' ? 4 : 2.6})), ...marks()], way); }
}
let mt = 0, life, wkey = '';

// ---------------------------------------------------------------- loop
let last = 0, tt = 18, bell = 0;
function trainStep(dt) {
  tt -= dt; if (!train && tt < 0) { train = {x: -760}; tt = 62; }
  if (train) { train.x += 25 * dt; rail.forEach((m, i) => { m.visible = true; m.position.set(train.x - i * 18.2 - (i ? .6 : 0), 0, RAIL_Z); }); bell -= dt; if (Math.abs(p.z - RAIL_Z) < 90 && bell < 0) { bell = .9; snd.sfx.crossing(); if (Math.abs(train.x - p.x) < 210 && !train.h) { train.h = 1; snd.sfx.horn(); } } if (train.x > 950) { train = null; rail.forEach(m => m.visible = false); } }
}
let rail = [];
const wake = [];
function atmosphere(dt) {
  if (mode === 'play') { if (time > rainAt && !amb.want && time < rainEnd) { amb.want = 1; radio('Gerimis, Mas. Aspal licin, ngeremnya jangan mendadak.'); } if (time > rainEnd) amb.want = 0; } else amb.want = 0;
  wake.length = 0; wake.push(p); for (const g of gangs) if (g.d < 45 && g.state !== 'down' && g.state !== 'stop') wake.push({x: g.x, z: g.z, yaw: g.f.yaw, v: g.f.speed}); for (const t of traffic.list) if (t.far < 45) wake.push({x: t.f.x, z: t.f.z, yaw: t.f.yaw, v: t.f.speed});
  for (const [i, g] of gangs.entries()) if (g.d < 60 && g.real) { const s = Math.sin(g.f.yaw), k = Math.cos(g.f.yaw), hard = g.state === 'flee' && g.last - g.f.speed > 9 * dt && g.f.speed > 4; amb.skid('g' + i, g.x - s * .6, g.z - k * .6, 0, hard); if (g.state === 'flee' && Math.random() < dt * 9) life.puff(g.x - s * 1.05, .55, g.z - k * 1.05, .55); g.last = g.f.speed; }
  if (mode === 'play' && p.hp < 38 && !p.down && Math.random() < dt * (14 - p.hp * .25)) life.puff(p.x + Math.sin(p.yaw) * .1, .7, p.z + Math.cos(p.yaw) * .1, 1.1);
  if (p.th > .5 && p.v > 1 && Math.random() < dt * (p.shift ? 30 : 5)) life.puff(p.x - Math.sin(p.yaw) * 1.05 - Math.cos(p.yaw) * .16, .75, p.z - Math.cos(p.yaw) * 1.05 + Math.sin(p.yaw) * .16, .35);
  if (amb.update(dt, cam.position, p, wake, LV[level].q)) snd.sfx.thunder(); hemi.intensity = .66 + 2.6 * amb.flash * (Math.sin(amb.flash * 34) > -.2 ? 1 : .25);
  talkT -= dt; if (talkT < 0) { talkT = .5; talk = Math.min(1, city.food.filter(f => Math.abs(f.x - p.x) < 24 && Math.abs(f.z - p.z) < 24).length / 3 + life.w.filter(w => w.e && w.d < 10).length * .06); }
  if (mode === 'play') snd.ambient(Math.max(0, 1 - Math.hypot(p.x, p.z + 150) / 750), talk, amb.rain, p.squeal || 0);
}
// What drivers must stop for: people crossing, bikes and riders on the tarmac, fleeing klitih.
function hazards() { const o = [...life.obst]; if (mode === 'play' && !p.down) o.push({x: p.x, z: p.z, m: 1, w: .4, box: {x: p.x, z: p.z, yaw: p.yaw, ...BIKE}}); for (const g of gangs) { o.push({x: g.x, z: g.z, m: 1, w: .4, box: g.rig.bodies ? null : g.box}); for (const b of g.rig.wreck) o.push({x: b.x, z: b.z, m: b.hl, w: b.hw, box: b}); if (g.rig.bodies) o.push({x: g.rig.root.position.x, z: g.rig.root.position.z, m: 1, w: .9}); } for (const m of kawan) o.push({x: m.x, z: m.z, m: 1, w: .4, box: m.box}); for (const m of crowd) if (m.visible) o.push({x: m.position.x, z: m.position.z, m: .4, w: .4}); if (hero.bodies) o.push({x: hero.root.position.x, z: hero.root.position.z, m: 1, w: .9}); return o; }
function pedHit(w, m) {
  const v = Math.abs(p.v); p.x += m.nx * m.d; p.z += m.nz * m.d; if (v < 1.6 || outro) { p.v *= .5; return; }
  const s = Math.sin(p.yaw) * Math.sign(p.v), k = Math.cos(p.yaw) * Math.sign(p.v); life.knock(w, s * v * .55, k * v * .55); score = Math.max(0, score - 300); chain = 0; snd.sfx.fall(); radio('Ya ampun, itu warga! Hati-hati, Mas!'); if (v > 8.5) crash(`Nabrak warga! -${rp(300)}`, v * .6); else { p.v *= .35; hurt(9, `Nabrak warga! -${rp(300)}`, 0, v); }
}
function frame(ms) {
  const raw = Math.min(.05, (ms - last) / 1000 || .016); last = ms; smooth += (raw - smooth) * .18; let dt = Math.abs(raw - smooth) > .02 ? raw : smooth; if (window.__dt) dt = window.__dt; const real = dt; if (mode === 'play') { if (stopT > 0) { stopT -= dt; dt *= .06; } else if (slowmo > 0) { slowmo -= dt; dt *= slowmo > .2 ? .32 : .6; } } if (mode === 'pause' || mode === 'load') { if (mode === 'pause') render(); return; }
  U.uTime.value += dt; let bo = false;
  if (mode === 'play') {
    if (!outro) time += dt; let c = readInput(dt); if (outro) c = curtain(real, c); if (mode !== 'play') return; let r = {bo: false, road2: roadAt(p.x, p.z)}; if (p.down) downed(dt); else r = drive(dt, c); if (mode !== 'play') return; fight.update(dt); bo = r.bo; road(r.road2 ? r.road2.name : (PLACES.find(q => Math.hypot(q[1] - p.x, q[2] - p.z) < 95) || [''])[0]); p.hurt = Math.max(0, p.hurt - dt); p.calm = p.hurt ? 0 : (p.calm || 0) + dt; if (p.calm > 4 && !p.down) p.hp = Math.min(100, p.hp + 1.5 * dt); 
    if (!p.down) { const e = fight.pair || gangs.find(g => g.d < 16 && g.state !== 'stop' && g.state !== 'ok'), a = e ? wrap(Math.atan2(e.x - p.x, e.z - p.z) - p.yaw) : p.w * .35; hero.gaze = Math.abs(a) < 2 ? clamp(a, -1.15, 1.15) : 0; hero.pitch = p.pitch; hero.wheelie = p.wh; hero.tuck = clamp(Math.max((Math.abs(p.v) - 6.5) / 7, p.wh * 3.2, Math.abs(p.sus) * 11 + Math.abs(p.susV) * .16), 0, 1 + p.wh) * (fight.pair ? .45 : 1); hero.pose(p.x, p.z, p.yaw + p.drift + Math.atan2(fight.glide, Math.max(6, Math.abs(p.v))), p.lean + fight.tilt, clamp((p.w / Math.max(Math.abs(p.v), 2) + (p.bend || 0)) * 2 - p.drift * .9, -.55, .55), p.v * dt, dt, p.y + p.sus * .5); hero.sag(p.sus); }
    for (const g of gangs) g.update(dt); trail.drop(p); for (const m of kawan) m.update(dt); light(dt); nextCall -= dt; const act = gangs.filter(g => g.state === 'cruise' || g.state === 'flee' || g.naik); if (nextCall < 0 && caught < need && !outro) { call(); nextCall = 16; } else if (!act.length && nextCall > 3) nextCall = 3; roles(dt);
    for (const g of gangs) { if (g.state === 'cruise' && g.age > 105) { g.gone = true; missed++; toast('Terlalu lama. Mereka sudah kabur.', 'bad'); } if ((g.state === 'stop' && (g.giring?.done || g.t > 26 ? g.t > 6 && g.d > 38 : g.d > 90)) || (g.state === 'ok' && g.d > 90) || (g.state === 'flee' && g.d > 330)) { if (g.state === 'flee') toast('Klitihnya lolos dari pandangan', 'bad'); g.gone = true; } } for (const g of gangs) if (g.gone) g.free(); gangs = gangs.filter(g => !g.gone);
    for (const f of city.food) if (f.n === 'pos') { f.wait = Math.max(0, (f.wait || 0) - dt); if (!f.wait && !p.down && fight.uses < 6 && Math.hypot(f.x - p.x, f.z - p.z) < 9) { f.wait = 45; const k = pick(RONDA.filter(k => k !== fight.kind)); fight.take(k); snd.sfx.good(); toast(`Dapat ${ARMS[k].name.toLowerCase()} dari pos ronda`, 'ok'); } }
    if (Math.abs(p.v) < 2.5 && !p.down) for (const f of city.food) if (Math.abs(f.x - p.x) < 6 && Math.abs(f.z - p.z) < 6 && (p.hp < 100 || p.boost < 99)) { p.hp = Math.min(100, p.hp + 16 * dt); p.boost = Math.min(100, p.boost + 30 * dt); if (!p.sip) { p.sip = 5; toast('Ngopi dulu. Tenaga pulih.', 'ok'); } break; } p.sip = Math.max(0, (p.sip || 0) - dt);
    const foe = gangs.filter(g => g.state === 'flee' || g.state === 'cruise').sort((a, b) => a.d - b.d)[0]; heat = foe && foe.state === 'flee' && foe.d < 90 ? 1 : 0; snd.engine(Math.abs(p.v), p.th * (bo ? 1.6 : 1), foe && {d: foe.d, speed: foe.f.speed}, p.rpm); snd.tune(heat);
    camera(dt, bo); hud(dt); if (time >= LEN && !outro) finish(false, 'Sudah jam 04.00 dan target belum tercapai.');
  } else { // attract mode: ride the axis while the camera drifts round
    if (!auto) { auto = new Follower(1.6, (n, e) => { const o = n.out.filter(q => q !== e && q.road.v && q.a.x === 0 && q.b.x === 0); return o[0] || (n.x === 0 ? n.out.find(q => q !== e && !q.road.alley) : pick(n.out.filter(q => q !== e && !q.road.alley))); }); const e = edges.find(q => q.road.name === 'Jl. Malioboro'); auto.start(e, e.a.z > e.b.z ? e.a : e.b, .1); cp.set(0, 30, 0); }
    const s = auto.step(dt, 6.5); p.x = auto.x; p.z = auto.z; p.yaw = auto.yaw; p.v = auto.speed; p.y = p.wh = 0; hero.wheelie = 0; hero.pose(p.x, p.z, p.yaw, clamp(auto.bank * .9, -.4, .4), clamp((auto.w / Math.max(auto.speed, 2) + auto.k) * 2, -.5, .5), s, dt); light(dt); const a = p.yaw + (calm ? .55 : .75 + Math.sin(U.uTime.value * .11) * .5), port = VIEW.h > VIEW.w, D = port ? 7.4 : 4.9; const sh = port ? 0 : 1.5;
    cam.position.set(p.x + Math.sin(a) * D, 1.55, p.z + Math.cos(a) * D); cam.lookAt(p.x + Math.cos(a) * -sh, port ? -.55 : 1.15, p.z - Math.sin(a) * -sh); if (cam.fov !== 44) { cam.fov = fov = 44; cam.updateProjectionMatrix(); } snd.tune(0);
  }
  crowdStep(dt); city.topple(dt, p);
  sparks.update(dt);
  traffic.update(dt, p, train && Math.abs(train.x - p.x) < 400 ? train : null, mode !== 'play', {x: cam.position.x, z: cam.position.z, dx: cd.x, dz: cd.z, R: 150 * LV[level].q + 20}, hazards()); trainStep(dt); life.update(dt, p, traffic.list, mode === 'play' && kawan.length ? [...gangs, ...kawan] : gangs, LV[level].q, mode === 'play' ? pedHit : null, cam.position, crowd); life.flare.material.uniforms.uH.value = innerHeight * res * 1.1; if (film) { const g = film.grade.uniforms; g.uRush.value += ((bo && !calm ? 1 : clamp((Math.abs(p.v) - 13) / 14, 0, .45)) * (calm ? 0 : 1) - g.uRush.value) * Math.min(1, dt * 4); beams(dt); } atmosphere(dt); moon.position.set(p.x + 11, 18, p.z - 9); moon.target.position.set(p.x, 0, p.z);
  render(); adapt(Math.min(.2, real));
}
// Which lamps and headlights light up the damp air, and which lamps throw shadows.
let lampT = 0, lampNear = [];
const WARM = [1, .80, .54], HEADC = [1, .93, .80];
function beams(dt) {
  if ((lampT -= dt) < 0) { lampT = .2; const s = new Map(); for (const l of amb.lamps) if (l[1] > 2.9 && Math.abs(l[0] - cam.position.x) < 95 && Math.abs(l[2] - cam.position.z) < 95) { const k = l[0] + ',' + l[2], o = s.get(k); if (!o || o[1] < l[1]) s.set(k, l); } lampNear = [...s.values()]; }
  const near = (o, q) => lampNear.map(l => [Math.hypot(l[0] - o.x, l[2] - o.z) + (q ? Math.max(0, -((l[0] - o.x) * cd.x + (l[2] - o.z) * cd.z)) * 1.5 : 0), l]).sort((a, b) => a[0] - b[0]).map(q2 => q2[1]);
  film.lamps.aim(near(p), dt); const C = [], beam = (x, y, z, yaw, k, cos = .955, range = 30) => C.push({p: [x, y, z], d: [Math.sin(yaw) * .995, -.10, Math.cos(yaw) * .995], cos, range, rgb: HEADC, k});
  if (!p.down) beam(p.x + Math.sin(p.yaw) * .78, (hero.fit ? .70 : 1.02) + p.y, p.z + Math.cos(p.yaw) * .78, p.yaw, .17);
  const m = [...kawan.map(b => ({x: b.x, z: b.z, yaw: b.yaw, y: 1.02, f: .8, d: b.d})), ...gangs.filter(g => g.d < 60 && g.state !== 'down' && g.state !== 'stop').map(g => ({x: g.x, z: g.z, yaw: g.f.yaw, y: 1.02, f: .8, d: g.d})), ...traffic.list.filter(c => c.far < 60 && c.f.e && c.n !== 'becak').map(c => ({x: c.f.x, z: c.f.z, yaw: c.f.yaw, y: c.n === 'klx' ? 1 : c.n === 'andong' ? 1.3 : .72, f: c.hl * .97, d: c.far, w: /mobil/.test(c.n)}))].sort((a, b) => a.d - b.d).slice(0, phone ? 2 : 6);
  for (const v of m) beam(v.x + Math.sin(v.yaw) * v.f, v.y, v.z + Math.cos(v.yaw) * v.f, v.yaw, v.w ? .12 : .085, v.w ? .92 : .955, 22);
  for (const l of near(cam.position, true)) { if (C.length >= 18) break; const tall = l[1] > 6; C.push({p: [l[0], l[1] - .1, l[2]], d: [0, -1, 0], cos: tall ? .78 : .52, range: tall ? 10.5 : 5.6, rgb: WARM, k: tall ? .20 : .075}); }
  film.setCones(C, 1 + 1.1 * amb.rain);
}
function render() { if (window.__norender) return; cam.updateMatrixWorld(); cam.getWorldDirection(cd); const l = Math.hypot(cd.x, cd.z) || 1; look(cam.position.x, cam.position.z); if (film) film.bend(bend); city.update(cam.position, {x: cd.x / l, z: cd.z / l}); LV[level].b ? film.render() : R.render(scene, cam); }

(async () => {
  const parts = {city: 0}; const total = 13; let done = 0; const bar = (t) => { done++; $('l-bar').style.width = Math.min(100, done / total * 100) + '%'; $('l-text').textContent = t; };
  try {
    await Promise.race([document.fonts.load('40px "Lilita One"').catch(() => 0), new Promise(r => setTimeout(r, 2500))]); bar('Menggelar tikar pos ronda');
    city = new City(scene); setEnv(nightEnv(R)); const label = {mas_jaga: 'Mas Jaga pakai rompi', si_joki: 'Klitih mulai keluar', si_boncenger: 'Gir diikat sabuk', klx_hero: 'Memanaskan motor', klx_klitih: 'Motor tanpa pelat menyala', klx_kid: 'Motor tetangga keluar', senjata: 'Pentungan ronda disiapkan', warga: 'Tetangga siap menemani'};
    for (const k of [1, 2, 3, 4]) for (const n of ['si_joki', 'si_boncenger']) personMat(n, k); for (const k of [0, 1, 2]) personMat('warga', k);
    const crowdNames = [...Array(9).keys()].map(i => 'ped' + i).concat([...Array(4).keys()].map(i => 'rider' + i));
    await Promise.all([loadSurfaces(R, window.__px || (phone ? 512 : 1024)).then(() => bar('Mengecat tembok kota')), city.load('assets/city/city.glb').then(() => bar('Kota Jogja dimuat')), loadMoto().then(ok => loadRigs(Object.keys(label).filter(n => !ok || !n.startsWith('klx')), n => bar(label[n]))), loadRigs(crowdNames).then(() => bar('Warga keluar rumah'))]);
    bar('Menyalakan lampu Malioboro'); await new Promise(r => setTimeout(r, 30)); city.build(); city.fit(); size(); void parts;
    hero = new Rig('klx_hero', ['mas_jaga']); scene.add(hero.root); load(); if (career.motor === 'sport') { bar('Motor sport dipanaskan'); if (await loadSport()) hero.mount('sport'); else career.motor = 'trail'; }
    sparks = new Sparks(scene); for (let i = 0; i < 6; i++) POOL.klx_klitih.push(makeRig('klx_klitih')); POOL.klx_kid.push(makeRig('klx_kid')); { const a = takeRig('klx_klitih'), b = takeRig('klx_kid'); a.root.position.set(0, 0, 4); b.root.position.set(1, 0, 4); try { await R.compileAsync(scene, cam); } catch {} giveRig(a); giveRig(b); }
    solids = solid(city.col, () => traffic.list); fight = new Fight({p, hero, stat, buzz, power: () => 1 + .11 * career.up.sarung, sparks, calm, steer: () => input.steer, gangs: () => gangs, add, drop, wrong, freeze: t => { stopT = calm ? 0 : t; }});
    traffic = new Traffic(scene, city, ['#b9bcbe', '#1a1c20', '#7e1a18', '#1d3558', '#c9c6bc', '#565c62', '#2f4a36', '#8c8f90'].map(c => new T.Color(c)));
    life = new Life(scene, city); amb = new Ambience(scene, city, calm);
    rail = ['lokomotif', 'gerbong', 'gerbong', 'gerbong', 'gerbong', 'gerbong'].map(n => { const m = new T.Mesh(city.types[n].geo, movingMat); m.rotation.y = PI / 2; m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
    const cg = new T.CylinderGeometry(1.55, .03, 10, 24, 1, true).rotateX(PI / 2).translate(0, 0, 5), n = cg.attributes.position, ca = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) ca.fill(Math.max(0, 1 - n.getZ(i) / 10) ** 1.3, i * 3, i * 3 + 3); cg.setAttribute('color', new T.BufferAttribute(ca, 3));
    cone = new T.Mesh(cg, dim(new T.MeshBasicMaterial({color: '#fff0c8', vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, fog: false}))); scene.add(cone); amb.haze.visible = cone.visible = !LV[level].b;
    done = total; bar('Siap'); show('title'); document.body.dataset.ready = 1; R.setAnimationLoop(frame);
  } catch (e) { console.error(e); $('l-text').textContent = 'Kota gagal dimuat. Coba muat ulang halaman ini.'; }
})();

addEventListener('resize', () => { if (city) size(); if (mode === 'pause') drawBig(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'play') pause(); snd.sleep(); } else snd.wake(); });
$('a-pukul').innerHTML = $('wp').querySelector('svg').outerHTML + '<b>Pukul</b>'; $('b-start').onclick = () => { landscape(); prep(); }; $('s-go').onclick = start; onKey('Enter', hurry); onKey('Space', hurry); $('view').addEventListener('pointerdown', hurry); $('cap').addEventListener('pointerdown', hurry); $('b-new').onclick = () => { if ($('b-new').dataset.sure) { wipe(); delete $('b-new').dataset.sure; $('b-new').textContent = 'Mulai dari awal'; titleText(); } else { $('b-new').dataset.sure = 1; $('b-new').textContent = 'Yakin? Uang dan upgrade hilang'; } }; $('s-back').onclick = () => show('title'); $('b-pause').onclick = $('b-resume').onclick = pause; $('b-quit').onclick = () => { clearStage(); if (hero.down) hero.remount(); p.down = 0; fight.reset(); for (const g of gangs) g.free(); gangs = []; dismissMates(); auto = null; show('title'); }; const hitKey = k => () => { if (mode === 'play' && !(outro && outro.t > outro.ride)) fight.strike(k); }; for (const [c, k] of [['KeyJ', false], ['KeyZ', false], ['KeyK', true], ['KeyX', true]]) onKey(c, hitKey(k)); onTap('pukul', hitKey(false)); onTap('tendang', hitKey(true)); onKey('KeyP', pause); onKey('Escape', pause); onKey('KeyM', pause);
const NAMES = {auto: 'otomatis', tajam: 'tajam', ringan: 'ringan'}, gfxLabel = () => { $('b-fx').textContent = 'Gambar: ' + NAMES[gfx]; }; gfxLabel();
$('b-fx').onclick = () => { gfx = PICK[(PICK.indexOf(gfx) + 1) % 3]; try { localStorage.setItem('kejar-klitih-gfx', gfx); } catch {} gfxLabel(); level = first(); ceil = 9; good = 0; res = gfx === 'tajam' ? HI() : Math.min(HI(), phone ? 1.75 : 1.5); size(); render(); };
$('b-mute').onclick = () => { snd.init(); muted = !muted; snd.mute(muted); $('b-mute').textContent = muted ? 'Suara mati' : 'Suara nyala'; $('b-mute').setAttribute('aria-pressed', muted); };
window.__g = {p, get crowd() { return crowd; }, R, scene, get film() { return film; }, get fight() { return fight; }, get hero() { return hero; }, drop, crash, career, skip: () => { career.night++; start(); }, get outro() { return outro; }, finish, prep,  get gangs() { return gangs; }, get kawan() { return kawan; }, get mode() { return mode; }, get city() { return city; }, get life() { return life; }, get traffic() { return traffic; }, get time() { return time; }, get caught() { return caught; }, get score() { return score; }, adapt, get res() { return res; }, set res(v) { res = v; size(); }, set level(v) { level = v; size(); }, get level() { return level; }, info: () => R.info, get amb() { return amb; }, rainNow: () => { rainAt = 0; rainEnd = 1e9; },  input, frame, cam, call, stop: () => R.setAnimationLoop(null), set tt(v) { tt = v; }, get train() { return train; }, render};
