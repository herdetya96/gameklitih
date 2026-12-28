// Procedural instancing. About twenty small base shapes are stamped thousands of times:
// shophouses are stacked out of walls, windows, cornices, awnings and tanks; pavements out
// of slabs and kerb stones; cables out of one bendable tube. Height, colour, tilt and age
// come from a hash of the position, so the street is the same every night and nothing here
// touches collisions or the layout made in city.js.
import * as T from 'three';
import {cityMat, U} from './materials.js';
import {bendGLSL} from './warp.js';

const PI = Math.PI, [PLAIN, WALL, TILE, WOOD, , SHUT, , PAVE, WINDOW, GLOW, METAL, STONE, , , , CLOTH, KERB] = Array.from({length: 17}, (_, i) => i);
export const hash = (x, z, k = 0) => { let n = Math.imul(Math.round(x * 20) | 0, 374761393) ^ Math.imul(Math.round(z * 20) | 0, 668265263) ^ Math.imul(k + 7 | 0, 1274126177); n = Math.imul(n ^ n >>> 13, 1103515245); n ^= n >>> 16; n = Math.imul(n, 2246822519); return ((n ^ n >>> 13) >>> 0) / 4294967296; };
const C3 = new T.Color(), rgb = h => { C3.set(h); return [C3.r, C3.g, C3.b]; };
const TRIM = ['#efe6d2', '#e6e2d8', '#cfc6b2', '#d9cfae', '#b8c0bc', '#8f8a80'].map(rgb), FRAME = ['#f2ebdd', '#3f6b57', '#6b4226', '#35546b', '#3b3e44', '#7a2f26', '#8c8f90', '#c9b27a'].map(rgb), AWN = ['#c8372d', '#2c6fc9', '#3e8e5a', '#e0a02c', '#7a4fa0', '#d8d2c4', '#b8562f'].map(rgb), RAIL = ['#3b3e44', '#1e5a3c', '#5a3a28', '#7e8388'].map(rgb), WHITE = [1, 1, 1];
export const CARTS = ['#ffffff', '#ffd9b8', '#bfe0ff', '#c8f0c8', '#ffe39a', '#ffc4c4', '#e2ccff'].map(c => new T.Color(c));

