"""Grows trees with space colonisation and packs them for the game.  usage: build_trees.py <acg folder> <tex folder> <out folder>"""
import sys, json, math, glob
import numpy as np
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw, ImageFilter
from multiprocessing import Pool
ACG, TEX, OUT = sys.argv[1:4]
def grow(seed, H, trunk, cr, ch, flat=1.0, n=900, step=.34, lean=.05):
    r = np.random.default_rng(seed); cy = trunk + ch * .5
    P = r.normal(size=(n * 3, 3)); P /= np.linalg.norm(P, axis=1, keepdims=True); P *= r.uniform(.25, 1, (len(P), 1)) ** .45; lob = 1 + .22 * np.sin(np.arctan2(P[:, 0], P[:, 2]) * 3 + seed) + .15 * np.sin(P[:, 1] * 5 + seed)
    P = P * lob[:, None] * [cr, ch * .56, cr]; P[:, 1] += cy; P = P[(P[:, 1] > trunk * .82)][:n]
    N = [np.array([0., 0, 0])]; par = [-1]; d = np.array([r.normal(0, lean), 1, r.normal(0, lean)])
    while N[-1][1] < trunk: d = d * [.8, 1, .8] + r.normal(0, .045, 3) * [1, 0, 1]; d /= np.linalg.norm(d); N.append(N[-1] + d * step); par.append(len(N) - 2)
    for _ in range(int(ch * .72 / step)): d = d * .85 + np.array([r.normal(0, .18), 1, r.normal(0, .18)]) * .3; d /= np.linalg.norm(d); N.append(N[-1] + d * step); par.append(len(N) - 2)
    N = list(N); alive = np.ones(len(P), bool)
    for it in range(90):
        A = np.array(N); t = cKDTree(A); idx = np.flatnonzero(alive)
        if not len(idx): break
        dd, nn = t.query(P[idx]); alive[idx[dd < .62]] = False; k = dd < 3.4; idx, nn = idx[k], nn[k]
        if not len(idx): break
        acc = {}
        for i, j in zip(idx, nn): v = P[i] - A[j]; acc.setdefault(j, []).append(v / np.linalg.norm(v))
        add = 0
        for j, l in acc.items():
            v = np.sum(l, 0) + r.normal(0, .12, 3) + [0, .10, 0]; v /= np.linalg.norm(v); q = A[j] + v * step
            if t.query(q)[0] > step * .45: N.append(q); par.append(j); add += 1
        if not add: break
    N = np.array(N); par = np.array(par); kids = [[] for _ in N]
    for i, p in enumerate(par):
        if p >= 0: kids[p].append(i)
    rad = np.zeros(len(N))
    for i in range(len(N) - 1, -1, -1): rad[i] = .013 if not kids[i] else sum(rad[k] ** 2.25 for k in kids[i]) ** (1 / 2.25)
    rad *= (.021 * H + .02) / rad[0]; rad[:3] *= [1.55, 1.22, 1.06]; return N, par, kids, rad, r, cy
def tubes(N, par, kids, rad, minr, sides, keep=1):
    V, Nm, UV, I, SW = [], [], [], [], []; top = N[:, 1].max(); start = [(0, None)]
    while start:
        i, pfrom = start.pop(); ch = [i] if pfrom is None else [pfrom, i]
        while kids[ch[-1]]:
            ks = sorted(kids[ch[-1]], key=lambda k: -rad[k]); 
            for k in ks[1:]:
                if rad[k] >= minr: start.append((k, ch[-1]))
            if rad[ks[0]] < minr: break
            ch.append(ks[0])
        if keep > 1 and len(ch) > 3: ch = ch[:1] + ch[1:-1:keep] + ch[-1:]
        if len(ch) < 2: continue
        s = sides if rad[ch[-1 if len(ch) < 3 else 1]] > .05 else max(3, sides - 3); u = np.array([1., 0, 0]); base = len(V); vv = 0
        for a, k in enumerate(ch):
            t = N[ch[min(a + 1, len(ch) - 1)]] - N[ch[max(a - 1, 0)]]; t /= np.linalg.norm(t) + 1e-9; u = u - t * (u @ t); u /= np.linalg.norm(u) + 1e-9; w = np.cross(t, u); R = rad[k] if not (a == 0 and pfrom is not None) else min(rad[k], rad[ch[1]] * 1.15)
            if a: vv += np.linalg.norm(N[k] - N[ch[a - 1]])
            for q in range(s + 1):
                an = q / s * math.tau; n = u * math.cos(an) + w * math.sin(an); V.append(N[k] + n * R); Nm.append(n); UV.append((q / s * max(1, round(R * 6)), vv * .5)); SW.append((N[k][1] / top) ** 2 * .35)
        for a in range(len(ch) - 1):
            for q in range(s): x = base + a * (s + 1) + q; I += [x, x + s + 1, x + 1, x + 1, x + s + 1, x + s + 2]
    return V, Nm, UV, I, SW
