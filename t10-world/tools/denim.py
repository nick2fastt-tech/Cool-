"""Repaints the avatar's jeans: the fine weave of the original turns into stripes on small screens,
so it becomes soft worn denim (threads, faded thighs and knees, creases). usage: denim.py <old jeans.webp> <new jeans.webp>"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, label, find_objects, binary_opening, binary_dilation

src, out = sys.argv[1:3]
a = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
H, W, _ = a.shape
rng = np.random.default_rng(10)
lum = a.mean(2)
soft = np.stack([G(a[..., i], 1.6) for i in range(3)], 2)
cloth = binary_opening((soft.mean(2) < .30) & (soft.max(2) - soft.min(2) < .12), iterations=2)
gold = cloth & ((a[..., 0] - a[..., 2] > .10) | (lum > .40))
gold = binary_dilation(gold, iterations=1) & (lum > .22)
plain = cloth & ~gold

# colour of the cloth without the weave (only cloth takes part, so nothing bleeds in from outside)
w = G(plain.astype(np.float32), 5) + 1e-4
base = np.stack([G(a[..., i] * plain, 5) / w for i in range(3)], 2)

def noise(sy, sx):
    n = G(rng.standard_normal((H, W)).astype(np.float32), (sy, sx))
    return n / n.std()

threads = noise(16, .75) * .055 + noise(.8, .8) * .055 + noise(5, 1.3) * .035
cloud = noise(38, 30) * .07 + noise(11, 9) * .035
crease = np.clip(noise(3.2, 30), -1.6, 1.6) * .07
fade = np.zeros((H, W), np.float32)
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
lab, n = label(cloth)
for i, s in enumerate(find_objects(lab)):
    h, ww = s[0].stop - s[0].start, s[1].stop - s[1].start
    if h < 500:
        continue
    # two legs drawn side by side are worn separately
    x0, x1 = s[1].start, s[1].stop
    for l, r1 in ([(x0, (x0 + x1) // 2), ((x0 + x1) // 2, x1)] if ww > 330 else [(x0, x1)]):
        q = (s[0], slice(l, r1))
        m = lab[q] == i + 1
        y = (Y[q] - s[0].start) / h
        cx = (X[q] * m).sum(1, keepdims=True) / np.maximum(m.sum(1, keepdims=True), 1)
        hw = np.maximum(m.sum(1, keepdims=True), 1) / 2
        r = (X[q] - cx) / hw
        along = np.exp(-((y - .36) / .14) ** 2) * .8 + np.exp(-((y - .62) / .08) ** 2) * .5 + np.exp(-((y - .92) / .07) ** 2) * .15
        fade[q] += m * np.exp(-(r / .42) ** 2) * along
fade = G(fade, 6) * (1 + np.clip(noise(9, 5), -1.5, 1.5) * .16)
k = 1.18 * (1 + threads + cloud + crease * (.45 + np.clip(fade, 0, 1))) + fade * .95
tint = base * k[..., None] + (fade * np.clip(1 + threads * 2.4, .6, 1.5))[..., None] * np.array([.030, .038, .052], np.float32)
b = np.where(plain[..., None], tint, a)
# seams sit in a slightly darker, rubbed edge
edge = G(gold.astype(np.float32), 3.2)
b = np.where(plain[..., None], b * (1 - .55 * np.clip(edge * 2.2, 0, .55))[..., None], b)
Image.fromarray((np.clip(b, 0, 1) * 255 + .5).astype(np.uint8)).save(out, quality=88, method=6)
print('ok', n)
