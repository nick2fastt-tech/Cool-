"""Lighter versions of the scanned objects. Only new triangle lists: they reuse the points that are already in each .glb.
near = what phones show up close (only for very detailed scans), far = from a few steps away or in large numbers."""
import multiprocessing, json, struct, ctypes, glob, os, numpy as np
from scipy.spatial import cKDTree
from meshoptimizer._loader import lib
z, f, p_, u32 = ctypes.c_size_t, ctypes.c_float, ctypes.c_void_p, ctypes.c_uint
lib.meshopt_simplifyWithAttributes.argtypes = [p_, p_, z, p_, z, z, p_, z, p_, z, p_, z, f, u32, p_]; lib.meshopt_simplifyWithAttributes.restype = z
lib.meshopt_simplifySloppy.argtypes = [p_, p_, z, p_, z, z, z, f, p_]; lib.meshopt_simplifySloppy.restype = z
q = lambda a: a.ctypes.data_as(p_)
def simplify(I, V, A, W, want, err):
    d = np.zeros(len(I), np.uint32); e = np.zeros(1, np.float32); k = lib.meshopt_simplifyWithAttributes(q(d), q(I), len(I), q(V), len(V), 12, q(A), A.shape[1] * 4, q(W), len(W), None, want, err, 0, q(e)); return d[:k]
def sloppy(I, V, want):
    d = np.zeros(len(I), np.uint32); e = np.zeros(1, np.float32); k = lib.meshopt_simplifySloppy(q(d), q(I), len(I), q(V), len(V), 12, want, 1.0, q(e)); return d[:k]
def cloud(I, V, U, n=8000):
    a, b, c = (I[k::3] for k in range(3)); ar = np.linalg.norm(np.cross(V[b] - V[a], V[c] - V[a]), axis=1); g = np.random.default_rng(3); t = g.choice(len(ar), n, p=ar / ar.sum()); u, v = np.sqrt(g.random(n))[:, None], g.random(n)[:, None]; f = lambda X: X[a[t]] * (1 - u) + X[b[t]] * u * (1 - v) + X[c[t]] * u * v; return f(V), f(U)
class Judge:
    """compares a light version with the original: how much of it is gone, and how much shows the wrong piece of the texture"""
    def __init__(s, I, V, U): s.V, s.U, s.s = V, U, float(np.linalg.norm(V.max(0) - V.min(0))); s.p, s.t = cloud(I, V, U); s.b = s.wrong(*cloud(I, V, U, 7999)) # what even the original would get
    def wrong(s, p, t): d, k = cKDTree(p).query(s.p); return float((d > s.s * .035).mean()), float((np.abs(t[k] - s.t).max(1) > .09).mean())
    def __call__(s, d):
        if len(d) < 12: return 9.
        a, b = s.wrong(*cloud(d, s.V, s.U)); return max(a / .012, max(0., b - s.b[1]) / .07)
T = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def glb(path):
    b = open(path, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]; J = json.loads(b[20:20 + n]); return J, b[20 + n + 8:]
