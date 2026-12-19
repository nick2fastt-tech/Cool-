"""Build the Earth textures and the static screen maps.

The camera looks down on the North Pole, so the visible cap under the figure
is the band 0-37N seen edge-on near the equator. Rotation about the pole is a
rotation of that band around the disc centre: the ground under his feet moves
left while he walks right, which is also the true direction the Earth spins.

Textures are resampled into a "polar" grid: row k is the ring k pixels inside
the limb, column j is longitude. Each texel is the area average of the source
over that ring, so nothing shimmers near the horizon where latitude is squeezed.
"""
import numpy as np
import cv2
from PIL import Image
from common import *

Image.MAX_IMAGE_PIXELS = None

# ---------------------------------------------------------------- polar grid
D_MIN = ECY - OUT_H                        # closest visible distance to the centre
K = int(np.ceil(RP - D_MIN)) + 6           # rings from the limb inward
WT = int(round(2 * np.pi * RP / 4)) * 4    # texels around (1 per px at the limb)
print('polar grid', K, 'x', WT)
ring_out = RP - np.arange(K, dtype=np.float64)       # outer radius of ring k
ring_in = np.maximum(ring_out - 1, 0)
lat_a = np.degrees(np.arccos(np.clip(ring_out / RP, -1, 1)))
lat_b = np.degrees(np.arccos(np.clip(ring_in / RP, -1, 1)))
LAT_MAX = float(lat_b[-1]) + 0.5
print('latitude range 0 ..', LAT_MAX)


def polar(path, kind):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    ppd = h / 180.0
    r0 = int(np.floor((90 - LAT_MAX - 1) * ppd))
    r1 = int(np.ceil(90 * ppd)) + 1
    band = np.asarray(im.crop((0, r0, w, r1)))
    del im
    interp = cv2.INTER_AREA if w > WT else cv2.INTER_CUBIC
    band = cv2.resize(band, (WT, band.shape[0]), interpolation=interp).astype(np.float32) / 255
    if kind == 'gray':
        band = band.mean(2, keepdims=True)
    # cumulative sum along rows for exact area averages between fractional rows
    cs = np.concatenate([np.zeros((1,) + band.shape[1:], np.float64), np.cumsum(band, 0, dtype=np.float64)], 0)

    def C(x):
        i = np.clip(np.floor(x).astype(int), 0, band.shape[0] - 1)
        f = (x - i)[:, None, None]
        return cs[i] + f * band[i]
    ra = (90 - lat_a) * ppd - r0           # source rows (fractional) for each ring
    rb = (90 - lat_b) * ppd - r0
    lo, hi = np.minimum(ra, rb), np.maximum(ra, rb)
    hi = np.maximum(hi, lo + 1e-3)
    out = (C(hi) - C(lo)) / (hi - lo)[:, None, None]
    return out.astype(np.float32)


day = polar(os.path.join(DL, 'bmng_jul.jpg'), 'rgb')
night = polar(os.path.join(DL, 'blackmarble.jpg'), 'rgb')
cloud = polar(os.path.join(DL, 'clouds8k.jpg'), 'gray')
spec = polar(os.path.join(DL, 'spec8k.tif'), 'gray')
print('textures', day.shape, night.shape, cloud.shape, spec.shape)

# city lights: Black Marble minus its smooth moonlit land base (desert etc.)
nl = night @ LUM
k15 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))
base = cv2.GaussianBlur(cv2.morphologyEx(nl, cv2.MORPH_OPEN, k15), (0, 0), 3)
lights = np.clip(nl - base - 0.025, 0, None) + np.clip(base - 0.22, 0, None)
lights = np.clip(lights / 0.6, 0, 1) ** 1.1
glow = cv2.GaussianBlur(lights, (0, 0), 4) * 1.5
aux = np.stack([lights, cloud[..., 0], spec[..., 0], glow], -1).astype(np.float32)

np.save(cache('tex_day.npy'), day.astype(np.float16))
np.save(cache('tex_aux.npy'), aux.astype(np.float16))

# ---------------------------------------------------------------- screen maps
y_top = int(np.floor(ECY - ER - 4))
xs = np.arange(OUT_W, dtype=np.float32) + 0.5
ys = np.arange(y_top, OUT_H, dtype=np.float32) + 0.5
dx = np.broadcast_to(xs[None, :] - ECX, (len(ys), len(xs)))
dy = np.broadcast_to(ECY - ys[:, None], (len(ys), len(xs)))
d = np.hypot(dx, dy)
inside_cols = np.where((d < ER + 1).any(0))[0]
x_a, x_b = int(inside_cols.min()), int(inside_cols.max()) + 1
dx, dy, d = dx[:, x_a:x_b], dy[:, x_a:x_b], d[:, x_a:x_b]
print('earth box x', x_a, x_b, 'y', y_top, OUT_H)

alpha_up = np.degrees(np.arctan2(dy, dx))                  # 90 at the top of the disc
map_x0 = (alpha_up / 360.0 * WT).astype(np.float32)        # + longitude offset per frame
map_y = np.clip(RP - d - 0.5, 0, K - 1.001).astype(np.float32)
r = np.clip(d / RP, 0, 1)
z = np.sqrt(np.clip(1 - r * r, 0, 1))
n = np.stack([dx / RP, dy / RP, z], -1)
L = n @ SUN                                                # sun facing
E = d - ER                                                 # signed dist from the rim

np.savez(cache('earth_geom.npz'), map_x0=map_x0, map_y=map_y, L=L.astype(np.float32), z=z.astype(np.float32),
         E=E.astype(np.float32), box=np.array([y_top, OUT_H, x_a, x_b]), wt=WT, k=K)
print('saved')
