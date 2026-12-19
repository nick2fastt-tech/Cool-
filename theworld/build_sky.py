"""Build the static layers: sky (stars + nebula, extended to 16:9), atmosphere
glow, figure, title and parental advisory label.

Everything is cached as float16 arrays at 2560x1440 for render.py.
"""
import numpy as np
import cv2
from scipy import ndimage as ndi
from common import *

rng = np.random.default_rng(2024)
H, W = OUT_H, OUT_W

# ---------------------------------------------------------------- cover + mattes
cover_c = cv2.imread(COVER_PNG)[:, :, ::-1].astype(np.float32) / 255
cov = to_out(cover_c).clip(0, 1)

mf = cv2.imread(os.path.join(WORK, 'matte_full.png'), 0).astype(np.float32) / 255
ml = cv2.imread(os.path.join(WORK, 'matte_low.png'), 0).astype(np.float32) / 255
low = np.zeros_like(mf)
low[560:1120, 380:940] = ml
wl = np.zeros_like(mf)
wl[560:1120, 380:940] = 1
wl = cv2.GaussianBlur(cv2.erode(wl, np.ones((41, 41), np.uint8)), (0, 0), 8)
man_c = mf * (1 - wl) + low * wl
mt = cv2.imread(os.path.join(WORK, 'matte_title.png'), 0).astype(np.float32) / 255
mt[380:] = 0
mt *= 1 - np.clip(cv2.dilate(man_c, np.ones((9, 9), np.uint8)) * 3, 0, 1)

def canvas(a):
    out = np.zeros((H, W) + a.shape[2:], np.float32)
    out[:, X0:X1] = a
    return out

COV = canvas(cov)
MAN = canvas(to_out(man_c, cv2.INTER_CUBIC).clip(0, 1))
TITLE = canvas(to_out(mt, cv2.INTER_CUBIC).clip(0, 1))
pa_c = np.zeros_like(mf)
x0, y0, x1, y1 = PA_BOX_C
pa_c[y0:y1, x0:x1] = 1
PA = canvas(cv2.GaussianBlur(to_out(pa_c, cv2.INTER_LINEAR), (0, 0), 0.7).clip(0, 1))

xx, yy = grid()
E = limb_dist(xx, yy)
INCOV = (xx >= X0) & (xx < X1)

# ---------------------------------------------------------------- cover background / stars
k11 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))
k19 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19))
Bc = np.stack([cv2.morphologyEx(COV[..., c], cv2.MORPH_OPEN, k11) for c in range(3)], -1)
Bc = cv2.GaussianBlur(Bc, (0, 0), 1.2)
Sc = np.clip(COV - Bc, 0, None)
SL = Sc @ LUM

