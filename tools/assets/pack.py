"""Build the runtime character data: one shared topology, 8 presets, brand-free, no unclothed geometry.

usage: python pack.py <makehuman data> <asset packs dir> <garments dir> <out dir>
Writes raw/<name>.npy-style blobs + raw/meta.json, which pack_lods.mjs turns into the shipped files.
"""
import sys, os, json, glob, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
import bpy  # noqa: F401  (makes mathutils importable)
from mathutils.bvhtree import BVHTree
from mathutils import Vector
import mh
from people import PRESETS
from atlas import RECTS, ATLAS, SKIN_SRC

data, packs, gdir, out = sys.argv[1:5]
os.makedirs(f'{out}/raw', exist_ok=True); os.makedirs(f'{out}/tex', exist_ok=True)
B = mh.Base(data); ID = mh.BONE_ID
bodies = [B.morph(p['mix']) * mh.S for p in PRESETS]
joints = np.array([B.joints(v / mh.S) * mh.S for v in bodies])
G = {k: np.load(f'{gdir}/{k}.npz') for k in ('shorts', 'tee', 'tank', 'trim')}
NP = len(PRESETS)


def vnormals(P, F):
    n = np.zeros_like(P); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    for i in range(3): np.add.at(n, F[:, i], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

def to_rect(name, u, v):
    x, y, w, h = RECTS[name]; pad = 3
    return np.stack([(x + pad + np.clip(u, 0, 1) * (w - 2 * pad)) / ATLAS, (y + pad + np.clip(v, 0, 1) * (h - 2 * pad)) / ATLAS], -1)

parts = []   # name, mat, pos[NP], nrm[NP], uv, weights, faces
def add(name, mat, P, W, F, cuv, N=None):
    """cuv: per-corner atlas uv (nf,3,2). Splits vertices on uv seams, keeps smooth normals."""
    P = np.asarray(P, float); N = np.array([vnormals(p, F) for p in P]) if N is None else N
    key = np.concatenate([F.reshape(-1, 1), np.round(cuv.reshape(-1, 2) * 8192)], 1).astype(np.int64)
    u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    src = u[:, 0]; f = inv.reshape(-1, 3)
    good = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    parts.append(dict(name=name, mat=mat, P=P[:, src], N=N[:, src], uv=cuv.reshape(-1, 2)[first], W=W[src], F=f[good]))
    print(f'{name:9s} {len(src):6d} verts {good.sum():6d} tris')


# ---------------------------------------------------------------- body: drop everything clothes always cover
bm = np.nonzero(B.fg == 'body')[0]; quads = B.f[bm]; quv = B.vt[B.fuv[bm]]
def covered(kind, i):
    g = G[kind]; t = BVHTree.FromPolygons(g[f'{kind}_P'][i].astype(float).tolist(), g[f'{kind}_F'].tolist())
    v = bodies[i]; tri = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]]); n = vnormals(v, tri)
    hit = np.zeros(len(v), bool)
    for k in np.unique(quads):
        r = t.ray_cast(Vector(v[k] - n[k] * .004), Vector(n[k]), .16); hit[k] = r[0] is not None
    return hit
def erode(h, it):
    for _ in range(it):
        q = h[quads].all(1); bad = np.zeros(len(h), bool); bad[quads[~q].ravel()] = True; h = h & ~bad
    return h
cov = {k: erode(covered(k, 0) & covered(k, 5) & covered(k, 2), 2 if k != 'shorts' else 3) for k in ('tee', 'tank', 'shorts')}
c = bodies[0][quads].mean(1); wq = B.W[quads].mean(1)
foot = wq[:, [ID[b + s] for b in ('foot', 'toe') for s in 'LR']].sum(1) > .55
inside = {k: cov[k][quads].all(1) for k in cov}
always = foot | inside['shorts'] | (inside['tee'] & inside['tank'])
tee_only = inside['tee'] & ~always
print('body quads', len(quads), 'never shipped', always.sum(), 'hidden by tee', tee_only.sum())

