"""Builds the game's people from the MakeHuman/MPFB base mesh (CC0) and community clothes/hair.
usage: build_humans.py <mh download folder> <out folder> [preview]
Every person in the game is blended from these shapes at run time; nobody is modelled without clothes:
the torso is never exported, only the skin that clothes leave visible."""
import sys, os, re, gzip, json, math, glob
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
import meshoptimizer as mo
import bpy
from mathutils.bvhtree import BVHTree
from mathutils import Vector
MH, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT + '/tex', exist_ok=True)
D = MH + '/mpfb/data'; U = .1      # base mesh is in decimetres
# ---------------------------------------------------------------- base mesh
def read_obj(p):
    V, T, F, G = [], [], [], []; g = ''
    for l in open(p, errors='ignore'):
        a = l.split()
        if not a: continue
        if a[0] == 'v': V.append([float(x) for x in a[1:4]])
        elif a[0] == 'vt': T.append([float(x) for x in a[1:3]])
        elif a[0] == 'g': g = a[1] if len(a) > 1 else ''
        elif a[0] == 'f':
            q = [x.split('/') for x in a[1:]]
            F.append(([int(x[0]) - 1 for x in q], [int(x[1]) - 1 if len(x) > 1 and x[1] else 0 for x in q])); G.append(g)
    return np.array(V, float), np.array(T or [[0, 0]], float), F, G
V0, VT, F0, G0 = read_obj(D + '/3dobjs/base.obj')
groups = {}
for (f, _), g in zip(F0, G0): groups.setdefault(g, set()).update(f)
def target(path):
    o = np.zeros_like(V0)
    for l in gzip.open(f'{D}/targets/{path}.target.gz', 'rt'):
        a = l.split()
        if len(a) == 4 and a[0].isdigit(): o[int(a[0])] = [float(x) for x in a[1:]]
    return o
def both(p): return target(p.format('l')) + target(p.format('r'))
RACE = ['african', 'asian', 'caucasian']; MAC = 'macrodetails/'
SEX = {'m': 'male', 'f': 'female'}
FACE = {  # name: list of (target, weight)
 'headFat': [('head/head-fat-incr', 1)], 'headOval': [('head/head-oval', 1)], 'headRound': [('head/head-round', 1)], 'headSquare': [('head/head-square', 1)], 'headLong': [('head/head-scale-vert-incr', 1)], 'headWide': [('head/head-scale-horiz-incr', 1)],
 'noseWide': [('nose/nose-scale-horiz-incr', 1)], 'noseLong': [('nose/nose-scale-vert-incr', 1)], 'noseDeep': [('nose/nose-scale-depth-incr', 1)], 'noseHump': [('nose/nose-hump-incr', 1)], 'noseUp': [('nose/nose-point-up', 1)], 'nostrils': [('nose/nose-nostrils-width-incr', 1)],
 'lipLow': [('mouth/mouth-lowerlip-volume-incr', 1)], 'lipUp': [('mouth/mouth-upperlip-volume-incr', 1)], 'mouthWide': [('mouth/mouth-scale-horiz-incr', 1)], 'mouthDown': [('mouth/mouth-trans-down', 1)],
 'eyeBig': [('eyes/{}-eye-scale-incr', 1)], 'eyeSlant': [('eyes/{}-eye-corner2-up', 1)], 'eyeApart': [('eyes/{}-eye-trans-out', 1)], 'chinWide': [('chin/chin-width-incr', 1)], 'chinLong': [('chin/chin-height-incr', 1)], 'chinOut': [('chin/chin-prominent-incr', 1)], 'jaw': [('chin/chin-bones-incr', 1)],
 'cheekBone': [('cheek/{}-cheek-bones-incr', 1)], 'cheekFull': [('cheek/{}-cheek-volume-incr', 1)], 'brow': [('forehead/forehead-nubian-incr', 1)], 'ears': [('ears/{}-ear-scale-incr', 1)]}
def tsum(l): return sum((both(p) if '{}' in p else target(p)) * w for p, w in l)
MORPH = ['african', 'asian', 'caucasian', 'old', 'thin', 'heavy', 'muscle'] + list(FACE)
base, morph = {}, {}
for s, S in SEX.items():
    uni = lambda a='young', m='average', w='average': target(f'{MAC}universal-{S}-{a}-{m}muscle-{w}weight')
    ry = [target(f'{MAC}{r}-{S}-young') for r in RACE]; ro = [target(f'{MAC}{r}-{S}-old') for r in RACE]; avg = sum(ry) / 3
    base[s] = V0 + avg + uni(); m = {r: ry[i] - avg for i, r in enumerate(RACE)}
    m['old'] = uni('old') - uni() + sum(ro) / 3 - avg; m['thin'] = uni('young', 'average', 'min') - uni(); m['heavy'] = uni('young', 'average', 'max') - uni(); m['muscle'] = uni('young', 'max', 'average') - uni()
    for k, l in FACE.items(): m[k] = tsum(l)
    morph[s] = m
