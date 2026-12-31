#!/usr/bin/env python3
"""Creatures (aliens, bigfoot, werewolf ...) modelled from smooth shapes on the same 22 bones the people use.
   needs: numpy, scipy, scikit-image, fast-simplification.   python3 tools/build_creatures.py  ->  assets/humans/creatures.json + .bin"""
import json, os, sys, numpy as np
from multiprocessing import Pool
from skimage.measure import marching_cubes
import fast_simplification as fs
HERE = os.path.dirname(os.path.abspath(__file__)); AS = os.path.join(HERE, '..', 'assets', 'humans')
M = json.load(open(os.path.join(AS, 'humans.json'))); J0 = np.array(M['joints']['m']['base'], float); PAR = M['parents']; FL0 = M['joints']['m']['floor']
MIR = {6: 10, 7: 11, 8: 12, 9: 13, 14: 18, 15: 19, 16: 20, 17: 21, 22: 25, 23: 26, 24: 27}   # 22-27: a second pair of arms
V = lambda *a: np.array(a, float)
unit = lambda v: v / (np.linalg.norm(v) + 1e-9)
def joints(s):
    J = np.zeros((22, 3))
    for i, p in enumerate(PAR): J[i] = J0[i] if p < 0 else J[p] + (J0[i] - J0[p]) * np.array(s.get(i, 1.0))
    return J