iy = 1 - quv[..., 1]; ix = quv[..., 0]
rect_of = np.full(len(quads), -1); order = ['face', 'hands', 'arms', 'shins']
for r, nme in enumerate(order):
    x0, y0, x1, y1 = SKIN_SRC[nme]; ok = ((ix >= x0) & (ix <= x1) & (iy >= y0) & (iy <= y1)).all(1); rect_of[(rect_of < 0) & ok] = r
print('visible quads outside every skin rect:', ((rect_of < 0) & ~always).sum())
keep = ~always & (rect_of >= 0)
cu = np.zeros(quv.shape)
for r, nme in enumerate(order):
    x0, y0, x1, y1 = SKIN_SRC[nme]; m = rect_of == r
    cu[m] = to_rect(nme, (ix[m] - x0) / (x1 - x0), (iy[m] - y0) / (y1 - y0))
alltri = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]]); bodyN = np.array([vnormals(v, alltri) for v in bodies])
for nme, m in (('body', keep & ~tee_only), ('shoulder', keep & tee_only)):
    F = np.concatenate([quads[m][:, [0, 1, 2]], quads[m][:, [0, 2, 3]]]); U = np.concatenate([cu[m][:, [0, 1, 2]], cu[m][:, [0, 2, 3]]])
    add(nme, 0, bodies, B.W, F, U, bodyN)

# ---------------------------------------------------------------- eyes
e = mh.Proxy(f'{data}/eyes/low-poly/low-poly.mhclo')
W = np.zeros((len(e.v), len(ID))); W[:, ID['head']] = 1
add('eyes', 1, [e.fit(v) for v in bodies], W, e.f, to_rect('eye', e.vt[e.fu][..., 0], 1 - e.vt[e.fu][..., 1]))

# ---------------------------------------------------------------- garments: cylindrical uvs from preset 0
def cyl(P, F, ax, az, flip=False):
    """angle around a vertical-ish axis -> u in 0..1 with the seam at the back; per corner, seam-safe"""
    a = np.arctan2(P[:, 0] - ax, P[:, 2] - az) / (2 * np.pi) + .5; u = a[F]
    span = u.max(1) - u.min(1); fix = span > .5; u[fix] = np.where(u[fix] < .5, u[fix] + 1, u[fix]); return u
def limb_uv(P, F, a, b, up=(0, 0, 1)):
    d = (b - a) / np.linalg.norm(b - a); f = np.array(up, float); f -= d * f.dot(d); f /= np.linalg.norm(f); s = np.cross(d, f)
    q = P - a; t = q @ d; an = np.arctan2(q @ s, q @ f) / (2 * np.pi) + .5; u = an[F]
    fix = u.max(1) - u.min(1) > .5; u[fix] = np.where(u[fix] < .5, u[fix] + 1, u[fix]); return u, t[F]
J0 = joints[0]
for kind in ('tee', 'tank'):
    g = G[kind]; P, W, F = g[f'{kind}_P'].astype(float), g[f'{kind}_W'], g[f'{kind}_F']; p = P[0]
    arm = W[:, [ID[b + s] for b in ('uarm', 'larm') for s in 'LR']].sum(1); sleeve = (arm[F].mean(1) > .55) if kind == 'tee' else np.zeros(len(F), bool)
    z = np.median(p[arm < .2, 2]); ys = p[np.unique(F), 1]; y0, y1 = ys.min(), ys.max(); u = cyl(p, F, 0, z); v = (y1 - p[:, 1][F]) / (y1 - y0)
    U = to_rect('top', u * .98 + .005, v)
    if sleeve.any():
        for s, sg in (('L', 1), ('R', -1)):
            m = sleeve & (p[F].mean(1)[:, 0] * sg > 0); us, t = limb_uv(p, F[m], J0[ID['uarm' + s]], J0[ID['larm' + s]]); L = np.linalg.norm(J0[ID['larm' + s]] - J0[ID['uarm' + s]])
            U[m] = to_rect('sleeve', us * .98 + .005, t / (L * .72) + .08)
    if kind == 'tee':   # settle the shoulder caps onto the deltoid so lowered arms do not look padded
        P = P.copy()
        for i, v in enumerate(bodies):
            t = BVHTree.FromPolygons(v.tolist(), quads.tolist())
            for s in 'LR':
                j = joints[i][ID['uarm' + s]]; dj = np.linalg.norm(P[i] - j, axis=1); k = np.clip((.17 - dj) / .06, 0, 1) * np.clip((P[i][:, 1] - j[1] + .05) / .05, 0, 1)
                for q in np.nonzero(k > 0)[0]:
                    n = t.find_nearest(Vector(P[i][q])); o = P[i][q] - np.array(n[0]); r = np.linalg.norm(o)
                    if r > .009: P[i][q] -= o * (1 - .009 / r) * k[q]
    add(kind, 2, P, W, F, U)
