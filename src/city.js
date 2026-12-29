// Populates the plan with buildings and street life, and streams what is near the camera.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {cityMat, farMat, U} from './materials.js';
import {SignMesh, rectFor} from './signs.js';
import {posed, moto} from './rigs.js';
import {personMat, bronze, motoMat, COMBO} from './materials.js';
import {W, bendW} from './warp.js';
import {Kit, frontOnly, hash, CARTS} from './kit.js';
import {roads, blocks, nodes, edges, BOUNDS, RAIL_Z, RIVER_X, RIVER_W, other, roadAt} from './plan.js';

let seed = 1755;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
const PI = Math.PI;
const WALLS = ['#d8d2c4', '#b9bdb8', '#cbbda6', '#c2c5ca', '#bfa99c', '#aeb09c', '#dcd8cd', '#a4b0b2', '#c4b48a', '#a98a78', '#e0ddd5', '#98a294', '#8f8d88', '#a7a49c'].map(c => new T.Color(c));
const CARS = ['#d9dde2', '#22262d', '#b3261f', '#2c4f86', '#e9e4d6', '#6d7680', '#d8a02a', '#1f6b57'].map(c => new T.Color(c));
const FEET = [.34, .30, 0, 0];
const WHITE = new T.Color('#ffffff');
const PAINT = ['#4f8f1c', '#1b1d20', '#9c1c20', '#1d4a8c', '#b8511a', '#c8cacb'].map(c => new T.Color(c));
const RADIUS = {ruko: 175, rumah: 160, indis: 170, toko: 190, masjid: 230, hotel: 650, sekolah: 240, landmark: 620, pohon: 130, lampu: 170, tiang: 140, apill: 150, kaki: 100, orang: 75, motorp: 70, lalin: 110, papan: 130, gapura: 140, kali: 220, umbul: 120, padi: 95};
const TREES = ['pohon0', 'pohon0', 'pohon0', 'pohon1', 'pohon2', 'kamboja', 'bambu'];
const GLOWS = /ruko(0|2|3|7|8|9|10|13)$|batik|kafe|warteg|bengkel|losmen/;

// What a bike meets at the roadside. TIPS falls over and lets it through, SOFT stops it without
// throwing anyone off, everything else is as hard as it looks.
const TIPS = /^(plang|papan_jalan|tong|sampah|barikade|jemuran|onthel|tiangbendera|penjor)$/, SOFT = /^(papan|papannama|kios|gerobak|angkringan|lesehan|sate|martabak|ronde|pengamen|warungmeja|bangku|pot_besar|semak|kamboja|kucing)$/;
// ------------------------------------------------------------ colliders
const CS = 16;
export class Colliders {
  constructor() { this.map = new Map(); this.id = 0; }
  put(o) {
    o.id = ++this.id; o.q = 0; o.soft ??= SOFT.test(o.tag) || TIPS.test(o.tag);
    o.rec?.cols.push(o); for (let i = Math.floor(o.x0 / CS); i <= Math.floor(o.x1 / CS); i++) for (let j = Math.floor(o.z0 / CS); j <= Math.floor(o.z1 / CS); j++) {
      const k = i * 4096 + j;
      this.map.has(k) ? this.map.get(k).push(o) : this.map.set(k, [o]);
    }
  }
  box(x0, z0, x1, z1, tag, more) { this.put({x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), tag, ...more}); }
  circle(x, z, r, tag, more) { this.put({x0: x - r, z0: z - r, x1: x + r, z1: z + r, cx: x, cz: z, r, tag, ...more}); }
  hits(x0, z0, x1, z1, fn) {
    for (let i = Math.floor(x0 / CS); i <= Math.floor(x1 / CS); i++) for (let j = Math.floor(z0 / CS); j <= Math.floor(z1 / CS); j++)
      for (const o of this.map.get(i * 4096 + j) || []) if (!o.off && o.x0 < x1 && o.x1 > x0 && o.z0 < z1 && o.z1 > z0 && fn(o)) return true;
    return false;
  }
  // Push a circle out of everything; returns the summed push.
  resolve(p, r) {
    let px = 0, pz = 0, tag, soft = true, rec = null;
    for (let it = 0; it < 2; it++) this.hits(p.x - r, p.z - r, p.x + r, p.z + r, o => {
      let dx, dz, d;
      if (o.r) { dx = p.x - o.cx; dz = p.z - o.cz; d = Math.hypot(dx, dz); const m = o.r + r - d; if (m > 0 && d > 1e-4) { dx = dx / d * m; dz = dz / d * m; } else return; }
      else {
        const cx = Math.max(o.x0, Math.min(p.x, o.x1)), cz = Math.max(o.z0, Math.min(p.z, o.z1));
        dx = p.x - cx; dz = p.z - cz; d = Math.hypot(dx, dz);
        if (d >= r) return;
        if (d > 1e-4) { dx *= (r - d) / d; dz *= (r - d) / d; } else {
          const e = [p.x - o.x0, o.x1 - p.x, p.z - o.z0, o.z1 - p.z], k = e.indexOf(Math.min(...e));
          dx = k === 0 ? -e[0] - r : k === 1 ? e[1] + r : 0; dz = k === 2 ? -e[2] - r : k === 3 ? e[3] + r : 0;
        }
      }
      p.x += dx; p.z += dz; px += dx; pz += dz; tag = o.tag || tag; if (!o.soft) soft = false; if (o.rec) rec = o.rec;
    });
    return {x: px, z: pz, tag, soft: soft && !!tag, rec};
  }
}

// ------------------------------------------------------- merged static mesh
class Static {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, n, col, t, uv) {
    // long faces are cut up so they can follow a winding street
    const k = this.p.length / 3, q = new T.Color(col), U = uv || [[a[0], a[2]], [b[0], b[2]], [c[0], c[2]], [d[0], d[2]]], len = (u, v) => Math.hypot(u[0] - v[0], u[2] - v[2]), lu = Math.max(len(a, b), len(d, c)), lv = Math.max(len(a, d), len(b, c)), S = Math.min(lu, lv) > 40 ? (Math.max(lu, lv) > 1000 ? 80 : 20) : 7, nu = Math.max(1, Math.ceil(lu / S - .01)), nv = Math.max(1, Math.ceil(lv / S - .01));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const s = i / nu, r = j / nv, m = e => (e[0] * (1 - s) + e[1] * s) * (1 - r) + (e[3] * (1 - s) + e[2] * s) * r; for (const o of [0, 1, 2]) this.p.push(m([a[o], b[o], c[o], d[o]])); this.n.push(...n); this.c.push(q.r, q.g, q.b, t / 16); this.u.push(m(U.map(v => v[0])), 1 - m(U.map(v => v[1]))); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = k + j * (nu + 1) + i, w = nu + 1; this.i.push(o, o + 1, o + w + 1, o, o + w + 1, o + w); }
  }
  flat(x0, z0, x1, z1, y, col, t, swap) {
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], col, t, swap && [[z1, x0], [z1, x1], [z0, x1], [z0, x0]]);
  }
  box(x0, y0, z0, x1, y1, z1, col, t, top = col, tt = t) {
    const L = x1 - x0, D = z1 - z0;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, t, [[0, y0], [L, y0], [L, y1], [0, y1]]);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, t, [[0, y0], [L, y0], [L, y1], [0, y1]]);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, t, [[0, y0], [D, y0], [D, y1], [0, y1]]);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, t, [[0, y0], [D, y0], [D, y1], [0, y1]]);
    this.flat(x0, z0, x1, z1, y1, top, tt, D > L);
  }
  mesh(mat) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 4));
    g.setIndex(this.i);
    const m = new T.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false;
    return m;
  }
}
const [PLAIN, WALL, , WOOD, BRICK, SHUT, , PAVE, , GLOW, METAL, STONE, GRASS, ASPHALT, WATER, , KERB] = Array.from({length: 17}, (_, i) => i);
// on, or hanging over, a street's carriageway
const asphalt = (x, z, m = 1.1) => roads.some(r => !r.alley && Math.abs((r.v ? x : z) - r.c) < r.w / 2 + m && (r.v ? z : x) > r.a - 2 && (r.v ? z : x) < r.b + 2);
export const sidewalk = r => r.alley ? .35 : /Malioboro|Margo Mulyo|Margo Utomo/.test(r.name) ? 7.5 : r.main ? 3 : 2;

export class City {
  constructor(scene) { this.scene = scene; this.col = new Colliders(); this.types = {}; this.recs = []; this.far = []; this.lights = []; this.food = []; this.steam = []; this.crowd = []; this.contact = []; this.humps = []; this.tips = []; this.q = 1; this.last = new T.Vector3(1e9, 0, 0); this.lastDir = new T.Vector2(); }

  async load(url, onProgress) {
    const gl = await new GLTFLoader().loadAsync(url, onProgress);
    gl.scene.updateMatrixWorld(true);
    gl.scene.traverse(o => {
      if (!o.isMesh) return;
      const e = o.userData, g = o.geometry;
      g.computeBoundingBox();
      this.types[o.name] = {kit: /^ruko\d+$/.test(o.name), people: JSON.parse(e.people || '[]'), name: o.name, geo: g, kind: e.kind, w: e.w || 0, d: e.d || 0, h: g.boundingBox.max.y, r: e.r, signs: JSON.parse(e.signs || '[]'), recs: []}; { const b = g.boundingBox, w = b.max.x - b.min.x, d = b.max.z - b.min.z; if (/^(kaki|motorp|lalin)$/.test(e.kind) && Math.max(w, d) < 6 && b.max.y > .3) this.types[o.name].sh = [w * .62, d * .62, (b.max.x + b.min.x) / 2, (b.max.z + b.min.z) / 2]; else if (e.kind === 'pohon') this.types[o.name].sh = [.7, .7, 0, 0]; }
    });
  }

