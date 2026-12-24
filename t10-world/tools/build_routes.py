"""Bus routes on the real streets: loops through given corners, smooth paths in the right lane, stops at the kerb.
usage: build_routes.py <assets/world>   (writes bus.json, takes parked cars out of the bus bays and out of the bus's way in world.json)"""
import sys, json, math, heapq, re
import numpy as np
from PIL import Image
D = sys.argv[1]; W = json.load(open(f'{D}/world.json')); N = np.array(W['nodes'], float).reshape(-1, 2) / 10; b = W['b']; TY = np.array(Image.open(f'{D}/type.png').convert('L')); OK = ('primary', 'secondary', 'tertiary', 'residential', 'unclassified')
HT = None
def ty(x, y): u, v = int((x - b[0]) / (b[1] - b[0]) * W['tw']), int((b[3] - y) / (b[3] - b[2]) * W['th']); return int(TY[v, u]) if 0 <= u < W['tw'] and 0 <= v < W['th'] else 6
ADJ, NAMES = {}, {}
for r in W['roads']:
    c, name, hw, one, lanes, *ids = r; cl = c.replace('_link', '')
    if cl not in OK: continue
    for p, q in zip(ids, ids[1:]):
        l = math.dist(N[p], N[q]); R = dict(c=c, n=name, hw=hw / 10, one=one, l=lanes); ADJ.setdefault(p, []).append((q, l, R)); NAMES.setdefault(p, set()).add(name); NAMES.setdefault(q, set()).add(name)
        if not one: ADJ.setdefault(q, []).append((p, l, R))
KEYS = np.array(sorted(set(ADJ) | {q for l in ADJ.values() for q, *_ in l}))
def near(x, y): return int(KEYS[np.argmin(np.hypot(N[KEYS, 0] - x, N[KEYS, 1] - y))])
def go(a, b_, prev):
    """shortest way without turning round on the spot"""
    q = [(0, a, prev)]; seen = {}; back = {}
    while q:
        d, n, p = heapq.heappop(q)
        if (n, p) in seen: continue
        seen[n, p] = d
        if n == b_ and d > 0:
            out = [(n, p)]
            while out[-1] in back: out.append(back[out[-1]])
            return [k[0] for k in out[::-1]]
        for m, l, R in ADJ.get(n, []):
            if m == p or (m, n) in seen: continue
            t = 0
            if p is not None: u, v = N[n] - N[p], N[m] - N[n]; cs = u @ v / (np.linalg.norm(u) * np.linalg.norm(v) + 1e-9); t = 0 if cs > .5 else 12 if cs > -.35 else 400
            nd = d + l * (1.6 if R['c'].startswith('res') else 1) + t; back.setdefault((m, n), (n, p)) if (m, n) not in back or nd < seen.get((m, n), 1e9) and cost.get((m, n), 1e9) > nd else None
            if cost.get((m, n), 1e9) > nd: cost[m, n] = nd; back[m, n] = (n, p); heapq.heappush(q, (nd, m, n))
    raise SystemExit(f'no way {a} {b_}')
cost = {}
ROUTES = [('6', 'NEPPERHAN AV', 'ASHBURTON AV', 5, [(-456, -49), (-246, -54), (0, 118), (150, 316), (448, 472), (621, 697), (631, 791), (436, 797), (3, 803), (-187, 831), (-382, 895), (-447, 480), (-519, 248), (-583, 1)]),
          ('7', 'YONKERS AV', 'GETTY SQ', 5, [(613, 353), (392, 371), (137, 333), (38, 168), (-118, 60), (-217, -16), (-277, 67), (-354, 180), (-177, 267), (-52, 256), (102, 214), (211, 392), (392, 371), (894, 365), (1066, 327), (1048, 430), (1051, 630), (806, 769), (658, 452)]),
          ('8', 'NEW MAIN ST', 'SOUTH BROADWAY', 4, [(-456, -49), (-415, -125), (-275, -302), (-231, -443), (-193, -611), (-177, -573), (-172, -279), (-206, -31), (-277, 67), (-354, 180), (-442, 229), (-519, 248), (-583, 1)]),
          ('10', 'ELM ST', 'MAPLE ST', 3, [(-113, 43), (35, 42), (225, -5), (271, 63), (299, 134), (382, 102), (503, 49), (590, 295), (613, 353), (392, 371), (137, 333), (38, 168), (-118, 60)])]
