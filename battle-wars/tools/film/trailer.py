"""The picture of the trailer, cut from the finished 2K scenes. trailer.py [--missing] [--sheet out.jpg t1,t2,…] [--out file.mp4]"""
import sys, os, subprocess, json
import numpy as np
from PIL import Image
TWO = os.environ.get('MOVIE') == '2'  # the trailer of movie 2 has its own list of pictures and its own folder
if TWO: from trailer2_edl import *
else: from trailer_edl import *
TR = 'trailer2' if TWO else 'trailer'
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')); B_ = R + '/build/film'; W, H, FPS = 2560, 1440, 24
arg = lambda k, d=None: sys.argv[sys.argv.index('--' + k) + 1] if '--' + k in sys.argv else d
fr = lambda t: int(round(t * FPS)); SP = [(fr(a), fr(b), s, fr(q), o) for a, b, s, q, o in spans()]
def piece(s, k): return f'{B_}/out/{s}/{k // 240 * 240:06d}.mkv'
def missing(): return sorted({(s, k // 240 * 240) for a, b, s, q, o in SP if s not in (None, 'card') for k in (q, q + b - a - 1) if not os.path.exists(piece(s, k))})
def frames(s, k, n):  # n pictures from picture k on, as raw yuv420p
    while n > 0:
        a = k // 240 * 240; m = min(n, a + 240 - k); p = subprocess.run(['ffmpeg', '-loglevel', 'error', '-ss', f'{(k - a) / FPS:.4f}', '-i', piece(s, k), '-frames:v', str(m), '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-'], capture_output=True).stdout; q = np.frombuffer(p, np.uint8).reshape(-1, W * H * 3 // 2); assert len(q) == m, (s, k, m, len(q)); yield from q; k += m; n -= m
def planes(q): return [q[:W * H].reshape(H, W), q[W * H:W * H * 5 // 4].reshape(H // 2, W // 2), q[W * H * 5 // 4:].reshape(H // 2, W // 2)]
def move(P, z, dx, dy):  # zoom about the middle and shift, smooth between pixels
    if abs(z - 1) < 1e-5 and abs(dx) + abs(dy) < 0.02: return P
    o = []
    for i, p in enumerate(P): h, w = p.shape; f = 1 if i == 0 else .5; o.append(np.asarray(Image.fromarray(p).transform((w, h), Image.AFFINE, (1 / z, 0, w / 2 - w / 2 / z + dx * f, 0, 1 / z, h / 2 - h / 2 / z + dy * f), Image.BICUBIC)))
    return o
CARD = None
def card(t):
    global CARD
    if CARD is None: im = np.asarray(Image.open(f'{B_}/trailer/soon.png').convert('RGB'), np.float32); rng = np.random.default_rng(4); CARD = (im, rng.random((260, 4)))
    im, r = CARD; x = min(1, t / .35); a = im * (x * x * (3 - 2 * x)); y = np.zeros((H, W), np.float32)
    for q in r:
        s = 1.2 + 3.2 * q[2]; cy = (q[1] * (H + 80) + t * (60 + 130 * q[2])) % (H + 80) - 40; cx = (q[0] * W + 26 * np.sin(t * (.6 + q[3]) + q[3] * 9)) % W; r0 = int(s * 3); X, Y = int(cx), int(cy); y0, y1, x0, x1 = max(0, Y - r0), min(H, Y + r0 + 1), max(0, X - r0), min(W, X + r0 + 1)
        if y1 > y0 and x1 > x0: yy, xx = np.mgrid[y0:y1, x0:x1]; y[y0:y1, x0:x1] += (60 + 130 * q[3]) * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (s * s))
    a = np.clip(a + (y * min(1, t / .5))[..., None] * np.array([.86, .93, 1.0], np.float32), 0, 255); r_, g_, b_ = a[..., 0], a[..., 1], a[..., 2]; Yp = 16 + (.2126 * r_ + .7152 * g_ + .0722 * b_) * 219 / 255; U = 128 + (-.1146 * r_ - .3854 * g_ + .5 * b_) * 224 / 255; V = 128 + (.5 * r_ - .4542 * g_ - .0458 * b_) * 224 / 255; d = lambda c: c.reshape(H // 2, 2, W // 2, 2).mean((1, 3))
    return [np.clip(c + .5, 0, 255).astype(np.uint8) for c in (Yp, d(U), d(V))]
def look(P, n, a, b, o):  # flashes, shaking, zoom and fades of one picture
    t = (n - a) / FPS; L = (b - a) / FPS; z0, z1 = o.get('z', (1, 1)); e = 1 - (1 - min(1, t / max(L, .01))) ** 2; z = z0 + (z1 - z0) * e; fl = o.get('fl', 0) * np.exp(-t / .11); sh = o.get('sh', 0) * np.exp(-t / .22); T = n / FPS
    for h, (f, s) in POP.items():
        if a <= fr(h) <= n < b: x = (n - fr(h)) / FPS; fl += f * np.exp(-x / .12); sh += s * np.exp(-x / .25); z *= 1 + .035 * np.exp(-x / .3)
    dx, dy = sh * np.sin(n * 2.39 + 1), sh * np.sin(n * 3.71 + 2); z = max(z, 1 + 2.2 * max(abs(dx) / W, abs(dy) / H)); P = move(P, z, dx, dy); g = 1.0
    if o.get('fi'): g *= min(1, t / o['fi'])
    if o.get('fo'): g *= min(1, max(0, L - 1 / FPS - t) / o['fo'])
    if fl > .004 or g < .999: y, u, v = (p.astype(np.float32) for p in P); y = 16 + (y - 16) * g; u = (u - 128) * g; v = (v - 128) * g; k = min(1, fl); y += (232 - y) * k; u *= 1 - k; v *= 1 - k; P = [np.clip(q + .5, 0, 255).astype(np.uint8) for q in (y, u + 128, v + 128)]
    return P
BLACK = [np.full((H, W), 16, np.uint8), np.full((H // 2, W // 2), 128, np.uint8), np.full((H // 2, W // 2), 128, np.uint8)]
def one(n):
    a, b, s, q, o = next(x for x in SP if x[0] <= n < x[1])
    if s is None: return BLACK
    return card((n - a) / FPS) if s == 'card' else look(planes(next(frames(s, q + n - a, 1))), n, a, b, o)
def rgb(P): y, u, v = P; im = np.stack([y.astype(np.float32) - 16] + [np.repeat(np.repeat(c, 2, 0), 2, 1).astype(np.float32) - 128 for c in (u, v)], -1); return Image.fromarray(np.clip(np.stack([1.1644 * im[..., 0] + 1.7927 * im[..., 2], 1.1644 * im[..., 0] - .2132 * im[..., 1] - .5329 * im[..., 2], 1.1644 * im[..., 0] + 2.1124 * im[..., 1]], -1), 0, 255).astype(np.uint8))
if __name__ == '__main__':
    ms = missing(); print('still to draw:', ms or 'nothing')
    if '--missing' in sys.argv: sys.exit()
    if '--sheet' in sys.argv:
        from PIL import ImageDraw
        i = sys.argv.index('--sheet'); T = [float(x) for x in sys.argv[i + 2].split(',')]; C = int(arg('cols', 6)); w = int(arg('sw', 400)); h = w * 9 // 16; out = Image.new('RGB', (C * w, -(-len(T) // C) * h))
        for j, t in enumerate(T):
            try: im = rgb(one(fr(t))).resize((w, h), Image.LANCZOS)
            except Exception as e: im = Image.new('RGB', (w, h), (70, 0, 70))
            ImageDraw.Draw(im).text((5, 4), f'{t:.2f}', fill=(255, 255, 0)); out.paste(im, (j % C * w, j // C * h))
        out.save(sys.argv[i + 1], quality=88); sys.exit()
    if ms: sys.exit('some scenes are not drawn yet')
    dst = arg('out', B_ + f'/{TR}/picture.mp4'); p = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-c:v', 'libx264', '-preset', arg('preset', 'medium'), '-crf', arg('crf', '16'), '-profile:v', 'high', '-g', '48', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', dst], stdin=subprocess.PIPE)
    for a, b, s, q, o in SP:
        src = frames(s, q, b - a) if s not in (None, 'card') else None
        for n in range(a, b): P = BLACK if s is None else card((n - a) / FPS) if s == 'card' else look(planes(next(src)), n, a, b, o); p.stdin.write(b''.join(c.tobytes() for c in P))
    p.stdin.close(); print(dst, p.wait(), SP[-1][1], 'pictures')
