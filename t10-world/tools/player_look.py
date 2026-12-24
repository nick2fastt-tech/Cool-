"""The player's own look: a rounded afro, wide black jeans, black running shoes and a softer face.
Everything is worked out from the body parts that build_humans.py made and is added at the end of humans.bin.
usage: player_look.py <folder with the untouched humans.bin, humans.json and player_skin.webp> <assets/humans>"""
import sys, json, math, os, numpy as np, meshoptimizer as mo
from PIL import Image, ImageDraw, ImageFilter, ImageFont
SRC, OUT = sys.argv[1], sys.argv[2]; J = json.load(open(SRC + '/humans.json')); B = bytearray(open(SRC + '/humans.bin', 'rb').read()); BB = bytes(B); NAMES = J['bones']; JO = {n: np.array(J['joints']['m']['base'][i]) for i, n in enumerate(NAMES)}
FACE = {'african': .80, 'asian': .06, 'caucasian': .14, 'muscle': .28, 'thin': .26, 'headRound': .32, 'headFat': .12, 'cheekFull': .38, 'noseWide': .55, 'nostrils': .45, 'lipUp': .20, 'lipLow': -.12, 'eyeApart': .22, 'eyeBig': .10, 'jaw': -.08, 'chinWide': .12, 'headLong': -.10, 'noseHump': -.25}
SZ = 1024; rs = np.random.default_rng(7); smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def arr(o, t, n): return np.frombuffer(BB, t, n, o)
def put(a):
    global B
    while len(B) % 4: B.append(0)
    o = len(B); B.extend(np.ascontiguousarray(a).tobytes()); return o
class Part:
    def __init__(s, k=None):
        if not k: return
        e = J['parts'][k]; n = e['np']; s.e = e; s.P = arr(e['p'], np.int16, n * 3).reshape(-1, 3) * 1e-4; s.w = arr(e['weld'], np.uint16, e['nv']).astype(int); s.U = arr(e['uv'], np.uint16, e['nv'] * 2).reshape(-1, 2) / 32767; s.SI = arr(e['si'], np.uint8, n * 4).reshape(-1, 4).copy(); s.SW = arr(e['sw'], np.uint8, n * 4).reshape(-1, 4).copy(); s.I = arr(e['lod'][0][0], np.uint16, e['lod'][0][1]).reshape(-1, 3).astype(int); s.M = {}
        for m, d in e['m'].items():
            a = np.zeros((n, 3))
            if d[0] == 0: a[:] = arr(d[2], np.int8, n * 3).reshape(-1, 3) * d[1]
            else: a[arr(d[3], np.uint16, d[4])] = arr(d[2], np.int8, d[4] * 3).reshape(-1, 3) * d[1]
            s.M[m] = a
    def body(s, F): return s.P + sum(s.M[k] * v for k, v in F.items() if k in s.M)
def lod(I, V, n, err=.03): d = np.zeros(I.size, np.uint32); k = mo.simplify(d, I.ravel().astype(np.uint32), np.ascontiguousarray(V.astype(np.float32)), target_index_count=int(n), target_error=err); return d[:k].reshape(-1, 3).astype(int)
def add(name, p, lods, tex, slot, **x):
    assert len(p.U) < 65536; e = dict(s='m', np=len(p.P), nv=len(p.w), weld=put(p.w.astype(np.uint16)), uv=put(np.clip(np.round(p.U * 32767), 0, 65535).astype(np.uint16)), si=put(p.SI.astype(np.uint8)), sw=put(p.SW.astype(np.uint8)), p=put(np.round(p.P * 1e4).astype(np.int16)), m={}, lod=[[put(I.astype(np.uint16)), int(I.size)] for I in lods], tex=tex, slot=slot)
    for k, d in p.M.items():
        mx = float(np.abs(d).max()); nz = np.flatnonzero(np.abs(d).max(1) > 1e-4)
        if not len(nz): continue
        q = np.round(d / mx * 127).astype(np.int8); sc = round(mx / 127, 9); e['m'][k] = [0, sc, put(q)] if len(nz) > .6 * len(d) else [1, sc, put(q[nz]), put(nz.astype(np.uint16)), int(len(nz))]
    e.update(x); J['parts'][name] = e; print(name, 'points', len(p.P), 'triangles', [I.size // 3 for I in lods]); return e
def raster(U, I, A, S):
    """draws the values A of the points into the texture sheet"""
    out = np.zeros((S, S, A.shape[1])); hit = np.zeros((S, S), bool); X = U * S
    for t in I:
        a, b, c = X[t]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c) - 1.5).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c) + 1.5).astype(int); x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, S), min(y1, S)
        if x1 <= x0 or y1 <= y0 or x1 - x0 > S * .6: continue
        yy, xx = np.mgrid[y0:y1, x0:x1] + .5; d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9: continue
        u = ((b[1] - c[1]) * (xx - c[0]) + (c[0] - b[0]) * (yy - c[1])) / d; v = ((c[1] - a[1]) * (xx - c[0]) + (a[0] - c[0]) * (yy - c[1])) / d; w = 1 - u - v; e = 1.2 / max(np.sqrt(abs(d)), 1); inn = (u >= 0) & (v >= 0) & (w >= 0); ok = (u > -e) & (v > -e) & (w > -e) & (inn | ~hit[y0:y1, x0:x1]); z = u[..., None] * A[t[0]] + v[..., None] * A[t[1]] + w[..., None] * A[t[2]]; out[y0:y1, x0:x1][ok] = z[ok]; hit[y0:y1, x0:x1] |= inn
    return out, hit
