"""Sound of the second trailer (Soul Stealer's Annihilation) -> build/film/trailer2/sound.wav.  MOVIE=2 trailer2_sound.py <bed.wav>   (the music that Nick picked, from its first second)"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from film import *
from score import *
import sfx
from trailer2_edl import *
B_ = __import__('mix').B

# only where Nick's music is already over: a dark barn, a telephone, somebody with a hat
def barn(c): H = c.H('Am:4 Dm:2 Am:4'); c.pad('oo v2 va', H, 60, 45, 66); c.dyn('oo v2 va', [(0, .4), (c.n * .6, .9), (c.n, .5)]); c.mel('gl^1 pn', 'A4:.5 C5:.5 E5:1 D5:.5 C5:.5 A4:2.5', .5, 58, leg=1.8); c.bass('cb', H, '1:4', 58, 28)
def card_(c): c.bells(0, None, .5, .8); c.mel('ce gl^1', 'A4:.5 C5:.5 E5:.5 A5:3', 0, 76, leg=1.7); c.pad('v1 v2 va vc oo', c.H('Am:9'), 64, 45, 76); c.boom(0, 108); c.bass('cb', c.H('Am:9'), '1:9', 80, 26)
MUSIC = [(88.3, 4.7, 128, 4, -22.5, 'big', barn, .8), (CARD_AT, END - CARD_AT, 120, 1, -17.5, 'big', card_, 1.2)]
FXS = [(3.9, 'whoosh', .5), (11.75, 'whoosh', .6), (12.0, 'hit', .5), (20.0, 'hit', .55), (23.7, 'whoosh', .5), (35.6, 'whoosh', .7), (47.55, 'whoosh', .9), (48.0, 'mega_hit', .6), (67.5, 'hit', .5), (TITLE - .02, 'mega_hit', .9), (TITLE, 'title_hit', .5), (CARD_AT, 'sparkle', .7)]

def main(bed):
    t0 = time.time(); N = int(END * SR); V, F, M, T = (np.zeros((N, 2), np.float32) for _ in range(4))
    def src(s, k, a, b):  # a piece of a finished scene, with tiny fades so that no cut clicks
        x, _ = sf.read(f'{OUT}/{s}_{k}.wav', start=max(0, int(a * SR)), stop=int(b * SR), dtype='float32'); f = int(.012 * SR); w = np.ones(len(x), np.float32); w[:f] = np.linspace(0, 1, f); w[-f:] = np.linspace(1, 0, f); return x * w[:, None]
    for a, b, s, q, o in spans():
        if s in (None, 'card'): continue
        add_long(F, src(s, 'f', q, q + b - a), int(a * SR), o.get('f', .7))
        if o.get('v'): add_long(V, src(s, 'v', max(0, q - .02), q + b - a), int((a - .02) * SR), o['v'])
    for a, s, p, q in OVER: add_long(V, src(s, 'v', p, q), int(a * SR))
    for i, (a, D, bpm, m, lv, hl, f, tail) in enumerate(MUSIC):
        c = Cue(D, bpm, m, seed=71 + i); f(c); x = play(c, hall(hl), 3.0); x = limit(x * db(lv - lufs(x[:int(D * SR)])), .84).astype(np.float32); e = int((D + tail) * SR); x = x[:e]; k = min(len(x), int(tail * SR)); x[-k:] *= (np.linspace(1, 0, k) ** 2)[:, None]; add_long(M, x, int(a * SR))
    for a, nm, g in FXS: x = np.asarray(sfx.make(nm, 3, None, {'floor': 'wood'})[0], np.float32); add_long(F, x if x.ndim == 2 else np.stack([x, x], 1), int(a * SR), g)
    x, r = sf.read(bed, dtype='float32'); assert r == SR; x = x[:int(89.5 * SR)].copy(); x[-int(1.5 * SR):] *= np.linspace(1, 0, int(1.5 * SR), dtype=np.float32)[:, None]; add_long(T, x, 0, .66)
    # the music goes down a little under every voice, the effects of the pictures a little less
    pv = power(V); duck = hold(np.where(ldb(pv, 12) > -36, 1.0, 0.0), 6, 18); at = np.arange(len(duck)) / 100; loud = ((at > 23.8) & (at < 45.5)) | ((at > 47.9) & (at < 81))
    gt = glide(duck * np.where(loud, -8.0, -4.5), .05, .28); gf = glide(duck * -5.0, .05, .28); up = np.where((at > 47.9) & (at < 80.5), db(5.5), np.where((at > 23.8) & (at < 45.5), db(3.5), db(1.5)))
    ex = lambda q: np.repeat(np.concatenate([q, np.full(N // H + 1 - len(q), q[-1])]), H)[:N, None].astype(np.float32); lin = lambda q: 10 ** (q / 20)
    parts = dict(v=V * ex(up), f=F * .62 * ex(lin(gf)), m=M, t=T * ex(lin(gt))); mix = sum(parts.values()); mix[-int(.35 * SR):] *= np.linspace(1, 0, int(.35 * SR), dtype=np.float32)[:, None]
    k = db(-13.6 - lufs(mix)); mix = limit(mix * k, .87).astype(np.float32); os.makedirs(f'{B_}/trailer2', exist_ok=True); sf.write(f'{B_}/trailer2/sound.wav', mix, SR, subtype='PCM_24')
    print(f'{len(mix) / SR:.2f} s, {lufs(mix):.1f} LUFS, peak {20 * np.log10(np.abs(mix).max()):.2f} dB, gain {20 * np.log10(k):.1f} dB, {time.time() - t0:.0f} s'); w = 2.5
    for i in range(int(END / w)): a, b = int(i * w * SR), int((i + 1) * w * SR); print(f'{i * w:5.1f}', ' '.join(f'{n}{20 * np.log10(np.sqrt((p[a:b] ** 2).mean()) + 1e-5):4.0f}' for n, p in parts.items()), f'| {20 * np.log10(np.sqrt((mix[a:b] ** 2).mean()) + 1e-5):4.0f}', end='   ' if i % 3 < 2 else '\n')
if __name__ == '__main__': main(sys.argv[1])
