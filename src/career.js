// What lasts between nights: money, bike parts, which rivals ride out.
import * as T from 'three';
import {personMat, motoMat, COMBO} from './materials.js';
export const PARTS = [
  {id: 'mesin', name: 'Mesin bore up', d: 'Tarikan dan kecepatan puncak'}, {id: 'rem', name: 'Kampas rem', d: 'Berhenti lebih pendek'}, {id: 'ban', name: 'Ban trail', d: 'Lebih lengket, juga saat hujan'},
  {id: 'jaket', name: 'Jaket pelindung', d: 'Pukulan dan benturan lebih ringan'}, {id: 'sarung', name: 'Sarung tangan', d: 'Pukulan dan tendangan lebih keras'},
];
export const COST = [800, 1800, 3600], MODAL = 800; // MODAL: what the neighbourhood chips in for the first night
// Bikes. Engine, brakes and tyres are bought for the bike that is in use; jacket and gloves are his own.
export const GARASI = [
  {id: 'trail', name: 'Motor trail', d: 'Lincah, tenang di trotoar dan rumput', cost: 0, top: 1, acc: 1, rem: 1, belok: 1, off: .72, tight: 1.9, nada: 1}, {id: 'sport', name: 'Motor sport 1000cc', d: 'Paling kencang di aspal. Beloknya lebih lebar, dan payah di luar jalan', cost: 5000, top: 1.16, acc: 1.25, rem: 1.1, belok: .86, off: .5, tight: 2.5, nada: 1.55},
];
export const motorNow = () => GARASI.find(m => m.id === career.motor) || GARASI[0];
const own = id => career.motor === 'sport' && id in career.up2 ? career.up2 : career.up;
export const level = id => own(id)[id]; // how far a part is upgraded on the bike in use
const parts2 = () => ({mesin: 0, rem: 0, ban: 0});
export function ride(id) { const m = GARASI.find(m => m.id === id); if (id === 'sport' && !career.sport) { if (career.uang < m.cost) return false; career.uang -= m.cost; career.sport = true; } career.motor = id; save(); return true; }
// Used up in one night. Tapping again before setting off gives the money back.
export const BEKAL = [
  {id: 'jamu', name: 'Jamu kuat', d: 'Satu kesempatan jatuh tambahan', cost: 250}, {id: 'bensin', name: 'Bensin oktan tinggi', d: 'Gas pol terisi dua kali lebih cepat', cost: 200},
];
// One weapon to set off with. More lie in the guard posts.
export const SENJATA = [
  {id: 'pentung', name: 'Pentungan ronda', d: 'Serba bisa, 14 pukulan', cost: 300}, {id: 'baseball', name: 'Tongkat baseball', d: 'Paling sakit dan bikin oleng, tapi ayunannya lambat', cost: 550}, {id: 'bambu', name: 'Galah bambu', d: 'Paling panjang, kena dari jauh', cost: 400}, {id: 'wajan', name: 'Wajan', d: 'Bikin pusing, 18 pukulan', cost: 450}, {id: 'raket', name: 'Raket nyamuk', d: 'Pelan, tapi setrumnya bikin motor mereka melambat', cost: 350},
];
export const rp = n => 'Rp' + (Math.round(n) * 100).toLocaleString('id-ID');
// Neighbours who come along for one night, from the fourth on. The price is their petrol.
export const AJAK = 4, KAWAN = [
  {id: 'bowo', name: 'Mas Bowo', d: 'Paling kencang, jago memepet', cost: 200, v: 19, dmg: 13, push: 5, kick: .35, pal: ['#1747a6', '#f0efe9', '#ea6a12', '#d8dade']}, {id: 'tarno', name: 'Pak Tarno', d: 'Pukulannya paling keras', cost: 250, v: 17.5, dmg: 21, push: 5, kick: .15, wear: 1, pal: ['#c0161d', '#f2c21b', '#ffffff', '#1c1d20']}, {id: 'gareng', name: 'Mas Gareng', d: 'Tendangannya bikin oleng ke pinggir', cost: 250, v: 18, dmg: 14, push: 8.5, kick: .8, wear: 2, pal: ['#efeeea', '#49b52b', '#17191b', '#49b52b']},
];
export const seats = night => night < AJAK ? 0 : night < 7 ? 2 : 3; // how many can come
const EXTRA = [...BEKAL, ...SENJATA, ...KAWAN], KEY = 'kejar-klitih-save', none = () => Object.fromEntries(PARTS.map(p => [p.id, 0]));
export const career = {night: 1, uang: MODAL, up: none(), bekal: [], main: false, motor: 'trail', sport: false, up2: parts2()};
export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY)); if (!s || !(s.night >= 1)) return; career.night = Math.floor(s.night); career.uang = Math.max(0, +s.uang || 0); career.main = s.main ?? true; career.sport = !!s.sport; career.motor = career.sport && s.motor === 'sport' ? 'sport' : 'trail'; for (const k in career.up2) career.up2[k] = Math.max(0, Math.min(3, Math.floor(+s.up2?.[k] || 0)));
    for (const p of PARTS) career.up[p.id] = Math.max(0, Math.min(3, Math.floor(+s.up?.[p.id] || 0))); career.bekal = EXTRA.map(b => b.id).filter(id => Array.isArray(s.bekal) && s.bekal.includes(id));
  } catch {}
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(career)); } catch {} }
export function wipe() { Object.assign(career, {night: 1, uang: MODAL, up: none(), bekal: [], main: false, motor: 'trail', sport: false, up2: parts2()}); save(); }
export function pack(id) { const b = EXTRA.find(b => b.id === id), on = career.bekal.includes(id); if (!on && KAWAN.includes(b) && career.bekal.filter(q => KAWAN.some(k => k.id === q)).length >= seats(career.night)) return false; if (on) { career.bekal = career.bekal.filter(q => q !== id); career.uang += b.cost; } else { const old = SENJATA.includes(b) && SENJATA.find(s => career.bekal.includes(s.id)); if (old) { if (career.uang + old.cost < b.cost) return false; career.bekal = career.bekal.filter(q => q !== old.id); career.uang += old.cost; } if (career.uang < b.cost) return false; career.bekal.push(id); career.uang -= b.cost; } save(); return true; }
// Setting off: hand over what was packed and empty the bag.
export function depart() { const k = career.bekal; career.bekal = []; career.main = true; save(); return k; }
export function buy(id) { const u = own(id), l = u[id]; if (l >= 3 || career.uang < COST[l]) return false; career.uang -= COST[l]; u[id]++; save(); return true; }

