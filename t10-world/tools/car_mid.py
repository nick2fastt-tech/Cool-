"""Makes the two in-between car bodies again from the full one, keeping the edges between paint, glass and trim clean."""
import json, ctypes, numpy as np, meshoptimizer as mo
from meshoptimizer._loader import lib
z, f, p_ = ctypes.c_size_t, ctypes.c_float, ctypes.c_void_p; lib.meshopt_simplifyWithAttributes.argtypes = [p_, p_, z, p_, z, z, p_, z, p_, z, p_, z, f, ctypes.c_uint, p_]; lib.meshopt_simplifyWithAttributes.restype = z
def simplify(I, V, A, W, want, err):
    d = np.zeros(len(I), np.uint32); e = np.zeros(1, np.float32); q = lambda a: a.ctypes.data_as(p_)
    k = lib.meshopt_simplifyWithAttributes(q(d), q(I), len(I), q(V), len(V), 12, q(A), A.shape[1] * 4, q(W), len(W), None, want, err, 8, q(e)); return d[:k], float(e[0])
D = 'assets/cars/'; J = json.load(open(D + 'cars.json')); B = bytearray(open(D + 'cars.bin', 'rb').read())
def arr(o, t, n): return np.frombuffer(bytes(B[o:o + np.dtype(t).itemsize * n]), dtype=t).copy()
def put(a):
    while len(B) % 4: B.append(0)
    o = len(B); B.extend(a.tobytes()); return o
for name, c in J.items():
    if c.get('big'): continue
    L = c['lod'][0]; n, ni = L['n'], L['ni']; P = arr(L['p'], np.int16, n * 3).reshape(-1, 3); N = arr(L['nn'], np.int8, n * 4).reshape(-1, 4); U = arr(L['uv'], np.uint16, n * 2).reshape(-1, 2); C = arr(L['c'], np.uint8, n * 2).reshape(-1, 2); I = arr(L['i'], np.uint16, ni).astype(np.uint32)
    V = (P / 2000).astype(np.float32); mt = np.floor(C[:, 0] / 40 + .5); hot = np.stack([(mt == k) for k in range(6)], 1).astype(np.float32); A = np.concatenate([N[:, :3] / 127, hot, U / 65535, C[:, 1:] / 255], 1).astype(np.float32); W = np.array([.45] * 3 + [2.] * 6 + [1.5, 1.5] + [.15], np.float32); lod = [c['lod'][0]]
    for want, err in ((2300, .03), (800, .12)):
        d, e = simplify(np.ascontiguousarray(I), np.ascontiguousarray(V), np.ascontiguousarray(A), W, want * 3, err); k = len(d); u, inv = np.unique(d, return_inverse=True); print(name, ni // 3, '->', k // 3, 'verts', len(u), 'err', round(e, 4)); lod.append(dict(n=len(u), ni=int(k), p=put(P[u]), nn=put(N[u]), uv=put(U[u]), c=put(C[u]), i=put(inv.astype(np.uint16))))
    c['lod'] = lod + c['lod'][3:]
# leave out what nothing points to any more
out = bytearray(); done = {}
def move(e, k, t, m):
    n = np.dtype(t).itemsize * m; key = (e[k], n)
    if key not in done:
        while len(out) % 4: out.append(0)
        done[key] = len(out); out.extend(B[e[k]:e[k] + n])
    e[k] = done[key]
for c in J.values():
    for e in c['lod'] + c['wheel']: old = dict(e); move(e, 'p', np.int16, e['n'] * 3); move(e, 'nn', np.int8, e['n'] * 4); move(e, 'uv', np.uint16, e['n'] * 2); move(e, 'c', np.uint8, e['n'] * 2); move(e, 'i', np.uint16, e['ni'])
json.dump(J, open(D + 'cars.json', 'w'), separators=(',', ':')); open(D + 'cars.bin', 'wb').write(out); print(len(B), '->', len(out))