def both(s, i, v): s[i] = v; s[MIR[i]] = v
class Shape:
    def __init__(self, sc):
        s = {}
        for k, v in sc.items():
            if k in MIR: both(s, k, v)
            else: s[k] = v
        self.J = joints(s); self.P = []; self.X = []; self.floor = self.J[17][1] - (J0[17][1] - FL0)
    def cap(self, a, b, ra, rb, bone, zone=0, k=.03, mir=False, sq=(1, 1, 1)):
        a, b = np.array(a, float), np.array(b, float); self.P.append((0, a, b, ra, rb, bone, zone, k, sq))
        if mir: f = V(-1, 1, 1); self.P.append((0, a * f, b * f, ra, rb, MIR.get(bone, bone), zone, k, sq))
    def ell(self, c, r, bone, zone=0, k=.03, mir=False, rx=0):
        c = np.array(c, float); self.P.append((1, c, np.array(r, float), rx, 0, bone, zone, k, None))
        if mir: self.P.append((1, c * V(-1, 1, 1), np.array(r, float), rx, 0, MIR.get(bone, bone), zone, k, None))
    # small separate pieces: eyes, teeth, claws, horns, ears, wings
    def ball(self, c, r, bone, zone, mir=False, rz=0, rx=0, n=(9, 14)):
        th = np.linspace(0, np.pi, n[0]); ph = np.linspace(0, 2 * np.pi, n[1], endpoint=False); v = np.array([[np.sin(t) * np.cos(p), np.cos(t), np.sin(t) * np.sin(p)] for t in th for p in ph]) * np.array(r); f = []
        for i in range(n[0] - 1):
            for j in range(n[1]): a, b = i * n[1] + j, i * n[1] + (j + 1) % n[1]; f += [(a, b, a + n[1]), (b, b + n[1], a + n[1])]
        cz, sz, cx, sx = np.cos(rz), np.sin(rz), np.cos(rx), np.sin(rx); v = v @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]).T @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]).T
        self.piece(v + np.array(c), f, bone, zone, mir)
    def piece(self, v, f, bone, zone, mir=False, sh=None):
        v = np.array(v, float); f = np.array(f, int); self.X.append((v, f, bone, zone, sh))
        if mir: self.X.append((v * V(-1, 1, 1), f[:, ::-1], MIR.get(bone, bone), zone, sh))
    def horn(self, pts, r, bone, zone, mir=False, n=7):
        pts = np.array(pts, float); v = []; f = []; m = len(pts)
        for i, p in enumerate(pts):
            d = unit(pts[min(i + 1, m - 1)] - pts[max(i - 1, 0)]); u = unit(np.cross(d, V(.3, .1, 1) if abs(d[1]) > .5 else V(0, 1, .1))); w = np.cross(d, u); q = r * (1 - i / (m - 1)) ** .8 + .0008
            for j in range(n): a = j / n * 2 * np.pi; v.append(p + (u * np.cos(a) + w * np.sin(a)) * q)
        for i in range(m - 1):
            for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; f += [(a, b, a + n), (b, b + n, a + n)]
        self.piece(v, f, bone, zone, mir)
    # where a ray from outside meets the body
    def surf(self, o, d, far=.35):
        d = unit(np.array(d, float)); t = far
        for _ in range(60):
            q = np.array(o, float) + d * t; e = float(self.dist(q[None])[0][0])
            if e < .0008: break
            t -= max(e * .6, .0006)
        return q
    # a shape turned around the up axis: profile [(radius, height)], c: middle; wob: how uneven the edge is
    def lathe(self, prof, c, bone, zone, n=26, wob=0, seed=1, tilt=(0, 0), sq=(1, 1)):
        rg = np.random.default_rng(seed); w = 1 + wob * rg.normal(0, 1, n); h = wob * .5 * rg.normal(0, 1, n); v = []; f = []; m = len(prof)
        for i, (q, y) in enumerate(prof):
            for j in range(n): a = j / n * 2 * np.pi; k = q * (w[j] if i in (m // 2, m // 2 - 1) else 1); v.append(V(np.cos(a) * k * sq[0], y + (h[j] * q if i in (m // 2, m // 2 - 1) else 0) + np.sin(a) * k * tilt[0] + np.cos(a) * k * tilt[1], np.sin(a) * k * sq[1]) + c)
        for i in range(m - 1):
            for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; f += [(a, a + n, b), (b, a + n, b + n)]
        self.piece(v, f, bone, zone)
    # a loose strip of cloth or a stalk that hangs from a, seen from both sides
    def strip(self, a, d, L, w, bone, zone, seed=0, n=5, side=None, drop=.5):
        rg = np.random.default_rng(seed); d = unit(np.array(d, float)); u = unit(side if side is not None else np.cross(d, V(0, 1, .2))); v = []; p = np.array(a, float); q = d.copy()
        for i in range(n + 1): k = w * (1 - .35 * (i / n)) * .5; o = u * k; v += [p - o, p + o]; q = unit(q + V(0, -drop * 1.6 / n, 0) + rg.normal(0, .12, 3)); p = p + q * L / n
        f = [t for i in range(n) for t in ((i * 2, i * 2 + 1, i * 2 + 2), (i * 2 + 1, i * 2 + 3, i * 2 + 2))]; m = len(v); self.piece(np.concatenate([v, v]), f + [(c + m, b + m, a_ + m) for a_, b, c in f], bone, zone)
    # a whole two-legged body. p: thickness of everything
    def body(self, p):
        J = self.J; g = lambda k, d: p.get(k, d); w = g('w', 1); kk = g('k', .035)
        hip = (J[14] + J[18]) / 2; self.cap(J[14] * V(.72, 1, 1), J[18] * V(.72, 1, 1), .098 * w * g('hip', 1), .098 * w * g('hip', 1), 0, g('lz', 0), .05); self.cap(hip + V(0, .06, -.006), J[2] + V(0, .02, .02), .108 * w * g('waist', 1), .108 * w * g('waist', 1), 1, 0, .05)
        if g('belly', 0): self.ell(J[1] + V(0, .06, .075 * g('belly', 0)), V(.15, .14, .13) * g('belly', 0), 1, 0, .06)
        c = (J[3] + J[4]) / 2; cw = abs(J[7][0]) * .5; rc = .125 * w * g('chest', 1); self.cap(V(-cw, c[1] + .015, c[2] + .012), V(cw, c[1] + .015, c[2] + .012), rc, rc, 3, 0, .055); self.cap(J[2] + V(0, .03, .022), c + V(0, -.02, .012), .11 * w * g('waist', 1), .125 * w * g('chest', 1), 2, 0, .05)
        self.ell(V(cw * 1.06, c[1] + .04, c[2] + .075 * w), V(.085, .065, .055) * w * g('pec', 1), 3, 0, .035, True); self.cap(J[4] + V(0, -.03, -.01), J[5] + V(0, .01, -.01), .066 * g('neck', 1), .056 * g('neck', 1), 4, 0, .035); self.cap(J[4] + V(.02, -.02, -.03), J[7] + V(-.03, .02, -.01), .062 * w * g('trap', 1), .056 * w * g('trap', 1), 6, 0, .05, True)
        a = g('arm', 1); self.cap(J[7], J[8], .066 * a, .048 * a, 7, 0, kk, True); self.ell(J[7] * .55 + J[8] * .45 + V(0, .0, .022), V(.047, .075, .047) * a, 7, 0, kk, True); self.cap(J[8], J[9], .047 * a, .031 * a, 8, 0, kk, True); self.ell(J[8] * .7 + J[9] * .3, V(.045, .055, .045) * a, 8, 0, kk, True)
        l = g('leg', 1); lz = g('lz', 0); self.cap(J[14], J[15], .098 * l, .062 * l, 14, lz, .045, True); self.cap(J[15] + V(0, 0, .008), J[16], .06 * l, .038 * l, 15, lz, kk, True); self.ell(J[15] * .68 + J[16] * .32 + V(0, 0, -.028), V(.05, .10, .05) * l, 15, lz, kk, True)
        h = g('hand', 1); d = unit(J[9] - J[8]); u = unit(np.cross(d, V(0, 1, 0))); v = np.cross(u, d); W = J[9]; n = g('fingers', 4); fz = g('hz', 0); cl = g('claw', 0)
        self.cap(W, W + d * .065 * h, .031 * h, .036 * h, 9, fz, .022, True); self.cap(W + d * .035 * h - v * .018 * h, W + d * .07 * h + v * .018 * h, .028 * h, .03 * h, 9, fz, .02, True)
        for i in range(n):
            t = (i / max(1, n - 1) - .5) * .072 * h; b0 = W + d * .078 * h + v * t; L = (.085 - abs(t) * .35) * h * g('fl', 1); b1 = b0 + d * L * .5 + v * t * .12 - u * .006; b2 = b1 + d * L * .5 - u * L * .25; r = .0112 * h * g('fr', 1); self.cap(b0, b1, r, r * .9, 9, fz, .008, True); self.cap(b1, b2, r * .9, r * .7, 9, fz, .006, True)
            if cl: self.horn([b2, b2 + d * cl * .5 - u * cl * .1, b2 + d * cl - u * cl * .5], r * .8, 9, 4, True, 6)
        t0 = W + d * .02 * h + v * .034 * h; fb = g('bz', fz); self.cap(t0, t0 + d * .05 * h + v * .03 * h, .013 * h, .010 * h, 9, fz, .012, True); f = g('foot', 1); A = J[16]; B = J[17]; y = self.floor
        self.cap(V(A[0], y + .035 * f, A[2] - .035 * f), V(B[0], y + .03 * f, B[2] - .01), .036 * f, .034 * f, 16, fb, .03, True); self.cap(A, V(A[0], y + .05 * f, A[2] + .02), .036 * l, .038 * f, 16, g('bz', g('lz', 0)), .03, True)
        if g('bz', None) is not None: self.ell(V(B[0], y + .032 * f, B[2] + .018), V(.044, .034, .058) * f, 17, fb, .02, True); self.cap(V(A[0], y + .07 * f, A[2] - .01), V(A[0], y + .15 * f, A[2] - .005), .05 * f, .056 * f, 16, fb, .02, True)
        for i in range(g('toes', 5)):
            t = (i / max(1, g('toes', 5) - 1) - .45) * .075 * f; q = V(B[0] + t, y + .018 * f, B[2] + .01 - abs(t) * .25); e = q + V(t * .15, -.002, .062 * f - abs(t) * .3); self.cap(q, e, .017 * f, .013 * f, 17, fz, .014, True)
            if cl: self.horn([e, e + V(0, .004, cl * .5), e + V(0, -.01, cl)], .008 * f, 17, 4, True, 6)
    def dist(self, X, one=False):
        D = []; T = None
        for (t, a, b, ra, rb, bone, zone, k, sq) in self.P:
            if t == 0:
                ab = b - a; L2 = float(ab @ ab) + 1e-9; q = X - a; h = np.clip((q @ ab) / L2, 0, 1); d = np.linalg.norm(q - h[:, None] * ab, axis=1) - (ra + (rb - ra) * h)
            else:
                q = X - a
                if ra: c, s = np.cos(ra), np.sin(ra); q = np.stack([q[:, 0], q[:, 1] * c + q[:, 2] * s, -q[:, 1] * s + q[:, 2] * c], 1)
                k0 = np.linalg.norm(q / b, axis=1); k1 = np.linalg.norm(q / (b * b), axis=1); d = k0 * (k0 - 1) / (k1 + 1e-9)
            d = d.astype(np.float32); D.append(d)
            if k < 0: T = np.maximum(T, -d); continue   # carves a hole
            if T is None: T = d.copy()
            else: h = np.clip(.5 + .5 * (T - d) / k, 0, 1); T = T + (d - T) * h - k * h * (1 - h)
        return T, D
def noise(p, f, s=0):
    q = p * f + s; return np.sin(q[:, 0] * 1.7 + 1.3 * np.sin(q[:, 1] * 1.1)) * np.sin(q[:, 1] * 1.9 + 1.7 * np.sin(q[:, 2])) * np.sin(q[:, 2] * 1.6 + 1.1 * np.sin(q[:, 0] * 1.3))
def head(S, r=(.082, .105, .098), up=.082, fw=.012, jaw=.055, z=0, k=.04):
    H = S.J[5] + V(0, up, fw); S.ell(H, r, 5, z, k); S.cap(H + V(0, -.05, .01), H + V(0, -.085, .045), jaw, jaw * .72, 5, z, k); return H
def ape(S, z=1, eye=2):
    H = head(S, (.094, .108, .108), .075, .01, .066); S.ell(H + V(0, .075, -.03), (.06, .055, .085), 5, 0, .04); S.ell(H + V(0, .028, .082), (.075, .022, .03), 5, z, .02); S.ell(H + V(0, -.052, .088), (.052, .04, .042), 5, z, .03); S.ell(H + V(0, -.012, .108), (.026, .02, .02), 5, z, .015); S.ell(H + V(.03, -.002, .085), (.024, .02, .02), 5, z, .02, True)
    S.cap(H + V(-.03, -.066, .127), H + V(.03, -.066, .127), .0045, .0045, 5, 3, -1); S.ball(H + V(.031, .006, .098), (.0125, .0115, .010), 5, eye, True); S.ball(H + V(.009, -.012, .1275), (.0055, .004, .004), 5, 3, True); return H
B = {}
def cr(f): B[f.__name__] = f; return f
@cr
def grey():
    S = Shape({14: V(.8, 1, 1), 15: .86, 16: .86, 7: V(.72, .9, 1), 8: 1.08, 9: 1.12, 4: .92, 5: 1.1}); S.body(dict(w=.62, waist=.86, pec=.6, neck=.55, arm=.52, leg=.55, hand=.95, fingers=3, fl=1.65, fr=.85, foot=.8, toes=3, trap=.7))
    H = S.J[5] + V(0, .115, .02); S.ell(H + V(0, .03, -.012), (.122, .112, .138), 5, 0, .05); S.ell(H + V(0, -.05, .035), (.076, .072, .076), 5, 0, .06); S.ell(H + V(0, -.105, .06), (.034, .028, .034), 5, 0, .05); S.ell(H + V(.056, -.022, .108), (.034, .026, .02), 5, 0, -1, True)
    S.ball(H + V(.055, -.02, .099), (.044, .0265, .022), 5, 2, True, rz=.52); S.cap(H + V(-.012, -.108, .0935), H + V(.012, -.108, .0935), .0022, .0022, 5, 3, -1); S.ball(H + V(.005, -.072, .1105), (.0022, .003, .002), 5, 3, True); return S, dict(h=1.42, z={0: ['#8f9b98', 12, .42], 2: ['#050507', 4, .05], 3: ['#2a2f30', 0, .8]}, amp=.0012)
@cr
def tallalien():
    S = Shape({14: V(.9, 1, 1), 15: 1.18, 16: 1.2, 7: V(1.05, 1, 1), 8: 1.2, 9: 1.25, 4: 1.05, 5: 1.3}); S.body(dict(w=.82, waist=.72, chest=1.02, pec=1, neck=.75, arm=.7, leg=.7, hand=1.15, fingers=4, fl=1.5, claw=.022, foot=1.1, toes=3))
    H = S.J[5] + V(0, .09, .02); S.ell(H, (.074, .095, .09), 5, 0, .04); S.cap(H + V(0, .04, -.03), H + V(0, .14, -.16), .072, .034, 5, 0, .05); S.ell(H + V(0, -.07, .045), (.042, .05, .045), 5, 0, .04); S.ell(H + V(.034, .018, .072), (.036, .013, .022), 5, 0, .02, True)
    for i in range(6): S.horn([H + V(0, .10 - i * .008, .0 - i * .035), H + V(0, .15 - i * .012, -.03 - i * .038)], .011, 5, 4)
    S.ball(H + V(.036, -.004, .078), (.022, .0125, .012), 5, 2, True, rz=.42); S.cap(H + V(-.024, -.078, .0905), H + V(.024, -.078, .0905), .004, .004, 5, 3, -1); [S.horn([H + V(x, -.076, .088), H + V(x, -.09, .092)], .003, 5, 4) for x in (-.018, -.009, 0, .009, .018)]
    return S, dict(h=2.18, z={0: ['#3f6b3a', 16, .34], 2: ['#ffb52a', 4, .2, 2.2], 3: ['#1a0d0c', 0, .5], 4: ['#c9c3a0', 3, .4]}, amp=.0022)
def sas(S, H, c, face, h, **k): return S, dict(h=h, z={0: [c, 1, .95], 1: [face, 0, .55], 2: ['#1c0f08', 4, .1], 3: ['#120b08', 0, .6], 4: ['#d8d0b8', 3, .4]}, amp=.004, fur=k.pop('fur', (5200, .062)), **k)
APE = {14: V(1.12, 1, 1), 15: .94, 16: .92, 7: V(1.34, 1, 1), 8: 1.2, 9: 1.18, 4: V(1, .96, 3), 5: V(1, .62, 1.4), 3: V(1, 1.05, 1)}
@cr
def bigfoot():
    S = Shape(APE); S.body(dict(w=1.38, waist=1.12, chest=1.08, belly=.72, neck=1.55, arm=1.36, leg=1.24, hand=1.5, fr=1.35, foot=1.62, trap=1.25, hz=1)); H = ape(S); return sas(S, H, '#4b2f1b', '#4a3628', 2.48)
@cr
def yeti():
    S = Shape({**APE, 7: V(1.42, 1, 1)}); S.body(dict(w=1.48, waist=1.15, belly=.85, neck=1.6, arm=1.5, leg=1.34, hand=1.6, fr=1.35, claw=.03, foot=1.7, trap=1.3, hz=1)); H = ape(S); S.horn([H + V(.06, .075, .03), H + V(.10, .11, .04), H + V(.115, .155, .06)], .017, 5, 4, True); S.horn([H + V(.024, -.07, .118), H + V(.026, -.045, .13)], .006, 5, 4, True); return sas(S, H, '#dfe5e8', '#66788a', 2.7, fur=(6200, .085), eye='#2a6ad8')
@cr
def werewolf():
    S = Shape({14: V(1, 1, 1), 15: 1, 16: 1.02, 7: V(1.2, 1, 1), 8: 1.14, 9: 1.14, 4: V(1, .98, 2), 5: V(1, .8, 1.5)}); S.body(dict(w=1.12, waist=.84, chest=1.12, pec=1.2, neck=1.3, arm=1.1, leg=1.05, hand=1.3, fl=1.2, claw=.05, foot=1.3, trap=1.25, hz=1)); H = S.J[5] + V(0, .075, .015); S.ell(H, (.08, .082, .092), 5, 0, .04); S.cap(H + V(0, -.012, .06), H + V(0, -.028, .175), .046, .027, 5, 0, .035); S.cap(H + V(0, -.055, .05), H + V(0, -.058, .15), .032, .019, 5, 0, .02); S.ell(H + V(.036, .026, .07), (.03, .014, .03), 5, 0, .02, True)
    S.ball(H + V(0, -.012, .2), (.0135, .010, .010), 5, 3); S.ball(H + V(.035, .012, .084), (.0125, .0095, .009), 5, 2, True, rz=.3); [S.horn([H + V(x, -.035, z), H + V(x, -.035 - q, z + .003)], .0042, 5, 4, True) for x, z, q in ((.02, .178, .026), (.026, .15, .014), (.03, .128, .013))]
    e = H + V(.05, .06, -.005); S.piece([e + V(-.028, 0, .012), e + V(.026, -.012, .006), e + V(.02, .10, -.015), e + V(0, .0, -.02)], [(0, 1, 2), (1, 3, 2), (3, 0, 2)], 5, 0, True)
    return S, dict(h=2.15, z={0: ['#4c4640', 1, .95], 1: ['#2c2622', 0, .5], 2: ['#ffc21a', 4, .15, 1.6], 3: ['#0c0a0a', 0, .25], 4: ['#e2dac2', 3, .35]}, amp=.004, fur=(5600, .05))
@cr
def lizard():
    S = Shape({7: V(1.14, 1, 1), 8: 1.05, 9: 1.08, 4: V(1, 1, 1.6), 5: V(1, .95, 1.6)}); S.body(dict(w=1.04, waist=.86, chest=1.06, pec=1.1, neck=1.15, arm=.98, leg=1.06, hand=1.2, fingers=3, fl=1.15, fr=1.2, claw=.035, foot=1.35, toes=3, trap=1.1)); H = S.J[5] + V(0, .075, .02); S.ell(H, (.07, .066, .09), 5, 0, .035); S.cap(H + V(0, -.01, .06), H + V(0, -.03, .17), .046, .03, 5, 0, .03); S.cap(H + V(0, -.048, .04), H + V(0, -.056, .155), .034, .022, 5, 1, .015); S.ell(H + V(.04, .03, .05), (.024, .02, .026), 5, 0, .015, True)
    S.cap(S.J[0] + V(0, 0, -.08), S.J[0] + V(0, -.22, -.30), .085, .055, 0, 0, .05); S.cap(S.J[0] + V(0, -.22, -.30), S.J[0] + V(0, -.42, -.62), .055, .012, 0, 0, .03); S.ell((S.J[1] + S.J[3]) / 2 + V(0, .02, .1), (.09, .19, .04), 2, 1, .03); S.ball(H + V(.053, .032, .06), (.0125, .0125, .012), 5, 2, True)
    for i in range(12): p = H + V(0, .062, -.03) if i == 0 else np.array([H + V(0, .06 - i * .022, -.05 - i * .02), S.J[3] + V(0, .3 - (i - 4) * .075, -.12 - .02 * min(3, abs(7 - i)))][i > 3]); S.horn([p, p + V(0, .03, -.05)], .012, 5 if i < 4 else 3 if i < 8 else 1, 4)
    return S, dict(h=1.98, z={0: ['#4a6b2e', 2, .4], 1: ['#a8a870', 2, .5], 2: ['#e8d21a', 4, .12, .5], 3: ['#120b08', 0, .6], 4: ['#3a3a24', 3, .5]}, amp=.0018)
def imp(sc, bd, col, h, wing, **k):
    S = Shape(sc); S.body(bd); H = head(S, (.078, .1, .094), .08, .014, .052); S.ell(H + V(.032, .022, .082), (.036, .014, .02), 5, 0, .02, True); S.ell(H + V(0, -.02, .108), (.017, .03, .02), 5, 0, .02); S.ell(H + V(.045, -.02, .07), (.026, .022, .022), 5, 0, .025, True); S.cap(H + V(-.03, -.066, .099), H + V(.03, -.066, .099), .0045, .0045, 5, 3, -1); S.ball(H + V(.033, .002, .088), (.0135, .0085, .009), 5, 2, True, rz=.35)
    S.horn([H + V(.045, .075, .04), H + V(.08, .13, .05), H + V(.09, .19, .02), H + V(.07, .235, -.03)], .022, 5, 4, True); S.horn([H + V(.018, -.064, .1), H + V(.019, -.042, .108)], .0045, 5, 4, True); e = H + V(.078, .0, -.005); S.piece([e + V(0, -.02, .012), e + V(0, .022, .008), e + V(.075, .055, -.035), e + V(-.004, .0, -.012)], [(0, 1, 2), (1, 3, 2), (3, 0, 2)], 5, 0, True)
    if wing:
        a = S.J[3] + V(.06, .25, -.12); T = [a + V(.35, .42, -.12), a + V(.92, .30, -.2), a + V(.86, -.12, -.22), a + V(.62, -.42, -.2), a + V(.33, -.52, -.16), a + V(.04, -.36, -.06)]; S.horn([a, a + V(.18, .26, -.08), T[0]], .02, 3, 4, True); S.horn([T[0], (T[0] + T[1]) / 2 + V(0, .05, 0), T[1]], .014, 3, 4, True); [S.horn([T[0], (T[0] + t) / 2 + V(.03, 0, -.02), t], .009, 3, 4, True) for t in T[2:5]]
        v = [a, T[0]]; f = []; pts = T[1:]; mid = [(pts[i] + pts[i + 1]) / 2 * .84 + T[0] * .16 for i in range(4)]; seq = [pts[0], mid[0], pts[1], mid[1], pts[2], mid[2], pts[3], mid[3], pts[4]]; v += seq; f = [(1, i + 2, i + 3) for i in range(8)] + [(1, 10, 0)]; S.piece(v, f + [t[::-1] for t in f], 3, 5, True)
    return S, dict(h=h, z={0: col, 2: ['#ffcf3a', 4, .2, 3.5], 3: ['#180505', 0, .5], 4: ['#2a201c', 3, .4], 5: k.get('mem', ['#4a0f0c', 0, .5])}, amp=.0022)
BIG = {7: V(1.22, 1, 1), 8: 1.06, 9: 1.08, 14: V(1.05, 1, 1)}
@cr
def demon(): return imp(BIG, dict(w=1.14, waist=.86, chest=1.12, pec=1.35, neck=1.25, arm=1.15, leg=1.08, hand=1.25, claw=.04, foot=1.25, trap=1.25), ['#8f1c14', 0, .4], 2.25, False)
@cr
def gargoyle(): return imp({7: V(1.2, 1, 1), 15: .92, 16: .92}, dict(w=1.16, waist=.9, pec=1.2, neck=1.2, arm=1.12, leg=1.12, hand=1.3, claw=.04, foot=1.35, trap=1.2), ['#7d7b76', 5, .9], 1.95, True, mem=['#6a6863', 5, .9])
@cr
def swamp():
    S = Shape({7: V(1.2, 1, 1), 8: 1.12, 9: 1.12, 5: V(1, .7, 1.3)}); S.body(dict(w=1.24, waist=1.08, belly=.6, neck=1.5, arm=1.15, leg=1.12, hand=1.4, claw=.028, foot=1.4, trap=1.25)); H = head(S, (.092, .1, .095), .07, .012, .062); S.ell(H + V(.036, .014, .082), (.026, .022, .02), 5, 0, -1, True); S.ell(H + V(0, -.055, .1), (.045, .018, .025), 5, 0, -1); S.ball(H + V(.036, .012, .073), (.015, .015, .013), 5, 2, True)
    return S, dict(h=2.2, z={0: ['#2f3b1e', 6, .6], 2: ['#c8ff5a', 4, .2, 1.8], 3: ['#120b08', 0, .6], 4: ['#8a8458', 3, .6]}, amp=.009, fur=(1500, .15))
@cr
def mothman():
    S, o = imp({7: V(1.05, 1, 1), 15: 1.06, 16: 1.06}, dict(w=.98, waist=.86, neck=1.1, arm=.86, leg=.86, hand=1.1, claw=.035, foot=1.1), ['#1b1a1d', 1, .95], 2.1, True, mem=['#2a2528', 1, .9]); S.X = [x for x in S.X if x[2] != 5]; H = S.J[5] + V(0, .08, .02); S.ball(H + V(.037, .012, .083), (.027, .027, .017), 5, 2, True); [S.horn([H + V(.03, .08, .04), H + V(.05, .16, .08), H + V(.10, .22, .10)], .006, 5, 4, True)]; o['z'][2] = ['#ff1c0c', 4, .1, 4]; o['fur'] = (3600, .045); return S, o
@cr
def goblin():
    S = Shape({14: V(.95, 1, 1), 15: .8, 16: .78, 8: 1.05, 9: 1.08, 5: V(1, .7, 1.3)}); S.body(dict(w=.98, belly=.8, neck=.85, arm=.75, leg=.74, hand=1.35, claw=.018, foot=1.35)); H = head(S, (.105, .108, .11), .085, .012, .062); S.cap(H + V(0, -.005, .10), H + V(0, -.035, .175), .024, .014, 5, 0, .02); S.ell(H + V(.04, .03, .088), (.035, .014, .022), 5, 0, .02, True); S.cap(H + V(-.045, -.068, .108), H + V(.045, -.068, .108), .0055, .0055, 5, 3, -1); S.ball(H + V(.04, .006, .098), (.019, .016, .011), 5, 2, True); [S.horn([H + V(x, -.072, .108), H + V(x, -.052, .118)], .0045, 5, 4, True) for x in (.014, .03)]
    e = H + V(.095, .01, 0); S.piece([e + V(-.01, -.035, .015), e + V(-.01, .035, .01), e + V(.17, .075, -.05), e + V(-.012, .0, -.02)], [(0, 1, 2), (1, 3, 2), (3, 0, 2)], 5, 0, True); return S, dict(h=1.15, z={0: ['#5d7a35', 0, .5], 2: ['#ffd23a', 4, .12, .6], 3: ['#1a0d0c', 0, .5], 4: ['#d8cfa4', 3, .4]}, amp=.0025)
OG = {14: V(1.2, 1, 1), 15: .82, 16: .8, 7: V(1.42, 1, 1), 8: 1.14, 9: 1.12, 5: V(1, .5, 1.6), 4: V(1, .95, 2)}
def ogre(eyes, col, h):
    S = Shape(OG); S.body(dict(w=1.55, waist=1.25, belly=1.35, pec=1.2, neck=1.7, arm=1.6, leg=1.5, hand=1.7, fr=1.3, claw=.018, foot=1.75, trap=1.45)); H = head(S, (.094, .098, .1), .06, .02, .075); S.ell(H + V(0, -.012, .108), (.03, .026, .026), 5, 0, .02); S.cap(H + V(-.045, -.062, .114), H + V(.045, -.062, .114), .006, .006, 5, 3, -1); S.ball(H + V(.094, .0, 0), (.014, .03, .022), 5, 0, True)
    if eyes == 1: S.ell(H + V(0, .058, .085), (.05, .012, .026), 5, 0, .02); S.ball(H + V(0, .03, .087), (.030, .026, .018), 5, 1); S.ball(H + V(0, .03, .1015), (.0125, .0125, .005), 5, 2)
    else: S.ell(H + V(.034, .034, .085), (.036, .013, .024), 5, 0, .02, True); S.ball(H + V(.035, .012, .092), (.0135, .0115, .009), 5, 2, True)
    S.horn([H + V(.03, -.068, .112), H + V(.036, -.04, .128), H + V(.036, -.018, .13)], .0095, 5, 4, True); return S, dict(h=h, z={0: [col, 5 if eyes == 2 else 0, .7], 1: ['#e8e2d4', 4, .15], 2: ['#2a1408' if eyes == 1 else '#ffae2a', 4, .1], 3: ['#1a0d0c', 0, .5], 4: ['#d8cfae', 3, .5]}, amp=.004)
@cr
def troll(): return ogre(2, '#5f6b58', 3.1)
@cr
def cyclops(): return ogre(1, '#a07a58', 3.4)
@cr
def scarecrow():
    S = Shape({14: V(.94, 1, 1), 15: 1.04, 16: 1.04, 7: V(1.0, 1, 1), 8: 1.06, 9: 1.08, 5: V(1, .9, 1)}); S.body(dict(w=.92, waist=.96, belly=.45, neck=.62, arm=1.0, leg=.98, hand=1.06, fl=1.55, fr=.52, fingers=4, hz=4, lz=5, bz=6, toes=0, foot=1.12, trap=.8)); J = S.J; H = J[5] + V(0, .088, .014)
    S.ell(H, (.098, .122, .102), 5, 1, .02); S.ell(H + V(.045, -.045, .03), (.06, .06, .065), 5, 1, .04, True); S.ell(H + V(0, .10, -.02), (.05, .05, .05), 5, 1, .05); S.cap(J[5] + V(0, -.02, 0), J[5] + V(0, .02, .004), .052, .045, 5, 1, .02); S.ell(H + V(.038, .018, .088), (.026, .021, .03), 5, 0, -1, True); S.ell(H + V(0, -.018, .098), (.011, .015, .02), 5, 0, -1)
    pts = [S.surf(H + V(0, -.052 - .026 * np.cos(a * 1.2), 0), V(np.sin(a), 0, np.cos(a))) for a in np.linspace(-.95, .95, 12)]; [S.horn([pts[i], (pts[i] + pts[i + 1]) / 2, pts[i + 1], pts[i + 1] + (pts[i + 1] - pts[i]) * .9], .0038, 5, 3, n=5) for i in range(11)]; [S.horn([p + V(0, .019, .001), p + V(0, .004, .004), p + V(0, -.006, .004), p + V(0, -.019, .0005)], .0032, 5, 3, n=5) for p in pts]; [S.horn([S.surf(H + V(0, .115 - .03 * k, 0), V(.12 * np.sin(k * 2.), 0, 1)) + V(-.008, .004, .001), S.surf(H + V(0, .112 - .03 * k, 0), V(.12 * np.sin(k * 2.) + .09, 0, 1)) + V(.004, -.004, .001)], .003, 5, 3, n=5) for k in range(3)]
    S.ball(H + V(.038, .017, .072), (.0135, .0135, .010), 5, 2, True); S.lathe([(.050, .0), (.0585, .012), (.0585, .02), (.05, .032)], J[5] + V(0, -.022, .0), 5, 4, 18, .03); c = H + V(0, .062, -.008); S.lathe([(.105, .0), (.17, -.006), (.232, -.004), (.234, .004), (.17, .010), (.112, .016), (.104, .06), (.088, .125), (.045, .155), (.001, .158)], c, 5, 6, 28, .035, 4, (-.10, .05), (1, 1.04)); S.lathe([(.111, .014), (.113, .018), (.110, .045), (.107, .046)], c, 5, 5, 28, 0, 4, (-.10, .05), (1, 1.04))
    rg = np.random.default_rng(5); d = unit(J[9] - J[8])
    for i in range(34): a = i / 34 * 2 * np.pi; b = J[5] + V(np.cos(a) * .05, -.012, np.sin(a) * .05); S.strip(b, V(np.cos(a), .35 - .9 * rg.random(), np.sin(a)), .075 + .05 * rg.random(), .007, 5 if i % 2 else 4, 4, i, 2, drop=.35)
    for s in (1, -1):
        for i in range(22): a = i / 22 * 2 * np.pi; u = unit(np.cross(d, V(0, 1, 0))); v = np.cross(u, d); m = V(s, 1, 1); S.strip((J[9] + d * .012 + (u * np.cos(a) + v * np.sin(a)) * .034) * m, (d * .9 + (u * np.cos(a) + v * np.sin(a)) * .5) * m, .08 + .05 * rg.random(), .007, 9 if s > 0 else 13, 4, i + 40, 2, drop=.25)
        for i in range(16): a = i / 16 * 2 * np.pi; S.strip(V(s * J[16][0] + np.cos(a) * .058, S.floor + .165, J[16][2] - .005 + np.sin(a) * .058), V(np.cos(a) * .6, .75, np.sin(a) * .6), .05 + .04 * rg.random(), .007, 16 if s > 0 else 20, 4, i + 80, 2, drop=.3)
        for i in range(2): y = J[3][1] + .02 - i * .0; S.cap(V(s * .075, J[4][1] - .03, -.075), V(s * .08, J[4][1] + .0, .0), .015, .015, 3, 5, .004); S.cap(V(s * .08, J[4][1] + .0, .0), V(s * .072, J[3][1] + .04, .128), .015, .015, 3, 5, .004)
    S.ell(V(0, J[3][1] - .055, .128), (.092, .115, .034), 3, 5, .004); S.ell(V(0, J[3][1] - .05, .156), (.045, .045, .014), 3, 5, .003); S.ball(V(.068, J[3][1] + .038, .156), (.012, .012, .007), 3, 3, True); S.cap(J[1] + V(0, .0, .0), J[2] + V(0, .01, .005), .122, .118, 1, 5, .02)
    return S, dict(h=2.02, z={0: ['#8f2f27', 9, .92], 1: ['#a88d5c', 8, .95], 2: ['#ffa030', 4, .2, 1.5], 3: ['#17110c', 0, .8], 4: ['#d3b25c', 11, .9], 5: ['#34465e', 13, .9], 6: ['#5a4028', 0, .8]}, amp=.0032, step=.0105, tris=(19000, 8600, 2500, 700))
@cr
def statue():
    S = Shape({7: V(1.08, 1, 1), 14: V(1.02, 1, 1), 5: V(1, 1.02, 1)}); S.body(dict(w=1.04, waist=.95, chest=1.03, pec=1.15, neck=1.1, arm=1.08, leg=1.02, hand=1.06, foot=1.1, trap=1.1)); J = S.J; H = head(S, (.077, .1, .094), .083, .013, .048); mid = (J[14] + J[18]) / 2
    S.ell(H + V(0, .028, .082), (.058, .010, .016), 5, 0, .014); S.cap(H + V(0, .022, .092), H + V(0, -.016, .112), .008, .012, 5, 0, .010); S.ell(H + V(0, -.02, .106), (.0165, .009, .012), 5, 0, .008); S.ell(H + V(.034, -.012, .076), (.022, .016, .018), 5, 0, .02, True); S.cap(H + V(-.02, -.047, .099), H + V(.02, -.047, .099), .0062, .0062, 5, 0, .006); S.cap(H + V(-.022, -.053, .104), H + V(.022, -.053, .104), .0022, .0022, 5, 3, -1); S.ell(H + V(0, -.061, .098), (.018, .007, .009), 5, 0, .006); S.ball(H + V(.0315, .008, .0815), (.0125, .0085, .0095), 5, 0, True); S.ell(H + V(.079, -.004, -.002), (.010, .028, .018), 5, 0, .008, True)
    rg = np.random.default_rng(11)   # hair and beard: carved curls
    for i in range(74):
        t = i / 74; ph = i * 2.399; y = 1 - 1.62 * t; r = np.sqrt(max(0, 1 - y * y)); q = V(np.cos(ph) * r * .083, y * .104 + .012, np.sin(ph) * r * .098 - .008)
        if q[2] > .035 and q[1] < .058: continue
        S.ell(H + q, V(.021, .018, .021) * (.85 + .3 * rg.random()), 5, 0, .006)
    for i in range(15): a = (i % 5 - 2) * .42; k = i // 5; S.ell(H + V(np.sin(a) * .058, -.072 - .021 * k, .052 + np.cos(a) * .04 - k * .010), V(.017, .018, .015), 5, 0, .007)
    # the robe: over one shoulder, long, with deep folds
    S.cap(J[14] * V(.55, 1, 1) + V(0, .02, 0), J[15] * V(.72, 1, 1) + V(0, 0, .01), .135, .135, 14, 0, .06, True); S.cap(J[15] * V(.72, 1, 1) + V(0, 0, .01), V(J[16][0] * .72, S.floor + .13, J[16][2] + .012), .135, .150, 15, 0, .06, True); S.cap(mid + V(0, .05, 0), mid + V(0, .22, 0), .165, .15, 1, 0, .05); S.cap(V(-.13, J[1][1] + .02, .10), V(.13, J[4][1] - .02, .055), .052, .045, 3, 0, .03); S.cap(V(.12, J[4][1] - .0, .05), V(.125, J[4][1] - .015, -.07), .045, .05, 3, 0, .03); S.cap(V(.125, J[4][1] - .015, -.07), V(-.10, J[1][1] + .04, -.11), .05, .05, 2, 0, .03); S.cap(J[0] + V(-.15, .1, .06), J[0] + V(.13, .09, .11), .038, .042, 0, 0, .02)
    return S, dict(h=2.12, z={0: ['#aba79c', 10, .5], 3: ['#6d6a62', 0, .8]}, amp=.0006, step=.0092, fold=(.0062, J[4][1] - .02, S.floor + .1), tris=(24000, 10500, 3000, 800))
@cr
def bighead():
    S = Shape({14: V(.72, 1, 1), 15: .8, 16: .78, 7: V(.62, .9, 1), 8: 1.0, 9: 1.04, 4: .86, 5: 1.0}); S.body(dict(w=.56, waist=.9, belly=.35, pec=.55, neck=.52, arm=.46, leg=.5, hand=.95, fingers=4, fl=1.8, fr=.72, foot=.82, toes=3, trap=.6)); H = S.J[5] + V(0, .125, .02)
    S.ell(H + V(.058, .098, -.035), (.112, .118, .165), 5, 1, .035, True); S.ell(H + V(0, .135, .03), (.12, .085, .105), 5, 1, .05); S.ell(H + V(0, -.012, .025), (.082, .082, .082), 5, 0, .06); S.ell(H + V(0, -.078, .05), (.036, .034, .036), 5, 0, .05); S.cap(H + V(0, .24, .05), H + V(0, .225, -.17), .012, .012, 5, 1, -.02)
    S.ball(H + V(.043, .000, .083), (.043, .031, .026), 5, 2, True, rz=.5, n=(12, 18)); S.cap(H + V(-.012, -.082, .0855), H + V(.012, -.082, .0855), .0025, .0025, 5, 3, -1); S.ball(H + V(.0055, -.048, .1035), (.0022, .0035, .002), 5, 3, True)
    return S, dict(h=1.72, z={0: ['#9aa0b8', 12, .4], 1: ['#a895b0', 14, .38], 2: ['#07060c', 4, .04], 3: ['#30303a', 0, .8]}, amp=.0012, step=.0108)
@cr
def fourarm():
    S = Shape({14: V(1.1, 1, 1), 15: 1.06, 16: 1.06, 7: V(1.26, 1, 1), 8: 1.12, 9: 1.14, 4: V(1, 1.04, 1.4), 5: V(1, .92, 1.5), 3: V(1, 1.14, 1)}); S.body(dict(w=1.16, waist=.9, chest=1.12, pec=1.2, neck=1.35, arm=1.08, leg=1.12, hand=1.28, fingers=3, fl=1.15, fr=1.2, claw=.034, foot=1.4, toes=3, trap=1.25)); J = S.J; H = J[5] + V(0, .07, .02); off = V(-.045, -.235, .012); o2 = {7: 22, 8: 23, 9: 24, 11: 25, 12: 26, 13: 27}
    for q in list(S.P):
        if q[0] == 0 and q[5] in o2: m = off * (V(1, 1, 1) if q[5] < 10 else V(-1, 1, 1)); S.P.append((0, q[1] + m, q[2] + m, q[3] * .9, q[4] * .9, o2[q[5]], q[6], q[7], q[8]))
        elif q[0] == 1 and q[5] in o2: m = off * (V(1, 1, 1) if q[5] < 10 else V(-1, 1, 1)); S.P.append((1, q[1] + m, q[2] * .9, q[3], 0, o2[q[5]], q[6], q[7], None))
    for (v, f, b, z, sh) in list(S.X):
        if b in o2: S.X.append((v + off * (V(1, 1, 1) if b < 10 else V(-1, 1, 1)), f, o2[b], z, sh))
    S.cap(V(.07, J[7][1] + off[1] + .02, 0), J[7] + off, .095, .07, 3, 0, .05, True); S.ell(V(.062, J[7][1] + off[1] + .03, .085), (.075, .055, .045), 3, 0, .035, True)
    S.ell(H, (.074, .082, .092), 5, 0, .04); S.cap(H + V(0, -.012, .05), H + V(0, -.04, .125), .052, .034, 5, 0, .03); S.cap(H + V(0, .05, .02), H + V(0, .10, -.13), .06, .03, 5, 0, .04); S.ell(H + V(.032, .034, .076), (.034, .012, .026), 5, 0, .018, True); S.cap(H + V(-.034, -.062, .128), H + V(.034, -.062, .128), .0055, .0055, 5, 3, -1)
    S.ball(H + V(.034, .014, .086), (.0145, .010, .010), 5, 2, True, rz=.4); S.ball(H + V(.053, .036, .062), (.009, .0075, .008), 5, 2, True, rz=.5); S.horn([H + V(.042, -.055, .115), H + V(.052, -.085, .14), H + V(.036, -.105, .165)], .010, 5, 4, True); [S.horn([H + V(x, -.060, .150), H + V(x, -.076, .157)], .0042, 5, 4, True) for x in (.008, .022)]
    for i in range(7): S.horn([H + V(0, .088 - i * .006, .035 - i * .032), H + V(0, .150 - i * .012, .0 - i * .036)], .013, 5, 4)
    for i in range(6): p = V(0, J[4][1] - .02 - i * .075, -.125 + .012 * abs(i - 2)); S.horn([p, p + V(0, .035, -.055)], .014, 3 if i < 4 else 1, 4)
    x = [J[7] + off, J[8] + off, J[9] + off]; return S, dict(h=2.5, x=x + [q * V(-1, 1, 1) for q in x], z={0: ['#3f6276', 15, .5], 2: ['#ffd23c', 4, .15, 2.0], 3: ['#0c0a10', 0, .5], 4: ['#cfc6a8', 3, .4]}, amp=.0024, tris=(19000, 8600, 2500, 760))
@cr
def mummy():
    S = Shape({}); S.body(dict(w=.98, waist=.9, neck=1.0, arm=.95, leg=.92, hand=1.08, fr=.95)); J = S.J; H = head(S); S.ell(H + V(.032, .008, .092), (.022, .013, .024), 5, 3, -1, True); S.ell(H + V(0, -.055, .098), (.026, .013, .022), 5, 3, -1); S.ball(H + V(.032, .008, .070), (.0085, .0075, .008), 5, 2, True); S.ell(H + V(0, -.012, .098), (.013, .02, .014), 5, 0, .015); rg = np.random.default_rng(3); d = unit(J[9] - J[8]); [S.ball(H + V((i - 2.5) * .0075, -.047, .0855), (.0034, .006, .003), 5, 4) for i in range(6)]
    for s in (1, -1):
        m = V(s, 1, 1)
        for i in range(5): t = .1 + .8 * rg.random(); S.strip((J[8] * (1 - t) + J[9] * t + V(0, -.032, 0)) * m, V(s * .3, -.7, .3 * (i % 2 - .5)), .10 + .22 * rg.random(), .026, 8 if s > 0 else 12, 0, i + 20 + s, 6, side=d * m, drop=.6)
        for i in range(2): t = .3 + .5 * rg.random(); S.strip((J[7] * (1 - t) + J[8] * t + V(0, -.05, 0)) * m, V(s * .2, -.8, .1), .10 + .14 * rg.random(), .028, 7 if s > 0 else 11, 0, i + 40 + s, 5, side=d * m, drop=.6)
        for i in range(3): t = .2 + .6 * rg.random(); a = rg.random() * 6; S.strip((J[14] * (1 - t) + J[16] * t) * m + V(np.cos(a) * .07, 0, np.sin(a) * .07), V(np.cos(a) * .6, -.8, np.sin(a) * .6), .10 + .16 * rg.random(), .03, 14 if t < .5 and s > 0 else 15 if s > 0 else 18 if t < .5 else 19, 0, i + 60 + s, 5, side=V(-np.sin(a), 0, np.cos(a)), drop=.7)
    for i in range(5): a = i * 1.35 + .4; S.strip(J[1] + V(np.cos(a) * .12, .10 * rg.random(), np.sin(a) * .11), V(np.cos(a) * .6, -.8, np.sin(a) * .6), .14 + .2 * rg.random(), .034, 1, 0, i + 90, 6, side=V(-np.sin(a), 0, np.cos(a)), drop=.7)
    S.strip(H + V(.05, .03, -.085), V(.2, -.5, -.8), .24, .032, 5, 0, 7, 7, side=V(1, 0, .2), drop=.8); S.strip(H + V(-.07, -.05, -.05), V(-.6, -.5, -.4), .17, .028, 5, 0, 8, 6, side=V(.4, .1, -.9), drop=.8)
    return S, dict(h=1.86, z={0: ['#a8946a', 7, .96], 2: ['#ffb84a', 4, .2, 2.6], 3: ['#120b07', 0, .9], 4: ['#cdbf97', 3, .5]}, amp=.0012, bands=.0052, step=.0092, tris=(21000, 9600, 2700, 760))
@cr
def skeleton():
    S = Shape({}); J = S.J; w = 0; k = .006; H = J[5] + V(0, .085, .012); S.ell(H + V(0, .02, -.01), (.072, .078, .088), 5, 0, .02); S.ell(H + V(0, -.03, .05), (.05, .045, .035), 5, 0, .02); S.cap(H + V(-.032, -.075, .05), H + V(.032, -.075, .05), .018, .018, 5, 0, .01); S.cap(H + V(.048, -.03, .0), H + V(.036, -.075, .04), .011, .011, 5, 0, .01, True); S.ell(H + V(.028, .0, .082), (.021, .019, .03), 5, 0, -1, True); S.ell(H + V(0, -.028, .09), (.009, .014, .02), 5, 0, -1); S.cap(H + V(-.03, -.056, .088), H + V(.03, -.056, .088), .004, .004, 5, 0, -1); S.ball(H + V(.028, .0, .062), (.010, .010, .008), 5, 2, True)
    for i in range(17): t = i / 16; p = J[0] * (1 - t) + J[4] * t + V(0, .02 + .05 * t, -.035 - .03 * np.sin(t * 3.1)); S.ell(p, (.02, .013, .02), 1 if t < .3 else 2 if t < .5 else 3 if t < .9 else 4, 0, k); S.cap(p, p + V(0, -.006, -.03), .006, .004, 1 if t < .3 else 2 if t < .5 else 3, 0, k)
    for i in range(9):
        y = J[4][1] - .05 - i * .034; r = .085 + .045 * np.sin((i + 1.2) / 9 * 2.6); q = [V(np.sin(a) * r, y - .035 * (1 - np.cos(a)) * .7, -.03 - np.cos(a) * r * .78) for a in np.linspace(.12, 2.85 if i < 7 else 2.0, 9)]; [S.cap(q[j], q[j + 1], .0072, .0072, 3, 0, k, True) for j in range(8)]
    S.cap(V(0, J[4][1] - .07, .072), V(0, J[4][1] - .25, .082), .013, .012, 3, 0, k); S.cap(V(.012, J[4][1] - .045, .06), J[7] + V(0, .015, 0), .0085, .010, 6, 0, k, True); S.ell(J[7] + V(-.05, -.05, -.055), (.045, .06, .010), 6, 0, k, True); S.ell(J[14] + V(-.035, .055, -.015), (.05, .06, .018), 0, 0, .012, True); S.cap(J[14] + V(-.03, -.03, .03), J[18] + V(.03, -.03, .03), .013, .013, 0, 0, k)
    for a, b, r, n in ((7, 8, .0135, 7), (8, 9, .0085, 8), (14, 15, .0165, 14), (15, 16, .0135, 15)): S.cap(J[a], J[b], r, r, n, 0, k, True); S.ell(J[a], (r * 1.9,) * 3, n, 0, k, True); S.ell(J[b], (r * 1.75,) * 3, n, 0, k, True)
    S.cap(J[8] + V(.016, 0, .012), J[9] + V(.012, 0, .008), .007, .007, 8, 0, k, True); d = unit(J[9] - J[8]); u = unit(np.cross(d, V(0, 1, 0))); v = np.cross(u, d)
    for i in range(5): t = (i / 4 - .5) * .06; a = J[9] + v * t * .4; b = a + d * .075 + v * t * .7; c = b + d * .042; e = c + d * .035 - u * .014; S.cap(a, b, .0062, .0058, 9, 0, k, True); S.cap(b, c, .0058, .005, 9, 0, k, True); S.cap(c, e, .005, .004, 9, 0, k, True); f = V(J[17][0] + t * 1.2, S.floor + .014, J[17][2]); S.cap(J[16] + V(0, -.03, .02), f, .0085, .007, 16, 0, k, True); S.cap(f, f + V(t * .2, -.002, .06), .0068, .0055, 17, 0, k, True)
    S.cap(J[16] + V(0, -.02, 0), V(J[16][0], S.floor + .022, J[16][2] - .045), .016, .018, 16, 0, k, True); return S, dict(h=1.78, z={0: ['#d9cfb4', 3, .62], 2: ['#ff5a2a', 4, .2, 3.0], 3: ['#1a120c', 0, .8]}, amp=.0004, step=.0085, tris=(22000, 9500, 3200, 900))
# bandages: every turn lies a little over the one below. folds: cloth that falls down
def relief(o, g, J):
    h = 0
    if o.get('bands'): u = (g[:, 1] + .34 * np.where(np.abs(g[:, 0]) > .2, np.sign(g[:, 0]) * g[:, 0] * -.9, g[:, 0] * .55 + g[:, 2] * .3) + .012 * noise(g, 7)) / .043; h = h - o['bands'] * ((u - np.floor(u)) - .5) - .0012 * noise(g, 31)
    if o.get('fold'):
        a, y1, y0 = o['fold']; an = np.arctan2(g[:, 0], g[:, 2]); k = np.clip((y1 - g[:, 1]) / .5, 0, 1) * (np.abs(g[:, 0]) < .3) * np.clip((J[1][1] + .12 - g[:, 1]) / .2, .18, 1); h = h + a * (1 + 1.1 * np.clip((J[14][1] - g[:, 1]) / .5, 0, 1)) * k * np.sin(an * 13 + 2.6 * noise(g, 5) + g[:, 1] * 2.2)
    return h
def make(name):
    S, o = B[name](); J = S.J; lo = np.array([1e9] * 3); hi = -lo
    for p in S.P:
        r = max(p[3], p[4]) if p[0] == 0 else max(p[2]); q = [p[1], p[2]] if p[0] == 0 else [p[1]]
        for c in q: lo = np.minimum(lo, c - r - .03); hi = np.maximum(hi, c + r + .03)
    st = o.get('step', .0125); n = np.ceil((hi - lo) / st).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * st for i in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3); T = np.empty(len(G), np.float32)
    for i in range(0, len(G), 200000): g = G[i:i + 200000]; T[i:i + 200000] = S.dist(g)[0] + o['amp'] * (noise(g, 26) + .6 * noise(g, 55, 3)) + relief(o, g, J)
    v, f, _, _ = marching_cubes(T.reshape(n), 0, spacing=(st,) * 3); v = v + lo; f = f[:, ::-1] if False else f
    a = v[f]; vol = np.einsum('ij,ij->i', a[:, 0], np.cross(a[:, 1], a[:, 2])).sum(); f = f if vol > 0 else f[:, ::-1]; Z = {}
    def add(z, l, p, ix, si, sw, sh): Z.setdefault(z, {}).setdefault(l, []).append((p, ix, si, sw, sh))
    def skin(p):
        T, D = S.dist(p); D = np.stack(D, 1); solid = [i for i, q in enumerate(S.P) if q[7] >= 0]; D = D[:, solid]; bones = np.array([S.P[i][5] for i in solid]); zone = np.array([S.P[i][6] for i in solid]); w = np.exp(-(D - D.min(1, keepdims=True)) / .016); W = np.zeros((len(p), 28)); [W.__setitem__((slice(None), b), W[:, b] + w[:, bones == b].sum(1)) for b in set(bones)]; o4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, o4, 1); w4 /= w4.sum(1, keepdims=True); q = np.round(w4 * 255).astype(int); q[:, 0] += 255 - q.sum(1)
        zz = zone[D.argmin(1)]; hole = [i for i, x in enumerate(S.P) if x[7] < 0]
        if hole: dh = np.stack([S.dist_one(i, p) for i in hole], 1).min(1); zz = np.where(dh < .0035, 3, zz)
        return o4.astype(np.uint8), q.astype(np.uint8), zz
    S.dist_one = lambda i, p: (lambda q: Shape.dist(q, p)[1][0])(type('q', (), {'P': [S.P[i][:7] + (abs(S.P[i][7]) or 1,) + S.P[i][8:]], 'dist': Shape.dist})())
    tr = o.get('tris', (15000, 6800, 2100, 640)); nf = [1, .5, 0, 0]
    for l in range(4):
        p, ix = fs.simplify(v.astype(np.float32), f.astype(np.int32), target_count=min(tr[l], len(f) - 4), agg=5); p = np.array(p, float); ix = np.array(ix); si, sw, zz = skin(p); nr = np.zeros_like(p); t = p[ix]; fnn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); [np.add.at(nr, ix[:, i], fnn) for i in range(3)]; nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-9
        ao = np.clip(S.dist(p + nr * .05)[0] / .05, 0, 1) * .5 + np.clip(S.dist(p + nr * .02)[0] / .02, 0, 1) * .5; sh = np.clip((.5 + .55 * ao) * (.93 + .14 * noise(p, 14)), .2, 1.4); ft = np.sort(zz[ix], 1)[:, 1]
        for z in set(ft): sel = ix[ft == z]; u, inv = np.unique(sel, return_inverse=True); add(int(z), l, p[u], inv.reshape(-1, 3), si[u], sw[u], sh[u])
        if o.get('fur') and nf[l]:
            rg = np.random.default_rng(7 + l); N, L = o['fur']; N = int(N * nf[l]); ar = np.linalg.norm(fnn, axis=1) * (ft == 0); F = rg.choice(len(ix), N, p=ar / ar.sum()); r1, r2 = np.sqrt(rg.random(N)), rg.random(N); bc = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1); P0 = (p[ix[F]] * bc[..., None]).sum(1); nn = (nr[ix[F]] * bc[..., None]).sum(1); vi = ix[F, bc.argmax(1)]; hd = P0[:, 1] > J[5][1] - .02; keep = ~(hd & (nn[:, 2] > .35)) if name != 'swamp' else np.ones(N, bool); P0, nn, vi, hd = P0[keep], nn[keep], vi[keep], hd[keep]; m = len(P0); le = L * (.6 + .8 * rg.random(m)) * np.where(hd, .62, 1); dn = np.stack([rg.normal(0, .16, m), -np.ones(m), rg.normal(0, .16, m)], 1); dr = nn * .55 + dn * .9; dr /= np.linalg.norm(dr, axis=1, keepdims=True); sd = np.cross(dr, nn); sd /= np.linalg.norm(sd, axis=1, keepdims=True) + 1e-6; wd = (.0042 if name != 'swamp' else .008) * (1 + .8 * rg.random(m))[:, None] * (1.35 if l else 1)
            q = np.stack([P0 - sd * wd - nn * .004, P0 + sd * wd - nn * .004, P0 + dr * le[:, None] * .6 + nn * .006 + sd * wd * .35, P0 + dr * le[:, None]], 1).reshape(-1, 3); ii = np.arange(m)[:, None] * 4; ff = np.concatenate([ii + [0, 1, 2], ii + [0, 2, 3]], 0); b = sh[vi]; vv = .85 + .35 * rg.random(m); add(0, l, q, ff, np.repeat(si[vi], 4, 0), np.repeat(sw[vi], 4, 0), np.stack([b * .6, b * .6, b * 1.0 * vv, b * 1.25 * vv], 1).reshape(-1))
        if l < 3:
            for (pv, pf, bone, z, s_) in S.X:
                if l == 2 and z in (3,): continue
                m = len(pv); add(z, l, pv, pf, np.tile(np.array([bone, 0, 0, 0], np.uint8), (m, 1)), np.tile(np.array([255, 0, 0, 0], np.uint8), (m, 1)), np.ones(m))
    parts = {}
    for z, L in Z.items():
        pp, si, sw, sh, lod = [], [], [], [], []; n0 = 0
        for l in range(4):
            q = []
            for (p, ix, a, b, s) in L.get(l, []): q.append(ix + n0); n0 += len(p); pp.append(p); si.append(a); sw.append(b); sh.append(s)
            lod.append(np.concatenate(q).reshape(-1).astype(np.uint16) if q else np.zeros(0, np.uint16))
        assert n0 < 65536, (name, n0); parts[z] = (np.concatenate(pp), np.concatenate(si), np.concatenate(sw), np.concatenate(sh), lod)
    return name, J, S.floor, o, parts
