// Kejar Klitih: night-watch motorbike pursuit through a pocket Yogyakarta.
import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {City} from './city.js';
import {cityMat, movingMat, skyDome, loadSurfaces, nightEnv, personMat, U} from './materials.js';
import {Life} from './life.js';
import {edges, nodes, other, roadAt, RAIL_Z, PLACES} from './plan.js';
import {loadRigs, posed, Rig, Follower, Traffic, wrap} from './rigs.js';
import * as snd from './audio.js';
import {$, minimap, bigmap, radio, toast, road, input, readInput, onKey} from './ui.js';

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pick = a => a[Math.floor(Math.random() * a.length)];
const R = new T.WebGLRenderer({canvas: $('view'), antialias: true, powerPreference: 'high-performance'});
R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.enabled = true;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(62, 1, .4, 2600);
scene.fog = new T.FogExp2('#08090c', .0040);
scene.add(new T.HemisphereLight('#7c869c', '#2c2823', .66), skyDome());
const moon = new T.DirectionalLight('#9fb0d0', .38); moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024); Object.assign(moon.shadow.camera, {left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60}); moon.shadow.bias = -.0006; moon.shadow.normalBias = .03; scene.add(moon, moon.target);
const head = new T.SpotLight('#fff0d8', 210, 58, .50, .85, 1.5), torch = new T.SpotLight('#f4f6ff', 0, 60, .17, .6, 1.35); scene.add(head, head.target, torch, torch.target);

// ------------------------------------------------------------- quality
let level = matchMedia('(pointer:coarse)').matches ? 1 : 2, comp, bloom, city;
const LV = [{pr: .62, b: 0, q: .45, s: 0}, {pr: 1, b: 0, q: .68, s: 0}, {pr: 1.5, b: 1, q: 1, s: 1}];
function size() {
  const w = innerWidth, h = innerHeight, L = LV[level]; R.setPixelRatio(Math.min(devicePixelRatio || 1, L.pr)); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  moon.castShadow = !!L.s;
  if (L.b) { if (!comp) { comp = new EffectComposer(R); comp.addPass(new RenderPass(scene, cam)); bloom = new UnrealBloomPass(new T.Vector2(w / 2, h / 2), .30, .6, .82); comp.addPass(bloom); comp.addPass(new OutputPass()); } comp.setPixelRatio(R.getPixelRatio()); comp.setSize(w, h); }
  if (city) { city.q = L.q; city.last.x = 1e9; }
}
let acc = 0, frames = 0, grace = 3;
function adapt(dt) { if (grace > 0) { grace -= dt; return; } acc += dt; frames++; if (acc > 2.5) { const f = frames / acc; if (f < 34 && level > 0 && !window.__fixed) { level--; size(); grace = 2; } acc = frames = 0; } }

// --------------------------------------------------------------- world
const p = {x: 3, z: -60, yaw: 0, v: 0, lean: 0, hp: 100, boost: 100, kt: 0, hurt: 0, slip: 0, y: 0, shake: 0, air: 0};
let hero, traffic, mode = 'load', gangs = [], crowd = [], night = 1, time = 0, caught = 0, need = 2, score = 0, nextCall = 0, best = 0, cleared = 0, missed = 0, heat = 0, chain = 0, ring, cone, train, auto;
try { best = +localStorage.getItem('kejar-klitih-best') || 0; } catch {}
const LEN = 390; // seconds of play for 23.00 to 04.00

const WARGA = ['"Matur nuwun, Mas!"', '"Mantap, Mas Jaga!"', '"Aman, tak jaga sini."', '"Pak RT sudah ditelepon."'];
const CALLS = ['Ada rombongan motor bawa gir di {r}. Tolong dicek, Mas.', 'Warga {r} lapor knalpot brong mondar-mandir.', 'Motor tanpa pelat muter-muter di {r}. Hati-hati.', 'Lapor, boncengan mencurigakan arah {r}.'];

