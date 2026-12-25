"""Bare feet and socks for everybody. The toes and nails of the MakeHuman base mesh (CC0) are made round and get an arch,
the fine skin detail (lines, tendons, veins, nails) is painted here from numbers only: no photo is used anywhere.
usage: feet.py <mh download folder> <folder with humans.bin + humans.json without feet> <out folder> [picture folder]"""
import sys, os, json, math, numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); MH_, SRC, OUT_ = sys.argv[1:4]; PIC = sys.argv[4] if len(sys.argv) > 4 else None; ONLY = os.environ.get('ONLY', '')          # ONLY=paint: just the picture
import tempfile; sys.argv = [sys.argv[0], MH_, tempfile.mkdtemp()]
code = open(HERE + '/build_humans.py').read().split("SYS, PK = MH")[0].replace('import bpy\n', '').replace('from mathutils.bvhtree import BVHTree\n', '').replace('from mathutils import Vector\n', '')
exec(compile(code, 'build_humans.py', 'exec'))
UPS = {s: sk[s]['_up'] for s in SEX}; P0S = {s: sk[s]['_p0'] for s in SEX}
blob = bytearray(open(SRC + '/humans.bin', 'rb').read()); meta = json.load(open(SRC + '/humans.json'))
for s in SEX:                                                       # the same skin as in the game?
    e = meta['parts']['skin_' + s]; q = np.frombuffer(bytes(blob[e['p']:e['p'] + e['np'] * 6]), np.int16).reshape(-1, 3); assert e['np'] == len(UPS[s]) and np.abs(q - q16(P0S[s])).max() <= 1, 'other skin'
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
FL = float(RB['f'][list(groups['body'])][:, 1].min()); H1, H2 = FL + 1.18, FL + 1.36
# ---------------------------------------------------------------- one round of smoothing: four faces out of every face
foot = [(f, t) for f, t in skinF if all(RB['f'][i][1] < H2 for i in f)]; ids = sorted({i for f, _ in foot for i in f}); at = {v: k for k, v in enumerate(ids)}; ids = np.array(ids)
Q = np.array([[at[i] for i in f] for f, _ in foot]); nq, nv = len(Q), len(ids); ed, EF = {}, []
for k, q in enumerate(Q):
    for a, b in zip(q, np.roll(q, -1)): ed.setdefault((min(a, b), max(a, b)), []).append(k)
E = np.array(list(ed)); ei = {e: k for k, e in enumerate(ed)}; bnd = np.array([len(v) < 2 for v in ed.values()]); EF = np.array([(v * 2)[:2] for v in ed.values()]); vb = np.zeros(nv, bool); vb[E[bnd].ravel()] = True
nf, ne = np.zeros(nv), np.zeros(nv); np.add.at(nf, Q.ravel(), 1); np.add.at(ne, E.ravel(), 1)
def sub(X, soft=True):
    fp = X[Q].mean(1); em = X[E].mean(1); v = X.copy(); ep = em.copy()
    if soft:
        ep = np.where(bnd[:, None], em, (em * 2 + fp[EF[:, 0]] + fp[EF[:, 1]]) / 4); Fa, Ra = np.zeros_like(X), np.zeros_like(X)
        for k in range(4): np.add.at(Fa, Q[:, k], fp)
        for k in range(2): np.add.at(Ra, E[:, k], em)
        n = nf[:, None]; w = (Fa / n + 2 * Ra / ne[:, None] + (n - 3) * X) / n; v = np.where(vb[:, None], X, w)
    return np.vstack([v, ep, fp])
UVK, UVL = {}, []
def uvk(k, v):
    if k not in UVK: UVK[k] = len(UVL); UVL.append(v)
    return UVK[k]
F2 = []
for k, (f, t) in enumerate(foot):
    q = Q[k]; m = [nv + ei[(min(a, b), max(a, b))] for a, b in zip(q, np.roll(q, -1))]; c = nv + len(E) + k; tc = [uvk((i, i), VT[i]) for i in t]; tm = [uvk((min(a, b), max(a, b)), (VT[a] + VT[b]) / 2) for a, b in zip(t, t[1:] + t[:1])]; cc = uvk(('c', k), VT[t].mean(0))
    for i in range(4): F2.append(([q[i], m[i], c, m[i - 1]], [tc[i], tm[i], cc, tm[i - 1]]))
UV2 = np.array(UVL); T2, TT2 = tris(F2); W2 = np.clip(sub(SWt[ids]), 0, None); W2 /= W2.sum(1, keepdims=True)
def normals(V):
    n = np.zeros_like(V); a = np.cross(V[T2[:, 1]] - V[T2[:, 0]], V[T2[:, 2]] - V[T2[:, 0]])
    for k in range(3): np.add.at(n, T2[:, k], a)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