if __name__ == '__main__':
    out = bytearray(); meta = {}; want = sys.argv[1:] or list(B)
    if sys.argv[1:] and os.path.exists(os.path.join(AS, 'creatures.json')):   # only some: the others stay as they are
        old = json.load(open(os.path.join(AS, 'creatures.json'))); raw = open(os.path.join(AS, 'creatures.bin'), 'rb').read()
        for name, m in old.items():
            if name in want: continue
            for z in m['z']:
                for k, n in (('p', z['np'] * 6), ('si', z['np'] * 4), ('sw', z['np'] * 4), ('cut', z['np'])):
                    while len(out) % 4: out.append(0)
                    i = z[k]; z[k] = len(out); out.extend(raw[i:i + n])
                for l in z['lod']:
                    while len(out) % 4: out.append(0)
                    i = l[0]; l[0] = len(out); out.extend(raw[i:i + l[1] * 2])
            meta[name] = m
    def put(a):
        while len(out) % 4: out.append(0)
        i = len(out); out.extend(np.ascontiguousarray(a).tobytes()); return i
    with Pool(4) as pool:
        for name, J, fl, o, parts in pool.imap(make, want):
            m = {'j': [[round(float(x), 5) for x in p] for p in J], 'floor': round(float(fl), 5), 'h': o['h'], 'z': []}
            if o.get('x'): m['x'] = [[round(float(c), 5) for c in q] for q in o['x']]
            for z, (p, si, sw, sh, lod) in sorted(parts.items()):
                c = o['z'].get(z, o['z'][0]); e = {'np': len(p), 'nv': len(p), 'p': put(np.round(p * 1e4).astype(np.int16)), 'si': put(si), 'sw': put(sw), 'cut': put(np.clip(np.round(sh * 127), 0, 255).astype(np.uint8)), 'lod': [[put(i), len(i)] for i in lod], 'c': c[0], 't': c[1], 'r': c[2], 'g': c[3] if len(c) > 3 else 0}; m['z'].append(e)
            meta[name] = m; print(name, len(out) // 1024, 'KB', [len(e['lod']) and e['lod'][1][1] // 3 for e in m['z']], flush=True)
    d = os.environ.get('OUT', AS); open(os.path.join(d, 'creatures.bin'), 'wb').write(out); json.dump(meta, open(os.path.join(d, 'creatures.json'), 'w'), separators=(',', ':'))
