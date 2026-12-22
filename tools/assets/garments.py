"""Original clothing. Patterns are cut from the CC0 'tights' helper surface with planes, loosened,
then draped with a short cloth simulation so the folds are real geometry.

usage: python garments.py <makehuman data dir> <out dir> <shorts|tee|tank|trim>
Run 'shorts' first: tops are draped over the finished shorts. The others can run in parallel.
"""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, bmesh
from mathutils import Vector
import mh
from people import PRESETS

data, outdir, job = sys.argv[1:4]
B = mh.Base(data)
bodies = [B.morph(p['mix']) * mh.S for p in PRESETS]
joints = [B.joints(v / mh.S) * mh.S for v in bodies]
ID = mh.BONE_ID
V0, J0 = bodies[0], joints[0]
j = lambda n: J0[ID[n]]


def patch(face_mask, subdiv):
    """bmesh of base faces carrying all preset shapes and bone weights as interpolated layers."""
    f = B.f[face_mask]; used = np.unique(f); remap = -np.ones(len(B.v), int); remap[used] = range(len(used))
    bm = bmesh.new()
    sh = [bm.verts.layers.shape.new(f's{i}') for i in range(len(bodies))]
    dl = bm.verts.layers.deform.new()
    vs = []
    for u in used:
        v = bm.verts.new(V0[u])
        for i, l in enumerate(sh): v[l] = Vector(bodies[i][u])
        for k in np.nonzero(B.W[u] > 1e-3)[0]: v[dl][int(k)] = float(B.W[u, k])
        vs.append(v)
    for q in remap[f]:
        q = list(dict.fromkeys(q))
        try: bm.faces.new([vs[i] for i in q])
        except ValueError: pass
    if subdiv: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=subdiv, use_grid_fill=True)
    return bm


def cut(bm, co, no, where=None):
    """Remove everything on the +normal side of a plane, limited to vertices accepted by where()."""
    co, no = Vector(co), Vector(no).normalized()
    vs = [v for v in bm.verts if where is None or where(v.co)]
    ok = set(vs); geom = vs + [e for e in bm.edges if e.verts[0] in ok and e.verts[1] in ok] + [f for f in bm.faces if all(v in ok for v in f.verts)]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, dist=1e-4)
    kill = [v for v in bm.verts if (where is None or where(v.co)) and (v.co - co).dot(no) > 1e-3]
    bmesh.ops.delete(bm, geom=kill, context='VERTS')


def biggest_only(bm, keep=1):
    seen, isl = set(), []
    for v in bm.verts:
        if v in seen: continue
        st, c = [v], []; seen.add(v)
        while st:
            a = st.pop(); c.append(a)
            for e in a.link_edges:
                o = e.other_vert(a)
                if o not in seen: seen.add(o); st.append(o)
        isl.append(c)
    isl.sort(key=len, reverse=True)
    for c in isl[keep:]: bmesh.ops.delete(bm, geom=c, context='VERTS')


def extract(bm):
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.index_update(); bm.normal_update()
    dl = bm.verts.layers.deform.active
    sh = [bm.verts.layers.shape[f's{i}'] for i in range(len(bodies))]
    P = np.array([[list(v[l]) for v in bm.verts] for l in sh]); W = np.zeros((len(bm.verts), len(ID)))
    for v in bm.verts:
        for k, x in v[dl].items(): W[v.index, k] = x
    F = np.array([[v.index for v in f.verts] for f in bm.faces])
    return P, W / W.sum(1, keepdims=True), F


def edges_of(F):
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    u, c = np.unique(e, axis=0, return_counts=True); return u, c == 1


def smooth(P, F, it, k=.5, rim=True):
    E, b = edges_of(F); onb = np.zeros(len(P), bool); onb[E[b].ravel()] = True
    Ei = E[~b]; Eb = E[b]
    for _ in range(it):
        s = np.zeros_like(P); n = np.zeros(len(P))
        for a, c in ((0, 1), (1, 0)):
            np.add.at(s, Ei[:, a], P[Ei[:, c]]); np.add.at(n, Ei[:, a], 1)
        sb = np.zeros_like(P); nb = np.zeros(len(P))
        for a, c in ((0, 1), (1, 0)):
            np.add.at(sb, Eb[:, a], P[Eb[:, c]]); np.add.at(nb, Eb[:, a], 1)
        t = np.where(onb[:, None], sb / np.maximum(nb, 1)[:, None], s / np.maximum(n, 1)[:, None])
        P = P + k * (t - P) * (1 if rim else (~onb)[:, None])
    return P


