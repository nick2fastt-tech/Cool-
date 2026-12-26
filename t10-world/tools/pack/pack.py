"""Puts the phone set (phone.py, images.py) into one very small package for the app. See Codec.java and Unpack.java.
usage: pack.py <phone folder> <work folder> [kinds...]"""
import json, os, struct, subprocess, sys
import numpy as np

O, W = sys.argv[1], sys.argv[2]; B = f'{O}/assets'; os.makedirs(W, exist_ok=True); CP = f'{W}/classes'


class Job:
    def __init__(s): s.b = []
    def put(s, k, a): k = k.encode(); a = np.ascontiguousarray(a, np.int32).ravel(); s.b += [struct.pack('<i', len(k)), k, struct.pack('<i', len(a)), a.tobytes()]
    def run(s, kind):
        open(f'{W}/{kind}.job', 'wb').write(b''.join(s.b)); r = subprocess.run(['java', '-Xmx3g', '-cp', CP, 'world.t10.game.Pack', kind, *(f'{W}/{kind}.{e}' for e in ('job', 'bin', 'txt', 'out'))], capture_output=True, text=True, env={k: v for k, v in os.environ.items() if k != 'JAVA_TOOL_OPTIONS'}); print(r.stdout.strip(), flush=True)
        if r.returncode: raise SystemExit(r.stderr[-1500:])
        return open(f'{W}/{kind}.txt').read().split()


KIND = dict(men='m', women='w', things='h', creatures='c', cars='r', trees='e', world='o', clips='a')
def js(o): return json.dumps(o, separators=(',', ':'), ensure_ascii=False)
def whole(k): return [KIND[k], 0, os.path.getsize(f'{W}/{k}.out')]
def text(o): return json.dumps(o, separators=(',', ':'))[1:-1]
def words(j, k, l): [j.put(f'{k}{i}', [ord(c) for c in w]) for i, w in enumerate(l)]


