"""Image quilting (Efros & Freeman) to grow the cover's sky sideways.

The cover's own clean sky is the only source, so the stars and nebula in the
side panels have exactly the cover's look. Patches are picked by matching the
overlap at quarter resolution and joined along minimum-error seams.
"""
import numpy as np
import cv2


def _min_cut_vertical(err):
    """err: (h, w) overlap error. Returns per-row cut column (pixels left of it keep old)."""
    h, w = err.shape
    cost = err.copy()
    back = np.zeros((h, w), np.int32)
    for i in range(1, h):
        prev = cost[i - 1]
        left = np.r_[np.inf, prev[:-1]]
        right = np.r_[prev[1:], np.inf]
        stack = np.vstack([left, prev, right])
        k = np.argmin(stack, 0)
        back[i] = k - 1
        cost[i] += stack[k, np.arange(w)]
    cut = np.zeros(h, np.int32)
    cut[-1] = int(np.argmin(cost[-1]))
    for i in range(h - 1, 0, -1):
        cut[i - 1] = np.clip(cut[i] + back[i, cut[i]], 0, w - 1)
    return cut


class Quilter:
    def __init__(self, exemplar, valid, P=96, O=24, small=4, seed=0):
        self.P, self.O, self.s = P, O, small
        self.rng = np.random.default_rng(seed)
        self.var = []
        # four orientations of the exemplar to multiply variety
        for f in [lambda a: a, lambda a: a[:, ::-1], lambda a: a[::-1], lambda a: a[::-1, ::-1]]:
            ex = np.ascontiguousarray(f(exemplar)).astype(np.float32)
            va = np.ascontiguousarray(f(valid)).astype(np.uint8)
            # top-left anchors whose whole patch is valid
            ok = cv2.erode(va, np.ones((P, P), np.uint8), anchor=(0, 0), borderType=cv2.BORDER_CONSTANT, borderValue=0)
            hs, ws = ex.shape[0] // small, ex.shape[1] // small
            exs = cv2.resize(ex, (ws, hs), interpolation=cv2.INTER_AREA)
            oks = ok[::small, ::small][:hs, :ws]
            self.var.append((ex, exs, oks))

    def pick(self, tmpl, mask):
        """tmpl: (P,P,3) current content, mask: (P,P) 1 where content is known."""
        s, P = self.s, self.P
        ts = cv2.resize(tmpl, (P // s, P // s), interpolation=cv2.INTER_AREA)
        ms = cv2.resize(mask.astype(np.float32), (P // s, P // s), interpolation=cv2.INTER_AREA)
        ms = (ms > 0.5).astype(np.float32)
        best = []
        for vi, (ex, exs, oks) in enumerate(self.var):
            if ms.sum() < 4:
                r = self.rng.random((exs.shape[0] - P // s + 1, exs.shape[1] - P // s + 1)).astype(np.float32)
            else:
                r = cv2.matchTemplate(exs, ts, cv2.TM_SQDIFF, mask=np.repeat(ms[..., None], 3, 2))
            okr = oks[:r.shape[0], :r.shape[1]]
            r = np.where(okr > 0, r, np.inf)
            best.append(r)
        mins = [b.min() for b in best]
        m = min(mins)
        thr = m * 1.12 + 1e-4
        cands = []
        for vi, b in enumerate(best):
            ys, xs = np.where(b <= thr)
            cands += [(vi, y, x) for y, x in zip(ys, xs)]
        vi, y, x = cands[self.rng.integers(len(cands))]
        ex = self.var[vi][0]
        return ex[y * s:y * s + P, x * s:x * s + P]

    def fill_right(self, img, known, x_start, width):
        """Grow img to the right: the first patch column overlaps known content
        ending at x_start; columns continue until x_start + width."""
        P, O = self.P, self.O
        H, Wi = img.shape[:2]
        step = P - O
        x = x_start - O
        prev_right = x_start
        while x < x_start + width:
            xc = min(x, Wi - P)
            ovx = max(prev_right - xc, 0)
            prev_bottom = None
            y = 0
            while True:
                yy = min(y, H - P)
                tmpl = img[yy:yy + P, xc:xc + P].copy()
                kn = known[yy:yy + P, xc:xc + P].copy()
                patch = self.pick(tmpl, kn)
                err = ((patch - tmpl) ** 2).sum(2)
                keep = np.zeros((P, P), bool)
                if ovx > 0 and kn[:, :ovx].any():
                    e = np.where(kn[:, :ovx], err[:, :ovx], 0)
                    cut = _min_cut_vertical(e)
                    keep[:, :ovx] |= np.arange(ovx)[None, :] < cut[:, None]
                if prev_bottom is not None and prev_bottom - yy > 0:
                    ov = prev_bottom - yy
                    e = np.where(kn[:ov], err[:ov], 0).T
                    cut = _min_cut_vertical(e)
                    keep[:ov] |= np.arange(ov)[:, None] < cut[None, :]
                keep &= kn
                kf = cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 1.2)
                kf = np.where(kn, kf, 0)[..., None]
                img[yy:yy + P, xc:xc + P] = tmpl * kf + patch * (1 - kf)
                known[yy:yy + P, xc:xc + P] = True
                prev_bottom = yy + P
                if yy == H - P:
                    break
                y += step
            prev_right = xc + P
            if xc == Wi - P:
                break
            x += step
        return img