  // Put one prototype in the world. rot 0 faces +z (south).
  place(name, x, z, rot = 0, {color = WHITE, y = 0, s = 1, text, seed: k = rnd()} = {}) {
    const t = this.types[name], c = Math.cos(rot) * s, n = Math.sin(rot) * s;
    const r = {x, z, m: new Float32Array([c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, x, y, z, 1]), c: color};
    if (name === 'klx' && moto.ok) r.c = new T.Color((this.parked = (this.parked || 0) + 5) % COMBO.length, 0, 0); // neighbours never match
    t.recs.push(r); const top = t.kit ? Kit.size(x, z, t.h).H : 1e9, cart = /^(gerobak|sate|martabak|kios|ronde|angkringan)$/.test(name);
    r.aux = [.08 + .88 * hash(x, z, 31) ** 1.2, hash(x, z, 32), 0]; if (cart) { r.m[5] = s * (.95 + .13 * hash(x, z, 33)); r.aux[2] = (hash(x, z, 34) - .5) * 2.2; r.c = CARTS[Math.floor(hash(x, z, 35) * CARTS.length)]; } // same footprint, another height, paint and age
    if (t.board) this.place('plang', x + t.board.x * c + t.board.z * n, z - t.board.x * n + t.board.z * c, rot, {y, s, seed: k}); if (TIPS.test(name)) { r.cols = []; r.t = t; r.sg = []; }
    t.signs.forEach(([a, b, h, sw, sh, sr, kind], i) => {
      if (kind === 'none' || (kind === 'mural' && rnd() > .34)) return;
      if (h * s + sh / 2 > top + 1.1 || (t.kit && kind === 'mural' && h + sh / 2 > top)) return; if (cart) h *= r.m[5] / s;
      const lx = a, lz = -b;
      this.signs.add(x + lx * c + lz * n, y + h * s, z - lx * n + lz * c, rot + sr * PI / 180, sw * s, sh * s, rectFor(kind, (k * 7.31 + i * .37) % 1, kind === 'jalan' || kind === 'gang' ? text : null, sh / sw)); r.sg?.push(this.signs.list[this.signs.list.length - 1]);
    });
    for (const [a, b, h, pr, pose] of t.people) this.person(x + a * c - b * n, z - a * n - b * c, rot + pr * PI / 180, pose, y + h * s, r);
    return r;
  }
  // One of the realistic figures, standing, sitting or cast in bronze.
  person(x, z, rot, pose = 'stand', y = 0, own = null) { // own: the stall, becak or porch they are part of
    const k = pose === 'statue' ? 0 : Math.floor(rnd() * 9), c = Math.cos(rot), n = Math.sin(rot), s = pose === 'statue' ? 1.15 : .96 + rnd() * .07;
    this.crowd.push({own, x, z, id: pose + k, pose, k, m: new Float32Array([c * s, 0, -n * s, 0, 0, s, 0, 0, n * s, 0, c * s, 0, x, y, z, 1])});
  }
  foot(name, x, z, rot, pad = 0) {
    const t = this.types[name], a = t.w / 2 + pad, d = t.d + pad, c = Math.round(Math.cos(rot)), s = Math.round(Math.sin(rot));
    // local box x[-a,a] z[-d,pad]
    const X = [-a * c + pad * s, a * c + pad * s, -a * c - d * s, a * c - d * s], Z = [a * s + pad * c, -a * s + pad * c, a * s - d * c, -a * s - d * c];
    return [x + Math.min(...X), z + Math.min(...Z), x + Math.max(...X), z + Math.max(...Z)];
  }
  building(name, x, z, rot, o = {}) {
    const f = this.foot(name, x, z, rot, -.15);
    if (!o.force && this.col.hits(...f, () => true)) return false;
    this.col.box(...f, 'gedung');
    const color = o.color || pick(WALLS), t = this.types[name];
    this.place(name, x, z, rot, {...o, color});
    if (t.kind !== 'landmark') {
      const b = t.geo.boundingBox, cx = (f[0] + f[2]) / 2, cz = (f[1] + f[3]) / 2;
      const h = t.kit ? Kit.size(x, z, t.h).H : Math.min(t.h, t.kind === 'masjid' ? 9 : t.h) * .9;
      this.far.push({x: cx, z: cz, c: color, m: new Float32Array([f[2] - f[0], 0, 0, 0, 0, h, 0, 0, 0, 0, f[3] - f[1], 0, cx, h / 2, cz, 1]), R: RADIUS[t.kind]});
      void b;
    }
    const lx = Math.sin(rot), lz = Math.cos(rot);
    if (GLOWS.test(name)) this.light(x + lx * 2.2, z + lz * 2.2, 6.5, 255, 226, 186, .72);
    else if (name === 'mal') { this.light(x + lx * 5, z + lz * 5, 20, 255, 226, 190, 1); this.light(x + lx * 10, z + lz * 10, 22, 120, 130, 255, .8); }
    else if (name === 'spbu') this.light(x - lx * 6, z - lz * 6, 17, 235, 244, 255, .6);
    else if (name === 'minimarket') this.light(x + lx * 3, z + lz * 3, 11, 255, 236, 200, 1);
    else if (name === 'hotel') this.light(x + lx * 4, z + lz * 4, 16, 255, 205, 130, .9);
    else if (/limasan|kampung|joglo|kos|minimalis|indis|masjid|jengki|bata|gebyok|langgar/.test(name)) this.light(x + lx * .5 - lx * 2, z + lz * .5 - lz * 2, 5, 255, 190, 110, .5);
    return true;
  }
  light(x, z, r, R, G, B, a) { this.lights.push([x, z, r, R, G, B, a]); }

  build() {
    this.boards(); this.signs = new SignMesh(2000); this.kit = new Kit(this.scene);
    const S = this.st = new Static();
    this.reserveRoads();
    this.ground(S);
    this.landmarks(S);
    for (const b of blocks) this.block(b);
    this.streets();
    this.finish(S);
  }

