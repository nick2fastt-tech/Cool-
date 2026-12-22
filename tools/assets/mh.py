"""MakeHuman (CC0) data loading: base mesh, morph targets, rig and fitted proxies.

Everything here reads the original MakeHuman files; nothing is written.
Units: MakeHuman works in decimetres, the game works in metres, y up, +z forward.
"""
import json, os
import numpy as np

S = 0.1

# Game skeleton: name -> (parent, [MakeHuman bones merged into it], bone whose head is the pivot)
def _side(s):
    return {
        f'clav{s}':   ('chest',    [f'clavicle.{s}', f'shoulder01.{s}', f'breast.{s}'], f'clavicle.{s}'),
        f'uarm{s}':   (f'clav{s}', [f'upperarm01.{s}', f'upperarm02.{s}'], f'upperarm01.{s}'),
        f'larm{s}':   (f'uarm{s}', [f'lowerarm01.{s}', f'lowerarm02.{s}'], f'lowerarm01.{s}'),
        f'hand{s}':   (f'larm{s}', [f'wrist.{s}'] + [f'metacarpal{i}.{s}' for i in range(1, 5)], f'wrist.{s}'),
        f'fingA{s}':  (f'hand{s}', [f'finger{i}-1.{s}' for i in range(2, 6)], f'finger3-1.{s}'),
        f'fingB{s}':  (f'fingA{s}', [f'finger{i}-{j}.{s}' for i in range(2, 6) for j in (2, 3)], f'finger3-2.{s}'),
        f'thumb{s}':  (f'hand{s}', [f'finger1-{j}.{s}' for j in (1, 2, 3)], f'finger1-1.{s}'),
        f'uleg{s}':   ('hips',     [f'upperleg01.{s}', f'upperleg02.{s}'], f'upperleg01.{s}'),
        f'lleg{s}':   (f'uleg{s}', [f'lowerleg01.{s}', f'lowerleg02.{s}'], f'lowerleg01.{s}'),
        f'foot{s}':   (f'lleg{s}', [f'foot.{s}'], f'foot.{s}'),
        f'toe{s}':    (f'foot{s}', [f'toe{i}-{j}.{s}' for i in range(1, 6) for j in (1, 2, 3)], f'toe2-1.{s}'),
    }

BONES = {
    'hips':  (None,    ['root', 'pelvis.L', 'pelvis.R'], 'root'),
    'spine': ('hips',  ['spine05', 'spine04'], 'spine04'),
    'spine2': ('spine', ['spine03'], 'spine03'),
    'chest': ('spine2', ['spine02', 'spine01'], 'spine02'),
    'neck':  ('chest', ['neck01', 'neck02', 'neck03'], 'neck01'),
    'head':  ('neck',  ['head'], 'head'),
}
BONES.update(_side('L')); BONES.update(_side('R'))
BONE_NAMES = list(BONES)
BONE_ID = {n: i for i, n in enumerate(BONE_NAMES)}


