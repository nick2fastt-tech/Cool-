"""Far car shapes get the soft shading of the detailed car (normals are looked up on it), so they don't look like cut glass.  usage: car_shine.py <assets/cars>"""
import sys, json
import numpy as np
from scipy.spatial import cKDTree
D = sys.argv[1]; J = json.load(open(D + '/cars.json')); raw = bytearray(open(D + '/cars.bin', 'rb').read())
def part(p):
    n, ni = p['n'], p['ni']; return (np.frombuffer(raw, np.int16, n * 3, p['p']).reshape(-1, 3) / 2000., np.frombuffer(raw, np.int8, n * 4, p['nn']).reshape(-1, 4)[:, :3] / 127., np.frombuffer(raw, np.uint8, n * 2, p['c']).reshape(-1, 2), np.frombuffer(raw, np.uint16, ni, p['i']).reshape(-1, 3))
for name, c in J.items():
    L = c['lod']
    if len(L) < 4 or L[0]['ni'] < 6000: continue
    P, N, C, T = part(L[0]); out = []
    # points all over the surface of the detailed car, with its soft normals
    r = np.random.default_rng(4); a, b, d = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; ar = np.linalg.norm(np.cross(b - a, d - a), axis=1); k = r.choice(len(T), 60000, p=ar / ar.sum()); u, v = r.random((2, len(k))); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]; w = (1 - u - v)[:, None]; u, v = u[:, None], v[:, None]
    X = P[T[k, 0]] * w + P[T[k, 1]] * u + P[T[k, 2]] * v; M = N[T[k, 0]] * w + N[T[k, 1]] * u + N[T[k, 2]] * v; M /= np.linalg.norm(M, axis=1)[:, None] + 1e-9; K = np.floor(C[T[k, 0], 0] / 40 + .5)
    for l in (1, 2, 3):
        p = L[l]; Q, n0, c0, t = part(p); m0 = np.floor(c0[:, 0] / 40 + .5); g = n0 / (np.linalg.norm(n0, axis=1)[:, None] + 1e-9); new = g.copy(); hit = 0
        for m in np.unique(m0):
            s = np.flatnonzero(m0 == m); q = np.flatnonzero(K == m)
            if len(q) < 30: continue
            dd, ii = cKDTree(X[q]).query(Q[s], 24); nn = M[q[ii]]; dt = (nn * g[s][:, None]).sum(2); R = {1: .05, 2: .09, 3: .16}[l]; W = np.exp(-(dd / R) ** 2) * np.clip((dt - .25) / .4, 0, 1); tot = W.sum(1); ok = tot > .05; z = (nn * W[..., None]).sum(1); z /= np.linalg.norm(z, axis=1)[:, None] + 1e-9; new[s[ok]] = z[ok]; hit += ok.sum()
        e = np.frombuffer(raw, np.int8, p['n'] * 4, p['nn']).reshape(-1, 4).copy(); e[:, :3] = np.round(new * 127); raw[p['nn']:p['nn'] + p['n'] * 4] = e.astype(np.int8).tobytes(); out.append(f"{hit}/{p['n']} turned {np.degrees(np.arccos(np.clip((new * g).sum(1), -1, 1))).mean():.0f} deg")
    print(name, out)
open(D + '/cars.bin', 'wb').write(raw)
