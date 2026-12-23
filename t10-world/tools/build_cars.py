"""Models the game's (brand-free) vehicles in Blender and packs them.  usage: build_cars.py <out folder>"""
import sys, json, math, os
import numpy as np, bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw, ImageFilter
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
ip = lambda x, xs, ys: float(np.interp(x, xs, ys))
def sm(x, xs, ys):                                      # smooth curve through points (monotone cubic)
    from scipy.interpolate import PchipInterpolator
    return float(PchipInterpolator(xs, ys, extrapolate=False)(min(max(x, xs[0]), xs[-1])))
# x: front = +, all metres.  hood/deck line, roof line, plan width, belt height
SPEC = {
 'sedan': dict(L=4.78, W=1.84, wb=2.82, wx=.02, R=.335, hood=[(-2.39, .80), (-2.30, .98), (-1.75, 1.02), (.92, .98), (1.6, .90), (2.2, .76), (2.39, .58)], roof=[(-1.86, 1.02), (-1.05, 1.36), (-.35, 1.455), (.18, 1.42), (1.06, .98)], belt=[(-2.39, .90), (-1.7, .95), (1.0, .90), (2.0, .80), (2.39, .64)], pil=(.93, -.12, -1.12, -1.55), col=0),
 'hatch': dict(L=4.18, W=1.78, wb=2.60, wx=.06, R=.32, hood=[(-2.09, .82), (-2.03, 1.0), (-1.9, 1.04), (1.0, 1.0), (1.5, .93), (1.95, .78), (2.09, .60)], roof=[(-2.0, 1.03), (-1.62, 1.40), (-.7, 1.50), (.22, 1.47), (1.14, 1.0)], belt=[(-2.09, .92), (-1.5, .98), (1.0, .93), (1.8, .82), (2.09, .66)], pil=(1.0, -.05, -1.02, -1.6)),
 'suv': dict(L=4.75, W=1.92, wb=2.80, wx=.05, R=.375, hood=[(-2.37, .95), (-2.32, 1.12), (-2.2, 1.16), (1.02, 1.14), (1.6, 1.08), (2.2, .96), (2.37, .74)], roof=[(-2.27, 1.16), (-1.98, 1.62), (-.9, 1.72), (.28, 1.68), (1.16, 1.14)], belt=[(-2.37, 1.04), (-1.6, 1.10), (1.0, 1.06), (2.0, .97), (2.37, .80)], pil=(1.02, .0, -1.0, -1.86)),
 'van': dict(L=5.35, W=2.0, wb=3.30, wx=.18, R=.35, hood=[(-2.67, 1.0), (-2.64, 1.15), (-2.6, 1.18), (1.72, 1.16), (2.1, 1.08), (2.5, .92), (2.67, .70)], roof=[(-2.63, 1.18), (-2.56, 2.02), (-1.6, 2.10), (.82, 2.06), (1.92, 1.16)], belt=[(-2.67, 1.05), (-1.6, 1.10), (1.6, 1.08), (2.3, .96), (2.67, .78)], pil=(1.72, .72, .70, .69), cargo=1),
 'pickup': dict(L=5.55, W=1.98, wb=3.45, wx=.1, R=.40, hood=[(-2.77, 1.02), (-2.72, 1.16), (-2.65, 1.18), (1.18, 1.18), (1.8, 1.14), (2.5, 1.04), (2.77, .80)], roof=[(-.86, 1.18), (-.66, 1.76), (-.2, 1.84), (.55, 1.80), (1.34, 1.18)], belt=[(-2.77, 1.12), (-1.6, 1.12), (1.2, 1.10), (2.3, 1.02), (2.77, .86)], pil=(1.20, .33, -.50, -.58), bed=1),
 'coupe': dict(L=4.72, W=1.90, wb=2.72, wx=-.02, R=.35, hood=[(-2.36, .82), (-2.28, 1.0), (-1.9, 1.05), (.62, .97), (1.5, .93), (2.2, .82), (2.36, .60)], roof=[(-1.98, 1.05), (-1.05, 1.30), (-.45, 1.36), (.02, 1.33), (.82, .97)], belt=[(-2.36, .90), (-1.5, .97), (.8, .90), (2.0, .84), (2.36, .68)], pil=(.70, -.72, -.74, -1.35)),
}
MAT = dict(paint=0, glass=1, black=2, rim=3, tire=4, lamp=5)
def body(n, s):
    L, W, wb, R = s['L'], s['W'], s['wb'], s['R']; Ra = R * 1.17; wf, wr = wb / 2 + s['wx'], -wb / 2 + s['wx']; hx, hy = zip(*s['hood']); rx, ry = zip(*s['roof']); bx, by = zip(*s['belt']); pA, pB, pC, pD = s['pil']; zb = .19 + (R - .32) * .9
    X = set(np.round(np.linspace(-L / 2, L / 2, 46), 3))
    for e in (pA, pB + .035, pB - .035, pC, pD, rx[0], rx[-1], rx[1], rx[-2]): X = {x for x in X if abs(x - e) > .035} | {round(e, 3)}
    for c in (wf, wr): X = {x for x in X if not (c - Ra - .02 < x < c + Ra + .02)} | {round(c + Ra * math.cos(a), 3) for a in np.linspace(0, math.pi, 13)}
    X = sorted(X); hw = lambda x: W / 2 * (1 - .115 * max(0, (abs(x) / (L / 2) - .55) / .45) ** 2.2 - (.10 * max(0, (abs(x) / (L / 2) - .93) / .07) ** 2)); rh = lambda x: sm(x, rx, ry) if rx[0] <= x <= rx[-1] else None
    S = []; nb, ng, nr = 11, 5, 6                                                  # rows: body side, side glass, roof half
    for x in X:
        w, zt, zl = hw(x), sm(x, hx, hy), sm(x, bx, by); zl = min(zl, zt - .015); g = rh(x); end = max(0, (abs(x) / (L / 2) - .90) / .10); bot = zb + .10 * end ** 2 + (.05 if n != 'coupe' else .0); row = []
        for t in np.linspace(0, 1, nb): z = bot + (zl - bot) * t; k = 1 - .055 * (1 - t) ** 3 - .030 * max(0, (t - .62) / .38) ** 1.6 - .012 * (abs(t - .60) < .06) * 0 + (.012 if .56 < t < .72 else 0); row.append((x, w * k, z))
        gz = max(0, (g or zt) - zt); wb_ = row[-1][1]; topy = w * (.955 if n == 'van' else .80 if n in ('suv', 'pickup') else .74); f = min(1, gz / (.30 if n != 'van' else .5)); f = f * f * (3 - 2 * f)
        ye, ze = wb_ * (1 - f) * .80 + f * min(topy, wb_ * .97), (zl + (zt - zl) * .62) * (1 - f) + f * ((g or zt) - .055 - .02 * f)
        for t in np.linspace(0, 1, ng + 1)[1:]: bul = math.sin(t * math.pi) * .022 * f; row.append((x, wb_ + (ye - wb_) * t + bul, zl + (ze - zl) * t))
        zc = g if g and g > zt else zt
        for t in np.linspace(0, 1, nr + 1)[1:]: row.append((x, ye * (1 - t), ze + (zc - ze) * math.sin(t * math.pi / 2)))
        S.append(row)
    S = np.array(S); m = S.shape[1]                                                 # curve windshield, nose and tail in plan
    for i, x in enumerate(X):
        y = np.abs(S[i, :, 1]) / (W / 2); q = np.zeros(m); u = abs(x) / (L / 2)
        if x > pA - .9 and x < pA + .3 and n != 'x': q += -.10 * (y ** 2) * (np.arange(m) >= nb)
        q += -np.sign(x) * (.24 if x > 0 else .15) * np.clip((u - .72) / .28, 0, 1) ** 1.5 * y ** 3; S[i, :, 0] += q
    V, F, M = [], [], []; idx = {}
    def vid(i, j, sg):
        if j == m - 1: sg = 1
        k = (i, j, sg)
        if k not in idx: p = S[i, j]; idx[k] = len(V); V.append((p[0], p[1] * sg, p[2]))
        return idx[k]
    for c in (wf, wr):                                                              # snap body side to the wheel arches
        for i, x in enumerate(X):
            dx = X[i] - c
            if abs(dx) <= Ra + .002:
                za = R + math.sqrt(max(0, Ra * Ra - dx * dx)); zs = S[i, :nb, 2]; j = int(np.argmin(np.abs(zs - za))); j = max(j, 1); S[i, j, 2] = za; lo = np.linspace(zs[0], za, j + 1); S[i, :j + 1, 2] = lo if za > zs[0] + .02 else zs[:j + 1]; up = np.linspace(za, zs[nb - 1], nb - j); S[i, j:nb, 2] = up
                for jj in range(1, nb): pass
    def inarch(p): return any((p[0] - c) ** 2 + (p[2] - R) ** 2 < (Ra * .985) ** 2 for c in (wf, wr))
    for i in range(len(X) - 1):
        xm = (X[i] + X[i + 1]) / 2; gm = (rh(xm) or 0) - sm(xm, hx, hy)
        for j in range(m - 1):
            c = (S[i, j] + S[i + 1, j] + S[i, j + 1] + S[i + 1, j + 1]) / 4
            if j < nb - 1 and (inarch(c) or any((q[0] - w) ** 2 + (q[2] - R) ** 2 < (Ra * .965) ** 2 for q in (S[i, j], S[i + 1, j], S[i, j + 1], S[i + 1, j + 1]) for w in (wf, wr))): continue
            mt = 'paint'
            if gm > .02:
                if nb - 1 <= j < nb - 1 + ng:                                      # side windows with pillars
                    jj = j - (nb - 1); h = gm
                    if h > .16 and pD < xm < pA - .02 and not (pB - .036 < xm < pB + .036) and not (pC - .03 < xm < pC + .0) : mt = 'glass' if jj < ng - 1 or h < .30 else 'black'
                    elif h > .16 and pD < xm < pA: mt = 'black'
                    if s.get('cargo') and xm < pB: mt = 'paint'
                elif j >= nb - 1 + ng and (xm > rx[-2] or xm < rx[1]):
                    mt = 'glass' if j > nb - 1 + ng else 'paint'
                    if s.get('cargo') and xm < 0: mt = 'glass' if .3 < (S[i, j, 2] - 1.18) / .9 < .9 and j > nb + ng else 'paint'
            if s.get('bed') and rx[0] - .02 > xm > -L / 2 + .09 and j >= nb - 1 + 1: continue
            for sg in (1, -1):
                q = [vid(i, j, sg), vid(i + 1, j, sg), vid(i + 1, j + 1, sg), vid(i, j + 1, sg)]
                if len(set(q)) < 3: continue
                F.append(q if sg < 0 else q[::-1]); M.append(MAT[mt])
    for i, d in ((0, 1), (len(X) - 1, 0)):                                          # nose and tail caps
        for j in range(m - 1):
            a, b, c, e = vid(i, j, 1), vid(i, j + 1, 1), vid(i, j + 1, -1), vid(i, j, -1); q = [a, b, c, e] if j + 1 < m - 1 else [a, b, e]; F.append(q[::-1] if d else q); M.append(0)
    def box(c, sz, mt, rot=0, bev=.0): 
        b = len(V); h = np.array(sz) / 2
        for a in ((-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1), (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)): p = np.array(a) * h; V.append(tuple(np.array(c) + [p[0] * math.cos(rot) - p[1] * math.sin(rot), p[0] * math.sin(rot) + p[1] * math.cos(rot), p[2]]))
        for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): F.append([b + k for k in f]); M.append(MAT[mt])
    def ysurf(x, z):
        i = min(max(int(np.searchsorted(X, x)) - 1, 0), len(X) - 2); u = (x - X[i]) / (X[i + 1] - X[i]); f = lambda k: float(np.interp(z, S[k, :nb, 2], S[k, :nb, 1])); return f(i) * (1 - u) + f(i + 1) * u
    for c in (wf, wr):                                                              # wheel wells
        a0 = math.asin(max(-.95, min(.95, (zb + .012 - R) / Ra)))
        for sg in (1, -1):
            b = len(V); N_ = 26; y1 = hw(c) - .36
            for k in range(N_ + 1): a = a0 + (math.pi - 2 * a0) * k / N_; x, z = c + Ra * math.cos(a), max(R + Ra * math.sin(a), zb); V.append((x, sg * (ysurf(x, max(z, zb + .06)) - .05), z)); V.append((x, sg * y1, z))
            for k in range(N_): q = [b + 2 * k, b + 2 * k + 1, b + 2 * k + 3, b + 2 * k + 2]; F.append(q if sg > 0 else q[::-1]); M.append(2)
            b2 = len(V); V.append((c, sg * y1, R)); 
            for k in range(N_): q = [b2, b + 2 * k + 3, b + 2 * k + 1]; F.append(q if sg > 0 else q[::-1]); M.append(2)
    for c in (wf, wr):                                                              # rolled fender lips around the arches
        a0 = math.asin(max(-.95, min(.95, (zb + .012 - R) / (Ra * 1.0))))
        for sg in (1, -1):
            b = len(V); N_ = 30; ring = ((Ra * .945, -.055, 2), (Ra * .95, .012, 0), (Ra * .99, .019, 0), (Ra * 1.07, .015, 0), (Ra * 1.17, .008, 0), (Ra * 1.29, .004, 0), (Ra * 1.42, .0015, 0)); K = len(ring)
            for k in range(N_ + 1):
                a = a0 + (math.pi - 2 * a0) * k / N_
                for r_, off, _ in ring: x = c + r_ * math.cos(a); z = max(R + r_ * math.sin(a), float(np.interp(x, X, S[:, 0, 2])) + .004); V.append((x, sg * (ysurf(x, max(z, zb + .06)) + off), z))
            for k in range(N_):
                for j in range(K - 1): q = [b + k * K + j, b + k * K + j + 1, b + (k + 1) * K + j + 1, b + (k + 1) * K + j]; F.append(q[::-1] if sg > 0 else q); M.append(2 if j == 0 else 0)
    box((0, 0, zb + .10), (L * .93, W * .80, .06), 'black')                             # floor
    if s.get('bed'):
        x0, x1, w = -L / 2 + .10, rx[0] - .02, W / 2 - .13; box(((x0 + x1) / 2, 0, .78), (x1 - x0, 2 * w, .04), 'black')
        for sg in (1, -1): box(((x0 + x1) / 2, sg * (w + .02), .97), (x1 - x0, .05, .40), 'black'); box(((x0 + x1) / 2, sg * (w + .06), 1.17), (x1 - x0, .10, .03), 'paint')
        box((x0 - .02, 0, .97), (.05, 2 * w, .40), 'black'); box((x1 + .01, 0, 1.0), (.04, 2 * w, .46), 'paint')
    zm = sm(pA - .10, bx, by) + .10
    for sg in (1, -1): box((pA - .13, sg * (hw(pA) + .055), zm), (.085, .19, .125), 'paint', sg * -.12); box((pA - .105, sg * (hw(pA) - .03), zm - .055), (.05, .10, .04), 'black')
    if not s.get('cargo'): box((rx[1] + .22, 0, ry[1] + .075), (.15, .03, .05), 'paint')
    for sg in (1, -1):
        for hxp in ([pB - .12, pC - .10] if pC < pB - .1 else [pB + .12 if n != 'van' else .86]): zz = sm(hxp, bx, by) - .13; box((hxp + .02, sg * (hw(hxp) * .985 + .012), zz), (.17, .022, .026), 'paint')
    return V, F, M, dict(L=L, W=W, H=max(ry), R=R, wf=wf, wr=wr, tw=W / 2 - .135, hood=hy[3], seat=[(pA + pB) / 2 - .28, .38, .5])
