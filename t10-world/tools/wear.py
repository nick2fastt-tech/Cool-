"""More clothes for women: garments of the MakeHuman community packs (CC0 / CC BY, see CREDITS.md) and skirts made here from numbers.
Every garment gets a lining wherever it would leave a gap, so nobody is ever without clothes under it.
usage: wear.py <mh download folder> <folder with humans.bin + humans.json that has the feet> <out folder>      ONLY=name,name  for a quick try"""
import sys, os, re, glob, json, numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); MH_, SRC, OUT_ = sys.argv[1:4]; ONLY = [x for x in os.environ.get('ONLY', '').split(',') if x]
import tempfile; sys.argv = [sys.argv[0], MH_, tempfile.mkdtemp()]
code = open(HERE + '/build_humans.py').read().split("SYS, PK = MH")[0].replace('import bpy\n', '').replace('from mathutils.bvhtree import BVHTree\n', '').replace('from mathutils import Vector\n', '')
exec(compile(code, 'build_humans.py', 'exec'))
UP = sk['f']['_up']; blob = bytearray(open(SRC + '/humans.bin', 'rb').read()); meta = json.load(open(SRC + '/humans.json')); PK = MH_ + '/pk/'
OLD = [n for n in meta['parts'] if meta['parts'][n].get('new')]; assert not OLD, 'this file already has them: ' + str(OLD[:3])
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); BI = {n: i for i, n in enumerate(BONES)}; F_ = RB['f']; Jf = {n: head_of(n, F_) for n in BONES}; BT, _ = tris(bodyF)
def vnorm(V, T):
    n = np.zeros_like(V); a = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3): np.add.at(n, T[:, k], a)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
BNf = vnorm(F_, BT)
def hits(V, T, O, D, far):
    """does a ray from every O along D meet a triangle before far?"""
    out = np.zeros(len(O), bool); lo, hi = V[T].min(1), V[T].max(1); A, E1, E2 = V[T[:, 0]], V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]; order = np.lexsort((O[:, 0] > 0, np.round(O[:, 1] * 2)))
    for c in range(0, len(O), 48):
        i = order[c:c + 48]; e = O[i] + D[i] * far; a, b = np.minimum(O[i], e).min(0) - .01, np.maximum(O[i], e).max(0) + .01; t = np.flatnonzero(np.all((lo <= b) & (hi >= a), 1))
        if not len(t): continue
        d = D[i][:, None]; p = np.cross(d, E2[t][None]); det = (E1[t][None] * p).sum(-1); ok = np.abs(det) > 1e-9; inv = np.where(ok, 1 / np.where(ok, det, 1), 0); s = O[i][:, None] - A[t][None]; u = (s * p).sum(-1) * inv; q = np.cross(s, E1[t][None]); v = (d * q).sum(-1) * inv; w = (E2[t][None] * q).sum(-1) * inv
        out[i] = np.any(ok & (u > -.01) & (v > -.01) & (u + v < 1.01) & (w > 0) & (w < far), 1)
    return out
def covered(V, T, ids):
    r = hits(V, T, F_[ids] - BNf[ids] * .06, BNf[ids], .8); m = ~r; r[m] = hits(V, T, F_[ids][m] + BNf[ids][m] * .02, -BNf[ids][m], .18); return r
nb = {}
for f, _ in bodyF:
    for a in f: nb.setdefault(a, set()).update(f)
dome = np.array([BONES[i] for i in SWt.argmax(1)]); keep = set(map(tuple, [f for f, _ in skinF])); TOR = [f for f, _ in bodyF if tuple(f) not in keep]     # the part of the body that has no skin in the game
W0 = Jf['pelvis'][1] + 1.02                                     # how high trousers go
print('waist', W0.round(2), 'hip joint', Jf['thigh_l'].round(2), 'knee', Jf['calf_l'].round(2), 'ankle', Jf['foot_l'].round(2))
def lining(V, T, slot):
    """faces of the body that this garment should cover and does not"""
    y = F_[:, 1]; reg = [f for f in TOR if (slot == 'full' or slot == 'top' and max(y[f]) > W0 - .35 or slot == 'bottom' and min(y[f]) < W0 - .05)]; ids = np.array(sorted({i for f in reg for i in f}))
    if not len(ids): return []
    c = dict(zip(ids, covered(V, T, ids))); bad = {i for i in ids if not c[i]}; bad |= {j for i in bad for j in nb[i]}; return [f for f in reg if any(i in bad for i in f)]