def noise(S, c, seed=1): r = np.random.default_rng(seed); a = r.random((c, c)).astype(np.float32); im = Image.fromarray(np.tile(a, (2, 2))[:c + 1, :c + 1]); return np.asarray(im.resize((S, S), Image.BICUBIC))
def split(p, want):
    """halves every edge whose middle point is wanted"""
    P, SI, SW, w, U, M = [list(p.P)], p.SI, p.SW, list(p.w), list(p.U), p.M; ep, ev, src = {}, {}, []; base = len(p.P)
    def mid(a, b):
        k = (min(a, b), max(a, b)); r = ev.get(k)
        if r is not None: return r
        i, j = p.w[a], p.w[b]; q = (min(i, j), max(i, j))
        if q not in ep: ep[q] = base + len(src); src.append(q)
        ev[k] = len(w); w.append(ep[q]); U.append((p.U[a] + p.U[b]) / 2); return ev[k]
    T = []
    for t in p.I:
        m = [mid(t[i], t[(i + 1) % 3]) if want((p.P[p.w[t[i]]] + p.P[p.w[t[(i + 1) % 3]]]) / 2) else None for i in range(3)]; n = sum(x is not None for x in m); a, b, c = t
        if n == 0: T.append((a, b, c))
        elif n == 3: T += [(a, m[0], m[2]), (m[0], b, m[1]), (m[2], m[1], c), (m[0], m[1], m[2])]
        else:
            while not (m[0] is not None and m[2] is None) if n == 1 else m[2] is not None: a, b, c = b, c, a; m = m[1:] + m[:1]
            T += [(a, m[0], c), (m[0], b, c)] if n == 1 else [(a, m[0], c), (m[0], b, m[1]), (m[0], m[1], c)]
    s = np.array(src); q = Part(); q.e = p.e; q.P = np.vstack([p.P, (p.P[s[:, 0]] + p.P[s[:, 1]]) / 2]); q.M = {k: np.vstack([d, (d[s[:, 0]] + d[s[:, 1]]) / 2]) for k, d in M.items()}; q.w = np.array(w); q.U = np.array(U); q.I = np.array(T)
    W = np.zeros((len(p.P), 22)); np.add.at(W, (np.arange(len(p.P))[:, None], SI), SW / 255.); W = np.vstack([W, (W[s[:, 0]] + W[s[:, 1]]) / 2]); o = np.argsort(-W, 1)[:, :4]; x = np.take_along_axis(W, o, 1); x /= x.sum(1, keepdims=True); x = np.round(x * 255).astype(int); x[:, 0] += 255 - x.sum(1); q.SI, q.SW = o, x; return q
# ---------------------------------------------------------------- wide jeans that stack on the shoes
def leg(y): return np.stack([np.interp(-y, [-.1, .314, .747, .83], [.108, .151, .198, .206]), np.interp(-y, [-.1, .314, .747, .83], [-.002, .010, .012, .012])], -1)
def folds(y, a, s, fine=0):
    """how far the cloth stands out (m) at a height, around the leg (0 = front, 90 = outside)"""
    back = .5 - .5 * np.cos(a); out = .5 + .5 * np.sin(a); f = 0
    for k, (wl, am, tl, ph) in enumerate([(.083, .0105, .30, .2), (.049, .0045, .5, 1.9)]): q = y / wl + tl * np.sin(a + s * .8 + ph) + .16 * np.sin(2 * a - s + ph * 3) + .22 * np.sin(y * 9 + a * 1.0 + s); w = np.sin(2 * np.pi * q); f = f + am * (np.sign(w) * np.abs(w) ** .8) * smooth(-.44, -.72, y) * (.75 + .25 * np.sin(a * 2 + ph + s))
    q = y / .075 + .55 * np.cos(a) + .1 * s; f = f + .0055 * np.sin(2 * np.pi * q) * np.exp(-((y + .33) / .085) ** 2) * (.25 + .75 * back)                        # behind the knee
    q = (y * .8 + .10 * out) / .078 + .2 * s; f = f + .0042 * np.sin(2 * np.pi * q) * np.exp(-((y + .04) / .10) ** 2) * (1 - out * .8)                               # from the crotch outwards
    f = f + .0035 * np.sin(a * 3 + y * 7 + s) * smooth(-.05, -.3, y)
    if fine: q = y / .031 + .9 * np.sin(a * 1.5 + s) + .5 * np.sin(y * 23 + a * 2); f = f + .0017 * np.sin(2 * np.pi * q) * (smooth(-.5, -.7, y) + .5 * np.exp(-((y + .32) / .09) ** 2) + .35 * np.exp(-((y + .02) / .1) ** 2))
    return f
def baggy(P):
    Q = P.copy(); s = np.where(P[:, 0] >= 0, 1., -1.); y = P[:, 1]; w = smooth(.17, .02, y); Q[:, 0] *= 1 + .075 * w; c = .012; Q[:, 2] = c + (P[:, 2] - c) * (1 + .10 * w)                                                                    # looser seat
    A = leg(y); dx, dz = Q[:, 0] * s - A[:, 0], Q[:, 2] - A[:, 1]; r = np.hypot(dx, dz) + 1e-6; a = np.arctan2(dx, dz); k = smooth(.03, -.16, y); R = np.interp(-y, [.0, .1, .2, .314, .45, .6, .72, .78], [.108, .108, .103, .094, .089, .088, .090, .094]) * (1 + .05 * np.cos(2 * a)); r2 = r + (np.maximum(R, r) - r) * k + folds(y, a, s) * smooth(.06, -.06, y)
    x = A[:, 0] + dx / r * r2; x = np.where(y < .02, np.maximum(x, np.minimum(np.abs(P[:, 0]), .005)), x); m = y < .06; b = smooth(.06, 0, y); Q[:, 0] = np.where(m, s * (np.abs(Q[:, 0]) * (1 - b) + x * b), Q[:, 0]); Q[:, 2] = np.where(m, Q[:, 2] * (1 - b) + (A[:, 1] + dz / r * r2) * b - .006 * k * smooth(-.3, -.6, y), Q[:, 2])
    lo = P[:, 1].min(); q = smooth(-.30, lo, y); Q[:, 1] = np.where(y < -.30, -.30 + (y + .30) * (.300 + .206) / (-.30 - lo) - 0, y) if False else np.where(y < -.30, -.30 + (y + .30) * (.808 - .30) / (-lo - .30), y); Q[:, 1] += q * (.010 * np.cos(a) - .004) * smooth(-.6, lo, y); return Q, a, s
