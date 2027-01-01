"""The last step of the sound: all scenes and all music on one time line, music making room for every voice, one steady loudness."""
import os, json
from mix import *

SONGS = {'a': ['song_open', 'song_end1', 'song_end2'], 'b': ['own_open', 'own_end1', 'own_end2']}
if M2: SONGS = {'a': [None, 'new3_end1', 'new3_end2'], 'b': [None, 'new3_end1', 'two_end3']}
# movie 2: the songs that were sent for the opening and the last battle, and the one made for the title (the files are only on the computer that makes the film)
#        file, scene, second in the scene, from, to, fade in, fade out, how it ends ('tape': stops like a tape, 'room': rings on in a hall)
OPEN = [('new3_open', 'ruin', 1.64, 0.0, 15.80, 0.0, 0.06, ''),               # 5.47: the drums come in with the walk (7.11); on one beat grid from here to the end
        ('new3_open', 'ruin', 17.43, 154.56, 165.57, 0.03, 0.04, ''),          # two lines of the chorus, over before the first word is spoken (28.50)
        ('new3_open', 'ruin', 28.44, 10.78, 16.14, 0.02, 0.03, ''),            # only the drums while the two talk
        ('new3_open', 'ruin', 33.78, 165.57, 169.44, 0.01, 0.0, 'tape')]       # 165.59: the guitars start with Aaron's fist (33.80), the tape stops when the picture freezes (37.65)
TITLE = [('title27', 'title2', 0.0, 0.0, 19.6, 0.0, 1.2, '')]                  # made for 2027 (title27.py)
BATTLE = [('new2_battle', 'last1', 0.24, 34.70, 50.7, 0.012, 1.4, ''),           # 49.02: the band stops with the blow (14.56)
        ('new2_battle', 'last1', 39.48, 0.0, 48.06, 0.0, 0.04, ''),            # 7.14: the whole band when the team charges (46.62)
        ('new2_battle', 'last1', 87.53, 63.56, 73.6, 0.02, 1.0, 'room'),       # 72.04: Greg falls out of the sky and hits the car (96.01)
        ('new2_battle', 'last1', 109.10, 73.88, 78.72, 0.02, 0.06, 'room'),    # 74.0: he attacks (109.22), and the car door ends it (113.93)
        ('new2_battle', 'last1', 115.29, 50.98, 61.9, 0.02, 0.4, 'room'),      # 51.94: again at 116.25
        ('new2_battle', 'last2', 26.20, 98.74, 115.3, 0.012, 0.6, ''),         # 113.45: stops with the car (40.91)
        ('new2_battle', 'last3', 46.29, 115.40, 159.4, 0.01, 1.0, '')]         # 119.19: the old spark (50.08); 157.53: the last hit is the punch (88.42)
SENT = {'a': OPEN + TITLE + BATTLE, 'b': TITLE + BATTLE}  # b: only songs that may be used freely when they are named
LEVEL = {'new3_open': -16.0, 'title27': -12.6, 'new2_battle': -15.2}
HUSH = [('ruin', 0, 'ruin', 37.7, 0, 0.02), ('title2', 0, 'bye', 2.4, 0.02, 1.6), ('last1', 0, 'last1', 16.05, 0, 0.1), ('last1', 39.2, 'last1', 126.25, 1.6, 0.05), ('last2', 26.1, 'last2', 42.66, 0.1, 0.05), ('last3', 46.2, 'last3', 89.5, 1.4, 0.02)]  # my own music is silent there
def sent(M, off, ver):
    at = lambda id, t: int(round((off[id] / 24 + t) * SR))
    for a, ta, b, tb, fo, fi in HUSH:
        if a == 'ruin' and ver == 'b': continue
        i, j = at(a, ta), at(b, tb); n = int(fo * SR); k = int(fi * SR); g = np.zeros(j - i + k, np.float32)
        if n: g[:n] = np.cos(np.linspace(0, np.pi / 2, n)) ** 2
        if k: g[-k:] = np.sin(np.linspace(0, np.pi / 2, k)) ** 2
        M[i:j + k] *= g[:, None]
    for f, id, t, a, b, fi, fo, end in SENT[ver]:
        x, _ = sf.read(f'{B}/songs/{f}.wav', dtype='float32'); y = x[int(a * SR):int(b * SR)].copy(); ref = x if f == 'new2_battle' else x[:int(17 * SR)] if f == 'title27' else x[int(154 * SR):int(170 * SR)]; y *= np.float32(db(LEVEL[f] - lufs(ref)))
        if fi: k = int(fi * SR); y[:k] *= np.sin(np.linspace(0, np.pi / 2, k))[:, None].astype(np.float32) ** 2
        if end == 'tape':
            d = 0.6; n = int(d * SR); u = np.arange(n) / SR; q = (u - u * u / (2 * d)) * SR; src = x[int(b * SR):int(b * SR) + n + 2] * np.float32(db(LEVEL[f] - lufs(ref))); i0 = q.astype(int); w = (q - i0)[:, None].astype(np.float32); z = src[i0] * (1 - w) + src[i0 + 1] * w; z *= np.linspace(1, 0, n)[:, None].astype(np.float32) ** 0.7; y = np.concatenate([y, z])
        if fo: k = int(fo * SR); y[-k:] *= np.cos(np.linspace(0, np.pi / 2, k))[:, None].astype(np.float32) ** 2
        add_long(M, y, at(id, t))
        if end == 'room': r = y[-int(0.8 * SR):]; h = conv(np.concatenate([r, np.zeros((int(2.5 * SR), 2), np.float32)]), answer('castle')) * 0.30; k = len(r); h[:k] *= np.linspace(0, 1, k)[:, None].astype(np.float32) ** 3; add_long(M, h.astype(np.float32), at(id, t) + len(y) - k)
        print(f'{f}: {id} {t:.2f} s, {a:.2f} to {b:.2f}, {lufs(y):.1f} LUFS', flush=True)
