// Household weapons for a night on patrol, turned on the lathe here instead of loaded. Each one
// lies along +y with the hand at the origin. (The baton in assets/game/senjata.glb came out with no width.)
import * as T from 'three';

const paint = (g, col, m) => { if (m) g.applyMatrix4(m); g = g.index ? g.toNonIndexed() : g; const c = new T.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
const join = L => { const g = new T.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const a = new Float32Array(L.reduce((n, q) => n + q.attributes[k].array.length, 0)); let o = 0; for (const q of L) { a.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } g.setAttribute(k, new T.BufferAttribute(a, s)); } return g; };
const lathe = (p, col, seg = 14, m) => paint(new T.LatheGeometry(p.map(([r, y]) => new T.Vector2(r, y)), seg), col, m), rod = (r, a, b, col, seg = 10) => lathe([[0, a], [r, a], [r, b], [0, b]], col, seg);
const FLAT = new T.Matrix4().makeRotationX(Math.PI / 2), up = (y, m = FLAT) => new T.Matrix4().makeTranslation(0, y, 0).multiply(m);
// [soft parts, shiny parts]
const MAKE = {
  pentung: () => [[lathe([[0, -.115], [.019, -.112], [.021, -.10], [.017, -.09], [.017, .10], [.0195, .11], [.021, .13], [.0235, .60], [.022, .625], [.012, .642], [0, .645]], '#5b3a20'), ...[-.06, -.02, .02, .06].map(y => lathe([[.017, y - .01], [.0195, y], [.017, y + .01]], '#1b1b1d', 12))], [lathe([[.0232, .545], [.0246, .547], [.0246, .585], [.0236, .587]], '#c9ccd0'), lathe([[.0205, .118], [.0222, .12], [.0222, .134], [.0212, .136]], '#c9ccd0')]],
  baseball: () => [[lathe([[0, -.125], [.027, -.122], [.029, -.11], [.016, -.095], [.0135, -.05], [.0145, .20]], '#1d1f24'), lathe([[.0145, .20], [.017, .30], [.026, .44], [.033, .56], [.034, .68], [.030, .715], [.016, .735], [0, .738]], '#c08a4a')], [lathe([[.0335, .60], [.0348, .602], [.0348, .625], [.0335, .627]], '#a8201c')]],
  bambu: () => [[rod(.0175, -.42, 1.02, '#a99a3f'), ...[-.30, -.06, .20, .46, .72, .94].map(y => lathe([[.0175, y - .012], [.0212, y - .004], [.0212, y + .004], [.0175, y + .012]], '#6f6a2a', 10)), rod(.0185, -.11, .11, '#8c2a22')], []],
  wajan: () => [[rod(.015, -.10, .13, '#20201f')], [rod(.008, .12, .27, '#55585c'), lathe([[0, .035], [.09, .032], [.135, .012], [.158, -.016], [.163, -.016], [.139, .018], [.092, .040], [0, .043]], '#3b3d41', 26, up(.415))]],
  raket: () => [[rod(.017, -.11, .10, '#f2c21b'), rod(.0115, .10, .27, '#1c4fa0'), paint(new T.TorusGeometry(.118, .011, 7, 26), '#f2c21b', new T.Matrix4().makeTranslation(0, .41, 0).multiply(new T.Matrix4().makeScale(1, 1.2, 1)))], [...Array.from({length: 9}, (_, i) => (i - 4) * .025).flatMap(o => { const h = Math.sqrt(Math.max(0, .112 ** 2 - o * o)); return [paint(new T.BoxGeometry(.0022, h * 2.4, .0022), '#c9d2da', new T.Matrix4().makeTranslation(o, .41, 0)), paint(new T.BoxGeometry(h * 2, .0022, .0022), '#c9d2da', new T.Matrix4().makeTranslation(0, .41 + o * 1.2, 0))]; })]],
};
export const RONDA = Object.keys(MAKE); // what may lie in a guard post
const made = {};
export function build(kind, soft, shiny) { // a fresh group each time, the geometry shared
  if (!MAKE[kind]) return null; const [a, b] = made[kind] ||= MAKE[kind]().map(l => l.length ? join(l) : null), o = new T.Group(); o.name = kind; for (const [g, m] of [[a, soft], [b, shiny]]) if (g) { const q = new T.Mesh(g, m); q.receiveShadow = true; q.layers.enable(1); o.add(q); } return o;
}
