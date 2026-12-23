"""Adds a closed hand to the people: how every point of the hands moves when the fingers close around something,
and where a held thing sits in the hand. usage: hand_grip.py <mh download folder> [assets/humans/]"""
import sys, json, math, os
import numpy as np
MH, A = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'assets/humans/'
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_humans.py')).read(); sys.argv = ['build_humans.py', MH, '/tmp/none']
exec(src[:src.index('RB = {s: relax')].replace("os.makedirs(OUT + '/tex', exist_ok=True)", ''))
# where each part of a finger points when the hand is closed around a handle: degrees from the direction of the palm towards the inside
CLOSED = {'index': (55, 133, 192), 'middle': (62, 144, 206), 'ring': (66, 150, 213), 'pinky': (68, 152, 216)}
# the thumb: (along the palm, towards the pointing finger, out of the palm)
THUMB = [(.32, .34, .88), (.80, .16, .58), (.97, -.10, -.22)]
def unit(v): return v / np.linalg.norm(v)
def turn(a, b):
    """the smallest turn that brings direction a onto b"""
    x = np.cross(a, b); l = np.linalg.norm(x); return np.eye(3) if l < 1e-6 else rotm(x / l, math.atan2(l, a @ b))
def frame(V, sd):
    """hand joint, along the fingers, along the knuckles (little finger to pointing finger), out of the palm"""
    h = head_of('hand_' + sd, V); pal = unit(head_of('middle_01_' + sd, V) - h); side = head_of('index_01_' + sd, V) - head_of('pinky_01_' + sd, V); side = unit(side - pal * (side @ pal)); n = np.cross(side, pal) * (1 if sd == 'r' else -1)
    return h, pal, side, unit(n)
def grip(V):
    acc = np.zeros_like(V); tot = np.zeros(len(V))
    for sd in 'lr':
        h, pal, side, n = frame(V, sd); g = -1 if sd == 'l' else 1
        for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
            M, c, old = np.eye(3), np.zeros(3), 0.
            heads = [head_of(f'{f}_0{j + 1}_{sd}', V) for j in range(3)]; tip = V[FW[:, ALL.index(f'{f}_03_{sd}')] > .95]; ends = heads[1:] + [tip[np.argmax(((tip - heads[2]) ** 2).sum(1))]]
            for j in range(3):
                b = f'{f}_0{j + 1}_{sd}'; p = heads[j]; d = unit(ends[j] - p)
                if f == 'thumb':
                    x, y, z = THUMB[j]; R = turn(d, M.T @ unit(pal * x + side * y + n * z))
                else:
                    a = math.radians(CLOSED[f][j]) - math.atan2(d @ n, d @ pal); R = rotm(side, g * (a - old)); old = a
                    if j == 0:                                       # fingers close next to each other, not spread
                        m = unit(head_of(f'middle_02_{sd}', V) - head_of(f'middle_01_{sd}', V)); e = math.atan2(np.cross(d - n * (d @ n), m - n * (m @ n)) @ n, (d - n * (d @ n)) @ (m - n * (m @ n))); R = R @ rotm(n, e * .8)
                c = M @ (p - R @ p) + c; M = M @ R; w = FW[:, ALL.index(b)][:, None]; acc += w * (V @ M.T + c); tot += w[:, 0]
    return acc + V * (1 - tot[:, None])
J = json.load(open(A + 'humans.json')); B = bytearray(open(A + 'humans.bin', 'rb').read())
if 'grip' in J: B = B[:J['grip']['at']]
at = len(B); J['grip'] = dict(at=at, s=0, hand={})
bodyF = [f for (f, t), g in zip(F0, G0) if g == 'body']; D = {}
for s in SEX:
    V = relax(base[s]); W = grip(base[s]); e = J['parts']['skin_' + s]; pos = np.frombuffer(bytes(B), np.int16, e['np'] * 3, e['p']).reshape(-1, 3) * 1e-4
    from scipy.spatial import cKDTree
    d, i = cKDTree(V * U).query(pos); assert d.max() < 2e-4, d.max()
    Q, _ = tris([(f, f) for f in bodyF]); nr = np.zeros_like(W); a = np.cross(W[Q[:, 1]] - W[Q[:, 0]], W[Q[:, 2]] - W[Q[:, 0]])
    for k in range(3): np.add.at(nr, Q[:, k], a)
    nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
    D[s] = ((W - V)[i] * U, nr[i]); H = {}
    for sd in 'lr':
        h, pal, side, n = frame(base[s], sd); k = [head_of(f'{f}_01_{sd}', base[s]) for f in ('index', 'middle', 'ring', 'pinky')]; t = [W[(FW[:, ALL.index(f'{f}_03_{sd}')] > .8)].mean(0) for f in ('index', 'middle', 'ring', 'pinky')]
        km = np.mean(k, 0) - h; size = (km @ pal) / 10.85 * 1.0; c = h + pal * (km @ pal) * .845 + side * (km @ side) + n * size * 2.25; ax = unit(k[0] - k[3] + side * np.linalg.norm(k[0] - k[3]) * .6); H[sd] = dict(c=np.round((c - h) * U, 4).tolist(), up=np.round(ax, 4).tolist(), fw=np.round(unit(pal - ax * (pal @ ax)), 4).tolist())
        print(s, sd, H[sd], 'gap cm', np.linalg.norm(np.mean(k, 0) - np.mean(t, 0)) * 10)
    J['grip']['hand'][s] = H
sc = max(np.abs(d).max() for d, _ in D.values()) / 127; J['grip']['s'] = round(float(sc), 9)
for s, (d, nr) in D.items():
    q = np.round(d / sc).astype(np.int8); nz = np.flatnonzero(np.abs(q).max(1) > 0); r = []
    for a in (nz.astype(np.uint16), q[nz], np.round(nr[nz] * 127).astype(np.int8)): B += b'\0' * (-len(B) % 4); r.append(len(B)); B += a.tobytes()
    J['parts']['skin_' + s]['grip'] = [len(nz), *r]; print(s, len(nz), 'points of the hands')
B += b'\0' * (-len(B) % 4); open(A + 'humans.bin', 'wb').write(B); json.dump(J, open(A + 'humans.json', 'w'), separators=(',', ':')); print('added', len(B) - at, 'bytes')
