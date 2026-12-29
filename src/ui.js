// HUD: minimap, target tags, radio, touch controls, screens.
import {roads, blocks, nodes, other, PLACES, RIVER_X, RIVER_W, RAIL_Z, RING} from './plan.js';
import {W, heading} from './warp.js';
export const $ = id => document.getElementById(id);
// Phones always play on their side. Where the browser will not turn the screen, the page turns
// itself (body.putar in style.css); VIEW is the size as the player sees it.
export const PHONE = matchMedia('(pointer:coarse)').matches, VIEW = {w: 0, h: 0, turned: false};
const frameView = () => { const w = innerWidth, h = innerHeight, t = VIEW.turned = PHONE && h > w; VIEW.w = t ? h : w; VIEW.h = t ? w : h; document.body.classList.toggle('putar', t); document.body.classList.toggle('pendek', VIEW.h <= 480); document.body.classList.toggle('mungil', PHONE && VIEW.h <= 350); }; frameView(); addEventListener('resize', frameView);
const local = e => VIEW.turned ? [e.clientY, VIEW.h - e.clientX] : [e.clientX, e.clientY]; // a touch, in the turned page
export function landscape() { // full screen where it is allowed, and the screen held sideways
  if (!PHONE) return; const e = document.documentElement, hold = () => screen.orientation?.lock?.('landscape').catch(() => {}); try { const f = document.fullscreenElement ? Promise.resolve() : e.requestFullscreen?.({navigationUI: 'hide'}); f ? f.then(hold, () => {}) : hold(); } catch {} navigator.wakeLock?.request('screen').catch(() => {});
}
// Pale blocks between black streets, as in the old crime games, but laid out like the real
// city: everything goes through W() to its true place, in metres.
const COL = {route: '#b06cff', routeEdge: '#3b1768'}, box = [1e9, 1e9, -1e9, -1e9]; for (const r of roads) for (let t = r.a; t <= r.b; t += 10) { const w = r.v ? W(r.c, t) : W(t, r.c); box[0] = Math.min(box[0], w[0]); box[1] = Math.min(box[1], w[1]); box[2] = Math.max(box[2], w[0]); box[3] = Math.max(box[3], w[1]); }
const EDGE = 110, M0 = box[0] - EDGE, N0 = box[1] - EDGE, MW = box[2] - box[0] + EDGE * 2, MH = box[3] - box[1] + EDGE * 2, on = (x, z) => { const w = W(x, z); return [w[0] - M0, w[1] - N0]; };
const strip = (g, v, c, a, b, move = true) => { const n = Math.max(2, Math.ceil(Math.abs(b - a) / 9)); for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n, q = v ? on(c, t) : on(t, c); i || !move ? g.lineTo(...q) : g.moveTo(...q); } };
const patch = (g, x0, z0, x1, z1) => { g.beginPath(); strip(g, false, z0, x0, x1); strip(g, true, x1, z0, z1, false); strip(g, false, z1, x1, x0, false); strip(g, true, x0, z1, z0, false); g.closePath(); g.fill(); };
const PARK = {alun_utara: '#8fb57c', alun_kidul: '#8fb57c', kraton: '#d8c79a', kampus: '#a9c79a', stasiun: '#cbc8c4', nol_timur: '#dcd3c2', pasar: '#dcd3c2'};
function paint(g, k) { // k: pixels per metre, so thin streets stay readable
  g.fillStyle = '#e3e2da'; g.fillRect(0, 0, MW, MH); g.lineJoin = g.lineCap = 'round'; for (const b of blocks) if (PARK[b.zone]) { g.fillStyle = PARK[b.zone]; patch(g, b.x0, b.z0, b.x1, b.z1); }
  { const [a, b, c, d] = RING.krido; g.fillStyle = PARK.kampus; patch(g, a, b, c, d); }
  g.strokeStyle = '#86aeca'; g.lineWidth = Math.max(46, 5 / k); g.beginPath(); strip(g, true, RIVER_X, -1500, 1500); g.stroke();
  g.strokeStyle = '#8a8580'; g.lineWidth = Math.max(7, 1.5 / k); g.beginPath(); strip(g, false, RAIL_Z, -1300, 1400); g.stroke(); g.strokeStyle = '#f1efe8'; g.lineWidth = Math.max(4, .8 / k); g.setLineDash([22, 22]); g.stroke(); g.setLineDash([]);
  const line = (r, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); strip(g, r.v, r.c, r.a, r.b); g.stroke(); };
  const main = roads.filter(r => !r.alley).sort((a, b) => a.w - b.w), wide = r => r.w >= 11 ? Math.max(40, 4.4 / k) : r.w >= 9 ? Math.max(30, 3.4 / k) : Math.max(22, 2.5 / k);
  for (const r of roads) if (r.alley) line(r, '#b3b1a9', Math.max(9, 1.2 / k)); for (const r of main) line(r, '#f6f5ef', wide(r) + 1.8 / k); for (const r of main) line(r, '#17191b', wide(r));
}
const K = .34, map = document.createElement('canvas'); map.width = MW * K; map.height = MH * K; { const g = map.getContext('2d'); g.scale(K, K); paint(g, K); }
// Shortest way along the streets, drawn like a navigation line.
const near = (x, z) => nodes.reduce((b, n) => { const d = Math.hypot(n.x - x, n.z - z); return d < b[0] ? [d, n] : b; }, [1e9])[1];
export function route(p, to) {
  const b = near(to.x, to.z), ahead = near(p.x + Math.sin(p.yaw) * 14, p.z + Math.cos(p.yaw) * 14), D = new Map([[b, 0]]), nx = new Map(), Q = [b], done = new Set();
  while (Q.length) { let k = 0; for (let i = 1; i < Q.length; i++) if (D.get(Q[i]) < D.get(Q[k])) k = i; const n = Q.splice(k, 1)[0]; if (done.has(n)) continue; done.add(n); if (n === ahead) break; for (const e of n.out) { const o = other(e, n), d = D.get(n) + e.len * (e.road.alley ? 1.5 : 1); if (d < (D.get(o) ?? 1e9)) { D.set(o, d); nx.set(o, n); Q.push(o); } } }
  const L = [[p.x, p.z]]; for (let n = ahead; n; n = nx.get(n)) L.push([n.x, n.z]); if (L.length > 2) { const [a, c, d] = L, u = [c[0] - a[0], c[1] - a[1]], v = [d[0] - c[0], d[1] - c[1]]; if (u[0] * v[0] + u[1] * v[1] < 0 && Math.hypot(...u) < 40) L.splice(1, 1); } // no doubling back to a corner just passed
  const l = L[L.length - 1], q = L[L.length - 2]; if (q && Math.hypot(to.x - l[0], to.z - l[1]) > 4 && L.length > 2 && (to.x - l[0]) * (q[0] - l[0]) + (to.z - l[1]) * (q[1] - l[1]) > 0) L.pop(); L.push([to.x, to.z]); return L;
}
const trace = (g, L) => { g.beginPath(); L.forEach(([x, z], i) => { if (!i) return g.moveTo(...on(x, z)); const [a, b] = L[i - 1], n = Math.max(1, Math.ceil(Math.hypot(x - a, z - b) / 9)); for (let k = 1; k <= n; k++) g.lineTo(...on(a + (x - a) * k / n, b + (z - b) * k / n)); }); };
const path = (g, L, k, w) => { if (!L || L.length < 2) return; g.lineJoin = g.lineCap = 'round'; trace(g, L); g.strokeStyle = COL.routeEdge; g.lineWidth = (w + 2.4) / k; g.stroke(); g.strokeStyle = COL.route; g.lineWidth = w / k; g.stroke(); };
const mc = $('mini'), mg = mc.getContext('2d'), DPR = Math.min(2, devicePixelRatio || 1);
mc.width = mc.height = 180 * DPR;
const arrow = (g, u) => { g.beginPath(); g.moveTo(0, -9 * u); g.lineTo(6.5 * u, 7 * u); g.lineTo(0, 3.5 * u); g.lineTo(-6.5 * u, 7 * u); g.closePath(); g.fillStyle = '#ffffff'; g.strokeStyle = '#000'; g.lineWidth = 2 * u; g.lineJoin = 'round'; g.fill(); g.stroke(); };
export function minimap(p, yaw, marks, way) { // turned so that up is where the bike points
  const S = mc.width, k = .25 * DPR, g = mg, h = heading(p.x, p.z, yaw), turn = h - Math.PI, [px, pz] = on(p.x, p.z), c = Math.cos(turn), s = Math.sin(turn); g.save(); g.clearRect(0, 0, S, S); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2 * DPR, 0, 7); g.clip();
  g.fillStyle = '#e3e2da'; g.fillRect(0, 0, S, S); g.translate(S / 2, S * .60); g.rotate(turn); g.scale(k, k); g.translate(-px, -pz); g.drawImage(map, 0, 0, MW, MH); path(g, way, k, 4 * DPR); g.restore();
  for (const m of marks) {
    const q = on(m.x, m.z), dx = (q[0] - px) * k, dz = (q[1] - pz) * k; let x = dx * c - dz * s, y = dx * s + dz * c; const R = S / 2 - 10 * DPR, oy = S * .10, d = Math.hypot(x, y + oy);
    const out = d > R; if (out) { x *= R / d; y = (y + oy) * R / d - oy; }
    if (out && !m.key) continue;
    g.fillStyle = m.col; g.strokeStyle = '#0a1614'; g.lineWidth = 2 * DPR; g.beginPath(); g.arc(S / 2 + x, S * .60 + y, (m.r || 5) * DPR * (m.key ? 1 + .18 * Math.sin(performance.now() / 130) : 1), 0, 7); g.fill(); g.stroke();
  }
  { const R = S / 2 - 9 * DPR, x = S / 2 + Math.sin(turn) * R, y = S / 2 - Math.cos(turn) * R; g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, 9 * DPR, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `700 ${12 * DPR}px Rubik, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('U', x, y + DPR * .5); }
  g.save(); g.translate(S / 2, S * .60); arrow(g, DPR); g.restore();
}
export function bigmap(p, yaw, marks, way) {
  const c = $('big'), box = c.parentElement, w = box.clientWidth, h = box.clientHeight, k = Math.min(w / MW, h / MH); c.style.width = MW * k + 'px'; c.style.height = MH * k + 'px'; c.width = MW * k * DPR; c.height = MH * k * DPR; const g = c.getContext('2d'); g.scale(k * DPR, k * DPR); paint(g, k); path(g, way, k, 4.5); g.textAlign = 'center'; g.lineJoin = 'round';
  const put = [], free = (x, y, a, b) => { const q = [x - a, y - b, x + a, y + b]; if (put.some(o => o[0] < q[2] && o[2] > q[0] && o[1] < q[3] && o[3] > q[1])) return false; put.push(q); return true; }, text = (t, col, size, edge = '#f6f5ef') => { g.lineWidth = size * .36; g.strokeStyle = edge; g.strokeText(t, 0, 0); g.fillStyle = col; g.fillText(t, 0, 0); };
  const f = 12 / k; for (const [t, x, z] of PLACES) { const q = on(x, z); g.font = `700 ${f}px Rubik, sans-serif`; if (!free(q[0], q[1] - f * .6, g.measureText(t).width / 2 + f * .4, f * 1.1)) continue; g.save(); g.translate(q[0], q[1]); text(t, '#0d3b2c', f); g.restore(); }
  const e = 9.5 / k; g.textBaseline = 'middle'; for (const r of [...roads].filter(r => !r.alley).sort((a, b) => b.w - a.w)) for (const at of [.5, .28, .72]) { const t = r.a + (r.b - r.a) * at, a = r.v ? on(r.c, t - 12) : on(t - 12, r.c), b = r.v ? on(r.c, t + 12) : on(t + 12, r.c), m = r.v ? on(r.c, t) : on(t, r.c); g.font = `500 ${e}px Rubik, sans-serif`; const L = g.measureText(r.name.replace('Jl. ', '')).width / 2; if (L * 2 > Math.hypot(...on(r.v ? r.c : r.a, r.v ? r.a : r.c).map((v, i) => v - on(r.v ? r.c : r.b, r.v ? r.b : r.c)[i])) * .95) break; let q = Math.atan2(b[1] - a[1], b[0] - a[0]); if (q > Math.PI / 2 - .01) q -= Math.PI; if (q < -Math.PI / 2) q += Math.PI; if (!free(m[0], m[1], Math.abs(Math.cos(q)) * L + e * .7, Math.abs(Math.sin(q)) * L + e * .7)) continue; g.save(); g.translate(...m); g.rotate(q); text(r.name.replace('Jl. ', ''), '#3d4247', e); g.restore(); break; } g.textBaseline = 'alphabetic';
  for (const m of marks) { const q = on(m.x, m.z); g.fillStyle = m.col; g.strokeStyle = '#0a1614'; g.lineWidth = 2.5 / k; g.beginPath(); g.arc(q[0], q[1], 7 / k, 0, 7); g.stroke(); g.fill(); }
  g.textAlign = 'right'; g.font = `400 ${8.5 / k}px Rubik, sans-serif`; g.save(); g.translate(MW - 6 / k, MH - 7 / k); text('Data jalan © OpenStreetMap', '#5d6266', 8.5 / k); g.restore();
  g.save(); g.translate(...on(p.x, p.z)); g.rotate(Math.PI - heading(p.x, p.z, yaw)); g.scale(1.35 / k, 1.35 / k); arrow(g, 1); g.restore();
}
let ht, tt;
export function radio(t, who = 'HT Pos Ronda') { $('radio').hidden = false; $('radio').innerHTML = `<b></b><span></span>`; $('radio').firstChild.textContent = who; $('radio').lastChild.textContent = t; clearTimeout(ht); ht = setTimeout(() => $('radio').hidden = true, 6500); }
export function toast(t, kind = '') { const e = $('toast'); e.textContent = t; e.className = kind; e.hidden = false; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 2300); }
let street = '';
export function road(n) { if (n && n !== street) { street = n; const e = $('street'); e.textContent = n; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; } }

// ---- input: keyboard, touch, gamepad
export const input = {steer: 0, gas: 0, brake: 0, boost: 0, horn: false, touch: false};
const down = new Set(), once = new Map();
export const onKey = (c, f) => once.set(c, f);
addEventListener('keydown', e => { if (e.repeat) { if (/Arrow|Space/.test(e.code)) e.preventDefault(); return; } down.add(e.code); if (/Arrow|Space/.test(e.code) && !/BUTTON/.test(document.activeElement?.tagName)) e.preventDefault(); once.get(e.code)?.(); });
addEventListener('keyup', e => down.delete(e.code)); addEventListener('blur', () => { down.clear(); held.clear(); rest(); });
const held = new Set();
for (const b of document.querySelectorAll('[data-hold]')) {
  const k = b.dataset.hold, off = e => { held.delete(k); b.classList.remove('on'); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); held.add(k); b.classList.add('on'); }); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off); b.addEventListener('contextmenu', e => e.preventDefault());
}
// The stick: forwards is throttle, sideways steers with the throttle open, back is the brake. It
// stands wherever the thumb lands on the left of the screen.
const stick = {id: null, x: 0, y: 0, X: 0, Y: 0}, zone = $('zona'), base = $('tuas'), knob = base.firstElementChild, REACH = 52;
function rest() { stick.id = null; stick.x = stick.y = 0; base.classList.remove('on'); base.style.cssText = ''; knob.style.transform = ''; }
zone.addEventListener('pointerdown', e => { if (stick.id !== null) return; e.preventDefault(); zone.setPointerCapture(e.pointerId); const [x, y] = local(e), r = base.offsetWidth / 2; stick.id = e.pointerId; stick.X = Math.max(r + 6, x); stick.Y = Math.min(VIEW.h - r - 6, y); base.style.cssText = `left:${stick.X - r}px;top:${stick.Y - r}px;bottom:auto`; base.classList.add('on'); move(e); });
function move(e) { if (e.pointerId !== stick.id) return; const [x, y] = local(e); let dx = x - stick.X, dy = y - stick.Y; const l = Math.hypot(dx, dy) || 1, k = Math.min(1, REACH / l); dx *= k; dy *= k; stick.x = dx / REACH; stick.y = dy / REACH; knob.style.transform = `translate(${dx}px,${dy}px)`; }
zone.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, e => { if (e.pointerId === stick.id) rest(); }); zone.addEventListener('contextmenu', e => e.preventDefault());
const setTouch = () => { if (!input.touch) { input.touch = true; document.body.classList.add('touch'); } };
if (PHONE) setTouch(); addEventListener('touchstart', setTouch, {passive: true, once: true});
const taps = new Map(); export const onTap = (k, f) => taps.set(k, f);
for (const b of document.querySelectorAll('[data-tap]')) { b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); taps.get(b.dataset.tap)?.(); setTimeout(() => b.classList.remove('on'), 120); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
let padWas = [];
export function readInput(dt) {
  const D = (...c) => c.some(k => down.has(k)); let s = (D('KeyA', 'ArrowLeft') ? 1 : 0) - (D('KeyD', 'ArrowRight') ? 1 : 0);
  let g = D('KeyW', 'ArrowUp') || held.has('boost') ? 1 : 0, b = D('KeyS', 'ArrowDown', 'Space') || held.has('brake') ? 1 : 0, t = D('ShiftLeft', 'ShiftRight') || held.has('boost') ? 1 : 0;
  if (stick.id !== null) { const {x, y} = stick, m = Math.hypot(x, y), a = Math.abs(x); if (a > .14) s = -Math.sign(x) * Math.min(1, (a - .14) / .72); if (y > .45 && y > a * .8) b = 1; else if (m > .22) g = Math.max(g, Math.min(1, (m - .12) / .6)); }
  const p = navigator.getGamepads?.()[0]; if (p) { if (Math.abs(p.axes[0]) > .15) s = -p.axes[0]; g = Math.max(g, p.buttons[7]?.value || 0); b = Math.max(b, p.buttons[6]?.value || 0); if (p.buttons[0]?.pressed) t = 1; [[2, 'pukul'], [1, 'tendang']].forEach(([i, k]) => { const on = p.buttons[i]?.pressed; if (on && !padWas[i]) taps.get(k)?.(); padWas[i] = on; }); }
  { const back = !s || Math.sign(s) !== Math.sign(input.steer || s); input.steer += Math.max(-dt * (back ? 6.5 : 4.2), Math.min(dt * (back ? 6.5 : 4.2), s - input.steer)); } input.gas = g; input.brake = b; input.boost = t; return input;
}
