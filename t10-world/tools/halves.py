"""Jackets and shirts that were modelled together with trousers also exist without them, so a shirt can be changed by itself.
Adds stripesT, denimT, jacketT, suitT and tuxedoT (T = only the top).  Run once after tools/lining.py:  python3 tools/halves.py assets/humans"""
import json, sys
import numpy as np

D = sys.argv[1]; M = json.load(open(f'{D}/humans.json')); b = bytearray(open(f'{D}/humans.bin', 'rb').read()); P = M['parts']
rd = lambda o, t, n: np.frombuffer(b, t, n, o).copy()
def put(a):
    while len(b) % 4: b.append(0)
    o = len(b); b.extend(np.ascontiguousarray(a).tobytes()); return o
def groups(n, tri):
    r = np.arange(n)
    while True:
        m = r[tri].min(1); q = r.copy()
        for k in range(3): np.minimum.at(q, tri[:, k], m)
        q = q[q]
        if (q == r).all(): return r
        r = q
for name in ('stripes', 'denim', 'jacket', 'suit', 'tuxedo'):
    e = P[name + '_m']; nv, np_ = e['nv'], e['np']; wd = rd(e['weld'], np.uint16, nv).astype(int); L = [rd(o, np.uint16, n).reshape(-1, 3).astype(int) for o, n in e['lod']]; pt = rd(e['p'], np.int16, np_ * 3).reshape(-1, 3) * 1e-4
    # the trousers: the piece that reaches the ankles. cloth that is welded together comes apart along the picture it wears
    g = groups(np_, wd[L[0]])[wd]
    if len(set(g)) < 2: g = groups(nv, L[0])
    y = pt[wd][:, 1]; low = {k for k in set(g) if y[g == k].min() < -.45}; top = ~np.isin(g, list(low)); assert .2 < top.mean() < .9, (name, top.mean())
    f = np.zeros(nv, bool); t = L[0]; f[t[top[t].all(1)].ravel()] = True; top &= y > y[f].min() - .04      # the coarse far shapes have points of their own
    lod = [t[top[t].all(1)] for t in L]; use = np.zeros(nv, bool)
    for t in lod: use[t.ravel()] = True
    vs = np.flatnonzero(use); mv = np.full(nv, -1); mv[vs] = np.arange(len(vs)); ps = np.unique(wd[vs]); mp = np.full(np_, -1); mp[ps] = np.arange(len(ps)); hem = pt[ps][np.abs(pt[ps][:, 0]) < .2][:, 1].min()
    n = {**e, 'np': len(ps), 'nv': len(vs), 'slot': 'top', 'tex': name}
    n['lod'] = [[put(mv[t].astype(np.uint16)), int(t.size)] for t in lod]; n['weld'] = put(mp[wd[vs]].astype(np.uint16)); n['uv'] = put(rd(e['uv'], np.uint16, nv * 2).reshape(-1, 2)[vs])
    for k in ('si', 'sw'): n[k] = put(rd(e[k], np.uint8, np_ * 4).reshape(-1, 4)[ps])
    n['p'] = put(rd(e['p'], np.int16, np_ * 3).reshape(-1, 3)[ps]); n['m'] = {}
    for k, d in e['m'].items():
        if d[0] == 0: n['m'][k] = [0, d[1], put(rd(d[2], np.int8, np_ * 3).reshape(-1, 3)[ps])]; continue
        ix = mp[rd(d[3], np.uint16, d[4]).astype(int)]; ok = ix >= 0
        if ok.any(): n['m'][k] = [1, d[1], put(rd(d[2], np.int8, d[4] * 3).reshape(-1, 3)[ok]), put(ix[ok].astype(np.uint16)), int(ok.sum())]
    # the skin below the hem is the business of whatever somebody wears there
    sk = P['skin_m']; sy = rd(sk['p'], np.int16, sk['np'] * 3).reshape(-1, 3)[:, 1] * 1e-4; n_ = (sk['np'] + 7) // 8
    for k in ('hide', 'under'): v = np.unpackbits(rd(e[k], np.uint8, n_), bitorder='little')[:sk['np']]; v[sy < hem + .03] = 0; n[k] = put(np.packbits(v, bitorder='little'))
    P[name + 'T_m'] = n; print(name, 'points', np_, '->', len(ps), 'hem', round(float(hem), 3), 'triangles', [len(t) for t in lod])
open(f'{D}/humans.bin', 'wb').write(b); json.dump(M, open(f'{D}/humans.json', 'w'), separators=(',', ':')); print('size', len(b))
