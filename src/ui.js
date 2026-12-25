// HUD: minimap, target tags, radio, touch controls, screens.
import {roads, blocks, PLACES, RIVER_X, RIVER_W, RAIL_Z, BOUNDS} from './plan.js';
export const $ = id => document.getElementById(id);
const K = .55, ox = -BOUNDS.x0, oz = -BOUNDS.z0;
const map = document.createElement('canvas');
map.width = (BOUNDS.x1 - BOUNDS.x0) * K; map.height = (BOUNDS.z1 - BOUNDS.z0) * K;
const MX = x => (x + ox) * K, MZ = z => (z + oz) * K;
{
  const g = map.getContext('2d');
  g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, map.width, map.height);
  const Z = {alun_utara: '#5f8f4e', alun_kidul: '#5f8f4e', kraton: '#c9b98a', kampus: '#7da06c', pinggir: '#b9c2ac', kali: '#c4c4c0'};
  for (const b of blocks) { g.fillStyle = Z[b.zone] || ((b.c + b.r) % 2 ? '#e4e4e0' : '#cfcfca'); g.fillRect(MX(b.x0), MZ(b.z0), (b.x1 - b.x0) * K, (b.z1 - b.z0) * K); }
  g.fillStyle = '#6f93ad'; g.fillRect(MX(RIVER_X - RIVER_W / 2), 0, RIVER_W * K, map.height);
  g.strokeStyle = '#5a5a5a'; g.lineWidth = 1.6; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(0, MZ(RAIL_Z)); g.lineTo(map.width, MZ(RAIL_Z)); g.stroke(); g.setLineDash([]);
  for (const al of [true, false]) for (const r of roads) if (!!r.alley === al) {
    g.strokeStyle = al ? '#8c8c88' : '#0a0a0a'; g.lineWidth = al ? 2.4 : r.w * K * 1.9; g.beginPath();
    r.v ? (g.moveTo(MX(r.c), MZ(r.a)), g.lineTo(MX(r.c), MZ(r.b))) : (g.moveTo(MX(r.a), MZ(r.c)), g.lineTo(MX(r.b), MZ(r.c))); g.stroke();
  }
}
const mc = $('mini'), mg = mc.getContext('2d'), DPR = Math.min(2, devicePixelRatio || 1);
mc.width = mc.height = 180 * DPR;
export function minimap(p, yaw, marks) {
  const S = mc.width, z = 1.15 * DPR, g = mg; g.save(); g.clearRect(0, 0, S, S); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2 * DPR, 0, 7); g.clip();
  g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, S, S); g.translate(S / 2, S * .60); g.rotate(yaw - Math.PI); g.scale(z, z); g.drawImage(map, -MX(p.x), -MZ(p.z)); g.restore();
  const c = Math.cos(yaw - Math.PI), s = Math.sin(yaw - Math.PI);
  for (const m of marks) {
    let dx = (m.x - p.x) * K * z, dz = (m.z - p.z) * K * z, x = dx * c - dz * s, y = dx * s + dz * c; const R = S / 2 - 10 * DPR, oy = S * .10, d = Math.hypot(x, y + oy);
    const out = d > R; if (out) { x *= R / d; y = (y + oy) * R / d - oy; }
    if (out && !m.key) continue;
    g.fillStyle = m.col; g.strokeStyle = '#0a1614'; g.lineWidth = 2 * DPR; g.beginPath(); g.arc(S / 2 + x, S * .60 + y, (m.r || 5) * DPR * (m.key ? 1 + .18 * Math.sin(performance.now() / 130) : 1), 0, 7); g.fill(); g.stroke();
  }
  { const a = yaw - Math.PI, R = S / 2 - 9 * DPR, x = S / 2 + Math.sin(a) * R, y = S / 2 - Math.cos(a) * R; g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, 9 * DPR, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `700 ${12 * DPR}px Rubik, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('U', x, y + DPR * .5); }
  g.fillStyle = '#ffffff'; g.strokeStyle = '#000'; g.lineWidth = 2 * DPR; g.beginPath(); g.moveTo(S / 2, S * .60 - 9 * DPR); g.lineTo(S / 2 + 6.5 * DPR, S * .60 + 7 * DPR); g.lineTo(S / 2, S * .60 + 3.5 * DPR); g.lineTo(S / 2 - 6.5 * DPR, S * .60 + 7 * DPR); g.closePath(); g.fill(); g.stroke();
}
export function bigmap(p, yaw, marks) {
  const c = $('big'), box = c.parentElement, w = box.clientWidth, h = box.clientHeight, k = Math.min(w / map.width, h / map.height), W = Math.round(map.width * k), H = Math.round(map.height * k);
  c.style.width = W + 'px'; c.style.height = H + 'px'; c.width = W * DPR; c.height = H * DPR; const g = c.getContext('2d'); g.scale(k * DPR, k * DPR); g.drawImage(map, 0, 0);
  const f = 13 / k; g.textAlign = 'center'; g.lineJoin = 'round';
  const lab = (t, x, z, col, s = f) => { g.font = `600 ${s}px Rubik, sans-serif`; g.lineWidth = s * .3; g.strokeStyle = '#0a1614'; g.strokeText(t, MX(x), MZ(z)); g.fillStyle = col; g.fillText(t, MX(x), MZ(z)); };
  const put = []; g.font = `600 ${f}px Rubik, sans-serif`;
  for (const [t, x, z] of PLACES) { const w2 = g.measureText(t).width / 2 + f * .3, a = [MX(x) - w2, MZ(z) - f, MX(x) + w2, MZ(z) + f * .4]; if (put.some(q => q[0] < a[2] && q[2] > a[0] && q[1] < a[3] && q[3] > a[1])) continue; put.push(a); lab(t, x, z, '#ffffff'); }
  for (const m of marks) { g.fillStyle = m.col; g.strokeStyle = '#0a1614'; g.lineWidth = 2 / k; g.beginPath(); g.arc(MX(m.x), MZ(m.z), 7 / k, 0, 7); g.fill(); g.stroke(); }
  g.save(); g.translate(MX(p.x), MZ(p.z)); g.rotate(Math.PI - yaw); g.scale(1 / k, 1 / k); g.fillStyle = '#ffffff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 5); g.lineTo(-8, 9); g.closePath(); g.fill(); g.stroke(); g.restore();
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
addEventListener('keyup', e => down.delete(e.code)); addEventListener('blur', () => { down.clear(); held.clear(); });
const held = new Set();
for (const b of document.querySelectorAll('[data-hold]')) {
  const k = b.dataset.hold, off = e => { held.delete(k); b.classList.remove('on'); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); held.add(k); b.classList.add('on'); }); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off); b.addEventListener('contextmenu', e => e.preventDefault());
}
const setTouch = () => { if (!input.touch) { input.touch = true; document.body.classList.add('touch'); } };
if (matchMedia('(pointer:coarse)').matches) setTouch(); addEventListener('touchstart', setTouch, {passive: true, once: true});
const taps = new Map(); export const onTap = (k, f) => taps.set(k, f);
for (const b of document.querySelectorAll('[data-tap]')) { b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); taps.get(b.dataset.tap)?.(); setTimeout(() => b.classList.remove('on'), 120); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
let padWas = [];
export function readInput(dt) {
  const D = (...c) => c.some(k => down.has(k)); let s = (D('KeyA', 'ArrowLeft') || held.has('left') ? 1 : 0) - (D('KeyD', 'ArrowRight') || held.has('right') ? 1 : 0);
  let g = D('KeyW', 'ArrowUp') || held.has('gas') || held.has('boost') ? 1 : 0, b = D('KeyS', 'ArrowDown', 'Space') || held.has('brake') ? 1 : 0, t = D('ShiftLeft', 'ShiftRight') || held.has('boost') ? 1 : 0;
  const p = navigator.getGamepads?.()[0]; if (p) { if (Math.abs(p.axes[0]) > .15) s = -p.axes[0]; g = Math.max(g, p.buttons[7]?.value || 0); b = Math.max(b, p.buttons[6]?.value || 0); if (p.buttons[0]?.pressed) t = 1; [[2, 'pukul'], [1, 'tendang']].forEach(([i, k]) => { const on = p.buttons[i]?.pressed; if (on && !padWas[i]) taps.get(k)?.(); padWas[i] = on; }); }
  input.steer += (s - input.steer) * Math.min(1, dt * (s ? 7 : 11)); input.gas = g; input.brake = b; input.boost = t; return input;
}
