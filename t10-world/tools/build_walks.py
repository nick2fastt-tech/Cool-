"""Ten ways the dead walk. Finds the best repeating stretch in recorded walks (CMU motion capture), lets dead arms hang and swing by themselves,
and adds the result to anims.json / anims.bin as zw0 .. zw9. Run after build_anims.py.
usage: build_walks.py <folder of skeleton .glb> <humans.json> <folder with anims.*> [folder for pictures]"""
import sys, os, json
import numpy as np
A_ = sys.argv[1:]; SRC, HUM, OUT = A_[:3]; PIC = A_[3] if len(A_) > 3 else None
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_anims.py')).read().split('# name: (file')[0])   # its maths and its skeleton
FPS = 30; I = {n: i for i, n in enumerate(B)}; OFF = np.array([J[b] - J[PAR[b]] if b else J[0] * 0 for b in range(22)]); floor = H['joints']['m']['floor']
legT = np.linalg.norm(OFF[I['calf_l']]) + np.linalg.norm(OFF[I['foot_l']]); kids = {b: [c for c in range(22) if c == b or (lambda x: any(x == b or (x := PAR[x]) == b for _ in range(22) if x > 0))(c)] for b in range(22)}
SOLE = [(I[n + s], np.array([0, floor - J[I[n + s]][1], z])) for s in 'lr' for n, z in (('ball_', .05), ('foot_', -.05))]
rad = np.radians; unit = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)
def ax(a, ang): a = np.broadcast_to(np.asarray(a, float), (len(ang), 3)); s = np.sin(ang / 2)[:, None]; return np.concatenate([a * s, np.cos(ang / 2)[:, None]], 1)
def arc(a, b): a, b = unit(a), unit(b); return unit(np.concatenate([np.cross(a, b), 1 + (a * b).sum(-1, keepdims=True)], -1))
def nl(a, b, w): s = np.sign((a * b).sum(-1, keepdims=True)); return unit(a * (1 - w) + b * s * w)
def retarget(f):
    ix, off, par, T, G, tr = load(f); k = legT / (np.linalg.norm(off[ix['ltibia']]) + np.linalg.norm(off[ix['lfoot']])); tt = np.arange(T[0], T[-1], 1 / FPS); fi = np.clip(np.searchsorted(T, tt), 0, len(T) - 1); G = G[:, fi]; tr = tr[fi] * k; F = len(fi); GT = np.zeros((22, F, 4))
    for b, n in enumerate(B):
        s = MAP[n]; g = G[ix[s]]; base, sd = n[:-2], n[-2:]
        if base in CH: g = qmul(g, np.tile(between(J[I[CH[base] + sd]] - J[b], off[ix[SCH[s]]]), (F, 1)))
        elif base == 'hand': g = qmul(g, np.tile(between(J[b] - J[I['lowerarm' + sd]], off[ix[s]]), (F, 1)))
        elif n == 'neck_01': g = unit(G[ix['lowerneck']] * .5 + G[ix['upperneck']] * np.sign((G[ix['lowerneck']] * G[ix['upperneck']]).sum(-1, keepdims=True)) * .5)
        GT[b] = g
    return GT, tr
def fk(GT, root):
    P = np.zeros((22, len(root), 3)); P[0] = root
    for b in range(1, 22): P[b] = P[PAR[b]] + qrot(GT[PAR[b]], np.tile(OFF[b], (len(root), 1)))
    return P