// ------------------------------------------------------------ base shapes
// x to the right, y up, z out of the wall. uv.x = 1000 asks the shader for world metres.
class Shape {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  tri3(a, b, c, col, t, uv, tint) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; [a, b, c].forEach((q, i) => { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...col, t / 16); uv ? this.u.push(uv[i][0], 1 - uv[i][1]) : this.u.push(1000, tint ? 1 : 0); }); }
  quad(a, b, c, d, col, t, uv, tint) { this.tri3(a, b, c, col, t, uv && [uv[0], uv[1], uv[2]], tint); this.tri3(a, c, d, col, t, uv && [uv[0], uv[2], uv[3]], tint); }
  box(x0, y0, z0, x1, y1, z1, col, t, tint = 0, skip = '') {
    col = typeof col === 'string' ? rgb(col) : col; const f = (k, a, b, c, d) => skip.includes(k) || this.quad(a, b, c, d, col, t, null, tint);
    f('f', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); f('k', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]); f('r', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); f('l', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); f('t', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); f('b', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]); return this;
  }
  tube(a, b, r, col, t, n = 6, tint = 0) { // straight rod
    const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A).normalize(), x = Math.abs(d.y) > .9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0), u = x.clone().cross(d).normalize(), v = d.clone().cross(u), P = (o, i) => { const q = i / n * 2 * PI; return [o.x + (u.x * Math.cos(q) + v.x * Math.sin(q)) * r, o.y + (u.y * Math.cos(q) + v.y * Math.sin(q)) * r, o.z + (u.z * Math.cos(q) + v.z * Math.sin(q)) * r]; }; col = typeof col === 'string' ? rgb(col) : col;
    for (let i = 0; i < n; i++) this.quad(P(A, i), P(A, i + 1), P(B, i + 1), P(B, i), col, t, null, tint); return this;
  }
  geo() { const g = new T.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 4]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); return g; }
}
const SHAPES = {
  badan: s => s.box(-.5, 0, -1, .5, 1, 0, WHITE, WALL, 1, 'tb').box(-.5, .999, -1, .5, 1, 0, '#6a6660', STONE, 0, 'fkrlb'),
  jendela: s => { s.quad([-.46, .04, .012], [.46, .04, .012], [.46, .96, .012], [-.46, .96, .012], [.5, .5, .5], WINDOW, [[0, 0], [1.2, 0], [1.2, 1.3], [0, 1.3]]); for (const [a, b, c, d] of [[-.5, 0, -.44, 1], [.44, 0, .5, 1], [-.44, 0, .44, .05], [-.44, .94, .44, 1], [-.025, .05, .025, .94], [-.44, .66, .44, .70]]) s.box(a, b, 0, c, d, .065, WHITE, WOOD, 1, 'k'); s.box(-.58, -.07, 0, .58, 0, .17, '#d8d2c4', WALL, 0, 'k').box(-.56, 1.02, 0, .56, 1.08, .20, '#d8d2c4', WALL, 0, 'k'); },
  teralis: s => { for (let i = 0; i < 7; i++) s.box(-.42 + i * .14 - .008, .03, .085, -.42 + i * .14 + .008, .97, .10, '#26282c', METAL, 0, 'tbk'); for (const y of [.12, .5, .88]) s.box(-.45, y - .01, .08, .45, y + .01, .105, '#26282c', METAL, 0, 'k'); },
  krepyak: s => { s.quad([-.24, .03, .012], [.24, .03, .012], [.24, .97, .012], [-.24, .97, .012], [.5, .5, .5], WINDOW, [[0, 0], [.7, 0], [.7, 1.8], [0, 1.8]]); for (const [a, b, c, d] of [[-.28, 0, -.23, 1], [.23, 0, .28, 1], [-.23, 0, .23, .035], [-.23, .965, .23, 1], [-.018, 0, .018, 1], [-.23, .70, .23, .73]]) s.box(a, b, 0, c, d, .06, [.88, .84, .74], WOOD, 0, 'k');
    for (const k of [-1, 1]) { const x0 = k > 0 ? .29 : -.51, x1 = x0 + .22; s.box(x0, .0, .02, x0 + .03, 1, .06, WHITE, WOOD, 1, 'k').box(x1 - .03, 0, .02, x1, 1, .06, WHITE, WOOD, 1, 'k').box(x0, 0, .02, x1, .04, .06, WHITE, WOOD, 1, 'k').box(x0, .96, .02, x1, 1, .06, WHITE, WOOD, 1, 'k'); for (let i = 0; i < 14; i++) { const y = .05 + i * .065; s.quad([x0 + .03, y, .055], [x1 - .03, y, .055], [x1 - .03, y + .055, .022], [x0 + .03, y + .055, .022], WHITE, WOOD, null, 1); } } s.box(-.56, -.05, 0, .56, 0, .15, '#d8d2c4', WALL, 0, 'k').box(-.56, 1.03, 0, .56, 1.09, .16, '#d8d2c4', WALL, 0, 'k'); },
  pita: s => { for (let i = 0; i < 4; i++) { const x = -.5 + i * .25; s.quad([x + .012, .03, .012], [x + .238, .03, .012], [x + .238, .97, .012], [x + .012, .97, .012], [.2 + i * .19, .5, .5], WINDOW, [[i, 0], [i + 1, 0], [i + 1, 1.4], [i, 1.4]]); } for (let i = 0; i < 5; i++) s.box(-.5 + i * .25 - .010, 0, 0, -.5 + i * .25 + .010, 1, .06, WHITE, METAL, 1, 'k'); s.box(-.51, -.03, 0, .51, .03, .08, WHITE, METAL, 1, 'k').box(-.51, .97, 0, .51, 1.03, .08, WHITE, METAL, 1, 'k'); },
  lis: s => s.box(-.5, 0, 0, .5, .4, .10, WHITE, WALL, 1, 'k').box(-.5, .4, 0, .5, .75, .16, WHITE, WALL, 1, 'k').box(-.5, .75, 0, .5, 1, .24, WHITE, WALL, 1, 'k'),
  pilar: s => s.box(-.5, 0, 0, .5, 1, .10, WHITE, WALL, 1, 'kb').box(-.66, 0, 0, .66, .05, .15, WHITE, WALL, 1, 'kb').box(-.66, .94, 0, .66, 1, .16, WHITE, WALL, 1, 'k'),
  kanopi: s => { const n = 40, Y = z => .12 - .20 * z; for (let i = 0; i < n; i++) { const a = -.5 + i / n, b = a + 1 / n, ya = i % 2 ? .022 : 0, yb = i % 2 ? 0 : .022, uv = [[a * 5, 1.5], [b * 5, 1.5], [b * 5, 0], [a * 5, 0]]; s.quad([a, Y(1.5) + ya, 1.5], [b, Y(1.5) + yb, 1.5], [b, Y(0) + yb, 0], [a, Y(0) + ya, 0], [.62, .60, .56], SHUT, uv); s.quad([a, Y(0) + ya - .012, 0], [b, Y(0) + yb - .012, 0], [b, Y(1.5) + yb - .012, 1.5], [a, Y(1.5) + ya - .012, 1.5], [.30, .30, .29], SHUT, uv); } s.box(-.5, Y(1.5) - .09, 1.44, .5, Y(1.5) - .015, 1.49, '#3b3e44', METAL); for (const x of [-.46, 0, .46]) { s.box(x - .006, Y(1.4) - .08, .02, x + .006, Y(1.4) - .02, 1.45, '#3b3e44', METAL, 0, 'kf'); s.quad([x - .006, -.62, 0], [x + .006, -.62, 0], [x + .006, Y(1.4) - .06, 1.4], [x - .006, Y(1.4) - .06, 1.4], rgb('#3b3e44'), METAL, null); s.quad([x + .006, -.66, 0], [x - .006, -.66, 0], [x - .006, Y(1.4) - .10, 1.4], [x + .006, Y(1.4) - .10, 1.4], rgb('#3b3e44'), METAL, null); } },
  terpal: s => { const n = 12, Y = z => .20 - .30 * z - .05 * Math.sin(z * 2.1); for (let i = 0; i < n; i++) { const a = -.5 + i / n, b = a + 1 / n, col = i % 2 ? [.93, .91, .86] : [.95, .95, .95]; for (let j = 0; j < 4; j++) { const z0 = j * .35, z1 = z0 + .35, uv = [[a * 5, z1], [b * 5, z1], [b * 5, z0], [a * 5, z0]]; s.quad([a, Y(z1), z1], [b, Y(z1), z1], [b, Y(z0), z0], [a, Y(z0), z0], col, CLOTH, uv); s.quad([a, Y(z0) - .01, z0], [b, Y(z0) - .01, z0], [b, Y(z1) - .01, z1], [a, Y(z1) - .01, z1], col.map(q => q * .5), CLOTH, uv); } const y = Y(1.4), m = (a + b) / 2, uv = [[a * 5, 0], [m * 5, .2], [b * 5, 0]]; s.quad([a, y - .12, 1.4], [b, y - .12, 1.4], [b, y, 1.4], [a, y, 1.4], col, CLOTH, [[a * 5, .12], [b * 5, .12], [b * 5, 0], [a * 5, 0]]); s.tri3([a, y - .12, 1.4], [m, y - .21, 1.4], [b, y - .12, 1.4], col, CLOTH, uv); s.tri3([b, y - .12, 1.395], [m, y - .21, 1.395], [a, y - .12, 1.395], col, CLOTH, uv); } for (const x of [-.48, .48]) s.box(x - .005, Y(1.4) - .02, 0, x + .005, Y(1.4) + .01, 1.4, '#7e8388', METAL, 0, 'k'); },
  balkon: s => { s.box(-.5, 0, 0, .5, .14, 1, '#cfc6b2', WALL, 0, 'k').box(-.5, 1.02, .93, .5, 1.07, .98, WHITE, METAL, 1).box(-.5, .24, .945, .5, .27, .965, WHITE, METAL, 1); for (let i = 0; i <= 26; i++) s.box(-.495 + i * .0381 - .003, .14, .948, -.495 + i * .0381 + .003, 1.03, .962, WHITE, METAL, 1, 'tb'); for (const x of [-.497, .497]) { s.box(x - .004, 1.02, 0, x + .004, 1.07, .95, WHITE, METAL, 1, 'k'); for (let j = 1; j < 7; j++) s.box(x - .003, .14, j * .14 - .008, x + .003, 1.03, j * .14 + .008, WHITE, METAL, 1, 'tb'); } },
  roster: s => { for (let i = 0; i < 9; i++) s.box(-.5 + i * .125 - .008, 0, 0, -.5 + i * .125 + .008, 1, .13, WHITE, STONE, 1, 'ktb'); for (let j = 0; j <= 8; j++) s.box(-.5, j * .125 - .010, 0, .5, j * .125 + .010, .125, WHITE, STONE, 1, 'krl'); },
  parapet: s => s.box(-.5, 0, -.16, .5, .86, .01, WHITE, WALL, 1, 'b').box(-.51, .86, -.2, .51, 1, .06, '#cfc6b2', WALL, 0),
  mahkota: s => { for (const [a, h] of [[.5, .42], [.36, .70], [.20, 1]]) s.box(-a, 0, -.16, a, h, a === .2 ? .06 : a === .36 ? .035 : .01, WHITE, WALL, 1, 'b').box(-a - .015, h, -.2, a + .015, h + .05, a === .2 ? .10 : .07, '#d9d2c0', WALL, 0); s.box(-.07, .55, .05, .07, .85, .09, '#c9b27a', WALL, 0, 'k'); },
  atap: s => { const uv = (x, z) => [x * 5, z * 5]; s.quad([-.53, -.06, .06], [.53, -.06, .06], [.53, 1, -.5], [-.53, 1, -.5], rgb('#a04c2c'), TILE, [uv(0, 1.1), uv(1, 1.1), uv(1, 0), uv(0, 0)]); s.quad([.53, -.06, -1.06], [-.53, -.06, -1.06], [-.53, 1, -.5], [.53, 1, -.5], rgb('#a04c2c'), TILE, [uv(0, 1.1), uv(1, 1.1), uv(1, 0), uv(0, 0)]); for (const k of [-1, 1]) { const a = [k * .5, 0, 0], b = [k * .5, 0, -1], c = [k * .5, .95, -.5]; k > 0 ? s.tri3(a, b, c, WHITE, WALL, null, 1) : s.tri3(b, a, c, WHITE, WALL, null, 1); } s.box(-.53, -.14, .05, .53, -.04, .063, '#5a3a28', WOOD).box(-.535, .97, -.52, .535, 1.04, -.48, '#8a4228', TILE); },
  ac: s => { s.box(-.40, 0, .06, .40, .56, .38, '#d9d9d2', METAL).box(-.42, -.05, 0, -.36, 0, .40, '#3b3e44', METAL).box(.36, -.05, 0, .42, 0, .40, '#3b3e44', METAL); const f = 12; for (let i = 0; i < f; i++) { const a = i / f * 2 * PI, b = (i + 1) / f * 2 * PI, P = (q, r) => [-.10 + Math.cos(q) * r, .28 + Math.sin(q) * r, .386]; s.tri3([-.10, .28, .386], P(a, .22), P(b, .22), rgb('#17191c'), METAL); if (i % 2) s.quad(P(a, .20), P(b, .20), P(b, .06), P(a, .06), rgb('#55585c'), METAL, null); } s.tube([.30, .1, .05], [.30, -1.1, .02], .018, '#c9c6bc', PLAIN, 5); },
  toren: s => { const n = 12, P = (i, r, y) => [Math.cos(i / n * 2 * PI) * r, y, Math.sin(i / n * 2 * PI) * r]; for (const [x, z] of [[-.4, -.4], [.4, -.4], [-.4, .4], [.4, .4]]) s.box(x - .04, 0, z - .04, x + .04, .9, z + .04, '#4a4e52', METAL, 0, 'tb'); s.box(-.5, .9, -.5, .5, .96, .5, '#4a4e52', METAL); const pr = [[.50, .96], [.52, 1.1], [.49, 1.35], [.52, 1.45], [.49, 1.7], [.52, 1.8], [.44, 2.05], [.16, 2.2], [.16, 2.28]]; for (let j = 0; j < pr.length - 1; j++) for (let i = 0; i < n; i++) s.quad(P(i + 1, pr[j][0], pr[j][1]), P(i, pr[j][0], pr[j][1]), P(i, pr[j + 1][0], pr[j + 1][1]), P(i + 1, pr[j + 1][0], pr[j + 1][1]), [.9, .9, .9], PLAIN, null, 1); for (let i = 0; i < n; i++) s.tri3([0, 2.28, 0], P(i + 1, .16, 2.28), P(i, .16, 2.28), [.6, .6, .6], PLAIN, null, 1); },
  antena: s => { s.tube([0, 0, 0], [0, 3.2, 0], .02, '#7e8388', METAL, 5).tube([-.7, 2.9, 0], [.7, 2.9, 0], .012, '#9aa0a6', METAL, 4); for (let i = 0; i < 8; i++) s.tube([-.65 + i * .18, 2.9, -.34 + i * .025], [-.65 + i * .18, 2.9, .34 - i * .025], .007, '#9aa0a6', METAL, 3); },
  pipa: s => { s.tube([0, 0, .06], [0, 1, .06], .045, '#c9c6bc', PLAIN, 6); for (const y of [.12, .5, .88]) s.box(-.07, y - .006, 0, .07, y + .006, .11, '#8f8a80', METAL, 0, 'k'); },
  bingkai: s => s.box(-.5, -.5, -.5, .5, .5, .5, '#24272b', METAL),
  bohlam: s => { s.tube([0, .30, 0], [0, .06, 0], .008, '#15161a', PLAIN, 3); const n = 6; for (const [a, b, r, q] of [[.06, 0, .03, .055], [0, -.055, .055, .03]]) for (let i = 0; i < n; i++) { const P = (k, R, y) => [Math.cos(k / n * 2 * PI) * R, y, Math.sin(k / n * 2 * PI) * R]; s.quad(P(i + 1, q, b), P(i, q, b), P(i, r, a), P(i + 1, r, a), rgb('#ffd9a0').map(v => v * 1.6), GLOW, [[0, 0], [0, 0], [0, 0], [0, 0]]); } },
  ubin: s => { const b = .014, uv = (x, z) => [x * 1.2, z * 1.2], A = [b, 1, 1 - b], B = [1 - b, 1, 1 - b], C = [1 - b, 1, b], D = [b, 1, b], c = [.41, .375, .32]; s.quad(A, B, C, D, c, PAVE, [uv(b, 1 - b), uv(1 - b, 1 - b), uv(1 - b, b), uv(b, b)]); for (const [p, q, x, y] of [[A, B, [1, 0, 1], [0, 0, 1]], [B, C, [1, 0, 0], [1, 0, 1]], [C, D, [0, 0, 0], [1, 0, 0]], [D, A, [0, 0, 1], [0, 0, 0]]]) s.quad(p, y, x, q, c.map(v => v * .45), PAVE, [[0, 0], [0, .01], [.01, .01], [.01, 0]]); },
  kanstin: s => { const c = .10; s.quad([0, 1, 1], [1, 1, 1], [1, 1, c], [0, 1, c], WHITE, KERB, null, 1); s.quad([0, 0, 0], [0, .72, 0], [1, .72, 0], [1, 0, 0], WHITE, KERB, null, 1); s.quad([0, .72, 0], [0, 1, c], [1, 1, c], [1, .72, 0], WHITE, KERB, null, 1); s.quad([1, 0, 0], [1, .72, 0], [1, 1, 1], [1, 0, 1], WHITE, KERB, null, 1); s.quad([0, 0, 1], [0, 1, 1], [0, .72, 0], [0, 0, 0], WHITE, KERB, null, 1); },
};
// how many at once, how far (m) they are drawn
const LIMIT = {badan: [420, 185], jendela: [2600, 175], teralis: [700, 45], krepyak: [1500, 175], pita: [900, 175], lis: [1500, 150], pilar: [900, 130], kanopi: [360, 170], terpal: [260, 170], balkon: [420, 130], roster: [260, 150], parapet: [420, 185], mahkota: [220, 185], atap: [260, 185], ac: [700, 75], toren: [300, 140], antena: [260, 95], pipa: [420, 60], bingkai: [1200, 120], bohlam: [900, 90], ubin: [3400, 46], kanstin: [1500, 78]};
const NAMES = Object.keys(SHAPES), ID = Object.fromEntries(NAMES.map((n, i) => [n, i])), W = 23; // floats per stored part: id, matrix, colour, aux

