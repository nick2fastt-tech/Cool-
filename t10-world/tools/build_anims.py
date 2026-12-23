"""Retargets CMU motion-capture clips onto the game's 22-bone skeleton.
usage: build_anims.py <folder of skeleton .glb> <humans.json> <out folder>"""
import sys, json, struct, os, math
import numpy as np
SRC, HUM, OUT = sys.argv[1:4]
H = json.load(open(HUM)); B, PAR = H['bones'], H['parents']; J = np.array(H['joints']['m']['base'])
def qmul(a, b):
    x1, y1, z1, w1 = np.moveaxis(a, -1, 0); x2, y2, z2, w2 = np.moveaxis(b, -1, 0)
    return np.stack([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2], -1)
def qinv(q): return q * np.array([-1, -1, -1, 1])
def qrot(q, v): u = q[..., :3]; t = 2 * np.cross(u, v); return v + q[..., 3:] * t + np.cross(u, t)
def between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); c = np.cross(a, b); q = np.append(c, 1 + a @ b); return q / np.linalg.norm(q)
def load(f):
    d = open(f, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); bl = d[28 + n:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(bl, np.float32, a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
    N = j['nodes']; par = [-1] * len(N)
    for i, x in enumerate(N):
        for c in x.get('children', []): par[c] = i
    A = j['animations'][0]; T = acc(A['samplers'][0]['input'])[:, 0]; F = len(T); rot = np.tile(np.array([0, 0, 0, 1.]), (len(N), F, 1)); tr = None
    for c in A['channels']:
        v = acc(A['samplers'][c['sampler']]['output']); i = c['target']['node']
        if c['target']['path'] == 'rotation': rot[i] = v
        elif i == 0: tr = v
    off = np.array([x.get('translation', [0, 0, 0]) for x in N]); G = np.zeros_like(rot)
    for i in range(len(N)): G[i] = rot[i] if par[i] < 0 else qmul(G[par[i]], rot[i])
    return {x['name']: i for i, x in enumerate(N)}, off, par, T, G, tr
MAP = dict(pelvis='root', spine_01='lowerback', spine_02='upperback', spine_03='thorax', neck_01='lowerneck', head='head', clavicle_l='lclavicle', upperarm_l='lhumerus', lowerarm_l='lradius', hand_l='lhand', clavicle_r='rclavicle', upperarm_r='rhumerus', lowerarm_r='rradius', hand_r='rhand', thigh_l='lfemur', calf_l='ltibia', foot_l='lfoot', ball_l='ltoes', thigh_r='rfemur', calf_r='rtibia', foot_r='rfoot', ball_r='rtoes')
CH = dict(upperarm='lowerarm', lowerarm='hand', thigh='calf', calf='foot')
SCH = dict(lhumerus='lradius', lradius='lwrist', rhumerus='rradius', rradius='rwrist', lfemur='ltibia', ltibia='lfoot', rfemur='rtibia', rtibia='rfoot')
# name: (file, start, end [s], loop, in place, mirror)
C = dict(stand=('82_08', 0, 6, 1), walk=('07_01-walk', 0, 99, 2), walk2=('08_03-walk', 0, 99, 2), walk3=('105_29-normalwalk', 0, 99, 2), stroll=('07_04-slow-walk', 0, 99, 2), run=('09_01-run', 0, 99, 2), jog=('16_35-run', 0, 99, 2),
  talk=('18_08', 2, 12, 1), phone=('79_36', 1, 7, 1), macarena=('143_35', 1, 13, 1), charleston=('103_08', 1, 9, 1), salsa=('60_01', 1, 9, 1), robot=('120_21', 1, 9, 1), chicken=('143_34', 1, 8, 1), jump=('16_01-jump', 0, 99, 0), punch=('02_05', 0, 99, 0), kick=('113_13', 0, 6, 0), box=('13_17', 1, 7, 1), sit=('114_05', 0, 99, 0), air=('16_01-jump', 0, 99, 0),
  fallback=('90_18', 0, 99, 0), fallface=('90_16', 0, 99, 0), scared=('105_32', 0, 99, 2), cower=('142_16', 0, 6, 1), wave=('141_16', 0, 5, 0), laugh=('13_14', 1, 8, 1), zombie=('104_41', 0, 99, 2), march=('138_01', 0, 99, 2), swim=('79_02', 0, 8, 1), jacks=('13_29', 1, 7, 1),
  # fifth value: which way is front. f: as it starts, l: as it ends, m: the middle of all
  getupf=('140_01', 1.6, 5.4, 0, 'l'), getupb=('113_08', 10.2, 14.2, 0, 'l'), laydown=('113_08', .6, 5, 0, 'f'), crawl=('111_03', 5, 12, 2), sneak=('139_29', 0, 99, 2), drunk=('105_09', 0, 99, 2), sad=('105_13', 0, 99, 2), limp=('105_16', 0, 99, 2), hurt=('105_26', 0, 99, 2), swagger=('132_42', 0, 99, 2),
  backflip=('87_04', 1.1, 3.5, 0, 'f'), cartwheel=('90_04', 2.6, 5.4, 0, 'f'), sideflip=('90_08', 1, 2.8, 0, 'f'), handspring=('90_14', 3.4, 6.4, 0, 'f'), breakdance=('90_28', 2.2, 6.4, 0, 'f'), moonwalk=('90_32', 0, 99, 2, 'm'), russian=('90_30', 1, 9, 1), lambada=('55_02', 1, 9, 1), lindy=('103_06', 1, 9, 1), yoga=('111_38', 1, 9, 0, 'f'), stretch=('111_32', 0, 6, 0, 'f'), bow=('111_02', 0, 5, 0, 'f'),
  throw=('111_33', 6, 7.7, 0, 'f'), pitch=('124_01', 2.9, 4.7, 0, 'l'), pickup=('111_17', .4, 4.2, 0, 'f'), eat=('79_15', 1, 9, 1), drink=('14_37', 0, 4.3, 0, 'f'), cry=('79_72', 1, 8, 1), dribble=('06_02', 0, 99, 2), hoop=('06_15', 2.2, 4.5, 0, 'f'), soccer=('10_03', .3, 2.3, 0, 'l'), golf=('64_01', 1.4, 3.7, 0, 'f'), bat=('124_07', 2.1, 3.9, 0, 'f'), sword=('02_07', 10.2, 13.0, 0, 'f'),
  punch2=('143_23', 1.55, 2.2, 0, 'm'), punch3=('143_23', .82, 1.5, 0, 'm'), kick2=('135_04', 2.6, 3.75, 0, 'f'), jumpkick=('90_05', 1.6, 3.1, 0, 'f'), spinkick=('87_01', 3.3, 5.3, 0, 'f'), point=('13_27', 1, 8, 1), happy=('79_69', 1, 8, 1), wait=('40_10', 1, 10, 1), hop=('49_02', 1, 6, 1), sweep=('13_23', 1, 7, 1), chop=('79_01', 1, 7, 1))
files = os.listdir(SRC); blob = bytearray(); meta = {}; FPS = 30
legT = np.linalg.norm(J[B.index('calf_l')] - J[B.index('thigh_l')]) + np.linalg.norm(J[B.index('foot_l')] - J[B.index('calf_l')]); floor = H['joints']['m']['floor']
SOLE = [(B.index('ball_l'), np.array([0, floor - J[B.index('ball_l')][1], .05])), (B.index('ball_r'), np.array([0, floor - J[B.index('ball_r')][1], .05])), (B.index('foot_l'), np.array([0, floor - J[B.index('foot_l')][1], -.05])), (B.index('foot_r'), np.array([0, floor - J[B.index('foot_r')][1], -.05]))]
for name, (pre, t0, t1, loop, *face) in C.items():
    face = face[0] if face else ''
    fn = sorted(x for x in files if x.startswith(pre) and x.endswith('.glb'))
    if not fn: print('missing', name, pre); continue
    ix, off, par, T, G, tr = load(f'{SRC}/{fn[0]}'); legS = np.linalg.norm(off[ix['ltibia']]) + np.linalg.norm(off[ix['lfoot']]); k = legT / legS
    tt = np.arange(max(t0, T[0]), min(t1, T[-1]), 1 / FPS); fi = np.clip(np.searchsorted(T, tt), 0, len(T) - 1); G = G[:, fi]; tr = tr[fi] * k; F = len(fi); GT = np.zeros((len(B), F, 4))
    for b, n in enumerate(B):
        s = MAP[n]; g = G[ix[s]]; base, sd = n[:-2], n[-2:]
        if base in CH: g = qmul(g, np.tile(between(J[B.index(CH[base] + sd)] - J[b], off[ix[SCH[s]]]), (F, 1)))
        elif base == 'hand': g = qmul(g, np.tile(between(J[b] - J[B.index('lowerarm' + sd)], off[ix[s]]), (F, 1)))
        elif n == 'neck_01': g = G[ix['lowerneck']] * .5 + G[ix['upperneck']] * np.sign((G[ix['lowerneck']] * G[ix['upperneck']]).sum(-1, keepdims=True)) * .5; g /= np.linalg.norm(g, axis=-1, keepdims=True)
        GT[b] = g
    if name in ('punch', 'sit', 'air'):                          # cut long takes down to the part we want
        Pt = np.zeros((F, 3)); hd = tr[:, 1]
        if name == 'punch':
            j = B.index('hand_r'); c = j; pos = np.zeros((F, 3))
            while c > 0: pos += qrot(GT[PAR[c]], np.tile(J[c] - J[PAR[c]], (F, 1))); c = PAR[c]
            v = np.linalg.norm(np.gradient(pos, axis=0), axis=1); m = int(v[20:-20].argmax()) + 20; sl = slice(max(0, m - 10), min(F, m + 14))
        elif name == 'sit': m = int(np.convolve(hd, np.ones(60) / 60, 'valid').argmin()); sl = slice(m, m + 60)
        else: m = int(hd.argmax()); sl = slice(m - 1, m + 1)
        GT, tr = GT[:, sl], tr[sl]; F = GT.shape[1]
    if name in ('stand', 'talk', 'phone', 'laugh', 'wave', 'cower', 'cry', 'point', 'happy', 'wait'):       # actors stood with very wide legs: bring the feet under the hips
        def ank(sd):
            c, p = B.index('foot_' + sd), np.zeros((F, 3))
            while c > 0: p += qrot(GT[PAR[c]], np.tile(J[c] - J[PAR[c]], (F, 1))); c = PAR[c]
            return p
        side = qrot(GT[0], np.array([1., 0, 0])); wd = ((ank('l') - ank('r')) * side).sum(1).mean(); dl = (wd - .21) / 2 / .84; f_ = qrot(GT[0], np.array([0, 0, 1.])).mean(0); f_ /= np.linalg.norm(f_)
        for sd, sg in (('l', -1), ('r', 1)):
            q = np.append(f_ * math.sin(sg * dl / 2), math.cos(dl / 2))
            for n in ('thigh_', 'calf_'): GT[B.index(n + sd)] = qmul(np.tile(q, (F, 1)), GT[B.index(n + sd)])
        fwd = np.array([f_[0], 0, f_[2]]); fwd /= np.linalg.norm(fwd); ax = np.cross(np.array([0, 1., 0]), fwd)      # captured legs slant backwards: stand straight
        for sd in ('' if name == 'cower' else 'lr'):
            for a_, b_, want in (('thigh_', 'calf_', .055), ('calf_', 'foot_', -.10)):
                i, j = B.index(a_ + sd), B.index(b_ + sd); d = qrot(GT[i], np.tile(J[j] - J[i], (F, 1))).mean(0); ang = math.atan2(d @ fwd, -d[1]); dq = want - ang; q = np.append(-ax * math.sin(dq / 2), math.cos(dq / 2)); GT[i] = qmul(np.tile(q, (F, 1)), GT[i])
                d2 = qrot(GT[i], np.tile(J[j] - J[i], (F, 1))).mean(0); print('  ', a_ + sd, round(math.degrees(ang), 1), '->', round(math.degrees(math.atan2(d2 @ fwd, -d2[1])), 1))
        print(name, 'feet', round(wd, 2), '->', round(((ank('l') - ank('r')) * side).sum(1).mean(), 2))
    # face +z on average, start at the origin
    fw = qrot(GT[0], np.array([0, 0, 1.])); mv = tr[-1] - tr[0]; dist = math.hypot(mv[0], mv[2]); dirv = fw[:4].mean(0) if face == 'f' else fw[-4:].mean(0) if face == 'l' else mv if (loop == 2 and dist > .8 and face != 'm') else fw.mean(0); yaw = math.atan2(dirv[0], dirv[2]); qy = np.array([0, math.sin(-yaw / 2), 0, math.cos(-yaw / 2)])
    GT = qmul(np.tile(qy, (len(B), F, 1)), GT); tr = qrot(np.tile(qy, (F, 1)), tr - tr[0] * [1, 0, 1]); speed = dist / max((F - 1) / FPS, .1)
    def rootpos(GT, tr):
        hipc = (J[B.index('thigh_l')] + J[B.index('thigh_r')]) / 2 - J[0]; return tr + 0 * hipc
    P = np.zeros((len(B), F, 3)); 
    def fk(GT, root):
        P[0] = root
        for b in range(1, len(B)): P[b] = P[PAR[b]] + qrot(GT[PAR[b]], np.tile(J[b] - J[PAR[b]], (F, 1)))
        return P
    fk(GT, tr.copy())
    def pose_vec(i): return np.concatenate([(GT[:, i] * np.sign(GT[:, i, 3:] + 1e-9)).ravel()])
    if loop:                                                     # best cycle: start/end frames whose pose and speed match
        lo, hi = (int(.7 * FPS), int(1.7 * FPS)) if loop == 2 else (int(F * .6), F - 2)
        if name in ('zombie', 'stroll', 'scared', 'sad'): hi = int(3 * FPS)
        if name in ('crawl', 'drunk'): lo, hi = int(1.4 * FPS), int(5 * FPS)
        V = np.stack([pose_vec(i) for i in range(F)]); D = np.gradient(V, axis=0) * 3; best = (1e9, 0, F - 1); vel = np.linalg.norm(np.gradient(tr[:, [0, 2]], axis=0), axis=1) * FPS; cr = np.concatenate([[0], np.cumsum(vel) / FPS]); vmin = np.percentile(vel, 75) * .8 if loop == 2 else -1
        for a in range(0, max(1, F - lo - 1)):
            for b_ in range(a + lo, min(F, a + hi)):
                if (cr[b_] - cr[a]) / ((b_ - a) / FPS) < vmin: continue
                e = ((V[a] - V[b_]) ** 2).sum() + ((D[a] - D[b_]) ** 2).sum()
                if e < best[0]: best = (e, a, b_)
        e, a, b_ = best; print(f'{name:11s} loop {a}-{b_} of {F}  err {e:.3f} speed {speed:.2f}'); 
        n = b_ - a; Gc = GT[:, a:b_ + 1].copy(); tc = tr[a:b_ + 1].copy(); W = min(8, n // 4)
        if loop == 2:
            d = tc[-1] - tc[0]; speed = math.hypot(d[0], d[2]) / (n / FPS); r = np.linspace(0, 1, n + 1)[:, None]; tc = tc - d * r * [1, 0, 1]
        for i in range(W + 1):                                   # blend the tail into the head
            w = (i / W) * .5; s = np.sign((Gc[:, n - W + i] * Gc[:, 0]).sum(-1, keepdims=True)); Gc[:, n - W + i] = Gc[:, n - W + i] * (1 - w) + Gc[:, 0] * s * w; tc[n - W + i] = tc[n - W + i] * (1 - w) + tc[0] * w
            w2 = .5 - w if i else .5; s = np.sign((Gc[:, W - i] * GT[:, b_]).sum(-1, keepdims=True))
        for i in range(W + 1):
            w = .5 * (1 - i / W); s = np.sign((Gc[:, i] * GT[:, b_]).sum(-1, keepdims=True)); Gc[:, i] = Gc[:, i] * (1 - w) + GT[:, b_] * s * w
        Gc /= np.linalg.norm(Gc, axis=-1, keepdims=True); GT = Gc[:, :n]; tr = tc[:n]; F = n
    else: print(f'{name:11s} once frames {F}')
    P = np.zeros((len(B), F, 3)); fk(GT, tr.copy())
    low = np.min([(P[b] + qrot(GT[b], np.tile(o, (F, 1))))[:, 1] for b, o in SOLE], 0); lift = low.min() if loop else np.percentile(low[:10], 20); tr[:, 1] -= lift
    if loop == 1:                                                # ends where it began, or the body jumps when it repeats
        h = tr[:, [0, 2]]; tr[:, [0, 2]] = h - (h[-1] + (h[1] - h[0] + h[-1] - h[-2]) / 2 - h[0]) * (np.arange(F) / F)[:, None]
    if loop: tr[:, [0, 2]] -= tr[:, [0, 2]].mean(0)              # always over the spot where the person really is
    L = GT.copy()
    for b in range(1, len(B)): L[b] = qmul(qinv(GT[PAR[b]]), GT[b])
    for b in range(len(B)):
        for i in range(1, F):
            if (L[b, i] * L[b, i - 1]).sum() < 0: L[b, i] *= -1
    q = np.round(np.moveaxis(L, 0, 1) * 32767).clip(-32767, 32767).astype(np.int16); p = np.round(tr * 1000).astype(np.int16)
    blob += b'\0' * (-len(blob) % 4); meta[name] = dict(o=len(blob), n=F, loop=1 if loop else 0, speed=round((-speed if face == 'm' else speed) if loop == 2 else 0, 3)); blob += q.tobytes() + p.tobytes()
json.dump(dict(fps=FPS, hip=round(float(J[0][1] - floor), 4), clips=meta), open(OUT + '/anims.json', 'w'), separators=(',', ':')); open(OUT + '/anims.bin', 'wb').write(blob); print(len(blob), {k: (v['n'], v['speed']) for k, v in meta.items()})