def masks(e, hide, und): e['hide'] = put(np.packbits(hide[UP], bitorder='little'))[0]; e['under'] = put(np.packbits(und[UP], bitorder='little'))[0]
LAY = {}
def finish(name, posf, T, F, w, slot, cap, lod=(1, .4, .15, .06), spot=None, lin=None):
    """garment + lining -> one part of the file"""
    P, _ = tris(F); q = posf(F_); n0 = len(w); L = lin if lin is not None else lining(q, P, slot) if slot in ('top', 'bottom', 'full') else []
    if L:
        ids = sorted({i for f in L for i in f}); at = {i: k + n0 for k, i in enumerate(ids)}; ids = np.array(ids); uvk = len(T); T = np.vstack([T, [spot or (.5, .5)]]); F = F + [([at[i] for i in f], [uvk] * len(f)) for f in L]; w = np.vstack([w, SWt[ids]]); g = posf
        def posf(V, g=g, ids=ids): N = vnorm(V, BT); return np.vstack([g(V), V[ids] + N[ids] * .015])
    e = add_part(name, 'f', posf, T, F, w, name, lod=lod, cap=cap or None, extra=dict(slot=slot, new=1)); e.update(dict(lin=int((e['_up'] < n0).sum())) if L else {}); e.pop('_up'); e.pop('_p0'); P, _ = tris(F); q = posf(F_)
    if slot == 'skirt': hem = q[:n0, 1].min(); leg = np.isin(dome, ['thigh_l', 'thigh_r', 'calf_l', 'calf_r']); cov = leg & (F_[:, 1] > hem + .55); er = leg & (F_[:, 1] > hem + .95)
    else:
        cov = np.zeros(len(V0), bool); cov[UP] = covered(q, P, UP); er = cov.copy()
        for i in UP: er[i] = cov[i] and all(cov[j] or j not in SKV for j in nb.get(i, ()))
    masks(e, er, cov); LAY[name] = len(L); print(f"{name:11s} {slot:7s} points {e['np']:5d} triangles {[l[1] // 3 for l in e['lod']]} lining {len(L):4d}  y {q[:n0, 1].min():.2f}..{q[:n0, 1].max():.2f}  hides {int(er[UP].sum())}"); return e
SKV = set(UP.tolist())
# ---------------------------------------------------------------- pictures
os.makedirs(OUT_ + '/tex', exist_ok=True); SZ = 1024
def uvm(T, F, grow=5):
    im = Image.new('L', (SZ, SZ)); d = ImageDraw.Draw(im); S = T.copy(); S -= np.floor(S.min(0) + .05)
    for _, t in F: d.polygon([(S[i][0] * SZ, (1 - S[i][1]) * SZ) for i in t], fill=255)
    a = np.asarray(im) > 0
    for _ in range(grow): a = a | np.roll(a, 1, 0) | np.roll(a, -1, 0) | np.roll(a, 1, 1) | np.roll(a, -1, 1)
    return a
def shine(T, F, val, blur):
    """a number per face, drawn into the picture of the garment"""
    im = Image.new('L', (SZ, SZ), 128); d = ImageDraw.Draw(im); X = T.copy(); X -= np.floor(X.min(0) + .05)
    for (_, t), v in zip(F, val): d.polygon([(X[i][0] * SZ, (1 - X[i][1]) * SZ) for i in t], fill=int(np.clip(128 + v * 127, 0, 255)), outline=int(np.clip(128 + v * 127, 0, 255)))
    from PIL import ImageFilter; return np.asarray(im.filter(ImageFilter.GaussianBlur(blur))).astype(float) / 127 - 1.008
def folds(q, F):
    """valleys are darker, ridges a little lighter"""
    P, _ = tris(F); n = vnorm(q, P); s_, c_ = np.zeros_like(q), np.zeros(len(q)); E = np.vstack([P[:, [0, 1]], P[:, [1, 2]], P[:, [2, 0]]])
    for a, b in ((0, 1), (1, 0)): np.add.at(s_, E[:, a], q[E[:, b]]); np.add.at(c_, E[:, a], 1)
    d = s_ / np.maximum(c_, 1)[:, None] - q; e = np.linalg.norm(q[E[:, 0]] - q[E[:, 1]], axis=1).mean(); k = np.clip((d * n).sum(1) / e * 4.2, -1, 1); return np.array([-k[f].mean() for f, _ in F])
