# Fits the bend of the city (src/warp.js): a smooth sheet through the real lines in garis.py that
# stretches as evenly as it can, so houses and corners keep their shape.
import json, math, os, sys, base64, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as sl
from garis import L
HERE = os.path.dirname(os.path.abspath(__file__))
C, X0, Z0, NX, NZ = 20., -900., -1260., 97, 125   # control points of a quadratic B-spline
T = []
for l in L:
    v = l[0][0][0] == l[-1][0][0]; t = [p[0][1] if v else p[0][0] for p in l]; c = l[0][0][0] if v else l[0][0][1]; q = np.array([p[1] for p in l], float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; k = [i for i, a in enumerate(t) if a is not None]; t = np.interp(s, s[k], [t[i] for i in k])
    n = max(2, int(abs(t[-1] - t[0]) / 6)); g = np.linspace(t[0], t[-1], n + 1); d = np.interp(g, t, s) if t[-1] > t[0] else None
    for a, e in zip(g, d): T.append((*((c, a) if v else (a, c)), np.interp(e, s, q[:, 0]), np.interp(e, s, q[:, 1])))
T = np.array(T)
def basis(t): return np.stack([.5*(1-t)**2, .5+t*(1-t), .5*t*t], -1)
def dbasis(t): return np.stack([t-1, 1-2*t, t], -1) / C
def rows(x, z, der=0):
    u, v = (x-X0)/C-.5, (z-Z0)/C-.5; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a = (dbasis if der == 1 else basis)(u-i); b = (dbasis if der == 2 else basis)(v-j); n = len(x); r = np.repeat(np.arange(n), 9)
    c = np.stack([(j+q)*NX+i+p for q in range(3) for p in range(3)], 1).ravel(); w = np.stack([a[:, p]*b[:, q] for q in range(3) for p in range(3)], 1).ravel(); return sp.csr_matrix((w, (r, c)), (n, NX*NZ))
def build(lam, mu, wd=1.):
    N = NX*NZ; A = rows(T[:, 0], T[:, 1])*wd; O = sp.csr_matrix(A.shape); M = [sp.hstack([A, O]), sp.hstack([O, A])]; B = [T[:, 2]*wd, T[:, 3]*wd]
    D = lambda n: sp.diags([1., -2., 1.], [0, 1, 2], (n-2, n)); E = lambda n: sp.diags([-1., 1.], [0, 1], (n-1, n)); I = sp.identity
    for S, w in ((sp.kron(I(NZ), D(NX)), 1), (sp.kron(D(NZ), I(NX)), 1), (sp.kron(E(NZ), E(NX)), 1.4)):
        S = sp.csr_matrix(S)*math.sqrt(lam)*w; O = sp.csr_matrix(S.shape); M += [sp.hstack([S, O]), sp.hstack([O, S])]; B += [np.zeros(S.shape[0])]*2
    gx, gz = np.meshgrid(np.arange(-720, 800, 10.), np.arange(-1100, 1070, 10.)); gx, gz = gx.ravel(), gz.ravel(); m = math.sqrt(mu)*10; Dx, Dz = rows(gx, gz, 1)*m, rows(gx, gz, 2)*m
    M += [sp.hstack([Dx, -Dz]), sp.hstack([Dz, Dx])]; B += [np.zeros(len(gx))]*2   # turning and scaling are free, squashing is not
    A = sp.csr_matrix(sp.vstack(M)); b = np.concatenate(B); return sl.spsolve((A.T@A + sp.identity(2*N)*1e-9).tocsc(), A.T@b).reshape(2, NZ, NX).transpose(1, 2, 0)
def ev(Cf, x, z, der=0): x, z = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(z, float)); return rows(x, z, der) @ Cf.reshape(-1, 2)
def report(Cf):
    plan = json.load(open(HERE + '/plan.json')); P = np.array([(c, t) if v else (t, c) for v, c, a, b, w, al, n in plan['roads'] if not al for t in np.arange(a+6, b-5, 12)], float)
    J = np.stack([ev(Cf, P[:, 0], P[:, 1], 1), ev(Cf, P[:, 0], P[:, 1], 2)], -1); s = np.linalg.svd(J, compute_uv=False); out = {}
    for r in (20, 40, 90):
        w = []
        for k in range(0, len(P), 2):
            d = np.hypot(*(P-P[k]).T); m = np.where(abs(d-r) < 7)[0]
            if len(m): q = np.linalg.svd(np.linalg.inv(J[k])@J[m], compute_uv=False); w += [q.max(), 1/q.min()]
        out[r] = np.percentile(w, [50, 90, 99]).round(2).tolist()
    gx, gz = np.meshgrid(np.arange(-640, 712, 8.), np.arange(-1015, 975, 8.)); gx, gz = gx.ravel(), gz.ravel(); D = np.linalg.det(np.stack([ev(Cf, gx, gz, 1), ev(Cf, gx, gz, 2)], -1))
    e = np.hypot(*(ev(Cf, T[:, 0], T[:, 1])-T[:, 2:]).T); return dict(gepeng=np.percentile(s[:, 0]/s[:, 1], [50, 90, 99, 100]).round(2).tolist(), melar=out, det=[round(D.min(), 2), round(D.max(), 1)], terlipat=int((D < .3).sum()), meleset=np.percentile(e, [50, 90, 100]).round().tolist())
def save(Cf):
    q = np.round(Cf*8).astype(int); assert abs(q).max() < 32767
    open(HERE + '/../../src/peta.js', 'w').write(f'''// Where every part of the plan really lies, in metres east and south of Titik Nol: the control
// points of a quadratic B-spline fitted to the true crossings and turns of the streets.
// Made by tools/peta. Road data (c) OpenStreetMap contributors, through Overture Maps.
export const GRID = {{x0: {X0:g}, z0: {Z0:g}, step: {C:g}, nx: {NX}, nz: {NZ}}};
const raw = atob('{base64.b64encode(q.astype('<i2').tobytes()).decode()}');
export const POINTS = new Float32Array(GRID.nx * GRID.nz * 2);
for (let i = 0; i < POINTS.length; i++) {{ const v = raw.charCodeAt(i * 2) | raw.charCodeAt(i * 2 + 1) << 8; POINTS[i] = (v > 32767 ? v - 65536 : v) / 8; }}
''')
if __name__ == '__main__':
    lam, mu = float(sys.argv[1]), float(sys.argv[2]); Cf = build(lam, mu); print(lam, mu, report(Cf)); '-n' in sys.argv or save(Cf)
