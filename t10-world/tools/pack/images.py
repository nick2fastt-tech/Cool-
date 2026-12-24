"""Pictures of the app: every picture in exactly the size a strong phone loads, as AVIF.
How strongly each one is packed is decided together: the same small loss everywhere, measured the way eyes notice it (structure), within one budget.
usage: images.py ladder <game folder> <phone folder> <ladder.json>      measures every picture at several strengths (minutes, keeps what it already has)
       images.py write <game folder> <phone folder> <ladder.json> <bytes for all pictures>"""
import io, json, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image

QS = (22, 30, 38, 48, 60, 74)


def jobs(G, O):
    J = json.load(open(f'{G}/assets/humans/humans.json')); L = J['layers']; r = []
    for n in L: r.append((f'humans/tex/{n}.webp', 1024 if n.startswith('skin_') else 640, 'col', 3. if n.startswith('skin_') or n == 'faceparts' else 1.))
    r.append(('humans/tex/player_skin.webp', 2048, 'col', 5.)); r.append(('humans/tex/feet.webp', 0, 'keep', 1.))
    for i in range(12): r += [(f'tex/w{i}.webp', 256, 'col', 3.), (f'tex/w{i}_n.webp', 256, 'nor', 1.5)]
    for n in ('road', 'walk', 'road2', 'grass', 'mud', 'roof', 'shingle', 'bark', 'wood'): r.append((f'tex/g_{n}.webp', 1024, 'col', 2.))
    for n in ('road_n', 'walk_n', 'road2_n', 'grass_n', 'roof_n', 'shingle_n', 'bark_n'): r.append((f'tex/g_{n}.webp', 512, 'nor', .8))
    r += [('tex/leaves.webp', 1024, 'col', 2.), ('tex/needles.webp', 1024, 'col', 1.5)]
    for n in sorted(os.listdir(f'{G}/assets/cars')):
        if n.endswith('.webp'): r.append((f'cars/{n}', 1024, 'col', 2.))
    K = json.load(open(f'{O}/pics.json'))
    for n, k in sorted(K.items()): r.append((f'pics/{n}', 1024 if k == 'col' else 512, k, dict(col=1., emi=1., nor=.5, rm=.3).get(k, .4)))
    return r


def path(G, O, f): return f'{O}/{f}' if f.startswith('pics/') else f'{G}/assets/{f}'


def load(p, size):
    im = Image.open(p); im.load(); al = im.mode in ('RGBA', 'LA', 'PA'); im = im.convert('RGBA' if al else 'RGB'); s = max(im.size)
    if size and s > size:
        w = (round(im.size[0] * size / s), round(im.size[1] * size / s))
        if al: c = im.convert('RGB').resize(w, Image.LANCZOS); c.putalpha(im.getchannel('A').resize(w, Image.LANCZOS)); im = c
        else: im = im.resize(w, Image.LANCZOS)
    return im


def pack(im, q, kind, speed=6):
    b = io.BytesIO(); im.save(b, 'AVIF', quality=q, speed=speed, subsampling='4:4:4' if kind == 'nor' else '4:2:0', max_threads=1); return b.getvalue()


def box(a, n=8): a = a[:a.shape[0] // n * n, :a.shape[1] // n * n]; return a.reshape(a.shape[0] // n, n, a.shape[1] // n, n).mean((1, 3))


def loss(a, b):  # 1 - structural similarity, all channels, only where the picture is not see-through
    a = np.asarray(a).astype(np.float32); b = np.asarray(b).astype(np.float32); w = box((a[..., 3] > 8).astype(np.float32)) if a.shape[2] == 4 else None; r = 0; W = (.25, .5, .25, .6)
    for c in range(a.shape[2]):
        x, y = a[..., c], b[..., c]; mx, my = box(x), box(y); vx, vy, cv = box(x * x) - mx * mx, box(y * y) - my * my, box(x * y) - mx * my; s = (2 * mx * my + 6.5) * (2 * cv + 58.5) / ((mx * mx + my * my + 6.5) * (vx + vy + 58.5))
        r += W[c] * float((1 - s).mean() if w is None or c == 3 else ((1 - s) * w).sum() / max(w.sum(), 1))
    return r


def one(a):
    f, size, kind, w, p = a; im = load(p, size); r = []
    for q in QS: d = pack(im, q, kind); r.append((q, len(d), loss(im, Image.open(io.BytesIO(d)).convert(im.mode))))
    return f, r


def fin(a):
    f, size, kind, w, p, q, o = a; im = load(p, size); d = pack(im, q, kind, 3); open(o, 'wb').write(d); return f, q, len(d)


if __name__ == '__main__':
    mode, G, O, LJ = sys.argv[1:5]; R = jobs(G, O); T = json.load(open(LJ)) if os.path.exists(LJ) else {}
    if mode == 'ladder':
        todo = [(*r, path(G, O, r[0])) for r in R if r[2] != 'keep' and r[0] not in T]
        with ProcessPoolExecutor(int(os.environ.get('N', 3))) as ex:
            for i, (f, r) in enumerate(ex.map(one, todo)):
                T[f] = r
                if i % 20 == 19: json.dump(T, open(LJ, 'w')); print(i + 1, 'of', len(todo), flush=True)
        json.dump(T, open(LJ, 'w')); print('done', len(T), flush=True)
    else:
        B = int(sys.argv[5]); kp = [r for r in R if r[2] == 'keep']; B -= sum(os.path.getsize(path(G, O, r[0])) for r in kp)
        def at(lam):  # the best strength of every picture for one price per byte
            o = {}
            for f, size, kind, w, *_ in R:
                if kind == 'keep': continue
                best = min(T[f], key=lambda t: t[1] + lam * w * t[2] * 1e6); o[f] = best
            return o
        lo, hi = 1e-4, 1e3
        for _ in range(60):
            m = (lo * hi) ** .5
            if sum(t[1] for t in at(m).values()) > B: hi = m
            else: lo = m
        C = at(lo); print('price', lo, 'bytes', sum(t[1] for t in C.values())); L = []
        for f, size, kind, w, *_ in R:
            o = f'{O}/pics/{os.path.basename(f)}.avif' if f.startswith('pics/') else f'{O}/assets/{f}'
            if kind == 'keep': open(o, 'wb').write(open(path(G, O, f), 'rb').read()); continue
            L.append((f, size, kind, w, path(G, O, f), C[f][0], o))
        n = 0
        with ProcessPoolExecutor(int(os.environ.get('N', 4))) as ex:
            for f, q, k in ex.map(fin, L): n += k
        from collections import Counter
        print('written', len(L), n, Counter(C[f][0] for f in C))