def people(sex):
    J = json.load(open(f'{B}/humans/humans.json')); D = open(f'{B}/humans/humans.bin', 'rb').read(); P = J['parts']; ar = lambda o, t, n: np.frombuffer(D, t, n, o); j = Job(); M = J['morphs']; kind = 'women' if sex == 'f' else 'men'; order = sorted((n for n in P if P[n]['s'] == sex), key=lambda n: (not n.startswith('skin_'), list(P).index(n)))
    j.put('parts', [len(order)]); j.put('traits', [len(M)]); words(j, 'tn', M); base = os.path.getsize(f'{W}/men.out') if sex == 'f' else 0; base = json.load(open(f'{W}/men.end')) if sex == 'f' else 0; j.put('base', [base])
    for i, n in enumerate(order):
        e = P[n]; q = f'{i}.'; body = n.startswith('skin_'); fine = body or e.get('slot') in ('eyes', 'brow', 'lash'); nk = P['skin_' + sex]['np']; four = e['lod'][0] != e['lod'][1]; hair = e.get('slot') == 'hair'; shoe = e.get('slot') == 'shoes'
        fl = (sex == 'f') | four << 1 | body << 2 | ('hide' in e) << 3 | ('cap' in e) << 4 | ('cut' in e) << 5 | ('rn' in e) << 6 | ('src' in e) << 7 | ('grip' in e) << 8 | ('lin' in e) << 9
        # how far a point may move: people's skin not at all, clothes and hair by less than a millimetre
        tp = 0 if fine else 2 if hair else 1; tu = 8 if fine or shoe else 20; j.put(q + 'flags', [fl]); j.put(q + 'tp', [tp]); j.put(q + 'tu', [tu]); j.put(q + 'tt', [0 if fine else 100 if hair else 30 if shoe else 50]); j.put(q + 'tb', [0 if fine else 3])
        j.put(q + 'p', grid(ar(e['p'], np.int16, e['np'] * 3), tp)); j.put(q + 'w', ar(e['weld'], np.uint16, e['nv'])); j.put(q + 'uvs', grid(ar(e['uv'], np.uint16, e['nv'] * 2), tu)); j.put(q + 'si', ar(e['si'], np.uint8, e['np'] * 4)); j.put(q + 'sw', ar(e['sw'], np.uint8, e['np'] * 4))
        for l, (o, c) in enumerate(e['lod'] if four else e['lod'][1:]): j.put(f'{q}l{l}', ar(o, np.uint16, c))
        for k, m in enumerate(M):
            d = e['m'].get(m)
            if not d: continue
            j.put(f'{q}k{k}', [d[0] + 1]); j.put(f'{q}s{k}', [round(d[1] * 1e9)]); v = np.zeros((e['np'], 3), np.int32)
            if d[0] == 0: v[:] = ar(d[2], np.int8, e['np'] * 3).reshape(-1, 3)
            else: v[ar(d[3], np.uint16, d[4])] = ar(d[2], np.int8, d[4] * 3).reshape(-1, 3)
            j.put(f'{q}m{k}', v)
        for k in ('hide', 'under', 'cap'):
            if k in e: j.put(q + k, np.unpackbits(ar(e[k], np.uint8, (nk + 7) // 8), bitorder='little')[:nk])
        if 'cut' in e: j.put(q + 'cut', ar(e['cut'], np.uint8, e['np']))
        if 'rn' in e: j.put(q + 'rn', ar(e['rn'], np.int8, e['np'] * 3))
        if 'src' in e: j.put(q + 'src', ar(e['src'], np.uint16, e['np']))
        if 'grip' in e:
            n_, a, b, c = e['grip']; ix = ar(a, np.uint16, n_); f = np.zeros(e['np'], int); f[ix] = 1; j.put(q + 'grip', f)
            for k, o in (('gd', b), ('gn', c)): v = np.zeros((e['np'], 3), int); v[ix] = ar(o, np.int8, n_ * 3).reshape(-1, 3); j.put(q + k, v)
        if 'lin' in e: j.put(q + 'lin', [e['lin']])
    T = list(map(int, j.run(kind))); U = open(f'{W}/{kind}.out', 'rb').read(); json.dump(T[0], open(f'{W}/{kind}.end', 'w')); G = 'mw'[sex == 'f']; R = {}
    body = True
    for i, n in enumerate(order):  # the lists of contents are written by the unpacker, only the names are kept as text
        e = P[n]; o = json.loads(b'{' + U[T[i]:T[i + 1]] + b'}'); assert set(o) <= set(e) and all(k in o for k in e if k in 'np nv p weld uv si sw lod m hide under cap cut rn src grip lin'.split()), n; assert e['np'] * .97 < o['np'] <= e['np'] and e['nv'] * .95 < o['nv'] <= e['nv'] and set(o['m']) == set(e['m']) and (body is False or n[:5] != 'skin_' or o['np'] == e['np']), n  # points of triangles without an area are left out
        wd = ar(e['weld'], np.uint16, e['nv']); real = lambda q: (lambda t: 3 * int(((t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])).sum()))(wd[ar(q[0], np.uint16, q[1])].reshape(-1, 3)); same = [a[1] == real(b) for a, b in zip(o['lod'], e['lod'])]; assert all(same) and len(o['lod']) == 4, (n, o['lod'], e['lod']); R[n] = (text({k: v for k, v in e.items() if k not in o}), T[i], T[i + 1])
    return dict(parts=R, end=T[0])


def grid(v, t): t = 2 * t + 1; return np.floor(np.asarray(v, float) / t + .5).astype(np.int64)
def weld(p): u, w = np.unique(p, axis=0, return_inverse=True); return u, w.ravel()
def unit(v): v = np.asarray(v, float).reshape(-1, 3); n = np.linalg.norm(v, axis=1, keepdims=True); v = np.where(n < 1e-6, [[0, 1, 0]], v / np.maximum(n, 1e-6)); return np.round(v * 500)


def mesh(j, i, fmt, p, lists, uv=None, nn=None, x=None, tp=0, tu=0, tn=31, tx=0, fraction=False, welded=True):
    """one shape for the package: points, triangle lists, picture places, directions, colours"""
    p = grid(p, tp); uv = None if uv is None else grid(uv, tu); q = f'{i}.'; u, w = weld(p) if welded else (p, np.arange(len(p))); j.put(q + 'fmt', [fmt]); j.put(q + 'nl', [len(lists)]); j.put(q + 'ex', [0 if x is None else x.shape[1]]); j.put(q + 'tn', [31 if nn is None else tn]); j.put(q + 'uv', [0 if uv is None else 2 if fraction else 1]); j.put(q + 'tp', [tp]); j.put(q + 'tu', [tu]); j.put(q + 'tx', [tx]); j.put(q + 'p', u); j.put(q + 'w', w)
    if uv is not None: j.put(q + 'uvs', uv)
    if nn is not None: j.put(q + 'nn', nn)
    if x is not None: j.put(q + 'x', x)
    for l, t in enumerate(lists): j.put(f'{q}l{l}', t)


def creatures():
    J = json.load(open(f'{B}/humans/creatures.json')); D = open(f'{B}/humans/creatures.bin', 'rb').read(); ar = lambda o, t, n: np.frombuffer(D, t, n, o); j = Job(); i = 0
    for c in J.values():
        for k, z in enumerate(c['z']): n = z['np']; mesh(j, i, 0, ar(z['p'], np.int16, n * 3).reshape(-1, 3), [ar(o, np.uint16, k_) for o, k_ in z['lod'][1:]], tp=2, welded=False); j.put(f'{i}.new', [k == 0]); j.put(f'{i}.si', ar(z['si'], np.uint8, n * 4)); j.put(f'{i}.sw', ar(z['sw'], np.uint8, n * 4)); j.put(f'{i}.cut', ar(z['cut'], np.uint8, n)); i += 1
    j.put('n', [i]); T = map(int, j.run('creatures')); N = lambda: next(T)
    for c in J.values():
        for z in c['z']: n = N(); z.update(np=n, nv=n, p=N(), si=N(), sw=N(), cut=N(), lod=[[0, 0]] + [[N(), N()] for _ in range(3)])
    assert next(T, None) is None; return {'assets/humans/creatures.json': [['t', js(J)]], 'assets/humans/creatures.bin': [whole('creatures')]}


def cars():
    J = json.load(open(f'{B}/cars/cars.json')); D = open(f'{B}/cars/cars.bin', 'rb').read(); j = Job(); i = 0
    def get(m): n = m['n']; f = lambda k, t, w: np.frombuffer(D, t, n * w, m[k]).reshape(-1, w).astype(int); return np.hstack([f('p', np.int16, 3), f('nn', np.int8, 4)[:, :3], f('uv', np.uint16, 2), f('c', np.uint8, 2)]), np.frombuffer(D, np.uint16, m['ni'], m['i']).astype(int)
    for c in J.values():
        for part in ([c['lod'][:3], c['lod'][3:], c['wheel'][1:]] if c.get('wheel') else [c['lod'][:3], c['lod'][3:]]):
            A = [get(m) for m in part]; V, b = np.unique(np.vstack([v for v, _ in A]), axis=0, return_inverse=True); b = b.ravel(); L = []; o = 0
            for v, t in A: L.append(b[o:o + len(v)][t]); o += len(v)
            mesh(j, i, 1, V[:, :3], L, V[:, 6:8], unit(V[:, 3:6]), V[:, 8:], tp=1, tu=24, tn=2, tx=0); i += 1
    j.put('n', [i]); T = map(int, j.run('cars')); N = lambda: next(T)
    for c in J.values():
        for m in c['lod'] + c.get('wheel', [])[1:]: m.update(n=N(), p=N(), nn=N(), uv=N(), c=N(), i=N(), ni=N())
        if c.get('wheel'): c['wheel'][0] = c['wheel'][1]
    assert next(T, None) is None; return {'assets/cars/cars.json': [['t', js(J)]], 'assets/cars/cars.bin': [whole('cars')]}


def trees():
    J = json.load(open(f'{B}/models/trees.json')); D = open(f'{B}/models/trees.bin', 'rb').read(); j = Job(); i = 0
    for c in J.values():
        for m in c['lod']:
            n = m['n']; f = lambda k, t, w: np.frombuffer(D, t, n * w, m[k]).reshape(-1, w).astype(int); t = np.frombuffer(D, np.uint16, m['ni'], m['o_i']).astype(int)
            mesh(j, i, 2, f('o_p', np.int16, 3), [t[a:a + k] for a, k in m['grp']], f('o_uv', np.int16, 2), unit(f('o_nn', np.int8, 3)), f('o_sw', np.uint8, 2), tp=4, tu=1, tn=12, tx=1); i += 1
    j.put('n', [i]); T = map(int, j.run('trees')); N = lambda: next(T)
    for c in J.values():
        for m in c['lod']:
            m.update(n=N(), o_p=N(), o_nn=N(), o_uv=N(), o_sw=N()); g = [N() for _ in m['grp']]; m['grp'] = [[sum(g[:k]), g[k]] for k in range(len(g))]; m.update(o_i=N(), ni=N())
    assert next(T, None) is None; return {'assets/models/trees.json': [['t', js(J)]], 'assets/models/trees.bin': [whole('trees')]}


def things():
    from phone import glb, read
    LT = json.load(open(f'{B}/models/props_lod.json')); LB = open(f'{B}/models/props_lod.bin', 'rb').read(); j = Job(); i = 0; F = {}; plan = []; get = lambda q: np.frombuffer(LB, {2: np.uint16, 4: np.uint32}[q[2]], q[1], q[0]).astype(int)
    for f in sorted(os.listdir(f'{B}/models/props')):
        J, D = glb(f'{B}/models/props/{f}'); name = f[:-4]; F[name] = J; new = True; at = 0; two = []
        for mi, m in enumerate(J['meshes']):
            for pi, p in enumerate(m['primitives']):
                A = p['attributes']; g = lambda k: read(J, D, A[k]); lo = LT.get(name, {}).get(f'{mi}.{pi}'); L = [read(J, D, p['indices']).ravel().astype(int)] + ([get(lo[1])] if lo and lo[1][1] else []); uv = g('TEXCOORD_0') if 'TEXCOORD_0' in A else None; fr = uv is not None and uv.dtype == np.float32; ex = [k for k in ('COLOR_0', 'JOINTS_0', 'WEIGHTS_0') if k in A]
                if fr: uv = np.round(uv * 4096)
                V = np.hstack([g('POSITION').astype(float), unit(g('NORMAL')), np.zeros((len(g('POSITION')), 0)) if uv is None else uv, *[g(k) for k in ex]]).astype(np.int64); V, b = np.unique(V, axis=0, return_inverse=True); b = b.ravel(); n = 6 if uv is None else 8
                mesh(j, i, 3, V[:, :3], [b[t] for t in L], None if uv is None else V[:, 6:8], V[:, 3:6], V[:, n:] if ex else None, tp=6 if 'ship' in name else 12, tu=1 if fr else 16, tn=7, tx=0 if 'JOINTS_0' in ex else 3, fraction=fr); j.put(f'{i}.new', [new]); new = False; i += 1
                p['attributes'] = {k: at + n for n, k in enumerate(['POSITION', 'NORMAL'] + ['TEXCOORD_0'] * (uv is not None) + ex)}; at += len(p['attributes']); p['indices'] = at; at += 1; two.append((f'{mi}.{pi}', len(L) > 1))
        for sk in J.get('skins', []):
            if 'inverseBindMatrices' in sk: a = J['accessors'][sk['inverseBindMatrices']]; v = read(J, D, sk['inverseBindMatrices']).astype(np.float32); q = f'{i}.'; [j.put(q + k, [x]) for k, x in (('fmt', 5), ('nl', 0), ('ex', 0), ('tn', 31), ('uv', 0), ('k', v.size), ('new', 0))]; j.put(q + 'v', v.view(np.int32)); sk['inverseBindMatrices'] = at; at += 1; i += 1
        plan.append((name, at, two))
    j.put('n', [i]); T = map(int, j.run('things')); N = lambda: next(T); U = open(f'{W}/things.out', 'rb').read(); at, lod, table, out = [], [], {}, {}; o = 0
    for name, _, two in plan:
        at.append(N())
        for k, t in two:
            if t: a, n, w = N(), N(), N(); table.setdefault(name, {})[k] = [0, [o, n, w]]; lod.append(['h', a, (n * w + 3) // 4 * 4]); o += lod[-1][2]
            else: N()
    at.append(N()); cut = [at[-1]] + [N() for _ in range(2 * len(plan))]; assert next(T, None) is None
    for e, (name, views, _) in enumerate(plan):
        J = F[name]; a, b, c = cut[e * 2:e * 2 + 3]; size = at[e + 1] - at[e]; pics = []; V = []; o = size
        for n, im in enumerate(J.get('images', [])): f = f'{O}/pics/{name}.{n}.avif'; k = os.path.getsize(f) if os.path.exists(f) else 0; V.append(dict(buffer=0, byteOffset=o, byteLength=k)); im.clear(); im.update(bufferView=views + n, mimeType='image/avif'); pics.append(['p', f'pics/{name}.{n}.avif']); o += (k + 3) // 4 * 4
        for k in ('accessors', 'bufferViews', 'buffers'): J.pop(k, None)
        acc, vw = json.loads(b'[' + U[a:b] + b']'), json.loads(b'[' + U[b:c] + b']'); assert len(acc) == len(vw) == views, (name, len(acc), views); assert all(v['byteOffset'] + v['byteLength'] <= size for v in vw)
        h = js(J)[:-1] + ',"accessors":['; m = '],"bufferViews":['; t = ''.join(',' + js(v) for v in V) + '],"buffers":[' + js(dict(byteLength=o)) + ']}'; n = len(h.encode()) + len(m) + len(t) + c - a; t += ' ' * (-n % 4); n += -n % 4
        out[f'assets/models/props/{name}.glb'] = [['t', struct.pack('<4sIIII', b'glTF', 2, 28 + n + o, n, 0x4E4F534A) + h.encode()], ['h', a, b - a], ['t', m], ['h', b, c - b], ['t', t.encode() + struct.pack('<II', o, 0x004E4942)], ['h', at[e], size], *pics]
    out['assets/models/props_lod.json'] = [['t', js(table)]]; out['assets/models/props_lod.bin'] = lod; return out


def picture(f):
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None; a = np.asarray(Image.open(f)).astype(int); return a


MAT = ['road', 'walk', 'lot', 'drive', 'curb', 'white', 'yellow']; STEP = np.array([0, 15, -50, -5, 16, 2, 4, 6])
def world():
    J = json.load(open(f'{B}/world/world.json')); D = open(f'{B}/world/ground.bin', 'rb').read(); j = Job(); h = picture(f'{B}/world/height.png'); H = (h[..., 0] * 256 + h[..., 1]) / 65535 * (J['hmax'] - J['hmin']) + J['hmin']; assert J['b'] == [-1290, 1110, -1110, 1290] and J['step'] == 3
    j.put('height', np.maximum(np.round(H * 100), -300)); j.put('nodes', J['nodes']); j.put('nodes.n', [len(J['nodes']) // 2]); st = sorted({b[0] for b in J['buildings']}); j.put('styles', [len(st)]); words(j, 'st', st)
    j.put('houses', [v for b in J['buildings'] for v in (st.index(b[0]), *b[1:5], len(b[5:]) // 2, *b[5:])]); [j.put(k + '.n', [len(J[n])]) for k, n in (('houses', 'buildings'), ('trees', 'trees'), ('lamps', 'lamps'), ('cars', 'cars'))]; [j.put(k, sum((x or [1 << 30] * w for x in J[k]), [])) for k, w in (('trees', 4), ('lamps', 3), ('cars', 5))]; po = sum(J['poles'], []); j.put('poles.n', [len(po)]); j.put('poles', sum(po, []))
    j.put('type', picture(f'{B}/world/type.png')); j.put('far', np.frombuffer(open(f'{B}/world/far.bin', 'rb').read(), np.int16)); j.put('chunks', [len(J['chunks'])]); ix = lambda v, n: np.clip(np.floor(v).astype(int), 0, n - 2); worst = 0
    for i, (x0, y0, ms) in enumerate(J['chunks']):
        j.put(f'c{i}', [(x0 + 1290) // 200]); j.put(f'd{i}', [(y0 + 1110) // 200])
        for m, name in enumerate(MAT):
            q = f'g{i}.{m}.'; j.put(q + 'is', [name in ms])
            if name not in ms: continue
            o, n, k, big = ms[name]; p = np.frombuffer(D, np.int16, n * 3, o).reshape(-1, 3).astype(int); t = np.frombuffer(D, np.uint32 if big else np.uint16, k, o + n * 6).astype(int); u = (p[:, 0] / 100 + x0 + 1290) / 3; v = (p[:, 2] / 100 + y0 + 1110) / 3; a, b = ix(u, 801), ix(v, 801); u, v = u - a, v - b
            g = (H[b, a] * (1 - u) + H[b, a + 1] * u) * (1 - v) + (H[b + 1, a] * (1 - u) + H[b + 1, a + 1] * u) * v; d = p[:, 1] - g * 100; e = np.abs(d[:, None] - STEP[None]); c = e.argmin(1); worst = max(worst, e.min(1).max()); gr = 4 if m < 5 else 1; p = np.floor(p / gr + .5).astype(int); V, w = np.unique(np.c_[p[:, 0], p[:, 2], c], axis=0, return_inverse=True)
            j.put(q + 'p', np.c_[V[:, 0], V[:, 0] * 0, V[:, 1]]); j.put(q + 's', V[:, 2]); j.put(q + 'w', np.arange(len(V))); j.put(q + 'l0', w.ravel()[t])
    print('streets are at most', round(worst, 2), 'cm away from a step'); T = list(map(int, j.run('world'))); U = open(f'{W}/world.out', 'rb').read(); c = [T[:2], T[2:4], T[4:6], T[6:8], T[8:10], T[10:12], T[12:14], T[14:16], T[16:18], T[18:20], T[20:22], [T[22], len(U)]]; g = lambda k: U[c[k][0]:c[k][1]]; L = lambda k: json.loads(b'[' + g(k) + b']')
    assert L(1) == J['nodes'] and L(2) == J['buildings'] and L(6) == po and all(L(i) == [x or 0 for x in J[k]] for i, k in ((3, 'trees'), (4, 'lamps'), (5, 'cars'))) and len(L(8)) == len(J['chunks'])
    for k, f in ((0, 'height'), (9, 'type'), (10, 'top')): open(f'{W}/{f}.png', 'wb').write(g(k))
    q = picture(f'{W}/height.png'); q = (q[..., 0] * 256 + q[..., 1]) / 100 - 3; print('land at most', round(np.abs(q - np.maximum(H, -3)).max() * 100, 1), 'cm away; ground map the same', (picture(f'{W}/type.png') == picture(f'{B}/world/type.png')).all()); a, b = picture(f'{W}/top.png'), picture(f'{B}/world/top.png'); e = np.abs(a - b)[(a > 0) & (b > 0)]; print('steps: covered', (a > 0).mean(), (b > 0).mean(), 'only one', ((a > 0) != (b > 0)).mean(), 'more than 4 cm different', (e > 4).mean())
    seg = lambda k: ['o', c[k][0], c[k][1] - c[k][0]]; J.update(hmin=-3, hmax=652.35); n = iter(len(x) for x in J['poles']); poles = []; J2 = {**J, **{k: [i] for i, k in ((1, 'nodes'), (2, 'buildings'), (3, 'trees'), (4, 'lamps'), (5, 'cars'), (8, 'chunks'))}}; t = js(J2); P = []
    for i, k in sorted(((1, 'nodes'), (2, 'buildings'), (3, 'trees'), (4, 'lamps'), (5, 'cars'), (8, 'chunks')), key=lambda e: t.index(f'"{e[1]}":[')): a, t = t.split(f'"{k}":[{i}]', 1); P += [['t', a + f'"{k}":['], seg(i)]; t = ']' + t
    P.append(['t', t]); return {'assets/world/world.json': P, 'assets/world/ground.bin': [seg(7)], 'assets/world/far.bin': [seg(11)], **{f'assets/world/{f}.png': [seg(k)] for k, f in ((0, 'height'), (9, 'type'), (10, 'top'))}, 'assets/world/bus.json': [['t', open(f'{B}/world/bus.json').read()]]}


def clips():
    J = json.load(open(f'{B}/humans/anims.json')); D = open(f'{B}/humans/anims.bin', 'rb').read(); C = J['clips']; j = Job(); j.put('n', [len(C)]); j.put('tq', [24]); j.put('tp', [3]); G = []
    for i, c in enumerate(C.values()): n = c['n']; q = np.frombuffer(D, np.int16, n * 88, c['o']).reshape(n, 88); p = np.frombuffer(D, np.int16, n * 3, c['o'] + n * 176).reshape(n, 3); G.append((q, p)); j.put(f'len{i}', [n]); j.put(f'v{i}', np.hstack([q, p]))
    T = j.run('clips'); U = open(f'{W}/clips.out', 'rb').read(); worst = 0
    for i, (c, (q, p)) in enumerate(zip(C.values(), G)):
        n = c['n']; c['o'] = int(T[i]); a = np.frombuffer(U, np.int16, n * 88, c['o']).reshape(n, 22, 4) / 32767; b = q.reshape(n, 22, 4) / 32767; d = np.abs((a * b).sum(-1)) / np.linalg.norm(a, axis=-1) / np.linalg.norm(b, axis=-1); worst = max(worst, np.degrees(2 * np.arccos(np.minimum(d, 1))).max())
    print('bones at most', round(worst, 2), 'degrees away'); return {'assets/humans/anims.json': [['t', js(J)]], 'assets/humans/anims.bin': [whole('clips')]}


def bundle(R):
    """the package: code and lists, everything the unpacker makes, and the pictures"""
    import lzma
    F = {}; J = json.load(open(f'{B}/humans/humans.json')); men, women = R.pop('men'), R.pop('women'); [F.update(r) for r in R.values()]; H = [['t', js({**J, 'parts': 0}).split('"parts":0')[0] + '"parts":{']]
    for i, n in enumerate(J['parts']): g, q = ('w', women) if J['parts'][n]['s'] == 'f' else ('m', men); t, a, b = q['parts'][n]; H += [['t', (',' if i else '') + f'"{n}":{{{t},'], [g, a, b - a], ['t', '}']]
    H.append(['t', '}' + js({**J, 'parts': 0}).split('"parts":0')[1]]); F['assets/humans/humans.json'] = H; F['assets/humans/humans.bin'] = [['m', 0, men['end']], ['w', 0, women['end']]]
    code = {}; ES = os.environ['ESBUILD']; shutil.rmtree(M, ignore_errors=True)  # code without comments and long names
    for d, w in (('js', []), ('vendor', ['--legal-comments=none'])): subprocess.run([ES, *(f'{O}/{d}/{f}' for f in sorted(os.listdir(f'{O}/{d}')) if f.endswith('.js') and not f.endswith('.min.js')), '--minify', '--format=esm', '--target=chrome80', '--charset=utf8', '--log-level=warning', f'--outdir={M}/{d}', *w], check=True)
    for d in ('js', 'vendor'):
        for f in sorted(os.listdir(f'{O}/{d}')): code[f'{d}/{f}'] = [['t', open(f'{M}/{d}/{f}' if os.path.exists(f'{M}/{d}/{f}') else f'{O}/{d}/{f}').read()]]
    code['CREDITS.md'] = [['t', open(f'{O}/CREDITS.md').read()]]; code['assets/humans/veins.bin'] = [['t', open(f'{O}/assets/humans/veins.bin', 'rb').read()]]; F = {**code, **F}; pics = b''; place = {}
    for root, _, fs in os.walk(O):
        for f in sorted(fs):
            q = os.path.relpath(f'{root}/{f}', O)
            if q.endswith(('.webp', '.avif')) and (not q.startswith('pics/') or q.endswith('.avif')): d = open(f'{root}/{f}', 'rb').read(); d += b'\0' * (-len(d) % 4); place[q] = (len(pics), len(d)); pics += d; (None if q.startswith('pics/') else F.__setitem__(q, [['p', q]]))
            elif not q.startswith('pics/') and q not in F and q not in ('index.html', 'pics.json') and not q.startswith('assets/fonts/'): sys.exit('not in the package: ' + q)
    body = b''; lines = []; cur = {}
    for q, segs in F.items():
        w = []
        for g, *a in segs:
            if g == 't': d = a[0].encode() if isinstance(a[0], str) else a[0]; a = (len(body), len(d)); body += d
            elif g == 'p': a = place[a[0]] if a[0] in place else (0, 0)
            if a[1] == 0: continue
            if w and w[-1][0] == g and w[-1][1] + w[-1][2] == a[0]: w[-1][2] += a[1]
            else: w.append([g, *a])
        o = []
        for g, a, n in w: o.append(f'{g}{n}' if cur.get(g, 0) == a else f'{g}{a},{n}'); cur[g] = a + n
        lines.append(q + ' ' + ' '.join(o))
    head = '\n'.join(lines).encode(); raw = str(len(head)).encode() + b'\n' + head + body; z = lzma.compress(raw, format=lzma.FORMAT_RAW, filters=[dict(id=lzma.FILTER_LZMA1, preset=9 | lzma.PRESET_EXTREME, lc=4, lp=0, pb=0, dict_size=1 << 23, nice_len=273, mf=lzma.MF_BT4, depth=2000)])
    G = [('t', z, len(raw))] + [(KIND[k], open(f'{W}/{k}.bin', 'rb').read(), os.path.getsize(f'{W}/{k}.out')) for k in KIND] + [('p', pics, len(pics))]; o = 8 + 16 * len(G); out = b'T10P' + struct.pack('>i', len(G)); data = b''
    for g, d, n in G: out += struct.pack('>iiii', ord(g), o + len(data), len(d), n); data += d; print(g, n, '->', len(d))
    open(f'{W}/t10.pack', 'wb').write(out + data); print('files', len(F), 'package', len(out + data), 'without pictures', len(out + data) - len(pics))


JOBS = dict(men=lambda: people('m'), women=lambda: people('f'), things=things, creatures=creatures, cars=cars, trees=trees, world=world, clips=clips); M = f'{W}/min'
def one(k): return JOBS[k]()
if __name__ == '__main__':
    import pickle, shutil; from concurrent.futures import ProcessPoolExecutor as X
    kinds = sys.argv[3:] or [*JOBS, 'bundle']; os.makedirs(CP, exist_ok=True); H = os.path.dirname(os.path.abspath(__file__)); A = H + '/../../android/java/world/t10/game'
    r = subprocess.run(['javac', '-nowarn', '-d', CP, *(f'{A}/{f}.java' for f in ('Codec', 'Unpack', 'Lzma')), f'{H}/Pack.java'], capture_output=True, text=True)
    if r.returncode: sys.exit(r.stderr)
    with X(3) as x:
        F = {}
        for k in kinds:
            if k in JOBS and k != 'women': F[k] = x.submit(one, k)
        if 'women' in kinds: 'men' in F and F['men'].result(); F['women'] = x.submit(one, 'women')
        for k, f in F.items(): pickle.dump(f.result(), open(f'{W}/{k}.seg', 'wb'))
    if 'bundle' in kinds: bundle({k: pickle.load(open(f'{W}/{k}.seg', 'rb')) for k in JOBS})
