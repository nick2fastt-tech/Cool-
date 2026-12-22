"""Retarget CMU motion capture onto the game skeleton and write compact clips.

usage: python anims.py <mocap dir> <chars meta.json> <out dir>
Clips are in place (the simulation owns movement); jump height is removed for the same reason.
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from bvh import BVH

mocap, metaf, out = sys.argv[1:4]
meta = json.load(open(metaf)); BN = meta['bones']; PAR = meta['parents']; ID = {n: i for i, n in enumerate(BN)}
J = np.array(meta['presets'][0]['joints']); FPS = 30
MAP = {'hips': 'Hips', 'spine': 'LowerBack', 'spine2': 'Spine', 'chest': 'Spine1', 'neck': 'Neck1', 'head': 'Head'}
for s, S in (('L', 'Left'), ('R', 'Right')):
    MAP.update({f'clav{s}': f'{S}Shoulder', f'uarm{s}': f'{S}Arm', f'larm{s}': f'{S}ForeArm', f'hand{s}': f'{S}Hand', f'uleg{s}': f'{S}UpLeg', f'lleg{s}': f'{S}Leg', f'foot{s}': f'{S}Foot', f'toe{s}': f'{S}ToeBase'})
ANIM = [n for n in BN if n in MAP]            # fingers are posed by the client
DIR = {}                                       # bones whose rest direction must be matched: (target child, source child)
for s, S in (('L', 'Left'), ('R', 'Right')):
    DIR.update({f'uarm{s}': (f'larm{s}', f'{S}ForeArm'), f'larm{s}': (f'hand{s}', f'{S}Hand'), f'uleg{s}': (f'lleg{s}', f'{S}Leg'), f'lleg{s}': (f'foot{s}', f'{S}Foot')})
unit = lambda v: v / np.linalg.norm(v)
def between(a, b):
    a, b = unit(a), unit(b); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def quat(R):
    q = np.empty(R.shape[:-2] + (4,)); t = np.trace(R, axis1=-2, axis2=-1)
    q[..., 3] = np.sqrt(np.maximum(0, 1 + t)) / 2
    for i, (a, b, sg) in enumerate(((0, 0, 0), (1, 1, 0), (2, 2, 0))): q[..., i] = np.sqrt(np.maximum(0, 1 + 2 * R[..., i, i] - t)) / 2
    q[..., 0] = np.copysign(q[..., 0], R[..., 2, 1] - R[..., 1, 2]); q[..., 1] = np.copysign(q[..., 1], R[..., 0, 2] - R[..., 2, 0]); q[..., 2] = np.copysign(q[..., 2], R[..., 1, 0] - R[..., 0, 1])
    return q / np.linalg.norm(q, axis=-1, keepdims=True)
def ry(a): c, s = np.cos(a), np.sin(a); R = np.zeros(np.shape(a) + (3, 3)); R[..., 0, 0] = c; R[..., 0, 2] = s; R[..., 1, 1] = 1; R[..., 2, 0] = -s; R[..., 2, 2] = c; return R

class Clip:
    def __init__(s, name, lo, hi, head='mean'):
        b = BVH(f'{mocap}/{name}.bvh'); hi = min(hi, b.n - 1); ix = np.arange(lo, hi, b.fps / FPS).round().astype(int); T = 0
        leg = np.linalg.norm(b.P[T, b.id['LeftUpLeg']] - b.P[T, b.id['LeftFoot']]); tleg = np.linalg.norm(J[ID['ulegL']] - J[ID['footL']]); s.k = tleg / leg
        A = {}
        for n in ANIM:
            A[n] = np.eye(3)
            if n in DIR: tc, sc = DIR[n]; A[n] = between(J[ID[tc]] - J[ID[n]], b.P[T, b.id[sc]] - b.P[T, b.id[MAP[n]]])
        for S in 'LR': A[f'hand{S}'] = A[f'larm{S}']
        s.W = {n: b.R[ix, b.id[MAP[n]]] @ b.R[T, b.id[MAP[n]]].T @ A[n] for n in ANIM}
        f = s.W['hips'] @ np.array([0, 0, 1.]); yaw = np.unwrap(np.arctan2(f[:, 0], f[:, 2])); h = yaw.mean() if head == 'mean' else yaw[int(head * (len(ix) - 1))]
        r = ry(np.array(-h)); s.W = {n: r @ m for n, m in s.W.items()}
        p = b.P[ix, 0]; feet = np.array([b.P[ix, b.id[k]] for k in ('LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase')])
        rest = min(b.P[T, b.id['LeftFoot'], 1], b.P[T, b.id['RightFoot'], 1]); s.root = ((p - [0, 0, 0]) @ r.T) * s.k; s.feet = (feet @ r.T) * s.k
        ground = np.percentile(np.minimum(s.feet[0, :, 1], s.feet[1, :, 1]), 8); s.root[:, 1] -= ground; s.feet[..., 1] -= ground
        s.ankle = J[ID['footL']][1]; s.n = len(ix); s.name = name
    def lift(s):  # airborne amount
        a = np.minimum(s.feet[0, :, 1], s.feet[1, :, 1]); return np.maximum(0, a - .035)
    def ground_it(s): s.root[:, 1] -= s.lift(); return s
    def feat(s):
        q = np.concatenate([(s.W[n] @ np.array([0, 1., .3])) for n in ANIM if n not in ('handL', 'handR')], 1); return q
    def cycle(s, lo, hi):
        F = s.feat(); best = (9e9,)
        for L in range(int(lo * FPS), min(int(hi * FPS), s.n - 2) + 1):
            for a in range(0, s.n - L - 1):
                e = np.abs(F[a] - F[a + L]).mean() + np.abs((F[a + 1] - F[a]) - (F[a + L + 1] - F[a + L])).mean() * 2
                if e < best[0]: best = (e, a, L)
        e, a, L = best; s.cut(a, a + L + 1); s.loop_fix(); print(f'   cycle {L / FPS:.2f}s err {e:.3f}'); return s
    def cut(s, a, b): s.W = {n: m[a:b] for n, m in s.W.items()}; s.root = s.root[a:b]; s.feet = s.feet[:, a:b]; s.n = len(s.root); return s
    def inplace(s):
        t = np.arange(s.n) / FPS; v = (s.root[-1] - s.root[0]) / (t[-1]); s.speed = float(np.hypot(v[0], v[2])); s.vel = [float(v[0]), float(v[2])]
        for a in (0, 2): s.root[:, a] -= s.root[0, a] + v[a] * t; s.root[:, a] -= s.root[:, a].mean()
        return s
    def still(s):   # remove travel, keep nothing but height
        s.root[:, 0] = 0; s.root[:, 2] = 0; return s
    def quats(s):
        Q = np.zeros((s.n, len(ANIM), 4)); 
        for i, n in enumerate(ANIM):
            p = PAR[ID[n]]; R = s.W[n] if p < 0 else np.swapaxes(s.W[BN[p]], 1, 2) @ s.W[n]; q = quat(R)
            for k in range(1, s.n):
                if q[k] @ q[k - 1] < 0: q[k] *= -1
            Q[:, i] = q
        return Q
    def reverse(s): s.W = {n: m[::-1] for n, m in s.W.items()}; s.root = s.root[::-1].copy(); s.feet = s.feet[:, ::-1]; return s
    def loop_fix(s): s.loop = True; return s

def finish(c, loop=False, phase=None):
    Q = c.quats(); R = c.root.copy(); R[:, 1] -= J[0][1] - (min(J[ID['footL']][1], J[ID['footR']][1]) - c.ankle) - 0
    if loop:   # spread the seam error over the whole cycle, then drop the duplicate frame
        n = len(Q) - 1; d = Q[0] * np.sign((Q[0] * Q[-1]).sum(-1, keepdims=True)) - Q[-1]; dr = R[0] - R[-1]
        for k in range(n + 1): Q[k] += d * (k / n); R[k] += dr * (k / n)
        Q = Q[:-1]; R = R[:-1]; Q /= np.linalg.norm(Q, axis=-1, keepdims=True)
        if phase: # rotate so the left foot lands at t=0
            k = int(np.argmax((c.feet[0, :-1, 2] - c.feet[1, :-1, 2]))); Q = np.roll(Q, -k, 0); R = np.roll(R, -k, 0)
    return Q, R

def qrot(q, v): u = q[..., :3]; t = 2 * np.cross(u, v); return v + q[..., 3:] * t + np.cross(u, t)
def qmul(a, b): w = a[..., 3:] * b[..., 3:] - (a[..., :3] * b[..., :3]).sum(-1, keepdims=True); return np.concatenate([a[..., 3:] * b[..., :3] + b[..., 3:] * a[..., :3] + np.cross(a[..., :3], b[..., :3]), w], -1)
def soles(Q, R):
    """lowest point of either shoe in every frame, by forward kinematics on the first body"""
    n = len(Q); so = meta['presets'][0]['sole']; ank = J[ID['footL']][1] - so; P = {}; G = {}; low = np.full(n, 9.)
    for i, b in enumerate(ANIM):
        k = ID[b]; p = PAR[k]
        if p < 0: G[k] = Q[:, i]; P[k] = R + [J[0][0], J[0][1] + ank, J[0][2]]
        else: G[k] = qmul(G[p], Q[:, i]); P[k] = P[p] + qrot(G[p], np.broadcast_to(J[k] - J[p], (n, 3)))
    for s in 'LR':
        f, t = ID['foot' + s], ID['toe' + s]
        for b, o in ((f, [0, so - J[f][1], -.055]), (t, [0, so - J[t][1], 0]), (t, [0, so - J[t][1] + .012, .085])): low = np.minimum(low, (P[b] + qrot(G[b], np.broadcast_to(np.array(o, float), (n, 3))))[:, 1])
    return low
clips = {}
def put(name, c, loop=False, phase=False, **kw):
    Q, R = finish(c, loop, phase); low = soles(Q, R)
    if loop: R[:, 1] -= np.percentile(low, 25)
    else: R[:, 1] -= np.convolve(np.pad(low, 2, 'edge'), np.ones(5) / 5, 'valid')      # the simulation adds real jumps
    clips[name] = dict(Q=Q, R=R, loop=loop, speed=round(getattr(c, 'speed', 0), 3), vel=getattr(c, 'vel', [0, 0]), **kw); print(f'{name:10s} {len(Q):4d} frames {len(Q)/FPS:.2f}s speed {clips[name]["speed"]:.2f} hipY {R[:,1].min():.2f}..{R[:,1].max():.2f}')
sec = lambda f, lo: (f - lo) / 120
put('idle', Clip('77_02', 40, 640).cycle(3.0, 4.6).inplace(), True)
put('walk', Clip('16_15', 100, 460).cycle(.85, 1.3).inplace(), True, True)
put('jog', Clip('16_35', 2, 162).cycle(.55, .95).inplace(), True, True)
put('run', Clip('09_01', 2, 148).cycle(.5, .85).inplace(), True, True)
put('back', Clip('16_15', 100, 460).cycle(.85, 1.3).reverse().inplace(), True, True)   # nobody walks backwards on camera: play the walk in reverse
put('side', Clip('143_40', 100, 960).cycle(.7, 1.5).inplace(), True)
put('guard', Clip('78_29', 60, 171).cycle(.45, .85).inplace(), True)
put('dribble', Clip('06_02', 4, 200).cycle(.5, 1.3).inplace(), True)
a = 255; put('jumpshot', Clip('124_05', a, 540, .45).ground_it().still(), release=round(sec(418, a), 3), takeoff=round(sec(385, a), 3), land=round(sec(462, a), 3))
a = 200; put('setshot', Clip('06_15', a, 430, .5).ground_it().still(), release=round(sec(350, a), 3), takeoff=round(sec(330, a), 3), land=round(sec(390, a), 3))
a = 285; put('layup', Clip('124_06', a, 500, .4).ground_it().still(), release=round(sec(414, a), 3), takeoff=round(sec(372, a), 3), land=round(sec(455, a), 3))
a = 84; put('kick', Clip('10_03', a, 215, .35).ground_it().still(), contact=round(sec(138, a), 3))
a = 372; put('shot', Clip('11_01', a, 520, .35).ground_it().still(), contact=round(sec(424, a), 3))
a = 40; put('spin', Clip('78_17', a, 150, 0.0).ground_it().still())
put('feint', Clip('78_20', 30, 130, 0.0).ground_it().still())
put('dribrun', Clip('78_06', 2, 109).cycle(.5, .85).inplace(), True, True)
put('dribside', Clip('06_08', 2, 340).cycle(.7, 1.5).inplace(), True)
put('dribback', Clip('06_06', 2, 400).cycle(.7, 1.5).inplace(), True, True)
put('spinmove', Clip('78_13', 2, 128, 1.0).ground_it().still())
put('wait', Clip('141_20', 90, 430).still(), True)
put('wave', Clip('141_16', 4, 230).ground_it().still())
put('cheer', Clip('143_25', 380, 560).ground_it().still())
put('dance', Clip('143_35', 130, 1180).ground_it().still())

os.makedirs(out, exist_ok=True); man = dict(fps=FPS, bones=ANIM, clips={}); blob = b''
for n, c in clips.items():
    q = np.clip((c['Q'] * 32767).round(), -32767, 32767).astype('<i2'); r = np.clip((c['R'] * 10000).round(), -32767, 32767).astype('<i2')
    man['clips'][n] = dict(off=len(blob), n=len(q), **{k: v for k, v in c.items() if k not in 'QR'}); blob += q.tobytes() + r.tobytes(); blob += b'\0' * (-len(blob) % 4)
open(f'{out}/anims.bin', 'wb').write(blob); json.dump(man, open(f'{out}/anims.json', 'w')); print('bytes', len(blob))
