from fit import *
import base64
lam=float(sys.argv[1]); Cf=build(lam,0); print(lam,report(Cf)); q=np.round(Cf*8).astype(int); print(q.min(),q.max()); assert abs(q).max()<32767
open('../../src/peta.js','w').write(f'''// Where every part of the plan really lies, in metres east and south of the kraton axis: the
// control points of a quadratic B-spline fitted to the true crossings and street shapes.
// Made by tools/peta. Road data (c) OpenStreetMap contributors, through Overture Maps.
export const GRID = {{x0: {X0:g}, z0: {Z0:g}, step: {C:g}, nx: {NX}, nz: {NZ}}};
const raw = atob('{base64.b64encode(q.astype('<i2').tobytes()).decode()}');
export const POINTS = new Float32Array(GRID.nx * GRID.nz * 2);
for (let i = 0; i < POINTS.length; i++) {{ const v = raw.charCodeAt(i * 2) | raw.charCodeAt(i * 2 + 1) << 8; POINTS[i] = (v > 32767 ? v - 65536 : v) / 8; }}
''')
