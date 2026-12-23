"""Adds a very light version of every body part, clothing piece and hairstyle for people far down the street."""
import json, numpy as np, meshoptimizer as mo
D = 'assets/humans/'; J = json.load(open(D + 'humans.json')); B = bytearray(open(D + 'humans.bin', 'rb').read()); base = len(B); tot = [0, 0]
def arr(o, t, n): return np.frombuffer(bytes(B[o:o + np.dtype(t).itemsize * n]), dtype=t).copy()
def put(a):
    while len(B) % 4: B.append(0)
    o = len(B); B.extend(a.tobytes()); return o
for name, e in J['parts'].items():
    del e['lod'][3:]; o, n = e['lod'][2]; P = arr(e['p'], np.int16, e['np'] * 3).reshape(-1, 3) * 1e-4; W = arr(e['weld'], np.uint16, e['nv']); I = arr(o, np.uint16, n).astype(np.uint32); V = P[W].astype(np.float32); t = n // 3; tot[0] += t
    keep = {'eyes': 1, 'brow': 0, 'lash': 0}.get(e.get('slot'), None)
    if keep == 0: e['lod'].append([o, 0]); continue
    if keep == 1 or t < 220: e['lod'].append([o, n]); tot[1] += t; continue
    want = int(max(t * .36, 150)) * 3; best = I
    if e.get('slot') == 'hair' and e.get('tex') != 'fuzz':   # hair made of cards: keep every third card's worth of triangles is not possible, so simplify loosely
        want = int(t * .5) * 3
    for err in (.02, .05, .1, .2):
        d = np.zeros(n, np.uint32); k = mo.simplify(d, I, V, n, e['nv'], target_index_count=want, target_error=err)
        if k < len(best): best = d[:k].copy()
        if k <= want * 1.1: break
    e['lod'].append([put(best.astype(np.uint16)), len(best)]); tot[1] += len(best) // 3; print(name, t, '->', len(best) // 3)
json.dump(J, open(D + 'humans.json', 'w'), separators=(',', ':')); open(D + 'humans.bin', 'wb').write(B); print('bytes', base, len(B), 'triangles', tot)