def smooth_mesh(name, V, F, M, bevel=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F); me.validate(); 
    for k in range(6): me.materials.append(bpy.data.materials.new(name + str(k)))
    for p, k in zip(me.polygons, M): p.material_index = k; p.use_smooth = True
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0015); bm.to_mesh(me); bm.free()
    if bevel: md = ob.modifiers.new('b', 'BEVEL'); md.width = .012; md.segments = 1; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(52); md.harden_normals = False
    md = ob.modifiers.new('n', 'WEIGHTED_NORMAL'); md.keep_sharp = True; return ob
def evaluated(ob, ratio=1):
    if ratio < 1: d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = ratio
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles(); co = np.array([v.co for v in me.vertices]); T = [(tuple(t.vertices), tuple(tuple(n) for n in t.split_normals), t.material_index) for t in me.loop_triangles]; ev.to_mesh_clear()
    if ratio < 1: ob.modifiers.remove(d)
    return co, T
ATL = dict(side=(0, 0, 1, .34), front=(0, .35, .5, .33), rear=(.5, .35, .5, .33), top=(0, .69, 1, .31))
def uvof(p, n, s):
    L, W, H = s['L'], s['W'], s['H']; a = np.abs(n)
    if a[0] > .60 and a[0] >= a[1] * .9 and abs(p[0]) > L * .30: u0, v0, w, h = ATL['front' if n[0] > 0 else 'rear']; return u0 + (.5 + p[1] / W * .96 * (1 if n[0] > 0 else -1)) * w, v0 + (1 - p[2] / H * .97) * h
    if a[1] > a[2] * .95: u0, v0, w, h = ATL['side']; return u0 + (.5 + p[0] / L * .98) * w, v0 + (1 - p[2] / H * .97) * h
    u0, v0, w, h = ATL['top']; return u0 + (.5 + p[0] / L * .98) * w, v0 + (.5 + p[1] / W * .96) * h
