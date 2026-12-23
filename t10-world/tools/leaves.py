# Paints the two leafy twigs all broad-leaf trees are made of: leaf by leaf, back to front, each layer shading the one behind it.
# usage: leaves.py <folder with ambientCG LeafSet010> <out.webp>
import sys, math, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
ACG, OUT = sys.argv[1], sys.argv[2]; S = 1536; rs = np.random.default_rng(8)
def scanned(f, g):
    c = Image.open(glob.glob(f'{ACG}/{f}/*_Color.jpg')[0]).convert('RGB'); a = Image.open(glob.glob(f'{ACG}/{f}/*_Opacity.jpg')[0]).convert('L'); c.putalpha(a.filter(ImageFilter.MinFilter(3))); w, h = c.width / g[0], c.height / g[1]; out = []
    for i in range(g[0]):
        for j in range(g[1]):
            q = c.crop((int(i * w), int(j * h), int((i + 1) * w), int((j + 1) * h))); q = q.resize((300, int(300 * q.height / q.width)), Image.LANCZOS); a = np.asarray(q).astype(np.float32); l = a[..., :3].mean(-1, keepdims=True); m = a[..., 3] > 128; a[..., :3] = np.array([74, 112, 40]) * (.42 + .58 * l / max(1, l[m].mean())); x = np.linspace(-1, 1, a.shape[1])[None, :, None]; a[..., :3] *= 1 + .10 * np.tanh(x * 6); out.append(a)
    return out
def painted(n):                                               # pointed leaves with a saw edge, a middle rib and side ribs
    out = []
    for k in range(n):
        H, W = 340, 220; t, x = np.mgrid[0:H, 0:W].astype(np.float32); t = 1 - (t + .5) / H; x = (x + .5 - W / 2) / H; bend = rs.uniform(-.05, .05); x = x - bend * np.sin(t * math.pi); w = rs.uniform(.25, .31) * np.clip((t - .10) / .9, 0, 1) ** .52 * np.clip(1 - t, 0, 1) ** .80 * 1.78; saw = 1 - .085 * ((t * 19 + np.abs(x) * 6) % 1); inside = np.abs(x) < w * saw; stem = (t < .13) & (np.abs(x) < .008); d = np.abs(x); c = np.ones((H, W), np.float32)
        c *= 1 + .11 * np.tanh(x * 60); v = ((t - d * 1.05) * 8.5 + rs.uniform(0, 1)) % 1; c *= 1 + .07 * np.sin(v * math.tau); c += .26 * np.exp(-((v - .5) / .07) ** 2) * (d > .008) * np.clip(1.2 - d * 5, 0, 1); c += .45 * np.exp(-(d / .0055) ** 2); c *= .90 + .20 * np.clip(d / np.maximum(w, .01), 0, 1); a = np.zeros((H, W, 4), np.float32); a[..., :3] = np.array([72, 108, 42]) * c[..., None]; a[stem & ~inside, :3] = [96, 104, 52]; a[..., 3] = (inside | stem) * 255; out.append(a)
    return out