# ---------------------------------------------------------------- shape: an arch, a little more roundness
DISP, FRAME = {}, {}
for s in SEX:
    P = sub(RB[s][ids]); N = normals(P); L = P[:, 0] > 0; fl = P[:, 1].min(); z0, z1 = P[L][:, 2].min(), P[L][:, 2].max(); S = (P[:, 2] - z0) / (z1 - z0); x = np.abs(P[:, 0]); h = P[:, 1] - fl; lo, hi = np.zeros(len(P)), np.zeros(len(P))
    for a in np.arange(0, 1, .04):
        w = (S >= a - .02) & (S < a + .06) & (h < .5)
        if w.sum() > 4: q = (S >= a) & (S < a + .04001); lo[q], hi[q] = x[w].min(), x[w].max()
    med = np.clip(1 - (x - lo) / np.maximum(hi - lo, .1), 0, 1); up = np.clip(1 - h / .30, 0, 1); d = np.zeros_like(P)
    d[:, 1] = .105 * np.exp(-((S - .43) / .125) ** 2) * sm(.15, .95, med) * sm(0, 1, up) * sm(.3, -.5, N[:, 1]); d[:, 0] += np.sign(P[:, 0]) * .035 * np.exp(-((S - .43) / .11) ** 2) * sm(.6, 1, med) * np.clip(1 - h / .6, 0, 1)
    top = sm(H1 - .05, H1 + .12, P[:, 1]); d -= N * (.006 * top)[:, None]; DISP[s] = d; FRAME[s] = (fl, z0, z1)
    g = P + d; print(s, 'foot %.1f cm long, %.1f wide, arch %.1f mm' % ((z1 - z0) * 10, (x[L & (h < .6)].max() - x[L & (h < .6)].min()) * 10, 100 * d[:, 1].max()))
