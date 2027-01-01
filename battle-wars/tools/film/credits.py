"""The names at the end: black screen, two songs, everybody dances.  credits.py a|b [--from s --to s] [--check t1,t2,…]
Needs build/film/credits/*.png (credits.mjs), the dancers (render.mjs cred --as cred_solo / cred_row) and stills in build/film/credits/still_<n>.png"""
import sys, os, glob, json, subprocess
import numpy as np
from PIL import Image, ImageFilter
M2 = os.environ.get('MOVIE') == '2'; N_ = '2' if M2 else ''  # MOVIE=2: the names of the second movie
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')); C = f'{ROOT}/build/film/credits{N_}'; W, H, FPS = 2560, 1440, 24
# ---- the clock: both songs run at a steady beat
S1, B1, O1 = 1.0, 0.68178, 0.3639  # start of the song in the credits, seconds a beat, first beat inside the song
S2, B2, O2 = 197.2, 0.62524, 0.1544
DUR = 390.0; END = 389.3
CB, N0 = 16, 0  # beats for one person; movie 2: everybody is already in the picture N0 beats after the first song started
if M2: S1, B1, O1, B2, O2, DUR, END, CB, N0, N2 = 1.0, 60 / 87, 0.17, 60 / 82.01, 0.115, 404.0, 403.3, 12, 260, 300; S2 = S1 + O1 + N2 * B1 - O2  # the second song goes on exactly where the next beat of the first one would be
b1 = lambda n: S1 + O1 + n * B1
b2 = lambda n: S2 + O2 + n * B2
RX = b1(N0) if M2 else S2; rowbeat = lambda t: (t - (S2 + O2)) / B2 + (N2 - N0 if M2 else 0) if not M2 or t >= S2 + O2 else (t - RX) / B1  # beats since everybody came in
CAST = ('aaron flare eric leon greg santa juniper prisma cog bleak fred nina umbra kid' if M2 else 'aaron flare eric leon greg santa juniper blip quozz bleak kid').split(); NS, NR = 131, 140 if M2 else 120
json.dump({'songs': [S1, S2], 'dur': DUR}, open(f'{ROOT}/build/film/credits{N_}.json', 'w'))