def normals(P, F):
    n = np.zeros_like(P); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    for i in range(3): np.add.at(n, F[:, i], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def simulate(P, F, collider, pin, frames, name):
    sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    sc.gravity = (0, -9.81, 0); sc.frame_start = 1; sc.frame_end = frames
    cv, cf = collider
    m = bpy.data.meshes.new('body'); m.from_pydata(cv.tolist(), [], cf); bo = bpy.data.objects.new('body', m); sc.collection.objects.link(bo)
    bo.modifiers.new('c', 'COLLISION'); bo.collision.thickness_outer = .004; bo.collision.cloth_friction = 12
    m = bpy.data.meshes.new(name); m.from_pydata(P.tolist(), [], F.tolist()); g = bpy.data.objects.new(name, m); sc.collection.objects.link(g)
    vg = g.vertex_groups.new(name='pin'); vg.add([int(i) for i in np.nonzero(pin)[0]], 1, 'REPLACE')
    c = g.modifiers.new('cloth', 'CLOTH'); s = c.settings
    s.quality = 6; s.mass = .22; s.tension_stiffness = 12; s.compression_stiffness = 12; s.shear_stiffness = 4; s.bending_stiffness = .02
    s.tension_damping = 8; s.compression_damping = 8; s.air_damping = 2
    s.vertex_group_mass = 'pin'; s.pin_stiffness = 1
    c.collision_settings.distance_min = .004; c.collision_settings.collision_quality = 3
    c.point_cache.frame_start = 1; c.point_cache.frame_end = frames
    for fr in range(1, frames + 1): sc.frame_set(fr)
    e = g.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh()
    a = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', a); return a.reshape(-1, 3)


tights = B.fg == 'helper-tights'
torso_x = abs(j('uarmL')[0])
arm = lambda s: (j(f'uarm{s}'), j(f'larm{s}'))


def top(kind):
    bm = patch(tights, 1)
    hem = j('hips')[1] - .055
    cut(bm, (0, hem, 0), (0, -1, 0))
    for s, sg in (('L', 1), ('R', -1)):
        a, b = arm(s); d = b - a
        if kind == 'tee': cut(bm, a + d * .62, d, lambda c, sg=sg: c.x * sg > torso_x * .9)
        else: cut(bm, a + np.array([-.022 * sg, 0, 0]), (sg, .12, .0), lambda c, sg=sg: c.x * sg > torso_x * .45)
    n = j('neck')
    if kind == 'tee': cut(bm, n + [0, .012, 0], (0, 1, .42), lambda c: abs(c.x) < torso_x * .62)
    else: cut(bm, n + [0, -.028, 0], (0, 1, .85), lambda c: abs(c.x) < torso_x * .66)
    biggest_only(bm)
    return extract(bm)


def shorts():
    bm = patch(tights, 1)
    cut(bm, (0, j('hips')[1] + .065, 0), (0, 1, 0))
    y = j('ulegL')[1] + (j('llegL')[1] - j('ulegL')[1]) * .90
    cut(bm, (0, y, 0), (0, -1, 0)); 
    # hands hang near the hips in the rest pose: keep only leg/hip geometry
    dl = bm.verts.layers.deform.active; ban = {ID[f'{b}{s}'] for s in 'LR' for b in ('uarm', 'larm', 'hand', 'fingA', 'fingB', 'thumb')}
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if sum(x for k, x in v[dl].items() if k in ban) > .2], context='VERTS')
    biggest_only(bm); return extract(bm)


def loosen_top(P, F, W, J, kind):
    N = normals(P, F); y0, y1 = P[:, 1].min(), J[ID['uarmL']][1]
    t = np.clip((y1 - P[:, 1]) / (y1 - y0), 0, 1)
    armw = W[:, [ID['uarmL'], ID['uarmR'], ID['larmL'], ID['larmR']]].sum(1)
    d = .012 + .034 * t ** .7 + .026 * np.clip(armw * 1.2, 0, 1)
    P = P + N * d[:, None]
    # below the chest a loose top hangs: no cross-section may be narrower than the ribcage
    tor = armw < .25; cz = np.median(P[tor, 2]); a = np.arctan2(P[:, 0], P[:, 2] - cz); r = np.hypot(P[:, 0], P[:, 2] - cz)
    nb = 32; b = ((a + np.pi) / (2 * np.pi) * nb).astype(int) % nb; chest = (P[:, 1] > y1 - .22) & (P[:, 1] < y1 - .10) & tor
    R = np.array([r[chest & (b == i)].max() if (chest & (b == i)).any() else 0 for i in range(nb)]); R = np.where(R > 0, R, R[R > 0].mean())
    R = (np.roll(R, 1) + R * 2 + np.roll(R, -1)) / 4
    low = tor & (P[:, 1] < y1 - .14); k = np.clip((y1 - .14 - P[:, 1]) / .12, 0, 1); want = R[b] * (1.03 if kind == 'tee' else 1.0)
    g = np.where(low, np.maximum(r, r + (want - r) * k), r); P = P.copy(); P[:, 0] *= g / np.maximum(r, 1e-6); P[:, 2] = cz + (P[:, 2] - cz) * g / np.maximum(r, 1e-6)
    return smooth(P, F, 6)