g = G['shorts']; P, W, F = g['shorts_P'].astype(float), g['shorts_W'], g['shorts_F']; p = P[0]; U = np.zeros((len(F), 3, 2)); y0, y1 = p[:, 1].min(), p[:, 1].max()
for s, sg in (('L', 1), ('R', -1)):
    m = p[F].mean(1)[:, 0] * sg > 0; a = np.arctan2((p[:, 0] - J0[ID['uleg' + s]][0]) * sg, p[:, 2]) / (2 * np.pi) + .5; u = a[F[m]]
    fix = u.max(1) - u.min(1) > .5; u[fix] = np.where(u[fix] < .5, u[fix] + 1, u[fix])
    U[m] = to_rect('shorts', u * .98 + .005, (y1 - p[:, 1][F[m]]) / (y1 - y0))
add('shorts', 3, P, W, F, U)
g = G['trim']
def trim(nme, keys, rect, a, b):
    Ps, Ws, Fs, Us, off = [], [], [], [], 0
    for s in keys:
        P, W, F = g[f'{nme}{s}_P'].astype(float), g[f'{nme}{s}_W'], g[f'{nme}{s}_F']
        if s: u, t = limb_uv(P[0], F, J0[ID[a + s]], J0[ID[b + s]]); 
        else: u, t = cyl(P[0], F, 0, np.median(P[0][:, 2])), P[0][:, 1][F]
        t = (t - t.min()) / (t.max() - t.min()); Us.append(to_rect(rect, u * .98 + .005, t)); Ps.append(P); Ws.append(W); Fs.append(F + off); off += P.shape[1]
    add(nme, 4, np.concatenate(Ps, 1), np.concatenate(Ws), np.concatenate(Fs), np.concatenate(Us))
trim('sock', 'LR', 'sock', 'lleg', 'foot'); trim('knee', 'LR', 'knee', 'uleg', 'lleg'); trim('band', 'LR', 'band', 'larm', 'hand'); trim('sleeve', 'LR', 'armsleeve', 'uarm', 'larm'); trim('headband', ('',), 'headband', '', '')

# ---------------------------------------------------------------- shoes: geometry only, the stock texture is never used
s = mh.Proxy(f'{packs}/sys/clothes/shoes06/shoes06.mhclo'); uv = s.vt[s.fu]
add('shoes', 5, [s.fit(v) for v in bodies], s.weights(B.W) / np.maximum(s.weights(B.W).sum(1, keepdims=True), 1e-9), s.f, to_rect('shoe', uv[..., 0], 1 - uv[..., 1]))

# ---------------------------------------------------------------- merge everything into one vertex buffer
P = np.concatenate([p['P'] for p in parts], 1); N = np.concatenate([p['N'] for p in parts], 1); UV = np.concatenate([p['uv'] for p in parts]); W = np.concatenate([p['W'] for p in parts]); M = np.concatenate([np.full(len(p['uv']), p['mat']) for p in parts])
top4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, top4, 1); w4 /= w4.sum(1, keepdims=True); q = np.floor(w4 * 255 + .5).astype(int); q[:, 0] += 255 - q.sum(1)
meta = dict(bones=mh.BONE_NAMES, parents=[mh.BONE_NAMES.index(b[0]) if b[0] else -1 for b in mh.BONES.values()], verts=int(P.shape[1]), presets=[], parts=[], hair=[])
off = 0; idx = []
for p in parts:
    meta['parts'].append(dict(name=p['name'], start=int(sum(len(i) for i in idx)), count=int(p['F'].size), mat=p['mat'])); idx.append((p['F'] + off).ravel()); off += len(p['uv'])