def denim(T, F, q):
    P, _ = tris(F); n = vnorm(q, P); rs = np.random.default_rng(4); v, u = np.mgrid[0:SZ, 0:SZ]; ky, hy = Jf['calf_l'][1], Jf['thigh_l'][1]
    c = np.array([q[f].mean(0) for f, _ in F]); z = np.array([n[f].mean(0) for f, _ in F]); f = np.clip(z[:, 2], 0, 1) * sm(ky - 1.6, ky + .6, c[:, 1]) * sm(hy + .4, hy - 1.2, c[:, 1]) + .55 * np.clip(-z[:, 2], 0, 1) * np.exp(-((c[:, 1] - hy + .3) / .8) ** 2) - .35 * np.exp(-((np.abs(c[:, 0]) - .25) / .3) ** 2)
    g = shine(T, F, np.clip(f, -1, 1) * .8, 17); t = ((u + v) % 5 < 2) * 9. - 4 + rs.normal(0, 7, (SZ, SZ)); lo = np.asarray(Image.fromarray(rs.normal(128, 60, (128, 128)).clip(0, 255).astype(np.uint8)).resize((SZ, SZ), Image.BICUBIC)).astype(float) / 128 - 1
    l = 1 + .85 * g + .10 * lo; return np.clip(np.stack([58 * l ** 1.5 + t, 82 * l ** 1.25 + t, 124 * l + t * 1.1], -1), 0, 255)
def picture(name, folder, T, F, tint, gain, lin, q=None):
    p = None; nm = None
    for l in open(glob.glob(folder + '/*.mhmat')[0], errors='ignore'):
        a = l.split(None, 1)
        if a and a[0] == 'diffuseTexture': p = folder + '/' + os.path.basename(a[1].strip())
        if a and a[0] == 'normalmapTexture': nm = folder + '/' + os.path.basename(a[1].strip())
    if not p or not os.path.exists(p): p = sorted([x for x in glob.glob(folder + '/*.png') + glob.glob(folder + '/*.jpg') if not re.search('nrm|norm|spec|metal|bump|setup', x, re.I)], key=os.path.getsize)[-1]
    im = Image.open(p).convert('RGBA').resize((SZ, SZ), Image.LANCZOS); a = np.asarray(im).astype(float); rgb = a[..., :3]; m = uvm(T, F); ok = m & (a[..., 3] > 128); ok = ok if ok.sum() > 2000 else m; mean = rgb[ok].mean(0)
    if name in ('bootcut', 'straight'): rgb = denim(T, F, q); gain = 1 if name == 'straight' else .62
    if tint: l = rgb @ [.3, .59, .11]; hi = np.percentile(l[ok], 80); rgb = np.repeat(np.clip(l / hi * tint, 0, 255)[..., None], 3, 2); mean = rgb[ok].mean(0)
    else: rgb = np.clip(rgb * gain, 0, 255); mean = rgb[ok].mean(0)
    rgb = rgb * (1 + .34 * shine(T, F, folds(q, F), 9))[..., None]; rgb = np.where(ok[..., None], rgb, mean); rgb = np.clip(rgb, 0, 255)
    fr = m[::1].reshape(32, 32, 32, 32).any((1, 3)); g = np.pad(fr, 1, constant_values=True); free = [(j, i) for j in range(32) for i in range(32) if not g[j:j + 3, i:i + 3].any()] or [(j, i) for j in range(32) for i in range(32) if not fr[j, i]] or [(31, 31)]; j, i = free[-1]
    rgb[max(0, j * 32 - 16):j * 32 + 48, max(0, i * 32 - 16):i * 32 + 48] = lin; Image.fromarray(rgb.astype(np.uint8)).save(f'{OUT_}/tex/{name}.webp', quality=82, method=5)
    if nm and os.path.exists(nm): Image.open(nm).convert('RGB').resize((SZ, SZ), Image.LANCZOS).save(f'{OUT_}/tex/{name}_n.webp', quality=80, method=5); NM.append(name)
    return ((i * 32 + 16) / SZ, 1 - (j * 32 + 16) / SZ)