blob = bytearray(); meta = {}
def put(a):
    global blob; blob += b'\0' * (-len(blob) % 4); o = len(blob); blob += a.tobytes(); return o
def pack(co, T, uvf, ao):
    key = {}; P, N, U, C, I = [], [], [], [], []
    for vs, ns, mt in T:
        fn = np.mean(ns, 0); fn /= np.linalg.norm(fn) + 1e-9; pc = co[list(vs)].mean(0)
        for v, n in zip(vs, ns):
            u = uvf(co[v], fn, pc); k = (v, tuple(np.round(n, 2)), mt, round(u[0], 3), round(u[1], 3))
            if k not in key: key[k] = len(P); P.append(co[v]); N.append(n); U.append(u); C.append((mt, ao(co[v], n)))
            I.append(key[k])
    P = np.array(P); N = np.array(N); P3 = np.c_[P[:, 0], P[:, 2], -P[:, 1]]; N3 = np.c_[N[:, 0], N[:, 2], -N[:, 1]]                       # Blender z-up -> game y-up
    return dict(n=len(P), ni=len(I), p=put(np.round(P3 * 2000).astype(np.int16)), nn=put(np.round(np.c_[N3, np.zeros(len(N3))] * 127).astype(np.int8)), uv=put(np.round(np.clip(np.array(U), 0, 1) * 65535).astype(np.uint16)), c=put(np.array([(m * 40, int(a * 255)) for m, a in C], np.uint8)), i=put(np.array(I, np.uint16)))
