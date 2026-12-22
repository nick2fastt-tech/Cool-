"""Outdoor textures: sky + light probe from a CC0 HDRI, CC0 ground scans resized, and an original painted leaf card.
usage: python outdoor.py <dir with downloaded CC0 textures> <out dir>"""
import sys, math, random, numpy as np
from PIL import Image, ImageDraw, ImageFilter
src, out = sys.argv[1:3]
def hdr(p):
    f = open(p, 'rb').read(); i = f.index(b'\n\n') + 2; j = f.index(b'\n', i); d = f[i:j].split(); h, w = int(d[1]), int(d[3]); b = np.frombuffer(f, 'u1', offset=j + 1); o = 0; img = np.zeros((h, w, 4), 'u1')
    for y in range(h):
        o += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(b[o]); o += 1
                if n > 128: img[y, x:x + n - 128, c] = b[o]; o += 1; x += n - 128
                else: img[y, x:x + n, c] = b[o:o + n]; o += n; x += n
    return img[..., :3].astype('f4') * np.exp2(img[..., 3:].astype('f4') - 136)
a = hdr(f'{src}/kloofendal_48d_partly_cloudy_puresky_2k.hdr'); h, w = a.shape[:2]; k = np.unravel_index(a.sum(-1).argmax(), a.shape[:2]); el = 90 - (k[0] + .5) / h * 180; az = (k[1] + .5) / w * 360 - 180; print('sun elevation', round(el, 1), 'azimuth', round(az, 1), 'peak', a.max(), 'mean', a.mean((0, 1)))
s = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055)
Image.fromarray((np.clip(s(a / 2.2), 0, 1) * 255).astype('u1')).crop((0, 0, w, int(h * .56))).save(f'{out}/sky.webp', quality=90, method=6)
e = np.minimum(a, 12).reshape(h // 16, 16, w // 16, 16, 3).mean((1, 3)); g = np.array([.115, .15, .055]); e[e.shape[0] // 2 + 1:] = g   # grass bounce below the horizon
np.concatenate([e, np.ones_like(e[..., :1])], -1).astype('<f2').tofile(f'{out}/sky_env.bin'); print('env', e.shape)
for n, q in (('leafy_grass_diff_1k', 82), ('leafy_grass_nor_gl_1k', 80), ('clean_asphalt_diff_1k', 78), ('bark_brown_02_diff_1k', 76)): Image.open(f'{src}/{n}.jpg').convert('RGB').resize((1024, 1024) if 'grass' in n else (512, 512), Image.LANCZOS).save(f'{out}/{n[:-3].replace("leafy_", "").replace("clean_", "").replace("_brown_02", "").replace("_nor_gl", "_nor").replace("_diff", "")}.webp', quality=q, method=6)
random.seed(5); S = 1024; im = Image.new('RGBA', (S, S)); 
def leaf(d, x, y, a, L, col):
    ca, sa = math.cos(a), math.sin(a); W = L * .30; pts = []
    for i in range(13): t = i / 12; pts.append((t * L, math.sin(math.pi * t ** .8) * W * (1 - .25 * t)))
    pl = pts + [(p, -q) for p, q in pts[::-1]]; R = lambda p: (x + p[0] * ca - p[1] * sa, y + p[0] * sa + p[1] * ca); d.polygon([R(p) for p in pl], fill=(*col, 255)); hi = tuple(min(255, int(c * 1.22 + 6)) for c in col); d.polygon([R(p) for p in pts + [(L, 0), (0, 0)]], fill=(*hi, 255)); d.line([R((0, 0)), R((L, 0))], fill=(*[int(c * 1.35) for c in col], 255), width=2)
d = ImageDraw.Draw(im); twigs = []
for k in range(17):
    a = random.uniform(0, 2 * math.pi); r = random.uniform(.15, .43) * S; x0, y0 = S / 2, S / 2; x1, y1 = x0 + math.cos(a) * r, y0 + math.sin(a) * r; d.line([(x0, y0), (x1, y1)], fill=(62, 50, 36, 255), width=5); twigs.append((x0, y0, x1, y1, a))
leaves = [(t, random.uniform(.15, 1.05), random.choice((-1, 1)), random.random()) for t in twigs for _ in range(26)]
for (x0, y0, x1, y1, a), t, sd, sh in sorted(leaves, key=lambda l: l[3]):
    c = .45 + .62 * sh; g = (int((52 + random.uniform(-8, 14)) * c), int((82 + random.uniform(-10, 12)) * c), int((26 + random.uniform(-6, 6)) * c)); leaf(d, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, a + sd * random.uniform(.5, 1.3), random.uniform(52, 92), g)
im = im.resize((512, 512), Image.LANCZOS); a = np.asarray(im).astype(float); m = a[..., 3:] / 255; bg = (a[..., :3] * m).sum((0, 1)) / m.sum(); a[..., :3] = np.where(m > .02, a[..., :3] / np.maximum(m, .02) * m + a[..., :3] * (1 - m), bg); a[..., :3] = a[..., :3] * m + bg * (1 - m); Image.fromarray(np.clip(a, 0, 255).astype('u1'), 'RGBA').save(f'{out}/leaves.webp', quality=86, method=6)
