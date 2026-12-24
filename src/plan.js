// The city plan: a condensed Yogyakarta. x = east, z = south, metres, origin at Titik Nol.
export const XS = [-620, -440, -280, -130, 0, 130, 290, 440, 620];
export const ZS = [-1000, -840, -680, -540, -400, -270, -140, 0, 150, 300, 500, 640, 800, 960];
export const BOUNDS = {x0: -760, x1: 760, z0: -1140, z1: 1100};
export const RAIL_Z = -440, RIVER_X = 210, RIVER_W = 34;

// name, x, z0, z1, width
const V = [
  ['Jl. HOS Cokroaminoto', -620, -1000, 960, 12], ['Jl. Magelang', -440, -1000, -400, 10], ['Jl. Letjen Suprapto', -440, -400, 960, 10],
  ['Jl. Tentara Pelajar', -280, -840, -400, 9], ['Jl. Bhayangkara', -280, -400, 300, 9], ['Jl. KH Wahid Hasyim', -280, 300, 800, 9],
  ['Jl. Gowongan', -130, -680, -400, 7], ['Jl. Gandekan', -130, -400, 0, 7], ['Jl. Rotowijayan', -130, 150, 640, 8],
  ['Jl. AM Sangaji', 0, -1000, -680, 10], ['Jl. Margo Utomo', 0, -680, -400, 12], ['Jl. Malioboro', 0, -400, -140, 12], ['Jl. Margo Mulyo', 0, -140, 0, 12],
  ['Jl. Pangurakan', 0, 0, 150, 11], ['Jl. DI Panjaitan', 0, 640, 800, 9],
  ['Jl. Mataram', 130, -540, 0, 9], ['Jl. Ibu Ruswo', 130, 0, 640, 8],
  ['Jl. Cik Di Tiro', 290, -1000, -540, 10], ['Jl. Suryotomo', 290, -540, 0, 10], ['Jl. Brigjen Katamso', 290, 0, 960, 10],
  ['Jl. Wahidin', 440, -840, -140, 9], ['Jl. Taman Siswa', 440, -140, 960, 9], ['Jl. Timoho', 620, -1000, 960, 12],
];
// name, z, x0, x1, width
const H = [
  ['Ring Road Utara', -1000, -620, 620, 13], ['Jl. Prof. Sardjito', -840, -620, 620, 9], ['Jl. Diponegoro', -680, -620, 0, 12], ['Jl. Jend. Sudirman', -680, 0, 620, 12],
  ['Jl. Kleringan', -540, -440, 440, 8], ['Jl. Pasar Kembang', -400, -620, 0, 10], ['Jl. Abu Bakar Ali', -400, 0, 620, 10],
  ['Jl. Dagen', -270, -280, 0, 7], ['Jl. Perwakilan', -270, 0, 130, 7], ['Jl. Kusbini', -270, 290, 620, 8],
  ['Jl. Pajeksan', -140, -440, 0, 7], ['Jl. Suryatmajan', -140, 0, 290, 7], ['Jl. Juminahan', -140, 290, 620, 8],
  ['Jl. KH Ahmad Dahlan', 0, -620, 0, 12], ['Jl. Panembahan Senopati', 0, 0, 290, 12], ['Jl. Sultan Agung', 0, 290, 620, 12],
  ['Jl. Kauman', 150, -280, 0, 9], ['Jl. Alun-alun Utara', 150, 0, 290, 9], ['Jl. Ngasem', 300, -440, 130, 8], ['Jl. Wijilan', 300, 130, 440, 8],
  ['Jl. Patangpuluhan', 500, -620, -130, 8], ['Jl. Patehan', 500, -130, 130, 8], ['Jl. Kol. Sugiyono', 500, 130, 620, 9],
  ['Jl. Langenastran', 640, -440, 440, 8], ['Jl. MT Haryono', 800, -620, 0, 11], ['Jl. Mayjen Sutoyo', 800, 0, 620, 11], ['Ring Road Selatan', 960, -620, 620, 13],
];

export const roads = [];
V.forEach(([name, x, a, b, w]) => roads.push({name, v: true, c: x, a, b, w, main: w >= 8}));
H.forEach(([name, z, a, b, w]) => roads.push({name, v: false, c: z, a, b, w, main: w >= 8}));

const covers = (v, c, t) => roads.find(r => r.v === v && r.c === c && r.a < t && r.b > t);

