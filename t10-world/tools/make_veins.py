"""The skin of the dead: veins that grow over the real shape of the body (they start at the neck, the armpits and the knees and
branch out like water does), in the layout of the skin's picture (1024 x 1024).
usage: python3 make_veins.py [out.bin]"""
import json, sys, os
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.ndimage import gaussian_filter, map_coordinates

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../assets/humans/')
rng = np.random.default_rng(9)
m = json.load(open(D + 'humans.json')); b = open(D + 'humans.bin', 'rb').read(); e = m['parts']['skin_m']
P = np.frombuffer(b, np.int16, e['np'] * 3, e['p']).reshape(-1, 3) * 1e-4
wd = np.frombuffer(b, np.uint16, e['nv'], e['weld']); uv = np.frombuffer(b, np.uint16, e['nv'] * 2, e['uv']).reshape(-1, 2) / 32767.
I = np.frombuffer(b, np.uint16, e['lod'][0][1], e['lod'][0][0]).reshape(-1, 3)
J = np.array(m['joints']['m']['base'])                       # 5 head, 8/12 elbows, 9/13 hands, 15/19 knees
SZ = 1024
a = uv[I]; c = a.mean(1) * SZ
ok = ~((c[:, 0] > 768) & (c[:, 1] > 872)) & ~((c[:, 0] < 165) & (c[:, 1] > 365) & (c[:, 1] < 472)) & ((a.max(1) - a.min(1)).max(1) < .12)
I = I[ok]; a = a[ok]; p = P[wd[I]]
n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); A = np.linalg.norm(n, axis=1) / 2; n = n / (2 * A[:, None] + 1e-12)
f0, f1 = a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]; au = np.abs(f0[:, 0] * f1[:, 1] - f0[:, 1] * f1[:, 0]) / 2; pxm = np.sqrt(au / (A + 1e-12)) * SZ          # pixels per metre
# many points on the skin
N = 190000; t = rng.choice(len(I), N, p=A / A.sum()); r1 = np.sqrt(rng.random(N)); r2 = rng.random(N); w = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
X = (p[t] * w[..., None]).sum(1); T = (a[t] * w[..., None]).sum(1); Nn = n[t]; K = pxm[t]
hd = J[5]; y0 = hd[1]
def noise(X, s, seed):
    g = gaussian_filter(np.random.default_rng(seed).standard_normal((64, 64, 64)), 1.0, mode='wrap'); g /= g.std(); return map_coordinates(g, (X / s % 64).T, order=1, mode='wrap')
Q = noise(X, .0065, 1) * .75 + noise(X, .0032, 2) * .5 + noise(X, .016, 3) * .5
d, k = cKDTree(X).query(X, 13); i0 = np.repeat(np.arange(N), 12); i1 = k[:, 1:].ravel(); L = d[:, 1:].ravel(); go = (np.einsum('ij,ij->i', Nn[i0], Nn[i1]) > .15) & (L < .012); i0, i1, L = i0[go], i1[go], L[go]
W = L * (.28 + 1.15 * np.exp(.95 * (Q[i0] + Q[i1]) / 2)) * rng.uniform(.8, 1.2, len(L)); Gr = coo_matrix((W, (i0, i1)), shape=(N, N)).tocsr()
near = lambda q: int(np.argmin(((X - np.array(q)) ** 2).sum(1)))
s = lambda x: [x, -x]
roots = []
for g in (1, -1):
    roots += [near([g * .052, y0 - .115, -.005]), near([g * .030, y0 - .110, .06])]                          # neck: outer and front vein
    el, sh = J[8 if g > 0 else 12], J[7 if g > 0 else 11]; u = sh + (el - sh) * .12; roots += [near(u + [0, -.03, .04]), near(u + [0, -.05, -.01])]
    kn = J[15 if g > 0 else 19]; roots += [near(kn + [-g * .03, .05, .0]), near(kn + [g * .02, .05, -.05])]
D0, pre, src = dijkstra(Gr, directed=False, indices=roots, return_predecessors=True, min_only=True)
# where the thinnest ones end: close together on face, neck and hands
y = X[:, 1]; face = (y > y0 - .085) & (X[:, 2] > hd[2] + .0); neck = (y > y0 - .15) & (y <= y0 + .02) & ~face; hand = np.minimum(((X - J[9]) ** 2).sum(1), ((X - J[13]) ** 2).sum(1)) ** .5 < .20
arm = np.abs(X[:, 0]) > np.abs(J[7][0]) + .02; fore = np.abs(X[:, 0]) > np.abs(J[8][0]) - .02; leg = y < J[15][1] + .08; foot = y < J[16][1] + .02
R = np.full(N, .040); R[arm] = .030; R[fore] = .021; R[hand] = .0135; R[leg] = .034; R[foot] = .018; R[neck] = .0125; R[face] = .0074
scalp = (y > y0 + .085) & (X[:, 2] < hd[2] + .06) | (y > y0 + .03) & (X[:, 2] < hd[2] - .01); R[scalp] = .05
free = np.isfinite(D0).copy(); ends = []
tr = cKDTree(X)
for i in rng.permutation(N):
    if free[i]: ends.append(i); free[tr.query_ball_point(X[i], R[i] * rng.uniform(.8, 1.3))] = False
