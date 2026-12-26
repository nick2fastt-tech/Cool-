"""The phone set: the same game files, without the parts that only the engine for computers ever draws.
The app always runs the phone engine. It never uses the finest triangle lists, the normal maps of clothes or pictures larger than it loads,
so those are left out here. What is left looks exactly the same on a phone.
usage: phone.py <game folder> <output folder>      then images.py, then pack.py"""
import json, os, shutil, struct, sys
import numpy as np

G, O = sys.argv[1], sys.argv[2]
A, B = f'{G}/assets', f'{O}/assets'


class Out:
    def __init__(s): s.b = bytearray()
    def put(s, a):
        s.b += b'\0' * (-len(s.b) % 4); o = len(s.b); s.b += np.ascontiguousarray(a).tobytes(); return o


def humans():
    J = json.load(open(f'{A}/humans/humans.json')); D = open(f'{A}/humans/humans.bin', 'rb').read(); W = Out(); P = J['parts']; OLD = dict(P)
    ar = lambda o, t, n: np.frombuffer(D, t, n, o)
    keep, bits, SK = {}, {}, {}
    for s in 'mf':  # all the masks over the skin, one column per point: a foot point may borrow any skin point with the same column
        n = P['skin_' + s]['np']; bits[s] = np.array([np.unpackbits(ar(e[k], np.uint8, (n + 7) // 8), bitorder='little')[:n] for e in P.values() if e['s'] == s for k in ('hide', 'under', 'cap') if k in e], np.uint8).T
    for name, e in P.items():
        L = [ar(o, np.uint16, n) for o, n in e['lod']]; wd = ar(e['weld'], np.uint16, e['nv']); p = ar(e['p'], np.int16, e['np'] * 3).reshape(-1, 3)
        if len(L) < 4: L.append(L[2])
        if name.startswith('skin_'):  # the shape of the mouth is measured on the finest face
            t = L[0].reshape(-1, 3); L[0] = t[(p[wd[t[:, 0]], 1] * 1e-4 >= J['joints'][e['s']]['base'][5][1] - .13 - 1e-6)].ravel()
        elif e.get('slot') not in ('eyes', 'brow', 'lash'): L[0] = L[1]
        v = np.unique(np.concatenate(L)); mask = np.zeros(e['np'], bool); mask[wd[v]] = True; keep[name] = [L, v, mask]
    for s in 'mf':
        n = 'skin_' + s; SK[s] = np.flatnonzero(keep[n][2])
    for name, e in P.items():
        L, v, mask = keep[name]; s = e['s']; ps = np.flatnonzero(mask); pm = np.full(e['np'], -1); pm[ps] = np.arange(len(ps)); vm = np.full(e['nv'], -1); vm[v] = np.arange(len(v)); np0, nv0 = e['np'], e['nv']
        sk = SK[s]; q = dict(s=s, np=len(ps), nv=len(v)); g = lambda k, t, c, n0: ar(e[k], t, n0 * c).reshape(n0, -1)
        q['p'] = W.put(g('p', np.int16, 3, np0)[ps]); q['weld'] = W.put(pm[g('weld', np.uint16, 1, nv0)[v].ravel()].astype(np.uint16)); q['uv'] = W.put(g('uv', np.uint16, 2, nv0)[v]); q['si'] = W.put(g('si', np.uint8, 4, np0)[ps]); q['sw'] = W.put(g('sw', np.uint8, 4, np0)[ps])
        q['lod'] = [[W.put(vm[i].astype(np.uint16)), len(i)] for i in L[1:]]; q['lod'].insert(0, q['lod'][0] if L[0] is L[1] else [W.put(vm[L[0]].astype(np.uint16)), len(L[0])])
        m = q['m'] = {}
        for k, d in e['m'].items():
            if d[0] == 0: m[k] = [0, d[1], W.put(ar(d[2], np.int8, np0 * 3).reshape(-1, 3)[ps])]; continue
            ix = ar(d[3], np.uint16, d[4]); f = mask[ix]
            if f.any(): m[k] = [1, d[1], W.put(ar(d[2], np.int8, d[4] * 3).reshape(-1, 3)[f]), W.put(pm[ix[f]].astype(np.uint16)), int(f.sum())]
        for k in ('hide', 'under', 'cap'):
            if k in e: b = np.unpackbits(ar(e[k], np.uint8, (OLD['skin_' + s]['np'] + 7) // 8), bitorder='little'); q[k] = W.put(np.packbits(b[sk], bitorder='little'))
        if 'cut' in e: q['cut'] = W.put(ar(e['cut'], np.uint8, np0)[ps])
        if 'rn' in e: q['rn'] = W.put(ar(e['rn'], np.int8, np0 * 3).reshape(-1, 3)[ps])
        if 'lin' in e: q['lin'] = int((ps < e['lin']).sum())
        if 'src' in e:
            S = OLD['skin_' + s]; X = ar(S['p'], np.int16, S['np'] * 3).reshape(-1, 3).astype(float); src = ar(e['src'], np.uint16, np0)[ps]; back = np.full(S['np'], -1); back[sk] = np.arange(len(sk)); r = back[src].copy(); far = []
            for i in np.flatnonzero(r < 0):
                d = ((X[sk] - X[src[i]]) ** 2).sum(1); o = np.argsort(d)[:60]; c = (bits[s][sk[o]] != bits[s][src[i]]).sum(1) * 9e3 + d[o]; j = o[c.argmin()]; r[i] = j; far.append(d[j] ** .5 / 10)
            print(name, 'skin points borrowed', len(far), 'at most mm away', round(max(far or [0]), 1)); q['src'] = W.put(r.astype(np.uint16))
        if 'grip' in e:
            n, a, b, c = e['grip']; ix = ar(a, np.uint16, n); f = mask[ix]; q['grip'] = [int(f.sum()), W.put(pm[ix[f]].astype(np.uint16)), W.put(ar(b, np.int8, n * 3).reshape(-1, 3)[f]), W.put(ar(c, np.int8, n * 3).reshape(-1, 3)[f])]
        for k in e:
            if k not in q: q[k] = e[k]
        P[name] = q
    J['files'] = [f for f in J['files'] if f in J['layers'] or f in ('player_skin', 'feet')]; J['nm'] = []
    os.makedirs(f'{B}/humans/tex', exist_ok=True); open(f'{B}/humans/humans.bin', 'wb').write(W.b); json.dump(J, open(f'{B}/humans/humans.json', 'w'), separators=(',', ':'))
    print('people', len(D), '->', len(W.b), 'points', sum(e['np'] for e in P.values()), 'corners', sum(e['nv'] for e in P.values()))
    for f in ('anims.json', 'anims.bin', 'veins.bin'): shutil.copy(f'{A}/humans/{f}', f'{B}/humans/{f}')


def creatures():
    J = json.load(open(f'{A}/humans/creatures.json')); D = open(f'{A}/humans/creatures.bin', 'rb').read(); W = Out(); n = 0
    for c in J.values():
        for z in c['z']:
            L = [np.frombuffer(D, np.uint16, k, o) for o, k in z['lod']]; v = np.unique(np.concatenate(L[1:])); m = np.full(z['np'], 0); m[v] = np.arange(len(v)); f = lambda k, t, w: np.frombuffer(D, t, z['np'] * w, z[k]).reshape(-1, w)[v]
            z.update(p=W.put(f('p', np.int16, 3)), si=W.put(f('si', np.uint8, 4)), sw=W.put(f('sw', np.uint8, 4)), cut=W.put(f('cut', np.uint8, 1)), np=len(v), nv=len(v), lod=[[0, 0]] + [[W.put(m[i].astype(np.uint16)), len(i)] for i in L[1:]]); n += len(v)
    open(f'{B}/humans/creatures.bin', 'wb').write(W.b); json.dump(J, open(f'{B}/humans/creatures.json', 'w'), separators=(',', ':')); print('creatures', len(D), '->', len(W.b), 'points', n)


CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def glb(path):
    b = open(path, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]; return json.loads(b[20:20 + n]), b[20 + n + 8:]


def read(J, D, i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; c = NC[a['type']]; w = np.dtype(t).itemsize * c; st = v.get('byteStride') or w; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.ndarray((a['count'], c), t, D, o, (st, np.dtype(t).itemsize)).copy()


def props():
    os.makedirs(f'{B}/models/props', exist_ok=True); L = json.load(open(f'{A}/models/props_lod.json')); LB = open(f'{A}/models/props_lod.bin', 'rb').read(); LW = Out(); LO = {}; pic = {}; t0 = t1 = 0
    get = lambda q: np.frombuffer(LB, {2: np.uint16, 4: np.uint32}[q[2]], q[1], q[0]).astype(np.int64)
    for f in sorted(os.listdir(f'{A}/models/props')):
        if not f.endswith('.glb'): continue
        J, D = glb(f'{A}/models/props/{f}'); name = f[:-4]; I = L.get(name, {}); W = Out(); acc, vw = [], []; LO[name] = {}; done = {}
        def add(a, comp, typ, norm=False, target=None, mm=False):
            pad = -a.dtype.itemsize * a.shape[1] % 4; st = a.dtype.itemsize * a.shape[1] + pad; q = np.zeros((len(a), st), np.uint8); q[:, :st - pad] = np.ascontiguousarray(a).view(np.uint8).reshape(len(a), -1)
            if typ == 'SCALAR': q = a; v = dict(buffer=0, byteOffset=W.put(q), byteLength=a.nbytes)
            else: v = dict(buffer=0, byteOffset=W.put(q), byteLength=q.nbytes, byteStride=st)
            if target: v['target'] = target
            vw.append(v); c = dict(bufferView=len(vw) - 1, componentType=comp, count=len(a), type=typ)
            if norm: c['normalized'] = True
            if mm: c['min'] = a.min(0).tolist(); c['max'] = a.max(0).tolist()
            acc.append(c); return len(acc) - 1
        for mi, m in enumerate(J['meshes']):
            for pi, p in enumerate(m['primitives']):
                q = I.get(f'{mi}.{pi}'); ix = read(J, D, p['indices']).ravel().astype(np.int64); t0 += len(ix) // 3
                if q and q[0]: ix = get(q[0])
                lo = get(q[1]) if q else np.zeros(0, np.int64); v = np.unique(np.concatenate([ix, lo])); r = np.zeros(max(v.max() + 1, 1), np.int64); r[v] = np.arange(len(v)); big = len(v) > 65535; T = np.uint32 if big else np.uint16; t1 += len(ix) // 3
                at = {}
                for k, i in p['attributes'].items():
                    if k in ('JOINTS_0', 'WEIGHTS_0') and 'skins' not in J: continue
                    a = J['accessors'][i]; at[k] = add(read(J, D, i)[v], a['componentType'], a['type'], a.get('normalized'), 34962, k == 'POSITION')
                p['attributes'] = at; p['indices'] = add(r[ix].astype(T)[:, None], 5125 if big else 5123, 'SCALAR', target=34963)
                if q: LO[name][f'{mi}.{pi}'] = [0, [LW.put(r[lo].astype(T)), len(lo), 4 if big else 2]]
        if not LO[name]: del LO[name]
        for s in J.get('skins', []):
            if 'inverseBindMatrices' in s: a = J['accessors'][s['inverseBindMatrices']]; s['inverseBindMatrices'] = add(read(J, D, s['inverseBindMatrices']), a['componentType'], a['type'])
        use = {}  # what every picture is for: how strongly it may be packed depends on it
        for m in J.get('materials', []):
            u = m.get('pbrMetallicRoughness', {})
            for k, t in (('rm', m.get('occlusionTexture')), ('rm', u.get('metallicRoughnessTexture')), ('nor', m.get('normalTexture')), ('emi', m.get('emissiveTexture')), ('col', u.get('baseColorTexture'))):
                if t: x = J['textures'][t['index']]; use[x.get('extensions', {}).get('EXT_texture_webp', x).get('source')] = k
        for i, im in enumerate(J.get('images', [])):
            pic[f'{name}.{i}.webp'] = use.get(i, 'rm')
            v = J['bufferViews'][im['bufferView']]; d = np.frombuffer(D, np.uint8, v['byteLength'], v.get('byteOffset', 0)); os.makedirs(f'{O}/pics', exist_ok=True); open(f'{O}/pics/{name}.{i}.webp', 'wb').write(d.tobytes()); vw.append(dict(buffer=0, byteOffset=W.put(d), byteLength=len(d))); im['bufferView'] = len(vw) - 1
        J['accessors'], J['bufferViews'] = acc, vw; W.b += b'\0' * (-len(W.b) % 4); J['buffers'] = [dict(byteLength=len(W.b))]; js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
        open(f'{B}/models/props/{f}', 'wb').write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(js) + len(W.b), len(js), 0x4E4F534A) + js + struct.pack('<II', len(W.b), 0x004E4942) + W.b)
    open(f'{B}/models/props_lod.bin', 'wb').write(LW.b); json.dump(LO, open(f'{B}/models/props_lod.json', 'w'), separators=(',', ':')); json.dump(pic, open(f'{O}/pics.json', 'w')); print('things', t0, '->', t1, 'triangles')


def rest():
    for d in ('world', 'cars', 'models', 'fonts', 'tex'): os.makedirs(f'{B}/{d}', exist_ok=True)
    for f in os.listdir(f'{A}/world'): shutil.copy(f'{A}/world/{f}', f'{B}/world/{f}')
    for f in ('cars/cars.json', 'cars/cars.bin', 'models/trees.json', 'models/trees.bin', *('fonts/' + f for f in os.listdir(f'{A}/fonts'))): shutil.copy(f'{A}/{f}', f'{B}/{f}')
    J = json.load(open(f'{A}/cars/cars.json')); D = open(f'{A}/cars/cars.bin', 'rb').read(); W = Out(); SZ = dict(p=(6, 'n'), nn=(4, 'n'), uv=(4, 'n'), c=(2, 'n'), i=(2, 'ni'))
    for c in J.values():
        if c.get('wheel'): c['wheel'][0] = c['wheel'][1]   # phones always use the plainer wheel
        seen = {}
        for m in c['lod'] + c.get('wheel', [])[1:]:
            for k, (b, n) in SZ.items(): m[k] = W.put(np.frombuffer(D, np.uint8, b * m[n], m[k]))
    open(f'{B}/cars/cars.bin', 'wb').write(W.b); json.dump(J, open(f'{B}/cars/cars.json', 'w'), separators=(',', ':')); print('cars', len(D), '->', len(W.b))
    shutil.copy(f'{G}/index.html', f'{O}/index.html'); shutil.copy(f'{G}/CREDITS.md', f'{O}/CREDITS.md')
    for d in ('js', 'vendor'): shutil.copytree(f'{G}/{d}', f'{O}/{d}', dirs_exist_ok=True)


if __name__ == '__main__':
    os.makedirs(f'{B}/humans/tex', exist_ok=True); humans(); creatures(); props(); rest()