# the player's own face, sculpted by eye from these same shapes (no photo is used anywhere)
PLAYER = {'african': .82, 'asian': .06, 'caucasian': .12, 'muscle': .26, 'thin': .34}
pf = [('head/head-oval', .55), ('head/head-age-decr', .55), ('head/head-fat-decr', .10), ('head/head-scale-horiz-decr', .10), ('nose/nose-scale-horiz-incr', .22), ('nose/nose-point-width-incr', .55), ('nose/nose-nostrils-width-incr', .30), ('nose/nose-scale-depth-decr', .12), ('nose/nose-hump-decr', .35), ('nose/nose-point-up', .12),
      ('mouth/mouth-lowerlip-volume-incr', .28), ('mouth/mouth-upperlip-volume-incr', .22), ('mouth/mouth-cupidsbow-incr', .40), ('mouth/mouth-scale-horiz-incr', .05), ('mouth/mouth-scale-depth-decr', .30), ('eyes/{}-eye-scale-incr', .28), ('eyes/{}-eye-height2-incr', .12), ('eyes/{}-eye-corner2-up', .12), ('chin/chin-width-decr', .40), ('chin/chin-bones-decr', .45), ('chin/chin-prominent-decr', .1), ('cheek/{}-cheek-volume-incr', .18), ('cheek/{}-cheek-bones-incr', .15), ('forehead/forehead-nubian-decr', .35), ('forehead/forehead-scale-vert-incr', .16), ('neck/neck-scale-horiz-decr', .18)]
P = np.zeros_like(V0)
for p, w in pf:
    try: P += (both(p) if '{}' in p else target(p)) * w
    except FileNotFoundError: print('no target', p)
morph['m']['player'] = P; morph['f']['player'] = P * 0; MORPH.append('player')
# ---------------------------------------------------------------- skeleton (22 bones, bind = world axes)
BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r']
PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]
rig = json.load(open(D + '/rigs/standard/rig.game_engine.json')); WJ = json.load(open(D + '/rigs/standard/weights.game_engine.json'))['weights']
ALL = list(rig)
def head_of(n, V):
    h = rig[n]['head']; st = h.get('strategy')
    if st == 'CUBE': return V[list(groups[h['cube_name']])].mean(0)
    if st == 'VERTEX': return V[h['vertex_index']]
    if st == 'MEAN': return V[h['vertex_indices']].mean(0)
    p = h['default_position']; return np.array([p[0], p[2], -p[1]]) * 10
def merge(n):
    while n not in BONES: n = 'hand_l' if n.endswith('_l') else 'hand_r' if n.endswith('_r') else 'pelvis'
    return n
FW = np.zeros((len(V0), len(ALL)), np.float32)
for n, l in WJ.items():
    for i, w in l: FW[i, ALL.index(n)] = w
FW /= np.maximum(FW.sum(1, keepdims=True), 1e-6)
SWt = np.zeros((len(V0), len(BONES)), np.float32)
for k, n in enumerate(ALL): SWt[:, BONES.index(merge(n))] += FW[:, k]
def rotm(ax, a):
    ax = ax / np.linalg.norm(ax); c, s = math.cos(a), math.sin(a); x, y, z = ax
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s], [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s], [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])
def relax(V):
    """bake a loose, natural hand so fingers are not stiff and spread"""
    out = V.copy(); acc = np.zeros_like(V); tot = np.zeros(len(V))
    for sd in 'lr':
        pal = head_of('middle_01_' + sd, V) - head_of('hand_' + sd, V); side = head_of('index_01_' + sd, V) - head_of('pinky_01_' + sd, V)
        for fi, (f, cu) in enumerate({'index': (.30, .42, .28), 'middle': (.38, .50, .32), 'ring': (.46, .56, .36), 'pinky': (.52, .58, .38), 'thumb': (.12, .22, .22)}.items()):
            M, c = np.eye(3), np.zeros(3)
            for j in range(3):
                n = f'{f}_0{j + 1}_{sd}'; p = head_of(n, V); ax = side if f != 'thumb' else side * .4 + np.cross(pal, side) * .02
                R = rotm(ax, cu[j] * (1 if sd == 'l' else -1) * -1 * (1 if sd == 'l' else 1) * (1 if sd == 'l' else 1)) if True else M
                R = rotm(ax, cu[j] * (-1 if sd == 'l' else 1)); c = M @ (p - R @ p) + c; M = M @ R; w = FW[:, ALL.index(n)][:, None]
                acc += w * (V @ M.T + c); tot += w[:, 0]
    out = acc + V * (1 - tot[:, None]); return out
def bones_of(V): return np.array([head_of(n, V) for n in BONES]) * U
# ---------------------------------------------------------------- clothes / hair proxies
def read_clo(folder):
    c = glob.glob(folder + '/*.mhclo')[0]; ref, wt, off, sc, dele = [], [], [], {}, []; mode = ''
    for l in open(c, errors='ignore'):
        a = l.split()
        if not a or a[0] == '#': continue
        if a[0] == 'verts': mode = 'v'; continue
        if a[0] in ('x_scale', 'y_scale', 'z_scale'): sc['xyz'.index(a[0][0])] = (int(a[1]), int(a[2]), float(a[3]))
        elif a[0] == 'obj_file': obj = a[1]
        elif a[0] == 'verts': mode = 'v'
        elif a[0] == 'delete_verts': mode = 'd'
        elif mode == 'v' and re.match(r'^-?\d', a[0]):
            if len(a) == 1: ref.append([int(a[0])] * 3); wt.append([1, 0, 0]); off.append([0, 0, 0])
            else: ref.append([int(x) for x in a[:3]]); wt.append([float(x) for x in a[3:6]]); off.append([float(x) for x in a[6:9]] if len(a) >= 9 else [0, 0, 0])
    if not os.path.exists(folder + '/' + obj): obj = os.path.basename(glob.glob(folder + '/*.obj')[0])
    V, T, F, _ = read_obj(folder + '/' + obj); n = len(V); ref, wt, off = np.array(ref[:n]), np.array(wt[:n], float), np.array(off[:n], float)
    return dict(ref=ref, wt=wt, off=off, sc=sc, T=T, F=F, n=n)