REAL = [tuple(map(float, q)) for q in re.findall(r'\[(-?\d+), (-?\d+)\]', re.search(r'export const STOPS = (\[\[.*?\]\]);', open(__file__.replace('tools/build_routes.py', 'js/streets.js')).read()).group(1))]   # the real stop places on the open map
CT = {}
NB = {}
for p, l in ADJ.items():
    for q, *_ in l: NB.setdefault(p, set()).add(q); NB.setdefault(int(q), set()).add(p)
CROSS = [int(n) for n in KEYS if len(NB.get(int(n), ())) > 2]
for k, l in ((1, W['stops']), (2, W['signals'])):
    for x, y, *_ in l:
        x, y = x / 10, y / 10; e = min(CROSS, key=lambda n: math.dist(N[n], (x, y)))
        if math.dist(N[e], (x, y)) < 20: CT[int(e)] = k
def dens(P, st=1.0):
    P = np.array(P); d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; s = np.arange(0, d[-1], st); return np.c_[np.interp(s, d, P[:, 0]), np.interp(s, d, P[:, 1])], s
def simp(P, e=.05):
    keep = [0, len(P) - 1]; st = [(0, len(P) - 1)]
    while st:
        i, j = st.pop()
        if j - i < 2: continue
        a, c = P[i], P[j]; v = c - a; l = np.linalg.norm(v) + 1e-9; q = P[i + 1:j] - a; dd = np.abs(q[:, 0] * v[1] - q[:, 1] * v[0]) / l; k = int(np.argmax(dd))
        if dd[k] > e: k += i + 1; keep.append(k); st += [(i, k), (k, j)]
    return sorted(keep)