def shoetop():
    q = Part('runners_m'); V = q.P[q.w]; T = V[q.I]; T = T[T[:, :, 0].min(1) > 0]; g = np.random.default_rng(2).dirichlet([1, 1, 1], 60); X = (T[:, None] * g[None, :, :, None]).sum(2).reshape(-1, 3); G = np.full((40, 80), -9.); np.maximum.at(G, (np.clip(((X[:, 0] - .14) / .004).astype(int), 0, 39), np.clip(((X[:, 2] + .06) / .004).astype(int), 0, 79)), X[:, 1]); return G
def drape(Q, a, s):
    """the hem rests on the shoe in front and hangs lower behind"""
    G = shoetop(); an = np.linspace(-np.pi, np.pi, 73)[:-1]; ax = leg(np.full(72, -.79)); h = np.full(72, -.812)
    for r in (.087, .092, .098): i, j = ((ax[:, 0] + np.sin(an) * r - .14) / .004).astype(int), ((ax[:, 1] + np.cos(an) * r + .06) / .004).astype(int); ok = (i >= 0) & (i < 40) & (j >= 0) & (j < 80); h = np.maximum(h, np.where(ok, G[np.clip(i, 0, 39), np.clip(j, 0, 79)] + .005, -9))
    h = np.max([np.roll(h, k) for k in (-1, 0, 1)], 0); h = np.mean([np.roll(h, k) for k in range(-4, 5)], 0); lo = -.808; H_ = np.interp(a, an, h, period=2 * np.pi); Q[:, 1] += (H_ - lo) * smooth(-.56, lo, Q[:, 1]) * (Q[:, 1] < -.5); print('hem', h.min().round(3), h.max().round(3)); return Q
jeans = Part('jeans_m'); j2 = split(split(jeans, lambda m: m[1] < .06), lambda m: m[1] < -.42); Q, ang, side = baggy(j2.P); Q = drape(Q, ang, side); flat = j2.P.copy(); j2.P = Q; V = Q[j2.w]
L1 = lod(j2.I, V, j2.I.size * .33, .02); L2 = lod(j2.I, V, 3000, .06); L3 = lod(j2.I, V, 1100, .12); add('baggy_m', j2, [j2.I, L1, L2, L3], 'baggy', 'bottom', hide=jeans.e['hide'], under=jeans.e['under'])
src = np.asarray(Image.open(OUT + '/tex/jeans.webp').convert('RGB').resize((SZ, SZ), Image.LANCZOS)).astype(float); lum = src @ [.3, .59, .11]; bl = np.asarray(Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))).astype(float); hi = lum - bl
A_, hit = raster(j2.U, j2.I, np.c_[flat[j2.w], (np.cos(ang))[j2.w], (np.sin(ang))[j2.w], side[j2.w]], SZ); y, a, s = A_[..., 1], np.arctan2(A_[..., 4], A_[..., 3]), np.sign(A_[..., 5]); e = .004; F0 = folds(y, a, s, 1); dy = (folds(y + e, a, s, 1) - folds(y - e, a, s, 1)) / (2 * e); da = (folds(y, a + .05, s, 1) - folds(y, a - .05, s, 1)) / .1 / .09
k = smooth(.05, -.04, y); shade = 1 + k * (np.clip(-dy * .55, -.42, .55) + np.clip(da * .35, -.2, .2) + np.clip(F0 * 26, -.34, .24)); wear_ = 1 + .16 * np.exp(-((y + .16) / .13) ** 2) * smooth(.2, 1, np.cos(a)); base = 43 * shade * wear_ * (1 + .10 * (noise(SZ, 40, 3) - .5)) + np.where(hi > 0, hi * 1.0, hi * .55); base = np.where(hit, base, 43); im = np.dstack([base * .985, base * .99, base * 1.045])
u, v = np.meshgrid((np.arange(SZ) + .5) / SZ, (np.arange(SZ) + .5) / SZ); pat = (u < .136) & (v > .393) & (v < .5); im[pat] = (np.array([34, 32, 31]) * (1 + .3 * (noise(SZ, 200, 5)[..., None] - .5)))[pat]; btn = (u < .136) & (v >= .5) & (v < .68); im[btn] = src[btn] * .55; Image.fromarray(np.clip(im, 6, 235).astype(np.uint8)).save(OUT + '/tex/baggy.webp', quality=86, method=6)
# ---------------------------------------------------------------- a loose t-shirt worn over the trousers
tk = Part('tuck_m'); t2 = split(tk, lambda m: True); ARM = [NAMES.index(x) for x in ('upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r')]
def creases(P, sl, fine=0):
    """soft folds: hanging down the body, across the belly and around the sleeves"""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; a = np.arctan2(x, z - .03); lowr = smooth(.48, .12, y); f = .0050 * lowr * np.sin(6 * a + 2.2 * np.sin(y * 9) + 1) + .0032 * lowr * np.sin(11 * a - y * 14 + 2 * np.sin(3 * a)); q = (y + .22 * np.abs(x) + .012 * np.sin(4 * a)) / .068; f = f + .0030 * np.sin(2 * np.pi * q) * np.exp(-((y - .235) / .085) ** 2) * np.clip(.15 + .85 * np.sin(1.5 * a + 1 + y * 8), 0, 1); q = (y - 1.1 * np.abs(x)) / .062; f = f + .0036 * np.sin(2 * np.pi * q) * np.exp(-((np.abs(x) - .135) / .045) ** 2 - ((y - .47) / .075) ** 2)
    ds = np.abs(x) * .76 - y * .65; g = .0034 * np.sin(2 * np.pi * (ds / .078 + 1.1 * np.sin(z * 22 + 1) + .5 * np.sin(x * 21))) * (.35 + .65 * np.sin(z * 17 + x * 9) ** 2)
    if fine: f = f + .0011 * np.sin(2 * np.pi * (y / .038 + 2.1 * np.sin(1.7 * a + 1) + 1.1 * np.sin(y * 23))) * (lowr * .7 + .1) * np.sin(3 * a + y * 19) ** 2; g = g + .0008 * np.sin(2 * np.pi * (ds / .036 + 1.9 * np.sin(z * 27))) * np.sin(z * 31 + x * 13) ** 2
    return f * (1 - sl) + g * sl
