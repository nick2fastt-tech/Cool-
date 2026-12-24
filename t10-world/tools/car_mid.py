"""Makes the two far bodies of every car again: only what can be seen from outside, simplified in many ways, and the one whose outline and colours fit best wins.
usage: car_mid.py <assets/cars>   (needs meshoptimizer, scipy, Pillow; run car_shine.py afterwards)"""
import json, ctypes, sys, math, numpy as np, meshoptimizer as mo
from meshoptimizer._loader import lib
from multiprocessing import Pool
from PIL import Image, ImageDraw
z, f, p_ = ctypes.c_size_t, ctypes.c_float, ctypes.c_void_p; lib.meshopt_simplifyWithAttributes.argtypes = [p_, p_, z, p_, z, z, p_, z, p_, z, p_, z, f, ctypes.c_uint, p_]; lib.meshopt_simplifyWithAttributes.restype = z
D = sys.argv[1] + '/'; J = json.load(open(D + 'cars.json')); B = bytearray(open(D + 'cars.bin', 'rb').read())
def simplify(I, V, A, W, want, err, opt):
    d = np.zeros(len(I), np.uint32); e = np.zeros(1, np.float32); q = lambda a: a.ctypes.data_as(p_)
    k = lib.meshopt_simplifyWithAttributes(q(d), q(I), len(I), q(V), len(V), 12, q(A), A.shape[1] * 4, q(W), len(W), None, want, err, opt, q(e)); return d[:k]
def arr(o, t, n): return np.frombuffer(bytes(B[o:o + np.dtype(t).itemsize * n]), dtype=t).copy()
def look(V, T, a, S, col=None):
    """the car from one side, every pixel the number (or colour) of the piece in front"""
    a = np.array(a, float); a /= np.linalg.norm(a); u = np.cross([0, 1, 0] if abs(a[1]) < .95 else [1, 0, 0], a); u /= np.linalg.norm(u); v = np.cross(a, u); R = 2.9; x, y, w = (V @ u / R + 1) * S / 2, (1 - (V - [0, .75, 0]) @ v / R) * S / 2, V @ a; o = np.argsort(w[T].mean(1)); n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]) @ a; im = Image.new('I', (S, S), 0); d = ImageDraw.Draw(im); XY = np.stack([x, y], 1)[T].reshape(-1, 6).tolist()
    for k in o:
        if n[k] > 0: d.polygon(XY[k], fill=int(k + 1 if col is None else col[k] + 1))
    return np.asarray(im)