np.concatenate(idx).astype('<u4').tofile(f'{out}/raw/index.bin'); (np.clip(UV, 0, 1) * 65535).round().astype('<u2').tofile(f'{out}/raw/uv.bin')
top4.astype('u1').tofile(f'{out}/raw/skin_i.bin'); q.astype('u1').tofile(f'{out}/raw/skin_w.bin'); M.astype('u1').tofile(f'{out}/raw/mat.bin')

# ---------------------------------------------------------------- hair, rigid to the head bone
HS = f'{packs}/sys/hair'; H1 = f'{packs}/h1/hair'
styles = [('waves', f'{HS}/afro01/afro01.mhclo'), ('crop', f'{HS}/short04/short04.mhclo'), ('side', f'{HS}/short02/short02.mhclo'), ('sweep', f'{HS}/short01/short01.mhclo'), ('fringe', f'{HS}/short03/short03.mhclo'),
          ('ponytail', f'{HS}/ponytail01/ponytail01.mhclo'), ('bob', f'{HS}/bob01/bob01.mhclo'), ('braid', f'{HS}/braid01/braid01.mhclo'), ('bun', f'{H1}/rehmanpolanski_hair_bun_brown/rehmanpolanski_hair_bun_brown.mhclo')]
hv = []; hn = []; huv = []; hl = []; hi = []; hoff = 0; hstart = 0
def add_hair(nme, Ps, Ns, uv, layer, F, tex):
    global hoff, hstart
    hv.append(Ps); hn.append(Ns); huv.append(uv); hl.append(layer); hi.append((F + hoff).ravel()); meta['hair'].append(dict(name=nme, start=hstart, count=int(F.size), tex=tex)); hstart += F.size; hoff += Ps.shape[1]; print(f'hair {nme:9s} {Ps.shape[1]:6d} verts {len(F):6d} tris')
head = joints[:, ID['head']]
for nme, path in styles:
    h = mh.Proxy(path); im = [f for f in glob.glob(os.path.dirname(h.obj) + '/*.png') if 'normal' not in f][0]
    Ps = np.array([h.fit(v) for v in bodies]); Ns = np.array([vnormals(p, h.f) for p in Ps])
    key = np.stack([h.f.ravel(), h.fu.ravel()], 1); u, inv = np.unique(key, axis=0, return_inverse=True); uv = h.vt[u[:, 1]].copy(); uv = uv % 1.00001; uv[:, 1] = 1 - uv[:, 1]
    add_hair(nme, Ps[:, u[:, 0]] - head[:, None], Ns[:, u[:, 0]], uv, np.zeros(len(u)), inv.reshape(-1, 3), nme)
    t = Image.open(im).convert('RGBA').resize((512, 512), Image.LANCZOS); a = np.asarray(t).astype(float); al = a[..., 3:] / 255
    if al.min() > .98: al = np.ones_like(al)
    l = a[..., :3].mean(-1, keepdims=True); m = (l * al).sum() / max(al.sum(), 1); g = np.clip(128 + (l - m) * min(70 / max((np.abs(l - m) * al).sum() / max(al.sum(), 1), 1), 3) * .55, 8, 250)
    # bleed colour under transparent texels so mipmaps do not get dark fringes
    g = np.where(al > .15, g, 110); Image.fromarray(np.concatenate([g, g, g, al * 255], -1).astype('u1'), 'RGBA').save(f'{out}/tex/hair_{nme}.webp', quality=82, method=6)