def acc(J, B, i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = np.dtype(T[a['componentType']]); k = N[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or t.itemsize * k; r = np.lib.stride_tricks.as_strided(np.frombuffer(B, np.uint8)[o:], (a['count'], t.itemsize * k), (st, 1)).copy().view(t).reshape(a['count'], k).astype(np.float32 if a['type'] != 'SCALAR' else np.uint32)
    return r / np.iinfo(t).max if a.get('normalized') else r
def work(path):
    name = os.path.basename(path)[:-4]; J, B = glb(path); P = [(mi, pi, p) for mi, m in enumerate(J['meshes']) for pi, p in enumerate(m['primitives'])]; tot = sum(J['accessors'][p['indices']]['count'] // 3 for _, _, p in P); rows = {}; far = max(700, min(1100, tot * .26)); s0 = s1 = 0
    if tot < 1500: return name, None
    for mi, pi, p in P:
        I = acc(J, B, p['indices']).ravel().astype(np.uint32); V = np.ascontiguousarray(acc(J, B, p['attributes']['POSITION'])); n = len(I) // 3; nn = acc(J, B, p['attributes']['NORMAL']) if 'NORMAL' in p['attributes'] else np.zeros((len(V), 3), np.float32); uv = acc(J, B, p['attributes']['TEXCOORD_0'])[:, :2] if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(V), 2), np.float32); # points that only differ in their normal are one point: otherwise a scan is just loose triangles
        size = max(1e-6, float((V.max(0) - V.min(0)).max())); key = np.concatenate([np.round(V / size * 32000), np.round(uv * 8192)], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); av = np.zeros((len(first), 3), np.float32); np.add.at(av, inv, nn.astype(np.float32)); av /= np.maximum(1e-9, np.linalg.norm(av, axis=1, keepdims=True)); V0 = V; I = inv[I].astype(np.uint32); V = np.ascontiguousarray(V[first]); uv = uv[first]; nn = av
        A = np.ascontiguousarray(np.concatenate([nn, uv], 1).astype(np.float32)); W = np.array([.3] * 3 + [.8] * 2, np.float32); r = []; J1 = Judge(I, V, uv)
        for share, on in ((5200 / tot, tot > 7000), (far / tot, True)):
            if not on: r.append(None); continue
            want = max(12, int(n * share)) * 3; d = simplify(I, V, A, W, want, .25)
            if len(d) > want * 1.5: d = simplify(I, V, A, W * .15, want, .6)
            if len(d) > want * 1.6: # texture borders in the way: rather a few more triangles than mixed-up colours
                k0 = len(d); d = simplify(I, V, A, W * .02, want, 1.)
                if len(d) > max(want * 3, 1800 * 3):
                    e = sloppy(I, V, want * 2); print('   rough', name, n, k0 // 3, len(d) // 3, '->', len(e) // 3); d = e if len(e) >= 12 else d
            for more in ((1.25, 1.6) if share * tot > 3000 else (1.4, 2., 2.8, 4.)): # no part may disappear, no colours may get mixed up
                if J1(d) < 1: break
                k = min(len(I), int(want * more) // 3 * 3); c = [simplify(I, V, A, W, k, .25), simplify(I, V, A, W * .15, k, .6), sloppy(I, V, k)]; c = [(J1(x), len(x), i, x) for i, x in enumerate(c) if 12 <= len(x) <= k * 1.5] + [(J1(d), len(d), 9, d)]; d = min(c, key=lambda x: (x[0] > 1, x[0] if x[0] > 1 else x[1], x[2]))[3]
            else:
                if J1(d) > 1.6 and tot <= 7000: print('   kept whole', name, n, round(J1(d), 2)); d = I
            r.append(d)
        o = []
        for d in r:
            if d is None: o.append(0); continue
            a = first[d].astype(np.uint16 if len(V0) < 65536 else np.uint32)
            o.append(a)
        s0 += len(r[0]) // 3 if r[0] is not None else n; s1 += len(r[1]) // 3; rows[f'{mi}.{pi}'] = o
    print(f'{name:34} {tot:6} near {s0:5} far {s1:5}', flush=True); return name, rows
if __name__ == '__main__':
    out, idx = bytearray(), {}
    with multiprocessing.Pool(4) as pool: got = pool.map(work, sorted(glob.glob('assets/models/props/*.glb')), 1)
    for name, rows in got:
        if rows is None: continue
        for o in rows.values():
            for i, a in enumerate(o):
                if isinstance(a, int): continue
                while len(out) % 4: out.append(0)
                o[i] = [len(out), len(a), a.itemsize]; out.extend(a.tobytes())
        idx[name] = rows
    json.dump(idx, open('assets/models/props_lod.json', 'w'), separators=(',', ':')); open('assets/models/props_lod.bin', 'wb').write(out); print(len(idx), 'objects', len(out), 'bytes')