class Gang { // a two-up scooter, or a harmless kid riding home
  constructor(e, from, real) {
    this.real = real; this.rig = new Rig(real ? 'klx_klitih' : 'klx_kid', real ? ['si_joki', 'si_boncenger'] : ['si_joki']); scene.add(this.rig.root);
    this.f = new Follower(1.6, (n, q) => this.route(n, q)); this.f.start(e, from, .5); this.state = 'cruise'; this.lock = 0; this.id = 0; this.swing = -4; this.slow = 0; this.t = 0; this.wob = 0; this.lean = 0; this.hit = false; this.age = 0; this.d = Math.hypot(this.f.x - p.x, this.f.z - p.z);
  }
  route(n, q) {
    const o = n.out.filter(e => e !== q); if (!o.length) return q;
    if (this.state !== 'flee') { const m = o.filter(e => !e.road.alley); return pick(m.length ? m : o); }
    let b = o[0], bs = -1e9; const ax = n.x - p.x, az = n.z - p.z, al = Math.hypot(ax, az) || 1;
    for (const e of o) { const t = other(e, n), s = Math.hypot(t.x - p.x, t.z - p.z) * .22 + ((t.x - n.x) * ax + (t.z - n.z) * az) / al / e.len * 34 + Math.random() * 46 + (e.road.alley ? 10 : 0) - (Math.abs(t.x) > 600 || t.z < -980 || t.z > 940 ? 26 : 0); if (s > bs) { bs = s; b = e; } }
    return b;
  }
  get x() { return this.f.x; } get z() { return this.f.z; }
  update(dt) {
    const f = this.f, d = this.d = Math.hypot(f.x - p.x, f.z - p.z); this.age += dt; this.slow = Math.max(0, this.slow - dt); this.wob = Math.max(0, this.wob - dt * 1.6);
    if (this.state === 'cruise' && this.real && (d < 26 || this.id >= 1)) this.reveal();
    if (this.state === 'cruise' && !this.real && this.id >= 1) { this.state = 'ok'; toast('Cuma bocah pulang futsal. Santai.', 'ok'); score += 50; snd.sfx.good(); }
    let v = {cruise: 6, ok: 5.8, flee: (10.4 + Math.min(4.2, night * .6)) * (d > 85 ? .66 : d > 42 ? .84 : d < 9 ? 1.05 : 1) * (this.slow ? .52 : 1) * (1 - this.lock * .24), stop: 0}[this.state];
    if (train && Math.abs(f.z - RAIL_Z) < 20 && Math.abs(f.z - RAIL_Z) > 5 && (RAIL_Z - f.z) * Math.cos(f.yaw) > 0 && Math.abs(train.x - f.x) < 95) v = 0;
    const s = f.step(dt, v, this.state === 'stop' ? 6 : 9);
    this.lean += ((f.turn || 0) * f.speed * .030 - this.lean) * Math.min(1, dt * 7);
    this.rig.pose(f.x, f.z, f.yaw, clamp(this.lean, -.55, .55) + Math.sin(this.age * 13) * .16 * this.wob, clamp((f.turn || 0) * .25, -.4, .4), s, dt);
    if (this.state === 'flee') this.fight(dt, d); if (this.state === 'stop') this.t += dt;
  }
  reveal() { this.state = 'flee'; this.f.off = 1.2; toast('Itu klitihnya! Kejar!', 'bad'); snd.sfx.radio(); chain = 0; }
  fight(dt, d) { // the pillion swings when you sit on their right or right behind them
    this.swing += dt; const dx = p.x - this.x, dz = p.z - this.z, y = this.f.yaw, ahead = dx * Math.sin(y) + dz * Math.cos(y), side = dx * Math.cos(y) - dz * Math.sin(y);
    const near = d < 4.4 && ahead < 1.4 && side < 1.5;
    if (this.swing > (3.4 - Math.min(1.4, night * .2)) && near) { this.swing = -1.05; this.hit = false; this.rig.swing(true); snd.sfx.whoosh(); }
    if (this.swing < 0) {
      if (!this.hit && this.swing > -.52) { this.hit = true; if (d < 3.3 && ahead < 1.5 && side < 1.7) { hurt(15 + night, 'Kena gir!'); snd.sfx.clang(); p.v *= .72; p.slip = .5; } else { score += 15; } }
      if (this.swing + dt >= 0) this.rig.swing(false);
    }
  }
  free() { scene.remove(this.rig.root); }
}
function hurt(n, why) { if (p.hurt > 0 && n < 30) return; p.hp -= n; p.hurt = .9; p.shake = calm ? 0 : Math.min(1, n / 22); if (why) toast(why, 'bad'); chain = 0; if (p.hp <= 0) end(false, 'Mas Jaga tumbang. Istirahat dulu, besok ronda lagi.'); }