def cards(N, kids, rad, r, cy, cr, ch, size, count, maxr=.05, quads=2, droop=.25):
    tip = np.flatnonzero(rad < maxr); r.shuffle(tip); pts = N[tip]; pick = []; d = size * .42; t = None
    for p in pts:                                       # spread the clusters evenly
        if all((q - p) @ (q - p) > d * d for q in pick[-160:]): pick.append(p)
        if len(pick) >= count: break
    V, Nm, UV, I, SW = [], [], [], [], []; c = np.array([0, cy - ch * .18, 0]); top = N[:, 1].max()
    for p in pick:
        o = (p - c) / [cr, ch * .6, cr]; o /= np.linalg.norm(o) + 1e-6; s = size * r.uniform(.8, 1.25)
        for q in range(quads):
            n = o * .55 + r.normal(0, .55, 3) + [0, .35, 0]; n /= np.linalg.norm(n); up = np.array([0, -droop, 0]) + o * [1, .2, 1] + r.normal(0, .35, 3); x = np.cross(up, n); x /= np.linalg.norm(x) + 1e-9; y = np.cross(n, x); b = len(V); f = 1 if r.random() < .5 else 0; p2 = p + r.normal(0, .12, 3) * size
            for a, e in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)):
                v = p2 + x * a * s + y * e * s; V.append(v); m = (v - c) / [cr, ch * .6, cr]; m = m / (np.linalg.norm(m) + 1e-6) * .8 + n * (1 if n @ o > 0 else -1) * .35 + [0, .15, 0]; Nm.append(m / np.linalg.norm(m)); UV.append(((a + .5) if f else .5 - a, .5 - e)); SW.append(.35 * (v[1] / top) ** 2 + .35 + .3 * (e + .5))
            I += [b, b + 1, b + 2, b, b + 2, b + 3]
    return V, Nm, UV, I, SW
def conifer(seed, H, R, rows, per, bush=False, wide=.62):
    r = np.random.default_rng(seed); V, Nm, UV, I, SW = [], [], [], [], []
    for k in range(rows):
        t = min(.985, max(0., (k + r.uniform(-.2, .2)) / rows)); y = H * (.07 + .92 * t) if not bush else H * (.02 + .95 * t); L = R * ((1 - t) ** .85 * (1 if not bush else 0) + (math.sqrt(max(0, 1 - (t * 1.0) ** 2.6)) if bush else 0)) * r.uniform(.85, 1.12) + .12; m = max(3, int(per * (1 - t * .55)))
        for j in range(m):
            a = (j + r.uniform(-.3, .3)) / m * math.tau + k * 1.7; o = np.array([math.cos(a), 0, math.sin(a)]); dr = (-.32 + .75 * t) if not bush else 1.1; w = L * (wide if not bush else .9); up = np.array([0, 1., 0]); tw = r.uniform(-.5, .5); sd = np.cross(up, o) * math.cos(tw) + up * math.sin(tw); b = len(V)
            base = np.array([0, y, 0]) + o * L * (.02 if not bush else .45); tip = base + (o * 1 + up * dr) * L * (1 if not bush else .62)
            for q, (e, s_) in enumerate(((0, -1), (0, 1), (1, 1), (1, -1))):
                v = base * (1 - e) + tip * e + sd * s_ * w * .5; V.append(v); n = o * .75 + up * .6; Nm.append(n / np.linalg.norm(n)); UV.append(((s_ + 1) / 2, 1 - e)); SW.append(.2 + .5 * t * e)
            I += [b, b + 1, b + 2, b, b + 2, b + 3]
            if bush: continue
            b = len(V); h = up * math.cos(tw * .8) - np.cross(up, o) * math.sin(tw * .8); w2 = w * .62                    # needles that hang from the branch: seen from the side the tree is closed
            for e, s_ in ((0, -1), (0, 1), (1, 1), (1, -1)):
                v = base * (1 - e) + tip * e + h * (s_ * .5 - .28) * w2; V.append(v); n = o * .85 + up * (.35 + .25 * s_); Nm.append(n / np.linalg.norm(n)); UV.append(((s_ + 1) / 2, 1 - e)); SW.append(.2 + .5 * t * e)
            I += [b, b + 1, b + 2, b, b + 2, b + 3]
    return V, Nm, UV, I, SW