# original shell hair grown from the scalp: real volume for buzz cuts, fades, curls and afros
hm = B.W[:, ID['head']] > .5; ev = e.fit(bodies[0])[np.unique(e.f)]; ey, ez = ev[:, 1].mean(), ev[:, 2].max()   # natural hairline: forehead, temple, sideburn, ear, nape
def hairline(p): return np.interp(p[:, 2] - ez, [-.21, -.165, -.125, -.112, -.085, -.072, -.05, -.02], [-.078, -.070, -.045, .012, .006, -.012, .035, .064]) + ey
ear = (np.abs(bodies[0][:, 0]) > .0785) & (np.abs(bodies[0][:, 1] - ey + .012) < .04)
mask = np.clip((bodies[0][:, 1] - hairline(bodies[0])) / .012 + .4, 0, 1) * hm * ~ear * (np.arange(len(B.v)) < 13380)
sq = quads[(mask[quads] > .02).all(1)]; su = np.unique(sq); rm = -np.ones(len(B.v), int); rm[su] = range(len(su)); sf = np.concatenate([rm[sq][:, [0, 1, 2]], rm[sq][:, [0, 2, 3]]])
for nme, layers, h_top, h_side, rnd in (('buzz', 4, .0045, .0030, 0), ('curls', 9, .034, .006, .25), ('afro', 13, .075, .062, .75), ('fade', 7, .020, .0025, .1)):
    Ps, Ns, L, F = [], [], [], []
    for k in range(layers):
        x = (k + .35) / layers; row = []
        for i, v in enumerate(bodies):
            p, n = v[su], bodyN[i][su]; c = head[i] + [0, .085, -.005]; rad = p - c; rad /= np.linalg.norm(rad, axis=1, keepdims=True); up = np.clip((p[:, 1] - (c[1] + .02)) / .055, 0, 1); up = up * up * (3 - 2 * up)
            H = (h_side + (h_top - h_side) * up) * np.minimum(mask[su] * 1.6, 1) ** .7; dr = n * (1 - rnd) + rad * rnd; row.append(p + dr / np.linalg.norm(dr, axis=1, keepdims=True) * (H * x)[:, None])
        Ps.append(row); Ns.append([bodyN[i][su] for i in range(NP)]); L.append((.3 + .7 * (k + 1) / layers) * mask[su]); F.append(sf + k * len(su))
    uvs = np.tile(B.uv1[su], (layers, 1)); add_hair(nme, np.concatenate(Ps, 1) - head[:, None], np.concatenate(Ns, 1), uvs, np.concatenate(L), np.concatenate(F), None)
HP, HN = np.concatenate(hv, 1), np.concatenate(hn, 1); meta['hairVerts'] = int(HP.shape[1])
np.concatenate(hi).astype('<u4').tofile(f'{out}/raw/hair_index.bin'); (np.clip(np.concatenate(huv), 0, 1) * 65535).round().astype('<u2').tofile(f'{out}/raw/hair_uv.bin'); (np.concatenate(hl) * 255).astype('u1').tofile(f'{out}/raw/hair_layer.bin')
QS = 32767 / 1.25
for i, p in enumerate(PRESETS):
    qn = lambda n: (n * 127).round().astype('i1')
    (P[i] * QS).round().astype('<i2').tofile(f'{out}/raw/p{i}_pos.bin'); qn(N[i]).tofile(f'{out}/raw/p{i}_nrm.bin'); (HP[i] * QS).round().astype('<i2').tofile(f'{out}/raw/p{i}_hpos.bin'); qn(HN[i]).tofile(f'{out}/raw/p{i}_hnrm.bin')
    sole = P[i][[k for k in range(len(M)) if M[k] == 5]][:, 1].min(); ht = bodies[i][np.unique(quads)][:, 1].max() - sole
    meta['presets'].append(dict(id=p['id'], sex=p['sex'], skin=p['skin'], joints=joints[i].round(5).tolist(), sole=round(float(sole), 5), height=p['height'], scale=round(p['height'] / float(ht), 4))); print(p['id'], 'height', round(ht, 3))