NM = []
CLO = {  # folder, slot, most triangles, tint (brightness of the neutral version, 0: its own colours), gain, colour of the lining
 'cardigan': ('shirts02/clothes/mindfront_cardigan_long_open_front', 'over', 0, 214, 1, 40), 'nordic': ('shirts02/clothes/mindfront_lusekofta', 'top', 0, 236, 1, 60), 'knit': ('shirts02/clothes/mindfront_knitted_sweater_01', 'top', 0, 226, 1, 200),
 'lace': ('shirts02/clothes/punkduck_lace_up_blouse', 'top', 3600, 230, 1, 225), 'flannel': ('shirts02/clothes/elvs_male_shirt_untucked_bd1', 'top', 5200, 214, 1, 225), 'boho': ('shirts02/clothes/elvs_male_boho_top1', 'top', 0, 0, 1.25, 30),
 'ruffle': ('shirts03/clothes/elvs_ruffle_sleeve_peasant_blouse_1', 'top', 0, 0, 1.9, 30), 'tunic': ('shirts03/clothes/drednicolson_asymmetric_tunic_and_sash', 'top', 0, 0, 1.05, 38), 'fisher': ('shirts01/clothes/toigo_fisherman_sweater', 'top', 5200, 222, 1, 200),
 'harem': ('pants01/clothes/toigo_harem_pants', 'bottom', 5000, 0, 1.25, 30), 'bootcut': ('pants02/clothes/elvs_jeans_bootcut', 'bottom', 4600, 0, 1.55, 30), 'straight': ('pants02/clothes/elvs_jeans_straight_leg', 'bottom', 4600, 0, 1.9, 30), 'patch': ('pants02/clothes/mindfront_female_trousers_1', 'bottom', 0, 0, 1.05, 40),
 'skirtsuit': ('suits01/clothes/toigo_female_suit', 'full', 8000, 205, 1, 30), 'pantsuit': ('suits01/clothes/toigo_female_suit_2', 'full', 8000, 205, 1, 30), 'flats': ('shoes01/clothes/toigo_ballet_flats', 'shoes', 3000, 215, 1, 30), 'ankleboots': ('shoes01/clothes/toigo_ankle_boots_female', 'shoes', 3600, 210, 1, 30)}
for n, (folder, slot, cap, tint, gain, lc) in CLO.items():
    if ONLY and n not in ONLY: continue
    c = read_clo(PK + folder); F = c['F']; T = c['T']
    if n == 'skirtsuit': F = [(f, t) for f, t in F if not (T[t][:, 0].mean() > .70 and .02 < T[t][:, 1].mean() < .70)]                    # no brooch
    spot = picture(n, PK + folder, T, F, tint, gain, lc, fit(c, F_)); off = {'cardigan': .10, 'flannel': .04, 'nordic': .03, 'knit': .03, 'tunic': .02, 'boho': .03}.get(n, .0); cp, _ = tris(F)
    def pf(V, c=c, off=off, cp=cp): q = fit(c, V); return q + vnorm(q, cp) * off if off else q
    finish(n, pf, T, F, skin_of(c), slot, cap, spot=spot)
