"""Shared settings for THE WORLD visualizers.

Output is 2560x1440 (16:9). The square album cover is scaled to 1440 px tall
and centred, and everything left and right of it is generated.
"""
import os
import numpy as np
import cv2

# Working folder (not in git): cover.png, dl/ with the downloaded sources
# (bmng_jul.jpg, blackmarble.jpg, clouds8k.jpg, spec8k.tif, birefnet.onnx),
# the mattes, and cache/ with the built layers.
WORK = os.environ.get('WORLD_DIR', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work'))
CACHE = os.path.join(WORK, 'cache')
DL = os.path.join(WORK, 'dl')
COVER_PNG = os.path.join(WORK, 'cover.png')

OUT_W, OUT_H = 2560, 1440
FPS = 30
COVER_PX = 1254
SC = OUT_H / COVER_PX            # cover px -> output px
X0 = (OUT_W - OUT_H) // 2        # left edge of the cover in the output
X1 = X0 + OUT_H

# Earth limb (bright rim) fitted on the cover, in cover px.
LIMB_C = (589.2, 2653.8, 1725.1)
ECX = X0 + LIMB_C[0] * SC
ECY = LIMB_C[1] * SC
ER = LIMB_C[2] * SC              # rim radius in output px (~1981)
RP = ER - 2.0                    # solid surface radius

# Parental advisory box on the cover (cover px, x0 y0 x1 y1).
PA_BOX_C = (1049, 1094, 1225, 1198)

LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)


def cache(name):
    os.makedirs(CACHE, exist_ok=True)
    return os.path.join(CACHE, name)


def to_out(img, interp=cv2.INTER_LANCZOS4):
    """Scale a cover-sized image to the 1440x1440 output square."""
    return cv2.resize(img, (OUT_H, OUT_H), interpolation=interp)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def grid():
    yy, xx = np.mgrid[0:OUT_H, 0:OUT_W].astype(np.float32)
    return xx, yy


def limb_dist(xx, yy):
    """Signed distance from the rim (positive = out in space)."""
    return np.hypot(xx - ECX, yy - ECY) - ER


def pushpull(img, valid):
    """Fill invalid pixels smoothly from valid ones (pyramid push-pull)."""
    w = valid.astype(np.float32)
    a = img * w[..., None]
    levels = []
    while min(a.shape[:2]) > 8:
        levels.append((a, w))
        a = cv2.pyrDown(a)
        w = cv2.pyrDown(w)
    res = a / np.maximum(w, 1e-6)[..., None]
    for a, w in reversed(levels):
        up = cv2.pyrUp(res, dstsize=(a.shape[1], a.shape[0]))
        norm = a / np.maximum(w, 1e-6)[..., None]
        c = np.clip(w * 1.5, 0, 1)[..., None]
        res = norm * c + up * (1 - c)
    return res


def save_f16(name, arr):
    np.save(cache(name), arr.astype(np.float16))


def load(name):
    a = np.load(cache(name))
    return a.astype(np.float32) if a.dtype == np.float16 else a

# Sun direction in view space (x right, y up, z toward the viewer). Chosen so
# the day/night line crosses the limb just left of the figure, like the cover:
# night with city lights on the left, day on the right.
SUN = np.array([0.9975, 0.0634, 0.0205], np.float32)
SUN /= np.linalg.norm(SUN)

# Atmosphere glow above the rim, measured on the cover (cover px -> RGB).
GLOW_E = np.array([0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 90, 110, 140], np.float32)
GLOW_RGB = np.array([
    [0.70, 0.86, 0.99], [0.27, 0.57, 0.92], [0.15, 0.37, 0.69], [0.09, 0.27, 0.51],
    [0.06, 0.20, 0.39], [0.042, 0.151, 0.294], [0.025, 0.115, 0.231], [0.015, 0.09, 0.186],
    [0.007, 0.065, 0.135], [0.003, 0.05, 0.108], [0.001, 0.04, 0.088], [0, 0.031, 0.072],
    [0, 0.022, 0.062], [0, 0.018, 0.046], [0, 0.010, 0.025], [0, 0.0, 0.006], [0, 0, 0.0054]], np.float32)


def glow_profile(e_out):
    """RGB glow at signed distance e (output px) above the rim (sky removed)."""
    ec = e_out / SC
    out = np.stack([np.interp(ec, GLOW_E, GLOW_RGB[:, c]) for c in range(3)], -1)
    out = np.clip(out - np.array([0, 0, 0.0054], np.float32), 0, None)
    inside = np.clip(1 + ec / 7.0, 0, 1) ** 1.5      # thin falloff onto the disc
    return np.where((ec < 0)[..., None], GLOW_RGB[0] * inside[..., None], out).astype(np.float32)


def limb_light(xx, yy):
    """Sun-facing factor of the nearest limb point (2D)."""
    dx, dy = xx - ECX, ECY - yy
    d = np.maximum(np.hypot(dx, dy), 1e-3)
    return (dx * SUN[0] + dy * SUN[1]) / d