def boxy(p):
    P = p.P; sl = np.where(np.isin(p.SI, ARM), p.SW / 255., 0).sum(1); Q = P.copy(); lo = P[:, 1].min(); y = P[:, 1]; body = 1 - smooth(.35, .8, sl); dx, dz = P[:, 0], P[:, 2] - .03; r = np.hypot(dx, dz) + 1e-6; low = smooth(.52, .22, y); yy = np.where(y < .34, .34 - (.34 - y) * (.34 - .083) / (.34 - lo), y); Q[:, 1] = yy * body + y * (1 - body); T_ = Q.copy(); g = .007 * smooth(.60, .52, y) + .013 * low + .006 * smooth(.3, .1, yy) + creases(T_, sl)
    Q[:, 0] += dx / r * g * body; Q[:, 2] += dz / r * g * body * 1.15; s = np.sign(P[:, 0]); A, B_ = JO['upperarm_l'], JO['lowerarm_l']; ax = (B_ - A) / np.linalg.norm(B_ - A); X = P * np.c_[s, np.ones(len(P)), np.ones(len(P))] - A; t = X @ ax; rad = X - t[:, None] * ax; rn = np.linalg.norm(rad, axis=1) + 1e-6; w = smooth(.35, .8, sl); e_ = .004 + .017 * smooth(.02, .20, t) * (1 - .35 * smooth(0, 1, rad[:, 1] / rn)) + creases(T_, sl); D = rad / rn[:, None] * e_[:, None] + ax * (.018 * smooth(.05, .2, t))[:, None]; D[:, 1] -= .004 * smooth(.05, .2, t); Q += D * np.c_[s, np.ones(len(P)), np.ones(len(P))] * w[:, None]; return Q, T_, sl