  ground(S) {
    const B = BOUNDS;
    S.flat(-3000, -3400, RIVER_X - 32, 3400, -.35, '#3f5a2c', GRASS); S.flat(RIVER_X + 32, -3400, 3000, 3400, -.35, '#3f5a2c', GRASS);
    const TONE = {kampung: '#6b6152', ruko: '#7a746a', malioboro: '#8a8378', kotabaru: '#51653a', pinggir: '#5f6a42', kali: '#6b6152', alun_utara: '#7a8048', alun_kidul: '#80854e', kraton: '#a08e6c', gading: '#6b6152', krapyak: '#8a8070', kampus: '#50693a', stadion: '#77716a', pasar: '#857d70', nol_barat: '#857d70', nol_timur: '#857d70', stasiun: '#77716a', sekolah: '#7c7362'};
    const T0 = {kotabaru: GRASS, pinggir: GRASS, alun_utara: GRASS, alun_kidul: GRASS, kampus: GRASS, malioboro: PAVE, pasar: PAVE, nol_barat: PAVE, nol_timur: PAVE, krapyak: PAVE};
    for (const b of blocks) {
      const c = TONE[b.zone], t = T0[b.zone] ?? STONE;
      if (b.zone === 'kali') { S.flat(b.x0, b.z0, RIVER_X - 32, b.z1, -.02, c, t); S.flat(RIVER_X + 32, b.z0, b.x1, b.z1, -.02, c, t); } else S.flat(b.x0, b.z0, b.x1, b.z1, -.02, c, t);
    }
    // river: stepped banks and water
    const z0 = -1400, z1 = 1400, w = RIVER_W / 2;
    S.flat(RIVER_X - w, z0, RIVER_X + w, z1, -6, '#1d3a44', WATER);
    for (const s of [-1, 1]) {
      const X = k => RIVER_X + s * k, wall = (k, y0, y1, col) => S.quad([X(k), y0, s > 0 ? z0 : z1], [X(k), y0, s > 0 ? z1 : z0], [X(k), y1, s > 0 ? z1 : z0], [X(k), y1, s > 0 ? z0 : z1], [-s, 0, 0], col, STONE, [[z0, y0], [z1, y0], [z1, y1], [z0, y1]].map(([a, b2]) => [a, b2]));
      wall(w, -6.2, -4.2, '#6a665e'); S.flat(Math.min(X(w), X(32)), z0, Math.max(X(w), X(32)), z1, -4.2, '#6f675a', STONE); wall(32, -4.2, 0, '#7a7468');
      for (const b of blocks) if (b.zone === 'kali') {
        const a = b.z0 + this.halfAt(b.x0 + 80, b.z0), e = b.z1 - this.halfAt(b.x0 + 80, b.z1);
        S.box(Math.min(X(32), X(32.4)), 0, a, Math.max(X(32), X(32.4)), .95, e, '#d8d2c4', WALL);
        this.col.box(X(16), a, X(32.5), e, 'pagar');
      }
    }
    this.col.box(RIVER_X - 17, -1400, RIVER_X + 17, -1010, 'kali');
    // roads
    for (const r of roads) {
      const h = r.w / 2, A = r.alley ? '#6a645c' : '#565860';
      if (r.v) S.flat(r.c - h, r.a - 5, r.c + h, r.b + 5, r.alley ? -.004 : 0, A, r.alley ? PAVE : ASPHALT);
      else S.flat(r.a - 5, r.c - h, r.b + 5, r.c + h, r.alley ? -.004 : 0, A, r.alley ? PAVE : ASPHALT);
    }
    // sidewalks, kerbs, lane paint, per edge
    for (const e of edges) {
      const r = e.road;
      if (r.alley) continue;
      const v = r.v, h = r.w / 2, sw = sidewalk(r), t0 = v ? Math.min(e.a.z, e.b.z) : Math.min(e.a.x, e.b.x), t1 = t0 + e.len;
      const lo = v ? (e.a.z < e.b.z ? e.a : e.b) : (e.a.x < e.b.x ? e.a : e.b), hi = other(e, lo);
      const a = t0 + (v ? lo.hh : lo.hw), b = t1 - (v ? hi.hh : hi.hw);
      if (b - a < 1) continue;
      const mal = sw > 5;
      for (const s of [-1, 1]) {
        this.kit.walks.push({v, c: r.c, s, a, b, h, sw});
        const k0 = r.c + s * h, k1 = r.c + s * (h + .28), k2 = r.c + s * (h + sw);
        const mk = (p, q, y, col, t, tc, tt) => v ? S.box(Math.min(p, q), -.05, a, Math.max(p, q), y, b, col, t, tc, tt) : S.box(a, -.05, Math.min(p, q), b, y, Math.max(p, q), col, t, tc, tt);
        mk(k0, k1, .17, '#ffffff', KERB); mk(k1, k2, .15, mal ? '#8d8276' : '#857c70', PAVE);
        if (mal) { const m = r.c + s * (h + 2.1), n2 = r.c + s * (h + 2.5); v ? S.flat(Math.min(m, n2), a, Math.max(m, n2), b, .172, '#d8b13a', PAVE) : 0; }
        // edge line
        const l0 = r.c + s * (h - .32), l1 = r.c + s * (h - .20);
        v ? S.flat(Math.min(l0, l1), a, Math.max(l0, l1), b, .014, '#cfccc0', PLAIN) : S.flat(a, Math.min(l0, l1), b, Math.max(l0, l1), .014, '#cfccc0', PLAIN);
      }
      for (let t = a + 5; t < b - 5; t += 6) v ? S.flat(r.c - .07, t, r.c + .07, t + 2.6, .014, '#e0ddd0', PLAIN) : S.flat(t, r.c - .07, t + 2.6, r.c + .07, .014, '#e0ddd0', PLAIN);
      for (let t = a + 7; t < b - 4; t += 13) for (const s of [-1, 1]) { const g0 = r.c + s * (h - .16), g1 = r.c + s * (h + .02); v ? S.flat(Math.min(g0, g1), t, Math.max(g0, g1), t + .7, .02, '#15161a', SHUT) : S.flat(t, Math.min(g0, g1), t + .7, Math.max(g0, g1), .02, '#15161a', SHUT, 1); }
      for (let t = a + 9 + rnd() * 20; t < b - 6; t += 24 + rnd() * 34) {
        const o = r.c + (rnd() - .5) * (h * 1.3), u = rnd();
        const F = (L, W, y, col, ty) => v ? S.flat(o - W / 2, t, o + W / 2, t + L, y, col, ty) : S.flat(t, o - W / 2, t + L, o + W / 2, y, col, ty);
        if (u < .34) { F(.72, .72, .010, '#25262a', METAL); F(.56, .56, .014, '#3a3c42', SHUT); } // manhole
        else if (u < .62) F(1.4 + rnd() * 2.4, .9 + rnd() * .9, .007, '#2c2d32', ASPHALT); // patch
        else if (u < .74) for (const k of [-.4, .4]) { const q2 = o + k; v ? S.flat(q2 - .07, t, q2 + .07, t + 6, .008, '#1b1b1e', PLAIN) : S.flat(t, q2 - .07, t + 6, q2 + .07, .008, '#1b1b1e', PLAIN); } // skid marks
      }
      for (const [end, d] of [[a, 1], [b, -1]]) {
        const nd = d > 0 ? lo : hi;
        if (nd.main < 2) continue;
        for (let k = -h + .55; k < h - .4; k += .95) { // zebra crossing
          const p = end + d * .5, q = end + d * 2.9;
          v ? S.flat(r.c + k, Math.min(p, q), r.c + k + .5, Math.max(p, q), .016, '#dedbd0', PLAIN) : S.flat(Math.min(p, q), r.c + k, Math.max(p, q), r.c + k + .5, .016, '#dedbd0', PLAIN);
        }
      }
    }
    for (const e of edges) if (e.road.alley && e.len > 40) for (const k of [.3, .7]) { // speed humps
      const r = e.road, t = (r.v ? Math.min(e.a.z, e.b.z) : Math.min(e.a.x, e.b.x)) + e.len * k; this.humps.push({v: r.v, c: r.c, t: t + .2});
      r.v ? S.box(r.c - 2.3, -.01, t, r.c + 2.3, .05, t + .4, '#ffffff', KERB) : S.box(t, -.01, r.c - 2.3, t + .4, .05, r.c + 2.3, '#ffffff', KERB);
    }
    // bridges over the river
    for (const r of roads) if (!r.v && !r.alley && r.a < RIVER_X && r.b > RIVER_X) {
      const h = r.w / 2 + sidewalk(r);
      S.box(RIVER_X - 33, -.8, r.c - h, RIVER_X + 33, -.03, r.c + h, '#8a857a', STONE);
      for (const s of [-1, 1]) {
        const z = r.c + s * (h - .15);
        S.box(RIVER_X - 32, .95, z - .08, RIVER_X + 32, 1.07, z + .08, '#1e5a3c', METAL);
        for (let x = -32; x <= 32; x += 4) S.box(RIVER_X + x - .14, 0, z - .14, RIVER_X + x + .14, 1.25, z + .14, '#efe6d2', WALL);
        this.col.box(RIVER_X - 33, r.c + s * h - .1, RIVER_X + 33, r.c + s * h + .4 * s, 'jembatan');
        S.box(RIVER_X + s * 18 - 1, -6.2, r.c - h, RIVER_X + s * 18 + 1, -.5, r.c + h, '#8a857a', STONE);
      }
    }
    // railway
    S.flat(-1500, RAIL_Z - 3.4, 1500, RAIL_Z + 3.4, -.008, '#5a544c', STONE);
    for (let x = -700; x < 780; x += .85) S.box(x, -.02, RAIL_Z - 1.2, x + .24, .03, RAIL_Z + 1.2, '#4a4038', WOOD);
    for (const s of [-1, 1]) S.box(-1500, 0, RAIL_Z + s * .72 - .04, 1500, .10, RAIL_Z + s * .72 + .04, '#9aa0a6', METAL);
    for (const r of roads) if (r.v && r.a < RAIL_Z && r.b > RAIL_Z) for (const s of [-1, 1]) {
      const h = r.w / 2 + .5, z = RAIL_Z + s * 5.2;
      S.box(r.c - s * h - .22, 0, z - .22, r.c - s * h + .22, 1.4, z + .22, '#f2c230', METAL);
      for (let k = 0; k < 7; k++) S.box(r.c - s * h - .06, 1.3 + k * .8, z - .05, r.c - s * h + .06, 2.1 + k * .8, z + .05, k % 2 ? '#e8e4da' : '#c8241f', PLAIN);
      this.col.circle(r.c - s * h, z, .3, 'palang');
    }
    // rice field banks outside the ring road
    for (let i = 0; i < 26; i++) { const z = -1040 - i * 22; S.box(-900, -.35, z, 970, -.12, z + .7, '#5b5233', GRASS); S.box(-900, -.35, 1000 + i * 22, 970, -.12, 1000 + i * 22 + .7, '#5b5233', GRASS); }
    const E = 646, F = 716;
    this.col.box(-E - 40, -1400, -E, 1400, 'batas'); this.col.box(F, -1400, F + 40, 1400, 'batas'); this.col.box(-900, -1060, 900, -1021, 'batas'); this.col.box(-900, 981, 900, 1020, 'batas');
    void B;
  }
  halfAt(x, z) { const r = roads.find(q => !q.v && q.c === z && q.a <= x && q.b >= x); return r ? r.w / 2 + sidewalk(r) : 0; }