# ---------------------------------------------------------------- skin textures: only the uncovered areas, brows painted in
def paint_brow(im, name):
    b = mh.Proxy(f'{packs}/sys/eyebrows/{name}/{name}.mhclo'); t = Image.open(glob.glob(f'{packs}/sys/eyebrows/{name}/*.png')[0]).convert('RGBA'); uv = (B.uv1[b.ref] * b.w[..., None]).sum(1); w, h = im.size; T = np.asarray(t).astype(float); a = np.asarray(im).astype(float).copy()
    for f, fu in zip(b.f, b.fu):
        d = uv[f] * [w, h]; d[:, 1] = h - d[:, 1]; s = b.vt[fu] * [t.size[0], t.size[1]]; s[:, 1] = t.size[1] - s[:, 1]
        if np.ptp(d, 0).max() > 90: continue
        x0, y0 = np.floor(d.min(0)).astype(int); x1, y1 = np.ceil(d.max(0)).astype(int) + 1; X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); A = np.linalg.det(np.array([d[1] - d[0], d[2] - d[0]]))
        if abs(A) < 1e-6: continue
        l1 = ((X - d[0, 0]) * (d[2, 1] - d[0, 1]) - (Y - d[0, 1]) * (d[2, 0] - d[0, 0])) / A; l2 = ((d[1, 0] - d[0, 0]) * (Y - d[0, 1]) - (d[1, 1] - d[0, 1]) * (X - d[0, 0])) / A; ok = (l1 >= 0) & (l2 >= 0) & (l1 + l2 <= 1)
        q = s[0] + l1[ok][:, None] * (s[1] - s[0]) + l2[ok][:, None] * (s[2] - s[0]); c = T[np.clip(q[:, 1].astype(int), 0, T.shape[0] - 1), np.clip(q[:, 0].astype(int), 0, T.shape[1] - 1)]; yy, xx = Y[ok].astype(int), X[ok].astype(int); al = c[:, 3:] / 255 * .85
        a[yy, xx, :3] = a[yy, xx, :3] * (1 - al) + np.array([26, 19, 15]) * al
    return Image.fromarray(a.astype('u1'))
eye = Image.open(f'{data}/eyes/materials/brown_eye.png').convert('RGB'); means = {}
for sk in sorted({p['skin'] for p in PRESETS} | {'african_male', 'african_female', 'asian_male', 'asian_female', 'caucasian_male', 'caucasian_female'}):
    src = Image.open(glob.glob(f'{packs}/sys/skins/young_{sk}/*.png')[0]).convert('RGB').resize((2048, 2048), Image.LANCZOS); male = not sk.endswith('female')
    src = paint_brow(src, 'eyebrow012' if male else 'eyebrow010'); a = np.asarray(src).astype(float); tone = a[int(.13 * 2048):int(.2 * 2048), int(.2 * 2048):int(.5 * 2048)].reshape(-1, 3).mean(0); means[sk] = [round(x / 255, 4) for x in tone]
    im = Image.new('RGB', (1782, 1413), tuple(int(x) for x in tone))
    for nme in order:
        x0, y0, x1, y1 = [int(round(k * 2048)) for k in SKIN_SRC[nme]]; x, y, w, h = RECTS[nme]; cr = src.crop((x0, y0, x1, y1))
        if nme == 'arms':  # everything below the collarbones is always clothed: replace it with a flat tone
            dr = ImageDraw.Draw(cr); dr.rectangle((int(.11 * 2048), int(.235 * 2048) - y0, int(.66 * 2048), 2048), fill=tuple(int(v) for v in tone))
        im.paste(cr.resize((w, h), Image.LANCZOS), (x, y))
    x, y, w, h = RECTS['eye']; im.paste(eye.resize((w, h), Image.LANCZOS), (x, y)); im.save(f'{out}/tex/skin_{sk}.webp', quality=86, method=6)
meta['skinTone'] = means; meta['rects'] = RECTS; meta['atlas'] = ATLAS; json.dump(meta, open(f'{out}/raw/meta.json', 'w'))
print('verts', meta['verts'], 'hair verts', meta['hairVerts'])