def cycle(GT, tr, lo, hi, fast):
    """start and end where pose and speed are the same, on a stretch that goes straight ahead"""
    F = len(tr); w = np.hanning(51); w /= w.sum(); pad = np.pad(tr[:, [0, 2]], ((25, 25), (0, 0)), 'edge'); v = np.gradient(np.stack([np.convolve(pad[:, i], w, 'valid') for i in (0, 1)], 1), axis=0) * FPS; sp = np.hypot(*v.T); hd = np.unwrap(np.arctan2(v[:, 0], v[:, 1]))
    Q = qmul(np.tile(ax([0, 1, 0], -hd), (22, 1, 1)), GT); Q *= np.sign(Q[..., 3:] + 1e-9); V = np.moveaxis(Q, 0, 1).reshape(F, -1); D = np.gradient(V, axis=0) * 3; med = np.median(sp[sp > .12]); best = (1e9,)
    for a in range(10, F - 10 - int(lo * FPS)):
        for b in range(a + int(lo * FPS), min(F - 10, a + int(hi * FPS))):
            if abs(hd[b] - hd[a]) > .2 or np.ptp(hd[a:b]) > .5 or sp[a:b].mean() < med * fast: continue
            e = ((V[a] - V[b]) ** 2).sum() + ((D[a] - D[b]) ** 2).sum()
            if e < best[0]: best = (e, a, b, hd[b] - hd[a])
    return best