def fit(c, V):
    s = np.array([abs(V[c['sc'][k][0]][k] - V[c['sc'][k][1]][k]) / c['sc'][k][2] if k in c['sc'] else 1. for k in range(3)])
    return (V[c['ref']] * c['wt'][..., None]).sum(1) + c['off'] * s
def skin_of(c):
    w = (SWt[c['ref']] * c['wt'][..., None]).sum(1); w = np.clip(w, 0, None); return w / np.maximum(w.sum(1, keepdims=True), 1e-6)
# ---------------------------------------------------------------- output
blob = bytearray(); meta = dict(bones=BONES, parents=PAR, morphs=MORPH, parts={}, joints={})
def put(a):
    global blob
    blob += b'\0' * (-len(blob) % 4); o = len(blob); blob += a.tobytes(); return [o, int(a.size)]
def q16(a): return np.clip(np.round(a * 10000), -32767, 32767).astype(np.int16)      # 0.1 mm
def tris(F, uvflip=False):
    P, T = [], []
    for f, t in F:
        for k in range(1, len(f) - 1): P.append((f[0], f[k], f[k + 1])); T.append((t[0], t[k], t[k + 1]))
    return np.array(P), np.array(T)
def simplify(idx, pos, target):
    idx = idx.astype(np.uint32); pos = np.ascontiguousarray(pos.astype(np.float32)); dst = np.zeros(len(idx), np.uint32); err = np.zeros(1, np.float32)
    n = mo.simplify(dst, idx, pos, target_index_count=int(target), target_error=.12, result_error=err); r = dst[:n].copy()
    if n > target * 1.6:
        n = mo.simplify_sloppy(dst, idx, pos, target_index_count=int(target), target_error=.3, result_error=err) if hasattr(mo, 'simplify_sloppy') else n; r = dst[:n].copy() if n > 60 else r
    return r
RB = {s: relax(base[s]) for s in SEX}
RF = {s: {k: relax(base[s] + morph[s][k]) for k in MORPH} for s in SEX}; RM = {s: {k: RF[s][k] - RB[s] for k in MORPH} for s in SEX}
for s in SEX:
    b = bones_of(RB[s]); meta['joints'][s] = dict(base=np.round(b, 5).tolist(), d=[np.round(bones_of(RF[s][k]) - b, 5).tolist() for k in MORPH], floor=float((RB[s][list(groups['body'])][:, 1].min()) * U))
