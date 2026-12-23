"""Lighter versions of every body part, piece of clothing and hairstyle for people further away, each within a fixed accuracy,
and the part of the scalp that is hidden by hair (it steps back a little, so no skin shows through)."""
import json, sys, numpy as np, meshoptimizer as mo
from multiprocessing import Pool
from PIL import Image
D = sys.argv[1] if len(sys.argv) > 1 else 'assets/humans/'; J = json.load(open(D + 'humans.json')); B = bytearray(open(D + 'humans.bin', 'rb').read()); BB = bytes(B)
LIM = {2: (1.3, 3.6), 3: (3., 7.), 'hair': (4.5, 9.)}               # cm: 95 % of the surface, worst place (hair: far version)
def arr(o, t, n): return np.frombuffer(BB, t, n, o)
def dist(P, T):                                                     # points to triangles, exact
    out = np.full(len(P), 9e9); a, b, c = T[:, 0], T[:, 1], T[:, 2]; ab, ac = b - a, c - a
    for s in range(0, len(P), 48):
        p = P[s:s + 48, None]; ap, bp, cp = p - a, p - b, p - c; d1, d2, d3, d4, d5, d6 = [(x * y).sum(-1) for x, y in ((ab, ap), (ac, ap), (ab, bp), (ac, bp), (ab, cp), (ac, cp))]
        va, vb, vc = d3 * d6 - d5 * d4, d5 * d2 - d1 * d6, d1 * d4 - d3 * d2; n = va + vb + vc; n = np.where(np.abs(n) < 1e-18, 1e-18, n); v, w = vb / n, vc / n; q = a + ab * v[..., None] + ac * w[..., None]; r = np.where((v >= 0) & (w >= 0) & (v + w <= 1), ((p - q) ** 2).sum(-1), 9e9)
        for x, e, k in ((a, ab, ap), (a, ac, ap), (b, c - b, bp)): t = np.clip((e * k).sum(-1) / ((e * e).sum(-1) + 1e-18), 0, 1); r = np.minimum(r, ((p - x - e * t[..., None]) ** 2).sum(-1))
        out[s:s + 48] = np.sqrt(r.min(1))
    return out
def samp(T, m=600):
    A = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1); g = np.random.default_rng(1); i = g.choice(len(T), m, p=A / A.sum()); u = g.random((m, 2)); f = u.sum(1) > 1; u[f] = 1 - u[f]; return T[i, 0] + (T[i, 1] - T[i, 0]) * u[:, :1] + (T[i, 2] - T[i, 0]) * u[:, 1:]