def loosen_shorts(P, F, W, J):
    N = normals(P, F); t = np.clip((J[ID['ulegL']][1] + .03 - P[:, 1]) / .33, 0, 1)
    P = P + N * (.004 + .020 * t)[:, None]; P = P.copy()
    for s, sg in (('L', 1), ('R', -1)):
        m = P[:, 0] * sg > 0; a, b = J[ID[f'uleg{s}']], J[ID[f'lleg{s}']]; k = np.clip((a[1] - P[:, 1]) / (a[1] - b[1]), 0, 1); c = a + (b - a) * k[:, None]
        g = 1 + .52 * t; q = (P - c); q[:, 1] = 0; q *= (g - 1)[:, None]
        # flare outward and forward, not into the other leg
        q[:, 0] = np.where(q[:, 0] * sg < 0, q[:, 0] * .25, q[:, 0]); P[m] += q[m]
    return smooth(P, F, 8)


def tube(mask_faces, planes, offset, sub=0, keep=1, sm=2, where=None):
    bm = patch(mask_faces, sub)
    for co, no in planes: cut(bm, co, no, where)
    biggest_only(bm, keep); P, W, F = extract(bm)
    return np.array([smooth(p + normals(p, F) * offset, F, sm) for p in P]), W, F


res, t0 = {}, time.time()
def put(name, P, W, F, uv_kind): res.update({f'{name}_P': P.astype('f4'), f'{name}_W': W.astype('f4'), f'{name}_F': F.astype('i4')}); print(f'{time.time()-t0:5.1f}s {name}: {P.shape[1]} verts {len(F)} tris', flush=True)

cf = B.f[tights]; cu = np.unique(cf); rm = -np.ones(len(B.v), int); rm[cu] = range(len(cu)); cf = rm[cf]
sh = np.load(f'{outdir}/shorts.npz') if job in ('tee', 'tank') else None
for kind in ('tee', 'tank', 'shorts'):
    if kind != job: continue
    P, W, F = shorts() if kind == 'shorts' else top(kind)
    O = []
    for i, p in enumerate(P):
        q = loosen_shorts(p, F, W, joints[i]) if kind == 'shorts' else loosen_top(p, F, W, joints[i], kind)
        if kind == 'shorts': pin = q[:, 1] > q[:, 1].max() - .035
        else:
            pin = np.zeros(len(q), bool); n = joints[i][ID['neck']]; pin[(np.hypot(q[:, 0], q[:, 2] - n[2]) < .10) & (q[:, 1] > n[1] - .05)] = True
        col = (bodies[i][cu], cf.tolist())
        if sh is not None: col = (np.vstack([col[0], sh['shorts_P'][i]]), col[1] + (sh['shorts_F'] + len(cu)).tolist())
        q = simulate(q, F, col, pin, 26, kind)
        assert np.isfinite(q).all() and np.abs(q).max() < 3, (kind, i)
        O.append(smooth(q, F, 1, .4, rim=False))
    put(kind, np.array(O), W, F, kind)

body = B.fg == 'body'
for s, sg in (('L', 1), ('R', -1)):
    if job != 'trim': break
    kn, an, a, el, wr = j(f'lleg{s}'), j(f'foot{s}'), j(f'uarm{s}'), j(f'larm{s}'), j(f'hand{s}'); d = an - kn; fa = wr - el; ua = el - a
    side = lambda c, sg=sg: c.x * sg > 0
    leg = body & (B.v[B.f].mean(1)[:, 0] * sg > 0) & (B.v[B.f].mean(1)[:, 1] < 0)
    armf = body & (B.W[B.f].mean(1)[:, [ID[f'uarm{s}'], ID[f'larm{s}'], ID[f'hand{s}']]].sum(1) > .5)
    put(f'sock{s}', *tube(leg, [(kn + d * .12, -d), (an + d * .03, d)], .0045), 'tube')
    put(f'knee{s}', *tube(leg, [(kn - d * .20, -d), (kn + d * .20, d)], .005), 'tube')
    put(f'band{s}', *tube(armf, [(el + fa * .78, -fa), (el + fa * .97, fa)], .007), 'tube')
    put(f'sleeve{s}', *tube(armf, [(a + ua * .45, -ua), (el + fa * .5 - fa * 2, -fa), (el + fa * .97, fa)][:1] + [(el + fa * .97, fa)], .003), 'tube')
hd = body & (B.W[B.f].mean(1)[:, ID['head']] > .9)
if job == 'trim':
    top_y = V0[np.unique(B.f[hd])][:, 1].max()
    put('headband', *tube(hd, [((0, top_y - .062, .0), (0, 1, .16)), ((0, top_y - .098, 0), (0, -1, -.16))], .0075, sm=4), 'tube')
np.savez_compressed(f'{outdir}/{job}.npz', bones=np.array(mh.BONE_NAMES), joints=np.array(joints), **res)
