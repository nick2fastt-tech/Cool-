"""Feet that really stand: takes the sideways tilt out of the recorded ankles, puts soles flat on the ground while they carry
weight, lets the toes bend when the heel lifts, and sets every clip to the height at which the lowest sole touches.
python3 plant.py <folder with the untouched anims.bin/json> <assets/humans>"""
import json, sys
import numpy as np
SRC, H = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
J = json.load(open(H + 'humans.json')); par = J['parents']; am = json.load(open(SRC + 'anims.json')); A = bytearray(open(SRC + 'anims.bin', 'rb').read())
jo = np.array(J['joints']['m']['base']); fl = J['joints']['m']['floor']; of = np.array([jo[i] - (jo[p] if p >= 0 else 0) for i, p in enumerate(par)]); D = np.pi / 180
def mul(a, b):
    x, y, z, w = np.moveaxis(a, -1, 0); X, Y, Z, W = np.moveaxis(b, -1, 0)
    return np.stack([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z], -1)
def inv(a): return a * np.array([-1, -1, -1, 1.])
def rot(q, v): v = np.broadcast_to(v, q[..., :3].shape); t = 2 * np.cross(q[..., :3], v); return v + q[..., 3:] * t + np.cross(q[..., :3], t)
def ax(a, an): s = np.sin(an / 2); return np.stack([a[0] * s, a[1] * s, a[2] * s, np.cos(an / 2)], -1)
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def fk(q, p):
    G, P = [None] * 22, [None] * 22
    for i, pp in enumerate(par):
        if pp < 0: G[i] = q[:, i]; P[i] = p.copy()
        else: G[i] = mul(G[pp], q[:, i]); P[i] = P[pp] + rot(G[pp], of[i])
    return G, P
def angles(g):  # heading, pitch, roll
    f, s, u = rot(g, np.array([0, 0, 1.])), rot(g, np.array([1., 0, 0])), rot(g, np.array([0, 1., 0]))
    yaw = np.arctan2(f[:, 0], f[:, 2]); pit = np.arcsin(np.clip(f[:, 1], -1, 1)); return yaw, pit, np.arctan2(s[:, 1], u[:, 1]), u[:, 1]
def build(yaw, pit, rol): return mul(mul(ax((0, 1, 0), yaw), ax((1, 0, 0), -pit)), ax((0, 0, 1), rol))
LEG = [(15, 16, 17), (19, 20, 21)]
def soles(G, P):  # lowest point of both feet above the ground, as if the body stood on fl
    m = []
    for s, (c, f, b) in enumerate(LEG):
        for j, pts in ((f, [(0, fl - jo[f][1], -.045), (.028, fl - jo[f][1], .02), (-.028, fl - jo[f][1], .02), (.035, fl - jo[f][1], jo[b][2] - jo[f][2]), (-.035, fl - jo[f][1], jo[b][2] - jo[f][2])]), (b, [(.03, fl - jo[b][1], .045), (-.03, fl - jo[b][1], .055)])):
            for q in pts: m.append((P[j] + rot(G[j], np.array(q)))[:, 1])
    return np.min(m, 0)
STILL = {'stand', 'talk', 'phone', 'robot', 'macarena', 'eat', 'drink', 'cry', 'wave', 'laugh', 'point', 'sword', 'punch', 'punch2', 'punch3', 'stretch', 'bow', 'golf', 'salsa', 'lambada', 'chicken'}
AIR = {'run', 'jog', 'jump', 'air', 'backflip', 'cartwheel', 'sideflip', 'handspring', 'breakdance', 'russian', 'jumpkick', 'spinkick', 'kick2', 'swim', 'jacks', 'box', 'charleston', 'soccer', 'march', 'pitch'}
LIE = {'sit', 'fallback', 'fallface', 'getupf', 'getupb', 'laydown', 'crawl', 'cower', 'pickup'}
def blur(a, k, loop):
    if k < 1: return a
    w = np.exp(-(np.arange(-3 * k, 3 * k + 1) / k) ** 2 / 2); w /= w.sum(); return np.convolve(np.pad(a, 3 * k, mode='wrap' if loop else 'edge'), w, 'valid')
for k, c in am['clips'].items():
    n = c['n']; q = np.frombuffer(A, np.int16, n * 88, c['o']).reshape(n, 22, 4) / 32767.; p = np.frombuffer(A, np.int16, n * 3, c['o'] + n * 176).reshape(n, 3) * 1e-3; q = q / np.linalg.norm(q, axis=-1, keepdims=True); q = q.copy(); p = p.copy()
    G, P = fk(q, p); b0 = soles(G, P); lp = c['loop']
    for (sh, ft, ba) in LEG:
        up = -(P[ft] - P[sh])[:, 1] / np.linalg.norm(P[ft] - P[sh], axis=1); yaw, pit, rol, uy = angles(G[ft]); hgt = P[ft][:, 1] - (jo[ft][1] - fl)
        w = sm(.35, .75, up) * sm(.1, .5, uy); low = 1 - sm(.03, .10, hgt); r2 = rol * (1 - .92 * w); p2 = pit * (1 - w * low * (1 - sm(5 * D, 24 * D, np.abs(pit)))); g = build(yaw, p2, r2); G0 = G[ft]; g = np.where((np.sum(g * G0, 1) < 0)[:, None], -g, g)
        q[:, ft] = mul(inv(G[sh]), g); bp = P[ft] + rot(g, of[ba]); tb = mul(g, q[:, ba]); y3, p3, r3, u3 = angles(tb); lb = (1 - sm(.012, .05, bp[:, 1] - (jo[ba][1] - fl))) * w * sm(.0, .35, u3)
        t = build(y3 * 0 + yaw, p3 * (1 - lb), r3 * (1 - lb)); m = lb[:, None]; tb = np.where((np.sum(t * tb, 1) < 0)[:, None], -tb, tb); tb = t * m + tb * (1 - m); tb /= np.linalg.norm(tb, axis=1, keepdims=True); q[:, ba] = mul(inv(g), tb)
    G, P = fk(q, p); b1 = soles(G, P)
    if k in LIE: d = np.zeros(n)
    elif k in STILL: d = blur(b1, 2, lp)
    elif k in AIR: d = np.full(n, np.clip(np.percentile(b1, 4), -.05, .05))
    else: d = np.clip(blur(b1, 1, lp), -.06, .07)
    p[:, 1] -= d; b2 = b1 - d; print(f"{k:10s} lowest sole before {b0.min() * 100:6.1f}..{b0.max() * 100:5.1f} cm, now {b2.min() * 100:5.1f}..{b2.max() * 100:5.1f}, hips moved {-d.max() * 100:5.1f}..{-d.min() * 100:4.1f}")
    for i in range(22): # no jumps between frames
        s = np.sign(np.sum(q[1:, i] * q[:-1, i], 1)); s[s == 0] = 1; q[1:, i] *= np.cumprod(s)[:, None]
    A[c['o']:c['o'] + n * 176] = np.round(np.clip(q, -1, 1) * 32767).astype(np.int16).tobytes(); A[c['o'] + n * 176:c['o'] + n * 182] = np.round(p * 1e3).astype(np.int16).tobytes()
open(H + 'anims.bin', 'wb').write(A)
