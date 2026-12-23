"""Packs surface photos (Poly Haven / ambientCG, CC0) and makes the ones that must be drawn.  usage: build_textures.py <tex folder> <acg folder> <out folder>"""
import sys, glob, math, os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
from concurrent.futures import ThreadPoolExecutor
TEX, ACG, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True); EX = ThreadPoolExecutor(4); rs = np.random.default_rng(5)
def op(p, s): return Image.open(p).convert('RGB').resize((s, s), Image.LANCZOS)
def nr(n, r, s):                                         # normal.xy + roughness in one picture
    a = np.asarray(op(n, s)).copy(); a[..., 2] = np.asarray(op(r, s))[..., 1 if 'arm' in r else 0]; return Image.fromarray(a)
def files(i): f = f'{TEX}/{i}/'; r = f + 'arm.jpg'; return f + 'Diffuse.jpg', f + 'nor_gl.jpg', r if os.path.exists(r) else f + 'Rough.jpg'
def save(im, n, q=80): EX.submit(im.save, f'{OUT}/{n}.webp', quality=q, method=5)
def height_normal(h, k): gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * k; n = np.dstack([-gx, -gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return n * .5 + .5
def noise(s, k, seed=0):
    r = np.random.default_rng(seed); o = np.zeros((s, s)); w = 1.
    for i in range(5): a = r.random((k, k)).astype(np.float32); im = Image.fromarray(np.tile(a, (3, 3))).resize((s * 3, s * 3), Image.BICUBIC); o += np.asarray(im)[s:2 * s, s:2 * s] * w; w *= .5; k *= 2
    return (o - o.min()) / (o.max() - o.min())
G = dict(road='asphalt_02', road2='asphalt_04', walk='granular_concrete', roof='tarred_gravel', slate='roof_slates_03', shingle='grey_roof_01', bark='bark_brown_02', wood='wood_planks_grey', planks='weathered_planks', mud='brown_mud_leaves_01', lawn='leafy_grass')
for n, i in G.items():
    d, nn, r = files(i); s = 1024 if n in ('road', 'walk', 'lawn', 'bark') else 512; save(op(d, s), 'g_' + n, 80); save(nr(nn, r, s), 'g_' + n + '_n', 82)
a = glob.glob(f'{ACG}/Grass004/*_Color.jpg')[0]; save(op(a, 1024), 'g_grass', 80); save(nr(a.replace('_Color', '_NormalGL'), a.replace('_Color', '_Roughness'), 1024), 'g_grass_n', 82)
# wall layers, 512 px each ---------------------------------------------------------------
S = 512; W = ['red_brick_03', 'red_bricks_04', 'yellow_brick', 'painted_worn_brick', 'SIDING', 'white_stucco', 'stone_wall_04', 'concrete_block_wall', 'concrete_floor_worn_001', 'SHINGLE', 'brick_wall_003', 'ASHLAR']
def drawn(k):
    y, x = np.mgrid[0:S, 0:S].astype(float); dirt = noise(S, 5, 3)
    if k == 'SIDING': b = 32; t = (y % b) / b; h = t * 6.0; h[t > .94] = 0; row = (y // b).astype(int); j = np.zeros((S, S)); 
    if k == 'SIDING':
        for r in range(16):
            for c in rs.integers(0, S, 1): j[r * b:(r + 1) * b - 2, c] = 1
        c = 232 - 60 * (t > .95) - 24 * (t < .06) - 26 * j + (dirt - .5) * 26 + rs.normal(0, 2.2, (S, S)); col = np.dstack([c, c, c * .992]); ro = .55 + .1 * dirt
    elif k == 'SHINGLE':
        b = 64; row = (y // b).astype(int); xx = x + (row % 2) * 26 + 0; wd = 51.2; cl = np.floor(xx / wd); rnd = np.modf(np.sin(cl * 12.9 + row * 78.2) * 43758.5)[0]; rnd = np.abs(rnd); t = (y % b) / b; gap = np.abs((xx / wd) % 1 - .5) > .475; h = t * 5 + rnd * 1.2; h[t > .95] = 0; h[gap] = 0; g = noise(S, 9, 8); c = 205 + 34 * rnd - 70 * gap - 50 * (t > .95) + (g - .5) * 40; col = np.dstack([c, c, c * .985]); ro = .8 + 0 * g
    else:
        bh, bw = 128, 256; row = (y // bh).astype(int); xx = (x + (row % 2) * 128) % S; cl = np.floor(xx / bw); rnd = np.abs(np.modf(np.sin(cl * 91.7 + row * 47.3 + 3) * 43758.5)[0]); e = np.minimum(np.minimum(xx % bw, bw - xx % bw), np.minimum(y % bh, bh - y % bh)); j = e < 3; g = noise(S, 7, 11); h = np.clip(e, 0, 7) * .5 + g * 1.2; c = 206 + 22 * (rnd - .5) - 60 * j + (g - .5) * 44 + rs.normal(0, 4, (S, S)); col = np.dstack([c, c * .975, c * .92]); ro = .82 + 0 * g
    n = height_normal(h, .22); return Image.fromarray(col.clip(0, 255).astype(np.uint8)), Image.fromarray((np.dstack([n[..., 0], n[..., 1], ro]) * 255).clip(0, 255).astype(np.uint8))
for i, w in enumerate(W):
    if w.isupper(): c, n = drawn(w)
    else: d, nn, r = files(w); c, n = op(d, S), nr(nn, r, S)
    if w == 'painted_worn_brick': a = np.asarray(c).astype(float) @ [.3, .59, .11]; a = np.clip(a / a.mean() * 205, 0, 255); c = Image.fromarray(np.dstack([a] * 3).astype(np.uint8))
    save(c, f'w{i}', 82); save(n, f'w{i}_n', 84); print(i, w, np.asarray(c).reshape(-1, 3).mean(0).round())
EX.shutdown(); print(sum(os.path.getsize(f) for f in glob.glob(OUT + '/*.webp')) // 1024, 'KB')