export class Kit {
  constructor(scene) {
    this.scene = scene; this.walks = []; this.cables = []; this.pools = NAMES.map(n => {
      const s = new Shape(); SHAPES[n](s); const [cap, R] = LIMIT[n], g = s.geo(), aux = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(T.DynamicDrawUsage); g.setAttribute('aux', aux);
      const m = new T.InstancedMesh(g, cityMat, cap); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; if (/kanopi|terpal|balkon/.test(n)) m.layers.enable(1); scene.add(m); return {n, m, cap, R2: R * R, k: 0, over: 0, M: m.instanceMatrix.array, C: m.instanceColor.array, A: aux.array, aux};
    });
  }
  // floors: the prototype says how many it was drawn with, the plot decides how many it has
  static size(x, z, h) { const f0 = Math.max(1, Math.round((h - 5.9) / 3.1) + 1), u = hash(x, z, 1), F = Math.max(1, Math.min(5, f0 + (u < .20 ? -1 : u < .58 ? 0 : u < .90 ? 1 : 2))), fh = 2.85 + .65 * hash(x, z, 2); return {F, fh, H: 3.6 + fh * (F - 1)}; }

  shophouse(r, t) {
    const {x, z} = r, {F, fh, H} = Kit.size(x, z, t.h), h = k => hash(x, z, k), w = t.w - .04, d = t.d, cs = Math.sign(Math.round(r.m[0])) * (Math.abs(r.m[0]) > .5 ? 1 : 0), sn = Math.abs(r.m[8]) > .5 ? Math.sign(r.m[8]) : 0, out = [], age = Math.min(1, .08 + .92 * h(3) ** 1.15), wall = [r.c.r, r.c.g, r.c.b], pick = (a, k) => a[Math.floor(h(k) * a.length)], trim = pick(TRIM, 4), frame = pick(FRAME, 5), rail = pick(RAIL, 6);
    const put = (n, lx, y, lz, sx = 1, sy = 1, sz = 1, c = WHITE, turn = 0, a = age) => { let c2 = cs, s2 = sn; if (turn) { [c2, s2] = turn > 0 ? [-sn, cs] : [sn, -cs]; } out.push(ID[n], c2 * sx, 0, -s2 * sx, 0, 0, sy, 0, 0, s2 * sz, 0, c2 * sz, 0, x + lx * cs + lz * sn, r.m[13] + y, z - lx * sn + lz * cs, 1, ...c, a, h(9), 0); };
    put('badan', 0, 0, 0, w, H, d - .1, wall);
    const st = F === 1 ? 'polos' : h(7) < .30 ? 'lama' : h(7) < .52 ? 'modern' : h(7) < .74 ? 'balkon' : h(7) < .86 ? 'roster' : 'polos';
    put('bingkai', 0, 3.73, .25, w * .88, .84, .16); if (h(8) < .62) put('kanopi', 0, 2.95, .02, w, 1, 1, WHITE, 0, Math.min(1, age * .7 + .5 * h(41))); else put('terpal', 0, 2.92, .02, w, 1, 1, pick(AWN, 10));
    for (let i = 0, n = Math.round(w / 1.8); i < n; i++) if (h(60 + i) < .72) put('bohlam', (i - (n - 1) / 2) * 1.7, 2.50, .75 + .3 * h(70 + i));
    for (const [a, b, hh, sw, sh, sr, kind] of t.signs) if (kind === 'blade' && sr < 0 && hh + sh / 2 < H + 1.1) put('bingkai', a + .085, hh, -b, .155, sh + .08, sw + .06);
    for (let f = 1; f < F; f++) {
      const y = 3.6 + fh * (f - 1), n = Math.max(1, Math.round((w - .7) / (st === 'lama' ? 2.0 : 1.65))), s = (w - .5) / n; put('lis', 0, y + (f === 1 ? .52 : -.05), 0, w, .16, .8, trim);
      const base = y + .92 + (f === 1 ? .12 : 0), wh = Math.min(1.45, fh - 1.45);
      if (st === 'modern' || (st === 'roster' && f % 2 === 0)) { put('pita', 0, base, 0, w * .84, wh, 1, frame); put('lis', 0, base + wh + .06, 0, w * .9, .10, 1.9, trim); }
      else if (st === 'roster') { put('pita', 0, base, -.0, w * .6, wh, .5, frame); put('roster', 0, y + .75, .02, w * .82, fh - .85, 1.2, trim); }
      else for (let i = 0; i < n; i++) {
        const lx = (i - (n - 1) / 2) * s; if (h(100 + f * 10 + i) < .06) continue; // bricked up
        if (st === 'lama') put('krepyak', lx, base - .28, 0, Math.min(1.6, s * .92), wh + .45, 1, frame); else { const tall = st === 'balkon' && i === Math.floor(n / 2); put('jendela', lx, tall ? y + (f === 1 ? .62 : .16) : base, 0, Math.min(1.25, s * .74), tall ? wh + .75 : wh, 1, frame); if (st === 'polos' && age > .45 && !tall) put('teralis', lx, base, 0, Math.min(1.25, s * .74), wh, 1); }
      }
      if (st === 'balkon') put('balkon', 0, y + (f === 1 ? .46 : 0), 0, w * .94, .95, .92, rail);
      if (st === 'lama') for (let i = 0; i <= 2; i++) put('pilar', (i - 1) * (w / 2 - .13), y + (f === 1 ? .62 : .08), 0, .22, fh - (f === 1 ? .66 : .12), 1, trim);
      if (st !== 'roster') for (let i = 0; i < n; i++) if (h(200 + f * 10 + i) < .30) put('ac', (i - (n - 1) / 2) * s + s * .5 - .1, y + (f === 1 ? .70 : .16), 0, .9, .9, .9);
      for (const k of [-1, 1]) if (h(300 + f * 2 + k) < .34) put('jendela', k * w / 2, base + .15, -d * (.25 + .5 * h(310 + f + k)), .8, .9, 1, frame, k);
    }
    if (F === 1 ? h(12) < .6 : st === 'lama' ? h(12) < .55 : h(12) < .12) put('atap', 0, H, 0, w, 1.5 + .5 * h(13), d - .1, wall);
    else { put(st === 'lama' || h(14) < .25 ? 'mahkota' : 'parapet', 0, H, 0, w, st === 'lama' ? 1.35 : .75 + .5 * h(15), 1, st === 'lama' ? trim : wall); for (const k of [-1, 1]) put('parapet', k * (w / 2 - .02), H, -d / 2, d - .2, .55, .8, wall, k); if (h(16) < .62) put('toren', (h(17) - .5) * w * .5, H, -d * (.35 + .4 * h(18)), .95, .95, .95, rgb(['#e8762c', '#2c6fc9', '#d9d9d2', '#1f6b57'][Math.floor(h(19) * 4)])); if (h(20) < .5) put('antena', (h(21) - .5) * w * .7, H, -1.5 - 3 * h(22), 1, .8 + .5 * h(23)); }
    put('pipa', (h(24) < .5 ? -1 : 1) * (w / 2 - .12), .3, 0, 1, H - .3, 1); return r.kit = new Float32Array(out);
  }
  begin(p) { this.p = p; for (const q of this.pools) { q.k = q.over = 0; } }
  building(r, t, q) {
    const L = r.kit || this.shophouse(r, t), dx = r.x - this.p.x, dz = r.z - this.p.z, D = dx * dx + dz * dz, k2 = q * q;
    for (let i = 0; i < L.length; i += W) { const P = this.pools[L[i]]; if (D > P.R2 * k2) continue; if (P.k >= P.cap) { P.over++; continue; } const a = P.k * 16, b = P.k++ * 3; for (let j = 0; j < 16; j++) P.M[a + j] = L[i + 1 + j]; for (let j = 0; j < 3; j++) { P.C[b + j] = L[i + 17 + j]; P.A[b + j] = L[i + 20 + j]; } }
  }
  // pavement: {v, c, s, a, b, h, sw}: a run of slabs on side s of a street centred on c
  pave(dir, q) {
    const U1 = this.pools[ID.ubin], K1 = this.pools[ID.kanstin], p = this.p, RU = 46 * q, RK = 78 * q;
    const stamp = (P, m, c, g, sd) => { if (P.k >= P.cap) { P.over++; return; } P.M.set(m, P.k * 16); const b = P.k++ * 3; P.C[b] = c[0]; P.C[b + 1] = c[1]; P.C[b + 2] = c[2]; P.A[b] = g; P.A[b + 1] = sd; P.A[b + 2] = 0; }, m = new Float32Array(16); m[15] = 1;
    for (const e of this.walks) {
      const along = e.v ? p.z : p.x, across = (e.v ? p.x : p.z) - e.c - e.s * e.h; if (Math.abs(across) > RK || along < e.a - RK || along > e.b + RK) continue;
      const vis = (x, z) => { const X = x - p.x, Z = z - p.z, f = X * dir.x + Z * dir.z; return f > -9 && Math.abs(X * dir.z - Z * dir.x) < f * 1.45 + 14; };
      for (let t = Math.ceil(Math.max(e.a, along - RK) - e.a) + e.a; t + 1 <= Math.min(e.b, along + RK); t++) { // kerb stones, one metre each
        const c0 = e.c + e.s * e.h, x = e.v ? c0 : t, z = e.v ? t : c0; if (!vis(x, z)) continue; const u = hash(x, z, 3), g = hash(x, z, 4), wt = Math.round(t - e.a) % 2, tone = wt ? .52 + .12 * u : .030 + .02 * u, hh = .232 + .012 * (g - .5), sk = (u - .5) * .020;
        // local x runs along the street, local z from the road inwards
        if (e.v) { m[0] = 0; m[2] = .985 ; m[8] = e.s * .28; m[10] = 0; m[12] = c0 + sk; m[14] = t; if (e.s > 0) { m[2] = -.985; m[14] = t + 1; } } else { m[0] = .985; m[2] = 0; m[8] = 0; m[10] = e.s * .28; m[12] = t; m[14] = c0 + sk; if (e.s < 0) { m[0] = -.985; m[12] = t + 1; } }
        m[1] = (g - .5) * .010; m[4] = m[6] = 0; m[5] = hh; m[9] = 0; m[13] = -.045; stamp(K1, m, [tone, tone * .985, tone * .93], .15 + .85 * g, u);
      }
      if (Math.abs(across) > RU + e.sw) continue; const wd = e.sw - .28, n = Math.max(1, Math.ceil(wd / 1.36)), sw = wd / n;
      for (let i = Math.max(0, Math.floor((along - RU - e.a) / 1.2)); e.a + (i + 1) * 1.2 <= Math.min(e.b, along + RU); i++) for (let j = 0; j < n; j++) {
        const t = e.a + i * 1.2, o = e.c + e.s * (e.h + .28 + j * sw), q0 = Math.min(o, o + e.s * sw), x = e.v ? q0 : t, z = e.v ? t : q0; if (!vis(x, z)) continue; const u = hash(x, z, 5), g = hash(x, z, 6), k = hash(x, z, 7), lift = k < .035 ? .022 : 0, tn = (.84 + .30 * u) * (k > .965 ? .62 : 1);
        m[0] = e.v ? sw - .006 : 1.194; m[2] = 0; m[8] = 0; m[10] = e.v ? 1.194 : sw - .006; m[12] = x + .003; m[14] = z + .003; m[5] = .05; m[1] = (g - .5) * .005 + lift; m[9] = (u - .5) * .005; m[4] = m[6] = 0; m[13] = .110 + .003 * k; stamp(U1, m, [tn, tn * (.97 + .05 * g), tn * (.92 + .10 * k)], g * g, u);
      }
    }
  }
  end() { for (const P of this.pools) { P.m.count = P.k; P.m.visible = P.k > 0; P.m.instanceMatrix.needsUpdate = P.m.instanceColor.needsUpdate = P.aux.needsUpdate = true; } this.wire(); }