meta['foot'] = {s: [round((FRAME[s][2] - FRAME[s][1]) * U, 5), round(FRAME[s][0] * U, 5)] for s in SEX}
def add(name, s, posf, T, F, w, tex, lod, **x):
    e = add_part(name, s, posf, T, F, w, tex, lod=lod, extra=dict(slot='shoes', **x)); up = e.pop('_up'); p0 = e.pop('_p0'); print(name, s, 'points', e['np'], 'triangles', [l[1] // 3 for l in e['lod']], 'traits', len(e['m'])); return e, up, p0
def near(A, B):                                                     # for every A the closest B
    return np.concatenate([((A[i:i + 400, None] - B[None]) ** 2).sum(-1).argmin(1) for i in range(0, len(A), 400)])
skin_v = {s: RB[s][UPS[s]] for s in SEX}; inring = set(i for f, _ in skinF if all(RB['f'][j][1] < H1 for j in f) for i in f)
for s in SEX if ONLY != 'paint' else ():
    e, up, p0 = add('foot', s, lambda V: sub(V[ids]) + DISP[s], UV2, F2, W2, 'foot', (1, .27, .07, .02)); P = sub(RB[s][ids]) + DISP[s]; N = normals(P); B = np.zeros_like(V0); bp, _ = tris(bodyF); a = np.cross(RB[s][bp[:, 1]] - RB[s][bp[:, 0]], RB[s][bp[:, 2]] - RB[s][bp[:, 0]])
    for k in range(3): np.add.at(B, bp[:, k], a)
    B /= np.linalg.norm(B, axis=1, keepdims=True) + 1e-9; k = sm(H1 - .25, H1 - .02, P[:, 1])[:, None]; N = N * (1 - k) + sub(B[ids], False) * k; N /= np.linalg.norm(N, axis=1, keepdims=True); e['rn'] = put(np.round(N[up] * 127).astype(np.int8))[0]
    hd = np.isin(UPS[s], list(inring)); e['hide'] = put(np.packbits(hd, bitorder='little'))[0]; e['under'] = put(np.packbits(hd & False, bitorder='little'))[0]; e['src'] = put(near(P[up], skin_v[s]).astype(np.uint16))[0]
# ---------------------------------------------------------------- socks: a smooth hull around the whole foot
M = 24
def hull(p):
    p = p[np.lexsort((p[:, 1], p[:, 0]))]; o = []
    for q in (p, p[::-1]):
        l = []
        for a in q:
            while len(l) > 1 and (l[-1][0] - l[-2][0]) * (a[1] - l[-2][1]) - (l[-1][1] - l[-2][1]) * (a[0] - l[-2][0]) <= 1e-12: l.pop()
            l.append(a)
        o += l[:-1]
    return np.array(o)
TL = T2[(W2[T2[:, 0]][:, [BONES.index(b) for b in ('calf_l', 'foot_l', 'ball_l')]].sum(1) > .5)]
RIM = [i for i in np.flatnonzero(vb) if RB['f'][ids[i]][0] > 0]
def loft(V, off=.024):
    P = sub(V[ids]); P = P + DISP['f']; X = P[np.unique(TL)]; fl, z0, z1 = X[:, 1].min(), X[:, 2].min(), X[:, 2].max(); R = []; tb = P[RIM][:, 1].min(); yp = tb - .36; pz = X[np.abs(X[:, 1] - yp) < .06][:, 2].max() + .03; pv = np.array([yp, pz])
    cuts = [(np.array([y, 0.]), np.array([-1., 0.])) for y in (tb - .02, tb - .13, tb - .25)] + [(pv, np.array([-math.cos(a), math.sin(a)])) for a in np.linspace(.18, 1.40, 7)] + [(np.array([0., z]), np.array([0., 1.])) for z in pz + (z1 - pz) * np.array([.07, .20, .33, .46, .58, .70, .80, .88, .945, .987])]
    A, B, C = P[TL[:, 0]], P[TL[:, 1]], P[TL[:, 2]]
    for o, n in cuts:                                               # planes contain the x axis; n and o are (y, z)
        d = [(q[:, 1] - o[0]) * n[0] + (q[:, 2] - o[1]) * n[1] for q in (A, B, C)]; pts = []
        for i, j in ((0, 1), (1, 2), (2, 0)):
            c = (d[i] * d[j]) < 0; t = (d[i][c] / (d[i][c] - d[j][c]))[:, None]; Y = (A, B, C); pts.append(Y[i][c] + (Y[j][c] - Y[i][c]) * t)
        pts = np.vstack(pts); u = np.array([n[1], -n[0]]); q = np.c_[pts[:, 0], (pts[:, 1] - o[0]) * u[0] + (pts[:, 2] - o[1]) * u[1]]; h = hull(q); c = (h.max(0) + h.min(0)) / 2; ring = []
        for k in range(M):
            a = 2 * math.pi * k / M; dr = np.array([math.sin(a), math.cos(a)]); r = 0; h2 = np.roll(h, -1, 0)
            for p, w in zip(h, h2):
                e = w - p; den = dr[0] * e[1] - dr[1] * e[0]
                if abs(den) < 1e-12: continue
                t = ((p[0] - c[0]) * e[1] - (p[1] - c[1]) * e[0]) / den; v = ((p[0] - c[0]) * dr[1] - (p[1] - c[1]) * dr[0]) / den
                if t > 0 and -1e-6 <= v <= 1 + 1e-6: r = max(r, t)
            ring.append(r + off)
        r = np.array(ring); r = (np.roll(r, 1) + 2 * r + np.roll(r, -1)) / 4; a = 2 * np.pi * np.arange(M) / M; w = c + np.c_[np.sin(a), np.cos(a)] * r[:, None]; R.append(np.c_[w[:, 0], o[0] + w[:, 1] * u[0], o[1] + w[:, 1] * u[1]])
    R = np.array(R); tip = R[-1].mean(0); tip[2] += .03; G = R.copy()
    for k in range(1, len(R) - 1): G[k] = (R[k - 1] + 2 * R[k] + R[k + 1]) / 4
    G[:, :, 1] = np.maximum(G[:, :, 1], fl - .004); left_ = np.vstack([G.reshape(-1, 3), tip]); r = left_.copy(); r[:, 0] *= -1; return np.vstack([left_, r])
nr_ = 20; nl = nr_ * M + 1; SF, ST = [], []; tu = lambda i, k: (i * (M + 1) + k)
for i in range(nr_):
    for k in range(M + 1): ST.append((k / M, 1 - i / nr_))
ST.append((.5, 0.))
for sd in (0, 1):
    o = sd * nl
    for i in range(nr_ - 1):
        for k in range(M): f = [i * M + k, i * M + (k + 1) % M, (i + 1) * M + (k + 1) % M, (i + 1) * M + k]; t = [tu(i, k), tu(i, k + 1), tu(i + 1, k + 1), tu(i + 1, k)]; f = [o + v for v in f]; SF.append((f, t) if sd else (f[::-1], t[::-1]))
    for k in range(M): f = [o + (nr_ - 1) * M + k, o + (nr_ - 1) * M + (k + 1) % M, o + nl - 1]; t = [tu(nr_ - 1, k), tu(nr_ - 1, k + 1), len(ST) - 1]; SF.append((f, t) if sd else (f[::-1], t[::-1]))
ST = np.array(ST)
for s in SEX if ONLY != 'paint' else ():
    P = loft(RB[s]); W = W2[near(P, sub(RB[s][ids]) + DISP[s])]; Pt, _ = tris(SF); a = np.cross(P[Pt[:, 1]] - P[Pt[:, 0]], P[Pt[:, 2]] - P[Pt[:, 0]]); c = P[Pt].mean(1); ctr = np.array([np.sign(c[:, 0]) * np.abs(P[:nl, 0]).mean(), c[:, 1] * 0 + P[:, 1].mean(), c[:, 2]]).T; assert ((a * (c - ctr)).sum(1) > 0).mean() > .8, 'inside out'
    e, up, p0 = add('socks', s, loft, ST, SF, W, 'socks', (1, .75, .3, .1)); v = skin_v[s]; ft = np.isin(UPS[s], ids); top = P[:M, 1].mean(); e['hide'] = put(np.packbits(ft & (v[:, 1] < top - .13), bitorder='little'))[0]; e['under'] = put(np.packbits(ft & (v[:, 1] < top + .02), bitorder='little'))[0]
# ---------------------------------------------------------------- the picture of the skin: height, shade, blood or nail
SZ = 2048; FP = sub(V0[ids]) + (DISP['f'] + DISP['m']) / 2; FN = normals(FP); isl = [k for k, t in enumerate(T2) if FP[t][:, 0].min() > 0]; uvc = UV2[TT2[isl]].mean(1); main = [k for k, c in zip(isl, uvc) if c[0] < .45]; mu = UV2[TT2[main]].reshape(-1, 2); a, b = mu.min(0), mu.max(0); pad = .002; FR = [a[0] - pad, a[1] - pad, b[0] + pad, b[1] + pad]
ru = UV2[TT2[[k for k, t in enumerate(T2) if FP[t][:, 0].max() < 0]]]; pr = {tuple(np.round(p * [-1, 1, 1], 4)): i for i, p in enumerate(np.round(FP, 4))}; vu = {}
for t, tt in zip(T2, TT2):
    for i, j in zip(t, tt): vu.setdefault(i, UV2[j])
SM = [vu[i][0] + vu[pr[tuple(np.round(FP[i], 4))]][0] for i in vu if FP[i][0] > 0 and tuple(np.round(FP[i], 4)) in pr and vu[i][0] < .45 and vu[pr[tuple(np.round(FP[i], 4))]][0] < .45]; SV_ = [abs(vu[i][1] - vu[pr[tuple(np.round(FP[i], 4))]][1]) for i in vu if FP[i][0] > 0 and tuple(np.round(FP[i], 4)) in pr and vu[i][0] < .45]; print('mirror: sum of u', np.median(SM), 'spread', np.ptp(np.percentile(SM, [2, 98])), 'v', np.percentile(SV_, 98)); MU = float(np.median(SM))
meta['footuv'] = [round(v, 6) for v in (FR[0], 1 - FR[3], FR[2] - FR[0], FR[3] - FR[1], MU)]; print('foot uv', meta['footuv'])
IMG = np.zeros((SZ, SZ, 6), np.float32); HIT = np.zeros((SZ, SZ), bool)
for k in main:
    X = (UV2[TT2[k]] - FR[:2]) / (np.array(FR[2:]) - FR[:2]) * SZ; X[:, 1] = SZ - X[:, 1]; A = np.c_[FP[T2[k]], FN[T2[k]]]; x0, y0 = np.maximum(np.floor(X.min(0) - 3).astype(int), 0); x1, y1 = np.minimum(np.ceil(X.max(0) + 3).astype(int), SZ); yy, xx = np.mgrid[y0:y1, x0:x1] + .5; a, b, c = X; d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(d) < 1e-9: continue
    u = ((b[1] - c[1]) * (xx - c[0]) + (c[0] - b[0]) * (yy - c[1])) / d; v = ((c[1] - a[1]) * (xx - c[0]) + (a[0] - c[0]) * (yy - c[1])) / d; w = 1 - u - v; e = 2.6 / max(math.sqrt(abs(d)), 1); inn = (u >= -1e-6) & (v >= -1e-6) & (w >= -1e-6); H_ = HIT[y0:y1, x0:x1]; ok = (u > -e) & (v > -e) & (w > -e) & (inn | ~H_); IMG[y0:y1, x0:x1][ok] = (u[..., None] * A[0] + v[..., None] * A[1] + w[..., None] * A[2])[ok]; H_ |= inn
px = math.sqrt(np.linalg.norm(np.cross(FP[T2[main]][:, 1] - FP[T2[main]][:, 0], FP[T2[main]][:, 2] - FP[T2[main]][:, 0]), axis=1).sum() / 2 / HIT.sum()) * 100; print('one point of the picture is %.2f mm' % px)
WR = np.abs(IMG).sum(-1) > 0; X, Y, Z, NX, NY, NZ = IMG[WR].T; NP_ = len(X); print('points to paint', NP_); L_ = FP[:, 0] > 0; fl, z0, z1 = FP[:, 1].min(), FP[L_][:, 2].min(), FP[L_][:, 2].max(); S = (Z - z0) / (z1 - z0); rs = np.random.default_rng(11); mm = .01
def vnoise(n, seed, ax=1., ay=1.):                                  # smooth noise over the skin itself; n: size of a spot in mm
    r = np.random.default_rng(seed); G = r.random((64, 64, 64)).astype(np.float32); p = [X / (n * mm * ax), Y / (n * mm), Z / (n * mm * ay)]; i = [np.floor(q).astype(int) for q in p]; f = [q - k for q, k in zip(p, i)]; f = [q * q * (3 - 2 * q) for q in f]; o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): o = o + G[(i[0] + a) & 63, (i[1] + b) & 63, (i[2] + c) & 63] * (f[0] if a else 1 - f[0]) * (f[1] if b else 1 - f[1]) * (f[2] if c else 1 - f[2])
    return o
hgt, crease, blood, shade, nail = np.zeros((5, NP_), np.float32); edge = np.full(NP_, -9., np.float32); smin = lambda a, b, k: (lambda h: a * h + b * (1 - h) - k * h * (1 - h))(np.clip(.5 + .5 * (b - a) / k, 0, 1))
sole = sm(-.15, -.6, NY); upper = sm(-.05, .45, NY); y_ = Y - fl; wob = [vnoise(7, 21) - .5, vnoise(3, 22) - .5, vnoise(16, 23) - .5]
def line(dist, d, w, mask):                                         # a fold: a fine valley between two soft swellings
    global hgt, crease
    g = np.exp(-(dist / (w * mm)) ** 2) * mask; hgt += -d * g + d * .32 * np.exp(-(dist / (w * 3.2 * mm)) ** 2) * mask; crease = np.maximum(crease, g * min(1, d / .35))
# toes: middle line at the tip and at the web, height of the joints (z)
TOE = [((1.933, 1.915), (1.895, 1.44), (1.63,)), ((2.160, 1.907), (2.152, 1.45), (1.777, 1.63)), ((2.320, 1.82), (2.312, 1.40), (1.703, 1.60)), ((2.463, 1.667), (2.458, 1.38), (1.577, 1.497)), ((2.600, 1.56), (2.603, 1.35), (1.443,))]
WI = [.155, .078, .076, .072, .070]; bx = lambda i, z: np.interp(z, [TOE[i][1][1], TOE[i][0][1]], [TOE[i][1][0], TOE[i][0][0]]); td = np.stack([np.abs(X - bx(i, Z)) / WI[i] for i in range(5)]); tid = td.argmin(0); web = np.array([t[1][1] for t in TOE])[tid]; intoe = sm(-.02, .03, Z - web)
# sole: folds across the arch, longer ones towards the toes, the fine net of the skin
lo_ = np.interp(S, [.0, .1, .25, .43, .6, .72, 1], [2.02, 1.93, 1.90, 1.93, 1.83, 1.77, 1.80]); wd = np.interp(S, [.0, .1, .25, .43, .6, .72, 1], [.45, .56, .62, .62, .78, .92, .9]); q = (X - lo_) / wd
for k in range(74):
    c = rs.uniform(.25, .68) if k < 60 else rs.uniform(.14, .28); a = rs.uniform(-.05, .42) if rs.random() < .75 else rs.uniform(.3, .6); b = a + rs.uniform(.18, .62); sl = rs.uniform(-.085, .02); cu = rs.uniform(-.10, .06); f = c + sl * (q - .3) + cu * (q - .45) ** 2 + .016 * wob[0] + .006 * wob[1]; dep = rs.uniform(.12, .34) * (1.25 - .7 * abs(c - .46) / .2) * rs.choice([1, .7, .5, 1.5]); line((S - f) * (z1 - z0), max(dep, .05), rs.uniform(.32, .62), sole * sm(a - .05, a + .10, q) * sm(b + .08, b - .12, q) * (1 - intoe))
for k in range(9):                                                  # lengthwise, from between the first toes down
    c = rs.uniform(.16, .62); a = rs.uniform(.40, .56); b = a + rs.uniform(.12, .22); f = c + rs.uniform(-.5, .3) * (S - .55) + .10 * wob[0] + .03 * wob[1]; line((q - f) * wd, rs.uniform(.06, .17), rs.uniform(.30, .50), sole * sm(a, a + .05, S) * sm(b, b - .06, S))
for k in range(5):                                                  # round the ball of the big toe
    r = .30 + .045 * k + .02 * rs.random(); d = np.hypot((X - 1.95), (Z - 1.30) * .86) - r - .05 * wob[2] - .02 * wob[1]; line(d, .17 - .02 * k, .42, sole * sm(.30, .5, q) * sm(.92, .70, q) * sm(1.42, 1.30, Z) * sm(.70, .95, Z))
for i in range(5):                                                  # under and over the joints of the toes
    m = (tid == i) * sm(1.35, .9, td[i]); w = TOE[i][1][1]
    for o, d in ((.030, .30), (.055, .13)): line(Z - (w + o + .10 * WI[i] * np.cos(td[i] * 1.5) + .012 * wob[0]), d, .45, m * sole)
    for j in TOE[i][2]:
        for o in (-.012, .014): line(Z - (j + o - .02 + .010 * wob[0]), rs.uniform(.12, .2), .36, m * sole)
        for o in (-.041, -.031, -.022, -.013, -.004, .006, .015, .025, .035): line(Z - (j + o + .010 * wob[0] + .007 * wob[1] + .010 * (1 - np.cos(td[i] * 1.6)) * np.sign(o) + rs.uniform(-.003, .003)), rs.uniform(.11, .26) * (1.15 - 12 * abs(o)), rs.uniform(.24, .38), m * upper * sm(1.08, .50, td[i]))
        k_ = m * upper * np.exp(-((Z - j) / .036) ** 2); hgt += .16 * k_; shade -= .085 * k_ * (.75 + .5 * vnoise(1.2, 71))
heel = sm(.20, .06, S); rim = heel * sm(.34, .06, y_) * sm(-.95, -.55, NY)
an = np.arctan2(X - 2.20, z0 + .30 - Z)
for k in range(26): c = rs.uniform(-1.9, 1.9); line((an - c - .10 * wob[0]) * .26, rs.uniform(.04, .14), rs.uniform(.26, .42), rim * (rs.random() * .6 + .4) * sm(rs.uniform(.12, .36), .05, y_))
fine = lambda n, sd, ax=1., ay=1.: 1 - np.abs(2 * vnoise(n, sd, ax, ay) - 1)
net = np.maximum(fine(1.5, 31, 2.6) ** 6, .8 * fine(1.3, 32, 1.5, 1.6) ** 6); hgt -= sole * net * .068 * (1 - .35 * intoe); crease = np.maximum(crease, sole * net * .36)
net2 = np.maximum(fine(1.1, 33) ** 7, fine(1.4, 34, .8, 1.5) ** 7); net3 = fine(2.3, 37, .7, 1.7) ** 8; hgt -= upper * (net2 * .038 + net3 * .034); crease = np.maximum(crease, upper * np.maximum(net2 * .20, net3 * .17)); hgt += (vnoise(.7, 35) - .5) * .030 + (vnoise(4.5, 36) - .5) * .10
# back of the foot: tendons to every toe, veins under the skin
for i, (h_, w_) in enumerate([(.56, 2.7), (.30, 2.1), (.27, 2.0), (.23, 2.0), (.17, 2.0)]):
    zz = np.linspace(.42, TOE[i][1][1] + .10, 12); xx = 2.17 + .035 * i + (TOE[i][1][0] - 2.17 - .035 * i) * ((zz - .42) / (zz[-1] - .42)) ** .92; d = X - np.interp(Z, zz, xx) - .012 * wob[2]; hgt += h_ * (.55 + .9 * vnoise(14, 51 + i)) * np.exp(-(d / (w_ * mm)) ** 2) * upper * sm(.42, .75, Z) * sm(zz[-1] + .04, zz[-1] - .28, Z)
def vein(pts, h_, w_):
    global hgt, shade
    p = np.array(pts); best = np.full(X.shape, 9., np.float32)
    for a, b in zip(p, p[1:]): e = b - a; t = np.clip(((X - a[0]) * e[0] + (Z - a[1]) * e[1]) / (e @ e), 0, 1); best = np.minimum(best, np.hypot(X - a[0] - t * e[0] + .030 * wob[2], Z - a[1] - t * e[1] + .024 * wob[0]))
    g = np.exp(-(best / (w_ * mm)) ** 2) * upper; g = g * sm(.25, .60, vnoise(11, 61)); hgt += h_ * .52 * g; shade -= .022 * g
vein([(1.86, 1.02), (1.95, 1.17), (2.12, 1.21), (2.32, 1.15), (2.50, 1.00)], .42, 1.7); vein([(1.86, 1.02), (1.90, .72), (1.98, .42), (2.02, .10)], .46, 1.9); vein([(2.50, 1.00), (2.48, .72), (2.40, .45)], .34, 1.6); vein([(2.12, 1.21), (2.10, 1.36)], .28, 1.4); vein([(2.32, 1.15), (2.38, 1.32)], .26, 1.3); vein([(1.98, .60), (2.18, .72), (2.30, .92), (2.32, 1.15)], .24, 1.3)
# blood under the skin: heel, ball, outer edge and the toe pads are pink, the arch is pale
blood += sole * (.95 * sm(.24, .10, S) + .80 * np.exp(-(np.hypot(X - 1.97, Z - 1.27) / .24) ** 2) + .62 * np.exp(-(np.hypot(X - 2.47, Z - 1.10) / .20) ** 2) + .40 * sm(.62, .95, q) * sm(.15, .3, S) * sm(.75, .6, S) + .85 * intoe * sm(.02, .16, Z - web)) * (.78 + .44 * vnoise(9, 41)); blood += upper * intoe * (.30 + .35 * sm(.10, .30, Z - web)); blood += (1 - sole) * (1 - upper) * (.34 + .3 * heel); blood += upper * .10 * vnoise(12, 42)
for i in range(5):
    for j in TOE[i][2]: blood += .22 * upper * (tid == i) * np.exp(-((Z - j) / .035) ** 2)
shade += sole * (1 - np.clip(blood, 0, 1)) * .035 + (vnoise(5, 43) - .5) * .06 + (vnoise(1.6, 44) - .5) * .035 - .10 * sm(.55, .9, np.abs(NX)) * intoe * sm(.9, 1.15, td.min(0)) - .16 * np.exp(-(np.abs(Z - web) / .022) ** 2) * sm(.75, 1.05, td.min(0)) * (tid < 5)
# nails: measured on the nail faces of the base mesh
fc = {k: (f, t) for k, (f, t) in enumerate(F0)}; PL = [[12685, 12604, 12876, 12601], [12308, 12647, 12366, 12648, 12450, 12644], [12702, 12912, 12909, 12698, 12890, 12697], [12934, 12796, 12490, 12795, 12939, 12794], [13105, 13074, 13030, 13073]]; VM = V0; PL[4] += [k for k, (f, t) in fc.items() if G0[k] == 'body' and VM[f][:, 0].min() > 2.556 and VM[f][:, 0].max() < 2.648 and 1.47 < VM[f][:, 2].mean() < 1.505 and np.cross(VM[f[2]] - VM[f[0]], VM[f[3]] - VM[f[1]])[1] > 0 and VM[f][:, 1].mean() > fl + .10 and k not in PL[4]]
for i, l in enumerate(PL):
    f = np.array([fc[k][0] for k in l]); p = VM[f]; n = np.cross(p[:, 2] - p[:, 0], p[:, 3] - p[:, 1]).sum(0); n /= np.linalg.norm(n); fw = np.array([TOE[i][0][0] - TOE[i][1][0], 0, TOE[i][0][1] - TOE[i][1][1]]); fw /= np.linalg.norm(fw); fw -= n * (fw @ n); fw /= np.linalg.norm(fw); ac = np.cross(n, fw); v = VM[np.unique(f)]; a, b = v @ fw, v @ ac; c0 = (b.max() + b.min()) / 2; hw = (b.max() - b.min()) / 2 * (1.10 if i else 1.14); ba, le = a.min() - .004, (a.max() - a.min()) * 1.05; kl, kw, off = [(1, 1, 0), (1.06, 1, 0), (1.36, 1, 0), (1.62, .98, 0), (.74, .76, -.05)][i]; ba, le, hw = ba + le * (1 - kl + off), le * kl, hw * kw  # every nail in the right proportion: 15, 10, 9, 8 and 7 mm wide
    pt = np.stack([X, Y, Z], -1); u = (pt @ ac - c0) / hw; t = (pt @ fw - ba) / le; fac = sm(.12, .45, NX * n[0] + NY * n[1] + NZ * n[2]) * (tid == i) * (np.abs(pt @ n - v.mean(0) @ n) < .10); r = np.abs(u); base_ = .20 * np.clip(r, 0, 1) ** 2.2; tip_ = 1.03 - .065 * r ** 3.4; side = 1 - .13 * np.clip(.42 - t, 0, 1)
    dd = smin(smin((t - base_) * le / mm, (tip_ - t) * le / mm, .5), (side - r) * hw / mm, np.interp(t, [.35, .75], [1.5 if i else 2.6, .75 if i else 1.25])) + .10; near_ = (fac > .02) & (np.abs(u) < 1.6) & (t > -.6) & (t < 1.5); ins = sm(-.22, .22, dd) * fac; ed_ = np.exp(-((dd + .10) / .42) ** 2) * fac; free = sm(.35, -.1, (tip_ - t) * le / mm) * sm(1.25, 1.0, t) * (r < 1) * fac; print('nail', i + 1, 'width %.1f mm, length %.1f mm' % (hw * 200, le * 100), 'points', int((ins > .5).sum()))
    hgt = hgt * (1 - ins) + ins * (.42 - .34 * r ** 2 + .05 * np.cos(u * 21 + 3 * wob[0]) * .12) - .46 * ed_ * (1 - free) + .20 * np.exp(-((dd + 1.05) / .60) ** 2) * fac * (1 - ins) * sm(1.0, .8, t); crease = crease * (1 - ins); shade = shade * (1 - ins) - .16 * ed_ * (1 - ins); al = np.clip((t - base_) / np.maximum(tip_ - base_, .1), 0, 1); al = np.clip(al + .25 * np.clip(r, 0, 1) ** 2.1 * np.clip(al / .66, 0, 1) ** 2 * np.clip((1 - al) / .34, 0, 1), 0, 1); nail = np.where(near_ & (dd > -.75), 1 + al, nail); edge = np.where(near_, np.maximum(edge, dd), edge); blood += .30 * np.exp(-(np.clip(-dd, 0, 9) / 2.2) ** 2) * fac * (1 - ins)
def pack(size):
    a = np.clip(.5 + hgt / 3.2, 0, 1); b = np.clip(.5 + shade - crease * .30, 0, 1); c = np.where(nail >= 1, .54 + .46 * (nail - 1), np.clip(blood, 0, 1) * .42); e_ = np.clip(.5 + edge / 3.2, 0, 1); o = []
    for q in (a, b, c, e_):
        g = np.full((SZ, SZ), .1 if q is c else 0. if q is e_ else float(q.mean()), np.float32); g[WR] = q; o.append(Image.fromarray((g * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS))
    s = Image.new('L', (size, size * 4))
    for k, im in enumerate(o): s.paste(im, (0, k * size))
    return s
os.makedirs(OUT_ + '/tex', exist_ok=True); sh = pack(1024); sh.convert('RGB').save(OUT_ + '/tex/feet.webp', quality=88, method=6); print('feet.webp', os.path.getsize(OUT_ + '/tex/feet.webp') // 1024, 'KB')
# knit of the socks: ribs at the top, fine stitches below, stronger heel and toes
yy, xx = np.mgrid[0:512, 0:512] / 512.; r = np.random.default_rng(3); st = .5 + .5 * np.cos(xx * 2 * np.pi * 64); ro = .5 + .5 * np.cos(yy * 2 * np.pi * 128 + 1.5 * np.sin(xx * 2 * np.pi * 64)); rib = .5 + .5 * np.cos(xx * 2 * np.pi * 40); tp = sm(.17, .15, yy); k = (.80 + .10 * st + .06 * ro) * (1 - tp) + tp * (.70 + .26 * rib + .04 * ro); toe_ = sm(.86, .87, yy); k = k * (1 - .10 * toe_) - .05 * np.exp(-((yy - .865) / .004) ** 2) - .08 * np.exp(-((yy - .16) / .004) ** 2); k += r.normal(0, .016, k.shape)
Image.fromarray((np.clip(k, 0, 1) * 255).astype(np.uint8)).convert('RGB').save(OUT_ + '/tex/socks.webp', quality=82, method=5)
for n in ('socks',):
    if n not in meta['layers']: meta['layers'].append(n)
for n in ('socks', 'feet'):
    if n not in meta['files']: meta['files'].append(n)
if ONLY != 'paint': json.dump(meta, open(OUT_ + '/humans.json', 'w'), separators=(',', ':')); print('humans.bin', open(OUT_ + '/humans.bin', 'wb').write(blob)); print('humans.bin', len(blob), 'was', os.path.getsize(SRC + '/humans.bin'))
if PIC:                                                             # how it looks, from the side of the numbers
    sh.resize((512, 2048)).save(PIC + '/feet_sheet.png'); lt = np.array([-.35, .8, .5]); lt /= np.linalg.norm(lt)