  landmarks(S) {
    const L = (n, x, z, rot, box) => { this.place(n, x, z, rot); if (box) this.col.box(...(box === true ? this.foot(n, x, z, rot) : box), n); };
    L('tugu', 0, -680, 0, [-3, -683, 3, -677]);
    this.light(0, -680, 26, 255, 225, 170, 1);
    L('stasiun', -205, -432 + 24, 0, true); this.light(-205, -402, 26, 255, 210, 140, .9);
    L('beringharjo', 15.5, -106, -PI / 2, true); this.light(12, -106, 16, 255, 205, 130, .9);
    L('vredeburg', 17, -42, -PI / 2, [19, -73, 34, -11]); this.light(13, -42, 20, 255, 215, 150, .9);
    L('bni', -27, 9.5, PI, true); L('kantorpos', 35, 9.5, PI, true); this.light(0, 0, 30, 255, 210, 140, .8);
    // north square with its twin banyans
    for (const [z, d] of [[225, 11], [570, 11]]) for (const s of [-1, 1]) { this.place('beringin', s * d, z); this.col.box(s * d - 4.9, z - 4.9, s * d + 4.9, z + 4.9, 'beringin'); }
    for (const z of [225, 570]) { S.flat(-3.5, z - 60, 3.5, z + 55, .004, '#b09a72', STONE); { const e = z < 400 ? 77 : 57; S.flat(-e, z - 3.5, e, z + 3.5, .003, '#b09a72', STONE); } }
    // kraton: walls, gate, halls
    const wall = (x0, z0, x1, z1, h = 4.2) => { S.box(x0, 0, z0, x1, h, z1, '#f4f0e6', WALL); S.box(x0 - .15, h, z0 - .15, x1 + .15, h + .3, z1 + .15, '#d8d2c4', PLAIN); this.col.box(x0, z0, x1, z1, 'tembok'); };
    L('pagelaran', 0, 348, PI, [-23, 314, 23, 347]); void 0;
    wall(-112, 356, -10, 357.4); wall(10, 356, 112, 357.4); wall(-112, 356, -110.6, 488); wall(110.6, 356, 112, 488); wall(-112, 486.6, -10, 488); wall(10, 486.6, 112, 488);
    L('regol', 0, 361, PI); L('regol', 0, 483, 0);
    for (const s of [-1, 1]) { this.col.box(s * 3.4, 353, s * 9, 361, 'regol'); this.col.box(s * 3.4, 480, s * 9, 488, 'regol'); }
    for (const [x, z, r] of [[-40, 392, 0], [40, 392, 0], [-75, 440, PI / 2], [75, 440, -PI / 2], [-32, 446, 0], [32, 446, 0], [-80, 395, 0], [80, 395, 0]]) this.building('joglo', x, z, r, {force: 1});
    for (let i = 0; i < 16; i++) { const x = (i % 2 ? 1 : -1) * (14 + 11 * (i >> 1)); this.place('pohon0', x, 370 + (i % 3) * 3, i); if (Math.abs(x) < 100) this.place('lampu_malioboro', x, 420, 0); }
    for (const [x, z, q] of [[0, 306, 30], [-22, 312, 18], [22, 312, 18], [0, 335, 26], [0, 372, 20], [0, 440, 40], [-60, 420, 34], [60, 420, 34], [0, 494, 18], [0, 225, 26], [0, 570, 30]]) this.light(x, z, q, 255, 205, 130, .8);
    // south gate in the old city wall
    L('plengkung', 0, 720, 0); for (const s of [-1, 1]) { this.col.box(s * 3.5, 715.4, s * 9.8, 724.6, 'plengkung'); this.col.box(s * 7.4, 710, s * 9.8, 727, 'plengkung'); }
    wall(-124, 718, -10, 722, 5.6); wall(10, 718, 188, 722, 5.6); this.light(0, 728, 14, 255, 220, 160, .9); this.light(0, 712, 12, 255, 220, 160, .7);
    L('krapyak', 0, 880, 0, [-9, 872, 9, 888]); this.light(0, 880, 26, 255, 190, 120, .9); this.col.box(-34, 846, -33.8, 846.2);
    L('balairung', 435, -888, 0, true); this.light(435, -876, 32, 255, 220, 160, .8);
    { this.place('stadion', 360, -523, 0, {s: .56}); this.col.box(335, -556.5, 385, -523.2, 'stadion'); this.light(360, -540, 40, 225, 238, 255, 1); }
    L('sekolah', 452, -556, 0, true); L('sekolah', -360, 632, 0, true);
    for (const [x, z, r] of [[-136, -200, PI / 2], [-22.5, -205, PI / 2], [518, -610, -PI / 2], [-22.5, -590, PI / 2], [-272, -345, -PI / 2], [368.6, -205, -PI / 2], [22.5, -330, -PI / 2]])
      for (let i = 0; i < 24; i++) { const Z = z + (i % 2 ? 1 : -1) * i * 2; if (this.clear('hotel', x, Z, r) && this.building('hotel', x, Z, r)) break; }
    for (const [n, x, z, r] of [['mal', 16.5, -212, -PI / 2], ['mal', -520, -671, PI * 0 + PI], ['mal', 610, 9.5, PI], ['spbu', -633 + 24, -300, PI / 2 * 0 - PI / 2], ['spbu', 610, -669.5, PI], ['spbu', -560, 809.5, PI], ['spbu', 518, 380, -PI / 2], ['spbu', -200, -690, 0], ['spbu', 370, 700, -PI / 2]])
      for (let i = 0; i < 40; i++) { const e = (i % 2 ? 1 : -1) * i * 2.2, s = Math.abs(Math.sin(r)) > .5, X = x + (s ? 0 : e), Z = z + (s ? e : 0); if (this.clear(n, X, Z, r) && this.building(n, X, Z, r)) break; }
    this.place('monumen', -18.5, -15.5, .6); this.col.box(-23, -19, -14, -12, 'monumen'); this.light(-18, -15, 9, 255, 225, 170, .9);
    this.place('airmancur', 435, -853, 0); this.col.circle(435, -853, 4.8, 'air'); this.light(435, -853, 11, 150, 215, 255, .8); this.place('airmancur', 0, 838, 0); this.col.circle(0, 838, 4.8, 'air'); this.light(0, 838, 11, 150, 215, 255, .8);
    for (const [x, z, t] of [[10.5, -388, 'Jl. Malioboro'], [-10.5, -150, 'Jl. Malioboro'], [10.5, -10, 'Titik Nol Km']]) { this.place('papannama', x, z, 0, {text: t}); this.col.box(x - 1.2, z - .3, x + 1.2, z + .3, 'papan'); }
    for (const [x, z, r] of [[-350, -780, 0], [-520, -90, 0], [-205, 90, PI], [590, 210, 0], [-360, 380, 0], [590, 700, 0], [60, -900, 0], [-540, 560, 0], [430, 230, 0], [-60, 690, 0]])
      for (let i = 0; i < 60; i++) { const a = i * 2.4, q = i * 1.3, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; if (this.clear('masjid', X, Z, r) && this.building('masjid', X, Z, r)) break; }
  }

  reserveRoads() { // keep every carriageway and pavement clear of buildings
    this.res = new Colliders();
    for (const r of roads) { const h = r.w / 2 + sidewalk(r) - .4; r.v ? this.res.box(r.c - h, r.a - 8, r.c + h, r.b + 8) : this.res.box(r.a - 8, r.c - h, r.b + 8, r.c + h); }
    for (const q of [[-34, 846, 34, 914], [-9, -9, 9, 9]]) this.res.box(...q);
    this.res.box(-1500, RAIL_Z - 7, 1500, RAIL_Z + 7);
    this.res.box(RIVER_X - 33.5, -1400, RIVER_X + 33.5, 1400);
    this.res.box(-275, -412, -135, -400); this.res.box(396, -890, 474, -844); this.res.box(326, -574, 394, -506); this.res.box(9, -140, 20, 0);
  }
  clear(name, x, z, rot) { return !this.res.hits(...this.foot(name, x, z, rot, -.1), () => true); }

  block(b) {
    const z = b.zone;
    if (z.startsWith('alun')) return this.square(b);
    if (z === 'kraton') return;
    const pools = {
      malioboro: ['ruko0', 'ruko2', 'ruko3', 'ruko5', 'ruko7', 'ruko6', 'ruko4', 'ruko8', 'ruko9', 'ruko10', 'ruko11', 'batik', 'batik', 'kafe', 'ruko10', 'ruko12'], ruko: ['ruko0', 'ruko1', 'ruko2', 'ruko3', 'ruko4', 'ruko5', 'ruko6', 'ruko7', 'ruko8', 'ruko9', 'ruko10', 'ruko11', 'ruko12', 'ruko13', 'minimarket', 'kos', 'warteg', 'bengkel', 'losmen', 'kafe', 'jengki', 'batik'],
      kampung: ['limasan', 'kampung', 'minimalis', 'ruko1', 'ruko3', 'ruko6', 'kos', 'limasan', 'joglo', 'ruko0', 'warung', 'jengki', 'jengki', 'bata', 'gebyok', 'warteg', 'bengkel', 'langgar', 'ruko13', 'ruko9'], kotabaru: ['indis', 'indis', 'indis', 'minimalis', 'jengki', 'kafe', 'losmen', 'ruko10', 'minimarket'],
      pinggir: ['limasan', 'joglo', 'kampung', 'minimalis', 'ruko1', 'ruko3', 'warung', 'minimarket', 'gebyok', 'bata', 'bengkel', 'warteg', 'jengki'],
    };
    const pool = pools[z] || ({kali: pools.ruko, gading: pools.kampung, krapyak: pools.pinggir, kampus: pools.kotabaru, stadion: pools.ruko, sekolah: pools.kampung, stasiun: pools.ruko})[z] || pools.ruko;
    const gang = ['kampung', 'kampung', 'limasan', 'kos', 'minimalis', 'warung', 'ruko1', 'bata', 'gebyok', 'jengki', 'langgar', 'ruko13'];
    const run = (v, line, a, e, face, list, dens = 1) => {
      let t = a + .3, guard = 0;
      while (t < e - 3 && guard++ < 200) {
        let n = pick(list); const w = this.types[n].w;
        if (n === 'minimarket' && rnd() < .55) { n = pick(list.filter(q => q !== 'minimarket')); }
        const ww = this.types[n].w, gap = /ruko/.test(n) ? .05 : .9;
        if (t + ww > e) { if (guard > 190) break; t += 1.5; continue; }
        const mid = t + ww / 2, x = v ? line : mid, zz = v ? mid : line;
        if (rnd() > dens) { this.tree(x - Math.sin(face) * 3, zz - Math.cos(face) * 3); t += 6; continue; }
        if (this.clear(n, x, zz, face) && this.building(n, x, zz, face)) t += ww + gap; else t += 1.7;
        void w;
      }
    };
    const sw = r => r.w / 2 + sidewalk(r), d = z === 'pinggir' ? .8 : .97, s = b.side;
    if (s.w) run(true, b.x0 + sw(s.w), b.z0, b.z1, -PI / 2, pool, d);
    if (s.e) run(true, b.x1 - sw(s.e), b.z0, b.z1, PI / 2, pool, d);
    if (s.n) run(false, b.z0 + sw(s.n), b.x0, b.x1, PI, pool, d);
    if (s.s) run(false, b.z1 - sw(s.s), b.x0, b.x1, 0, pool, d);
    for (const x of b.cutX) { run(true, x - 2.7, b.z0, b.z1, PI / 2, gang, .93); run(true, x + 2.7, b.z0, b.z1, -PI / 2, gang, .93); }
    for (const y of b.cutZ) { run(false, y - 2.7, b.x0, b.x1, 0, gang, .93); run(false, y + 2.7, b.x0, b.x1, PI, gang, .93); }
    if (z === 'kali') for (const k of [-1, 1]) for (let q = b.z0 + 14; q < b.z1 - 14; q += 12.6) {
      if (rnd() < .85) this.place('rumah_kali', RIVER_X + k * 21.5, q, -k * PI / 2, {y: -4.2}); else this.place(pick(TREES), RIVER_X + k * 24, q, rnd() * 6, {y: -4.2});
      if (rnd() < .5) this.light(RIVER_X + k * 19, q, 7, 255, 190, 110, .5);
    }
    // back yards
    for (let x = b.x0 + 16; x < b.x1 - 14; x += 9.5) for (let y = b.z0 + 16; y < b.z1 - 14; y += 9.5) {
      const px = x + rnd() * 3, pz = y + rnd() * 3;
      if (z !== 'kotabaru' && z !== 'pinggir' && rnd() < .56) { const n = pick(['kampung', 'limasan', 'kampung']), r = Math.floor(rnd() * 4) * PI / 2; if (this.clear(n, px, pz, r)) this.building(n, px, pz, r); } else if (rnd() < .28) this.drop(pick(['jemuran', 'jemuran', 'kucing', 'sampah', 'onthel', 'tiangbendera']), px, pz, rnd() * 6, 1.1); else this.tree(px, pz, .8);
    }
  }
  // small yard and pavement furniture, only where it fits
  drop(n, x, z, rot, r, y = 0) { if (this.col.hits(x - r, z - r, x + r, z + r, () => true) || this.res.hits(x - r, z - r, x + r, z + r, () => true)) return; const q = this.place(n, x, z, rot, {y}); this.col.circle(x, z, r * .8, n, q.cols && {rec: q}); }
  tree(x, z, p = 1) {
    if (rnd() > p || this.col.hits(x - 1, z - 1, x + 1, z + 1, () => true) || this.res.hits(x - .8, z - .8, x + .8, z + .8, () => true)) return;
    this.place(pick(TREES), x, z, rnd() * 6, {s: .85 + rnd() * .5}); this.col.circle(x, z, .28, 'pohon');
  }
  square(b) { // open squares: trees round the edge, food stalls, people
    const kid = b.zone === 'alun_kidul';
    for (let x = b.x0 + 8; x < b.x1 - 6; x += 9) for (const z of [b.z0 + 9, b.z1 - 9]) { if (Math.abs(x) < 9) continue; this.tree(x, z); if (rnd() < .55) this.stall(pick(['angkringan', 'gerobak', 'lesehan']), x + 4.2, z + (z < (b.z0 + b.z1) / 2 ? 5 : -5), rnd() < .5 ? 0 : PI); }
    for (const x of [-70, -40, 40, 70]) for (const k of [.3, .7]) { const z = b.z0 + (b.z1 - b.z0) * k; if (x > b.x0 && x < b.x1) { this.drop('pohonlampu', x, z, 0, 1.2); this.light(x, z, 6, 255, 205, 130, .7); this.drop('warungmeja', x + 5, z + 2, 0, 1.3); this.drop(pick(['sate', 'martabak', 'gerobak']), x + 5, z - 2.5, 0, 1.3); this.light(x + 5, z - 2, 6, 255, 200, 120, .8); this.steam.push([x + 5, 1.2, z - 2.5]); } }
    if (b.x0 < 0) for (const x of [-4.5, 4.5]) this.drop('tiangbendera', x, b.z0 + 16, 0, .4);
    for (let i = 0; i < (kid ? 70 : 40); i++) this.person(b.x0 + 14 + rnd() * (b.x1 - b.x0 - 28), b.z0 + 18 + rnd() * (b.z1 - b.z0 - 36), rnd() * 6);
    for (let x = b.x0 + 14; x < b.x1; x += 24) for (const z of [b.z0 + 6.5, b.z1 - 6.5]) this.lamp('lampu_malioboro', x, z, 0);
  }
  stall(n, x, z, rot) {
    if (this.col.hits(x - 1.6, z - 1.6, x + 1.6, z + 1.6, () => true)) return;
    this.place(n, x, z, rot); const s = Math.abs(Math.sin(rot)) > .5, a = n === 'lesehan' ? 2.9 : 1, b = n === 'lesehan' ? 1.8 : .8;
    this.col.box(x - (s ? b : a), z - (s ? a : b), x + (s ? b : a), z + (s ? a : b), n); this.light(x, z, n === 'lesehan' ? 8 : 6.5, 255, 200, 120, 1);
    if (n !== 'gerobak') this.food.push({x, z, n}); this.steam.push([x, 1.35, z]);
  }
  lamp(n, x, z, rot) {
    this.place(n, x, z, rot); this.col.circle(x, z, .16, 'tiang');
    if (n === 'lampu_malioboro') { this.light(x, z, 10, 255, 206, 146, .74); this.halo.push(x, 3.15, z, x, 3.92, z); }
    else { const s = Math.sin(rot), c = Math.cos(rot); this.light(x + s * 2.4, z + c * 2.4, 15, 255, 214, 160, 1); this.halo.push(x + s * 2.2, 7.95, z + c * 2.2); }
  }

