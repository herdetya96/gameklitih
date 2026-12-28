// The plan is a tidy grid so that streets, collisions and riders stay simple. What you see is
// bent: every vertex goes through W(), which puts each crossing where it is in the real Jogja
// (peta.js). The view is unbent at the camera itself, so whatever is close keeps its exact
// shape and the street simply curves away ahead.
import * as T from 'three';

import {GRID, POINTS} from './peta.js';

const {x0: GX, z0: GZ, step: GC, nx: NX, nz: NZ} = GRID, FAR = 2.45, LX = GX + GC * 1.5, HX = GX + GC * (NX - 1.5) - .01, LZ = GZ + GC * 1.5, HZ = GZ + GC * (NZ - 1.5) - .01; // FAR: metres per plan metre outside the grid
// der: 0 the place itself, 1 its slope along x, 2 along z
function spline(x, z, der = 0) {
  const u = (x - GX) / GC - .5, v = (z - GZ) / GC - .5, i = Math.floor(u), j = Math.floor(v), t = u - i, s = v - j, a = der === 1 ? [(t - 1) / GC, (1 - 2 * t) / GC, t / GC] : [.5 * (1 - t) ** 2, .5 + t * (1 - t), .5 * t * t], b = der === 2 ? [(s - 1) / GC, (1 - 2 * s) / GC, s / GC] : [.5 * (1 - s) ** 2, .5 + s * (1 - s), .5 * s * s]; let X = 0, Z = 0;
  for (let q = 0; q < 3; q++) for (let p = 0; p < 3; p++) { const o = ((j + q) * NX + i + p) * 2, w = a[p] * b[q]; X += POINTS[o] * w; Z += POINTS[o + 1] * w; } return [X, Z];
}
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
export function W(x, z) { const a = cl(x, LX, HX), b = cl(z, LZ, HZ), w = spline(a, b); return [w[0] + (x - a) * FAR, w[1] + (z - b) * FAR]; }
const pts = new T.DataTexture(POINTS, NX, NZ, T.RGFormat, T.FloatType); pts.needsUpdate = true;
const GL = `
uniform highp sampler2D uBP; uniform vec4 uBC,uBJ; uniform float uBO;
vec2 warpW(vec2 p){ vec2 c=clamp(p,vec2(${LX.toFixed(2)},${LZ.toFixed(2)}),vec2(${HX.toFixed(2)},${HZ.toFixed(2)})),g=(c-vec2(${GX.toFixed(1)},${GZ.toFixed(1)}))/${GC.toFixed(1)}-.5; ivec2 i=ivec2(floor(g)); vec2 t=g-floor(g); vec3 a=vec3(.5*(1.-t.x)*(1.-t.x),.5+t.x*(1.-t.x),.5*t.x*t.x),b=vec3(.5*(1.-t.y)*(1.-t.y),.5+t.y*(1.-t.y),.5*t.y*t.y); vec2 r=(p-c)*${FAR.toFixed(2)};
  for(int q=0;q<3;q++) for(int k=0;k<3;k++) r+=texelFetch(uBP,i+ivec2(k,q),0).rg*a[k]*b[q]; return r; }
vec2 bend(vec2 p){ if(uBO<.5) return p; vec2 d=warpW(p)-uBC.zw; return uBC.xy+vec2(uBJ.x*d.x+uBJ.y*d.y,uBJ.z*d.x+uBJ.w*d.y); }
`;
export const BEND = {uBP: {value: pts}, uBC: {value: new T.Vector4()}, uBJ: {value: new T.Vector4(1, 0, 0, 1)}, uBO: {value: 0}, uBF: {value: new T.Vector4(1, 0, 0, 1)}};
export const bendGLSL = GL;

// Every built-in material projects through this chunk, so bending it bends them all.
T.ShaderChunk.project_vertex = `
vec4 mvPosition=vec4(transformed,1.);
#ifdef USE_INSTANCING
  mvPosition=instanceMatrix*mvPosition;
#endif
mvPosition=modelMatrix*mvPosition; mvPosition.xz=bend(mvPosition.xz); mvPosition=viewMatrix*mvPosition; gl_Position=projectionMatrix*mvPosition;`;
T.ShaderChunk.common = T.ShaderChunk.common + GL;
T.Material.prototype.onBeforeCompile = function (s) { Object.assign(s.uniforms, BEND); };

export function jac(x, z) { const a = cl(x, LX, HX), b = cl(z, LZ, HZ), u = a === x ? spline(a, b, 1) : [FAR, 0], v = b === z ? spline(a, b, 2) : [0, FAR]; return [u[0], v[0], u[1], v[1]]; } // [Xx, Xz, Zx, Zz]
export function look(x, z) { // call before drawing, with the camera's place in the plan
  const [a, b, c, d] = jac(x, z), D = a * d - b * c, w = W(x, z), s = 1 / Math.sqrt(D); BEND.uBC.value.set(x, z, w[0], w[1]); BEND.uBJ.value.set(d / D, -b / D, -c / D, a / D); BEND.uBF.value.set(a * s, b * s, c * s, d * s); BEND.uBO.value = 1;
}
// Where a point of the plan appears, in the same coordinates the camera uses.
export function bendW(X, Z, o = [0, 0]) { const c = BEND.uBC.value, j = BEND.uBJ.value, x = X - c.z, z = Z - c.w; if (!BEND.uBO.value) { o[0] = x + c.x; o[1] = z + c.y; return o; } o[0] = c.x + j.x * x + j.y * z; o[1] = c.y + j.z * x + j.w * z; return o; }
export const bend = (x, z, o) => { if (!BEND.uBO.value) return [x, z]; const w = W(x, z); return bendW(w[0], w[1], o); };
export const heading = (x, z, yaw) => { const [a, b, c, d] = jac(x, z), s = Math.sin(yaw), k = Math.cos(yaw); return Math.atan2(a * s + b * k, c * s + d * k); }; // yaw on the real map
export const curve = (x, z, yaw) => { const s = Math.sin(yaw) * 4, k = Math.cos(yaw) * 4, q = heading(x + s, z + k, yaw) - heading(x - s, z - k, yaw); return Math.atan2(Math.sin(q), Math.cos(q)) / 8; }; // bend of the street underfoot, 1/m