class Base:
    def __init__(s, data):
        s.data = data
        v, vt, faces, fuv, fg = [], [], [], [], []
        g = None
        for l in open(f'{data}/3dobjs/base.obj'):
            p = l.split()
            if not p: continue
            if p[0] == 'v': v.append([float(x) for x in p[1:4]])
            elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
            elif p[0] == 'g': g = p[1]
            elif p[0] == 'f':
                c = [q.split('/') for q in p[1:]]
                if len(c) == 3: c.append(c[0])
                faces.append([int(q[0]) - 1 for q in c]); fuv.append([int(q[1]) - 1 for q in c]); fg.append(g)
        s.v = np.array(v); s.vt = np.array(vt)
        s.f = np.array(faces); s.fuv = np.array(fuv); s.fg = np.array(fg)
        rig = json.load(open(f'{data}/rigs/default.mhskel'))
        s.rig = rig
        w = json.load(open(f'{data}/rigs/default_weights.mhw'))['weights']
        # any bone not listed explicitly (face, eyes, tongue) follows the head
        owner = {b: n for n, (_, bs, _) in BONES.items() for b in bs}
        W = np.zeros((len(v), len(BONE_NAMES)))
        for b, lst in w.items():
            t = BONE_ID[owner.get(b, 'head')]
            for i, x in lst: W[i, t] += x
        t = W.sum(1, keepdims=True); s.unweighted = (t[:, 0] < 1e-6)
        W[s.unweighted, BONE_ID['head']] = 1
        s.W = W / W.sum(1, keepdims=True)
        # one uv per vertex (first seen), used to paint brows into the skin
        s.uv1 = np.zeros((len(v), 2)); seen = np.zeros(len(v), bool)
        for q, u in zip(s.f, s.fuv):
            for a, b in zip(q, u):
                if not seen[a]: s.uv1[a] = s.vt[b]; seen[a] = True

    def target(s, name):
        d = np.zeros_like(s.v)
        for l in open(f'{s.data}/targets/{name}.target'):
            if l[0] == '#': continue
            p = l.split()
            if len(p) == 4: d[int(p[0])] = [float(x) for x in p[1:]]
        return d

    def morph(s, mix):
        v = s.v.copy()
        for n, w in mix.items():
            if w: v += w * s.target(n)
        return v

    def joints(s, v):
        """Pivot of every game bone for a morphed body."""
        J = s.rig['joints']; out = []
        for n, (_, _, pivot) in BONES.items():
            out.append(v[J[s.rig['bones'][pivot]['head']]].mean(0))
        return np.array(out)

    def joint(s, v, name):
        return v[s.rig['joints'][name]].mean(0)


def load_obj(path):
    v, vt, f, fu = [], [], [], []
    for l in open(path, errors='ignore'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'f':
            c = [q.split('/') for q in p[1:]]
            for i in range(1, len(c) - 1):
                t = (c[0], c[i], c[i + 1])
                f.append([int(q[0]) - 1 for q in t]); fu.append([int(q[1]) - 1 for q in t])
    return np.array(v), np.array(vt), np.array(f), np.array(fu)


class Proxy:
    """A .mhclo garment/hair fitted to the base mesh (barycentric + scaled offset)."""
    def __init__(s, mhclo):
        d = os.path.dirname(mhclo); s.scale = {}; ref, w, off = [], [], []; on = False
        for l in open(mhclo, errors='ignore'):
            p = l.split()
            if not p or p[0][0] == '#': continue
            if p[0] == 'obj_file': s.obj = os.path.join(d, p[1])
            elif p[0] in ('x_scale', 'y_scale', 'z_scale'): s.scale['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3]))
            elif p[0] == 'verts': on = True
            elif on:
                if p[0] == 'delete_verts': on = False
                if not p[0].isdigit(): continue
                if len(p) == 1: ref.append([int(p[0])] * 3); w.append([1, 0, 0]); off.append([0, 0, 0])
                elif len(p) >= 9: ref.append([int(x) for x in p[:3]]); w.append([float(x) for x in p[3:6]]); off.append([float(x) for x in p[6:9]])
        s.ref = np.array(ref); s.w = np.array(w); s.off = np.array(off)
        s.v, s.vt, s.f, s.fu = load_obj(s.obj)
        s.ref, s.w, s.off = s.ref[:len(s.v)], s.w[:len(s.v)], s.off[:len(s.v)]
        assert len(s.v) == len(s.ref), (mhclo, len(s.v), len(s.ref))

    def fit(s, v):
        k = np.ones(3)
        for a, (i, j, d) in s.scale.items(): k[a] = abs(v[i, a] - v[j, a]) / d
        return (v[s.ref] * s.w[..., None]).sum(1) + s.off * k

    def weights(s, W):
        return np.clip((W[s.ref] * s.w[..., None]).sum(1), 0, None)