  streets() {
    for (const e of edges) {
      const r = e.road, v = r.v, h = r.w / 2, sw = sidewalk(r), mal = sw > 5;
      const lo = v ? (e.a.z < e.b.z ? e.a : e.b) : (e.a.x < e.b.x ? e.a : e.b), t0 = v ? lo.z : lo.x;
      const at = (t, off) => v ? [r.c + off, t0 + t] : [t0 + t, r.c + off];
      const face = s => v ? (s > 0 ? -PI / 2 : PI / 2) : (s > 0 ? PI : 0); // look at the road from side s
      const free = (x, z, q = .5) => !this.col.hits(x - q, z - q, x + q, z + q, () => true);
      const river = (x) => Math.abs(x - RIVER_X) < 34;
      if (r.alley) {
        for (let t = 9; t < e.len - 6; t += 23) { const [x, z] = at(t, h + .1); this.light(x, z, 8, 255, 186, 104, .75); if (rnd() < .62) this.place('umbul', ...at(t + 7, 0), v ? 0 : PI / 2); if (rnd() < .3) this.drop('kucing', ...at(t + 3, h - .5), rnd() * 6, .3); if (free(x, z, .2)) this.lampAlley(x, z, face(1)); }
        continue;
      }
      const A = 5, Z = e.len - 5;
      for (let t = A + 4, i = 0; t < Z; t += mal ? 13 : 24, i++) for (const s of mal ? [-1, 1] : [i % 2 ? 1 : -1]) {
        const [x, z] = at(t, s * (h + (mal ? 1.0 : .7)));
        this.lamp(mal || /Pangurakan|Ngasem|Patehan/.test(r.name) ? 'lampu_malioboro' : 'lampu_jalan', x, z, mal ? (v ? PI / 2 : 0) : face(s));
      }
      if (/Malioboro|Margo Utomo|Margo Mulyo/.test(r.name)) for (let t = 24; t < e.len - 14; t += 39) { this.place('lampion', ...at(t, 0), v ? 0 : PI / 2); for (const s of [-1, 1]) this.col.circle(...at(t, s * 7.6), .16, 'tiang'); this.light(...at(t, 0), 10, 255, 120, 70, .45); }
      else if (r.w <= 9 && e.len > 60 && rnd() < .34) this.place('spanduk', ...at(e.len * .4, 0), v ? 0 : PI / 2);
      if (!mal) { // utility poles with sagging cables
        let prev = null;
        for (let t = A + 1; t < Z; t += 31) {
          const [x, z] = at(t, h + sw - .35);
          if (river(x) || !free(x, z, .15)) { prev = null; continue; }
          const pl = this.place('tiang_listrik', x, z, face(1)), tall = .90 + .24 * hash(x, z, 41), lx = (hash(x, z, 42) - .5) * .075, lz = (hash(x, z, 43) - .5) * .075; pl.m[5] = tall; pl.m[4] = lx; pl.m[6] = lz; const top = {x, z, k: tall, lx, lz}; this.col.circle(x, z, .2, 'tiang');
          const pin = (q, o, y) => [q.x + (v ? o : 0) + q.lx * y, y * q.k, q.z + (v ? 0 : o) + q.lz * y];
          if (prev) {
            for (const [i, [o, y]] of [[-.85, 8.45], [-.4, 8.45], [.4, 8.45], [.85, 8.45], [.6, 7.7], [-.6, 7.7], [.1, 6.4], [.15, 6.15], [-.12, 6.0], [.06, 5.75], [-.05, 5.5]].entries()) { const u = hash(x, z, 50 + i); if (i > 7 && u < .3) continue; this.kit.cable(pin(prev, o, y), pin(top, o, y + (i > 7 ? (u - .5) * .3 : 0)), i < 4 ? .45 + .25 * u : i < 6 ? .55 + .35 * u : .7 + 1.0 * u, i < 4 ? .012 : i < 6 ? .015 : .010 + .014 * u); }
          }
          for (let i = 0; i < 3; i++) { const u = hash(x, z, 70 + i), dt = (u - .5) * 22, [wx, wz] = at(t + dt, h + sw + .25); if (this.col.hits(wx - .1, wz - .1, wx + .1, wz + .1, o => o.tag === 'gedung')) this.kit.cable(pin(top, .1, 6.1), [wx - (v ? .3 : 0), 3.9 + .8 * hash(x, z, 75 + i), wz - (v ? 0 : .3)], .35 + .8 * u, .008 + .004 * u); }
          if (hash(x, z, 80) < .55) for (let i = 0; i < 4; i++) this.kit.cable(pin(top, .12, 5.9), pin(top, .12 + .10 * i, 5.72), .35 + .25 * hash(x, z, 81 + i), .010); // spare coils
          prev = top;
        }
      }
      for (const s of [-1, 1]) {
        const f = face(s);
        for (let t = A + 2.5; t < Z - 2; t += mal ? 3.1 : 5.4) {
          const u = rnd(), off = mal ? h + 1 + rnd() * (sw - 3) : h + sw * .55, [x, z] = at(t + rnd() * 1.4, s * off);
          if (river(x)) continue;
          if (mal) {
            if (u < .10) this.stall('angkringan', ...at(t, s * (h + 4.4)), f + PI / 2);
            else if (u < .16) this.stall('lesehan', ...at(t, s * (h + 5.2)), f);
            else if (u < .22) this.prop('bangku', ...at(t, s * (h + 2.9)), f + PI, .5);
            else if (u < .30) this.prop('pot_besar', ...at(t, s * (h + 2.9)), 0, .55);
            else if (u < .33) this.prop('tong', x, z, f, .4);
            else if (u < .42) this.prop(rnd() < .55 ? 'pohonlampu' : 'pohon0', ...at(t, s * (h + 1.6)), u * 60, .25);
            else if (u < .47) { const Q = at(t, s * (h + 5.6)); this.stall2(pick(['sate', 'martabak', 'kios', 'pengamen', 'ronde']), ...Q, f); } else if (u < .50) this.prop('onthel', ...at(t, s * (h + 2.7)), v ? 0 : PI / 2, .6, 1); else if (u < .80) this.person(x, z, rnd() * 6, 'stand', .15);
            if (rnd() < .07) { const big = rnd() >= .5 && h >= 4.5, q = at(t + 1, s * (h - (big ? .85 : .55))); this.prop(big ? 'andong' : 'becak', ...q, v ? (s > 0 ? PI : 0) : (s > 0 ? -PI / 2 : PI / 2), 1.1); }
          } else {
            if (u < .20) { for (let k = 0; k < 3 + rnd() * 3; k++) { const q = at(t + k * .95, s * (h + sw * .62)); if (free(...q, .4) && !asphalt(...q)) { this.place('klx', ...q, f + PI + .25, {color: pick(PAINT), y: .15}); this.col.circle(...q, .4, 'motor'); } } t += 3; }
            else if (u < .26) this.prop('gerobak', x, z, f, .9, 1);
            else if (u < .285) this.stall('angkringan', x, z, f + PI / 2);
            else if (u < .32) this.prop('tong', x, z, f, .4);
            else if (u < .50) this.prop(pick(TREES), ...at(t, s * (h + sw - .5)), u * 50, .25);
            else if (u < .62) this.person(x, z, rnd() * 6, 'stand', .15);
            else if (u < .645) this.prop('becak', ...at(t, s * (h - .55)), v ? (s > 0 ? PI : 0) : (s > 0 ? -PI / 2 : PI / 2), .9);
            else if (u < .652 && sw > 2.5) this.prop('barikade', ...at(t, s * (h + 1.0)), f, 1.0);
            else if (u < .665) this.prop('semak', x, z, 0, .3);
            else if (u < .70) this.stall2(pick(['sate', 'martabak', 'kios', 'ronde']), x, z, f);
            else if (u < .73) this.prop('warungmeja', x, z, 0, 1.0, 1);
            else if (u < .75) this.prop('atm', x, z, f, 1, 1);
            else if (u < .775) this.prop('gardu', ...at(t, s * (h + sw - .5)), f, .6, 1);
            else if (u < .81) this.prop('sampah', ...at(t, s * (h + sw - .7)), f, .7, 1);
            else if (u < .85) this.prop('onthel', x, z, f + .3, .5, 1);
            else if (u < .87) this.prop('kucing', x, z, u * 90, .3, 1);
            else if (u < .90) this.prop('tiangbendera', ...at(t, s * (h + sw - .5)), f, .3, 1);
            else if (u < .92) this.prop('kamboja', ...at(t, s * (h + sw - .5)), u * 50, .3);
          }
        }
        if (r.w >= 9 && e.len > 90 && rnd() < .22) { const [x, z] = at(e.len * .5 + 8, s * (h + sw * .5)); if (!river(x)) this.prop('halte', x, z, f, 2.2, 1); }
        if (e.len > 70 && rnd() < .16) { const [x, z] = at(e.len * .28, s * (h + sw - .2)); if (!river(x)) this.place('baliho', x, z, f + (v ? .5 : -.5) * s); }
      }
    }
    for (const n of nodes) {
      const V = n.out.find(e => e.road.v), H = n.out.find(e => !e.road.v);
      if (!V || !H) continue;
      const a = V.road, b = H.road, x = n.x + n.hw + .55, z = n.z + n.hh + .55;
      if (a.alley !== b.alley || (a.alley && b.alley)) {
        const g = a.alley ? a : b, m = a.alley ? b : a;
        for (const e of n.out) if (e.road === g && !m.alley) { // gateway over the alley mouth
          const o = other(e, n), d = g.v ? Math.sign(o.z - n.z) : Math.sign(o.x - n.x), k = m.w / 2 + sidewalk(m) + .9;
          const X = g.v ? n.x : n.x + d * k, Z = g.v ? n.z + d * k : n.z;
          this.place('gapura', X, Z, g.v ? 0 : PI / 2, {text: g.name, color: pick(WALLS)});
          for (const s of [-1, 1]) this.col.circle(X + (g.v ? s * 2.62 : 0), Z + (g.v ? 0 : s * 2.62), .34, 'gapura');
          this.light(X, Z, 6, 255, 200, 120, .7);
        }
        continue;
      }
      if (n.id !== undefined && !(n.x === 0 && n.z === -680)) {
        for (const [X, Z, r, text] of [[x, z, 0, b.name], [n.x - n.hw - .55, n.z - n.hh - .55, PI / 2, a.name]]) this.col.circle(X, Z, .12, 'papan_jalan', {rec: this.place('papan_jalan', X, Z, r, {text})});
      }
      if (n.out.length > 2 && a.w >= 8 && b.w >= 8) for (const [i, j, q] of [[1, 1, PI / 2], [-1, -1, -PI / 2], [1, -1, PI], [-1, 1, 0]]) {
        n.signal = true; const X = n.x + i * (n.hw + .6), Z = n.z + j * (n.hh + 1.3); this.place('lampu_merah', X, Z, q + PI); this.col.circle(X, Z, .16, 'tiang');
      }
    }
    // night-watch posts along the alleys, penjor by the kraton
    for (const e of edges) if (e.road.alley && e.len > 60 && rnd() < .34) {
      const r = e.road, m = r.v ? (e.a.z + e.b.z) / 2 : (e.a.x + e.b.x) / 2, x = r.v ? r.c + 2.8 : m, z = r.v ? m : r.c + 2.8, q = r.v ? -PI / 2 : PI;
      if (!this.col.hits(...this.foot('pos_ronda', x, z, q), () => true)) { this.place('pos_ronda', x, z, q); this.col.box(...this.foot('pos_ronda', x, z, q), 'pos'); this.light(x, z, 7, 255, 205, 130, .9); this.food.push({x, z, n: 'pos'}); }
    }
    for (let z = 310; z < 352; z += 9) for (const s of [-1, 1]) this.place('penjor', s * 27, z, s > 0 ? -PI / 2 : PI / 2);
    const field = (x, z) => { if (Math.abs(x - RIVER_X) < 40 || Math.abs(z - RAIL_Z) < 9) return; const u = rnd(); if (u < .93) this.place('padi', x, z, Math.floor(rnd() * 4) * PI / 2, {y: -.33}); else if (u < .955) { this.place('saung', x, z, rnd() * 6, {y: -.33}); this.light(x, z, 6, 255, 190, 110, .7); } };
    for (let k = 0; k < 6; k++) { for (let x = -640; x < 710; x += 6.5) { field(x, -1026 - k * 6.5); field(x, 986 + k * 6.5); } for (let z = -1000; z < 970; z += 6.5) { field(-652 - k * 6.5, z); field(722 + k * 6.5, z); } }
    for (let i = 0; i < 500; i++) { const a = rnd() * 6.283, x = 35 + Math.cos(a) * (735 + rnd() * 160), z = -20 + Math.sin(a) * (1060 + rnd() * 160); if (x < -660 || x > 730 || Math.abs(z + 20) > 1010) this.place(pick(TREES), x, z, rnd() * 6, {y: -.35, s: 1 + rnd() * .6}); }
  }
  stall2(n, x, z, rot) { if (this.col.hits(x - 1, z - 1, x + 1, z + 1, () => true)) return; this.place(n, x, z, rot, {y: .15}); this.col.circle(x, z, .95, n); this.light(x, z, 6.5, 255, 205, 130, .95); this.halo.push(x, 2.2, z); if (n !== 'kios' && n !== 'pengamen') this.steam.push([x, 1.3, z, n === 'sate' ? 2 : 1]); }
  prop(n, x, z, rot, r, y = 0) {
    if ((n === 'becak' || n === 'andong') && nodes.some(q => q.main && Math.abs(q.x - x) < q.hw + 13 && Math.abs(q.z - z) < q.hh + 13)) return; // corners stay clear
    if (n === 'becak' && nodes.length && roadAt(x, z)?.w < 7.6) return; // too tight to leave a pedicab at the kerb
    if (this.col.hits(x - r, z - r, x + r, z + r, () => true)) return;
    const q = this.place(n, x, z, rot, {y: y ? .15 : /pohon|tong|bangku|pot|semak|kamboja|bambu/.test(n) ? .14 : 0}); this.col.circle(x, z, r, n, q.cols && {rec: q});
    if (n === 'gerobak') this.steam.push([x, 1.3, z]);
    if (n === 'atm') this.light(x, z, 5, 190, 225, 255, .8);
    if (n === 'gerobak' || n === 'halte') this.light(x, z, 6, 255, 205, 130, .8);
  }
  // Second pass: read each prototype's own triangles between knee and chest height and
  // make whatever is still walk-through solid (posts, porches, parked bikes, long carts).
  fit() {
    const G = .3, TAG = n => /^klx$/.test(n) ? 'motor' : /pohon|bambu|kamboja/.test(n) ? 'pohon' : /gapura|regol|plengkung/.test(n) ? n.replace(/\d/, '') : /ruko|kampung|rumah|kafe|warteg|losmen|mal|toko|jengki|gebyok|mushola|bata|kantor|pagelaran|vredeburg|stasiun|spbu/.test(n) ? 'gedung' : /becak|andong/.test(n) ? n : 'kios';
    let made = 0;
    for (const [name, t] of Object.entries(this.types)) {
      if (!t.recs.length || /lampion|umbul|spanduk|kabel|semak|padi|rumput/.test(name)) continue;
      const P = t.geo.attributes.position, C = t.geo.attributes.color, I = t.geo.index, cells = new Set(), mid = new Set(), n = I ? I.count : P.count;
      for (let i = 0; i < n; i += 3) {
        const v = [0, 1, 2].map(k => I ? I.getX(i + k) : i + k), ty = C.getW(v[0]) * 16; if (ty > 5.5 && ty < 7) continue; const y = v.map(q => P.getY(q)), lo = Math.min(...y), hi = Math.max(...y); if (hi < .5 || lo > 2) continue;
        const x = v.map(q => P.getX(q)), z = v.map(q => P.getZ(q)), m = Math.min(24, 1 + Math.ceil(Math.max(Math.max(...x) - Math.min(...x), Math.max(...z) - Math.min(...z), hi - lo) / G * 1.3));
        for (let a = 0; a <= m; a++) for (let b = 0; a + b <= m; b++) { const u = a / m, w = b / m, r = 1 - u - w, Y = y[0] * r + y[1] * u + y[2] * w; if (Y > .45 && Y < 2) (Y < 1.4 ? cells : mid).add(Math.floor((x[0] * r + x[1] * u + x[2] * w) / G) * 1000 + Math.floor((z[0] * r + z[1] * u + z[2] * w) / G) + 500); }
      }
      if (!cells.size) continue; let L = [...cells].map(k => { const j = ((k % 1000) + 1000) % 1000; return [(k - j) / 1000, j - 500]; }); const rects = [], left = new Set(cells), key = (i, j) => i * 1000 + j + 500;
      const bx = [Math.min(...L.map(c => c[0])), Math.max(...L.map(c => c[0])) + 1, Math.min(...L.map(c => c[1])), Math.max(...L.map(c => c[1])) + 1].map(v => v * G), small = Math.max(bx[1] - bx[0], bx[3] - bx[2]) < 5.5;
      if (small && !/gapura/.test(name)) rects.push([bx[0] + .08, bx[1] - .08, bx[2] + .08, bx[3] - .08]);
      else for (const [i, j] of L.sort((a, b) => a[0] - b[0] || a[1] - b[1])) { if (!left.has(key(i, j))) continue; let w = 1, h = 1; while (left.has(key(i, j + h))) h++; grow: for (;;) { for (let q = 0; q < h; q++) if (!left.has(key(i + w, j + q))) break grow; w++; } for (let a = 0; a < w; a++) for (let q = 0; q < h; q++) left.delete(key(i + a, j + q)); rects.push([i * G, (i + w) * G, j * G, (j + h) * G]); }
      if (rects.length > 160) continue; const low = (x0, x1, z0, z1) => { for (let i = Math.floor((x0 + .01) / G); i < x1 / G - .01; i++) for (let j = Math.floor((z0 + .01) / G); j < z1 / G - .01; j++) if (mid.has(key(i, j))) return false; return true; }; // tables, crates and pots out front, not the wall behind
      for (const r of t.recs) for (const [x0, x1, z0, z1] of rects) {
        const M = r.m, W = (x, z) => [M[0] * x + M[8] * z + M[12], M[2] * x + M[10] * z + M[14]], sc = Math.hypot(M[0], M[2]), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, tag = TAG(name), soft = SOFT.test(name) || TIPS.test(name) || tag === 'gedung' && low(x0, x1, z0, z1), more = {soft, rec: r.cols ? r : undefined}, solid = (x, z) => this.col.hits(x - .06, z - .06, x + .06, z + .06, o => !o.r || Math.hypot(o.cx - x, o.cz - z) < o.r);
        const ends = [[cx, cz], [x0 + .1, cz], [x1 - .1, cz], [cx, z0 + .1], [cx, z1 - .1]]; if (ends.every(e => solid(...W(...e)))) continue;
        const a = Math.abs(M[0]) / sc; if (a < .03 || a > .97) { const p = W(x0, z0), q = W(x1, z1); this.col.box(p[0], p[1], q[0], q[1], tag, more); made++; } else { // turned at an angle: a row of circles
          const lx = (x1 - x0) * sc, lz = (z1 - z0) * sc, R = Math.max(.12, Math.min(lx, lz) / 2), k = Math.max(1, Math.round(Math.max(lx, lz) / (R * 1.5))); for (let i = 0; i < k; i++) { const f = k > 1 ? (R + (Math.max(lx, lz) - 2 * R) * i / (k - 1)) / Math.max(lx, lz) : .5, q = lx > lz ? W(x0 + (x1 - x0) * f, cz) : W(cx, z0 + (z1 - z0) * f); this.col.circle(q[0], q[1], R, tag, more); made++; } }
      }
    }
    for (const c of this.crowd) if (c.m[13] < .5 && c.pose !== 'statue' && !this.col.hits(c.x - .1, c.z - .1, c.x + .1, c.z + .1, () => true)) { this.col.circle(c.x, c.z, .24, 'orang'); made++; }
    return made;
  }
  // The board in front of a shop is part of the shop's model. Take it out, so it can fall over.
  boards() {
    for (const [name, t] of Object.entries(this.types)) if (t.kit) {
      const g = t.geo, P = g.attributes.position, I = Array.from(g.index.array), own = [], rest = [], on = v => P.getY(v) < 1 && P.getZ(v) > 1.1 && P.getZ(v) < 1.85; for (let i = 0; i < I.length; i += 3) (on(I[i]) && on(I[i + 1]) && on(I[i + 2]) ? own : rest).push(I[i], I[i + 1], I[i + 2]);
      if (own.length < 12) continue; g.setIndex(rest); const v = [...new Set(own)], m = new Map(v.map((q, i) => [q, i])), xs = v.map(q => P.getX(q)), zs = v.map(q => P.getZ(q)), x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2; t.board = {x, z};
      const near = ([a, b, h]) => h < 1.1 && Math.abs(a - x) < .5 && Math.abs(-b - z) < .5, signs = t.signs.filter(near).map(([a, b, ...q]) => [a - x, b + z, ...q]); t.signs = t.signs.filter(q => !near(q)); if (this.types.plang) continue;
      const n = new T.BufferGeometry(); for (const k in g.attributes) { const A = g.attributes[k], B = new A.array.constructor(v.length * A.itemSize); v.forEach((q, i) => { for (let c = 0; c < A.itemSize; c++) B[i * A.itemSize + c] = (A.array[(A.data ? q * A.data.stride + A.offset : q * A.itemSize) + c]) - (k === 'position' && c === 0 ? x : k === 'position' && c === 2 ? z : 0); }); n.setAttribute(k, new T.BufferAttribute(B, A.itemSize, A.normalized)); }
      n.setIndex(own.map(q => m.get(q))); n.computeBoundingBox(); this.types.plang = {name: 'plang', geo: n, kind: 'kaki', w: .7, d: .5, h: .9, signs, people: [], recs: [], sh: [.45, .35, 0, 0]};
    }
  }
  // Knocked over by a bike heading (dx, dz) at v: tips about its foot, bounces once, stays down.
  knock(r, dx, dz, v) {
    if (r.tip) return; for (const o of r.cols) o.off = true; const b = r.t.geo.boundingBox, M = r.m, s = Math.hypot(M[0], M[2]), lx = Math.abs(dx * M[0] + dz * M[2]), lz = Math.abs(dx * M[8] + dz * M[10]);
    r.tip = {a: 0, w: 1.5 + v * .45, dx, dz, v: v * .55, s: 0, t: 0, half: lx * (b.max.x - b.min.x) / 2 + lz * (b.max.z - b.min.z) / 2, m0: r.m, sg: r.sg.map(q => q.m)}; r.tip.half = Math.min(r.tip.half, .9) * (s ? 1 : 1); this.tips.push(r);
  }
  topple(dt, p) {
    this.tips = this.tips.filter(r => {
      const q = r.tip; q.t += dt; if (q.t > 25 && Math.hypot(r.x - p.x, r.z - p.z) > 130) { r.m = q.m0; r.sg.forEach((g, i) => g.m = q.sg[i]); for (const o of r.cols) o.off = false; r.tip = null; return false; } // set upright again once nobody is near
      if (q.still) return true; q.w += (3 + 9 * Math.sin(q.a)) * dt; q.a += q.w * dt; if (q.a > 1.52) { q.a = 1.52; q.w = q.w > 1.2 ? -q.w * .28 : 0; } q.v *= Math.exp(-3.5 * dt); q.s += q.v * dt; if (q.a > 1.5 && Math.abs(q.w) < .3 && q.v < .05) q.still = true;
      TA.set(q.dz, 0, -q.dx); const h = q.half; TM.makeRotationAxis(TA, q.a); TB.makeTranslation(-r.x - q.dx * h, -q.m0[13], -r.z - q.dz * h); TM.multiply(TB); TB.makeTranslation(r.x + q.dx * (h + q.s), q.m0[13] + .02, r.z + q.dz * (h + q.s)); TM.premultiply(TB);
      const put = m0 => { TB.fromArray(m0).premultiply(TM); return new Float32Array(TB.elements); }; r.m = put(q.m0); if (r.on === this.stamp && r.t.mesh) { r.t.mesh.instanceMatrix.array.set(r.m, r.slot * 16); r.t.mesh.instanceMatrix.needsUpdate = true; }
      r.sg.forEach((g, i) => { g.m = put(q.sg[i]); if (g.on === this.signs.tick) { this.signs.mesh.instanceMatrix.array.set(g.m, g.slot * 16); this.signs.mesh.instanceMatrix.needsUpdate = true; } }); return true;
    });
  }
  lampAlley(x, z, rot) { this.halo.push(x + Math.sin(rot) * .5, 3.2, z + Math.cos(rot) * .5); }