def loop(GT, tr, a, b, bend):
    n = b - a; G = GT[:, a:b + 1].copy(); t = tr[a:b + 1].copy(); r = np.arange(n + 1) / n
    # a slight curve becomes a straight line
    q = ax([0, 1, 0], -bend * (r - .5)); d = np.diff(t, axis=0); d = np.concatenate([d[:1] * 0, qrot(q[1:], d)]); y = t[:, 1].copy(); t = np.cumsum(d, 0); t[:, 1] = y; G = qmul(np.tile(q, (22, 1, 1)), G)
    q = ax([0, 1, 0], np.full(n + 1, -np.arctan2(t[-1, 0] - t[0, 0], t[-1, 2] - t[0, 2]))); G = qmul(np.tile(q, (22, 1, 1)), G); t = qrot(q, t * [1, 0, 1]) + t * [0, 1, 0]; D = (t[-1] - t[0]) * [1, 0, 1]; speed = np.hypot(D[0], D[2]) / (n / FPS); t = t - D * r[:, None]
    W = min(9, n // 5); G0, t0 = G.copy(), t.copy()
    for i in range(W + 1):                                                # the end flows into the beginning
        w = .5 * (i / W) ** 2 * (3 - 2 * i / W); G[:, n - W + i] = nl(G0[:, n - W + i], G0[:, i] if i else G0[:, 0], 0) * 1; j = n - W + i; G[:, j] = nl(G0[:, j], G0[:, 0], w); t[j] = t0[j] * (1 - w) + t0[0] * w; w = .5 * (1 - i / W) ** 2 * (1 + 2 * i / W); G[:, i] = nl(G0[:, i], G0[:, n], w) if i else nl(G0[:, 0], G0[:, n], .5); t[i] = t0[i] * (1 - w) + t0[n] * w
    return G[:, :n], t[:n], speed
def warp(G, t, speed, k, steps, ph=0.):
    """jerks: the walk stalls and rushes on. the way over the ground is stretched in the same way, so no foot slides"""
    n = len(t); u = np.arange(n) / n; x = (u + k / (2 * np.pi * steps) * np.sin(2 * np.pi * (steps * u + ph)) - k / (2 * np.pi * steps) * np.sin(2 * np.pi * ph)) * n; i = np.floor(x).astype(int); f = (x - i)[:, None]; a, b = i % n, (i + 1) % n; G2 = nl(G[:, a], G[:, b], f[None]); t2 = t[a] * (1 - f) + t[b] * f; t2[:, 2] += speed / FPS * (x - np.arange(n)); return G2, t2
def turn(G, j, a, ang):                                                   # everything from joint j on turns around axis a
    n = G.shape[1]; q = ax(a, np.broadcast_to(np.asarray(ang, float), (n,)))
    for c in kids[I[j]]: G[c] = qmul(q, G[c])
def aim(G, j, c, d, w=1.):                                                # the limb j -> c points along d
    q = nl(np.tile([0, 0, 0, 1.], (G.shape[1], 1)), arc(qrot(G[I[j]], np.tile(OFF[I[c]], (G.shape[1], 1))), np.broadcast_to(np.asarray(d, float), (G.shape[1], 3))), w)
    for k in kids[I[j]]: G[k] = qmul(q, G[k])
def dangle(G, t, speed, s, fwd=.10, out=.10, drag=2.2, hand=.35):
    """an arm nobody uses: two weights on strings, pulled along by the shoulder"""
    n = len(t); sg = 1 if J[I['hand_' + s]][0] > 0 else -1; root = t.copy(); root[:, 2] += speed / FPS * np.arange(n); S = fk(G, root)[I['upperarm_' + s]]; L1, L2 = np.linalg.norm(OFF[I['lowerarm_' + s]]), np.linalg.norm(OFF[I['hand_' + s]]) + .06; D = np.array([0, 0, speed * n / FPS]); e = S[0] + [0, -L1, 0]; h = e + [0, -L2, 0]; ve, vh = np.array([0, 0, speed]) * 1., np.array([0, 0, speed]) * 1.; E, Hn = np.zeros((n, 3)), np.zeros((n, 3)); SUB = 12; dt = 1 / FPS / SUB; bias = np.array([sg * out, 0, fwd]) * 9.8
    for c in range(7):
        for i in range(n):
            p0, p1 = S[i] + D * c, (S[i + 1] if i + 1 < n else S[0] + D) + D * c
            for m in range(SUB):
                p = p0 + (p1 - p0) * (m + 1) / SUB; e0, h0 = e, h; air = np.array([0, 0, speed]); ve = ve + ([0, -9.8, 0] + bias - (ve - air) * drag) * dt; vh = vh + ([0, -9.8, 0] + bias * 1.6 - (vh - air) * drag) * dt; e, h = e + ve * dt, h + vh * dt
                for _ in range(4):
                    x = e - p; e = p + x / np.linalg.norm(x) * L1; x = h - e; k = (np.linalg.norm(x) - L2) * x / np.linalg.norm(x) / 2; e = e + k; h = h - k
                    if (h[0] - p[0]) * sg < .05: h[0] = p[0] + sg * .05
                    if (e[0] - p[0]) * sg < .03: e[0] = p[0] + sg * .03
                x = e - p; e = p + x / np.linalg.norm(x) * L1; x = h - e; h = e + x / np.linalg.norm(x) * L2; ve, vh = (e - e0) / dt, (h - h0) / dt
            if c == 6: j = (i + 1) % n; o = D * c + (D if i + 1 == n else 0); E[j], Hn[j] = e - o, h - o
    aim(G, 'upperarm_' + s, 'lowerarm_' + s, E - S); aim(G, 'lowerarm_' + s, 'hand_' + s, Hn - E); q = arc(qrot(G[I['hand_' + s]], np.tile(qrot_i(s), (n, 1))), Hn - E); G[I['hand_' + s]] = qmul(nl(np.tile([0, 0, 0, 1.], (n, 1)), q, hand), G[I['hand_' + s]])
def qrot_i(s): return unit(OFF[I['hand_' + s]])
def bent(G, s, up, low, w=1., sway=.06, ph=0.):                           # an arm held somewhere: directions [out, up, forward]
    n = G.shape[1]; sg = 1 if J[I['hand_' + s]][0] > 0 else -1; u = np.arange(n) / n * 2 * np.pi; f = lambda d, k: unit(np.stack([sg * d[0] + sway * np.sin(u * 2 + k), d[1] + sway * np.sin(u + k * 2), d[2] + sway * .6 * np.cos(u * 2 + k * 3)], 1)); c = G[I['spine_03']]; y = qrot(c, np.tile([0, 0, 1.], (n, 1))); yaw = ax([0, 1, 0], np.arctan2(y[:, 0], y[:, 2]))
    aim(G, 'upperarm_' + s, 'lowerarm_' + s, qrot(yaw, f(up, ph)), w); aim(G, 'lowerarm_' + s, 'hand_' + s, qrot(yaw, f(low, ph + 1)), w)
X, Y, Z = [1, 0, 0], [0, 1, 0], [0, 0, 1]; wave = lambda n, k, ph=0.: np.sin(2 * np.pi * (k * np.arange(n) / n + ph)); bump = lambda n, at, w: np.exp(-((np.arange(n) / n - at + .5) % 1 - .5) ** 2 / w ** 2)
def w0(G, t, v): turn(G, 'head', Z, rad(9) + rad(5) * wave(G.shape[1], 1)); return G, t                                    # rolls its whole back with every step
def w1(G, t, v): G, t = warp(G, t, v, .45, 2, .1); dangle(G, t, v, 'r'); turn(G, 'head', Z, rad(-12)); return G, t                # drags one leg behind
def w2(G, t, v): turn(G, 'head', X, rad(-6)); return G, t                                                                      # both arms out, sways
def w3(G, t, v): turn(G, 'spine_02', X, rad(9)); turn(G, 'spine_03', Z, rad(-7)); dangle(G, t, v, 'r', .05); bent(G, 'l', (.12, -.12, 1), (-.05, .10, 1), .85); turn(G, 'neck_01', Z, rad(-13)); turn(G, 'head', Z, rad(-14)); return G, t     # one arm reaches, the other hangs dead
def w4(G, t, v): G, t = warp(G, t, v, .5, 1, .35); dangle(G, t, v, 'l', .14); dangle(G, t, v, 'r', .06); turn(G, 'head', X, rad(16)); turn(G, 'head', Z, rad(10)); return G, t   # falls onto its good leg, head hangs
def w5(G, t, v): turn(G, 'spine_01', X, rad(5)); dangle(G, t, v, 'l', .0, .05, 1.4); dangle(G, t, v, 'r', .0, .05, 1.4); turn(G, 'head', X, rad(-14)); turn(G, 'head', Z, rad(7) * wave(G.shape[1], 1)); return G, t     # bent double, arms swing below
def w6(G, t, v): bent(G, 'l', (.30, -.62, .55), (-.10, .30, 1), .9); bent(G, 'r', (.34, -.70, .40), (.02, .12, 1), .9, .08, 1.7); turn(G, 'head', X, rad(-12)); return G, t      # low, claws in front
def w7(G, t, v): dangle(G, t, v, 'r', .04, .02); turn(G, 'head', Z, rad(8)); return G, t                                          # hangs to one side
def w8(G, t, v): dangle(G, t, v, 'l', .08, .16, 1.2); turn(G, 'head', X, rad(8)); return G, t                                        # staggers, nearly falls
def w9(G, t, v):                                                                                                      # stiff, in jerks, bent wrists
    G, t = warp(G, t, v, .72, 4, .0); n = G.shape[1]; bent(G, 'l', (.22, -.95, .10), (-.35, .45, .80), 1, .03); bent(G, 'r', (.22, -.95, -.05), (-.30, .10, .90), 1, .03, 2.)
    for s in 'lr': turn(G, 'hand_' + s, X, rad(55))
    turn(G, 'neck_01', X, rad(-10)); turn(G, 'head', Z, rad(19) - rad(30) * bump(n, .62, .05)); turn(G, 'head', Y, rad(14) * bump(n, .2, .04)); return G, t
#        recording, shortest and longest cycle [s], how fast at least, style, scale of the speed
WAYS = [('120_22', 2.2, 6, .8, w0), ('105_25', 2.2, 5.5, .8, w1), ('104_43', 1.5, 6, .7, w2), ('105_05', 2.4, 5, .8, w3), ('105_24', 1.7, 4.5, .8, w4), ('136_02', 2.2, 4, .8, w5), ('136_10', 2.2, 5, .7, w6), ('132_35', 2.2, 5, .8, w7), ('105_09', 2.4, 7, .7, w8), ('132_39', 2.2, 4, .8, w9)]
def one(k):
    pre, lo, hi, fast, style = WAYS[k]; fn = next(x for x in sorted(os.listdir(SRC)) if x.startswith(pre + '-')); GT, tr = retarget(f'{SRC}/{fn}'); e, a, b, bend = cycle(GT, tr, lo, hi, fast); G, t, v = loop(GT, tr, a, b, bend); G, t = style(G, t, v); G = unit(G); n = len(t); P = fk(G, t); low = np.min([(P[j] + qrot(G[j], np.tile(o, (n, 1))))[:, 1] for j, o in SOLE], 0)
    m = np.array([low[(np.arange(-3, 4) + i) % n].mean() for i in range(n)]); t[:, 1] -= m * .85 + low.min() * .15; t[:, [0, 2]] -= t[:, [0, 2]].mean(0)
    # how much the lower foot slides on the ground while it carries the body
    P = fk(G, t + np.array([0, 0, 1]) * (np.arange(n) * v / FPS)[:, None]); f = np.stack([P[I['ball_l']], P[I['ball_r']]]); d = np.linalg.norm(np.diff(f[..., [0, 2]], axis=1), axis=-1) * FPS; hgt = f[:, :-1, 1]; st = hgt.argmin(0); slip = np.median(d[st, np.arange(n - 1)])
    print(f'zw{k} {fn[7:-4]:32s} frames {a}-{b} ({n / FPS:.1f} s) err {e:.2f} speed {v:.2f} m/s, slides {slip:.2f} m/s'); L = G.copy()
    for j in range(1, 22): L[j] = qmul(qinv(G[PAR[j]]), G[j])
    for i in range(1, n): L[:, i] *= np.where((L[:, i] * L[:, i - 1]).sum(-1, keepdims=True) < 0, -1, 1)
    if PIC: picture(G, t, k, f'zw{k} {fn[7:-4]}  {n / FPS:.1f}s  {v:.2f} m/s')
    return n, v, np.round(np.moveaxis(L, 0, 1) * 32767).clip(-32767, 32767).astype(np.int16), np.round(t * 1000).astype(np.int16)
def picture(G, t, k, name):
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (1600, 230), 'white'); d = ImageDraw.Draw(im); P = fk(G, t); d.line([0, 215, 1600, 215], fill='#bbb')
    for i in range(10):
        f = i * len(t) // 10
        for vw in (0, 1):
            u, sx, cx = (2, 1, i * 80 + 36) if not vw else (0, -1, i * 80 + 840); pt = lambda p: (cx + p[u] * sx * 105, 215 - p[1] * 105)
            for b in range(1, 22): d.line([*pt(P[b, f]), *pt(P[PAR[b], f])], fill='#d22' if B[b].endswith('_l') else '#22c' if B[b].endswith('_r') else '#222', width=3)
            d.line([*pt(P[5, f]), *pt(P[5, f] + qrot(G[5, f], np.array([0, .09, .12])))], fill='#0a0', width=4)
    d.text((4, 2), name, fill='black'); im.save(f'{PIC}/zw{k}.png')
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(3) as ex: R = list(ex.map(one, range(10)))
    am = json.load(open(OUT + '/anims.json')); blob = bytearray(open(OUT + '/anims.bin', 'rb').read()); old = [k for k in am['clips'] if k.startswith('zw')]
    if old: blob = blob[:min(am['clips'][k]['o'] for k in old)]
    for k in old: del am['clips'][k]
    for k, (n, v, q, p) in enumerate(R): blob += b'\0' * (-len(blob) % 4); am['clips'][f'zw{k}'] = dict(o=len(blob), n=n, loop=1, speed=round(float(v), 3)); blob += q.tobytes() + p.tobytes()
    json.dump(am, open(OUT + '/anims.json', 'w'), separators=(',', ':')); open(OUT + '/anims.bin', 'wb').write(blob); print(len(blob))
