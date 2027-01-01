"""The song under the title of movie 2, made for the new year 2027: the old New Year's tune "Auld Lang Syne" (nobody owns it, it is from 1788) for a loud band,
with everybody counting down.  title27.py <folder with shouts>  ->  build/film/songs/title27.wav   138.46 beats a minute, beat 8 = the letters (3.20 s), beat 20 = the dark breaks through (8.40 s), beat 36 = last note (15.33 s)"""
import glob, json
from songs import *
from orch import T, RANGE
T.update({'gd': (0, 30, 'p', 22, 66), 'ge': (0, 30, 'p', 106, 66), 'ld': (0, 29, 'p', 64, 120)}); RANGE.update({'gd': (38, 64), 'ge': (38, 64), 'ld': (52, 88)})
BT = 60 / 138.4615; CUT = 8 * BT - 3.2; N = 44
TUNE = 'C5:1 F5:1.5 F5:.5 F5:1 A5:1 G5:1.5 F5:.5 G5:1 A5:1 F5:1.5 F5:.5 A5:1 C6:1 D6:3 D6:1 C6:1.5 A5:.5 A5:1 F5:1 G5:1.5 F5:.5 G5:1 A5:1 F5:1.5 D5:.5 D5:1 C5:1 F5:5'


def power(c, t0, d, root, v):  # both guitars, root and fifth
    for k in ('gd', 'ge'): [c.add(k, t0, d, m, v) for m in (root, root + 7)]
def song():
    c = Cue(N * BT, 60 / BT, 4, seed=2027); H = c.H('F:4 C:4 F:2 F7:2 Gm:4 Dm:4 C:4 Bb:2 C:2 F:5', 8)
    # the clock strikes and the drums climb while everybody counts
    for b, v in ((2, 92), (4, 98), (6, 104)): c.boom(b, v); c.add('tl', b, 2, 65, v); c.add('tl', b, 2, 77, v - 14)
    c.roll('ti', 41, 2, 8, 30, 112); c.swell(3, 8, 118); c.drum('dr', 38, 'o.o.oooooxxxxXXX', 0.25, 92, 4, 8); c.pad('v1t v2t vat vct', c.H('C7:6', 2), 74, 50, 86); c.dyn('v1t v2t vat vct', [(2, 0.2), (8, 1)]); [c.add(k, 4, 3.9, 36 + 7 * j, 76 + 8 * j) for k in ('gd', 'ge') for j in (0, 1)]
    # the band
    root = [(8, 41), (12, 48), (16, 41), (20, 43), (24, 38), (28, 48), (32, 46), (34, 48), (36, 41)]
    for i, (b, r) in enumerate(root[:-1]):
        e = root[i + 1][0]; slam = b == 20
        if slam: power(c, b, 2.6, r, 122); power(c, b + 3, 0.4, r, 104); power(c, b + 3.5, 0.45, r, 108); continue
        for q in np.arange(b, e, 0.5): power(c, q, 0.85 if (q - b) % 2 == 0 else 0.26, r, 112 if (q - b) % 2 == 0 else 84)
    c.bass('fb', H, '1:.5 1:.5 1:.5 1:.5', 108, 28); c.bass('cb tu', H, '1:4', 92, 28); c.pad('va tb', H, 74, 48, 65); c.pad('ch', H, 80, 55, 70)
    for a, b in ((8, 20), (24, 36)): c.drum('dr', 36, 'X..xX.x.X..xX.x.', 0.25, 112, a, b); c.drum('dr', 38, '....X.......X...', 0.25, 116, a, b); c.drum('dr', 46, 'x.x.x.x.x.x.x.x.', 0.25, 78, a, b); c.bells(a, b, 0.5, 0.8)
    c.drum('dr', 36, 'X.........x.X...', 0.25, 116, 20, 24); c.drum('dr', 45, '........x.xxXXXX', 0.25, 112, 20, 24); c.drum('dr', 38, 'xXxX', 0.25, 110, 19, 20); c.drum('dr', 38, 'xxXxXXXX', 0.25, 108, 34, 36)
    c.mel('ld tp tm v1 v2', TUNE, 7, 122); c.mel('ld^-1 v2^-1 hn^-1', TUNE, 7, 98); c.mel('gl', TUNE, 7, 84, oct=1)
    for b in (8, 20, 24, 28, 36): c.crash(b, 118); c.boom(b, 116)
    for b in (20, 21.5, 23): c.add('tl', b, 2, 55, 104)
    power(c, 36, 6, 41, 122); c.roll('ti', 41, 36, 40, 110, 40); [c.add('tl', 36 + i, 2, m, 100) for i, m in enumerate((77, 72, 69, 65))]
    return c
def shouts(x, folder):
    at = lambda b: b * BT; W = json.load(open(f'{ROOT_}/episodes/film2/timing.json'))['xc14']['w']; r = np.random.default_rng(3); sh = np.zeros_like(x)
    def put(y, t, pan, g): i = int((t + r.uniform(-0.012, 0.018)) * SR); y = y[:len(sh) - i]; sh[i:i + len(y)] += np.stack([y * np.cos(pan), y * np.sin(pan)], 1).astype(np.float32) * g
    for f in sorted(glob.glob(f'{ROOT_}/build/film/voice/xc14-*.wav')):
        y, sr = sf.read(f); pan = r.uniform(0.25, 1.32)
        for (w, a, b), bt in zip(W[2:], (2, 4, 6)): z = y[int((a - 0.05) * sr):int((b + 0.16) * sr)].copy(); k = int(0.05 * sr); z[-k:] *= np.linspace(1, 0, k); z[:200] *= np.linspace(0, 1, 200); q = np.nonzero(np.abs(z) > 0.15 * np.abs(z).max())[0][0] / sr; put(z, at(bt) - q + 0.01, pan, 0.16)
    for nm, bt in (('hny', 8.0), ('tts', 37.0)):
        for f in sorted(glob.glob(f'{folder}/{nm}_*.wav')):
            y, sr = sf.read(f); y = resample(y, sr); k = np.nonzero(np.abs(y) > 0.12 * np.abs(y).max())[0]; y = y[max(0, k[0] - 900):k[-1] + 3000]; y = y / (np.sqrt((y ** 2).mean()) + 1e-9) * 0.11; put(y, at(bt) - 0.02, r.uniform(0.2, 1.37), 0.16)
    return sh
def resample(y, sr): from scipy.signal import resample_poly; return resample_poly(y, SR // 1000, sr // 1000)


ROOT_ = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..'))
if __name__ == '__main__':
    c = song(); x = play(c, hall('big'), 4.0); x *= 10 ** ((-13.5 - lufs(x[:int(17 * SR)])) / 20); s = shouts(x, sys.argv[1]); s = s * 10 ** ((-14.5 - lufs(s)) / 20) + 0.35 * conv(s, hall('big'))[:len(s)]; duck = 1 - 0.34 * np.clip(np.convolve((np.abs(s).max(1) > 0.02).astype(float), np.ones(4800) / 4800, 'same'), 0, 1); x = x * duck[:, None] + s
    x = x[int(CUT * SR):]; x *= 10 ** ((-12.6 - lufs(x[:int(17 * SR)])) / 20); x = limit(x, 0.86).astype(np.float32); sf.write(f'{OUTS}/title27.wav', x, SR, subtype='FLOAT'); m = x.mean(1); print(f'title27: {len(x) / SR:.1f} s, {lufs(x):.1f} LUFS; every half second:', ' '.join('%d' % (20 * np.log10(np.sqrt((m[i:i + SR // 2] ** 2).mean()) + 1e-6)) for i in range(0, len(m), SR // 2)))