  finish(S) {
    this.scene.add(S.mesh(cityMat)); this.st = null;
    // bake street lighting
    const W = 1024, H = Math.round(W * (BOUNDS.z1 - BOUNDS.z0) / (BOUNDS.x1 - BOUNDS.x0)), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', {willReadFrequently: true}), k = W / (BOUNDS.x1 - BOUNDS.x0), sp = new Map();
    g.fillStyle = 'rgb(2,2,4)'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    for (const [x, z, r, R, G, B, a] of this.lights) {
      const id = `${R},${G},${B}`;
      if (!sp.has(id)) {
        const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), f = q.createRadialGradient(32, 32, 0, 32, 32, 32);
        for (const [s, al] of [[0, .74], [.18, .52], [.42, .19], [.70, .045], [1, 0]]) f.addColorStop(s, `rgba(${id},${al})`); q.fillStyle = f; q.fillRect(0, 0, 64, 64); sp.set(id, c);
      }
      g.globalAlpha = Math.min(1, a); const d = r * 2 * 1.25 * k; g.drawImage(sp.get(id), (x - BOUNDS.x0) * k - d / 2, (z - BOUNDS.z0) * k - d / 2, d, d);
    }
    const t = new T.CanvasTexture(cv); t.flipY = false; t.generateMipmaps = false; t.minFilter = T.LinearFilter;
    U.uLight.value = t; U.uBounds.value.set(BOUNDS.x0, BOUNDS.z0, 1 / (BOUNDS.x1 - BOUNDS.x0), 1 / (BOUNDS.z1 - BOUNDS.z0));
    // which way the light comes from, and soft contact shadows round buildings
    const src = g.getImageData(0, 0, W, H).data, lum = new Float32Array(W * H), occ = new Float32Array(W * H), tmp = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) lum[i] = src[i * 4] * .3 + src[i * 4 + 1] * .6 + src[i * 4 + 2] * .1;
    for (const f of this.far) { const [x0, z0, x1, z1] = [f.x - f.m[0] / 2, f.z - f.m[10] / 2, f.x + f.m[0] / 2, f.z + f.m[10] / 2].map((v, i) => Math.round((v - (i % 2 ? BOUNDS.z0 : BOUNDS.x0)) * k)); for (let j = Math.max(0, z0); j < Math.min(H, z1); j++) for (let i = Math.max(0, x0); i < Math.min(W, x1); i++) occ[j * W + i] = 1; }
    const blur = (a, r) => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let t = 0; for (let q = -r; q <= r; q++) t += a[j * W + Math.max(0, Math.min(W - 1, i + q))]; tmp[j * W + i] = t / (2 * r + 1); } for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) { let t = 0; for (let q = -r; q <= r; q++) t += tmp[Math.max(0, Math.min(H - 1, j + q)) * W + i]; a[j * W + i] = t / (2 * r + 1); } };
    blur(lum, 2); blur(occ, 1); const D = new Uint8Array(W * H * 4);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const q = j * W + i, a = lum[j * W + Math.min(W - 1, i + 2)] - lum[j * W + Math.max(0, i - 2)], b = lum[Math.min(H - 1, j + 2) * W + i] - lum[Math.max(0, j - 2) * W + i], w = 3.2 / (lum[q] + 6);
      D[q * 4] = 128 + Math.max(-127, Math.min(127, a * w * 60)); D[q * 4 + 1] = 128 + Math.max(-127, Math.min(127, b * w * 60)); D[q * 4 + 2] = Math.min(255, occ[q] * 300); D[q * 4 + 3] = 255;
    }
    const dt = new T.DataTexture(D, W, H); dt.minFilter = dt.magFilter = T.LinearFilter; dt.needsUpdate = true; U.uDir.value = dt;
    this.folk = {};
    for (const c of this.crowd) (this.folk[c.id] ||= {recs: [], c}).recs.push(c);
    for (const f of Object.values(this.folk)) {
      const st = f.c.pose === 'statue', n = 'ped' + f.c.k, m = new T.InstancedMesh(posed(n, st ? 'stand' : f.c.pose), st ? bronze : personMat(n), Math.min(26, f.recs.length));
      m.layers.enable(1); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.scene.add(m); f.mesh = m; f.cap = Math.min(26, f.recs.length); delete f.c;
    }
    // cables and lamp halos
    this.kit.string();
    const hc = document.createElement('canvas'); hc.width = hc.height = 64; const hq = hc.getContext('2d'), hf = hq.createRadialGradient(32, 32, 0, 32, 32, 32);
    hf.addColorStop(0, 'rgba(255,240,214,.8)'); hf.addColorStop(.18, 'rgba(255,220,170,.26)'); hf.addColorStop(.5, 'rgba(255,205,150,.06)'); hf.addColorStop(1, 'rgba(255,150,70,0)'); hq.fillStyle = hf; hq.fillRect(0, 0, 64, 64);
    const hg = new T.BufferGeometry(); hg.setAttribute('position', new T.Float32BufferAttribute(this.halo, 3));
    const hp = new T.Points(hg, new T.PointsMaterial({map: new T.CanvasTexture(hc), size: 2.6, transparent: true, depthWrite: false, blending: T.AdditiveBlending})); hp.frustumCulled = false; this.scene.add(hp);
    // instanced meshes
    for (const t2 of Object.values(this.types)) {
      if (t2.kind === 'lalin' && !t2.recs.length) continue;
      if (t2.kind === 'kereta' || !t2.recs.length) continue;
      const cap = Math.min(t2.recs.length, t2.kind === 'landmark' ? 40 : 420), bought = t2.name === 'klx' && moto.ok, g2 = bought ? share(moto.lod) : frontOnlyOr(t2), m = new T.InstancedMesh(g2, bought ? motoMat({lod: true}) : cityMat, cap); g2.setAttribute('aux', t2.aux = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(T.DynamicDrawUsage));
      m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(T.DynamicDrawUsage);
      if (/kaki|pohon|tiang|motorp|lalin/.test(t2.kind)) m.layers.enable(1); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; t2.mesh = m; t2.cap = cap; this.scene.add(m);
      // bucket records into cells for quick lookup
      t2.cells = new Map(); for (const r of t2.recs) { const id = Math.floor(r.x / 50) * 999 + Math.floor(r.z / 50); t2.cells.has(id) ? t2.cells.get(id).push(r) : t2.cells.set(id, [r]); }
    }
    const fg = new T.BoxGeometry(1, 1, 1); this.farMesh = new T.InstancedMesh(fg, farMat, this.far.length);
    this.farMesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(this.far.length * 3), 3).setUsage(T.DynamicDrawUsage); this.farMesh.instanceMatrix.setUsage(T.DynamicDrawUsage); this.farMesh.frustumCulled = false; this.scene.add(this.farMesh);
    this.signs.tex.needsUpdate = true; this.scene.add(this.signs.mesh);
    this.count = Object.values(this.types).reduce((a, q) => a + q.recs.length, 0);
  }

  // Rewrite instance buffers for what the camera can see.
  update(p, dir, force) {
    const L = this.last, d = this.lastDir;
    if (!force && Math.hypot(p.x - L.x, p.z - L.z) < 5 && dir.x * d.x + dir.z * d.y > .985) return;
    L.copy(p); d.set(dir.x, dir.z);
    this.kit.begin(p); this.contact.length = 0; const stamp = this.stamp = (this.stamp || 0) + 1, q = this.q, bx = p.x - dir.x * 14, bz = p.z - dir.z * 14;
    for (const t of Object.values(this.types)) {
      if (!t.mesh) continue;
      const R = (RADIUS[t.kind] || 110) * (t.kind === 'landmark' || t.kind === 'hotel' ? 1 : q), R2 = R * R, M = t.mesh.instanceMatrix.array, C = t.mesh.instanceColor.array, A = t.aux.array, ext = Math.max(t.w, t.d, 6);
      let n = 0;
      const add = r => {
        if (n >= t.cap) return;
        const x = r.x - p.x, z = r.z - p.z;
        if (x * x + z * z > R2) return; r.w ||= W(r.x, r.z); const e = bendW(r.w[0], r.w[1], tmp); // where it shows, not where it is planned
        const f = (e[0] - bx) * dir.x + (e[1] - bz) * dir.z, s = Math.abs((e[0] - bx) * dir.z - (e[1] - bz) * dir.x);
        if (f < -ext || s > f * 1.45 + ext + 14) return;
        r.on = stamp; r.slot = n; if (t.sh && x * x + z * z < 1700 && this.contact.length < 330) this.contact.push(r, t.sh); M.set(r.m, n * 16); C[n * 3] = r.c.r; C[n * 3 + 1] = r.c.g; C[n * 3 + 2] = r.c.b; A[n * 3] = r.aux[0]; A[n * 3 + 1] = r.aux[1]; A[n * 3 + 2] = r.aux[2]; n++; if (t.kit) this.kit.building(r, t, q);
      };
      if (t.recs.length < 60) t.recs.forEach(add);
      else for (let i = Math.floor((p.x - R) / 50); i <= Math.floor((p.x + R) / 50); i++) for (let j = Math.floor((p.z - R) / 50); j <= Math.floor((p.z + R) / 50); j++) { const c = t.cells.get(i * 999 + j); if (c) c.forEach(add); }
      t.mesh.count = n; t.mesh.visible = n > 0; t.mesh.instanceMatrix.needsUpdate = t.mesh.instanceColor.needsUpdate = t.aux.needsUpdate = true;
    }
    this.kit.pave(dir, q); this.kit.end();
    let n = 0; const M = this.farMesh.instanceMatrix.array, C = this.farMesh.instanceColor.array, FR = 700 * 700;
    for (const r of this.far) {
      const x = r.x - p.x, z = r.z - p.z, D = x * x + z * z, nr = r.R * q - 6;
      if (D < nr * nr || D > FR) continue;
      r.w ||= W(r.x, r.z); const e = bendW(r.w[0], r.w[1], tmp), ex = e[0] - p.x, ez = e[1] - p.z, f = ex * dir.x + ez * dir.z; if (f < -10 || Math.abs(ex * dir.z - ez * dir.x) > f * 1.45 + 20) continue;
      M.set(r.m, n * 16); C[n * 3] = r.c.r; C[n * 3 + 1] = r.c.g; C[n * 3 + 2] = r.c.b; n++;
    }
    this.farMesh.count = n; this.farMesh.instanceMatrix.needsUpdate = this.farMesh.instanceColor.needsUpdate = true;
    for (const f of Object.values(this.folk)) {
      let k = 0; const A = f.mesh.instanceMatrix.array, R2 = (58 * (q < 1 ? q * .85 : 1)) ** 2;
      for (const c of f.recs) { if (c.own && c.own.on !== stamp) continue; const x = c.x - p.x, z = c.z - p.z; if (x * x + z * z > R2) continue; const a = x * dir.x + z * dir.z; if (a < -3 || Math.abs(x * dir.z - z * dir.x) > a * 1.45 + 6) continue; if (x * x + z * z < 1200) this.contact.push(c, FEET); A.set(c.m, k * 16); if (++k >= f.cap) break; }
      f.mesh.count = k; f.mesh.visible = k > 0; f.mesh.instanceMatrix.needsUpdate = true;
    }
    this.signs.update(p, 150 * q, dir);
  }
}
const TA = new T.Vector3(), TM = new T.Matrix4(), TB = new T.Matrix4(), tmp = [0, 0], share = o => { const g = new T.BufferGeometry(); Object.assign(g.attributes, o.attributes); g.index = o.index; g.boundingBox = o.boundingBox; return g; }, frontOnlyOr = t => t.kit ? frontOnly(t.geo) : share(t.geo); // shares the buffers
City.prototype.halo = [];