def aofn(obs):
    tr = [BVHTree.FromPolygons([Vector(v) for v in co], [t[0] for t in T]) for co, T in obs]; rs = np.random.default_rng(1); D = rs.normal(size=(20, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); cache = {}
    def f(p, n):
        k = tuple(np.round(p, 2)) + tuple(np.round(n, 1))
        if k in cache: return cache[k]
        n = np.array(n); h = t = 0
        for d in D:
            d = d if d @ n > 0 else -d; w = d @ n; t += w; o = Vector(p + n * .012); hit = d[2] < 0 and (p[2] + .02) / -d[2] < .9
            if not hit: hit = any(b.ray_cast(o, Vector(d), .9)[0] is not None for b in tr)
            h += w * (0 if hit else 1)
        cache[k] = r = .12 + .88 * (h / t if t else 1) ** .8; return r
    return f
def wheel(R, W=.215, spokes=5):
    V, F, M = [], [], []; seg = 36; Ri = R * .69
    def face(pts, want, mt):
        a, b_, c_ = (np.array(V[k]) for k in pts[:3]); nn = np.cross(b_ - a, c_ - a)
        if np.linalg.norm(nn) < 1e-9 and len(pts) > 3: nn = np.cross(c_ - a, np.array(V[pts[3]]) - a)
        F.append(list(pts) if nn @ want > 0 else list(pts)[::-1]); M.append(mt)
    prof = [(Ri * .5, -W * .40, 2), (Ri * .97, -W * .45, 4), (R * .82, -W * .5, 4), (R * .93, -W * .475, 4), (R * .985, -W * .39, 4), (R, -W * .25, 4), (R, W * .25, 4), (R * .985, W * .39, 4), (R * .93, W * .475, 4), (R * .82, W * .5, 4), (Ri * 1.035, W * .462, 4),
            (Ri * 1.03, W * .487, 3), (Ri * .985, W * .49, 3), (Ri * .95, W * .455, 3), (Ri * .925, W * .34, 3), (Ri * .91, -W * .02, 3), (Ri * .905, -W * .04, 2), (Ri * .60, -W * .04, 2), (Ri * .60, W * .02, 3), (Ri * .20, W * .03, 3)]
    n = len(prof)
    for k in range(seg):
        a = k / seg * math.tau
        for r, y, _ in prof: V.append((math.cos(a) * r, y, math.sin(a) * r))
    for k in range(seg):
        am = (k + .5) / seg * math.tau; rad = np.array([math.cos(am), 0, math.sin(am)])
        for j in range(n - 1):
            a, b = k * n + j, ((k + 1) % seg) * n + j; rm, ym = (prof[j][0] + prof[j + 1][0]) / 2, (prof[j][1] + prof[j + 1][1]) / 2; mt = prof[j + 1][2]
            want = rad * (rm - R * .84) + np.array([0, ym * .9, 0]) if j < 10 else (np.array([0, 1, 0]) * .8 - rad * .6 if j != 17 else rad)
            face((a, b, b + 1, a + 1), want, mt)
    for sp in range(spokes):                                                        # five twin spokes, dished
        for off in (-.17, .17):
            a = sp / spokes * math.tau + math.pi / 2 + off; ca, sa = math.cos(a), math.sin(a); b = len(V); ax = np.array([ca, 0, sa]); si = np.array([-sa, 0, ca])
            for r, w, y in ((Ri * .10, R * .055, W * .30), (Ri * .55, R * .062, W * .37), (Ri * .955, R * .075, W * .44)):
                for sg, dy in ((-1, -.045), (-1, -.006), (-.62, 0), (.62, 0), (1, -.006), (1, -.045)): V.append(tuple(ax * r + si * w * sg + np.array([0, y + dy, 0])))
            for h in (0, 6):
                for q, wd in ((0, -si), (1, -si + np.array([0, 1, 0])), (2, np.array([0, 1, 0])), (3, si + np.array([0, 1, 0])), (4, si)): face((b + h + q, b + h + q + 1, b + h + q + 7, b + h + q + 6), wd, 3)
    b = len(V)
    for r, y in ((Ri * .25, W * .22), (Ri * .25, W * .345), (Ri * .20, W * .375)):
        for k in range(18): a = k / 18 * math.tau; V.append((math.cos(a) * r, y, math.sin(a) * r))
    V.append((0, W * .39, 0))
    for k in range(18):
        k2 = (k + 1) % 18; am = (k + .5) / 18 * math.tau; rad = np.array([math.cos(am), 0, math.sin(am)])
        for h in (0, 18): face((b + h + k, b + h + k2, b + h + 18 + k2, b + h + 18 + k), rad + np.array([0, .4, 0]), 3)
        face((b + 36 + k, b + 36 + k2, b + 54), np.array([0, 1, 0]), 2)
    return V, F, M
def atlas(n, s, inf):
    S = 1024; im = Image.new('RGBA', (S, S), (255, 255, 255, 255)); d = ImageDraw.Draw(im); L, W, H = inf['L'], inf['W'], inf['H']
    def mp(k): u0, v0, w, h = ATL[k]; return (lambda a, z: ((u0 + (.5 + (a / L * .98 if k in ('side', 'top') else a / W * .96)) * w) * S, (v0 + ((1 - z / H * .97) if k != 'top' else (.5 + z / W * .96)) * h) * S))
    G = (26, 26, 28, 0); line = (58, 58, 60, 255); pA, pB, pC, pD = s['pil']; bx, by = zip(*s['belt']); q = mp('side'); zb = .19 + (s['R'] - .32) * .9 + .03
    def pl(pts, w=3, c=line): d.line([q(*p) for p in pts], fill=c, width=w, joint='curve')
    for a, b in ([(pA - .02, pB), (pB, pC - .02)] if pC < pB - .1 else [(pA - .02, pB)]): z1 = sm((a + b) / 2, bx, by); pl([(a + .12, z1), (a + .13, zb + .22), (a + .02, zb + .12), (b, zb + .12), (b, z1)])
    if n == 'van': pl([(pB, 1.95), (pB, zb + .12)]); pl([(-.75, 1.95), (-.75, zb + .12)]); pl([(-.75, 1.0), (.7, 1.0)], 4)
    d.rectangle([q(-L / 2, zb + .055)[0], q(0, zb + .055)[1], q(L / 2, 0)[0], q(0, 0)[1]], fill=G); fx = -1.62 if n != 'pickup' else -1.0; pl([(fx, by[1] - .22), (fx + .14, by[1] - .22), (fx + .14, by[1] - .36), (fx, by[1] - .36), (fx, by[1] - .22)], 2)
    for sg in (1, -1): x0 = sg * (L / 2 - .20); z = (.70 if n in ('sedan', 'hatch', 'coupe') else .88) + (.12 if sg < 0 else 0); c = (250, 250, 252, 0) if sg > 0 else (214, 14, 12, 0); d.polygon([q(sg * L / 2, z + .07), q(x0 - sg * .16, z + .085), q(x0 - sg * .02, z - .03), q(sg * L / 2, z - .06)], fill=c); d.rectangle(sorted([q(sg * (L / 2 - .62), .52)[0], q(sg * (L / 2 - .52), .52)[0]]) and [min(q(sg * (L / 2 - .62), .52)[0], q(sg * (L / 2 - .52), .52)[0]), q(0, .54)[1], max(q(sg * (L / 2 - .62), .52)[0], q(sg * (L / 2 - .52), .52)[0]), q(0, .50)[1]], fill=(230, 120, 20, 0) if sg > 0 else (170, 16, 12, 0))
    f = mp('front'); hz = inf['hood']; up = .30 if n in ('sedan', 'hatch', 'coupe') else .46
    def rr(k, a0, z0, a1, z1, c, r=6): x0, y0 = k(min(a0, a1), max(z0, z1)); x1, y1 = k(max(a0, a1), min(z0, z1)); d.rounded_rectangle([x0, y0, x1, y1], r, fill=c)
    zl = {'sedan': .66, 'hatch': .70, 'coupe': .68, 'suv': .86, 'van': .88, 'pickup': .94}[n]; hwd = W * .5
    for sg in (1, -1):
        p = [f(sg * hwd * .98, zl + .075), f(sg * hwd * .52, zl + .035), f(sg * hwd * .50, zl - .045), f(sg * hwd * .86, zl - .065), f(sg * hwd * .99, zl - .02)]; d.polygon(p, fill=(18, 18, 20, 0)); 
        for t in (.62, .76, .89): x, y = f(sg * hwd * t, zl - .008 + .02 * (t - .6)); r = 9; d.ellipse([x - r, y - r, x + r, y + r], fill=(252, 252, 255, 0))
        d.line([f(sg * hwd * .54, zl - .040), f(sg * hwd * .86, zl - .056)], fill=(252, 252, 255, 0), width=4); rr(f, sg * hwd * .62, .30, sg * hwd * .86, .40, G, 5)
    rr(f, -hwd * .46, zl - .11, hwd * .46, zl + .05, G, 10); 
    for k in range(5): z = zl - .09 + k * .03; d.line([f(-hwd * .44, z), f(hwd * .44, z)], fill=(120, 122, 126, 0), width=2)
    rr(f, -hwd * .56, .27 + (zl - .66) * .4, hwd * .56, .40 + (zl - .66) * .5, G, 8); 
    from PIL import ImageFont
    def plate(k, z):
        rr(k, -.155, z - .078, .155, z + .078, (236, 236, 232, 0), 3); x0, y0 = k(-.155, z + .078); x1, y1 = k(.155, z - .078); d.rectangle([min(x0, x1), y0, max(x0, x1), y0 + 6], fill=(22, 52, 120, 0))
        try: ft = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
        except Exception: ft = ImageFont.load_default()
        t = Image.new('RGBA', (60, 26), (236, 236, 232, 0)); ImageDraw.Draw(t).text((30, 14), 'T10', fill=(20, 40, 96, 0), font=ft, anchor='mm'); im.paste(t, (int((x0 + x1) / 2 - 30), int((y0 + y1) / 2 - 9)))
    plate(f, .47 + (zl - .66) * .55); r = mp('rear'); zt = {'sedan': .84, 'hatch': .86, 'coupe': .84, 'suv': 1.0, 'van': .95, 'pickup': .98}[n]
    for sg in (1, -1):
        if n == 'coupe':
            for k in range(3): rr(r, sg * hwd * (.40 + k * .19), zt - .07, sg * hwd * (.55 + k * .19), zt + .05, (206, 12, 10, 0), 4)
        elif n in ('van', 'pickup', 'suv'): rr(r, sg * hwd * .80, zt - .14, sg * hwd * .99, zt + .16, (206, 12, 10, 0), 8); rr(r, sg * hwd * .82, zt - .07, sg * hwd * .97, zt - .01, (236, 236, 232, 0), 4)
        else: d.polygon([r(sg * hwd * .99, zt + .07), r(sg * hwd * .50, zt + .055), r(sg * hwd * .52, zt - .035), r(sg * hwd * .99, zt - .075)], fill=(206, 12, 10, 0)); rr(r, sg * hwd * .56, zt - .015, sg * hwd * .70, zt + .02, (236, 236, 232, 0), 3)
        rr(r, sg * hwd * .70, .34, sg * hwd * .92, .38, (150, 14, 12, 0), 3)
    plate(r, zt - .12 if n not in ('van', 'pickup') else .60); rr(r, -hwd * .8, .20, hwd * .8, .33, G, 8); d.line([r(-hwd * .72, zt + .10), r(-hwd * .70, .50), r(hwd * .70, .50), r(hwd * .72, zt + .10)], fill=line, width=3)
    t = mp('top'); w = W * .43; d.line([t(L / 2 - .16, -w), t(pA + .02, -w), t(pA + .02, w), t(L / 2 - .16, w)], fill=line, width=3)
    if n in ('sedan', 'coupe'): d.line([t(-L / 2 + .04, -w), t(s['roof'][0][0] - .02, -w), t(s['roof'][0][0] - .02, w), t(-L / 2 + .04, w)], fill=line, width=3)
    im.save(f'{OUT}/{n}.webp', quality=88, method=5, exact=True)
def bigbox(n):
    """bus and box truck"""
    V, F, M = [], [], []; bus = n == 'bus'; L, W, H, R = (11.2, 2.5, 3.05, .48) if bus else (7.2, 2.35, 3.2, .45); z0 = .38; wf, wr = (L / 2 - 2.5, -L / 2 + 3.0) if bus else (L / 2 - 1.05, -L / 2 + 1.7)
    def bx(x0, x1, z0, z1, w, mt, taper=0):
        b = len(V)
        for x, tp in ((x0, 0), (x1, taper)):
            for y, z in ((-w / 2, z0), (w / 2, z0), (w / 2, z1 - tp), (-w / 2, z1 - tp)): V.append((x, y, z))
        for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): F.append([b + k for k in f]); M.append(MAT[mt])
    if bus: bx(-L / 2, L / 2 - 1.5, z0, H, W, 'paint'); bx(L / 2 - 1.5, L / 2, z0, 1.65, W * .90, 'paint', .28)
    else: bx(-L / 2, L / 2 - 2.05, .95, H, W, 'paint'); bx(L / 2 - 1.95, L / 2 - .95, z0, 2.25, W * .93, 'paint'); bx(L / 2 - .95, L / 2, z0, 1.40, W * .88, 'paint', .22); bx(-L / 2, L / 2 - 2, .62, .95, W * .5, 'black')
    for sg in (1, -1):
        if bus:
            for k in range(9): x = -L / 2 + .45 + k * 1.0; bx(x, x + .86, 1.75, 2.45, 0, 'black'); V[-8:] = [(v[0], sg * (W / 2 + .008) + (.0 if i % 4 in (0, 3) else sg * .012) * 0 + (0 if True else 0), v[2]) for i, v in enumerate(V[-8:])]; F[-6:] = [[len(V) - 8 + k for k in ((0, 4, 7, 3) if sg > 0 else (0, 3, 7, 4))]]; M[-6:] = [1]
            for z in (1.0, 1.35): bx(-L / 2 + .02, L / 2 - 1.5, z, z + .05, 0, 'black'); V[-8:] = [(v[0], sg * (W / 2 + .010), v[2]) for v in V[-8:]]; F[-6:] = [[len(V) - 8 + k for k in ((0, 4, 7, 3) if sg > 0 else (0, 3, 7, 4))]]; M[-6:] = [2]
        else: bx(L / 2 - 1.8, L / 2 - 1.05, 1.42, 2.02, 0, 'black'); V[-8:] = [(v[0], sg * (W * .93 / 2 + .008), v[2]) for v in V[-8:]]; F[-6:] = [[len(V) - 8 + k for k in ((0, 4, 7, 3) if sg > 0 else (0, 3, 7, 4))]]; M[-6:] = [1]
    xw = L / 2 - 1.5 if bus else L / 2 - .95; ww = W * .84; b = len(V); V += [(xw + .008, -ww / 2, 1.72 if bus else 1.44), (xw + .008, ww / 2, 1.72 if bus else 1.44), (xw + .008, ww / 2, 2.6 if bus else 2.08), (xw + .008, -ww / 2, 2.6 if bus else 2.08)]; F.append([b, b + 1, b + 2, b + 3]); M.append(1)
    for sg in (1, -1):
        for x, z, wd, h, mt, y in ((L / 2 + .008, .95, .26, .20, 5, W * .33), (-L / 2 - .008, 1.05 if bus else 1.15, .22, .22, 6, W * .42), (L / 2 + .008, .52, .9, .14, 2, W * .22)): b = len(V); s_ = 1 if x > 0 else -1; V += [(x, sg * y - wd / 2, z - h / 2), (x, sg * y + wd / 2, z - h / 2), (x, sg * y + wd / 2, z + h / 2), (x, sg * y - wd / 2, z + h / 2)]; F.append([b, b + 1, b + 2, b + 3] if s_ > 0 else [b + 3, b + 2, b + 1, b]); M.append(5 if mt == 5 else 5 if mt == 6 else 2)
    return V, F, M, dict(L=L, W=W, H=H, R=R, wf=wf, wr=wr, tw=W / 2 - .17, hood=1.5, seat=[wf - .4 if bus else L / 2 - 1.5, .5, 1.0], big=1)
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); only = sys.argv[2].split(',') if len(sys.argv) > 2 else list(SPEC) + ['bus', 'truck']
    for n in only:
        V, F, M, inf = body(n, SPEC[n]) if n in SPEC else bigbox(n); ob = smooth_mesh(n, V, F, M); co, T = evaluated(ob); wv = wheel(inf['R'], .215 if n in SPEC else .28); wo = smooth_mesh(n + 'w', *wv, bevel=False); wc, WT = evaluated(wo); ao = aofn([(co, T)]); wuv = lambda p, n_, pc: (.5, .5)
        big = 1 if 'big' in inf else 0; uvf = (lambda p, n_, pc: uvof(p, n_, inf)) if not big else (lambda p, n_, pc: (.2, .02)); lods = [pack(co, T, uvf, ao)]
        for r in (.30, .075) if not big else (.6, .4): c2, T2 = evaluated(ob, r); lods.append(pack(c2, T2, uvf, ao))
        w2, WT2 = evaluated(wo, .16); meta[n] = dict(lod=lods, wheel=[pack(wc, WT, wuv, lambda p, q: 1 if p[1] > .05 else .5), pack(w2, WT2, wuv, lambda p, q: .8)], **{k: v for k, v in inf.items()}); print(n, [l['ni'] // 3 for l in lods], [l['ni'] // 3 for l in meta[n]['wheel']], flush=True)
        if n in SPEC: atlas(n, SPEC[n], inf)
    open(f'{OUT}/cars.bin', 'wb').write(blob); json.dump(meta, open(f'{OUT}/cars.json', 'w'), separators=(',', ':')); print(len(blob))
