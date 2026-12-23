"""Adds a very light body (about 150 triangles) to every car, for cars far down the street."""
import json, sys, numpy as np, meshoptimizer as mo
D = 'assets/cars/'; J = json.load(open(D + 'cars.json')); B = bytearray(open(D + 'cars.bin', 'rb').read())
def arr(o, t, n): return np.frombuffer(bytes(B[o:o + np.dtype(t).itemsize * n]), dtype=t).copy()
def put(a):
    while len(B) % 4: B.append(0)
    o = len(B); B.extend(a.tobytes()); return o
for name, c in J.items():
    L = c['lod'][2]; del c['lod'][3:]
    if L['ni'] < 700: c['lod'].append(dict(L)); continue
    n, ni = L['n'], L['ni']; P = arr(L['p'], np.int16, n * 3).reshape(-1, 3); N = arr(L['nn'], np.int8, n * 4).reshape(-1, 4); U = arr(L['uv'], np.uint16, n * 2).reshape(-1, 2); C = arr(L['c'], np.uint8, n * 2).reshape(-1, 2); I = arr(L['i'], np.uint16, ni).astype(np.uint32)
    V = (P / 2000).astype(np.float32); best = None
    for err in (.05, .1, .2, .4, .8):
        d = np.zeros(ni, np.uint32); k = mo.simplify(d, I, V, ni, n, target_index_count=450, target_error=err); d = d[:k]
        if best is None or k < len(best): best = d
        if k <= 480: break
    if len(best) > 620:
        d = np.zeros(ni, np.uint32); k = mo.simplify_sloppy(d, I, V, ni, n, target_index_count=450, target_error=1.0)
        if 200 < k < len(best): best = d[:k]
    u, inv = np.unique(best, return_inverse=True)
    c['lod'].append(dict(n=len(u), ni=len(best), p=put(P[u]), nn=put(N[u]), uv=put(U[u]), c=put(C[u]), i=put(inv.astype(np.uint16)))); print(name, ni // 3, '->', len(best) // 3, 'verts', len(u))
json.dump(J, open(D + 'cars.json', 'w'), separators=(',', ':')); open(D + 'cars.bin', 'wb').write(B); print(len(B))