trees = np.array([[t[0] / 10, t[1] / 10] for t in W['trees'] if t]); posts = np.array([[p[0] / 10, p[1] / 10] for p in [q for l in W['poles'] for q in l] + W['lamps']]); cars = np.array([[c[0] / 10, c[1] / 10] if c else [1e6, 1e6] for c in W['cars']]); CL = {0: 2.39, 1: 2.09, 2: 2.37, 3: 2.67, 4: 2.77, 5: 2.36, 6: 6, 7: 3.6}
out = []; gone = set(); used = []
for no, a_, b2, per, wp in ROUTES:
    ids = [near(*wp[0])]
    for i in range(1, len(wp) + 1): cost.clear(); t = near(*wp[i % len(wp)]); leg = go(ids[-1], t, ids[-2] if len(ids) > 1 else None); ids += leg[1:]
    ids = ids[:-1]; n = len(ids); seg = []                                                   # one closed loop of nodes
    for i in range(n): p, q = ids[i], ids[(i + 1) % n]; R = next(R for m, l, R in ADJ[p] if m == q); u = N[q] - N[p]; l = np.linalg.norm(u); u /= l; o = (max(1.28, min(R['hw'] - 3.25, 2.4)) if not R['one'] else max(0, min(R['hw'] - 3.9, 3.0))); seg.append((p, q, R, u, l, o))
    pts, att = [], []                                                                        # lane line with round corners
    for i, (p, q, R, u, l, o) in enumerate(seg):
        nx, P1, P2 = np.array((u[1], -u[0])), N[p], N[q]; pv, nxs = seg[i - 1], seg[(i + 1) % n]; t0, t1 = (min(l * .45, max(2., 9.5 * math.sqrt(max(0, 1 - max(-1, w @ u)) / 1))) for w in (pv[3], nxs[3])); A, B = P1 + u * t0 + nx * o, P2 - u * t1 + nx * o; pts.append((A, B, R, q, nx))
    L = []
    for i, (A, B, R, q, nx) in enumerate(pts):
        L.append(A); L.append(B); C = pts[(i + 1) % n][0]; u, v = seg[i][3], seg[(i + 1) % n][3]; cr = u[0] * v[1] - u[1] * v[0]; g = np.linalg.norm(C - B)
        if g > .3:
            if abs(cr) > .08: t = ((C[0] - B[0]) * v[1] - (C[1] - B[1]) * v[0]) / cr; M = B + u * max(0, min(t, g * 1.2))
            else: M = (B + C) / 2
            L += [(1 - t) ** 2 * B + 2 * t * (1 - t) * M + t * t * C for t in np.linspace(0, 1, 9)[1:-1]]
    L.append(L[0]); P, S = dens(L); 
    for _ in range(3): P = (np.roll(P, 1, 0) + P * 2 + np.roll(P, -1, 0)) / 4
    m = len(P); tan = np.roll(P, -2, 0) - np.roll(P, 2, 0); tan /= np.linalg.norm(tan, axis=1, keepdims=True); nor = np.c_[tan[:, 1], -tan[:, 0]]; ta, tb = np.roll(tan, 3, 0), np.roll(tan, -3, 0); cur = np.abs(ta[:, 0] * tb[:, 1] - ta[:, 1] * tb[:, 0]) / 6
    mid = np.array([(N[p] + N[q]) / 2 for p, q, *_ in seg]); jn = [(i, q) for i, (p, q, *_ ) in enumerate(seg) if len(NAMES.get(q, ())) > 1]; own = np.zeros(m, int); k = 0                                     # which street each metre belongs to
    SA = np.array([N[s[0]] for s in seg]); SB = np.array([N[s[1]] for s in seg]); hint = 0
    for i in range(m):
        best = (9e9, 0)
        for j in range(hint - 1, hint + 4): j %= n; A, B = SA[j], SB[j]; v = B - A; t = np.clip((P[i] - A) @ v / (v @ v), 0, 1); dd = np.linalg.norm(A + v * t - P[i]) + abs(j - hint) % n * 1e-4; best = min(best, (dd, j))
        own[i] = hint = best[1]
    # places to stop: straight, a real sidewalk, not on a corner, nothing in front of the doors
    ci = [int(np.argmin(np.hypot(*(P - N[q]).T))) for _, q in jn]; big = {}
    for (i, q), c in zip(jn, ci): big[c] = q
    def cost_(i):
        J = [(i + k) % m for k in range(-12, 9)]; R = seg[own[i]][2]; c = cur[J].max() * 900
        if cur[J].max() > .022: return 1e6
        o = nor[i] @ (P[i] - SA[own[i]]); e = R['hw']; f, r = P[i] + tan[i] * 1.75, P[i] - tan[i] * 3.2; k = lambda s, d: P[i] + tan[i] * s + nor[i] * (e - o + d)
        for s in (-6, -3.2, 0, 1.75, 3.4): c += 0 if ty(*k(s, 1.0)) == 2 else 70
        for d in (1.6, 2.4): c += 0 if ty(*k(1.75, d)) in (2, 3, 6, 0) else 60
        near_c = min((min(abs(i - q), m - abs(i - q)) for q in big), default=99); c += max(0, 17 - near_c) * 14; c += sum(40 for s in (1.75, -3.2) for Z in (posts, trees) if np.min(np.hypot(*(Z - k(s, .7)).T)) < 1.15); c += 6 * np.sum(np.hypot(*(cars - k(-2, -1)).T) < 7)
        if c < 400: # no pole where the bus swings in or out
            v = max(0, e - 1.275 - .28 - o); L = posts[np.abs(posts - P[i]).sum(1) < 60]
            for d in range(-34, 27, 2):
                f = 0 if d < -28 else (d + 28) / 17 if d < -11 else 1 if d < 3 else max(0, 1 - (d - 3) / 17); f = min(1, f); f = f * f * (3 - 2 * f); q = (i + d) % m; w = L - P[q] - nor[q] * v * f
                if len(w) and np.any((np.abs(w @ tan[q]) < 1.3) & (np.abs(w @ nor[q]) < 1.275 + (.62 if -30 < d < -6 or d > 2 else .3))): c += 150; break
        return c
    CO = np.array([cost_(i) for i in range(m)]); stops = []; cnt = round(m / 265); i0 = 0
    if no == '10': i0 = int(np.argmin(np.hypot(*(P - np.array((-30, 41))).T)))
    elif no == '6': i0 = int(np.argmin(np.hypot(*(P - np.array((-85, 62))).T)))
    elif no == '7': i0 = int(np.argmin(np.hypot(*(P - np.array((-95, 74))).T)))
    elif no == '8': i0 = int(np.argmin(np.hypot(*(P - np.array((-181, -120))).T)))
    # first the real stops along the way, on our side of the street
    for q in REAL:
        dq = np.hypot(*(P - np.array(q)).T); i = int(np.argmin(dq))
        if dq[i] > 13 or nor[i] @ (np.array(q) - P[i]) < 0: continue
        nc = lambda j: min((min(abs(j - q), m - abs(j - q)) for q in big), default=99); best = min((CO[(i + d) % m] - max(0, 17 - nc((i + d) % m)) * 14 + max(0, 5 - nc((i + d) % m)) * 14 + abs(d + 3) * 5, (i + d) % m) for d in range(-26, 27))   # real ones do stand near corners
        if best[0] < 420 and all(min((best[1] - s) % m, (s - best[1]) % m) > 90 for s in stops): stops.append(best[1]); print('  real stop', q, '->', P[best[1]].round())
    fix_ = list(stops)
    for k in range(cnt):
        t = i0 + k * m / cnt
        if any(min((t - s) % m, (s - t) % m) < 120 for s in fix_): continue
        w = 0; w = 34 if k == 0 else 70; best = min((CO[int(t + d) % m] + abs(d) * (2.2 if k == 0 else .7), int(t + d) % m) for d in range(-w, w + 1)); stops.append(best[1]) if best[0] < 400 else print('  no place near', P[int(t) % m].round(), best)
    stops = sorted(set(stops)); stops = [s for i, s in enumerate(stops) if (s - stops[i - 1]) % m > 110 or len(stops) == 1]; sh = np.zeros(m); info = []
    for i in stops:
        R = seg[own[i]][2]; o = nor[i] @ (P[i] - SA[own[i]]); v = max(0, R['hw'] - 1.275 - .28 - o)
        for d in range(-32, 24):
            f = 0 if d < -28 else (d + 28) / 17 if d < -11 else 1 if d < 3 else max(0, 1 - (d - 3) / 17); f = min(1, f); f = f * f * (3 - 2 * f); sh[(i + d) % m] = max(sh[(i + d) % m], v * f)
        ahead = sorted(((c - i) % m, q) for c, q in big.items()); back = sorted(((i - c) % m, q) for c, q in big.items()); on = R['n']; nm = None
        for dd, q in (back[:1] if back[0][0] < 42 else []) + sorted(ahead[:2] + back[:2]):
            c = [x for x in NAMES[q] if x and x != on and 'Parkway' not in x]
            if c: nm = c[0]; break
        info.append([i, nm or on])
    Pk = P + nor * sh[:, None]
    # nothing parked in the way
    dz = np.array([[math.cos(math.radians(c[2])), math.sin(math.radians(c[2]))] if c else [1, 0] for c in W['cars']])
    for j in np.where(np.min(np.abs(cars[:, None, 0] - P[None, ::12, 0]) + np.abs(cars[:, None, 1] - P[None, ::12, 1]), 1) < 14)[0]:
        c = W['cars'][j]; i = int(np.argmin(np.hypot(*(Pk - cars[j]).T))); v = cars[j] - Pk[i]; al = abs(dz[j] @ tan[i]); hl = CL.get(c[3], 2.4); hwid = .95 if c[3] not in (6, 7) else 1.25; r = hl * math.sqrt(1 - min(1, al) ** 2) + hwid * al
        if abs(v @ nor[i]) < 1.275 + r + .16 and abs(v @ tan[i]) < 6: gone.add(int(j))
    keep = simp(Pk, .045); ks = set(keep) | {s for s, _ in info}; keep = sorted(ks); cum = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[Pk, Pk[:1]], axis=0).T))]; ctl = []
    for (i, q), c in zip(jn, ci):
        if q in CT: ctl.append([round(float(cum[c]), 1), CT[q], int(abs(tan[c - 8 if c > 8 else 0][0]) > .7)])
    out.append(dict(no=no, a=a_, b=b2, n=per, len=round(float(cum[-1]), 1), p=[int(round(v * 100)) for i in keep for v in (Pk[i][0], Pk[i][1])], st=[[round(float(cum[i]), 1), re.sub(r'\bAvenue\b', 'Av', re.sub(r'\bStreet\b', 'St', re.sub(r'\bSouth\b', 'S', re.sub(r'\bNorth\b', 'N', re.sub(r'\bPlace\b', 'Pl', nm or ''))))).upper(), round(float(seg[own[i]][2]['hw'] - nor[i] @ (Pk[i] - SA[own[i]])), 2)] for i, nm in info], ct=sorted(ctl)))
    print(no, a_, 'length', m, 'points', len(keep), 'nodes', n, 'stops', len(info), [(int(P[i][0]), int(P[i][1]), nm, int(CO[i])) for i, nm in info], 'lights', len(ctl), 'min radius', round(1 / cur.max(), 1))
for j in gone: W['cars'][j] = 0
print('parked cars taken away', len(gone)); json.dump(dict(r=out, rm=[], mv=[]), open(f'{D}/bus.json', 'w'), separators=(',', ':'))   # then tools/bus_sweep.js fills rm and mv
json.dump(W, open(f'{D}/world.json', 'w'), separators=(',', ':'), ensure_ascii=False)
