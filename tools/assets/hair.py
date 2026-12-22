"""Grow every hairstyle strand by strand on the first head. All of it is original: no hair meshes or hair photos are used.

usage: python hair.py <makehuman data> <chars out dir (has meta.json)> <cache.npz> [preview style names]
Writes hair_<style>.bin (3 LODs), strands.webp (painted strand atlas), scalp_<kind>.webp (hairline and fade masks)
and the smooth warp that fits one groom to all eight heads.
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageFilter
from scipy.spatial import cKDTree
import mh
from people import PRESETS
from atlas import RECTS, SKIN_SRC

data, out, cache = sys.argv[1:4]
if os.path.exists(cache): z = np.load(cache); bodies, joints, quads, quv, hw = [z[k] for k in ('b', 'j', 'q', 'u', 'w')]
else:
    B = mh.Base(data); bodies = np.array([B.morph(p['mix']) * mh.S for p in PRESETS]); joints = np.array([B.joints(v / mh.S) * mh.S for v in bodies]); m = B.fg == 'body'; quads = B.f[m]; quv = B.vt[B.fuv[m]]; hw = B.W[:, mh.BONE_ID['head']]
    np.savez(cache, b=bodies, j=joints, q=quads, u=quv, w=hw)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, k: a + (b - a) * k
head = joints[0][mh.BONE_ID['head']]; V0 = bodies[0]
tri = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])
def vnormals(P, F):
    n = np.zeros_like(P); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    for i in range(3): np.add.at(n, F[:, i], fn)
    return unit(n)
N0 = vnormals(V0, tri)
hq = quads[(hw[quads] > .5).all(1)]; used = np.unique(hq)
# landmarks: eye line and brow, read from the eyeballs' sockets (widest frontal concavity is stable across heads)
EY, EZ = float(np.load(cache)['b'][0][:, 1][used].max()) - .118, None
top = V0[used][:, 1].max(); front = V0[used][:, 2].max()
import glob
e = mh.Proxy(f'{data}/eyes/low-poly/low-poly.mhclo').fit(V0); e = e[np.linalg.norm(e - e.mean(0), axis=1) < .06]; EY, EZ = e[:, 1].mean(), e[:, 2].max()
C = np.array([0, EY + .032, EZ - .092]); CROWN = np.array([.008, top, EZ - .125])

def subdiv(P, N, Q):
    """one bilinear split of a quad mesh"""
    E = np.concatenate([Q[:, [i, (i + 1) % 4]] for i in range(4)]); key = np.sort(E, 1); u, inv = np.unique(key, axis=0, return_inverse=True); n = len(Q); base = len(P); ei = inv.reshape(4, n).T + base; ci = base + len(u) + np.arange(n)
    P2 = np.concatenate([P, P[u].mean(1), P[Q].mean(1)]); N2 = unit(np.concatenate([N, N[u].mean(1), N[Q].mean(1)]))
    return P2, N2, np.concatenate([np.stack([Q[:, i], ei[:, i], ci, ei[:, i - 1]], 1) for i in range(4)])
SP, SN, SQ = subdiv(V0, N0, quads[(hw[quads] > .02).all(1)]); SP, SN, SQ = subdiv(SP, SN, SQ); k = np.unique(SQ); TREE = cKDTree(SP[k]); TP, TN = SP[k], SN[k]
def surface(p): d, i = TREE.query(p, k=3); w = 1 / (d + 1e-4) ** 2; w /= w.sum(1, keepdims=True); q = (TP[i] * w[..., None]).sum(1); n = unit((TN[i] * w[..., None]).sum(1)); return q, n, ((p - q) * n).sum(1)

def hairline(p):
    """signed height above the natural hairline: forehead, temple corner, sideburn, round the ear, nape"""
    y = np.interp(p[..., 2] - EZ, [-.215, -.165, -.128, -.113, -.085, -.076, -.066, -.052, -.036, -.018], [-.074, -.068, -.045, .016, .012, -.016, -.006, .034, .054, .062]) + EY
    ear = np.hypot((p[..., 1] - EY + .010) / .036, (p[..., 2] - EZ + .098) / .023); out = np.abs(p[..., 0]) > .066
    return np.where(out & (ear < 1.25), np.minimum(p[..., 1] - y, (ear - 1.10) * .065), p[..., 1] - y)

# ------------------------------------------------------------------ painted scalp: follicles, line-ups and fades
rng = np.random.default_rng(7)
def position_map():
    x0, y0, x1, y1 = SKIN_SRC['face']; w, h = RECTS['face'][2:]; M = np.full((h, w, 3), np.nan); fq = (hw[quads] > .5).all(1); Q = quads[fq]; U = quv[fq]; U = np.stack([(U[..., 0] - x0) / (x1 - x0) * w, ((1 - U[..., 1]) - y0) / (y1 - y0) * h], -1)
    for a in ((0, 1, 2), (0, 2, 3)):
        for u, v in zip(U[:, a], V0[Q[:, a]]):
            lo = np.maximum(np.floor(u.min(0) - .8).astype(int), 0); hi = np.minimum(np.ceil(u.max(0) + .8).astype(int), [w, h])
            if (hi <= lo).any(): continue
            X, Y = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5); A = (u[1, 0] - u[0, 0]) * (u[2, 1] - u[0, 1]) - (u[1, 1] - u[0, 1]) * (u[2, 0] - u[0, 0])
            if abs(A) < 1e-9: continue
            b = ((X - u[0, 0]) * (u[2, 1] - u[0, 1]) - (Y - u[0, 1]) * (u[2, 0] - u[0, 0])) / A; c = ((u[1, 0] - u[0, 0]) * (Y - u[0, 1]) - (u[1, 1] - u[0, 1]) * (X - u[0, 0])) / A; ok = (b > -.08) & (c > -.08) & (b + c < 1.08)
            M[Y[ok].astype(int), X[ok].astype(int)] = v[0] + b[ok][:, None] * (v[1] - v[0]) + c[ok][:, None] * (v[2] - v[0])
    return M
ROWS = np.radians(np.linspace(-78, 78, 11)); ROWGAP = ROWS[1] - ROWS[0]
def scalp():
    M = position_map(); ok = ~np.isnan(M[..., 0]); P = np.where(ok[..., None], M, 0); h, w = ok.shape; hl = np.where(ok, hairline(P), -1)
    blue = rng.random((h, w)); blue = blue - np.asarray(Image.fromarray((blue * 255).astype('u1')).filter(ImageFilter.GaussianBlur(1.6))) / 255.; blue = np.argsort(np.argsort(blue.ravel())).reshape(h, w) / (h * w)   # evenly spread follicles
    wob = np.asarray(Image.fromarray((rng.random((h // 9 + 1, w // 9 + 1)) * 255).astype('u1')).resize((w, h), Image.BICUBIC)) / 255. - .5
    edge = ss(-.0012, .0042, hl + wob * .0016); z = P[..., 2] - EZ; y = P[..., 1] - EY; side = 1 - ss(-.066, -.040, z)
    def save(n, d):  # follicle dots where thin, solid where dense
        dots = (blue < d).astype(float); a = mix(d ** 1.25, dots, .30 * (1 - ss(.75, 1, d))); im = Image.fromarray((a * 255).clip(0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(.75)); g = Image.new('L', im.size, 255); Image.merge('RGBA', (g, g, g, im)).resize((w // 4 * 3, h // 4 * 3), Image.LANCZOS).save(f'{out}/scalp_{n}.webp', quality=60, alpha_quality=72, method=6)
    save('full', edge); fk = mix(1, ss(-.030, .052, y + wob * .008) ** 1.35, side); save('fade', edge * fk)
    r = np.linalg.norm(P - CROWN, axis=-1); save('waves', edge * np.clip(.80 + .30 * np.sin(r / .0098 * 2 * np.pi + wob * 2.4), .42, 1))
    th = np.arctan2(P[..., 0], P[..., 1] - C[1] + .035); q = np.abs((th - ROWS[0]) / ROWGAP - np.round((th - ROWS[0]) / ROWGAP)); save('rows', edge * mix(.10, 1, 1 - ss(.26, .36, q)))
    print('scalp masks done')

# ------------------------------------------------------------------ strand atlas: 8 columns, root at the top
def strands():
    W, H, cw = 1024, 1024, 128; L = np.zeros((H, W)); A = np.zeros((H, W)); D = np.full((H, W), .5); v = (np.arange(H) + .5) / H; X = np.arange(cw) + .5
    def col(c, n, thick, spread, wander, ends, wave=0, freq=0, seed=0):
        g = np.random.default_rng(seed + c); lum = np.zeros((H, cw)); al = np.zeros((H, cw)); idm = np.full((H, cw), .5)
        for s in range(n):
            x0 = cw / 2 + g.normal(0, spread) * cw * .5; x0 = np.clip(x0, 9, cw - 9); tip = mix(x0, cw / 2, .15) + g.normal(0, wander) * cw * .35; end = g.uniform(*ends); ph = g.random() * 6.28; b = g.uniform(.45, 1)
            x = mix(x0, tip, v ** 1.5) + np.sin(v * 5 + ph) * wander * 9 + (np.sin(v * freq + ph * .25) * wave if wave else 0); x = np.clip(x, 5, cw - 5); t = thick * g.uniform(.7, 1.35) * np.clip((end - v) / (end * .55), 0, 1) ** .55
            d = np.abs(X[None] - x[:, None]); a = np.clip(t[:, None] - d + .5, 0, 1); body = b * (.42 + .58 * np.clip(.5 + .62 * np.sin((x0 + seed) / cw * 2 * np.pi * 4.5 + c * 1.7) + .25 * np.sin(x0 * .71), 0, 1)) * (.62 + .38 * np.sqrt(np.clip(1 - (d / np.maximum(t[:, None], .3)) ** 2, 0, 1))); lum = lum * (1 - a) + body * a; idm = idm * (1 - a) + g.random() * a; al = np.maximum(al, a)
        i = c * cw; L[:, i:i + cw] = np.where(al > .02, lum / np.maximum(al, .02), .5).clip(0, 1); A[:, i:i + cw] = al; D[:, i:i + cw] = idm
    col(0, 95, 2.3, .52, .32, (.72, 1)); col(1, 80, 2.2, .46, .5, (.62, 1)); col(2, 60, 2.1, .46, .6, (.55, 1)); col(4, 11, 1.5, .55, .7, (.5, 1)); col(5, 70, 2.4, .5, .12, (.9, 1.05), wave=7, freq=38)
    # column 6: coil tuft, a scatter of little rings and hooks; column 7: tight plait, 20 beads, opaque
    g = np.random.default_rng(3); Y, XX = np.mgrid[0:H, 0:cw].astype(float); lum = np.zeros((H, cw)); al = np.zeros((H, cw))
    for blk in range(8):
        for s in range(46):
            r0 = g.uniform(5, 13); a0 = g.random() * 6.28; rr = 46 * np.sqrt(g.random()); cx, cy = 64 + np.cos(a0) * rr, blk * 128 + 64 + np.sin(a0) * rr; y0 = int(max(blk * 128, cy - 18)); y1 = int(min(blk * 128 + 128, cy + 18)); yy, xx = Y[y0:y1], XX[y0:y1]
            d = np.abs(np.hypot((xx - cx), (yy - cy) * g.uniform(.8, 1.3)) - r0); an = np.arctan2(yy - cy, xx - cx); gap = np.cos(an - a0) > .72; a = np.clip(2.3 - d, 0, 1) * ~gap; b = g.uniform(.35, 1) * (.7 + .3 * np.sin(an + .8)); edge = np.clip((62 - np.hypot(xx - 64, yy - blk * 128 - 64)) / 8, 0, 1); a = a * edge; lum[y0:y1] = lum[y0:y1] * (1 - a) + b * a; al[y0:y1] = np.maximum(al[y0:y1], a)
    L[:, 768:896] = np.where(al > .02, lum / np.maximum(al, .02), .4); A[:, 768:896] = al
    s = XX / cw * 2 - 1; bead = v[:, None] * 20 + np.abs(s) * .55; f = bead % 1; side = np.sign(s); rope = np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1)); fib = .5 + .5 * np.sin((f * 5 + s * 2.2 * side) * 6.28 + np.sin(v[:, None] * 300) * .4); fb = np.random.default_rng(9).random(cw); fb = np.convolve(np.r_[fb, fb, fb], np.ones(3) / 3, 'same')[cw:2 * cw]; L[:, 384:512] = (.45 + .55 * fb[None]) * (.55 + .45 * np.sqrt(np.clip(1 - s * s * .85, 0, 1))); A[:, 384:512] = 1; L[:, 896:] = (.22 + .78 * rope * (.72 + .28 * fib)) * (.62 + .38 * np.sqrt(np.clip(1 - s * s * .8, 0, 1))); A[:, 896:] = 1; D[:, 896:] = .5
    im = np.stack([L, D, np.zeros_like(L), A], -1); Image.fromarray((im * 255).clip(0, 255).astype('u1'), 'RGBA').save(f'{out}/strands.webp', quality=84, alpha_quality=88, method=6); print('strand atlas', os.path.getsize(f'{out}/strands.webp'))

# ------------------------------------------------------------------ geometry builders
class Hair:
    def __init__(s): s.P, s.N, s.U, s.L, s.W, s.F, s.T, s.E, s.n = [], [], [], [], [], [], [], [], 0
    def add(s, P, N, U, L, W, F, T=None, E=0.): s.T.append(np.zeros_like(P) if T is None else T); s.E.append(np.broadcast_to(np.asarray(E, float), (len(P),))); s.P.append(P); s.N.append(N); s.U.append(U); s.L.append(L); s.W.append(W); s.F.append(F + s.n); s.n += len(P)
    def tris(s): return sum(len(f) for f in s.F)
    def ribbons(s, path, width, cols, g, roll=.35, sway=None, normal=None, dark=0., taper=.75):
        """path (n, k, 3) -> flat strips; normals lean with the strip so each lock looks round"""
        n, k = path.shape[:2]; t = np.linspace(0, 1, k); T = unit(np.gradient(path, axis=1)); _, SNn, _ = surface(path.reshape(-1, 3)); O = SNn.reshape(n, k, 3) if normal is None else normal
        S = unit(np.cross(T, O)); r = g.normal(0, roll, n)[:, None, None]; B2 = np.cross(S, T); S = S * np.cos(r) + B2 * np.sin(r); w = np.broadcast_to(np.asarray(width), (n,))[:, None, None] * (1 - taper * t[None, :, None] ** 2.2) * (.75 + .25 * np.minimum(1, t * 6))[None, :, None]
        P = np.stack([path - S * w / 2, path + S * w / 2], 2).reshape(-1, 3); nn = unit(O * 1.0 + B2 * .0); N = np.stack([unit(nn - S * .55), unit(nn + S * .55)], 2).reshape(-1, 3); c = np.asarray(cols)[:, None]; pad = .055
        u = np.stack([np.broadcast_to((c + pad) / 8, (n, k)), np.broadcast_to((c + 1 - pad) / 8, (n, k))], 2).reshape(-1); vv = np.repeat(np.broadcast_to(t[None] * .985 + .006, (n, k)).reshape(-1), 2)
        L = np.repeat(np.broadcast_to((dark + (1 - dark) * t[None]) * .49, (n, k)).reshape(-1), 2); W = np.zeros(n * k) if sway is None else np.broadcast_to(sway, (n, k)).reshape(-1); W = np.repeat(W, 2)
        a = (np.arange(n)[:, None] * k + np.arange(k - 1)[None]).reshape(-1) * 2; F = np.concatenate([np.stack([a, a + 1, a + 2], 1), np.stack([a + 1, a + 3, a + 2], 1)]); s.add(P, N, np.stack([u, vv], 1), L, W, F, np.repeat(T.reshape(-1, 3), 2, 0), 1.)
    def tubes(s, path, radius, sides, col=7, sway=None, flat=1., v1=1., bump=0., beads=1, light=.45):
        n, k = path.shape[:2]; t = np.linspace(0, 1, k); T = unit(np.gradient(path, axis=1)); _, O, _ = surface(path.reshape(-1, 3)); O = O.reshape(n, k, 3); S = unit(np.cross(T, O)); O = np.cross(S, T); a = np.arange(sides + 1) / sides * 2 * np.pi - np.pi; R = np.broadcast_to(np.asarray(radius), (n, k)) * (1 + bump * np.cos(t * beads * 2 * np.pi))[None]
        d = np.cos(a)[None, None, :, None] * O[:, :, None] * flat + np.sin(a)[None, None, :, None] * S[:, :, None]; P = (path[:, :, None] + d * R[..., None, None]).reshape(-1, 3); u = np.broadcast_to((col + .5 + .44 * (1 - np.abs(np.abs(a) / np.pi * 2 - 1)) * np.sign(np.sin(a) + 1e-9)) / 8, (n, k, sides + 1)); vv = np.broadcast_to((t * v1 * .99 + .005)[None, :, None], (n, k, sides + 1))
        L = np.broadcast_to((.12 + light * t)[None, :, None] * .7, (n, k, sides + 1)); W = np.zeros((n, k)) if sway is None else np.broadcast_to(sway, (n, k)); W = np.repeat(W.reshape(-1), sides + 1); m = sides + 1; I = (np.arange(n)[:, None, None] * k * m + np.arange(k - 1)[None, :, None] * m + np.arange(sides)[None, None]).reshape(-1); s.add(P, unit(d).reshape(-1, 3), np.stack([u.reshape(-1), vv.reshape(-1)], 1), np.clip(L.reshape(-1), 0, .49), W, np.concatenate([np.stack([I, I + 1, I + m], 1), np.stack([I + 1, I + m + 1, I + m], 1)]), np.repeat(T.reshape(-1, 3), m, 0), .55)
    def shells(s, layers, height, rnd=0., lo=.25, dens=None):
        """stacked skins over the scalp; the shader cuts strands out of them"""
        hl = hairline(V0); q = hq[(hl[hq] > .0).any(1) & (hl[hq] > -.03).all(1)]; u = np.unique(q); r = np.full(len(V0), -1); r[u] = np.arange(len(u)); f = np.concatenate([r[q][:, [0, 1, 2]], r[q][:, [0, 2, 3]]]); p, n = V0[u], N0[u]; edge = ss(-.002, .016, hl[u]); E = np.clip(hl[u] / .024 + .5, 0, 1); rad = unit(p - C); d = unit(n * (1 - rnd) + rad * rnd); H = height(p) * edge ** .6
        ax = unit(np.array([0, .94, -.34])); fx = np.array([1., 0, 0]); fz = np.cross(fx, ax); an = np.arccos(np.clip(rad @ ax, -1, 1)); th = np.arctan2(rad @ fz, rad @ fx); uv = np.stack([.5 + an / np.pi * .5 * np.cos(th), .5 + an / np.pi * .5 * np.sin(th)], 1)
        for k in range(layers): x = lo + (1 - lo) * k / max(layers - 1, 1); s.add(p + d * (H * x)[:, None], unit(n * .6 + d * .4), uv, .505 + .49 * x * np.clip(.25 + edge * 1.3, 0, 1), np.ones(len(p)) if dens is None else dens(p), f, None, E)

def roots(n, dens, g, extra=()):
    if extra: R = [roots(n, dens, g)] + [roots(max(4, int(m * n / N0_)), d, g) for m, N0_, d in extra]; return np.concatenate([x[0] for x in R]), np.concatenate([x[1] for x in R])
    return _roots(n, dens, g)
def _roots(n, dens, g):
    """evenly spread follicles; dens(p) in 0..1 thins them out"""
    a, b, c = SP[SQ[:, 0]], SP[SQ[:, 1]], SP[SQ[:, 2]]; cen = SP[SQ].mean(1); w = np.linalg.norm(np.cross(b - a, c - a), axis=1) * dens(cen) * (hairline(cen) > .0012); i = g.choice(len(SQ), n * 5, p=w / w.sum()); r = g.random((n * 5, 2)); q = SQ[i]; bl = lambda A: (A[q[:, 0]] * (1 - r[:, :1]) + A[q[:, 1]] * r[:, :1]) * (1 - r[:, 1:]) + (A[q[:, 3]] * (1 - r[:, :1]) + A[q[:, 2]] * r[:, :1]) * r[:, 1:]
    P, N = bl(SP), unit(bl(SN)); lo, hi = 0, .05
    for _ in range(11):   # radius that leaves about n survivors
        R = (lo + hi) / 2; t = cKDTree(P); alive = np.ones(len(P), bool)
        for j, near in enumerate(t.query_ball_point(P, R)):
            if alive[j]: alive[[x for x in near if x > j]] = False
        if alive.sum() > n: lo = R
        else: hi = R
    return P[alive], N[alive]

def grow(P, N, L, k, field, lift=.5, stiff=.35, off=(.002, .006), g=None):
    """march strands through a direction field, never through the head"""
    L = np.broadcast_to(L, (len(P),)); p = P - N * .0015; q = [p]; d = unit(N * lift + field(p, N, P, 0.) * (1 - lift))
    for i in range(1, k):
        t = i / (k - 1); f = field(p, surface(p)[1], P, t); d = unit(d * stiff + unit(f) * (1 - stiff)); nx = p + d * (L / (k - 1))[:, None]; s, sn, sd = surface(nx); o = mix(off[0], off[1], min(1, t * 1.6)); o = o if np.isscalar(o) else o; nx = nx + sn * np.maximum(0, o - sd)[:, None]; d = unit(nx - p); p = nx; q.append(p)
    return np.stack(q, 1)
def trim(path, bad):
    """shorten each strand to where it first enters a forbidden zone, keeping its point count"""
    n, k = path.shape[:2]; b = bad(path); first = np.where(b.any(1), b.argmax(1), k - 1).astype(float); first = np.maximum(first - .6 * b.any(1), .8); t = np.linspace(0, 1, k)[None] * first[:, None]; i = np.minimum(t.astype(int), k - 2); f = (t - i)[..., None]; r = np.arange(n)[:, None]; return path[r, i] * (1 - f) + path[r, i + 1] * f
def tang(v, n): return v - n * (v * n).sum(-1, keepdims=True)
HLK = lambda P, w=.03: mix(.40, 1, ss(0, w, hairline(P)))
topk = lambda P, a=.030, b=.062: ss(a, b, P[:, 1] - EY)                  # 0 on the sides, 1 on top
DOWN, BACK, FWD = np.array([0, -1., 0]), np.array([0, 0, -1.]), np.array([0, 0, 1.])
LODS = [(1, 1, 1), (.40, 1.62, .62), (.15, 2.7, .45)]
seg = lambda k, f, lo=3: max(lo, int(round((k - 1) * f)) + 1)
face = lambda lim: (lambda p: (p[..., 2] > EZ - .050) & (np.abs(p[..., 0]) < .064) & (p[..., 1] < EY + lim))
jit = lambda g, n, s: g.normal(0, s, (n, 3))

# ------------------------------------------------------------------ styles
def locks(h, lod, g, n, length, width, k, field, lift, stiff, off, cut=None, cols=(0, 0, 1, 1, 2, 2), dens=lambda p: np.ones(len(p)), sway=0., roll=.35, fly=.05, dark=0., taper=.75, extra=()):
    c, wk, sf = lod; P, N = roots(max(12, int(n * c)), dens, g, [(m, n, d) for m, d in extra]); L = length(P) * g.uniform(.82, 1.12, len(P)); lay = g.random(len(P)); path = grow(P, N, L, seg(k, sf), field, lift, stiff, (off[0], off[0] + (off[1] - off[0]) * lay))
    if cut: path = trim(path, cut)
    Lf = np.linalg.norm(np.diff(path, axis=1), axis=2).sum(1); t = np.linspace(0, 1, path.shape[1]); sw = np.clip(Lf / .22, 0, 1)[:, None] * t[None] ** 1.6 * sway if sway else None
    h.ribbons(path, width * wk * g.uniform(.8, 1.2, len(P)) * mix(.75, 1, HLK(P)), g.choice(cols, len(P)), g, roll, sw, dark=dark, taper=taper)
    if fly and c > .3:
        m = g.random(len(P)) < fly; q = path[m]; 
        if len(q): t2 = np.linspace(0, 1, q.shape[1])[None, :, None]; _, sn, _ = surface(q[:, -1]); h.ribbons(q + sn[:, None] * t2 ** 1.5 * .007 + jit(g, len(q), .005)[:, None] * t2, width * wk * .9, np.full(len(q), 4), g, .8, None if sw is None else sw[m])
    return P
def radial(P0, amt=1.):  # hair falls away from the whorl at the crown
    return unit(P0 - CROWN) * amt

def coils(h, lod, g, n, dens, length, r, turns, gravity=.25, lift=.8, sway=.0):
    """corkscrew ribbons: the strip winds round a growing axis"""
    c, wk, sf = lod; P, N = roots(max(12, int(n * c)), dens, g); L = length(P) * g.uniform(.75, 1.15, len(P)); wob = jit(g, len(P), .45); ax = grow(P, N, L, 5, lambda p, sn, P0, t: sn * .9 + unit(P0 - CROWN) * .35 + DOWN * gravity * t * 2 + wob, lift, .5, (.003, .005)); per = {1: 7, .62: 5, .45: 4}[sf]; k = int(turns * per) + 1; t = np.linspace(0, 1, k); i = np.minimum((t * 4).astype(int), 3); f = (t * 4 - i)[None, :, None]; A = ax[:, i] * (1 - f) + ax[:, i + 1] * f
    T = unit(np.gradient(A, axis=1)); ref = unit(np.cross(T, unit(N[:, None] + .3))); bi = np.cross(T, ref); ph = g.random(len(P))[:, None] * 6.28 + t[None] * turns * 6.283 * np.where(g.random(len(P)) < .5, 1, -1)[:, None]; rr = r * wk ** .6 * g.uniform(.75, 1.2, len(P))[:, None] * np.minimum(1, .5 + t[None] * 2.5); O = ref * np.cos(ph)[..., None] + bi * np.sin(ph)[..., None]; path = A + O * rr[..., None]
    pitch = L / turns; w = (pitch * .80 * wk ** .5)[:, None, None] * (1 - .55 * t[None, :, None] ** 3); n_, k_ = path.shape[:2]; PP = np.stack([path - T * w / 2, path + T * w / 2], 2).reshape(-1, 3); _, sn, _ = surface(path.reshape(-1, 3)); NN = np.repeat(unit(O.reshape(-1, 3) * .75 + sn * .55), 2, 0); col = g.choice([0, 1, 5], n_)[:, None]
    u = np.stack([np.broadcast_to((col + .13) / 8, (n_, k_)), np.broadcast_to((col + .87) / 8, (n_, k_))], 2).reshape(-1); vv = np.repeat(np.broadcast_to(.03 + t[None] * .86, (n_, k_)).reshape(-1), 2); a = (np.arange(n_)[:, None] * k_ + np.arange(k_ - 1)[None]).reshape(-1) * 2; dep = np.clip(surface(path.reshape(-1, 3))[2] / max(float(L.max()), .01), 0, 1); h.add(PP, NN, np.stack([u, vv], 1), np.repeat(mix(.12, .49, dep), 2), np.repeat(np.broadcast_to(t[None] * sway, (n_, k_)).reshape(-1), 2), np.concatenate([np.stack([a, a + 1, a + 2], 1), np.stack([a + 1, a + 3, a + 2], 1)]), np.repeat(unit(np.gradient(path, axis=1)).reshape(-1, 3), 2, 0), .8)

def curls(h, l, g): coils(h, l, g, 430, lambda p: mix(.0, 1, topk(p, .034, .058)), lambda P: mix(.020, .036, topk(P, .04, .085)) * HLK(P, .02), .0052, 2.4)
thin = lambda p: mix(.0, 1, ss(-.040, .044, p[:, 1] - EY + (1 - ss(-.066, -.040, p[:, 2] - EZ)) * -.0 + ss(-.066, -.040, p[:, 2] - EZ) * .06) ** 1.2)
def under(h, l, top, low=.0012, skinfade=True): h.shells([5, 4, 2][LODS.index(l)], lambda p: mix(low, top, ss(-.030, .058, p[:, 1] - EY)), 0, .25, thin if skinfade else None)
def fade(h, l, g): h.shells([7, 5, 3][LODS.index(l)], lambda p: mix(.0008, .017, topk(p, .030, .066)), .25, .2, thin)
def buzz(h, l, g): h.shells([4, 3, 2][LODS.index(l)], lambda p: np.full(len(p), .0050), 0, .25)
def waves(h, l, g): h.shells([3, 2, 1][LODS.index(l)], lambda p: np.full(len(p), .0030), 0, .3)
def afro(h, l, g):
    ht = lambda p: mix(.050, .074, topk(p, .0, .07)) * mix(.45, 1, ss(0, .035, hairline(p))); h.shells([9, 6, 4][LODS.index(l)], ht, .8, .42)
    c, wk, _ = l; P, N = roots(int(1150 * c), lambda p: np.ones(len(p)), g); d = unit(N * .2 + unit(P - C) * .8); tip = P + d * (ht(P) * g.uniform(.84, 1.03, len(P)))[:, None]; a = unit(np.cross(d, g.normal(size=d.shape))); b = np.cross(d, a); tilt = g.uniform(-.7, .7, (len(P), 1)); a2 = unit(a + d * tilt); w = (.0128 * wk * g.uniform(.8, 1.25, len(P)))[:, None]; Q = np.stack([tip - a2 * w - b * w, tip + a2 * w - b * w, tip + a2 * w + b * w, tip - a2 * w + b * w], 1).reshape(-1, 3); cell = g.integers(0, 8, len(P)); u = np.tile([6.02, 6.98, 6.98, 6.02], len(P)) / 8; v = (np.repeat(cell, 4) + np.tile([.02, .02, .98, .98], len(P))) / 8; i = np.arange(len(P))[:, None] * 4; h.add(Q, unit(np.repeat(d, 4, 0) + (Q - np.repeat(tip, 4, 0)) * 28), np.stack([u, v], 1), np.repeat(g.uniform(.26, .40, len(P)), 4), np.zeros(len(Q)), np.concatenate([i + [0, 1, 2], i + [0, 2, 3]]))
near = lambda x: lambda p: ((np.abs(p[:, 0] - x) > .0012) & (np.abs(p[:, 0] - x) < .0055) & (p[:, 1] > EY + .055)).astype(float) + 1e-9
crown = lambda R: lambda p: (np.linalg.norm(p - CROWN, axis=1) < R).astype(float) + 1e-9
def crop(h, l, g):
    under(h, l, .0075)
    locks(h, l, g, 520, lambda P: mix(.022, .040, ss(EZ - .10, EZ - .02, P[:, 2])) * HLK(P, .012), .0105, 5, lambda p, sn, P0, t: tang(unit(P0 - CROWN) + FWD * .75 + np.sin(P0 * 260)[:, [1, 2, 0]] * .42, sn) + sn * (.42 - .5 * t) + DOWN * .25 * t, .55, .35, (.003, .013), cut=face(.046), dens=lambda p: topk(p, .032, .060), fly=.06)
def side(h, l, g):
    part = .030; under(h, l, .0060, .0022, False); locks(h, l, g, 330, lambda P: mix(.014, .034, topk(P, -.03, .05)) * HLK(P, .02), .0100, 5, lambda p, sn, P0, t: tang(np.broadcast_to(DOWN + BACK * .75, p.shape), sn) + sn * .06, .25, .3, (.001, .0055), dens=lambda p: (1 - topk(p, .040, .066) * .9) * ss(-.045, -.02, p[:, 1] - EY), fly=0, dark=.2, cols=(1, 1, 2))
    f = lambda p, sn, P0, t: tang(np.stack([np.where(P0[:, 0] > part, 1., -1.) * 1.0, np.full(len(p), -.12), np.full(len(p), -.42)], 1) + np.sin(P0 * 170)[:, [2, 0, 1]] * .16, sn) + sn * (.30 - .55 * t) + DOWN * .35 * t
    locks(h, l, g, 470, lambda P: np.where(P[:, 0] > part, .045, mix(.060, .095, ss(EZ - .11, EZ - .03, P[:, 2]))) * HLK(P, .012), .0125, 7, f, .50, .5, (.003, .015), cut=face(.040), dens=lambda p: topk(p, .030, .055) * (np.abs(p[:, 0] - part) > .0018), extra=[(46, near(part))], fly=.05)
def sweep(h, l, g):
    under(h, l, .0075)
    f = lambda p, sn, P0, t: tang(BACK * 1.0 + np.stack([P0[:, 0] * 4, np.zeros(len(p)), np.zeros(len(p))], 1) + np.sin(P0 * 190)[:, [1, 2, 0]] * .20, sn) + sn * np.where(P0[:, 2] > EZ - .070, 1.25 - 2.3 * t, .45 - .7 * t)[:, None]
    locks(h, l, g, 500, lambda P: mix(.045, .092, ss(EZ - .12, EZ - .035, P[:, 2])) * HLK(P, .006), .0125, 8, f, .72, .58, (.004, .018), cut=face(.050), dens=lambda p: topk(p, .034, .060), fly=.06)
def fringe(h, l, g):
    f = lambda p, sn, P0, t: tang(radial(P0) + FWD * .22 + np.array([-.30, 0, 0]) + np.sin(P0 * 130)[:, [2, 0, 1]] * .34, sn) + sn * (.42 - .8 * t) + DOWN * (.25 + .65 * t)
    locks(h, l, g, 720, lambda P: mix(.050, .098, topk(P, .01, .07)) * HLK(P, .008), .0135, 7, f, .50, .45, (.003, .020), dens=lambda p: (p[:, 1] > EY - .050).astype(float), cut=lambda p: face(.020)(p) | (p[..., 1] < EY - .055) | (np.hypot(p[..., 1] - EY + .01, p[..., 2] - EZ + .098) < .020) & (np.abs(p[..., 0]) > .07), fly=.07, sway=.25)
def toward(T, off): return lambda p, sn, P0, t: tang(unit(T - p), sn) + sn * .03
def gathered(h, l, g, T, n=520, spread=.008):
    """slicked back to a tie: strands head straight for it across the scalp"""
    c, wk, sf = l; P, N = roots(int(n * c), lambda p: np.ones(len(p)), g); k = seg(8, sf, 4); lay = g.random(len(P)); p = P + N * .0004; q = [p]; tgt = T + jit(g, len(P), spread * .5)
    for i in range(1, k):
        r = tgt - p; s, sn, _ = surface(p); d = unit(tang(r, sn) + r * .15); nx = p + d * (np.linalg.norm(r, axis=1) / (k - i))[:, None] * (1.12 if i < k - 1 else 1); s, sn, sd = surface(nx); o = mix(.0025, .0045 + .005 * lay, min(1, i / 2)); nx = nx + sn * np.maximum(0, o - sd)[:, None] - sn * (np.maximum(0, sd - o - .004) * .7)[:, None] * (i < k - 1); p = nx; q.append(p)
    path = np.stack(q, 1); path[:, -1] = tgt; h.ribbons(path, .0125 * wk * g.uniform(.8, 1.2, len(P)), g.choice([0, 0, 1], len(P)), g, .18, dark=.30, taper=.55)
def tie(h, T, axis, r, R):
    a = np.linspace(0, 2 * np.pi, 13); u = unit(np.cross(axis, [1., 0, .2])); w = np.cross(axis, u); path = (T + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w) * R)[None]; k = 13; T_ = unit(np.gradient(path, axis=1)); o = unit(path - T); s6 = np.arange(6) / 5 * 2 * np.pi; d = np.cos(s6)[None, None, :, None] * o[:, :, None] + np.sin(s6)[None, None, :, None] * np.broadcast_to(axis, o.shape)[:, :, None]; P = (path[:, :, None] + d * r).reshape(-1, 3); I = (np.arange(12)[:, None] * 6 + np.arange(5)[None]).reshape(-1); h.add(P, unit(d).reshape(-1, 3), np.tile([7.5 / 8, .013], (len(P), 1)), np.full(len(P), .02), np.zeros(len(P)), np.concatenate([np.stack([I, I + 6, I + 1], 1), np.stack([I + 1, I + 6, I + 7], 1)]))
def tail(h, l, g, T, d0, L, n, w, spread, grav=1.0, curl=.0):
    c, wk, sf = l; n = max(10, int(n * c)); off = jit(g, n, spread); p = T + off * .55; d = unit(np.broadcast_to(d0, (n, 3)) + jit(g, n, .07)); k = seg(12, sf, 6); LL = L * g.uniform(.70, 1.05, n); q = [p]
    for i in range(1, k): t = i / (k - 1); d = unit(d + DOWN * grav * .85 * (9 / (k - 1)) * min(1, .25 + t * 2) + np.stack([np.sin(t * 6 + off[:, 0] * 300), np.zeros(n), np.full(n, np.cos(t * 5))], 1) * curl); nx = p + d * (LL / (k - 1))[:, None]; s, sn, sd = surface(nx); nx = nx + sn * np.maximum(0, .012 - sd)[:, None] * (np.abs(sd) < .05)[:, None]; nx = nx + (off * 1.5 * np.sin(np.pi * min(1, t * .9)) - off * 1.5 * np.sin(np.pi * min(1, (i - 1) / (k - 1) * .9))); p = nx; q.append(p)
    path = np.stack(q, 1); cen = path.mean(0, keepdims=True); O = unit(path - cen + 1e-5); t = np.linspace(0, 1, k); h.ribbons(path, w * wk, g.choice([0, 0, 1, 2], n), g, .3, np.broadcast_to(t[None] ** 1.3 * min(1, L / .2), (n, k)), normal=O, dark=.2)
def ponytail(h, l, g):
    T0 = np.array([0, EY + .070, EZ - .30]); s, n, _ = surface(T0[None]); T = s[0] + n[0] * .020; gathered(h, l, g, T); tie(h, T + n[0] * .004, unit(n[0] + [0, .25, 0]), .0052, .0125); tail(h, l, g, T, unit(n[0] + [0, .30, 0]), .26, 210, .0125, .0085)
def bun(h, l, g):
    T0 = np.array([0, EY + .20, EZ - .20]); s, n, _ = surface(T0[None]); T = s[0] + n[0] * .012; gathered(h, l, g, T); tie(h, T + n[0] * .002, n[0], .005, .017); c, wk, sf = l; ax = n[0]; u = unit(np.cross(ax, [1., 0, 0])); w = np.cross(ax, u); cen = T + ax * .026; m = int(130 * c); k = seg(10, sf, 5); t = np.linspace(0, 1, k)[None]; a0 = g.random((m, 1)) * 6.28; b0 = g.uniform(-1.1, 1.35, (m, 1)); a = a0 + t * g.uniform(1.6, 2.8, (m, 1)); b = b0 + np.sin(t * 3 + a0) * .35; R = .032 * g.uniform(.94, 1.06, (m, 1)); d = np.cos(b)[..., None] * (np.cos(a)[..., None] * u + np.sin(a)[..., None] * w) + np.sin(b)[..., None] * ax * .86; h.ribbons(cen + d * R[..., None], .016 * wk, g.choice([0, 0, 1], m), g, .15, normal=unit(d), dark=.35, taper=.5)
    core = np.linspace(-1.4, 1.5, 6); ring = np.linspace(0, 2 * np.pi, 11); d = np.cos(core)[:, None, None] * (np.cos(ring)[None, :, None] * u + np.sin(ring)[None, :, None] * w) + np.sin(core)[:, None, None] * ax * .86; I = (np.arange(5)[:, None] * 11 + np.arange(10)[None]).reshape(-1); h.add((cen + d * .0295).reshape(-1, 3), unit(d).reshape(-1, 3), np.tile([7.5 / 8, .013], (66, 1)), np.full(66, .10), np.zeros(66), np.concatenate([np.stack([I, I + 1, I + 11], 1), np.stack([I + 1, I + 12, I + 11], 1)]))
def braid(h, l, g):
    T0 = np.array([0, EY - .010, EZ - .30]); s, n, _ = surface(T0[None]); T = s[0] + n[0] * .016; gathered(h, l, g, T); tie(h, T, unit(n[0] + [0, -.6, 0]), .005, .0125); k = {1: 44, .62: 28, .45: 16}[l[2]]; t = np.linspace(0, 1, k); L = .27; cen = [T]; d = unit(n[0] + [0, -.5, 0])
    for i in range(1, k): d = unit(d + DOWN * 6 / k); nx = cen[-1] + d * L / (k - 1); s, sn, sd = surface(nx[None]); nx = nx + sn[0] * max(0, .020 - sd[0]) * (abs(sd[0]) < .06); cen.append(nx)
    cen = np.array(cen); Tn = unit(np.gradient(cen, axis=0)); X = np.broadcast_to([1., 0, 0], cen.shape); Y = unit(np.cross(Tn, X)); amp = mix(1, .55, t)[:, None]; P = [cen + X * np.sin(t * L / .042 * 2 * np.pi + j * 2.094)[:, None] * .0098 * amp + Y * np.sin(2 * (t * L / .042 * 2 * np.pi + j * 2.094))[:, None] * .0058 * amp for j in range(3)]; h.tubes(np.array(P), mix(.0088, .0050, t)[None], 7 if l[0] == 1 else 5, col=3, sway=t[None] ** 1.2, light=.4); e = cen[-1]; tie(h, cen[-2], Tn[-2], .003, .0062); tail(h, l, g, e, Tn[-1], .055, 26, .011, .0045)
def bob(h, l, g):
    part = .012; jaw = EY - .098
    f = lambda p, sn, P0, t: tang(np.stack([np.where(P0[:, 0] > part, 1., -1.) * 1.0, np.full(len(p), -.25), np.where(P0[:, 2] > EZ - .09, -.55, -1.0) * mix(.7, 1, t)], 1), sn) * (1 - .85 * ss(.15, .55, t)) + sn * (.22 - .3 * t) + DOWN * mix(.25, 3.0, ss(.10, .45, t)) - np.stack([p[:, 0] * 5 * ss(EY - .02, EY - .09, p[:, 1]), np.zeros(len(p)), np.zeros(len(p))], 1) + np.stack([np.sign(p[:, 0]) * .5 * ss(EZ - .085, EZ - .02, p[:, 2]), np.zeros(len(p)), -1.6 * ss(EZ - .080, EZ - .030, p[:, 2])], 1) * (p[:, 1] < EY + .055)[:, None]
    locks(h, l, g, 640, lambda P: np.full(len(P), .30), .0165, 12, f, .28, .40, (.003, .013), cut=lambda p: (p[..., 1] < jaw + .012 * np.sin(p[..., 0] * 90)) | face(.030)(p), dens=lambda p: (np.abs(p[:, 0] - part) > .0014) * mix(.55, 1, topk(p, -.01, .05)), extra=[(80, near(part))], cols=(0, 0, 0, 1, 1, 2), sway=.7, fly=.05, taper=.45)
def ropes(h, l, g, n, L, r, dens, field, lift, off, k, cut=None, sway=0., v1=1., stiff=.5, extra=()):
    c, wk, sf = l; P, N = roots(max(10, int(n * (c ** .55))), dens, g, [(m, n, d) for m, d in extra]); path = grow(P, N, L(P) * g.uniform(.85, 1.1, len(P)), seg(k, sf), field, lift, stiff, off)
    if cut: path = trim(path, cut)
    t = np.linspace(0, 1, path.shape[1]); R = r * c ** -.18 * g.uniform(.85, 1.15, (len(P), 1)) * mix(1, .72, t)[None] * np.where(t > .985, .25, 1)[None]; h.tubes(path, R, 6 if c == 1 else 4 if c > .3 else 3, sway=(t[None] ** 1.5) * sway if sway else None, v1=v1, light=.5)
def locs(h, l, g):
    f = lambda p, sn, P0, t: tang(radial(P0) + np.sin(P0 * 330)[:, [1, 2, 0]] * .75 * (1 - .7 * ss(.02, .07, np.linalg.norm(P0 - CROWN, axis=1)))[:, None], sn) * (1 - .6 * t) + sn * (.5 - .7 * t) + DOWN * mix(.1, 1.5, ss(.1, .6, t)) + np.stack([np.sign(p[:, 0]) * .8 * ss(EZ - .085, EZ - .02, p[:, 2]), np.zeros(len(p)), -.9 * ss(EZ - .075, EZ - .025, p[:, 2])], 1) * (p[:, 1] < EY + .05)[:, None]
    ropes(h, l, g, 170, lambda P: mix(.105, .175, topk(P, .0, .07)), .0047, lambda p: np.ones(len(p)), f, .40, (.004, .013), 10, cut=face(.034), sway=.8, extra=[(34, crown(.034))])
def twists(h, l, g):
    f = lambda p, sn, P0, t: sn * (.9 - .8 * t) + radial(P0, .5) * ss(.008, .05, np.linalg.norm(P0 - CROWN, axis=1))[:, None] + np.sin(P0 * 210)[:, [2, 0, 1]] * .42 + DOWN * .75 * t
    ropes(h, l, g, 260, lambda P: mix(.028, .050, topk(P, .045, .09)) * HLK(P, .012), .0043, lambda p: topk(p, .034, .056), f, .85, (.003, .006), 6, v1=.36, stiff=.55, sway=.12, extra=[(40, crown(.036))])
def rows(h, l, g):
    c, wk, sf = l; k = {1: 46, .62: 26, .45: 14}[sf]; c0 = np.array([0, C[1] - .035, C[2]]); out_ = []
    for a in ROWS:
        u = np.array([np.sin(a), np.cos(a), 0]); pts = []
        for ph in np.linspace(.02, np.pi * 1.12, 200):
            d = np.array([0, 0, np.cos(ph)]) + u * np.sin(ph) if ph <= np.pi else np.array([0, 0, -1.]) * np.cos(ph - np.pi) + DOWN * np.sin(ph - np.pi); rr = np.linspace(.19, .05, 90); q = c0 + d * rr[:, None]; q_, n_, sd = surface(q); i = int(np.argmax(sd <= 0)); p = q_[i]
            if hairline(p[None])[0] > .0015: pts.append(p + n_[i] * .0022)
        pts = np.array(pts); 
        if len(pts) < 20: continue
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; q = np.stack([np.interp(np.linspace(0, s[-1], k), s, pts[:, i]) for i in range(3)], 1); out_.append(q)
    R = np.array(out_); t = np.linspace(0, 1, k); rad = .0062 * mix(.55, 1, np.minimum(1, t * 7)) * mix(1, .8, t); h.tubes(R, rad[None], 7 if c == 1 else 5 if c > .3 else 4, flat=.75, v1=1, light=.5)
    e = R[:, -1]; m = len(e); wv = np.stack([np.sin(np.arange(m) * 2.1), np.zeros(m), np.cos(np.arange(m) * 1.3)], 1) * .3; tl = grow(e - .0, surface(e)[1], np.full(m, .085) * (1 - .3 * np.abs(np.linspace(-1, 1, m))), seg(8, sf), lambda p, sn, P0, t: DOWN * 1.2 + BACK * .35 + sn * .2 + wv * t, .2, .5, (.004, .010)); tt = np.linspace(0, 1, tl.shape[1]); h.tubes(tl, .0050 * mix(1, .6, tt)[None], 6 if c == 1 else 4, sway=tt[None] ** 1.4 * .7, v1=.45, light=.5)

STYLES = dict(curls=(curls, 'fade'), fade=(fade, 'fade'), buzz=(buzz, 'full'), afro=(afro, 'full'), waves=(waves, 'waves'), crop=(crop, 'fade'), side=(side, 'full'), sweep=(sweep, 'fade'), fringe=(fringe, 'full'), ponytail=(ponytail, 'full'), bob=(bob, 'full'), braid=(braid, 'full'), bun=(bun, 'full'), locs=(locs, 'full'), rows=(rows, 'rows'), twists=(twists, 'fade'))
SHELL = dict(fade=[230, 1.0, 0], buzz=[330, 0., 0], afro=[120, 1.0, 0], waves=[380, 0., 1], crop=[300, .3, 0], side=[300, .2, 0], sweep=[300, .3, 0])   # strand cells across the scalp map, coil amount

# ------------------------------------------------------------------ fit to the other heads: one thin-plate warp per preset
def warp():
    u = np.unique(quads[(hw[quads] > .35).all(1)]); src = V0[u] - head; pick = [int(np.argmax(src[:, 1]))]; d = np.linalg.norm(src - src[pick[0]], axis=1)
    for _ in range(95): i = int(np.argmax(d * (1 + 2.2 * (hairline(V0[u]) > -.012)))); pick.append(i); d = np.minimum(d, np.linalg.norm(src - src[i], axis=1))
    c = src[pick]; n = len(c); K = np.linalg.norm(c[:, None] - c[None], axis=2); A = np.zeros((n + 4, n + 4)); A[:n, :n] = K + np.eye(n) * 1e-5; A[:n, n] = A[n, :n] = 1; A[:n, n + 1:] = c; A[n + 1:, :n] = c.T; res = []
    for i in range(len(bodies)):
        t = bodies[i][u] - joints[i][mh.BONE_ID['head']] - src; X = np.linalg.solve(A, np.r_[t[pick], np.zeros((4, 3))]); hs = hairline(V0[u]) > -.004; e = np.linalg.norm(np.linalg.norm(src[:, None] - c[None], axis=2) @ X[:n] + X[n] + src @ X[n + 1:] - t, axis=1)[hs]; print(f'  warp {PRESETS[i]["id"]:7s} mean {e.mean()*1000:.2f} mm, worst {e.max()*1000:.1f} mm'); res.append(X.round(6).tolist())
    return dict(c=c.round(5).tolist(), w=res)

want = sys.argv[4:]; meta = json.load(open(f'{out}/meta.json')); old = {x['name']: x for x in meta['hair']} if want else {}
if not want or 'maps' in want: scalp(); strands(); meta['hairWarp'] = warp()
for name, (fn, kind) in STYLES.items():
    if want and name not in want: continue
    H = Hair(); lods = []
    for j, l in enumerate(LODS): a = H.tris(); fn(H, l, np.random.default_rng(101 + 7 * len(name))); lods.append([a * 3, (H.tris() - a) * 3])
    P, N, U, L, W, F, T, E = [np.concatenate(x) for x in (H.P, H.N, H.U, H.L, H.W, H.F, H.T, H.E)]; assert len(P) < 65536, (name, len(P)); assert np.isfinite(P).all(), name
    blob = b''; lay = {}
    def put(k, a):
        global blob; blob += b'\0' * (-len(blob) % 4); lay[k] = [len(blob), int(a.size)]; blob += a.tobytes()
    q = np.concatenate([(P - head) / 1.25, np.clip(W, 0, 1)[:, None]], 1); put('index', F.astype('<u2')); put('uv', (np.clip(U, 0, 1) * 65535).round().astype('<u2')); put('layer', (np.clip(L, 0, 1) * 255).round().astype('u1')); put('pos', (q * 32767).round().clip(-32767, 32767).astype('<i2')); put('nrm', np.concatenate([(N * 127).round(), (np.clip(surface(P)[2] / .08, 0, 1) * 127).round()[:, None]], 1).astype('i1'))
    put('tan', np.concatenate([(T * 127).round(), (E * 127).round()[:, None]], 1).astype('i1'))
    open(f'{out}/hair_{name}.bin', 'wb').write(blob); old[name] = dict(name=name, lods=lods, layout=lay, scalp=kind, shell=SHELL.get(name)); print(f'{name:9s} tris {[x[1] // 3 for x in lods]} verts {len(P)} {len(blob) // 1024} KB')
meta['hair'] = [old[n] for n in STYLES if n in old]; json.dump(meta, open(f'{out}/meta.json', 'w'))