function call() {
  let e, k = 0, n; do { e = pick(edges); n = Math.random() < .5 ? e.a : e.b; const d = Math.hypot((e.a.x + e.b.x) / 2 - p.x, (e.a.z + e.b.z) / 2 - p.z); if (!e.road.alley && e.len > 50 && d > 90 && d < 220) break; } while (++k < 300);
  const real = night === 1 && !gangs.length && !caught ? true : Math.random() > .26; const g = new Gang(e, n, real); gangs.push(g);
  radio(pick(CALLS).replace('{r}', e.road.name)); snd.sfx.radio(); toast('Panggilan baru: ' + e.road.name);
}
function arrest(g) {
  g.state = 'stop'; g.rig.swing(false); caught++; chain++; const pts = 200 + Math.round(p.hp) + chain * 50; score += pts; toast(`Diamankan! +${pts}`, 'ok'); radio(pick(WARGA), 'Warga ' + (roadAt(g.x, g.z)?.name || '')); snd.sfx.good(); snd.sfx.kentong();
  for (let i = 0; i < 6; i++) { const n = 'ped' + (i * 2 + caught) % 7, m = new T.Mesh(posed(n, 'stand'), personMat(n)), a = i * 1.05 + .4; m.castShadow = m.receiveShadow = true; m.position.set(g.x, 0, g.z); m.userData = {g, a, t: 0}; scene.add(m); crowd.push(m); }
  if (caught >= need) setTimeout(() => mode === 'play' && end(true), 2600);
}
function kentong() {
  if (mode !== 'play' || p.kt > 0) return; p.kt = 20; snd.sfx.kentong(); let n = 0; for (const g of gangs) if (g.state === 'flee' && g.d < 75) { g.slow = 4; g.wob = 1; n++; }
  ring.visible = true; ring.userData.t = 0; ring.position.set(p.x, .2, p.z); toast(n ? 'Warga keluar! Klitihnya melambat.' : 'Thok thok thok! Tidak ada klitih di dekat sini.', n ? 'ok' : '');
}