occl = (MAN > 0.01) | (TITLE > 0.01) | (PA > 0.01)
occl = cv2.dilate(occl.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
VALID = INCOV & (E > 110) & ~occl            # clean cover sky
VALID_E = ndi.binary_erosion(VALID, iterations=3)

# galaxies (cover px centre, radius) - kept out of the mirrored nebula
GALAXIES = [(265, 570, 135), (965, 500, 150), (115, 810, 60)]
gal = np.zeros((H, W), bool)
for gx, gy, gr in GALAXIES:
    gal |= np.hypot(xx - (X0 + gx * SC), yy - gy * SC) < gr * SC

# smooth nebula field: big-kernel opening (no stars), filled under occluders
Bsoft = np.stack([cv2.morphologyEx(COV[..., c], cv2.MORPH_OPEN, k19) for c in range(3)], -1)
Bsoft = cv2.GaussianBlur(Bsoft, (0, 0), 2.5)
B_fill = pushpull(Bc, VALID)                     # glow-free sky under occluders
B_mirror_src = pushpull(Bsoft, VALID & ~gal)     # no galaxies, no stars

sky_px = COV[VALID] @ LUM
BASE = np.percentile(Bc[VALID], 20, axis=0).astype(np.float32)
print('base sky colour', BASE)

# ---------------------------------------------------------------- side panels: quilt the cover's sky
from quilt import Quilter
ex_valid = VALID & ~gal
q = Quilter(COV, ex_valid, P=96, O=24, small=4, seed=11)
print('exemplar anchors', [int(v[2].sum()) for v in q.var])
canv = np.where(VALID[..., None], COV, 0).astype(np.float32)
known = VALID.copy()
canv = q.fill_right(canv, known, X1, W - X1)
canv = np.ascontiguousarray(canv[:, ::-1]); known = np.ascontiguousarray(known[:, ::-1])
canv = q.fill_right(canv, known, W - X0, X0)
canv = np.ascontiguousarray(canv[:, ::-1]); known = np.ascontiguousarray(known[:, ::-1])
QUILTED = known & ~VALID
SKY_B = np.where(INCOV[..., None], B_fill, BASE)

# ---------------------------------------------------------------- star sprites from the cover
starmask = (SL > 0.03) & VALID_E
lab, n = ndi.label(starmask)
objs = ndi.find_objects(lab)
sprites = []
for i, sl in enumerate(objs):
    if sl is None:
        continue
    m = lab[sl] == i + 1
    area = int(m.sum())
    h, w = m.shape
    if area > 900 or h > 90 or w > 90:
        continue
    if area > 12 and max(h, w) > 2.5 * min(h, w):
        continue
    ys, xs = sl
    ys = slice(max(ys.start - 2, 0), min(ys.stop + 2, H))
    xs = slice(max(xs.start - 2, 0), min(xs.stop + 2, W))
    mm = cv2.dilate((lab[ys, xs] == i + 1).astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32)
    mm = cv2.GaussianBlur(mm, (0, 0), 0.6)
    patch = Sc[ys, xs] * mm[..., None]
    peak = float((patch @ LUM).max())
    sprites.append((patch.astype(np.float32), peak, area))
print('sprites', len(sprites), 'valid area', VALID_E.sum())
dens = len(sprites) / VALID_E.sum()
peaks = np.array([s[1] for s in sprites])
areas = np.array([s[2] for s in sprites])
small = np.where(areas <= 120)[0]
big = np.where((areas > 120) & (peaks > 0.6))[0]
print('density per 100x100', dens * 1e4, 'big flares', len(big))

# where synthetic stars are needed: extensions, under occluders, under the Earth
need = ~VALID & ~QUILTED
nebula_lum = (SKY_B - BASE) @ LUM
nebw = np.clip(nebula_lum / (np.percentile(nebula_lum[VALID], 95) + 1e-6), 0, 1.5)
prob = need * (0.55 + 0.9 * nebw)
prob = prob.astype(np.float64)
expected = dens * prob.sum()
n_new = int(expected)
print('synthetic stars', n_new)
flat = prob.ravel() / prob.sum()
pos = rng.choice(flat.size, size=n_new, p=flat)
STARS_SYN = np.zeros((H, W, 3), np.float32)
SYN_LAB = np.zeros((H, W), np.int32)
syn_units = []
def paste(patch, cy_, cx_, label):
    h, w = patch.shape[:2]
    y0_, x0_ = cy_ - h // 2, cx_ - w // 2
    ya, xa = max(y0_, 0), max(x0_, 0)
    yb, xb = min(y0_ + h, H), min(x0_ + w, W)
    if yb <= ya or xb <= xa:
        return
    p = patch[ya - y0_:yb - y0_, xa - x0_:xb - x0_]
    if rng.random() < 0.5:
        pass
    STARS_SYN[ya:yb, xa:xb] += p
    pl = (p @ LUM) > 0.02
    SYN_LAB[ya:yb, xa:xb][pl] = label
for j, pidx in enumerate(pos):
    py, px = divmod(int(pidx), W)
    s = sprites[small[rng.integers(len(small))]][0]
    k = rng.integers(4)
    s = np.rot90(s, k).copy()
    paste(s, py, px, j + 1)
# ---------------------------------------------------------------- layers
# Sky layer: original cover where it is clean sky, quilted panels at the
# sides, generated sky (smooth fill + stars) under the figure/title/Earth.
GEN = SKY_B + STARS_SYN
SKY = np.where(VALID[..., None] | QUILTED[..., None], canv, GEN)

# ---------------------------------------------------------------- atmosphere glow
# Inside the cover: the cover's own painted glow (cover minus glow-free sky).
# Side panels: the glow profile measured on the cover, dimmer on the night side.
ll = limb_light(xx, yy)
I = 0.38 + 0.62 * smoothstep(-0.42, 0.0, ll)
kk = np.clip(np.clip(E / SC, 0, None) / 15.0, 0.35, 1.0)
GLOW_EXT = glow_profile(E) * I[..., None] ** np.stack([kk, kk, kk * 0.7], -1)
band = (E > -12) & (E < 150)
GLOW_COV = np.where((INCOV & band & ~VALID)[..., None], COV - SKY, 0)
# behind the figure the cover has his legs, not glow: use the profile there
mwide = cv2.GaussianBlur(cv2.dilate(MAN, np.ones((7, 7), np.uint8)), (0, 0), 2.0)[..., None]
GLOW_COV = GLOW_COV * (1 - mwide) + GLOW_EXT * mwide
w_ext = np.where(xx < X0, 1.0, np.where(xx >= X1, 1.0,
        np.maximum(1 - smoothstep(X0, X0 + 140, xx), smoothstep(X1 - 140, X1, xx)))).astype(np.float32)
GLOW = np.where(band[..., None], GLOW_COV * (1 - w_ext[..., None]) + GLOW_EXT * w_ext[..., None], 0).astype(np.float32)

# Foreground colours for figure/title/label (un-mix the cover's own background)
def unmix(alpha):
    a = np.clip(alpha, 1e-3, 1)[..., None]
    F = (COV - (1 - a) * (SKY + GLOW)) / a
    return np.clip(np.where(alpha[..., None] > 0.02, F, 0), 0, 1)

MAN_RGB = unmix(MAN)
TITLE_RGB = unmix(TITLE)
PA_RGB = COV.copy()

def over(base, rgb, a):
    return base * (1 - a[..., None]) + rgb * a[..., None]

PLATE = SKY + GLOW
PLATE = over(PLATE, TITLE_RGB, TITLE)
PLATE = over(PLATE, MAN_RGB, MAN)

save_f16('sky.npy', SKY)
save_f16('glow.npy', GLOW)
save_f16('man_a.npy', MAN)
save_f16('man_rgb.npy', MAN_RGB)
save_f16('title_a.npy', TITLE)
save_f16('title_rgb.npy', TITLE_RGB)
save_f16('pa_a.npy', PA)
save_f16('pa_rgb.npy', PA_RGB)
np.save(cache('sky_base.npy'), BASE)

# ---------------------------------------------------------------- twinkle units (from what is seen)
Bp = np.stack([cv2.morphologyEx(np.ascontiguousarray(PLATE[..., c]), cv2.MORPH_OPEN, k11) for c in range(3)], -1)
Bp = cv2.GaussianBlur(Bp, (0, 0), 1.2)
Sp = np.clip(PLATE - Bp, 0, None)
SPL = Sp @ LUM
vis = (1 - np.clip(np.maximum(MAN, TITLE) * 4, 0, 1)) * (1 - PA) * (E > 8)
lab, n = ndi.label((SPL > 0.03) & (vis > 0.5))
objs = ndi.find_objects(lab)
keep = np.zeros(n + 1, bool)
for i, sl in enumerate(objs):
    if sl is None:
        continue
    h = sl[0].stop - sl[0].start
    w = sl[1].stop - sl[1].start
    a_ = (lab[sl] == i + 1).sum()
    if h <= 90 and w <= 90 and a_ <= 1200:
        keep[i + 1] = True
lab = np.where(keep[lab], lab, 0)
grown = ndi.grey_dilation(lab, size=(3, 3))
lab = np.where((lab == 0) & (grown > 0) & (SPL > 0.006) & (vis > 0.5), grown, lab)
uniq, inv = np.unique(lab, return_inverse=True)
lab = inv.reshape(lab.shape).astype(np.int32)
idx = np.flatnonzero(lab)
vals = Sp.reshape(-1, 3)[idx] * vis.ravel()[idx, None]
labs = lab.ravel()[idx]
nunits = int(labs.max())
peak = np.zeros(nunits + 1, np.float32)
np.maximum.at(peak, labs, vals @ LUM)
cnt = np.bincount(labs, minlength=nunits + 1)
cyx = np.zeros((nunits + 1, 2), np.float64)
np.add.at(cyx, labs, np.c_[idx // W, idx % W])
cyx /= np.maximum(cnt, 1)[:, None]
print('twinkle units', nunits, 'pixels', len(idx))
np.savez(cache('stars.npz'), idx=idx.astype(np.int32), vals=vals.astype(np.float16), labs=labs.astype(np.int32),
         peak=peak, size=cnt.astype(np.int32), cyx=cyx.astype(np.float32))

# ---------------------------------------------------------------- previews
def jpg(name, a):
    cv2.imwrite(os.path.join(WORK, name), (np.clip(a, 0, 1)[:, :, ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 92])
jpg('prev_plate.jpg', over(PLATE, PA_RGB, PA))
jpg('prev_skyonly.jpg', SKY)
print('done')
