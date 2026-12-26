"""Music and sound of the trailer -> build/film/trailer/sound.wav.  trailer_sound.py <bed.wav> <riser.wav>   (the two trailer sounds that Nick picked)"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from film import *
from score import *
import sfx
from trailer_edl import *

def wonder(c): c.tr = 2; H = c.H(HH); warm(c, H, 52, 52, 78, (0.45, 1.0)); c.osti('hp', H, '0 1 2 3 4 3 2 1', 0.5, 52, 56, 8, 1.6); c.mel('ce', HM, 0, 62, oct=1, leg=1.5); c.mel('fl v1', HM, 0, 60); c.dyn('fl', [(0, 0.3), (c.n, 1)]); c.bells(0, None, 1, 0.3); c.bass('cb', H, '1:2', 60, 28); c.swell(c.n - 3, c.n, 92); c.osti('hp', c.H('G:1', c.n - 1), '0 1 2 3 4 5 6 7', 0.125, 55, 74, 0, 2, hi=98)
def crowd(c): n = c.n; H = c.H(f'D/A:2 A7:{n - 2}'); c.pad('v1t v2t vat vct', H, 84, 50, 86); c.pad('ch ch', H, 76, 57, 79); c.dyn('v1t v2t vat vct ch', [(0, 0.35), (n, 1)]); c.roll('ti', 45, 0, n, 34, 116); c.swell(0, n, 116); c.mel('tp hn^-1', 'A4:.5 C#5:.5 E5:.5 G5:.5 A5:4', 0, 92); c.bells(0, None, 0.5, 0.9)
def lonely(c): H = c.H('Am:2 Em/G:2 F:2 C/E:2'); c.mel('pn', 'C5:1 E5:1 B4:1.5 A4:.5 F4:1 A4:1 E4:2', 0, 62, leg=1.4); c.osti('pn', H, '0 . 1 .', 0.5, 40, 40, 3, 2); c.pad('v2 va', H, 36, 52, 69); c.dyn('v2 va', [(0, 0.2), (c.n, 0.7)])
def sweepy(c): H = c.H('G:2 D7:2 G:2 C:1 D:1'); drive(c, H, 78); c.mel('xy v1f fl', SC, 0, 88); war(c, 0, c.n - 1, 84); c.crash(0, 96); button(c, 'G', 106)
def call(c): n = c.n; H = c.H('Am:4 F:4 Dm:4 E7:4'); c.pad('v1 v2 va vc', H, 66, 48, 79); c.dyn('v1 v2 va vc', [(0, 0.3), (n * .5, 0.55), (n, 1.0)]); c.mel('pn', 'E5:1 A5:1 G5:.5 E5:1.5 C5:1 F5:1 E5:.5 C5:1.5', 0, 62, leg=1.5); c.osti('vcf cbf^-1', H, '0 0 1 0 2 0 1 0', 0.5, 38, 68, 12); c.dyn('vcf cbf', [(0, 0.0), (n * .35, 0.12), (n, 1.0)]); c.drum('bd', 36, 'X.x.....', 0.5, 76, 4, n - 1); c.mel('sc', 'A3:2 C4:2 B3:2 E4:2', 8, 78); c.pad('oo', H, 62, 57, 76); c.dyn('oo', [(0, 0), (n * .5, .2), (n, 1)]); c.roll('ti', 40, n - 5, n, 18, 114); c.swell(n - 5, n, 112); c.mel('v1t v2t^-1', f'r:{n - 4} E5:1 F5:1 G5:1 G#5:1', 0, 82)
def dread(c): H = c.H('Bbm:3 Gb/Bb:3 Bbm:3'); c.pad('ch ch oo', H, 76, 50, 70); c.bass('cbt', H, '1:3', 78, 28); c.pad('vct vat', H, 58, 46, 62); c.dyn('ch oo cbt vct vat', [(0, .55), (2.5, 1), (3, .4), (5.5, 1), (6, .4), (9, 1)]); c.mel('tl', 'Bb4:3 Gb4:3 Bb4:3', 0, 88, leg=1.6); c.drum('wb', 88, 'xo', 0.5, 54)
def build_(c):
    c.tr = -4; h = 1.28; c.stab(h, 'Dm', 116, 1.4); c.boom(h, 122); c.crash(h, 112); P1 = c.H('Dm:4 Bb/D:4', 1.5, 8); c.pad('v1 v2 va vc', P1, 54, 50, 74); c.mel('hn^-1', 'D5:1 A5:1.5 G5:.5 A5:2', 3, 70); H = c.H('Dm:2 C/D:2 Bb/D:2 A/D:2', 8)
    c.osti('vaf v2f', H, '0 1 2 1 3 1 2 1', 0.25, 55, 72, 14); c.osti('vcf', H, '0 0 2 0 0 0 1 0', 0.25, 40, 76, 16); c.dyn('vaf v2f vcf', [(8, .35), (16, .6), (24, .88), (32, 1)]); c.mel('hn^-1 tb^-1', TH, 16, 92, t1=24); c.mel('tp hn^-1 v1f', TH, 24, 100, t1=31.6); c.mel('tb^-2', TH, 24, 90, t1=31.6); c.pad('ch ch', c.H('Dm:2 C/D:2 Bb/D:2 A/D:2', 24, 31.6), 84, 57, 77)
    c.drum('tk', 41, 'X...x...X..x..x.', 0.25, 86, 8, 16); war(c, 16, 24, 84); war(c, 24, 31.5, 98); [c.boom(t, 96 + t / 2) for t in range(8, 32, 2)]; [c.crash(t, v) for t, v in ((8, 82), (16, 96), (24, 110), (28, 100))]; c.roll('ti', 38, 28, 31.6, 50, 118); c.swell(27, 31.6, 114); c.bells(16, 31.5, 0.5, 0.6)
def final_(c): n = c.n; H = c.H(THH + ' ' + ANH); drive(c, H, 86); c.mel('tp hn^-1 v1f', TH + ' ' + AN, 0, 104); c.mel('tb^-2', TH, 0, 94); war(c, 0, n, 100); c.pad('ch ch', H, 88, 57, 77); [c.crash(t, 112) for t in (0, 4, 8, 12)]; [c.boom(t, 114) for t in range(0, n, 2)]; c.roll('kit', 38, n - 2, n, 60, 114, 0.25); c.bells(0, None, 0.5, 0.7)
def rise(c): n = c.n; h = c.H(f'A7:{n}'); c.pad('v1t v2t vat vct', h, 86, 50, 86); c.dyn('v1t v2t vat vct', [(0, .3), (n, 1)]); c.roll('ti', 45, .5, n, 30, 120); c.swell(0, n, 120); c.mel('hn^-1 tp', 'A4:1 C#5:1 E5:1 G5:1', 0, 96); c.boom(0, 114); c.crash(0, 106)
def slam(c): H = c.H('D:2 A/C#:2 Bm:2 A:1 D:9'); c.mel('tp hn^-1 v1', MT, 0, 104, t1=7); c.mel('tb^-2', MT, 0, 90, t1=7); c.mel('tp hn^-1 v1', 'A5:6', 7, 104); c.pad('v2 va hn hn tb tb ch ch', H, 96, 48, 80); c.bass('cb tu', H, '1:2', 100, 26); war(c, 0, 7, 92, False); [(c.boom(t, 122), c.crash(t, 116)) for t in (0, 7)]; c.mel('tl', 'D5:1 C#5:1 A4:1 F#4:1', 0, 80, loop=True, leg=1.6); c.bells(0, None, 0.5, 1.0); c.roll('ti', 38, 7, c.n, 104, 34)
def card(c): c.bells(0, None, 0.5, 0.9); c.mel('ce gl^1', 'D5:.5 F#5:.5 A5:.5 D6:3', 0, 78, leg=1.7); c.pad('v1 v2 va vc oo', c.H('D:9'), 62, 50, 81); c.boom(0, 104); c.bass('cb', c.H('D:9'), '1:9', 78, 26)
#        start, length, beats a minute, bar, loudness, hall, how long the echo may ring
MUSIC = [(0.0, 11.3, 88, 4, -19.5, 'big', wonder, .5), (11.3, 14.4, 112, 4, -19, 'room', mess, .4), (25.7, 2.3, 120, 2, -15.5, 'big', crowd, .35), (30.15, 5.65, 72, 1, -21.5, 'big', lonely, .4), (35.8, 2.95, 165, 2, -15.5, 'room', sweepy, .8), (38.75, 12.7, 74, 4, -16.8, 'big', call, .12), (HIT[0], HIT[3] - HIT[0], 53.3, 3, -20, 'cold', dread, .3),
         (PULSE[0] - 4.0, 16.0, 120, 4, -15.5, 'big', build_, .5), (HIT[4], HIT[5] - HIT[4], 142, 2, -12.5, 'big', final_, .3), (HIT[5], HIT[6] - HIT[5], 119, 1, -13, 'big', rise, .2), (HIT[6], 6.1, 127, 1, -12.5, 'big', slam, 1.6), (94.5, 7.95, 100, 4, -21, 'room', sneak, .5), (102.45, 2.55, 120, 1, -18, 'big', card, 1.5)]
FXS = [(10.95, 'whoosh', .8), (25.4, 'whoosh', .7), (35.5, 'whoosh', .7), (HIT[3], 'hit', .8), (HIT[4] - .02, 'hit', .9), (HIT[5], 'hit', .8), (HIT[6], 'title_hit', .7), (HIT[7], 'sparkle', .9), (77.3, 'time', .5), (51.9, 'whoosh', .5), (102.45, 'sparkle', .8)]

def main(bed, riser):
    t0 = time.time(); N = int(END * SR); V, F, M, T = (np.zeros((N, 2), np.float32) for _ in range(4)); rd = {}
    def src(s, k, a, b):  # a piece of a finished scene, with tiny fades so that no cut clicks
        x, _ = sf.read(f'{OUT}/{s}_{k}.wav', start=max(0, int(a * SR)), stop=int(b * SR), dtype='float32'); f = int(.012 * SR); w = np.ones(len(x), np.float32); w[:f] = np.linspace(0, 1, f); w[-f:] = np.linspace(1, 0, f); return x * w[:, None]
    for a, b, s, q, o in spans():
        if s in (None, 'card'): continue
        L = b - a; add_long(F, src(s, 'f', q, q + L), int(a * SR), o.get('f', .7))
        if o.get('v'): add_long(V, src(s, 'v', q - .02, q + L), int((a - .02) * SR), o['v'])
    for a, s, p, q in OVER: add_long(V, src(s, 'v', p, q), int(a * SR))
    for i, (a, D, bpm, m, lv, hl, f, tail) in enumerate(MUSIC):
        c = Cue(D, bpm, m, seed=31 + i); f(c); x = play(c, hall(hl), 3.0); x = limit(x * db(lv - lufs(x[:int(D * SR)])), .84).astype(np.float32); e = int((D + tail) * SR); x = x[:e]; k = min(len(x), int(tail * SR)); x[-k:] *= (np.linspace(1, 0, k) ** 2)[:, None]; add_long(M, x, int(a * SR)); print(f'{f.__name__} {a:.2f} {c.n} beats at {c.bpm:.1f}', flush=True)
    for a, nm, g in FXS: x = np.asarray(sfx.make(nm, 3, None, {'floor': 'wood'})[0], np.float32); add_long(F, x if x.ndim == 2 else np.stack([x, x], 1), int(a * SR), g)
    x, r = sf.read(bed, dtype='float32'); y, r2 = sf.read(riser, dtype='float32'); assert r == r2 == SR
    def phone(x, k): h = hp(np.tanh(x * 3.2), 110); return hp(x, 26) + lp(h, 5200) * k  # overtones, so that small speakers play the deep hits as well
    add_long(T, phone(x, .34), int(B * SR), .74)
    for h, g in ((HIT[0], 1.5), (HIT[4], 1.1), (HIT[6], 1.4)): add_long(T, hp(y, 40), int((h - 3.37) * SR), g)
    g = np.zeros(N // H, np.float32); pv = power(V); duck = np.where(ldb(pv, 12) > -34, 1.0, 0.0); duck = hold(duck, 8, 22); at = np.arange(len(duck)) / 100
    gm = glide(duck * np.where(at < HIT[0], -7.5, -6.5), .05, .35); gt = glide(duck * np.where((at > 77.4) & (at < HIT[5]), -9.0, -5.0), .05, .3); gf = glide(duck * -4.0, .05, .3); up = np.where((at > HIT[4]) & (at < HIT[5]), db(6.0), np.where((at > HIT[3]) & (at < HIT[4]), db(2.5), 1.0))
    ex = lambda q: np.repeat(np.concatenate([q, np.full(N // H + 1 - len(q), q[-1])]), H)[:N, None].astype(np.float32); lin = lambda q: 10 ** (q / 20)
    mix = V * ex(up) * 1.05 + F * .8 * ex(lin(gf)) + M * ex(lin(gm)) + T * ex(lin(gt)); parts = dict(v=V, f=F * .8, m=M * ex(lin(gm)), t=T * ex(lin(gt)))
    mix[-int(.35 * SR):] *= np.linspace(1, 0, int(.35 * SR), dtype=np.float32)[:, None]; k = db(-13.6 - lufs(mix)); mix = limit(mix * k, .87).astype(np.float32); os.makedirs(f'{B_}/trailer', exist_ok=True); sf.write(f'{B_}/trailer/sound.wav', mix, SR, subtype='PCM_24')
    print(f'{len(mix) / SR:.2f} s, {lufs(mix):.1f} LUFS, peak {20 * np.log10(np.abs(mix).max()):.2f} dB, gain {20 * np.log10(k):.1f} dB, {time.time() - t0:.0f} s'); w = 2.5
    for i in range(int(END / w)): a, b = int(i * w * SR), int((i + 1) * w * SR); print(f'{i * w:5.1f}', ' '.join(f'{n}{20 * np.log10(np.sqrt((p[a:b] ** 2).mean()) + 1e-5):4.0f}' for n, p in parts.items()), f'| {20 * np.log10(np.sqrt((mix[a:b] ** 2).mean()) + 1e-5):4.0f}', end='   ' if i % 3 < 2 else '\n')
B_ = __import__('mix').B; from trailer_edl import B
if __name__ == '__main__': main(*sys.argv[1:3])
