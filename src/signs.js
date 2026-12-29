// Every sign in the city shares one canvas atlas and one instanced mesh.
import * as T from 'three';
import {U, shine} from './materials.js';
import {W as real, bendW} from './warp.js';

const W = 2048, H = 4096;
export const cv = document.createElement('canvas');
cv.width = W; cv.height = H;
const g = cv.getContext('2d');
let sy = 0;
const cache = new Map();

const shelves = [];
function slot(w, h) { // best-fitting open shelf, else a new one
  let b = null;
  for (const q of shelves) if (q.x + w <= W && q.h >= h && q.h <= h * 1.35 + 6 && (!b || q.h < b.h)) b = q;
  if (!b) { if (sy + h > H) { console.warn('sign atlas full'); return [0, 0, w, h]; } b = {x: 0, y: sy, h}; shelves.push(b); sy += h + 4; }
  const r = [b.x, b.y, w, h]; b.x += w + 4; return r;
}
const FONT = '"Lilita One", Impact, "Arial Black", sans-serif', BODY = 'Rubik, Arial, sans-serif';
function fit(t, w, h, font, weight = '') {
  let s = h;
  do { g.font = `${weight} ${s}px ${font}`; s -= 2; } while (g.measureText(t).width > w && s > 8);
}
function draw(t, w, h, st) {
  w = Math.round(w * .76); h = Math.round(h * .76);
  const [x, y] = slot(w, h), r = [x / W, 1 - (y + h) / H, w / W, h / H];
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = st.bg; g.fillRect(0, 0, w, h);
  if (st.stripe) { g.fillStyle = st.stripe; g.fillRect(0, h * .84, w, h * .16); }
  if (st.edge) { g.strokeStyle = st.edge; g.lineWidth = h * .05; g.strokeRect(h * .05, h * .05, w - h * .1, h - h * .1); }
  if (st.art) st.art(g, w, h);
  g.fillStyle = st.fg;
  if (st.vertical) {
    if (st.foot) { h *= .9; fit(st.foot, w * .8, h * .06, BODY, '600'); g.fillText(st.foot, w / 2, h * 1.05); }
    const n = t.length, s = Math.min(w * .78, h / n * .94);
    g.font = `${s}px ${FONT}`;
    [...t].forEach((ch, i) => g.fillText(ch, w / 2, h * (i + .5) / n + s * .05));
  } else if (st.sub) {
    fit(t, w * .92, h * .56, FONT); g.fillText(t, w / 2, h * .38);
    fit(st.sub, w * .86, h * .24, BODY, '600'); g.fillStyle = st.fg2 || st.fg; g.fillText(st.sub, w / 2, h * .77);
  } else { fit(t, w * .92, h * (st.stripe ? .66 : .74), FONT); g.fillText(t, w / 2, h * (st.stripe ? .45 : .54)); }
  // grime so panels do not look printed yesterday
  const [, , W0, H0] = [0, 0, w, r[3] * H]; for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(0,0,0,${.03 + (i % 5) * .018})`; g.fillRect((i * 71) % W0, 0, 1 + i % 3, H0 * ((i * 37 % 70) / 100 + .1)); }
  g.restore();
  return r;
}
export function text(t, w, h, st) {
  const k = `${t}|${w}|${h}|${st.bg}`;
  if (!cache.has(k)) cache.set(k, draw(t, w, h, st));
  return cache.get(k);
}

const red = '#b8241f', cream = '#fff3d6';
const SHOPS = [
  ['GUDEG MBAH SASTRO', '#6b2f16', cream, 'Buka sampai subuh'], ['BAKPIA KUMBU', '#1f4e9a', '#ffe36b', 'Kumbu, keju, cokelat'], ['BATIK SEKAR JAGAD', '#3a2114', '#f0c46a', 'Tulis dan cap'],
  ['PULSA & KUOTA', red, '#fff', 'Token listrik'], ['FOTOKOPI WARAS', '#f3c21b', '#17110e', 'Jilid, print, scan'], ['SERVIS HP KILAT', '#14213f', '#7ee0ff', 'Ganti layar 1 jam'], ['WARUNG PADANG SETIA', '#a3201c', '#ffe36b', 'Rendang, dendeng'],
  ['LAUNDRY KINCLONG', '#1c8fc4', '#fff', 'Kiloan'], ['BENGKEL MAJU LANCAR', '#e0681a', '#17110e', 'Ganti oli, tambal ban'], ['APOTEK SEHAT', '#f2f7f2', '#137a42', 'Buka 24 jam'], ['SALON AYU', '#c23a78', '#fff', ''], ['BAKMI JAWA PAK HARJO', '#214b2c', cream, 'Godog, goreng'],
  ['OLEH-OLEH JOGJA', '#e8a12a', '#5a1c10', ''], ['TOKO EMAS NAGA', '#8a1717', '#ffd75e', ''], ['OPTIK TERANG', '#0f3d5e', '#fff', ''], ['KOPI JOSS', '#1b1512', '#ff9b3d', 'Areng membara'], ['ANGKUTAN & TRAVEL', '#1b6b5b', '#fff', 'Jogja, Solo, Semarang'],
  ['SATE KLATHAK', '#2b1a12', '#ff7a45', 'Tusuk jeruji'], ['JAMU GENDONG', '#3f6b1f', cream, 'Beras kencur'], ['TAILOR RAPI', '#33384a', '#fff', 'Jas, kebaya'], ['TOKO KELONTONG', '#d8542a', '#fff', 'Sembako murah'], ['ES DAWET', '#2f8f5a', '#fff', ''],
  ['PERCETAKAN MATARAM', '#23315e', '#ffe36b', 'Undangan, spanduk'], ['PIJAT CAPEK', '#5a2f6b', '#fff', ''], ['BUBUR AYAM', '#f3c21b', '#8a1717', ''], ['MIE AYAM TUMINI', red, '#ffe36b', 'Ceker, bakso'], ['WARNET BOLAK-BALIK', '#101a3a', '#66ffb0', '24 jam'], ['KACAMATA & JAM', '#3b3b3b', '#fff', ''],
  ['SEWA MOTOR', '#127a6a', '#fff', 'Harian, mingguan'], ['TOKO BUKU BEKAS', '#5b3a1e', cream, ''], ['LESEHAN TERANG BULAN', '#1d3f8a', '#ffe36b', ''], ['BLANGKON & KERIS', '#2a1a10', '#e6b450', ''],
].map(([t, bg, fg, sub]) => [t, {bg, fg, fg2: fg, sub}]);
const BLADES = [['BAKPIA', '#1f4e9a', '#ffe36b'], ['KOPI', '#1b1512', '#ff9b3d'], ['BATIK', '#5a2a14', '#f0c46a'], ['GUDEG', '#7a3216', cream], ['PULSA', red, '#fff'], ['HOTEL', '#12305a', '#8fe0ff'], ['APOTEK', '#f2f7f2', '#137a42'], ['SATE', '#2b1a12', '#ff7a45'], ['SALON', '#c23a78', '#fff'], ['BAKSO', '#a3201c', '#ffe36b'], ['KARAOKE', '#c41c3c', '#ffffff'], ['LOSMEN', '#0f2f66', '#ffffff'], ['SOTO', '#f4f1e8', '#b8201a'], ['OPTIK', '#f4f1e8', '#123f86'], ['BANK', '#0f4a8a', '#ffffff'], ['FOTO', '#f2c230', '#17110e'], ['GADAI', '#1f7a44', '#ffffff'], ['RAMEN', '#e8b83a', '#7a1410'], ['KOST', '#f4f1e8', '#1f6b57'], ['PIJAT', '#5a2f6b', '#ffffff']];
const YEARS = ['1928', '1934', '1951', '1919', '1967'];
const pick = (a, r) => a[Math.floor(r * a.length) % a.length];
const sun = (c1, c2) => (x, w, h) => { x.fillStyle = c1; x.beginPath(); x.arc(w * .82, h * .4, h * .3, 0, 7); x.fill(); x.fillStyle = c2; x.fillRect(0, h * .9, w, h * .1); };
const FIXED = {
  mart: ['MART JOGLO', 512, 96, {bg: '#c8372d', fg: '#fff'}], stasiun: ['STASIUN TUGU', 1024, 100, {bg: '#223f63', fg: '#fff'}], vredeburg: ['BENTENG VREDEBURG', 768, 52, {bg: '#e9e2d0', fg: '#3a2a1c'}],
  nol: ['TITIK NOL', 512, 128, {bg: '#e3d8bc', fg: '#5a3a1c', sub: 'Kilometer 0 Yogyakarta'}], pos: ['KANTOR POS', 768, 104, {bg: '#d8641b', fg: '#fff'}], beringharjo: ['PASAR BERINGHARJO', 1024, 128, {bg: '#f1e9d4', fg: '#7a2a18'}],
  kampus: ['KAMPUS BIRU', 1024, 64, {bg: '#223f63', fg: '#ffd75e'}], stadion: ['STADION KRIDOSONO', 1024, 106, {bg: '#17202b', fg: '#fff'}], hotel: ['HOTEL MATARAM', 768, 130, {bg: '#17202b', fg: '#ffd890'}],
  batik: ['BATIK MATARAM', 768, 92, {bg: '#3a2114', fg: '#f0c46a'}], bengkel: ['BENGKEL PAK DHE', 768, 80, {bg: '#e0681a', fg: '#17110e'}], kafe: ['KOPI SELASAR', 512, 76, {bg: '#17181a', fg: '#ffd28a'}], mal: ['MATARAM PLAZA', 896, 128, {bg: '#17202b', fg: '#ffffff'}],
  videotron: ['PULANG, NAK', 560, 356, {bg: '#123a7a', fg: '#ffe36b', fg2: '#fff', sub: 'Sudah malam, ditunggu di rumah', art: (x, w, h) => { const f = x.createLinearGradient(0, 0, w, h); f.addColorStop(0, '#5a1f7a'); f.addColorStop(1, '#0d6a8a'); x.fillStyle = f; x.fillRect(0, 0, w, h); }}],
  spbu: ['POM BENSIN', 384, 40, {bg: '#c8372d', fg: '#fff'}], harga: ['24', 96, 152, {bg: '#14160f', fg: '#ffb43a', sub: 'JAM'}], langgar: ['MUSHOLA AL-IKHLAS', 384, 52, {bg: '#17603c', fg: '#fff3d6'}], losmen: ['LOSMEN MELATI', 512, 78, {bg: '#12305a', fg: '#ffe36b'}],
  warteg: ['WARUNG MAKAN BU SRI', 640, 62, {bg: '#2f8f5a', fg: '#fff3d6'}], atm: ['ATM', 192, 48, {bg: '#1f4e9a', fg: '#fff'}], sate: ['SATE MADURA', 256, 77, {bg: '#c8372d', fg: '#ffe36b'}], martabak: ['MARTABAK & TERANG BULAN', 512, 176, {bg: '#f2c230', fg: '#a3201c'}], kios: ['KORAN & ROKOK', 384, 73, {bg: '#1f4e9a', fg: '#ffe36b'}],
  sekolah: ['SMA NUSANTARA', 768, 116, {bg: '#3f6b8a', fg: '#fff'}], seni: ['SENI', 128, 77, {bg: '#d9a81e', fg: '#17110e'}], ronde: ['WEDANG RONDE', 384, 115, {bg: '#7a4a24', fg: '#ffe9b0'}], hati: ['HATI-HATI', 256, 56, {bg: '#e9e6dc', fg: '#b8241f'}], angkringan: ['ANGKRINGAN', 384, 53, {bg: '#f6f3ea', fg: '#b8241f'}], bakso: ['BAKSO & MIE AYAM', 384, 120, {bg: '#2c6fc9', fg: '#ffe36b'}], halte: ['HALTE BUS KOTA', 512, 40, {bg: '#f5c531', fg: '#17110e'}],
  ronda: ['POS RONDA', 384, 64, {bg: '#17603c', fg: '#fff'}], bus: ['BUS KOTA JOGJA', 512, 44, {bg: '#f5c531', fg: '#12563a'}], busno: ['1A  MALIOBORO', 256, 56, {bg: '#14160f', fg: '#ffb43a'}], kos: ['KOS PUTRA', 384, 74, {bg: '#f6f3ea', fg: '#223f63'}],
};
const worn = (x, w, h) => { x.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 60; i++) x.fillRect((i * 97) % w, (i * 53) % h, 3 + (i * 7) % 26, 2 + (i * 5) % 9); };
const MURAL = [['JAMU CAP LAMPU', '#d9b24a', '#7a1f14', 'Tolak angin malam'], ['JOGJA ISTIMEWA', '#e9e2d0', '#1f6b57', 'Ngayomi, ngemong'], ['ROKOK BIKIN BATUK', '#8fb3a6', '#14213f', 'Mending wedang jahe'], ['TEH TUBRUK WANGI', '#3f6b3a', '#fff3d6', 'Nasgithel sejak 1952'],
  ['SABUN CAP GAJAH', '#c9d6e6', '#a3201c', 'Bersih, hemat'], ['GANG INI DIJAGA', '#e8e4da', '#17110e', 'Warga siaga 24 jam'], ['MIE GODOG MBOK SUM', '#c8542a', '#fff3d6', 'Buka habis magrib'], ['SOPAN DI JALAN', '#2f5f8a', '#ffe36b', 'Selamat sampai rumah']];
const SPANDUK = [['HATI-HATI KLITIH, LAPOR POS RONDA', '#f6f3ea', '#b8241f'], ['KERJA BAKTI MINGGU PAGI', '#1f6b57', '#fff3d6'], ['PASAR MALAM ALUN-ALUN', '#7a1420', '#ffd75e'], ['PELAN, BANYAK ANAK KECIL', '#f5c531', '#17110e'], ['SELAMAT DATANG DI JOGJA', '#17603c', '#fff']];
const MENU = [['KOPI', '3 ribu'], ['SEGO KUCING', '2 ribu'], ['ES TEH', 'jumbo'], ['BUKA', 'sampai pagi'], ['DISKON', 'habisin stok']];
const LELE = [['PECEL LELE', 'Ayam, bebek, tahu tempe'], ['SEAFOOD 99', 'Cumi, udang, kerang'], ['NASI UDUK', 'Lele, ayam, burung dara']];
const BALIHO = [
  ['JOGJA ORA DIDOL', '#10331f', '#ffe36b', 'Tanah untuk warga'], ['PASAR MALAM SEKATEN', '#7a1420', '#ffd75e', 'Alun-alun Utara'], ['RONDA YUK, MAS!', '#c6e32b', '#14231f', 'Kampung aman, tidur nyaman'],
  ['KOPI JOSS PAK MAN', '#1b1512', '#ff9b3d', 'Panas sampai pagi'], ['PULANG SEBELUM JAM 10', '#123a7a', '#fff', 'Ditunggu ibu di rumah'], ['FESTIVAL GAMELAN', '#4b2e5e', '#ffd75e', 'Titik Nol, tiap Sabtu'],
];

export function rectFor(kind, r, custom, aspect = 1) {
  if (custom) {
    const gang = custom.startsWith('Gg.');
    return text(custom.toUpperCase(), 270, gang ? 39 : 55, {bg: gang ? '#1f6b57' : '#17603c', fg: '#fff'});
  }
  if (kind === 'shop') { const [t, s] = pick(SHOPS, r); return text(t, 512, 118, s.sub ? s : {bg: s.bg, fg: s.fg, edge: s.fg}); }
  if (kind === 'blade') { const [t, bg, fg] = pick(BLADES, r), tall = aspect > 2.7; return text(t, 118, tall ? 430 : 250, {bg, fg, vertical: true, edge: fg, foot: tall ? pick(['24 JAM', 'BUKA', 'LT. 2', 'MASUK', 'MURAH'], r * 7 % 1) : ''}); }
  if (kind === 'year') return text(pick(YEARS, r), 128, 40, {bg: '#efe6d2', fg: '#6b4a2a'});
  if (kind === 'lele') { const [t, sub] = pick(LELE, r); return text(t, 768, 134, {bg: '#f6f3ea', fg: '#1f4e9a', fg2: '#b8241f', sub, art: sun('#f5c531', '#b8241f')}); }
  if (kind === 'baliho') { const [t, bg, fg, sub] = pick(BALIHO, r); return text(t, 660, 340, {bg, fg, fg2: '#fff', sub, art: sun('#ffffff22', '#ffffff33')}); }
  if (kind === 'mural') { const [t, bg, fg, sub] = pick(MURAL, r); return text(t, 500, 252, {bg, fg, fg2: fg, sub, art: worn}); }
  if (kind === 'spanduk') { const [t, bg, fg] = pick(SPANDUK, r); return text(t, 760, 96, {bg, fg, edge: fg}); }
  if (kind === 'menu') { const [t, sub] = pick(MENU, r); return text(t, 112, 140, {bg: '#20352b', fg: '#fff3d6', fg2: '#ffd23f', sub}); }
  const f = FIXED[kind];
  return f ? text(...f) : text('JOGJA', 256, 64, {bg: '#17603c', fg: '#fff'});
}

const tmp = [0, 0];
export const used = () => sy / H;

export class SignMesh {
  constructor(cap) {
    this.tex = new T.CanvasTexture(cv);
    this.tex.colorSpace = T.SRGBColorSpace; this.tex.anisotropy = 4;
    const geo = new T.PlaneGeometry(1, 1);
    this.uv = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('rect', this.uv);
    const m = new T.MeshBasicMaterial({map: this.tex});
    m.color.setScalar(.92);
    m.onBeforeCompile = s => {
      s.uniforms.uTime = U.uTime; // a few tubes are on their way out
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 rect; uniform float uTime; varying float vF;').replace('#include <uv_vertex>', `#include <uv_vertex>
        vMapUv=rect.xy+uv*rect.zw; float sd=fract(instanceMatrix[3][0]*.173+instanceMatrix[3][2]*.317+instanceMatrix[3][1]*.71); vF=1.; if(sd>.91){ float k=uTime*(7.+sd*9.)+sd*80.; vF=.28+.72*step(.22,fract(sin(floor(k)*12.9)*43758.5)*(.55+.45*sin(uTime*.7+sd*50.))+.12); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vF;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=vF;');
    };
    shine(m, .55, .95); this.mesh = new T.InstancedMesh(geo, m, cap);
    this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.cap = cap; this.list = [];
  }
  add(x, y, z, rot, w, h, rect) {
    const c = Math.cos(rot), s = Math.sin(rot);
    this.list.push({w: real(x, z), x, y, z, nx: s, nz: c, m: new Float32Array([c * w, 0, -s * w, 0, 0, h, 0, 0, s, 0, c, 0, x, y, z, 1]), rect});
  }
  update(p, R, dir) {
    let n = 0; this.tick = (this.tick || 0) + 1;
    const M = this.mesh.instanceMatrix.array, A = this.uv.array, R2 = R * R;
    for (const s of this.list) {
      const dx = p.x - s.x, dz = p.z - s.z;
      const big = s.m[5] > 1.2 ? 5 : s.m[5] < .5 ? .22 : 1; // small lettering is unreadable far off
      if (dx * dx + dz * dz > R2 * big || dx * s.nx + dz * s.nz < 0) continue;
      const q = bendW(s.w[0], s.w[1], tmp), ex = q[0] - p.x, ez = q[1] - p.z, a = ex * dir.x + ez * dir.z; if (a < -6 || Math.abs(ex * dir.z - ez * dir.x) > a * 1.45 + 10) continue;
      s.slot = n; s.on = this.tick; M.set(s.m, n * 16); A.set(s.rect, n * 4);
      if (++n >= this.cap) break;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = this.uv.needsUpdate = true;
  }
}