def job(name):
    e = J['parts'][name]; P = arr(e['p'], np.int16, e['np'] * 3).reshape(-1, 3) * 1e-4; W = arr(e['weld'], np.uint16, e['nv']); V = np.ascontiguousarray(P[W].astype(np.float32)); L = [arr(o, np.uint16, n).astype(np.uint32) for o, n in e['lod']]; slot = e.get('slot'); res = {}
    if slot in ('eyes', 'brow', 'lash'): return name, res, None
    tri = lambda I: P[W[I.reshape(-1, 3)]]; ref = tri(L[1]); rs = samp(ref)
    def err(I):
        if len(I) < 90: return 99, 99
        T = tri(I); a, b = np.sort(dist(rs, T)) * 100, np.sort(dist(samp(T), ref)) * 100; return max(a[570], b[570]), max(a[-1], b[-1])
    seen = {}
    for l, want, tes in ((2, .12, (.006, .012, .02, .03)), (3, .043, (.012, .03, .05, .08))):
        C = [L[2]] if l == 2 else [L[3], res.get(2, (L[2],))[0]] if len(L) > 3 else [res.get(2, (L[2],))[0]]
        for te in tes:
            for src in (0, 1): d = np.zeros(len(L[src]), np.uint32); k = mo.simplify(d, L[src], V, target_index_count=max(int(len(L[0]) * want), 300), target_error=te, options=mo.SIMPLIFY_PRUNE if slot != 'hair' else 0); C.append(d[:k].copy())
        C.sort(key=len); best = None; lim = LIM['hair' if l == 3 and slot == 'hair' else l]
        for I in C + [L[1]]:
            if len(I) in seen: x = seen[len(I)]
            else: x = seen[len(I)] = err(I)
            if x[0] <= lim[0] and x[1] <= lim[1]: best = I, x; break
        res[l] = best or (L[1], (0, 0))
    cap = None
    if slot == 'hair' and e['tex'] not in ('fuzz', 'curls'):         # which skin does this hair cover?
        s = J['parts']['skin_' + e['s']]; Q = arr(s['p'], np.int16, s['np'] * 3).reshape(-1, 3) * 1e-4; w = arr(s['weld'], np.uint16, s['nv']); F = w[arr(s['lod'][0][0], np.uint16, s['lod'][0][1]).reshape(-1, 3)]; N = np.zeros_like(Q); c = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]])
        for i in range(3): np.add.at(N, F[:, i], c)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; I = L[0].reshape(-1, 3); T = tri(L[0]); U = arr(e['uv'], np.uint16, e['nv'] * 2).reshape(-1, 2) / 32767; im = np.asarray(Image.open(D + 'tex/' + e['tex'] + '.webp').convert('RGBA'))[..., 3]; h, wd = im.shape; hit = np.zeros(s['np'], bool); top = np.unique(F[(Q[F][:, :, 1] > T[..., 1].min() - .02).all(1)])
        a, ab, ac = T[:, 0], T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
        for v in top:
            o, d = Q[v] - N[v] * .004, N[v]; p = np.cross(d, ac); det = (ab * p).sum(1); ok = np.abs(det) > 1e-12; f = np.where(ok, 1 / np.where(ok, det, 1), 0); t = o - a; u = (t * p).sum(1) * f; q = np.cross(t, ab); r = (q * d).sum(1) * f; z = (ac * q).sum(1) * f; m = np.where(ok & (u >= 0) & (r >= 0) & (u + r <= 1) & (z > 0) & (z < .05))[0]
            if len(m): x = U[I[m, 0]] * (1 - u[m] - r[m])[:, None] + U[I[m, 1]] * u[m][:, None] + U[I[m, 2]] * r[m][:, None]; hit[v] = (im[np.clip(((x[:, 1] % 1) * h).astype(int), 0, h - 1), np.clip(((x[:, 0] % 1) * wd).astype(int), 0, wd - 1)] > 140).any()
        ok = hit.copy()
        for i in range(3):                                          # not the last row at the hairline
            for j in range(3): ok[F[~hit[F[:, j]], i]] = False
        cap = np.packbits(ok, bitorder='little'), int(ok.sum()), int(hit.sum()), len(top)
    return name, {l: (I.astype(np.uint16), x) for l, (I, x) in res.items()}, cap
def put(a, at=None, room=0):
    b = a.tobytes()
    if at is not None and len(b) <= room: B[at:at + len(b)] = b; return at
    while len(B) % 4: B.append(0)
    o = len(B); B.extend(b); return o
if __name__ == '__main__':
    base = len(B); tot = [0] * 4
    with Pool(4) as p: R = p.map(job, list(J['parts']), chunksize=1)
    for name, res, cap in R:
        e = J['parts'][name]; old = [list(l) for l in e['lod']]
        for l in (2, 3):
            if l not in res: continue
            I, x = res[l]; same = next((q for q in e['lod'][:l] if q[1] == len(I) and (arr(q[0], np.uint16, q[1]) == I).all()), None) if l == 2 else (e['lod'][2] if len(res[2][0]) == len(I) and (res[2][0] == I).all() else None); far = l < len(old); at = old[l] if far and old[l][0] not in [q[0] for q in old[:l]] else (None, 0)
            q = list(same) if same else [put(I, at[0], at[1] * 2), len(I)]
            if far: e['lod'][l] = q
            else: e['lod'].append(q)
        if res: n = [q[1] // 3 for q in old] + [0]; print(name.ljust(14), 'middle %4d -> %4d  (%.1f, %.1f cm)   far %4d -> %4d  (%.1f, %.1f cm)' % (n[2], e['lod'][2][1] // 3, *res[2][1], n[3], e['lod'][3][1] // 3, *res[3][1]), '  scalp %d of %d, %d on the head' % cap[1:] if cap else ''); tot = [a + b for a, b in zip(tot, (n[2], e['lod'][2][1] // 3, n[3], e['lod'][3][1] // 3))]
        if cap: e['cap'] = put(cap[0], e.get('cap'), len(cap[0]))
    json.dump(J, open(D + 'humans.json', 'w'), separators=(',', ':')); open(D + 'humans.bin', 'wb').write(B); print('bytes', base, len(B), 'triangles middle %d -> %d, far %d -> %d' % tuple(tot))