// -------------------------------------------------------------- flow
function reset() { for (const g of gangs) g.free(); gangs = []; for (const m of crowd) scene.remove(m); crowd = []; Object.assign(p, {x: -2.6, z: -14, yaw: PI, v: 0, hp: 100, boost: 100, kt: 0, hurt: 0, slip: 0, lean: 0}); time = 0; caught = 0; missed = 0; need = Math.min(8, 1 + night); nextCall = 2.2; chain = 0; auto = null; traffic.update(.016, p, null, true); }
function start() { snd.init(); snd.resync(); reset(); show('play'); toast(`Malam ke-${night}: amankan ${need} motor`); radio('Selamat bertugas, Mas. HT jangan dimatikan.'); }
function end(win, why) {
  if (mode !== 'play') return; const bonus = win ? Math.round((LEN - time) * 2) : 0; score += bonus; cleared = win ? night : cleared; if (score > best) { best = score; try { localStorage.setItem('kejar-klitih-best', best); } catch {} }
  $('r-title').textContent = win ? `Malam ke-${night} aman` : 'Ronda selesai lebih cepat'; $('r-why').textContent = win ? 'Warga bisa tidur nyenyak. Kopi joss sudah menunggu di angkringan.' : why;
  $('r-list').innerHTML = [['Diamankan', `${caught} dari ${need}`], ['Bonus waktu', bonus], ['Nilai', score], ['Terbaik', best]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  $('r-next').textContent = win ? `Lanjut malam ke-${night + 1}` : 'Coba lagi'; $('r-next').onclick = () => { if (win) night++; else score = 0; start(); }; snd.quiet(); win ? snd.sfx.good() : snd.sfx.bad(); show('result');
}
function show(m) { mode = m; document.body.dataset.mode = m; for (const id of ['title', 'pause', 'result']) $(id).hidden = id !== m; $('hud').hidden = m !== 'play'; if (m === 'pause') { snd.quiet(); drawBig(); } ({title: $('b-start'), pause: $('b-resume'), result: $('r-next')})[m]?.focus({preventScroll: true}); }
const marks = () => gangs.filter(g => g.state !== 'ok').map(g => ({x: g.x, z: g.z, key: g.state !== 'stop', col: g.state === 'cruise' ? '#ffd23f' : g.state === 'stop' ? '#c6e32b' : '#ff4b3a', r: 6}));
function drawBig() { bigmap(p, p.yaw, marks()); }
const pause = () => { if (mode === 'play') show('pause'); else if (mode === 'pause') { snd.resync(); show('play'); } };

// ------------------------------------------------------------- physics
function drive(dt, c) {
  const road2 = roadAt(p.x, p.z), off = !road2; const bo = c.boost && p.boost > 1 && p.v > 4; if (bo) p.boost = Math.max(0, p.boost - 26 * dt); else p.boost = Math.min(100, p.boost + 6.5 * dt);
  const top = (bo ? 21.5 : 15.5) * (off ? .72 : 1), a = c.gas * (bo ? 10.5 : 6.2) * Math.max(0, 1 - p.v / top); p.v += a * dt; if (p.v > top) p.v -= (p.v - top) * 1.6 * dt;
  if (c.brake) p.v = p.v > .3 ? Math.max(0, p.v - 16 * dt) : Math.max(-3, p.v - 5 * dt); else if (!c.gas) p.v -= Math.sign(p.v) * Math.min(Math.abs(p.v), 2.2 * dt);
  const V = Math.abs(p.v), grip = 1 / (1 + V * .047), low = clamp(V / 3.5, 0, 1); p.slip = Math.max(0, p.slip - dt);
  const w = c.steer * 2.75 * grip * low * (c.brake && V > 8 ? 1.45 : 1) * Math.sign(p.v || 1) + (p.slip ? Math.sin(performance.now() / 45) * .9 * p.slip : 0);
  p.yaw = wrap(p.yaw + w * dt); p.lean += (clamp(w * V * .034, -.62, .62) - p.lean) * Math.min(1, dt * 8);
  p.x += Math.sin(p.yaw) * p.v * dt; p.z += Math.cos(p.yaw) * p.v * dt;
  const q = city.col.resolve(p, .6), m = Math.hypot(q.x, q.z);
  if (m > 1e-4) {
    const nx = q.x / m, nz = q.z / m, into = -(Math.sin(p.yaw) * nx + Math.cos(p.yaw) * nz) * Math.sign(p.v);
    if (into > 0) { const imp = into * V; if (imp > 8) { hurt((imp - 5.5) * 1.1, 'Nabrak!'); snd.sfx.crash(clamp(imp / 22, .3, 1)); } p.v *= 1 - Math.min(.92, into * into * 1.1 + .03); const tx = -nz, tz = nx, s = Math.sign(Math.sin(p.yaw) * tx + Math.cos(p.yaw) * tz) || 1; p.yaw = wrap(p.yaw + clamp(wrap(Math.atan2(tx * s, tz * s) - p.yaw), -1, 1) * Math.min(1, dt * 7)); }
  }
  // other vehicles
  const bump = (x, z, yaw, hw, hl, v, g) => {
    const dx = p.x - x, dz = p.z - z, s = Math.sin(yaw), k = Math.cos(yaw), f = dx * s + dz * k, l = dx * k - dz * s, a2 = hl + .75 - Math.abs(f), b2 = hw + .42 - Math.abs(l); if (a2 <= 0 || b2 <= 0) return false;
    let px = 0, pz = 0; if (b2 < a2) { const t = b2 * Math.sign(l || 1); px = k * t; pz = -s * t; } else { const t = a2 * Math.sign(f || 1); px = s * t; pz = k * t; } p.x += px; p.z += pz;
    const rel = Math.hypot(Math.sin(p.yaw) * p.v - s * v, Math.cos(p.yaw) * p.v - k * v);
    if (g) { if (g.wob < .3 && rel > 1.2) { g.lock = Math.min(1, g.lock + .10); g.wob = 1; snd.sfx.crash(.4); p.shake = calm ? 0 : .25; } p.v *= .96; } else { if (rel > 5 && p.hurt <= 0) { hurt(rel * .7, 'Awas, kendaraan warga!'); snd.sfx.crash(.7); snd.sfx.klakson(); } p.v *= b2 < a2 ? .985 : rel > 3 ? .55 : .9; if (a2 <= b2) { const sl = (l >= 0 ? 1 : -1) * 2.2 * dt; p.x += k * sl; p.z -= s * sl; } } return true; // nose-on: slide off to one side
  };
  for (const t of traffic.list) if (t.far < 9) bump(t.f.x, t.f.z, t.f.yaw, t.hw, t.hl, t.f.speed);
  for (const g of gangs) if (g.d < 5) bump(g.x, g.z, g.f.yaw, .42, 1.05, g.f.speed, g.state === 'flee' ? g : null);
  if (train && Math.abs(p.z - RAIL_Z) < 2.3 && p.x < train.x + 9 && p.x > train.x - 104) { p.z = RAIL_Z + Math.sign(p.z - RAIL_Z || 1) * 2.7; if (p.hurt <= 0) { hurt(38, 'Kesrempet kereta!'); snd.sfx.crash(1); } p.v = 0; }
  p.y += ((city.onCurb(p.x, p.z) ? .15 : 0) - p.y) * Math.min(1, dt * 14); return {road2, bo, w};
}
City.prototype.onCurb = function (x, z) { const r = roadAt(x, z); if (!r) return false; const d = Math.abs((r.v ? x : z) - r.c); return d > r.w / 2 && !r.alley && !nodes.some(n => Math.abs(n.x - x) < n.hw && Math.abs(n.z - z) < n.hh + 9 && Math.abs(n.z - z) < n.hh) ; };

// torch: finds the nearest rider ahead, fills the "sorot" meter
let aim = 0, target = null;
function light(dt) {
  target = null; let bd = 34; for (const g of gangs) { if (g.state === 'stop' || g.state === 'ok') continue; const a = wrap(Math.atan2(g.x - p.x, g.z - p.z) - p.yaw); if (Math.abs(a) < (g.d < 6 ? 2.0 : .75) && g.d < bd) { bd = g.d; target = g; } }
  for (const g of gangs) {
    if (g === target) { if (g.state === 'cruise') g.id += dt * (g.d < 22 ? 1.5 : .8); else if (g.d < 21) { const k = g.d < 4.5 ? .21 : g.d < 9 ? .145 : g.d < 14 ? .08 : .035; g.lock = Math.min(1, g.lock + k * dt); if (g.lock >= 1) arrest(g); } }
    else if (g.state === 'flee') g.lock = Math.max(0, g.lock - .045 * dt);
  }
  aim += ((target ? wrap(Math.atan2(target.x - p.x, target.z - p.z) - p.yaw) : 0) - aim) * Math.min(1, dt * 9);
  const y = p.yaw + aim, ox = p.x + Math.sin(p.yaw) * .46 + Math.cos(p.yaw) * .40, oz = p.z + Math.cos(p.yaw) * .46 - Math.sin(p.yaw) * .40, L = target ? target.d : 15;
  torch.position.set(ox, 1.30 + p.y, oz); torch.target.position.set(p.x + Math.sin(y) * L, target ? 1.15 : .1, p.z + Math.cos(y) * L); torch.intensity = target ? 22 + Math.min(L, 24) * 12 : 190;
  cone.position.copy(torch.position); cone.lookAt(torch.target.position); cone.scale.set(1, 1, Math.min(L, 20) / 10); cone.material.opacity = target ? .05 : .018;
  head.position.set(p.x + Math.sin(p.yaw) * .75, .97 + p.y, p.z + Math.cos(p.yaw) * .75); head.target.position.set(p.x + Math.sin(p.yaw) * 14, -.4, p.z + Math.cos(p.yaw) * 14);
}

const cp = new T.Vector3(0, 30, 0), cl = new T.Vector3(), cd = new T.Vector3(), v3 = new T.Vector3(); let camYaw = 0, fov = 62;
function camera(dt, bo) {
  const port = innerHeight > innerWidth, V = Math.abs(p.v); camYaw = wrap(camYaw + wrap(p.yaw - camYaw) * Math.min(1, dt * 5.2)); let D = (port ? 5.4 : 4.7) + V * .045, H = 2.45 + V * .012; const sh = port ? .25 : .62;
  let k = 1; for (let i = 3; i <= 10; i++) { const f = i / 10, x = p.x - Math.sin(camYaw) * D * f, z = p.z - Math.cos(camYaw) * D * f; if (city.col.hits(x - .5, z - .5, x + .5, z + .5, o => !o.r && /gedung|tembok|regol|plengkung|mal|spbu/.test(o.tag))) { k = Math.max(.32, f - .12); break; } }
  D *= k; H += (1 - k) * 1.3; v3.set(p.x - Math.sin(camYaw) * D - Math.cos(camYaw) * sh * k, H + p.y, p.z - Math.cos(camYaw) * D + Math.sin(camYaw) * sh * k); cp.lerp(v3, Math.min(1, dt * 14)); p.shake = Math.max(0, p.shake - dt * 2.4);
  cam.position.copy(cp); if (p.shake) { cam.position.x += (Math.random() - .5) * p.shake * .35; cam.position.y += (Math.random() - .5) * p.shake * .3; }
  cl.set(p.x + Math.sin(p.yaw) * 5.5, 1.35 + p.y, p.z + Math.cos(p.yaw) * 5.5); cam.lookAt(cl); cam.rotateZ(p.lean * .16); const F = (port ? 70 : 58) + V * .45 + (bo ? 6 : 0); fov += (F - fov) * Math.min(1, dt * 4); if (Math.abs(cam.fov - fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); }
}

const tag = $('tag');
function hud(dt) {
  const m = Math.floor(time / LEN * 300), t = 23 * 60 + m; $('clock').textContent = `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; $('score').textContent = 'Rp' + String(score).padStart(8, '0');
  const st = '★'.repeat(caught) + '☆'.repeat(Math.max(0, need - caught)); if ($('stars').dataset.v !== st) { $('stars').dataset.v = st; $('stars').innerHTML = [...st].map(c => `<i class="${c === '★' ? 'on' : ''}">★</i>`).join(''); $('stars').setAttribute('aria-label', `${caught} dari ${need} diamankan`); }
  $('kmh').textContent = Math.round(Math.abs(p.v) * 3.6); $('hp').style.width = Math.max(0, p.hp) + '%'; $('bo').style.width = p.boost + '%'; $('kt').style.setProperty('--k', 1 - p.kt / 20); $('kt').classList.toggle('ready', p.kt <= 0);
  $('hurt').style.opacity = clamp(p.hurt, 0, .8);
  const g = target || gangs.filter(q => q.state === 'flee' || q.state === 'cruise').sort((a, b) => a.d - b.d)[0]; tag.hidden = !g;
  if (g) {
    v3.set(g.x, 2.25, g.z).project(cam); const beh = v3.z > 1, W = innerWidth, H = innerHeight; let x = (v3.x * .5 + .5) * W, y = (-v3.y * .5 + .5) * H; if (beh) { x = W - x; y = H; } const out = beh || x < 40 || x > W - 40 || y < 70 || y > H - 120; x = clamp(x, 72, W - 72); y = clamp(y, input.touch ? 190 : 110, H - (input.touch ? 260 : 150));
    tag.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; tag.className = (g.state === 'flee' ? 'foe' : 'maybe') + (out ? ' out' : '') + (g.swing < 0 && g.d < 8 ? ' danger' : ''); $('t-d').textContent = g.swing < 0 && g.d < 8 ? 'Awas gir!' : g.state === 'cruise' ? `Cek? ${Math.round(g.d)} m` : `${Math.round(g.d)} m`; $('t-b').style.width = (g.state === 'cruise' ? Math.min(1, g.id) : g.lock) * 100 + '%';
  }
  mt -= dt; if (mt < 0) { mt = .05; minimap(p, p.yaw, [...city.food.filter(f => Math.abs(f.x - p.x) < 150 && Math.abs(f.z - p.z) < 150).map(f => ({x: f.x, z: f.z, col: '#ff9b3d', r: 2.6})), ...marks()]); }
}
let mt = 0, life;

// ---------------------------------------------------------------- loop
let last = 0, tt = 18, bell = 0;
function trainStep(dt) {
  tt -= dt; if (!train && tt < 0) { train = {x: -760}; tt = 62; }
  if (train) { train.x += 25 * dt; rail.forEach((m, i) => { m.visible = true; m.position.set(train.x - i * 18.2 - (i ? .6 : 0), 0, RAIL_Z); }); bell -= dt; if (Math.abs(p.z - RAIL_Z) < 90 && bell < 0) { bell = .9; snd.sfx.crossing(); if (Math.abs(train.x - p.x) < 210 && !train.h) { train.h = 1; snd.sfx.horn(); } } if (train.x > 880) { train = null; rail.forEach(m => m.visible = false); } }
}
let rail = [];
function frame(ms) {
  let dt = Math.min(.05, (ms - last) / 1000 || .016); last = ms; if (window.__dt) dt = window.__dt; if (mode === 'pause' || mode === 'load') { if (mode === 'pause') render(); return; }
  U.uTime.value += dt; let bo = false;
  if (mode === 'play') {
    time += dt; const c = readInput(dt), r = drive(dt, c); bo = r.bo; road(r.road2 ? r.road2.name : (PLACES.find(q => Math.hypot(q[1] - p.x, q[2] - p.z) < 95) || [''])[0]); p.hurt = Math.max(0, p.hurt - dt); p.calm = p.hurt ? 0 : (p.calm || 0) + dt; if (p.calm > 4) p.hp = Math.min(100, p.hp + 1.5 * dt); p.kt = Math.max(0, p.kt - dt);
    hero.pose(p.x, p.z, p.yaw, p.lean, clamp(c.steer * .5 / (1 + Math.abs(p.v) * .12), -.4, .4), p.v * dt, dt, p.y);
    for (const g of gangs) g.update(dt); light(dt); nextCall -= dt; const act = gangs.filter(g => g.state === 'cruise' || g.state === 'flee'); if (nextCall < 0 && act.length < Math.min(3, 1 + Math.floor(night / 2)) && caught + act.length < need + 1) { call(); nextCall = 16; } else if (!act.length && nextCall > 3) nextCall = 3;
    for (const g of gangs) { if (g.state === 'cruise' && g.age > 105) { g.gone = true; missed++; toast('Terlalu lama. Mereka sudah kabur.', 'bad'); } if ((g.state === 'stop' && g.t > 9 && g.d > 30) || (g.state === 'ok' && g.d > 90) || (g.state === 'flee' && g.d > 330)) { if (g.state === 'flee') toast('Klitihnya lolos dari pandangan', 'bad'); g.gone = true; } } for (const g of gangs) if (g.gone) g.free(); gangs = gangs.filter(g => !g.gone);
    if (Math.abs(p.v) < 2.5) for (const f of city.food) if (Math.abs(f.x - p.x) < 6 && Math.abs(f.z - p.z) < 6 && (p.hp < 100 || p.boost < 99)) { p.hp = Math.min(100, p.hp + 16 * dt); p.boost = Math.min(100, p.boost + 30 * dt); if (!p.sip) { p.sip = 5; toast('Ngopi dulu. Tenaga pulih.', 'ok'); } break; } p.sip = Math.max(0, (p.sip || 0) - dt);
    const foe = gangs.filter(g => g.state === 'flee' || g.state === 'cruise').sort((a, b) => a.d - b.d)[0]; heat = foe && foe.state === 'flee' && foe.d < 90 ? 1 : 0; snd.engine(Math.abs(p.v), c.gas * (bo ? 1.6 : 1), foe && {d: foe.d, speed: foe.f.speed}); snd.tune(heat);
    camera(dt, bo); hud(dt); if (time >= LEN && mode === 'play') end(caught >= need, 'Sudah jam 04.00 dan target belum tercapai.');
  } else { // attract mode: ride the axis while the camera drifts round
    if (!auto) { auto = new Follower(1.6, (n, e) => { const o = n.out.filter(q => q !== e && q.road.v && q.a.x === 0 && q.b.x === 0); return o[0] || (n.x === 0 ? n.out.find(q => q !== e && !q.road.alley) : pick(n.out.filter(q => q !== e && !q.road.alley))); }); const e = edges.find(q => q.road.name === 'Jl. Malioboro'); auto.start(e, e.a.z > e.b.z ? e.a : e.b, .1); cp.set(0, 30, 0); }
    const s = auto.step(dt, 6.5); p.x = auto.x; p.z = auto.z; p.yaw = auto.yaw; p.v = auto.speed; p.y = 0; hero.pose(p.x, p.z, p.yaw, clamp((auto.turn || 0) * .25, -.3, .3), 0, s, dt); light(dt); const a = p.yaw + (calm ? .55 : .75 + Math.sin(U.uTime.value * .11) * .5), port = innerHeight > innerWidth, D = port ? 7.4 : 4.9; const sh = port ? 0 : 1.5;
    cam.position.set(p.x + Math.sin(a) * D, 1.55, p.z + Math.cos(a) * D); cam.lookAt(p.x + Math.cos(a) * -sh, port ? -.55 : 1.15, p.z - Math.sin(a) * -sh); if (cam.fov !== 44) { cam.fov = fov = 44; cam.updateProjectionMatrix(); } snd.tune(0);
  }
  for (const m of crowd) { const u = m.userData; u.t += dt; const r = Math.max(2.3, 9 - u.t * 4), x = u.g.x + Math.sin(u.a) * r, z = u.g.z + Math.cos(u.a) * r; m.position.set(x, Math.abs(Math.sin(u.t * 9 + u.a)) * (u.t < 1.7 ? .05 : 0), z); m.rotation.y = u.a; } crowd = crowd.filter(m => { if (m.userData.g.gone) { scene.remove(m); return false; } return true; });
  if (ring.visible) { ring.userData.t += dt; const k = ring.userData.t; ring.scale.setScalar(1 + k * 62); ring.material.opacity = Math.max(0, .55 - k * .5); if (k > 1.1) ring.visible = false; }
  traffic.update(dt, p, train && Math.abs(train.x - p.x) < 400 ? train : null, mode !== 'play', {x: cam.position.x, z: cam.position.z, dx: cd.x, dz: cd.z, R: 150 * LV[level].q + 20}); trainStep(dt); life.update(dt, p, traffic.list, gangs, LV[level].q); moon.position.set(p.x + 11, 18, p.z - 9); moon.target.position.set(p.x, 0, p.z);
  render(); adapt(Math.min(.2, dt));
}
function render() { if (window.__norender) return; cam.updateMatrixWorld(); cam.getWorldDirection(cd); const l = Math.hypot(cd.x, cd.z) || 1; city.update(cam.position, {x: cd.x / l, z: cd.z / l}); LV[level].b ? comp.render() : R.render(scene, cam); }

(async () => {
  const parts = {city: 0}; const total = 12; let done = 0; const bar = (t) => { done++; $('l-bar').style.width = Math.min(100, done / total * 100) + '%'; $('l-text').textContent = t; };
  try {
    await Promise.race([document.fonts.load('40px "Lilita One"').catch(() => 0), new Promise(r => setTimeout(r, 2500))]); bar('Menggelar tikar pos ronda');
    city = new City(scene); scene.environment = nightEnv(R); const label = {mas_jaga: 'Mas Jaga pakai rompi', si_joki: 'Klitih mulai keluar', si_boncenger: 'Gir diikat sabuk', klx_hero: 'Memanaskan KLX', klx_klitih: 'KLX tanpa pelat menyala', klx_kid: 'KLX tetangga keluar'};
    const crowdNames = [...Array(9).keys()].map(i => 'ped' + i).concat([...Array(4).keys()].map(i => 'rider' + i));
    await Promise.all([loadSurfaces(matchMedia('(pointer:coarse)').matches ? 512 : 1024).then(() => bar('Mengecat tembok kota')), city.load('assets/city/city.glb').then(() => bar('Kota Jogja dimuat')), loadRigs(Object.keys(label), n => bar(label[n])), loadRigs(crowdNames).then(() => bar('Warga keluar rumah'))]);
    bar('Menyalakan lampu Malioboro'); await new Promise(r => setTimeout(r, 30)); city.build(); size(); void parts;
    hero = new Rig('klx_hero', ['mas_jaga']); scene.add(hero.root);
    traffic = new Traffic(scene, city, ['#b9bcbe', '#1a1c20', '#7e1a18', '#1d3558', '#c9c6bc', '#565c62', '#2f4a36', '#8c8f90'].map(c => new T.Color(c)));
    life = new Life(scene, city);
    rail = ['lokomotif', 'gerbong', 'gerbong', 'gerbong', 'gerbong', 'gerbong'].map(n => { const m = new T.Mesh(city.types[n].geo, movingMat); m.rotation.y = PI / 2; m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
    ring = new T.Mesh(new T.RingGeometry(.93, 1, 64).rotateX(-PI / 2), new T.MeshBasicMaterial({color: '#c6e32b', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending})); ring.visible = false; scene.add(ring);
    const cg = new T.CylinderGeometry(1.55, .03, 10, 24, 1, true).rotateX(PI / 2).translate(0, 0, 5), n = cg.attributes.position, ca = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) ca.fill(Math.max(0, 1 - n.getZ(i) / 10) ** 1.3, i * 3, i * 3 + 3); cg.setAttribute('color', new T.BufferAttribute(ca, 3));
    cone = new T.Mesh(cg, new T.MeshBasicMaterial({color: '#fff0c8', vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false})); scene.add(cone);
    $('best').textContent = best ? `Nilai terbaik ${best}` : ''; done = total; bar('Siap'); show('title'); document.body.dataset.ready = 1; R.setAnimationLoop(frame);
  } catch (e) { console.error(e); $('l-text').textContent = 'Kota gagal dimuat. Coba muat ulang halaman ini.'; }
})();

addEventListener('resize', () => { if (city) size(); if (mode === 'pause') drawBig(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(); });
$('b-start').onclick = () => { night = 1; score = 0; start(); }; $('b-pause').onclick = $('b-resume').onclick = pause; $('b-quit').onclick = () => { for (const g of gangs) g.free(); gangs = []; auto = null; show('title'); }; $('kt').onclick = kentong; onKey('KeyE', kentong); onKey('KeyP', pause); onKey('Escape', pause); onKey('KeyM', pause);
let muted = false; $('b-mute').onclick = () => { snd.init(); muted = !muted; snd.mute(muted); $('b-mute').textContent = muted ? 'Suara mati' : 'Suara nyala'; $('b-mute').setAttribute('aria-pressed', muted); };
window.__g = {p, get gangs() { return gangs; }, get mode() { return mode; }, get city() { return city; }, get life() { return life; }, get traffic() { return traffic; }, get time() { return time; }, get caught() { return caught; }, get score() { return score; }, set level(v) { level = v; size(); }, get level() { return level; }, info: () => R.info, input, frame, cam, call, stop: () => R.setAnimationLoop(null), set tt(v) { tt = v; }, get train() { return train; }, render};