# ---------------------------------------------------------------- skirts: rings around hips and legs, with folds
def support(P, c, A): D = np.stack([np.cos(A), np.sin(A)], 1); return ((P - c) @ D.T).max(0)
def smooth(h, k=7): f = np.fft.rfft(h); f[k:] = 0; return np.fft.irfft(f, len(h))
TOPB = [i for i in range(len(V0)) if i in nb and dome[i] in ('pelvis', 'spine_01', 'spine_02', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r')]; TOPB = np.array(TOPB)
def skirt(name, hem, flare, M, K, fold, sharp, amp, tight=0.):
    """hem: metres above the knee joint (minus: below), flare: how much wider at the hem (dm)"""
    A = np.arange(M) / M * 2 * np.pi
    def pos(V):
        ky = head_of('calf_l', V)[1]; w = W0 + (head_of('pelvis', V)[1] - Jf['pelvis'][1]); hp = head_of('thigh_l', V)[1] - .15; lo = ky + hem * 10; B = V[TOPB]; y = np.concatenate([np.linspace(w, hp, 5), np.linspace(hp, lo, K - 4)[1:]]); c = np.array([0, B[np.abs(B[:, 1] - hp) < .6][:, 2].mean()]); R, last = [], None
        for k, yy in enumerate(y):
            s = B[np.abs(B[:, 1] - yy) < (.16 if yy > hp - .5 else .5)][:, [0, 2]]; h = smooth(support(s, c, A)) + .07; t = np.clip((hp - yy) / (hp - lo), 0, 1)
            if k > 4: h = np.maximum(h, HP + flare * t ** 1.15 - tight * t)
            if k == 4: HP = h.copy()
            last = h; d1 = (np.roll(h, -1) - np.roll(h, 1)) / (2 * 2 * np.pi / M); x = h * np.cos(A) - d1 * np.sin(A); z = h * np.sin(A) + d1 * np.cos(A); u = sm(.04, 1., np.clip((w - yy) / (w - lo), 0, 1)) * amp
            f = np.sin(fold * A + 1.3 * np.sin(2 * A)) * .6 + np.sin((fold * 1.6 // 1) * A + 2.) * .4 if not sharp else np.abs(((fold * A / (2 * np.pi)) % 1) * 2 - 1) * 2 - 1
            r = np.hypot(x, z); g = 1 + f * u / np.maximum(r, .1); R.append(np.stack([x * g, np.full(M, yy) + (.05 * np.cos(2 * A + .6) if k == len(y) - 1 and not sharp else 0), z * g + c[1]], 1))
        return np.vstack(R)
    q = pos(F_); N = len(q); rows = N // M; F = []; T = np.array([[j / M, 1 - .94 * k / (rows - 1)] for k in range(rows) for j in range(M + 1)])
    for k in range(rows - 1):
        for j in range(M): a, b = k * M + j, k * M + (j + 1) % M; F.append(([a, b, b + M, a + M], [k * (M + 1) + j, k * (M + 1) + j + 1, (k + 1) * (M + 1) + j + 1, (k + 1) * (M + 1) + j]))
    x, y = q[:, 0], q[:, 1]; hy, ky = Jf['thigh_l'][1], Jf['calf_l'][1]; wl = sm(-.95, .95, x); th = .98 * sm(hy + .75, hy - 1.25, y); ca = .52 * sm(ky + .3, ky - 2.6, y); w = np.zeros((N, len(BONES))); w[:, BI['pelvis']] = 1 - th
    for s, k in (('_l', wl), ('_r', 1 - wl)): w[:, BI['thigh' + s]] = th * (1 - ca) * k; w[:, BI['calf' + s]] = th * ca * k
    w[:, BI['spine_01']] = w[:, BI['pelvis']] * sm(W0 - .7, W0, y) * .6; w[:, BI['pelvis']] -= w[:, BI['spine_01']]
    lim = ky + .45; L = [f for f in TOR if max(F_[f][:, 1]) < W0 + .05 and min(F_[f][:, 1]) > lim - .4]; L += [f for f, _ in bodyF if tuple(f) in keep and all(np.isin(dome[f], ['thigh_l', 'thigh_r'])) and min(F_[f][:, 1]) > lim]
    # the cloth: soft light and shade along the folds, a waistband, a hem
    v, u = np.mgrid[0:SZ, 0:SZ] / SZ; a = u * 2 * np.pi; t = np.clip(v / .94, 0, 1); f = np.sin(fold * a + 1.3 * np.sin(2 * a)) * .6 + np.sin((fold * 1.6 // 1) * a + 2.) * .4 if not sharp else np.abs(((fold * a / (2 * np.pi)) % 1) * 2 - 1) * 2 - 1
    rs = np.random.default_rng(len(name)); im = 212 + 26 * f * sm(.02, .9, t) * (1 if not sharp else .8) + rs.normal(0, 3.2, (SZ, SZ)) + 4 * np.sin(v * SZ * 1.9) + 3 * np.sin(u * SZ * 1.7)
    if sharp: im -= 46 * np.exp(-((((fold * u) % 1) - .02) / .035) ** 2) * sm(.03, .10, t)
    im = np.where(t < .035, 196 + rs.normal(0, 4, (SZ, SZ)) + 10 * np.sin(t / .035 * np.pi), im); im -= 40 * np.exp(-((t - .038) / .004) ** 2) + 26 * np.exp(-((t - .965) / .0035) ** 2) * (np.sin(u * SZ * .8) > -.3); im[int(.955 * SZ):] = 26
    if not ONLY or name in ONLY: Image.fromarray(np.repeat(np.clip(im, 0, 255)[..., None], 3, 2).astype(np.uint8)).save(f'{OUT_}/tex/{name}.webp', quality=82, method=5); finish(name, pos, T, F, w, 'skirt', 0, lod=(1, .5, .2, .08), spot=(.5, .02), lin=L)
skirt('maxi', -.335, 1.15, 72, 14, 9, False, .20); skirt('midi', -.115, 1.35, 108, 10, 27, True, .085); skirt('pencil', -.05, .10, 40, 11, 5, False, .012, tight=.0)
# ---------------------------------------------------------------- out
new = [n for n in list(CLO) + ['maxi', 'midi', 'pencil'] if not ONLY or n in ONLY]; meta['layers'] += new; meta['files'] = sorted(set(meta['files']) | set(new) | {n + '_n' for n in NM}); meta['nm'] += NM
for e in meta['parts'].values(): e.pop('new', None)
open(OUT_ + '/humans.bin', 'wb').write(blob); json.dump(meta, open(OUT_ + '/humans.json', 'w'), separators=(',', ':')); print('file %.1f MB, layers %d' % (len(blob) / 1e6, len(meta['layers'])))