flow = np.zeros(N); segs = {}
for i in ends:
    j = i
    while pre[j] >= 0: flow[j] += 1; segs[j] = pre[j]; j = pre[j]
print(len(ends), 'ends', len(segs), 'pieces', 'most', flow.max())
# smooth the ways: every point moves towards the middle of the one before and the ones after it
idx = np.array(list(segs)); par = np.array([segs[i] for i in idx]); XT = T * SZ; same = np.linalg.norm(XT[idx] - XT[par], axis=1) < .02 * SZ
Z = XT.copy()
for _ in range(5):
    S = np.zeros_like(Z); C = np.zeros(N); q = same; np.add.at(S, idx[q], Z[par[q]]); np.add.at(C, idx[q], 1); wq = flow[idx[q]] / np.maximum(1, flow[par[q]]); np.add.at(S, par[q], Z[idx[q]] * wq[:, None]); np.add.at(C, par[q], wq); mv = C > 1.2; Z[mv] = Z[mv] * .45 + S[mv] / C[mv][:, None] * .55
# every vein as a line with few corners: where it starts, how thick it is there, and the way to the next corners. the game draws soft veins from it (js/dead.js)
kids = {}
for i, q in segs.items(): kids.setdefault(q, []).append(i)
ok_ = dict(zip(idx.tolist(), same.tolist())); start = [(q, i) for q in kids for i in kids[q] if pre[q] < 0]; lines = []
def slim(L, tol):
    if len(L) < 3: return L
    a, b_ = L[0], L[-1]; d = b_ - a; l = np.hypot(*d) + 1e-9; h = np.abs((L[1:-1, 0] - a[0]) * d[1] - (L[1:-1, 1] - a[1]) * d[0]) / l; k = int(h.argmax()) + 1
    return np.stack([a, b_]) if h[k - 1] < tol else np.concatenate([slim(L[:k + 1], tol)[:-1], slim(L[k:], tol)])
while start:
    q, i = start.pop(); L = [Z[q]] if ok_[i] else []; f = flow[i]
    while True:
        L.append(Z[i]); c_ = sorted(kids.get(i, []), key=lambda j: -flow[j])
        for j in c_[1:]: start.append((i, j))
        if not c_: break
        if not ok_[c_[0]]: start.append((i, c_[0])); break
        i = c_[0]
    if len(L) > 1 and np.abs(np.diff(np.array(L), axis=0)).sum() > 4: lines.append((f, slim(np.array(L), .9)))
lines.sort(key=lambda l: (int(l[1][0][1]) // 32, l[1][0][0])); X0, Y0, W0, C0, DX, DY = [], [], [], [], [], []
for f, L in lines:
    Lq = [np.round(L[0]).astype(int)]
    for c_ in L[1:]:
        t_ = np.round(c_).astype(int); k = int(max(1, np.ceil(np.abs(t_ - Lq[-1]).max() / 120))); o_ = Lq[-1]
        for u in range(1, k + 1): Lq.append(np.round(o_ + (t_ - o_) * u / k).astype(int))
    X0.append(Lq[0][0]); Y0.append(Lq[0][1]); C0.append(len(Lq) - 1); W0.append(int(np.clip(round(16 * np.log2(1 + f)), 0, 255))); D_ = np.diff(np.array(Lq), axis=0); DX += D_[:, 0].tolist(); DY += D_[:, 1].tolist()
out = sys.argv[1] if len(sys.argv) > 1 else D + 'veins.bin'
data = np.array([len(lines), len(DX)], '<u2').tobytes() + np.array(X0, '<u2').tobytes() + np.array(Y0, '<u2').tobytes() + np.array(W0, np.uint8).tobytes() + np.array(C0, np.uint8).tobytes() + np.array(DX, np.int8).tobytes() + np.array(DY, np.int8).tobytes()
open(out, 'wb').write(data); import zlib; print(out, len(data), 'bytes, packed', len(zlib.compress(data, 9)), len(lines), 'veins', len(DX), 'corners')