flat = t2.P.copy(); t2.P, TF, SLV = boxy(t2); V = t2.P[t2.w]; add('boxy_m', t2, [t2.I, lod(t2.I, V, t2.I.size * .34, .02), lod(t2.I, V, 2400, .05), lod(t2.I, V, 1000, .1)], 'boxy', 'top', hide=tk.e['hide'], under=tk.e['under'])
A_, hit = raster(t2.U, t2.I, np.c_[TF, SLV][t2.w], SZ); X, sl = A_[..., :3], smooth(.35, .8, A_[..., 3]); e = np.array([0, .004, 0]); F0 = creases(X, sl, 1); dy = (creases(X + e, sl, 1) - creases(X - e, sl, 1)) / .008; e = np.array([.004, 0, 0]); dx = (creases(X + e, sl, 1) - creases(X - e, sl, 1)) / .008; e = np.array([0, 0, .004]); dz = (creases(X + e, sl, 1) - creases(X - e, sl, 1)) / .008; shade = 1 + np.clip(-dy * .55, -.32, .3) + np.clip((dx + dz) * .22, -.14, .14) + np.clip(F0 * 24, -.26, .16)
src = np.asarray(Image.open(OUT + '/tex/tuck.webp').convert('L').resize((SZ, SZ), Image.LANCZOS)).astype(float); a = np.where(hit, src * .90 * shade, 205); Image.fromarray(np.dstack([a] * 3).clip(20, 255).astype(np.uint8)).save(OUT + '/tex/boxy.webp', quality=84, method=6)
# ---------------------------------------------------------------- black running shoes
sh = Part('runners_m'); U = sh.U.copy(); left = np.zeros(len(U), bool); left[:] = sh.P[sh.w][:, 0] > 0; up = U[:, 1] > .77; sole = (U[:, 0] > .235) & (U[:, 0] < .745) & (U[:, 1] > .138) & (U[:, 1] < .76); toe = (U[:, 0] > .76) & (U[:, 1] > .25) & (U[:, 1] < .60)
U[sole] = np.c_[.02 + (U[sole][:, 0] - .24) * .5, .24 + (U[sole][:, 1] - .14) * .5]; U[toe] = np.c_[U[toe][:, 0], .24 + (U[toe][:, 1] - .25) * .85]; U[up & ~left, 1] -= .225; sh.U = U                     # each foot gets its own side, so letters read the right way on both
Lr = [arr(o, np.uint16, n).reshape(-1, 3) for o, n in sh.e['lod']]; add('asics_m', sh, Lr, 'asics', 'shoes', hide=sh.e['hide'], under=sh.e['under']); fs = Part('runners_f'); Uf = fs.U.copy(); lf = fs.P[fs.w][:, 0] > 0; upf = Uf[:, 1] > .77; so = (Uf[:, 0] > .235) & (Uf[:, 0] < .745) & (Uf[:, 1] > .138) & (Uf[:, 1] < .76); tf = (Uf[:, 0] > .76) & (Uf[:, 1] > .25) & (Uf[:, 1] < .60); Uf[so] = np.c_[.02 + (Uf[so][:, 0] - .24) * .5, .24 + (Uf[so][:, 1] - .14) * .5]; Uf[tf] = np.c_[Uf[tf][:, 0], .24 + (Uf[tf][:, 1] - .25) * .85]; Uf[upf & ~lf, 1] -= .225
e = dict(J['parts']['runners_f']); e['uv'] = put(np.clip(np.round(Uf * 32767), 0, 65535).astype(np.uint16)); e['tex'] = 'asics'; J['parts']['asics_f'] = e
S2 = 2048; font = next(f for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf') if os.path.exists(f)); im = Image.new('RGB', (S2, S2), (24, 24, 26)); d = ImageDraw.Draw(im)
old = Image.open(OUT + '/tex/runners.webp').convert('L').resize((S2, S2), Image.LANCZOS); P_ = lambda x, y: (x * S2, y * S2)
so_ = old.crop((int(.235 * S2), int(.138 * S2), int(.745 * S2), int(.76 * S2))); so_ = so_.resize((so_.width // 2, so_.height // 2), Image.LANCZOS); bx = np.asarray(so_).copy(); hh, ww = bx.shape; bx[int(hh * .58):int(hh * .80), int(ww * .24):int(ww * .36)] = 205; bx[int(hh * .58):int(hh * .80), int(ww * .64):int(ww * .76)] = 205; so_ = Image.fromarray(bx); im.paste(Image.eval(so_, lambda v: int(18 + v * .30)).convert('RGB'), (int(.0175 * S2), int(.239 * S2)))                                          # sole
def curve(D, pts, w, col, S=S2):
    p = np.array(pts, float); t = np.linspace(0, 1, 40); n = len(p) - 1; q = sum(math.comb(n, i) * (1 - t)[:, None] ** (n - i) * t[:, None] ** i * p[i] for i in range(n + 1)); W = np.interp(t, [0, .12, .85, 1], [.35, 1, 1, .5]) * w; g = np.gradient(q, axis=0); g /= np.linalg.norm(g, axis=1, keepdims=True); nn = np.c_[-g[:, 1], g[:, 0]] * W[:, None] / 2; D.polygon([tuple(x * S) for x in np.vstack([q + nn, (q - nn)[::-1]])], fill=col)
v0 = .7825; strip = Image.new('RGB', (S2, int(.2175 * S2)), (25, 25, 27)); sd = ImageDraw.Draw(strip); H_ = strip.height; mesh = (np.sin(np.arange(S2) * 1.35)[None] * np.sin(np.arange(H_) * 1.35)[:, None]); g = 27 + 7 * mesh + rs.normal(0, 1.6, (H_, S2)); strip = Image.fromarray(np.dstack([g, g, g * 1.06]).clip(0, 255).astype(np.uint8)); sd = ImageDraw.Draw(strip); q = lambda l: [(x, y - v0) for x, y in l]
for m in (0, 1):                                                     # inner and outer side of the shoe
    X = lambda l: q([((x if m else 1 - x), y) for x, y in l])
    sd.polygon([(x * S2, y * S2) for x, y in X([(.50, .82), (.56, .85), (.60, .90), (.59, 1.0), (.50, 1.0)])], fill=(33, 33, 36)); sd.polygon([(x * S2, y * S2) for x, y in X([(.74, .78), (1, .83), (1, .885), (.90, .868), (.76, .848)])], fill=(34, 34, 37)); sd.polygon([(x * S2, y * S2) for x, y in X([(1, .93), (.93, .955), (.86, 1.0), (1, 1.0)])], fill=(32, 32, 35))
    silver, dim = (176, 180, 186), (92, 95, 101)
    curve(sd, X([(.905, .872), (.80, .885), (.71, .925), (.625, .985)]), .0125, silver); curve(sd, X([(.845, .862), (.76, .868), (.67, .885), (.585, .925)]), .0125, silver); curve(sd, X([(.765, .858), (.752, .90), (.758, .945), (.785, .988)]), .0165, dim); curve(sd, X([(.875, .905), (.80, .925), (.745, .955), (.70, .988)]), .0065, dim)
    for i in range(5): x, yy = X([(.835 + i * .0335, .838 + i * .0062 + .004 * (i > 2))])[0]; sd.ellipse([(x - .005) * S2, (yy - .005) * S2, (x + .005) * S2, (yy + .005) * S2], fill=(8, 8, 9)); 
    sd.line([(x * S2, y * S2) for x, y in X([(.505, .985), (.75, .990), (.99, .975)])], fill=(12, 12, 13), width=7)
strip = strip.filter(ImageFilter.GaussianBlur(.8)); T_ = Image.new('L', (int(.095 * S2), int(.040 * S2)), 0); f = ImageFont.truetype(font, int(.036 * S2)); td = ImageDraw.Draw(T_); bb = td.textbbox((0, 0), 'ASICS', font=f); T_ = Image.new('L', (bb[2] - bb[0] + 8, bb[3] - bb[1] + 8), 0); ImageDraw.Draw(T_).text((4 - bb[0], 4 - bb[1]), 'ASICS', font=f, fill=255)
def word(st, mir):                                                   # the name, on the outside of the heel
    st = st.copy(); w = T_.resize((int(.088 * S2), int(.026 * S2)), Image.LANCZOS); w = w.transpose(Image.FLIP_LEFT_RIGHT) if mir else w; st.paste((206, 209, 214), (int(.508 * S2), int((.9505 - v0) * S2)), w); st.paste((206, 209, 214), (int(.852 * S2), int((.921 - v0) * S2)), w); return st
im.paste(word(strip, True), (0, int(v0 * S2))); im.paste(word(strip, False), (0, int((v0 - .225) * S2))); d = ImageDraw.Draw(im)
d.rectangle([*P_(0, 0), *P_(.21, .222)], fill=(20, 20, 22)); a = np.asarray(im).astype(float).copy(); yy, xx = np.mgrid[0:int(.222 * S2), 0:int(.21 * S2)]; a[:yy.shape[0], :xx.shape[1]] = (22 + 9 * np.sin((xx + yy) * .5) * np.sin((xx - yy) * .5))[..., None]; im = Image.fromarray(a.clip(0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)                                                                               # laces
for y0, y1 in ((.0, .072), (.072, .142)):                          # the foam along the sole
    d.rectangle([*P_(.27, y0), *P_(1, y1)], fill=(30, 30, 33)); d.rectangle([*P_(.27, y0 + .026), *P_(1, y0 + .030)], fill=(13, 13, 14))
    for i in range(18): x = .30 + i * .039; d.line([P_(x, y0 + .036), P_(x + .02, y0 + .060)], fill=(48, 48, 52), width=5)
g = d.rectangle([*P_(.72, .136), *P_(1, .225)], fill=(27, 27, 29)); d.rectangle([*P_(.875, .145), *P_(.975, .215)], fill=(36, 36, 39)); a = np.asarray(im).astype(float).copy(); y0, y1, x0 = int(.24 * S2), int(.54 * S2), int(.76 * S2); yy, xx = np.mgrid[0:y1 - y0, 0:S2 - x0]; a[y0:y1, x0:] = (27 + 7 * np.sin(xx * 1.35) * np.sin(yy * 1.35))[..., None]; Image.fromarray(a.clip(0, 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(OUT + '/tex/asics.webp', quality=88, method=6)
# ---------------------------------------------------------------- a rounded afro that covers the sides down to the ears
sk = Part('skin_m'); ST = sk.w[sk.I]; HV = (np.isin(sk.SI[:, 0], [NAMES.index('head'), NAMES.index('neck_01')])) & (sk.P[:, 1] > .70); eye = Part('eyes_m').P; eye = eye[eye[:, 0] > 0].mean(0); top = sk.P[HV][:, 1].max(); H = top - eye[1]; AX = np.abs(sk.P); earv = (AX[:, 0] > .056) & (sk.P[:, 1] > .747) & (sk.P[:, 1] < .813) & (sk.P[:, 2] > .019) & (sk.P[:, 2] < .069); ec = sk.P[earv & (sk.P[:, 0] > 0)]; et, eb, ezf, ezb = ec[:, 1].max() - eye[1], ec[:, 1].min() - eye[1], ec[:, 2].max(), ec[:, 2].min(); cz = eye[2] - .10
AZ = lambda P: np.abs(np.degrees(np.arctan2(P[..., 0], P[..., 2] - cz))); xe = .076; af, ab_ = [math.degrees(math.atan2(xe, z - cz)) for z in (ezf, ezb)]; print('head', round(H, 3), 'ear', [round(v, 3) for v in (et, eb)], 'angles', round(af), round(ab_))
line = lambda az: np.interp(az, [0, 18, 30, 40, 50, 58, af - 9, af - 3, af + 4, (af + ab_) / 2, ab_ + 1, ab_ + 7, 150, 180], [H * .64, H * .635, H * .60, H * .53, H * .42, H * .28, H * .10, -.012, et * .8, et + .003, -.026, -.056, -.068, -.073]) + eye[1]
def mask(P, soft=.022): return np.clip((P[..., 1] - line(AZ(P))) / soft, 0, 1)
m = mask(sk.P); m[~HV | earv] = 0; F = ST[(m[ST] > 0).all(1)]; N = np.zeros_like(sk.P); c = np.cross(sk.P[ST[:, 1]] - sk.P[ST[:, 0]], sk.P[ST[:, 2]] - sk.P[ST[:, 0]])
for i in range(3): np.add.at(N, ST[:, i], c)
N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; cc = np.array([0, eye[1] + H * .34, eye[2] - .088])
def length(P, m): h = np.clip((P[..., 1] - eye[1]) / H, -1, 1); fr = np.clip((P[..., 2] - cz) / .10, 0, 1); L = np.interp(h, [-.55, -.2, .05, .30, .55, .8, 1], [.010, .017, .026, .036, .043, .045, .046]); return L * np.interp(m, [0, .5, 1], [.30, .60, 1]) * (1 - .22 * fr * (h < .8))
def outward(P, N): r = P - cc; r /= np.linalg.norm(r, axis=-1, keepdims=True); d = N * .35 + r * .65; d[..., 1] += .05; return d / np.linalg.norm(d, axis=-1, keepdims=True), r
FC, mc = F, m; m = np.clip((sk.P[:, 1] - line(AZ(sk.P)) - .009) / .022, 0, 1); m[~HV | earv] = 0; F = ST[(m[ST] > 0).all(1)]; vs = np.unique(F); mp = np.full(len(sk.P), -1); mp[vs] = np.arange(len(vs)); n = len(vs); K = [.10, .42, .66, .84, 1.0]; CUT = [30, 45, 85, 135, 190]; D, R_ = outward(sk.P[vs], N[vs]); L = length(sk.P[vs], m[vs]); b = Part(); b.P = np.vstack([sk.P[vs] + D * (L * k)[:, None] for k in K]); b.w = np.arange(n * len(K)); th = np.arccos(np.clip(R_[:, 1], -1, 1)); az = np.arctan2(R_[:, 0], R_[:, 2]); b.U = np.vstack([np.c_[th * np.sin(az), th * np.cos(az)] * .125 / .30 + 1.0] * len(K)); b.SI, b.SW = np.vstack([sk.SI[vs]] * len(K)), np.vstack([sk.SW[vs]] * len(K)); b.M = {k: np.vstack([d[vs]] * len(K)) for k, d in sk.M.items() if np.abs(d[vs]).max() > 2e-4}; f0 = mp[F]; b.I = np.vstack([f0 + n * k for k in range(len(K))]); cut = np.concatenate([np.clip(c + (1 - m[vs]) * 170, 0, 250) for c in CUT]).astype(np.uint8)
V = b.P; two = lambda ks, t: np.vstack([lod(f0 + n * k, V, t, .05) for k in ks]); add('afroMBase_m', b, [b.I, two([1, 2, 4], 1500), two([1, 3], 500), two([2], 300)], 'fuzz', 'hair', cut=put(cut), shell=len(K), n=n)
F, m = FC, mc; ar = np.linalg.norm(np.cross(sk.P[F[:, 1]] - sk.P[F[:, 0]], sk.P[F[:, 2]] - sk.P[F[:, 0]]), axis=1); CN = 1500; ew = ar * (1 + 1.6 * (1 - np.clip(length(sk.P[F].mean(1), m[F].mean(1)) / .034, 0, 1))); pk = rs.choice(len(F), CN * 7, p=ew / ew.sum()); bc = rs.dirichlet([1, 1, 1], CN * 7); p0 = (sk.P[F[pk]] * bc[..., None]).sum(1); dm = (ar.sum() / CN) ** .5 * .50; keep = []
for i in range(len(p0)):
    if len(keep) >= CN: break
    if not keep or ((p0[keep] - p0[i]) ** 2).sum(1).min() > dm * dm: keep.append(i)
T, bc, p0 = F[pk[keep]], bc[keep], p0[keep]; n = len(keep); mm = (m[T] * bc).sum(1); D, R_ = outward(p0, (N[T] * bc[..., None]).sum(1)); L = length(p0, mm) * rs.uniform(.86, 1.12, n); rd = rs.normal(0, 1, (n, 3)); d = D + rd * .13; d /= np.linalg.norm(d, axis=1, keepdims=True); kind = np.arange(n) % 5 < 3; t = np.cross(d, rd); t /= np.linalg.norm(t, axis=1, keepdims=True); u = np.cross(d, t); ro = rs.uniform(0, 6.283, n)[:, None]; ax = t * np.cos(ro) + u * np.sin(ro); ay = np.cross(d, ax); upv = np.where(kind[:, None], ay * .93 + d * .36, d); size = .036 * np.interp(L, [.004, .012, .03, .045], [.36, .56, .84, 1.0]) * rs.uniform(.85, 1.2, n); mid = p0 + d * (L * np.where(kind, .90, .62))[:, None]; cell = rs.integers(0, 4, n); CO = ((-1, -1), (1, -1), (1, 1), (-1, 1))
c = Part(); c.P = np.stack([mid + (ax * a + upv * e_) * (size * .5)[:, None] for a, e_ in CO], 1).reshape(-1, 3); c.w = np.arange(n * 4); c.U = np.stack([np.c_[(cell % 2 + (a + 1) / 2) * .5, (cell // 2 + (e_ + 1) / 2) * .5] for a, e_ in CO], 1).reshape(-1, 2); near = T[np.arange(n), bc.argmax(1)]; c.SI, c.SW = np.repeat(sk.SI[near], 4, 0), np.repeat(sk.SW[near], 4, 0); c.M = {k: np.repeat((dd[T] * bc[..., None]).sum(1), 4, 0) for k, dd in sk.M.items() if np.abs(dd[vs]).max() > 2e-4}; o = np.arange(n)[:, None] * 4; c.I = np.stack([o + [0, 1, 2], o + [0, 2, 3]], 1).reshape(-1, 3); cut = np.repeat(np.round(140 + 95 * np.clip(L / .046, .2, 1) * (.72 + .28 * rs.random(n))), 4).astype(np.uint8); rn = np.repeat(np.round((R_ * .8 + d * .2) * 126).astype(np.int8), 4, 0)
add('afroM_m', c, [c.I, c.I[:n * 2 // 3 * 2], c.I[:n // 3 * 2], c.I[:n // 6 * 2]], 'curls', 'hair', cut=put(cut), base='afroMBase', rn=put(rn))
# ---------------------------------------------------------------- the face: skin under the hair, lips, a little fuzz, a small mole
im = Image.open(SRC + '/player_skin.webp').convert('RGB'); SK = im.width; a = np.asarray(im).astype(float); sc = min(SK, 2048); hv = HV[ST].all(1); lipU, lipL = [np.linalg.norm(sk.M[k], axis=1) for k in ('lipUp', 'lipLow')]; A_, hit = raster(sk.U, sk.I[hv], np.c_[sk.P, lipU / lipU.max(), lipL / lipL.max(), earv, m][sk.w], SK); X, Y, Z = A_[..., 0], A_[..., 1], A_[..., 2]; g1, g2, g3 = noise(SK, 420, 11), noise(SK, 160, 12), noise(SK, 700, 13)
def tint(w, col, amt): global a; w = (np.clip(w, 0, 1) * amt * hit)[..., None]; a = a * (1 - w) + np.array(col, float) * w
hm = np.clip((Y - line(AZ(A_[..., :3])) + .004 + (g1 - .5) * .010) / .012, 0, 1) * (A_[..., 5] < .3); ear = A_[..., 5] > .02; ZA = AZ(A_[..., :3]); hy = eye[1] + H * .30; ref = (np.abs(X) < .035) & (Y > eye[1] + H * .24) & (Y < eye[1] + H * .36) & (Z > eye[2] - .01); rc = np.median(a[ref], 0); lm = a @ [.3, .59, .11]; rl = rc @ [.3, .59, .11]; dark = smooth(.90, .74, np.asarray(Image.fromarray(np.clip(lm, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))).astype(float) / rl); w = np.clip(np.maximum(smooth(eye[1] + H * .36, eye[1] + H * .50, Y) * (ZA < 70), dark * smooth(30, 42, ZA) * ~ear), 0, 1) * hit; w = np.asarray(Image.fromarray((w * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)))[..., None] / 255.; a = a * (1 - w) + (rc * (.93 + .10 * g2 + .05 * g3)[..., None]) * w
tint(hm * smooth(.25, .6, hm * .7 + g3 * .5), (19, 14, 11), .96)
mouth = sk.P[(lipL > lipL.max() * .6)]; my, mz = mouth[:, 1].mean(), mouth[:, 2].max(); nose = sk.P[HV & (np.abs(sk.P[:, 0]) < .006)]; nose = nose[nose[:, 2].argmax()]; print('mouth', round(my, 4), 'nose', nose.round(4), 'eye', eye.round(4)); front = smooth(eye[2] - .035, eye[2] - .005, Z)
if __name__ == '__main__':
    U_ = smooth(.12, .5, A_[..., 3]); Lo = smooth(.12, .5, A_[..., 4]); lm = a @ [.3, .59, .11]; a = a * (1 + (U_ * .0)[..., None]); mu = lm[U_ > .6].mean(); ml = lm[Lo > .6].mean(); w = (U_ * (1 - Lo) * .55)[..., None]; a = a * (1 - w) + (lm / mu)[..., None] * np.array([104, 62, 53.]) * w; w = (Lo * .50)[..., None]; a = a * (1 - w) + (lm / ml)[..., None] * np.array([140, 82, 73.]) * w
    fuzz = lambda w, amt: tint(w * smooth(.50, .72, g3 * .55 + g1 * .55), (30, 20, 15), amt); fuzz(np.exp(-((Y - (my + .0165)) / .0045) ** 2) * smooth(.033, .016, np.abs(X)) * front * (1 - U_), .26); fuzz(np.exp(-((Y - (my - .034)) / .010) ** 2 - (X / .013) ** 2) * front, .26)
    bu = (np.abs(X) - .0125) / .0455; bc_ = .0118 + .0062 * np.sin(np.clip(bu, 0, 1) ** .85 * 2.3); bh = np.interp(bu, [-.05, .05, .35, .65, 1.0], [.0034, .0050, .0049, .0036, .0011]); bv = (Y - eye[1] - bc_) / bh; NO = np.random.default_rng(5).random((512, 512)); th = np.interp(bu, [0, .25, 1], [1.15, .55, .22]); sx, sy = bu * .0455, bv * bh; qa, qb = sx * np.sin(th) - sy * np.cos(th), sx * np.cos(th) + sy * np.sin(th)
    def samp(u, v): i, j = np.floor(u).astype(int), np.floor(v).astype(int); f, g = u - i, v - j; q = lambda a, b: NO[a % 512, b % 512]; return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g
    hair = samp(qa / .00062, qb / .006) * .65 + samp(qa / .0011 + 90, qb / .009 + 40) * .35; env = smooth(1.35, .35, np.abs(bv)) * smooth(-.07, .10, bu) * smooth(1.06, .82, bu) * front; tint(smooth(.30, .62, env * 1.02 - (1 - hair) * .42 + .06 * (env > .5)), (21, 14, 11), .93); tint(env * .5, (40, 25, 18), .5)
    tint(smooth(.0019, .0011, np.sqrt((X + .0045) ** 2 + (Y - (nose[1] + .021)) ** 2) + (g1 - .5) * .0004) * (Z > eye[2] - .01), (38, 21, 15), .86)
lo_ = (sk.P[ST][:, :, 1] < -.55).all(1); B_, hb = raster(sk.U, sk.I[lo_], sk.P[sk.w], SK); w = (hb * smooth(-.640, -.643, B_[..., 1]))[..., None]; a = a * (1 - w) + w * (23 + 5 * np.sin(np.arctan2(B_[..., 0], B_[..., 2]) * 160) * (B_[..., 1] > -.70))[..., None] * np.array([1, 1, 1.06])
Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(OUT + '/tex/player_skin.webp', quality=92, method=6)
cx, cy = np.abs(sk.P[(lipU > lipU.max() * .3) & HV][:, 0]).max(), my + .0065; ab_x = np.abs(sk.P[:, 0]); fr = smooth(eye[2] - .03, eye[2] - .005, sk.P[:, 2]) * HV; g = np.exp(-((ab_x - cx) / .012) ** 2 - ((sk.P[:, 1] - cy) / .011) ** 2) * fr; ch = np.exp(-((ab_x - .040) / .014) ** 2 - ((sk.P[:, 1] - my - .032) / .015) ** 2) * fr; sg = np.sign(sk.P[:, 0]); D = sk.M['player'] + np.c_[sg * g * .0024, g * .0042 + ch * .0014, ch * .0016 - g * .0008]; print('mouth corner', cx.round(4)); mx = float(np.abs(D).max()); J['parts']['skin_m']['m']['player'] = [0, round(mx / 127, 9), put(np.round(D / mx * 127).astype(np.int8))]
J['player'] = FACE; J['layers'] += ['baggy', 'asics', 'boxy']; J['files'] = sorted(set(J['files']) | {'baggy', 'asics', 'boxy'}); J['nmap'] = {'baggy': 'jeans_n'}; json.dump(J, open(OUT + '/humans.json', 'w'), separators=(',', ':')); open(OUT + '/humans.bin', 'wb').write(B); print('bytes', len(BB), '->', len(B))