SIDES = [(math.cos(a) * math.cos(b), math.sin(b), math.sin(a) * math.cos(b)) for b in (.06, .5, 1.) for a in np.arange(12) * math.tau / 12 + b] + [(0, 1, .01)]
TESTS = [(0, .02, 1), (0, .02, -1), (1, .02, 0), (-1, .02, 0), (.7, .15, .7), (-.7, .15, .7), (.7, .15, -.7), (.05, 1, 0)]
def work(name):
    c = J[name]; L = c['lod'][0]; n, ni = L['n'], L['ni']
    if ni < 6000: return name, None
    P = arr(L['p'], np.int16, n * 3).reshape(-1, 3); N = arr(L['nn'], np.int8, n * 4).reshape(-1, 4); U = arr(L['uv'], np.uint16, n * 2).reshape(-1, 2); C = arr(L['c'], np.uint8, n * 2).reshape(-1, 2); T = arr(L['i'], np.uint16, ni).reshape(-1, 3).astype(np.int64); V = P / 2000.; mt = np.floor(C[:, 0] / 40 + .5)
    seen = set()
    for a in SIDES: seen |= set(np.unique(look(V, T, a, 900)).tolist())
    T = T[sorted(k - 1 for k in seen if k)]
    # points that differ only in the direction of the light become one
    key = np.c_[P, mt, U // 24]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); T = inv[T]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; nn = np.zeros((len(first), 3)); [np.add.at(nn[:, k], inv, N[:, k] / 127) for k in range(3)]; nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-9
    P, U, C, mt, V = P[first], U[first], C[first], mt[first], V[first]; Vf = np.ascontiguousarray(V.astype(np.float32)); I = np.ascontiguousarray(T.reshape(-1).astype(np.uint32)); hot = np.stack([(mt == k) for k in range(7)], 1); A = np.ascontiguousarray(np.concatenate([nn, hot, U / 65535], 1).astype(np.float32)); ref = [look(V, T, a, 260, mt[T[:, 0]]) for a in TESTS]
    def fit(d, V=V, mt=mt): t = d.reshape(-1, 3).astype(np.int64); r = [look(V, t, a, 260, mt[t[:, 0]]) for a in TESTS]; o = np.mean([((x > 0) & (y > 0)).sum() / ((x > 0) | (y > 0)).sum() for x, y in zip(ref, r)]); m = np.mean([(x == y)[(x > 0) | (y > 0)].mean() for x, y in zip(ref, r)]); return o * .6 + m * .4, o, m
    out = []
    for l, want, most in ((2, 1000, 1150), (3, 200, 270), (3, 240, 330)):
        q = c['lod'][l]; v = arr(q['p'], np.int16, q['n'] * 3).reshape(-1, 3) / 2000.; k = np.floor(arr(q['c'], np.uint8, q['n'] * 2).reshape(-1, 2)[:, 0] / 40 + .5); was = fit(arr(q['i'], np.uint16, q['ni']), v, k); best = (was, np.zeros(0, np.uint32), None)
        for err in (.05, .2, 1.):
            for wn, wm in ((.02, .25), (.05, .5), (.15, 1.), (.3, 1.), (.1, 2.)):
                for opt in (0, 8, 16, 24):
                    d = simplify(I, Vf, A, np.array([wn] * 3 + [wm] * 7 + [.4, .4], np.float32), want * 3, err, opt); k = len(d) // 3
                    if k < 60 or k > most: continue
                    s = fit(d)
                    if best is None or s[0] > best[0][0]: best = (s, d, (err, wn, wm, opt))
        out.append(best)
    if len(out) > 2: out[1:] = [max(out[1:], key=lambda e: e[0][0])]
    return name, (len(T), [(d, s, w) for s, d, w in out], P, nn, U, C)
if __name__ == '__main__':
    with Pool(4) as pool: R = dict(pool.map(work, list(J), 1))
    def put(a):
        while len(B) % 4: B.append(0)
        o = len(B); B.extend(a.tobytes()); return o
    for name, r in R.items():
        if r is None: continue
        shell, L, P, nn, U, C = r; old = J[name]['lod']; new = old[:2]
        for l, (d, s, w) in enumerate(L):
            if not len(d): new.append(old[2 + l]); print(name, l + 2, 'kept, outline %.3f colours %.3f' % s[1:]); continue
            u, inv = np.unique(d, return_inverse=True); q = np.zeros((len(u), 4), np.int8); q[:, :3] = np.round(nn[u] * 127); new.append(dict(n=len(u), ni=len(d), p=put(P[u]), nn=put(q), uv=put(U[u]), c=put(C[u]), i=put(inv.ravel().astype(np.uint16)))); print(name, l + 2, 'outside', shell, 'before', old[2 + l]['ni'] // 3, 'now', len(d) // 3, 'points', len(u), 'outline %.3f colours %.3f' % s[1:], w)
        J[name]['lod'] = new
    out = bytearray(); done = {}                       # leave out what nothing points to any more
    def move(e, k, m):
        if (e[k], m) not in done:
            while len(out) % 4: out.append(0)
            done[(e[k], m)] = len(out); out.extend(B[e[k]:e[k] + m])
        e[k] = done[(e[k], m)]
    SZ = dict(p=('n', 6), nn=('n', 4), uv=('n', 4), c=('n', 2), i=('ni', 2))
    def walk(e):                                       # every shape in the list, the inside of the bus too
        if isinstance(e, list): [walk(q) for q in e]
        elif isinstance(e, dict):
            if 'ni' in e and 'p' in e:
                assert set(e) <= {'n', 'ni', *SZ}, e
                for k, (m, w) in SZ.items():
                    if k in e: move(e, k, e[m] * w)
            else: [walk(q) for q in e.values()]
    walk(J)
    json.dump(J, open(D + 'cars.json', 'w'), separators=(',', ':')); open(D + 'cars.bin', 'wb').write(out); print(len(B), '->', len(out))