def twig(kind, z, n_side, spread):
    """one branch: a stem, side twigs left and right in turn, leaves along each"""
    C = np.array([S / 2, S * .995]); top = np.array([S / 2 + rs.normal(0, S * .02), S * .09]); segs, leaves = [], []; main = [C + (top - C) * q + [math.sin(q * 5) * S * .016, 0] for q in np.linspace(0, 1, 14)]; segs.append((main, 9))
    def at(L, q): i = min(len(L) - 2, int(q * (len(L) - 1))); f = q * (len(L) - 1) - i; return L[i] * (1 - f) + L[i + 1] * f
    for k in range(n_side):
        q = .05 + .90 * k / n_side; s = 1 if k % 2 else -1; o = at(main, q); a = s * (1.08 - .42 * q) + rs.normal(0, .10); L = S * spread * (math.sin(math.pi * min(1, q * .86 + .17)) ** .8) * rs.uniform(.80, 1.12); pts = [o + np.array([math.sin(a + s * .32 * u), -math.cos(a + s * .32 * u)]) * L * u for u in np.linspace(0, 1, 8)]; segs.append((pts, 5)); m = max(6, int(L / z * 5.6))
        for j in range(m):
            u = .16 + .86 * j / m; p = at(pts, min(1, u)); side = 1 if j % 2 else -1; b = a + s * .32 * u + side * rs.uniform(.35, 1.05); r = z * rs.uniform(.05, .42); leaves.append((p + np.array([math.sin(b), -math.cos(b)]) * r + rs.normal(0, z * .20, 2), b, rs.random() * .72 + .28 * u))
        leaves.append((pts[-1], a + s * .3, .8))
    for j in range(26): p = at(main, .07 + .93 * j / 26); b = (1 if j % 2 else -1) * rs.uniform(.3, 1.2) * (1 - j / 28); leaves.append((p + rs.normal(0, z * .22, 2), b, rs.random()))
    im = np.zeros((S, S, 4), np.float32); im[..., :3] = [42, 64, 24]; base = Image.new('RGBA', (S, S), (42, 64, 24, 0)); d = ImageDraw.Draw(base)
    for pts, w in segs: d.line([tuple(p) for p in pts], fill=(66, 62, 38, 255), width=w, joint='curve')
    im = np.asarray(base).astype(np.float32).copy(); leaves.sort(key=lambda l: l[2]); layers = 9; N = len(leaves)
    for q in range(layers):
        lay = np.zeros((S, S, 4), np.float32); part = leaves[N * q // layers:N * (q + 1) // layers]; dep = (q + .5) / layers
        for p, ang, _ in part:
            f = kind[rs.integers(len(kind))]; h = z * rs.uniform(.78, 1.14); fx, fy = rs.uniform(.55, 1.), rs.uniform(.72, 1.); g = Image.fromarray(f.clip(0, 255).astype(np.uint8), 'RGBA').resize((max(4, int(h * f.shape[1] / f.shape[0] * fx)), max(4, int(h * fy))), Image.LANCZOS); g = g.rotate(-math.degrees(ang + rs.normal(0, .22)), expand=True, resample=Image.BICUBIC); a = np.asarray(g).astype(np.float32); x0, y0 = int(p[0] - a.shape[1] / 2), int(p[1] - a.shape[0] / 2)
            if x0 < 3 or y0 < 3 or x0 + a.shape[1] > S - 3 or y0 + a.shape[0] > S - 3: continue
            lum = rs.uniform(.80, 1.16) * (.62 + .5 * dep) * (.8 + .2 * fx * fy); hue = rs.normal(0, 1); col = np.array([1 + .055 * hue + .06 * (dep - .5), 1., 1 - .05 * hue]); al = a[..., 3:] / 255; dst = lay[y0:y0 + a.shape[0], x0:x0 + a.shape[1]]
            sh = np.asarray(Image.fromarray((a[..., 3]).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7))).astype(np.float32)[..., None] / 255 * .42; dst[..., :3] *= 1 - sh * (dst[..., 3:] > 0); dst[..., :3] = dst[..., :3] * (1 - al) + a[..., :3] * lum * col * al; dst[..., 3:] = np.maximum(dst[..., 3:], a[..., 3:])
        s = Image.fromarray(lay[..., 3].astype(np.uint8)).filter(ImageFilter.GaussianBlur(13)); s = np.roll(np.asarray(s).astype(np.float32), (9, 5), (0, 1))[..., None] / 255; im[..., :3] *= 1 - .50 * s; al = lay[..., 3:] / 255; im[..., :3] = im[..., :3] * (1 - al) + lay[..., :3] * al; im[..., 3:] = np.maximum(im[..., 3:], lay[..., 3:])
    return im
def bleed(a):                                                 # leaf colour runs on into the empty parts so edges never go dark
    al = a[..., 3:] / 255; out, w = a[..., :3] * al, al.copy(); acc = np.where(w > .02, a[..., :3], 0)
    for k in (3, 8, 20, 60, 200):
        b = np.dstack([gaussian_filter(out[..., c], k) for c in range(3)]); bw = gaussian_filter(al[..., 0], k)[..., None]; m = (w < .02) & (bw > .004); acc = np.where(m, b / np.maximum(bw, 1e-4), acc); w = np.where(m, 1, w)
    a = a.copy(); a[..., :3] = np.where(al > .5, a[..., :3], np.where(w > .02, acc, [44, 66, 26])); return a
if __name__ == '__main__':
    A = twig(scanned('LeafSet010', (2, 2)), 168, 19, .46); B = twig(painted(8), 150, 21, .45); sheet = np.concatenate([bleed(A), bleed(B)], 1); im = Image.fromarray(sheet.clip(0, 255).astype(np.uint8), 'RGBA').resize((1024, 512), Image.LANCZOS); im.save(OUT, quality=90, method=6, exact=True); print('covered', [(x[..., 3] > 100).mean().round(3) for x in (A, B)], im.size)