def songfile(ver, i): return f'{B}/songs/{SONGS[ver][i]}.wav'  # 48 kHz stereo, made by songs.py; never in the repository
H = 480  # ducking works in steps of 10 ms


def power(x):  # a minute at a time (a whole film in one piece needs too much memory)
    o, C = [], 60 * SR
    for i in range(0, len(x), C): a = max(0, i - SR); k = kweight(np.array(x[a:i + C], np.float64))[i - a:]; n = len(k) // H * H; o.append((k[:n] ** 2).reshape(-1, H, 2).mean(1).sum(1))
    return np.concatenate(o)
def ldb(p, w): q = np.convolve(p, np.ones(w) / w, 'same'); return -0.691 + 10 * np.log10(q + 1e-9)
def hold(x, a, b):  # the loudest value from a steps before to b steps after
    from scipy.ndimage import maximum_filter1d
    n = a + b + 1; return maximum_filter1d(x, n, origin=(a - b) // 2 if (a - b) else 0)
def glide(g, at, rl):  # smooth gain in dB: quick down, slow up
    ka, kr = np.exp(-1 / (at * 100)), np.exp(-1 / (rl * 100)); o = np.empty_like(g); s = g[0]
    for i, v in enumerate(g): k = ka if v < s else kr; s = k * s + (1 - k) * v; o[i] = s
    return o


def add_long(m, x, a, g=1.0):
    i = max(0, a); j = min(len(m), a + len(x))
    if j > i: m[i:j] += x[i - a:j - a] * np.float32(g)
def build(ver):
    t0 = time.time(); off, frames = offsets(); N = frames * FR; print(f'{frames} frames, {frames / 24 / 60:.2f} minutes', flush=True)
    mm = lambda k: np.lib.format.open_memmap(f'{OUT}/_{ver}_{k}.npy', 'w+', np.float32, (N, 2)); V, F, M, X = mm('v'), mm('f'), mm('m'), mm('x')
    for id in ORDER:
        if id == 'credits' or id not in off: continue
        a = off[id] * FR
        for k, T in (('v', V), ('f', F)): x, _ = sf.read(f'{OUT}/{id}_{k}.wav', dtype='float32'); add_long(T, x, a)
    # ---- the music of the film
    cnt = {}
    for s in sheet():
        cnt[s['name']] = cnt.get(s['name'], -1) + 1; x, _ = sf.read(piece(s['name'], s['D'], cnt[s['name']]), dtype='float32'); n = int(s['D'] * SR); x = x.copy()
        if s['scene'] == 'sky' and s['a'] <= (off['sky'] + 24 * SONGIN) * FR: k = int(3.0 * SR); x[:k] *= np.linspace(0, 1, k)[:, None].astype(np.float32) ** 1.5
        else: k = int(0.012 * SR); x[:k] *= np.linspace(0, 1, k)[:, None].astype(np.float32)
        if s['next'] != 'none': k = min(len(x) - n, int(1.6 * SR)); x = x[:n + k]; x[n:] *= np.linspace(1, 0, k)[:, None].astype(np.float32) ** 1.6
        add_long(M, x, s['a'])
    if M2: sent(M, off, ver)
    # ---- songs: the opening one turns into the sleigh's radio, the last two run under the names
    radio = (0, 0)
    if not M2:
        x, _ = sf.read(songfile(ver, 0), dtype='float32'); L = int((off['sky'] / 24 + SONGIN) * SR); x = x[:L].copy(); x *= db(-14.6 - lufs(x)).astype(np.float32); a, b = off['sky'] * FR + int(4.6 * SR), off['sky'] * FR + int(6.9 * SR); r = bp(x.astype(np.float64).mean(1), 340, 3400, 2); r = np.tanh(r * 5) / 5; r = np.stack([r, r], 1); r = (r + conv(r, answer('hq')) * 0.2).astype(np.float32); e = np.clip((np.arange(L) - a) / (b - a), 0, 1); z = np.clip((L - np.arange(L)) / (4.5 * SR), 0, 1) ** 1.4
        q = np.cos(e * np.pi / 2)[:, None].astype(np.float32); w = (np.sin(e * np.pi / 2) * z)[:, None].astype(np.float32); add_long(X, x * q + r * w * np.float32(0.55), 0); radio = (a, off['sky'] * FR + int(SONGIN * SR)); del r, x
    cr = json.load(open(f'{B}/credits{N_}.json')) if os.path.exists(f'{B}/credits{N_}.json') else {'songs': [1.0, 198.0], 'dur': 388}
    for i, t in enumerate(cr['songs']): t += 0.115 if M2 and ver == 'b' and i else 0; x, _ = sf.read(songfile(ver, i + 1), dtype='float32'); x = x[:int((cr['dur'] - t + 1.0) * SR)].copy(); x *= db(-14.8 - lufs(x)).astype(np.float32); k = int(0.02 * SR); x[:k] *= np.linspace(0, 1, k)[:, None].astype(np.float32); add_long(X, x, off['credits'] * FR + int(t * SR))
    # ---- make room for the voices
    pv, pm, pf, px = (power(t) for t in (V, M, F, X)); act = hold((ldb(pv, 20) > -42).astype(float), 22, 34) > 0; lv = hold(ldb(pv, 40), 60, 60); n = len(pv)
    talk = np.zeros(n, bool)  # somebody says a line there. Shouts in a fight may lower the music only a little
    for id in ORDER:
        if id in off and id != 'credits':
            for q in (load(id).get('lines') or {}).values(): o = off[id] * FR / H; talk[max(0, int(o + q['t0'] * 100 - 25)):int(o + q['t1'] * 100 + 35)] = True
    def duck(p, margin, floor, at=0.10, rl=0.55): l = ldb(p, 60); g = np.where(act, np.clip(lv - margin - l, floor, 0), 0.0); return glide(g, at, rl)
    gm, gf, gx = duck(pm, 9.5, np.where(talk, -14.0, -5.0)), duck(pf, 5.5, -7.5, 0.05, 0.3), np.where(np.arange(n) < radio[1] / H, duck(px, 12, -14), 0.0); print(f'music is lowered in {(gm < -1).mean() * 100:.0f} % of the film, by {gm[gm < -1].mean():.1f} dB on average', flush=True)
    out = np.lib.format.open_memmap(f'{OUT}/_{ver}_mix.npy', 'w+', np.float32, (N, 2)); C = 30 * SR
    for i in range(0, N, C):
        j = min(N, i + C); ix = np.arange(i, j) / H - 0.5; G = [db(np.interp(ix, np.arange(n), g)).astype(np.float32)[:, None] for g in (gm, gf, gx)]; out[i:j] = V[i:j] + M[i:j] * G[0] + F[i:j] * G[1] + X[i:j] * G[2]
    P = power(out).reshape(-1)[:n // 10 * 10].reshape(-1, 10).mean(1); I = gate(P); g = float(db(-14.6 - I)); print(f'loudness before mastering {I:.1f} LUFS, gain {20 * np.log10(g):+.1f} dB', flush=True)
    w = sf.SoundFile(f'{OUT}/film{N_}_{ver}.wav', 'w', SR, 2, subtype='PCM_24'); ov = SR // 2; pk = 0; low = 0
    for i in range(0, N, C): a, b = max(0, i - ov), min(N, i + C + ov); y = limit(np.asarray(out[a:b]) * np.float32(g), 0.86); y = y[i - a:i - a + min(C, N - i)]; pk = max(pk, np.abs(y).max()); w.write(y)
    w.close(); y, _ = sf.read(f'{OUT}/film{N_}_{ver}.wav', dtype='float32'); P = power(y); st = -0.691 + 10 * np.log10(np.convolve(P[:n // 10 * 10].reshape(-1, 10).mean(1), np.ones(30) / 30, 'valid') + 1e-9); sil = (ldb(power(y), 100) < -62); print(f'film{N_}_{ver}.wav: {len(y) / SR:.2f} s, {gate(P[:n // 10 * 10].reshape(-1, 10).mean(1)):.1f} LUFS, peak {20 * np.log10(pk):.2f} dB, loudest 3 s {st.max():.1f}, silent {sil.mean() * len(sil) / 100:.1f} s, {time.time() - t0:.0f} s of work', flush=True)
    lines = []
    for id in ORDER:
        if id in off and id != 'credits': a = off[id] * FR // H; b = a + int(load(id)['frames'] * FR / H); lines.append(f"{id} {gate(pv[a:b][:(b - a) // 10 * 10].reshape(-1, 10).mean(1)):.0f}/{gate((pm[a:b] * db(gm[a:b]) ** 2)[:(b - a) // 10 * 10].reshape(-1, 10).mean(1)):.0f}/{gate((pf[a:b] * db(gf[a:b]) ** 2)[:(b - a) // 10 * 10].reshape(-1, 10).mean(1)):.0f}")
    print('voice/music/effects:', '  '.join(lines))
    for k in 'v f m x mix'.split(): os.remove(f'{OUT}/_{ver}_{k}.npy')
