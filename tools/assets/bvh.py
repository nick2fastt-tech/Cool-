"""Minimal BVH reader with vectorised forward kinematics (CMU mocap, cgspeed conversion: frame 0 is a T-pose)."""
import numpy as np

def _rot(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); R = np.zeros(a.shape + (3, 3)); i, j, k = {'X': (0, 1, 2), 'Y': (1, 2, 0), 'Z': (2, 0, 1)}[axis]
    R[..., i, i] = 1; R[..., j, j] = c; R[..., j, k] = -s; R[..., k, j] = s; R[..., k, k] = c; return R

class BVH:
    def __init__(s, path):
        L = open(path).read().split('\n'); s.names, s.parent, s.off, chan = [], [], [], []; st = []; i = 0; end = False
        while not L[i].startswith('MOTION'):
            p = L[i].split(); i += 1
            if not p: continue
            if p[0] in ('ROOT', 'JOINT'): s.names.append(p[1]); s.parent.append(st[-1] if st else -1); cur = len(s.names) - 1; end = False
            elif p[0] == 'End': end = True
            elif p[0] == '{': st.append(-2 if end else cur)
            elif p[0] == '}': st.pop(); end = False
            elif p[0] == 'OFFSET' and not end: s.off.append([float(x) for x in p[1:]])
            elif p[0] == 'CHANNELS': chan.append(p[2:])
        n = int(L[i + 1].split()[-1]); s.dt = float(L[i + 2].split()[-1]); D = np.array([[float(x) for x in l.split()] for l in L[i + 3:i + 3 + n]]); s.off = np.array(s.off)
        s.R = np.zeros((n, len(s.names), 3, 3)); s.P = np.zeros((n, len(s.names), 3)); c = 0
        for j, ch in enumerate(chan):
            R = np.tile(np.eye(3), (n, 1, 1)); t = np.tile(s.off[j], (n, 1)).astype(float)
            for a in ch:
                if a.endswith('position'): t[:, 'XYZ'.index(a[0])] = D[:, c]
                else: R = R @ _rot(a[0], D[:, c])
                c += 1
            p = s.parent[j]
            if p < 0: s.R[:, j] = R; s.P[:, j] = t
            else: s.R[:, j] = s.R[:, p] @ R; s.P[:, j] = s.P[:, p] + (s.R[:, p] @ t[..., None])[..., 0]
        s.id = {n: i for i, n in enumerate(s.names)}; s.n = n; s.fps = 1 / s.dt