// Blocks between grid lines, with what stands on them.
const SPECIAL = {
  '3,8': 'alun_utara', '4,8': 'alun_utara', '3,9': 'kraton', '4,9': 'kraton', '3,10': 'alun_kidul', '4,10': 'alun_kidul', '3,12': 'krapyak', '4,12': 'krapyak',
  '3,11': 'gading', '4,11': 'gading', '6,0': 'kampus', '6,4': 'stadion', '4,6': 'pasar', '3,7': 'nol_barat', '4,7': 'nol_timur', '2,3': 'stasiun', '6,2': 'sekolah', '1,10': 'sekolah',
};
const ZONE = (c, r) => {
  if (c === 5) return 'kali';
  if ((c === 3 || c === 4) && r >= 3 && r <= 6) return 'malioboro';
  if (c >= 6 && r >= 2 && r <= 5) return 'kotabaru';
  if ((c === 2 && r >= 2 && r <= 6) || (c === 3 && r <= 2) || (c === 4 && r <= 2)) return 'ruko';
  if (r === 0 || r === 12) return 'pinggir';
  return 'kampung';
};
export const blocks = [];
const ALLEY = ['Gg. Sawo', 'Gg. Melati', 'Gg. Kenanga', 'Gg. Mangga', 'Gg. Kepel', 'Gg. Pandu', 'Gg. Arjuna', 'Gg. Bima', 'Gg. Semar', 'Gg. Gareng', 'Gg. Petruk', 'Gg. Bagong', 'Gg. Srikandi', 'Gg. Nakula', 'Gg. Sadewa', 'Gg. Jambu',
  'Gg. Delima', 'Gg. Nangka', 'Gg. Puntadewa', 'Gg. Gatotkaca', 'Gg. Anggrek', 'Gg. Kantil', 'Gg. Cempaka', 'Gg. Teratai'];
let an = 0;
for (let c = 0; c < XS.length - 1; c++) for (let r = 0; r < ZS.length - 1; r++) {
  const x0 = XS[c], x1 = XS[c + 1], z0 = ZS[r], z1 = ZS[r + 1], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  const kind = SPECIAL[`${c},${r}`], zone = kind || ZONE(c, r);
  const side = {n: covers(false, z0, mx), s: covers(false, z1, mx), w: covers(true, x0, mz), e: covers(true, x1, mz)};
  const b = {c, r, x0, x1, z0, z1, zone, special: !!kind, side, cutX: [], cutZ: []};
  if (!kind && zone !== 'kali' && r !== 3) {
    const k = (c * 7 + r * 13) % 5;
    if (side.n && side.s && k !== 3) {
      const x = Math.round(mx + ((c * 5 + r * 3) % 7 - 3) * 4);
      roads.push({name: ALLEY[an++ % ALLEY.length], v: true, c: x, a: z0, b: z1, w: 4.6, alley: true}); b.cutX.push(x);
    }
    if (side.w && side.e && (k === 3 || k === 1)) {
      const z = Math.round(mz + ((c * 3 + r * 5) % 5 - 2) * 4);
      roads.push({name: ALLEY[an++ % ALLEY.length], v: false, c: z, a: x0, b: x1, w: 4.6, alley: true}); b.cutZ.push(z);
    }
  }
  blocks.push(b);
}

// Road graph
export const nodes = [], edges = [];
const key = new Map();
function node(x, z) {
  const k = `${x},${z}`;
  if (!key.has(k)) { key.set(k, nodes.length); nodes.push({id: nodes.length, x, z, out: [], hw: 0, hh: 0, main: 0}); }
  return nodes[key.get(k)];
}
for (const r of roads) {
  const cuts = new Set();
  for (const q of roads) if (q.v !== r.v && q.a <= r.c && q.b >= r.c && q.c >= r.a && q.c <= r.b) cuts.add(q.c);
  const ts = [...cuts].sort((a, b) => a - b);
  r.nodes = ts.map(t => r.v ? node(r.c, t) : node(t, r.c));
  for (const n of r.nodes) { if (r.v) n.hw = Math.max(n.hw, r.w / 2); else n.hh = Math.max(n.hh, r.w / 2); if (!r.alley) n.main++; }
  for (let i = 0; i + 1 < r.nodes.length; i++) {
    const a = r.nodes[i], b = r.nodes[i + 1], len = Math.hypot(a.x - b.x, a.z - b.z);
    if (len < 1) continue;
    const e = {id: edges.length, a, b, road: r, len, w: r.w};
    edges.push(e); a.out.push(e); b.out.push(e);
  }
}
export const other = (e, n) => e.a === n ? e.b : e.a;

export function roadAt(x, z) {
  let best = null, bd = 1e9;
  for (const r of roads) {
    const d = r.v ? Math.abs(x - r.c) : Math.abs(z - r.c), t = r.v ? z : x;
    if (t < r.a - 6 || t > r.b + 6 || d > r.w / 2 + 3) continue;
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}
export const PLACES = [
  ['Tugu Jogja', 0, -680], ['Titik Nol', 0, 0], ['Malioboro', 0, -270], ['Stasiun', -205, -420], ['Alun-alun Utara', 0, 225],
  ['Keraton', 0, 400], ['Alun-alun Kidul', 0, 570], ['Plengkung', 0, 720], ['Panggung Krapyak', 0, 880], ['Kali Code', 210, -300], ['Kampus', 365, -920], ['Stadion', 365, -335], ['Pasar', 45, -105], ['Benteng', 45, -42],
];