def pack(parts):
    """parts: [(V,N,UV,I,SW,isLeaf)]"""
    V = np.vstack([np.array(p[0]) for p in parts]); n = np.vstack([np.array(p[1]) for p in parts]); uv = np.vstack([np.array(p[2]) for p in parts]); sw = np.concatenate([np.array(p[4]) for p in parts]); leaf = np.concatenate([np.full(len(p[0]), p[5]) for p in parts]); o = 0; I = []
    grp = []
    for p in parts: i = np.array(p[3]) + o; grp.append([sum(len(x) for x in I), len(i)]); I.append(i); o += len(p[0])
    I = np.concatenate(I); return dict(n=len(V), ni=len(I), grp=grp, p=np.round(V / .0005).clip(-32767, 32767).astype(np.int16).tobytes(), nn=np.round(n * 127).astype(np.int8).tobytes(), uv=np.round(uv * 1024).astype(np.int16).tobytes(), sw=np.round(np.clip(np.c_[sw, leaf], 0, 1) * 255).astype(np.uint8).tobytes(), i=I.astype(np.uint16 if len(V) < 65536 else np.uint32).tobytes())
SPEC = dict(maple=(11, 12.5, 3.2, 4.6, 8.6), tall=(23, 15.8, 4.6, 4.4, 10.8), wide=(5, 10.2, 2.6, 5.2, 7.0), small=(42, 6.2, 1.7, 2.3, 4.2))
def make(name):
    out = []
    if name in SPEC:
        sd, H, tr, cr, ch = SPEC[name]; N, par, kids, rad, r, cy = grow(sd, H, tr, cr, ch, n=1000 if name != 'small' else 420, step=.34 if name != 'small' else .22); big = 1.45 if name != 'small' else .95
        for minr, sides, keep, size, cnt, mr in ((.017, 8, 2, big, 620 if name != 'small' else 260, .05), (.05, 5, 3, big * 1.75, 170 if name != 'small' else 70, .06)):
            out.append(pack([tubes(N, par, kids, rad, minr, sides, keep) + (0,), cards(N, kids, rad, np.random.default_rng(sd + 1), cy, cr, ch, size, cnt, mr) + (1,)]))
        info = dict(h=float(N[:, 1].max() + big * .3), r=float(np.abs(N[:, [0, 2]]).max() + big * .4), tr=float(rad[1]))
    else:
        H, R, rows, per, bush = dict(fir=(12.5, 2.7, 30, 9, False), arbor=(3.2, .62, 13, 9, True), bush=(1.25, .95, 7, 10, True))[name]; tN = np.array([[0, H * k / 6, 0] for k in range(7 if not bush else 2)]) * (1 if not bush else .3); rad = np.linspace(.17 if not bush else .04, .015, len(tN)); kids = [[k + 1] for k in range(len(tN) - 1)] + [[]]
        for f in (1, .5): fir = name == 'fir' and f < 1; out.append(pack([tubes(tN, None, kids, rad, 0, 7 if not fir else 5) + (0,), conifer(3, H, R * (1 if f == 1 else 1.05), 24 if fir else int(rows * f), 7 if fir else int(per * (1 if f == 1 else .7)) + (0 if f == 1 else 1), bush, .95 if fir else .62) + (1,)]))
        info = dict(h=H, r=R, tr=float(rad[0]))
    return name, out, info