def add_part(name, s, posf, T, F, weights, tex, lod=(1, .38, .12), cut=None, cap=None, extra=None):
    """posf(V) -> positions for a body V"""
    P, TT = tris(F); key = P.ravel().astype(np.int64) * 1000003 + TT.ravel(); uq, first, inv = np.unique(key, return_index=True, return_inverse=True)
    weld = P.ravel()[first]; uv = T[TT.ravel()[first]]; idx = inv.reshape(-1, 3)
    pf = posf(RB[s]); rp = pf[weld] * U; full = idx.ravel(); L = []
    if cap and len(full) > cap * 3: full = simplify(full, rp, cap * 3)
    for r in lod: L.append(full if r == 1 else simplify(full, rp, len(full) * r))
    used = np.unique(np.concatenate(L)); re_ = np.zeros(len(weld), np.int64); re_[used] = np.arange(len(used)); weld, uv = weld[used], uv[used]; L = [put(re_[i].astype(np.uint16)) for i in L]
    up, wi = np.unique(weld, return_inverse=True); p0 = pf[up] * U
    m = {}
    for k in MORPH:
        d = (posf(RF[s][k])[up] * U) - p0; q = q16(d); nz = np.flatnonzero(np.abs(q).max(1) > 1)
        if not len(nz): continue
        mx = float(np.abs(d).max()); q = np.round(d / mx * 127).astype(np.int8); sc = round(mx / 127, 9)          # 8-bit deltas with their own scale
        if len(nz) > .6 * len(up): m[k] = [0, sc, put(q)[0]]
        else: m[k] = [1, sc, put(q[nz])[0], put(nz.astype(np.uint16))[0], len(nz)]
    w = weights[up]; o = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, o, 1); ww /= np.maximum(ww.sum(1, keepdims=True), 1e-6); wq = np.round(ww * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
    u = uv.copy(); u[:, 1] = 1 - u[:, 1]; u = u - np.floor(u.min(0) + 1e-6); 
    e = dict(s=s, np=len(up), nv=len(weld), weld=put(wi.astype(np.uint16))[0], uv=put(np.clip(np.round(u * 32767), 0, 65535).astype(np.uint16))[0], si=put(o.astype(np.uint8))[0], sw=put(wq.astype(np.uint8))[0], p=put(q16(p0))[0], m=m, lod=L, tex=tex)
    if cut is not None: e['cut'] = put(cut[up].astype(np.uint8))[0]
    if extra: e.update(extra)
    meta['parts'][name + '_' + s] = e; e['_up'] = up; e['_p0'] = p0; return e
# visible skin only: head, neck, arms, hands, lower legs, feet
bodyF = [(f, t) for (f, t), g in zip(F0, G0) if g == 'body']; Bm = RB['m'] * U; J = {s: dict(zip(BONES, bones_of(RB[s]))) for s in SEX}
dom = np.array([BONES[i] for i in SWt.argmax(1)]); y = Bm[:, 1]
keepv = np.isin(dom, ['head', 'neck_01', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r', 'clavicle_l', 'clavicle_r'])
keepv |= np.isin(dom, ['thigh_l', 'thigh_r']) & (y < J['m']['calf_l'][1] + .16)
keepv |= (dom == 'spine_03') & (y > J['m']['clavicle_l'][1] - .045)
skinF = [(f, t) for f, t in bodyF if all(keepv[f])]; print('skin faces', len(skinF), 'of', len(bodyF))
sk = {s: add_part('skin', s, lambda V: V, VT, skinF, SWt, 'skin', cap=None, lod=(1, .34, .09)) for s in SEX}
SYS, PK = MH + '/sys/', MH + '/pk/'
CLO = {  # name: (folder, sexes, slot, max tris)
 'tee': (PK + 'shirts03/clothes/elvs_male_logo_tshirt1', 'm', 'top', 6000), 'teeF': (PK + 'shirts01/clothes/joepal_crude_t-shirt_female', 'f', 'top', 0),
 'hoodie': (PK + 'shirts02/clothes/elvs_hooded_sweat_jacket1', 'mf', 'top', 7000), 'polo': (PK + 'shirts01/clothes/namuhekam_male_polo_shirt', 'm', 'top', 0),
 'sweater': (PK + 'shirts02/clothes/mindfront_knitted_sweater_02', 'mf', 'top', 0), 'oldsweater': (PK + 'shirts02/clothes/janexx_old_female_sweater', 'f', 'top', 0),
 'jersey': (PK + 'shirts03/clothes/elvs_male_tankshirt1', 'm', 'top', 5000), 'tuck': (PK + 'shirts01/clothes/toigo_basic_tucked_t-shirt', 'mf', 'top', 0),
 'jeans': (PK + 'pants02/clothes/punkduck_male_classic_jeans', 'm', 'bottom', 5000), 'jeansF': (PK + 'pants02/clothes/punkduck_female_tight_jeans', 'f', 'bottom', 0),
 'joggers': (PK + 'pants02/clothes/mindfront_male_trousers_1', 'm', 'bottom', 0), 'slacks': (PK + 'pants01/clothes/toigo_wool_pants', 'mf', 'bottom', 0),
 'kneeshorts': (PK + 'pants03/clothes/elvs_male_trouser_short_2', 'mf', 'bottom', 4500), 'leggings': (PK + 'pants02/clothes/elvs_disco_pants_skinny', 'f', 'bottom', 5000),
 'stripes': (SYS + 'clothes/male_casualsuit03', 'm', 'full', 0), 'denim': (SYS + 'clothes/male_casualsuit01', 'm', 'full', 8000), 'jacket': (SYS + 'clothes/male_casualsuit05', 'm', 'full', 0),
 'suit': (PK + 'suits01/clothes/toigo_male_suit_3', 'm', 'full', 8500), 'tuxedo': (PK + 'suits01/clothes/toigo_suit_with_dinner_jacket', 'm', 'full', 8500), 'overalls': (SYS + 'clothes/male_worksuit01', 'mf', 'full', 0),
 'blouse': (SYS + 'clothes/female_elegantsuit01', 'f', 'full', 0), 'suitF': (PK + 'suits01/clothes/toigo_female_double-breasted_suit', 'f', 'full', 8000),
 'sneakers': (SYS + 'clothes/shoes05', 'mf', 'shoes', 0), 'hightops': (PK + 'shoes02/clothes/culturalibre_sneakers', 'mf', 'shoes', 4000), 'dress': (SYS + 'clothes/shoes04', 'mf', 'shoes', 0), 'runners': (PK + 'shoes02/clothes/punkduck_running_shoes_01', 'mf', 'shoes', 0)}
nrm = {}
BP, _ = tris(bodyF); NC = {}
def body_normals(V):
    if id(V) in NC and NC[id(V)][0] is V: return NC[id(V)][1]
    P = BP; n = np.zeros_like(V); a = np.cross(V[P[:, 1]] - V[P[:, 0]], V[P[:, 2]] - V[P[:, 0]])
    for k in range(3): np.add.at(n, P[:, k], a)
    n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); NC[id(V)] = (V, n); return n
BN = {s: body_normals(RB[s]) for s in SEX}; nb = {}
for f, _ in skinF:
    for a in f: nb.setdefault(a, set()).update(f)
def clo_png(folder):
    for m in glob.glob(folder + '/*.mhmat'):
        for l in open(m, errors='ignore'):
            a = l.split(None, 1)
            if a and a[0] == 'diffuseTexture':
                p = folder + '/' + os.path.basename(a[1].strip())
                if os.path.exists(p): return p
    return sorted(glob.glob(folder + '/*[!_normal].png'), key=os.path.getsize)[-1]
TEX = {}
for n, (folder, sexes, slot, cap) in CLO.items():
    if not os.path.isdir(folder): print('MISSING', folder); continue
    c = read_clo(folder); w = skin_of(c); TEX[n] = clo_png(folder); P, _ = tris(c['F'])
    for s in sexes:
        if n in ('tuck', 'teeF', 'tee'):
            cp, _ = tris(c['F'])
            def gf(V, c=c, cp=cp, s=s, n=n):
                q = fit(c, V); a = np.cross(q[cp[:, 1]] - q[cp[:, 0]], q[cp[:, 2]] - q[cp[:, 0]]); nn = np.zeros_like(q)
                for k in range(3): np.add.at(nn, cp[:, k], a)
                nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9; y0 = q[:, 1].min(); h = np.clip(1 - (q[:, 1] - y0) / 2.2, 0, 1); return q + nn * (.035 + (.17 * h if n == 'tuck' else 0 * h))[:, None]
        else: gf = lambda V, c=c: fit(c, V)
        e = add_part(n, s, gf, c['T'], c['F'], w, n, cap=cap or None, extra=dict(slot=slot))
        # which skin does this garment cover?
        q = fit(c, RB[s]); bvh = BVHTree.FromPolygons([Vector(v) for v in q], [tuple(int(k) for k in t) for t in P]); up = sk[s]['_up']; cov = np.zeros(len(V0), bool)
        for i in up:
            o = Vector(RB[s][i] - BN[s][i] * .06); r = bvh.ray_cast(o, Vector(BN[s][i]), .75)
            if r[0] is None: r = bvh.ray_cast(Vector(RB[s][i] + BN[s][i] * .02), Vector(-BN[s][i]), .18)
            cov[i] = r[0] is not None
        er = cov.copy()
        for i in up: er[i] = cov[i] and all(cov[j] for j in nb.get(i, ()))
        e['hide'] = put(np.packbits(er[up], bitorder='little'))[0]; e['under'] = put(np.packbits(cov[up], bitorder='little'))[0]
    print(n, 'y', (fit(c, RB[s])[:, 1].min() - RB[s][list(groups['joint-pelvis'])].mean(0)[1]).round(2), slot, sexes, 'verts', e['nv'], e['np'], 'tris', [l[1] // 3 for l in e['lod']], 'uv max', c['T'].max(0).round(2), 'covers', int(er[up].sum()))
# ---------------------------------------------------------------- eyes, brows, lashes, hair
def proxy(name, folder, slot, lod=(1, .45, .2), cap=None):
    c = read_clo(folder); w = skin_of(c)
    for s in SEX: add_part(name, s, lambda V: fit(c, V), c['T'], c['F'], w, name, lod=lod, cap=cap, extra=dict(slot=slot))
    return c
proxy('eyes', SYS + 'eyes/low-poly', 'eyes', lod=(1, 1, 1))
for i, b in enumerate(['eyebrow012', 'eyebrow009', 'eyebrow001', 'eyebrow002']): proxy('brow%d' % i, SYS + 'eyebrows/' + b, 'brow', lod=(1, 1, 1))
proxy('lashes', SYS + 'eyelashes/eyelashes02', 'lash', lod=(1, 1, 1))
HAIR = {'afro01': SYS + 'hair/afro01', 'bob': SYS + 'hair/bob01', 'braid': SYS + 'hair/braid01', 'long': SYS + 'hair/long01', 'pony': SYS + 'hair/ponytail01', 'short1': SYS + 'hair/short01', 'short2': SYS + 'hair/short02', 'short3': SYS + 'hair/short03', 'short4': SYS + 'hair/short04',
        'cornrows': PK + 'hair02/hair/elvs_braided_rows'}
for n, f in HAIR.items():
    if not os.path.isdir(f): print('MISSING', f); continue
    c = proxy(n, f, 'hair', cap=5200); TEX[n] = clo_png(f); print('hair', n, c['n'], meta['parts'][n + '_m']['lod'][0][1] // 3)
# coily / curly hair: fuzzy shells grown from the scalp
headv = np.flatnonzero(np.isin(dom, ['head', 'neck_01']))
def scalp(s):
    V = RB[s] * U; eye = V[list(groups['helper-l-eye'])].mean(0); top = V[headv][:, 1].max(); H = top - eye[1]; ear = np.array([eye[0] * 2.3, eye[1] - .012, eye[2] - .092]); cz = eye[2] - .085
    em = np.linalg.norm(morph[s]['ears'], axis=1); earv = em > em.max() * .10; ec = V[earv & (V[:, 0] > 0)]; ez, ey = ec[:, 2].mean(), ec[:, 1].mean(); etop = ec[:, 1].max(); cz = eye[2] - .10
    az = np.abs(np.degrees(np.arctan2(V[:, 0], V[:, 2] - cz))); ea = math.degrees(math.atan2(ec[:, 0].mean(), ez - cz))          # 0 = front, 180 = back
    line = np.interp(az, [0, 22, 33, 41, ea - 42, ea - 30, ea - 14, ea - 4, ea + 12, ea + 24, 140, 180], [H * .60, H * .60, H * .55, H * .44, H * .20, ey - eye[1] + .012, ey - eye[1] - .012, etop - eye[1] - .004, etop - eye[1] - .012, ey - eye[1] - .03, -.066, -.082]) + eye[1]
    m = np.clip((V[:, 1] - line) / .012, 0, 1); m[~np.isin(np.arange(len(V)), headv)] = 0; m[earv] = 0
    return m, az, line, H, eye
bodyset = set(groups['body'])
def shells(name, layers, length, sidelen, napelen, puff=0.0):
    for s in SEX:
        m, az, line, H, eye = scalp(s); fs = [(f, t) for f, t in bodyF if all(m[i] > 0 for i in f)]
        vs = np.unique([i for f, _ in fs for i in f]); mp = {v: k for k, v in enumerate(vs)}; n = len(vs); V = RB[s] * U; hgt = np.clip((V[vs][:, 1] - eye[1]) / H, -1, 1); sd = np.clip((az[vs] - 40) / 45, 0, 1)
        L = np.interp(hgt, [-.4, .05, .45, .8, 1], [napelen, sidelen, sidelen * .6 + length * .4, length, length]); L = L * (1 - .0 * sd) * np.interp(m[vs], [0, 1], [.35, 1]); rs = np.random.default_rng(4); L = L * (1 + puff * rs.uniform(-1, 1, n))
        cc = np.array([0, eye[1] + H * .30, eye[2] - .085])
        def posf(Vb, L=L, vs=vs):
            N = body_normals(Vb)[vs]; rad = Vb[vs] * U - cc; rad /= np.linalg.norm(rad, axis=1, keepdims=True); d = N * .45 + rad * .55; d /= np.linalg.norm(d, axis=1, keepdims=True); d[:, 1] += .10 * (hgt > .3)
            return np.vstack([Vb[vs] + d * (L * ((k + .15) / (layers - .85)))[:, None] / U for k in range(layers)])
        q = (V[vs] - cc); r = np.linalg.norm(q, axis=1); lon = np.arctan2(q[:, 0], -q[:, 2] + 1e-6); lat = np.arcsin(q[:, 1] / r)
        # planar-ish cube mapping keeps curl size even over the head
        ax = np.abs(q).argmax(1); uv = np.where((ax == 1)[:, None], q[:, [0, 2]], np.where((ax == 0)[:, None], q[:, [2, 1]], q[:, [0, 1]]))
        T = np.vstack([q[:, [0, 2]] * 0 + np.c_[lon * .085 * np.cos(lat) + q[:, 0] * .0, q[:, 1]]] * layers) / .30 + .9
        F = [([mp[i] + n * k for i in f], [mp[i] + n * k for i in f]) for k in range(layers) for f, _ in fs]
        cut = np.concatenate([np.clip(np.full(n, 20 + 205 * (k / (layers - 1)) ** .8) + (1 - m[vs]) * 120, 8, 250) for k in range(layers)])
        w = np.vstack([SWt[vs]] * layers)
        add_part(name, s, posf, T, F, w, 'fuzz', lod=(1, .5, .25), cut=cut, extra=dict(slot='hair', shell=layers, n=n))
    print('shell', name, n * layers, 'verts', len(F) * 2, 'tris')
def curls_on(name, count, length, sidelen, napelen, size, under, seed=5):
    """dense short base + hundreds of little curl clumps standing on the scalp"""
    shells(name + 'Base', 5, length * under, sidelen * under, napelen * .9)
    for s in SEX:
        m, az, line, H, eye = scalp(s); fs = [f for f, t in bodyF if all(m[i] > .15 for i in f)]; V = RB[s] * U; r = np.random.default_rng(seed); T3 = np.array([(f[0], f[k], f[k + 1]) for f in fs for k in range(1, len(f) - 1)]); ar = np.linalg.norm(np.cross(V[T3[:, 1]] - V[T3[:, 0]], V[T3[:, 2]] - V[T3[:, 0]]), axis=1); pk = r.choice(len(T3), count * 6, p=ar / ar.sum()); bc = r.dirichlet([1, 1, 1], count * 6)
        tri_, w_ = T3[pk], bc; p0 = (V[tri_] * w_[..., None]).sum(1); keep = []; dm = (ar.sum() / count) ** .5 * .52
        for i in range(len(p0)):
            if len(keep) >= count: break
            if not keep or ((p0[keep] - p0[i]) ** 2).sum(1).min() > dm * dm: keep.append(i)
        tri_, w_, p0 = tri_[keep], w_[keep], p0[keep]; n = len(keep); hg = np.clip((p0[:, 1] - eye[1]) / H, -1, 1); L = np.interp(hg, [-.4, .05, .45, .8, 1], [napelen, sidelen, sidelen * .5 + length * .5, length, length]) * r.uniform(.82, 1.18, n); L *= np.interp((m[tri_] * w_).sum(1), [0, 1], [.45, 1]); cc = np.array([0, eye[1] + H * .30, eye[2] - .085])
        k = np.where(np.arange(n) % 5 < 3, 1, 0); rd = r.normal(0, 1, (n, 3)); rot = r.uniform(0, 6.28, n); S_ = size * np.interp(L / length, [.2, 1], [.55, 1.0]) * r.uniform(.85, 1.25, n); cell = r.integers(0, 4, n)
        def frame(Vb):
            N = body_normals(Vb); b = (Vb[tri_] * w_[..., None]).sum(1) * U; d = (N[tri_] * w_[..., None]).sum(1); rad = b - cc; rad /= np.linalg.norm(rad, axis=1, keepdims=True); d = d * .4 + rad * .6 + rd * .16; d /= np.linalg.norm(d, axis=1, keepdims=True); return b, d
        def posf(Vb):
            b, d = frame(Vb); t = np.cross(d, rd); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; u = np.cross(d, t); ax = t * np.cos(rot)[:, None] + u * np.sin(rot)[:, None]; ay = np.cross(d, ax); up = np.where(k[:, None] == 1, ay * .92 + d * .38, d); c = b + d * (L * np.where(k == 1, .80, .55))[:, None]
            return np.concatenate([c + (ax * a + up * e) * (S_ * .5)[:, None] for a, e in ((-1, -1), (1, -1), (1, 1), (-1, 1))]) / U
        T = np.concatenate([np.c_[(cell % 2 + (a + 1) / 2) * .5, (cell // 2 + (e + 1) / 2) * .5] for a, e in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); F = [([i, i + n, i + 2 * n, i + 3 * n],) * 2 for i in range(n)]
        W_ = (SWt[tri_] * w_[..., None]).sum(1); b0, d0 = frame(RB[s]); depth = np.clip(L / length, .3, 1); cut = np.concatenate([np.round(150 + 90 * depth * (.75 + .25 * r.random(n)))] * 4); e = add_part(name, s, posf, T, F, np.vstack([W_] * 4), 'curls', lod=(1,), cut=cut, extra=dict(slot='hair', base=name + 'Base')); rr_ = b0 - cc; rr_ /= np.linalg.norm(rr_, axis=1, keepdims=True); q = np.concatenate([rr_] * 4)[e['_up']]; e['rn'] = put(np.round(q * 127).astype(np.int8))[0]
        o, k_ = e['lod'][0]; e['lod'] = [[o, k_], [o, k_ // 6 * 4 // 6 * 6], [o, k_ // 6 // 3 * 6]]
    print('curls', name, n)
shells('buzz', 5, .006, .004, .003); shells('fade', 7, .015, .006, .003); curls_on('afroS', 420, .030, .024, .009, .036, .62); curls_on('afroL', 620, .080, .066, .028, .062, .74); curls_on('curls', 700, .050, .036, .010, .043, .60)
# ---------------------------------------------------------------- textures
from concurrent.futures import ThreadPoolExecutor
EX = ThreadPoolExecutor(4)
def save(im, n, q=82): EX.submit(im.save, f'{OUT}/tex/{n}.webp', quality=q, method=5)
def uvmask(size):
    from PIL import ImageDraw
    m = Image.new('L', (size, size), 0); d = ImageDraw.Draw(m)
    for f, t in skinF: d.polygon([(VT[k][0] * size, (1 - VT[k][1]) * size) for k in t], fill=255)
    return m.filter(ImageFilter.MaxFilter(17))
MASK = uvmask(2048)
def skin(folder):
    p = [x for x in glob.glob(f'{SYS}skins/{folder}/*.png') if 'normal' not in x][0]; im = Image.open(p).convert('RGB').resize((2048, 2048)); a = np.asarray(im)[np.asarray(MASK) > 0]; bg = Image.new('RGB', im.size, tuple(int(v) for v in np.median(a, 0))); bg.paste(im, mask=MASK); return bg
layers = []
for s, S in SEX.items():
    for r in RACE:
        for a in ('young', 'old'):
            im = skin(f'{a}_{r}_{S}'); n = f'skin_{s}_{r[:3]}_{a[0]}'; q = np.asarray(im.resize((256, 256)))[np.asarray(MASK.resize((256, 256))) > 128] / 255.; meta.setdefault('avg', {})[n] = np.round((q ** 2.2).mean(0), 4).tolist(); save(im.resize((1024, 1024), Image.LANCZOS), n, 84); layers.append(n)
            if n == 'skin_m_afr_y': PSK = im
def flat(im):  # neutral version that can be tinted any colour
    a = np.asarray(im.convert('RGBA')).astype(float); l = a[..., :3] @ [.3, .59, .11]; ok = a[..., 3] > 128; m = np.percentile(l[ok], 80) if ok.any() else 128; l = np.clip(l / m * 226, 0, 255); a[..., :3] = l[..., None]; return Image.fromarray(a.astype(np.uint8))
TINT = {'teeF', 'hoodie', 'polo', 'sweater', 'oldsweater', 'jersey', 'tuck', 'joggers', 'slacks', 'kneeshorts', 'leggings', 'runners'}
for n in CLO:
    if n not in TEX: continue
    if n == 'tee': q = np.random.default_rng(1).normal(0, 5, (1024, 1024)) + 226 + 4 * np.sin(np.arange(1024) * 1.6)[:, None]; im = Image.fromarray(np.dstack([q.clip(0, 255)] * 3).astype(np.uint8)).convert('RGBA')
    else: im = Image.open(TEX[n]).convert('RGBA').resize((1024, 1024), Image.LANCZOS)
    for l in (open(x, errors='ignore').read() for x in glob.glob(CLO[n][0] + '/*.mhmat')):
        g = re.search(r'normalmapTexture\s+(\S.*)', l); g = g and CLO[n][0] + '/' + os.path.basename(g.group(1).strip())
        if g and os.path.exists(g): save(Image.open(g).convert('RGB').resize((1024, 1024), Image.LANCZOS), n + '_n', 84); meta.setdefault('nm', []).append(n); break
    im = flat(im) if n in TINT else im; im.putalpha(255); save(im.convert('RGB'), n, 82); layers.append(n)
for n in HAIR:
    if n not in TEX: continue
    im = Image.open(TEX[n]).convert('RGBA').resize((1024, 1024), Image.LANCZOS); a = np.asarray(im).astype(float); l = a[..., :3] @ [.3, .59, .11]; ok = a[..., 3] > 60; mu = l[ok].mean(); l = np.clip(128 + (l - mu) * (52 / max(l[ok].std(), 6)), 20, 255); a[..., :3] = np.where(ok[..., None], l[..., None], 128); save(Image.fromarray(a.astype(np.uint8)), n, 80); layers.append(n)
# curl height field for the fuzzy shells: tight coils packed together
def curls(sz=1024, n=1500, seed=3):
    rs = np.random.default_rng(seed); h = np.zeros((sz, sz)); yy, xx = np.mgrid[-24:25, -24:25]
    for _ in range(n * 3):
        cx, cy = rs.integers(0, sz, 2); R = rs.uniform(9, 19); a0 = rs.uniform(0, 6.28); r = np.hypot(xx, yy); th = np.arctan2(yy, xx); sp = np.cos((r / R * 2.2 * math.pi) - th + a0); g = np.exp(-(r / R) ** 2 * 1.2) * (.55 + .45 * sp) * rs.uniform(.55, 1)
        ix, iy = (cx + xx) % sz, (cy + yy) % sz; h[iy, ix] = np.maximum(h[iy, ix], g)
    return h
def curlsheet(S=1024):
    rs = np.random.default_rng(9); im = Image.new('RGBA', (S, S), (70, 70, 70, 0)); 
    for cx in (0, 1):
        for cy in (0, 1):
            c = Image.new('RGBA', (S, S), (70, 70, 70, 0)); d = ImageDraw.Draw(c); n = 300
            for i in range(n):
                a = rs.uniform(0, 6.283); rr = abs(rs.normal(0, .235)) * S if i < n * .8 else rs.uniform(.25, .40) * S; rr = min(rr, S * .40); x, y = S / 2 + math.cos(a) * rr, S / 2 + math.sin(a) * rr; R = rs.uniform(26, 62); v = int(70 + 165 * (i / n) * rs.uniform(.55, 1)); t0 = rs.uniform(0, 6.283); el = rs.uniform(.45, 1); tl = rs.uniform(0, 3.14); dr = rs.normal(0, 16, 2); pts = []
                for k in range(26): t = t0 + k * .36; q = R * (1 - k * .012); px, py = math.cos(t) * q, math.sin(t) * q * el; pts.append((x + px * math.cos(tl) - py * math.sin(tl) + dr[0] * k * .12, y + px * math.sin(tl) + py * math.cos(tl) + dr[1] * k * .12))
                d.line(pts, fill=(v // 3, v // 3, v // 3, 255), width=15, joint='curve'); d.line(pts, fill=(v, v, v, 255), width=8, joint='curve')
            im.paste(c.resize((S // 2, S // 2), Image.LANCZOS), (cx * S // 2, cy * S // 2))
    return im
save(curlsheet(), 'curls', 86); layers.append('curls')
h = curls(); h = (h - h.min()) / (h.max() - h.min()); f = np.zeros((1024, 1024, 4)); f[..., 3] = h * 255; sh = 60 + 150 * h ** 1.3; f[..., 0] = f[..., 1] = f[..., 2] = sh; save(Image.fromarray(f.astype(np.uint8)), 'fuzz', 88); layers.append('fuzz')
at = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))                                     # eyes, brows and lashes share one sheet
for i, e in enumerate(['brown', 'brownlight', 'blue', 'green']): at.paste(Image.open(f'{SYS}eyes/materials/{e}_eye.png').convert('RGB').resize((256, 256), Image.LANCZOS), (i * 256, 0))
def dark(im): a = np.asarray(im.convert('RGBA').resize((512, 256), Image.LANCZOS)).copy(); a[..., :3] = np.clip(a[..., :3].astype(int) + 90, 0, 200); return Image.fromarray(a)
for i, b in enumerate(['eyebrow012', 'eyebrow009', 'eyebrow001', 'eyebrow002']): at.paste(dark(Image.open(f'{SYS}eyebrows/{b}/{b}.png')), ((i % 2) * 512, 256 + (i // 2) * 256))
le = [x for x in glob.glob(SYS + 'eyelashes/eyelashes02/*.png')][0]; at.paste(dark(Image.open(le)), (0, 768)); save(at, 'faceparts', 90); layers.append('faceparts')
# the player's skin at full size, tuned to a warm medium brown
save(PSK, 'player_skin', 90)
EX.shutdown(); meta['layers'] = layers
meta['player'] = {k: v for k, v in PLAYER.items() if v}
if 'preview' in sys.argv:
    import pickle; pickle.dump(dict(meta=meta, RB=RB, RM=RM, VT=VT, F=bodyF), open(OUT + '/../human_preview.pkl', 'wb'))
for e in meta['parts'].values(): e.pop('_up', 0); e.pop('_p0', 0)
open(OUT + '/humans.bin', 'wb').write(blob); meta['files'] = sorted(os.path.basename(p)[:-5] for p in glob.glob(OUT + '/tex/*.webp')); json.dump(meta, open(OUT + '/humans.json', 'w'), separators=(',', ':'))
print('bin', len(blob), 'json', os.path.getsize(OUT + '/humans.json'), 'tex', sum(os.path.getsize(p) for p in glob.glob(OUT + '/tex/*')), len(layers), 'layers')