  // ---------------------------------------------------------- cables
  // One tube, bent into a catenary on the GPU: ends, sag and thickness are per instance.
  cable(a, b, sag, r) { this.cables.push([...a, ...b, sag, r, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2]); }
  string() {
    const seg = 14, ring = 5, p = [], ix = []; for (let i = 0; i <= seg; i++) for (let j = 0; j < ring; j++) p.push(i / seg, Math.cos(j / ring * 2 * PI), Math.sin(j / ring * 2 * PI)); for (let i = 0; i < seg; i++) for (let j = 0; j < ring; j++) { const a = i * ring + j, b = i * ring + (j + 1) % ring; ix.push(a, a + ring, b, b, a + ring, b + ring); }
    const g = new T.InstancedBufferGeometry(), cap = this.cc = 1500; g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); this.ca = ['A', 'B', 'P'].map(k => { const n = k === 'P' ? 2 : 3, q = new T.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(T.DynamicDrawUsage); g.setAttribute(k, q); return q; }); g.instanceCount = 0;
    const mat = new T.ShaderMaterial({fog: true, uniforms: {...T.UniformsUtils.clone(T.UniformsLib.fog), uLight: U.uLight, uBounds: U.uBounds, uTime: U.uTime}, vertexShader: `attribute vec3 A,B; attribute vec2 P; uniform float uTime; varying vec3 vN,vW; ${bendGLSL}
      #include <fog_pars_vertex>
      void main(){ float t=position.x,s=4.*t*(1.-t); vec3 d=B-A,h=normalize(vec3(d.x,0.,d.z)+1e-5),c=mix(A,B,t); float w=sin(uTime*.9+A.x*.7+A.z*.3+A.y*3.)*.035*s*min(P.x,1.); c.y-=P.x*s; vec3 sd=vec3(-h.z,0.,h.x); c+=sd*w; float ds=length(c-cameraPosition),r=max(P.y,ds*.00062); vec3 n=sd*position.y+vec3(0.,1.,0.)*position.z; vN=n; vW=c+n*r; vec4 mvPosition=viewMatrix*vec4(vec3(bend(vW.xz),vW.y).xzy,1.); gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`, fragmentShader: `uniform sampler2D uLight; uniform vec4 uBounds; varying vec3 vN,vW;
      #include <common>
      #include <fog_pars_fragment>
      void main(){ vec3 l=texture2D(uLight,(vW.xz-uBounds.xy)*uBounds.zw).rgb; gl_FragColor=vec4(vec3(.006,.0065,.009)+l*(.020+.05*max(-vN.y,0.)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
      }`}); this.wires = new T.Mesh(g, mat); this.wires.frustumCulled = false; this.scene.add(this.wires);
    this.cg = new Map(); for (const c of this.cables) { const k = Math.floor(c[8] / 60) * 999 + Math.floor(c[9] / 60); this.cg.has(k) ? this.cg.get(k).push(c) : this.cg.set(k, [c]); }
  }
  wire() {
    let n = 0; const p = this.p, [A, B, P] = this.ca.map(q => q.array); for (let i = Math.floor((p.x - 130) / 60); i <= Math.floor((p.x + 130) / 60); i++) for (let j = Math.floor((p.z - 130) / 60); j <= Math.floor((p.z + 130) / 60); j++) for (const c of this.cg.get(i * 999 + j) || []) { const D = (c[8] - p.x) ** 2 + (c[9] - p.z) ** 2; if (D > 16900 || (c[7] < .009 && D > 5000) || n >= this.cc) continue; A[n * 3] = c[0]; A[n * 3 + 1] = c[1]; A[n * 3 + 2] = c[2]; B[n * 3] = c[3]; B[n * 3 + 1] = c[4]; B[n * 3 + 2] = c[5]; P[n * 2] = c[6]; P[n * 2 + 1] = c[7]; n++; }
    this.wires.geometry.instanceCount = n; this.nw = n; for (const q of this.ca) q.needsUpdate = true;
  }
  stats() { return {bentuk: NAMES.length + 1, tampil: Object.fromEntries(this.pools.map(P => [P.n, P.k + (P.over ? ' LEBIH ' + P.over : '')])), kabel: this.nw, kabelTotal: this.cables.length}; }
}
// The street-level front of a prototype: door, stock and clutter, without walls and upper floors.
export function frontOnly(g) {
  const I = g.index, P = g.attributes.position, keep = [], n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) { const v = [0, 1, 2].map(k => I ? I.getX(i + k) : i + k), y = v.map(q => P.getY(q)), z = v.map(q => P.getZ(q)), hi = Math.max(...y), lo = Math.min(...y), zm = Math.max(...z); if (hi > 2.98 || Math.min(...z) < -.8 || (lo > 2.1 && zm > .3)) continue; keep.push(...v); }
  const o = new T.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(keep); return o;
}