def leafcards():
    S = 1024; rs = np.random.default_rng(2)
    def cells(f, g): c = Image.open(glob.glob(f'{ACG}/{f}/*_Color.jpg')[0]).convert('RGB'); a = Image.open(glob.glob(f'{ACG}/{f}/*_Opacity.jpg')[0]).convert('L'); c.putalpha(a.filter(ImageFilter.MinFilter(3))); w, h = c.width / g[0], c.height / g[1]; return [c.crop((int(i * w), int(j * h), int((i + 1) * w), int((j + 1) * h))) for i in range(g[0]) for j in range(g[1])]
    ML, OL = cells('LeafSet010', (2, 2)), cells('LeafSet009', (3, 2)); sheet = Image.new('RGBA', (S * 2, S), (0, 0, 0, 0))
    for si, (L, n, z) in enumerate(((ML, 420, 98), (OL, 560, 72))):
        im = Image.new('RGBA', (S, S), (62, 88, 30, 0)); d = ImageDraw.Draw(im); C = np.array([S / 2, S * .98]); tw = []
        for k in range(9): a = (k - 4) * .21 + rs.normal(0, .06); L_ = S * rs.uniform(.62, .9) * (1 - .035 * abs(k - 4) ** 1.4); e = C + np.array([math.sin(a), -math.cos(a)]) * L_; d.line([tuple(C), tuple((C + e) / 2 + rs.normal(0, 14, 2)), tuple(e)], fill=(84, 66, 44, 255), width=6); tw.append(e)
        items = []
        for k in range(n): e = tw[k % 9]; t = rs.uniform(.30, 1.02); p = C + (e - C) * t + rs.normal(0, S * .062, 2); items.append((p, t))
        for k, (p, t) in enumerate(items):
            f = L[rs.integers(len(L))]; s = int(z * rs.uniform(.7, 1.1)); g = f.resize((s, int(s * f.height / f.width)), Image.LANCZOS); v = p - C; ang = -math.degrees(math.atan2(v[0], -v[1])) + rs.normal(0, 34); g = g.rotate(ang, expand=True, resample=Image.BICUBIC); q = .58 + .42 * k / n; a = np.asarray(g).astype(float); a[..., :3] *= q * rs.uniform(.86, 1.08) * np.array([.86, .93, .72]); g = Image.fromarray(a.clip(0, 255).astype(np.uint8)); im.alpha_composite(g, (int(np.clip(p[0] - g.width / 2, 0, S - g.width)), int(np.clip(p[1] - g.height / 2, 0, S - g.height))))
        sheet.paste(im, (si * S, 0))
    def bleed(im):                                        # push leaf colour into empty texels so edges never go dark
        a = np.asarray(im).astype(np.float32); al = a[..., 3:] / 255; acc, w = a[..., :3] * al, al.copy()
        for k in (2, 5, 12, 30, 80): b = np.dstack([np.asarray(Image.fromarray((acc[..., c] * 1).clip(0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(k))) for c in range(3)]).astype(np.float32); bw = np.asarray(Image.fromarray((w[..., 0] * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(k))).astype(np.float32)[..., None] / 255; m = w < .5; acc = np.where(m & (bw > .01), b / np.maximum(bw, .01), acc); w = np.where(m & (bw > .01), 1, w)
        a[..., :3] = np.where(al > .5, a[..., :3], acc / np.maximum(w, 1e-3)); return Image.fromarray(a.clip(0, 255).astype(np.uint8))
    bleed(sheet).resize((1024, 512), Image.LANCZOS).save(f'{OUT}/leaves.webp', quality=86, method=5, exact=True)
    im = Image.new('RGBA', (S, S), (30, 52, 26, 0)); d = ImageDraw.Draw(im)                       # needles
    def tw(p, a, L, w, dep):
        e = (p[0] + math.sin(a) * L, p[1] - math.cos(a) * L); d.line([p, e], fill=(74, 58, 40, 255), width=w); n = int(L / 5)
        for k in range(n):
            t = k / n; q = (p[0] + (e[0] - p[0]) * t, p[1] + (e[1] - p[1]) * t)
            for sg in (-1, 1): b = a + sg * rs.uniform(.65, 1.15); l = rs.uniform(26, 42) * (1 - t * .35); c = rs.uniform(.65, 1.2); d.line([q, (q[0] + math.sin(b) * l, q[1] - math.cos(b) * l)], fill=(int(38 * c), int(72 * c), int(34 * c), 255), width=5)
        if dep:
            for k in range(8):
                t = .14 + k * .105
                for sg in (-1, 1): tw((p[0] + (e[0] - p[0]) * t, p[1] + (e[1] - p[1]) * t), a + sg * rs.uniform(.75, 1.0), L * (.56 - t * .36), 5, 0)
    tw((S / 2, S), 0, S * .95, 9, 1); bleed(im).resize((512, 512), Image.LANCZOS).save(f'{OUT}/needles.webp', quality=86, method=5, exact=True)
if __name__ == '__main__':
    with Pool(4) as p:
        res = p.map_async(make, ['maple', 'tall', 'wide', 'small', 'fir', 'arbor', 'bush'], 1); lc = p.apply_async(leafcards); lc.get(); res = res.get()
    blob = bytearray(); meta = {}
    for name, lods, info in res:
        L = []
        for l in lods:
            e = dict(n=l['n'], ni=l['ni'], grp=l['grp'])
            for k in ('p', 'nn', 'uv', 'sw', 'i'): blob += b'\0' * (-len(blob) % 4); e['o_' + k] = len(blob); blob += l[k]
            L.append(e)
        meta[name] = dict(lod=L, **info); print(name, [(e['n'], e['ni'] // 3, e['grp']) for e in L], {k: round(v, 2) for k, v in info.items()})
    open(OUT + '/trees.bin', 'wb').write(blob); json.dump(meta, open(OUT + '/trees.json', 'w'), separators=(',', ':')); print(len(blob))