def to_yuv(rgb):  # float planes, black is zero everywhere: layers on black can simply be added
    a = np.asarray(rgb, np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]; y = (0.2126 * r + 0.7152 * g + 0.0722 * b); u, v = (b - y) / 1.8556, (r - y) / 1.5748; sub = lambda c: c.reshape(c.shape[0] // 2, 2, c.shape[1] // 2, 2).mean((1, 3)); return y * (219 / 255), sub(u) * (224 / 255), sub(v) * (224 / 255)
_P = {}
def pic(name):
    if name not in _P: _P[name] = to_yuv(Image.open(f'{C}/{name}.png').convert('RGB'))
    return _P[name]
class Loop:  # a dance: 131 or 120 pictures from the renderer
    def __init__(s, folder, i, n, w, h):
        out = []
        for f in sorted(glob.glob(f'{ROOT}/build/film/out/{folder}/[0-9]*.mkv')):
            a = int(os.path.basename(f)[:6])
            if 'part' in f or a >= (i + 1) * n or a + 240 <= i * n: continue
            p = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-'], capture_output=True).stdout; q = np.frombuffer(p, np.uint8).reshape(-1, w * h * 3 // 2); out.append(q[max(0, i * n - a):(i + 1) * n - a])
        s.f = np.concatenate(out); s.w, s.h = w, h; assert len(s.f) == n, (folder, i, len(s.f))
        f = lambda x: x * x * (3 - 2 * x); e = f(np.clip(np.minimum(np.arange(w), w - 1 - np.arange(w)) / 230, 0, 1)); b = f(np.clip((h - 4 - np.arange(h)) / 120, 0, 1)); s.m = (np.outer(b, e) if folder.endswith('_solo') else np.ones((h, w))).astype(np.float32); s.m2 = s.m[::2, ::2]  # the light on the floor ends softly
    def get(s, k):
        q = s.f[k % len(s.f)]; w, h = s.w, s.h; y = q[:w * h].reshape(h, w).astype(np.float32) - 16; u = q[w * h:w * h * 5 // 4].reshape(h // 2, w // 2).astype(np.float32) - 128; v = q[w * h * 5 // 4:].reshape(h // 2, w // 2).astype(np.float32) - 128; return y * s.m, u * s.m2, v * s.m2
class Cache:
    def __init__(s, n): s.n = n; s.d = {}
    def __call__(s, k, make):
        if k not in s.d:
            while len(s.d) >= s.n: s.d.pop(next(iter(s.d)))
            s.d[k] = make()
        return s.d[k]
loops, photos = Cache(2), Cache(3)


class Frame:
    def __init__(s): s.y = np.zeros((H, W), np.float32); s.u = np.zeros((H // 2, W // 2), np.float32); s.v = np.zeros((H // 2, W // 2), np.float32)
    def add(s, q, x, y, g=1.0, mask=None):  # x, y even
        y0, y1, x0, x1 = max(0, y), min(H, y + q[0].shape[0]), max(0, x), min(W, x + q[0].shape[1])
        if g <= 0.002 or y1 <= y0 or x1 <= x0: return
        a = q[0][y0 - y:y1 - y, x0 - x:x1 - x]; m = 1.0 if mask is None else mask[y0:y1, None]; s.y[y0:y1, x0:x1] += a * (g * m); m2 = 1.0 if mask is None else mask[y0:y1:2, None]
        for d, c in ((s.u, q[1]), (s.v, q[2])): d[y0 // 2:y1 // 2, x0 // 2:x1 // 2] += c[(y0 - y) // 2:(y1 - y) // 2, (x0 - x) // 2:(x1 - x) // 2] * (g * m2)
    def bytes(s): return b''.join(np.clip(c + o, 16, hi).round().astype(np.uint8).tobytes() for c, o, hi in ((s.y, 16, 235), (s.u, 128, 240), (s.v, 128, 240)))
ss = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(min(1.0, max(0.0, (x - a) / (b - a))))
win = lambda t, a, b, i=0.35, o=0.35: ss(a, a + i, t) * (1 - ss(b - o, b, t))

# ---- when things happen
T_TITLE = (b1(2), b1(11)); T_BY = (b1(11), b1(19)); C0 = 19; CARD = [(b1(C0 + CB * i), b1(C0 + CB * (i + 1))) for i in range(len(CAST))]; PH0 = CARD[-1][1]; NP = 14 if M2 else 12; PHE = RX - (0.6 if M2 else 1.2); PH = [(PH0 + (PHE - PH0) * i / NP, PH0 + (PHE - PH0) * (i + 1) / NP) for i in range(NP)]
ROLL0 = b1(N0 + 4) if M2 else b2(8); SPEED = 2; EDGE = np.interp(np.arange(H), [0, 60, 700, 830], [0, 1, 1, 0]).astype(np.float32); ROWY = 680
def photo(i):  # white card with a picture and a line of handwriting, already turned a little
    im = Image.open(f'{C}/still_{i}.png').convert('RGB').resize((1600, 900), Image.LANCZOS); cap = Image.open(f'{C}/photo_{i}.png').convert('RGB'); card = Image.new('RGB', (1700, 1150), (251, 248, 240)); card.paste(im, (50, 50)); card.paste(cap, (0, 950)); return card
def photo_frame(i, x):  # x 0…1: slow push in; edges stay smooth because the card is turned in one go with fine sampling
    card = photos(i, lambda: photo(i)); ang = np.deg2rad((-2.6, 2.2, -1.4, 2.8, -2.0, 1.6)[i % 6]); z = 1.02 * (1.0 + 0.045 * x); c, s = np.cos(ang) / z, np.sin(ang) / z; w, h = 2000, 1440; big = Image.new('RGB', (1704, 1154)); big.paste(card, (2, 2)); cx, cy = 852, 577; m = (c, s, cx - c * w / 2 - s * h / 2, -s, c, cy + s * w / 2 - c * h / 2); return to_yuv(big.transform((w, h), Image.AFFINE, m, Image.BICUBIC, fillcolor=(0, 0, 0)))


def frame(k, ver):
    t = k / FPS; f = Frame()
    if T_TITLE[0] - 0.1 < t < T_TITLE[1] + 0.1: f.add(pic('title'), 0, 0, win(t, *T_TITLE, 0.25, 0.4))
    if T_BY[0] - 0.1 < t < T_BY[1] + 0.1: f.add(pic('by'), 0, 0, win(t, *T_BY, 0.3, 0.4))
    for i, (a, b) in enumerate(CARD):
        if a - 0.05 <= t < b + 0.05:
            lp = loops(('s', i), lambda: Loop(f'cred{N_}_solo', i, NS, 1120, 1300)); ph = ((t - (S1 + O1)) / B1 - C0 - CB * i) % 8; n = int(ph / 8 * NS + 0.5) % NS; g = win(t, a, b, 0.22, 0.28); left = i % 2 == 0
            f.add(lp.get(n), 130 if left else W - 1120 - 130, 130, g); q = ss(a + 0.15, a + 0.6, t); f.add(pic('cast_' + CAST[i]), (1200 if left else 120) + int(round((1 - q) * (60 if left else -60) / 2)) * 2, 250, g * q)
    for i, (a, b) in enumerate(PH):
        if a - 0.05 <= t < b + 0.05: f.add(photo_frame(i, (t - a) / (b - a)), 280, 0, win(t, a, b, 0.3, 0.3))
    if t >= RX - 0.4:
        nb = int(rowbeat(t) + 100) - 100; k8 = max(0, nb // 8); seq = (0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 2, 2, 0, 0, 4, 4, 1, 1, 5, 5, 3, 3); v = seq[k8 % len(seq)] if k8 < (31 if M2 else 34) else (0 if (k8 % 4) < 2 else 5)
        lp = loops(('r', v), lambda: Loop('cred2_row82' if M2 else 'cred_row', v, NR, 2560, 760)); ph = rowbeat(t) % 8; f.add(lp.get(int(ph / 8 * NR + 0.5) % NR), 0, ROWY, ss(RX - 0.2, RX + 1.2, t) * (1 - ss(END - 2.6, END - 0.4, t)))
        r = pic('roll' if M2 and ver == 'b' else 'roll_' + ver); y = 860 - SPEED * int(round((t - ROLL0) * FPS)); f.add(r, 0, y, 1.0, EDGE) if t > ROLL0 else None; e = ROLL0 + (860 + r[0].shape[0]) / SPEED / FPS; f.add(pic('merry'), 0, 20, ss(e + 0.2, e + 1.2, t) * (1 - ss(END - 1.8, END - 0.2, t)))
    return f


if __name__ == '__main__':
    ver = sys.argv[1]; arg = lambda k, d: sys.argv[sys.argv.index('--' + k) + 1] if '--' + k in sys.argv else d
    if '--check' in sys.argv:
        for j, t in enumerate(arg('check', '').split(',')): p = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', f'{W}x{H}', '-colorspace', 'bt709', '-i', '-', '-vf', 'scale=960:-1:in_color_matrix=bt709', f'{ROOT}/tmp/credit_{j:02d}.jpg'], stdin=subprocess.PIPE); p.communicate(frame(int(float(t) * FPS), ver).bytes())
        sys.exit()
    n = int(DUR * FPS); a, z = int(float(arg('from', 0)) * FPS), min(n, int(float(arg('to', 1e6)) * FPS)); out = f'{ROOT}/build/film/out/credits{N_}_{ver}'; os.makedirs(out, exist_ok=True); dst = f'{out}/{a:06d}.mkv'
    p = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', f'{W}x{H}', '-r', str(FPS), '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '2', '-crf', '15', '-g', '48', '-bf', '2', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', dst + '.part.mkv'], stdin=subprocess.PIPE)
    for k in range(a, z): p.stdin.write(frame(k, ver).bytes())
    p.stdin.close(); p.wait(); os.replace(dst + '.part.mkv', dst); open(f'{out}/frames.txt', 'w').write(str(n)); print(f'credits {ver}: {z - a} pictures from {a}', flush=True)
void = ImageFilter