// bal: how much they take, v: speed, dmg: how hard they hit, cd: seconds off between attacks, push: how far a kick moves them
export const RIVALS = {
  biasa: {wear: 0, name: 'Klitih', bal: 1, v: 0, dmg: 1, cd: 0, push: 1, pts: 1},
  ngebut: {wear: 1, name: 'Si Ngebut', bal: .7, v: 1.3, dmg: .9, cd: 0, push: 1.15, pts: 1.3, col: '#E8A81E'},
  badak: {wear: 2, name: 'Si Badak', bal: 1.7, v: -.7, dmg: 1.35, cd: .3, push: .55, pts: 1.5, col: '#2C9A4A'},
  nekat: {wear: 3, name: 'Si Nekat', bal: .95, v: .4, dmg: 1.1, cd: -1.2, push: 1, pts: 1.4, col: '#8A3CC4', bold: true},
  bos: {wear: 4, name: 'Bos Klitih', bal: 2.6, v: .5, dmg: 1.4, cd: -.9, push: .5, pts: 3, col: '#E9E6DC', bold: true},
};
export function rival(night, i, boss) {
  if (boss && i === 0) return 'bos'; const r = Math.random(), k = Math.min(.75, .10 + night * .13); if (r > k) return 'biasa'; const pool = night < 2 ? ['ngebut'] : night < 3 ? ['ngebut', 'badak'] : ['ngebut', 'badak', 'nekat']; return pool[Math.floor(Math.random() * pool.length)];
}
// Repaint the red panels of a rival's bike. Shared between bikes of one colour.
export function dress(rig, v) { for (const [n, o] of Object.entries(rig.crew)) o.traverse(m => { if (m.isSkinnedMesh) m.material = personMat(n, v); }); }
const cache = new Map();
let turn = Math.floor(Math.random() * 60);
const DARK = ['#17181c', '#33363d', '#1b2436', '#2b1a1c', '#23291d'], DULL = ['#7a1015', '#6f757e', '#2f5480', '#80551d', '#a8a49a', '#b4481a', '#1d6b68'], ACC = ['#d8d8d2', '#c8202a', '#8e949c'], RIM = ['#1c1d20', '#b9bcc0', '#c0161d', '#c99a34'];
// Neighbourhood riders who turn out to be innocent.
export function repaint(rig) { const pal = COMBO[turn++ % COMBO.length]; rig.lean.children[0].traverse(o => { if (o.isMesh && o.material.userData.moto) o.material = motoMat({pal}); }); }
export function paint(rig, col) {
  // Dark bikes, no two alike in a pack; the second colour gives away which kind of rival it is.
  const n = turn++, at = (a, k = 1) => a[Math.floor(n / k) % a.length], pal = [at(DARK), col || at(DULL), at(ACC, 2), at(RIM, 3)];
  rig.lean.children[0].traverse(o => { if (o.isMesh && o.material.userData.moto) o.material = motoMat({pal}); });
  rig.lean.children[0].traverse(o => {
    if (!o.isMesh || o.material.userData.moto || !o.geometry.attributes.color || o.material.name === 'g_glow' || o.material.isMeshBasicMaterial) return; const base = o.userData.base ||= o.geometry; if (!col) { o.geometry = base; return; }
    const k = base.uuid + col; if (!cache.has(k)) { const g = base.clone(), c = g.attributes.color, t = new T.Color(col); for (let i = 0; i < c.count; i++) { const r = c.getX(i), q = Math.max(c.getY(i), c.getZ(i)); if (r > .06 && r > q * 2.6 && c.getY(i) < r * .3) c.setXYZ(i, t.r, t.g, t.b); } cache.set(k, g); } o.geometry = cache.get(k);
  });
}
