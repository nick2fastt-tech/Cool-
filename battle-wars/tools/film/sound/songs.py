"""Own songs for the second version of the film: an opening number on the beat of the pictures and two pieces for the names.
songs.py own_open|own_end1|own_end2  ->  build/film/songs/<name>.wav"""
import sys, os, warnings
warnings.filterwarnings('ignore')
import soundfile as sf
from score import *
OUTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../build/film/songs')
BEAT = 0.4035  # the opening is cut to this beat
tr7 = lambda txt, n: ' '.join(w if w[0] in 'r|' else w for w in txt.split())


def band(c, H, t0, t1, big=1.0, walk=True):  # small swing band
    h = [x for x in H if t0 <= x[0] < t1]; c.bass('ab', h, '1:1 3:1 5:1 8:1' if walk else '1:1 5:1', 94, 29); swingkit(c, t0, t1, 72 + 8 * big); c.comp('pn', h, (0.5, 2.5) if big < 1 else (0.5, 1.5, 3.5), 0.35, 60, 55, 72); c.comp('gt', h, (0, 1, 2, 3), 0.3, 46, 52, 66); c.bells(t0, t1, 0.5, 0.8)
def sax(c, txt, t, v=84, t1=None, oct=0): c.mel(f'bs^{oct}', txt, t, v, t1=t1); c.mel(f'cl^{oct}', txt, t, v - 12, t1=t1)
def shout(c, H, t0, t1, v=92): h = [x for x in H if t0 <= x[0] < t1]; c.comp('tp', h, (1.5, 3), 0.35, v - 4, 65, 81); c.comp('tb hn', h, (1.5, 3), 0.35, v, 50, 67)
def fill(c, t): c.drum('brs', 38, 'xxXxXX', 1 / 3, 84, t - 2, t); c.drum('brs', 47, '..x.x.', 1 / 3, 80, t - 2, t)

HS = 'C:4 Am7:4 Dm7:4 G7:4'
def own_open(c):  # 34 bars: every picture change of the opening falls on a bar line
    c.sw = 0.3; c.tr = 2; n = c.n; H = c.H(HS, 0, 12) + c.H(HH, 12, 44) + c.H('F:4 F:4 C:4 C:4 Dm7:4 G7:4 C:4 G7:4', 44, 52) + c.H(HH, 52, 84) + c.H('F:4 G:4 Em7:4 Am7:4 Dm7:4 G7:4', 84, 100) + c.H(HH, 100, n)
    c.bells(0, 12, 0.5, 1.0); c.bass('ab', c.H(HS, 0, 12), '1:1 3:1 5:1 8:1', 90, 29); c.drum('brs', 42, '.x', 1, 60, 0, 12); c.mel('vi', 'G4:.5 A4:.5 C5:.5 D5:.5 E5:1 G5:1 E5:.5 D5:.5 C5:.5 A4:.5 G4:2 A4:.5 C5:.5 D5:.5 E5:.5 G5:1 A5:1', 0, 76); c.swell(8, 12, 84)
    band(c, H, 12, 44); sax(c, HM, 12, 86, 44); c.mel('gl', HM, 12, 52, oct=1, t1=44); shout(c, H, 12, 44, 80); c.crash(12, 86); fill(c, 44)
    band(c, H, 44, 52, 0.8); c.mel('vi', 'A5:1 G5:.5 F5:.5 A5:1 C6:1 G5:1 E5:.5 D5:.5 C5:2', 44, 80); c.pad('v1 v2 va', [x for x in H if 44 <= x[0] < 52], 60, 57, 81); fill(c, 52)
    band(c, H, 52, 84); c.mel('tp', HM, 52, 86, t1=84); c.mel('v1 v2^-1', X2('C5:1 D5:1 E5:2 F5:1 E5:1 D5:2 G5:2 E5:2 D5:4', 2), 52, 66, t1=84); c.comp('tb hn', [x for x in H if 52 <= x[0] < 84], (1.5, 3), 0.35, 82, 50, 67); c.crash(52, 92); fill(c, 84)
    band(c, H, 84, 100); c.mel('v1 fl', 'A4:1 C5:1 F5:2 G5:1 F5:.5 E5:.5 D5:2 E5:1 G5:1 B5:2 A5:3 G5:1', 84, 84, t1=100); c.pad('hn hn tb', [x for x in H if 84 <= x[0] < 100], 66, 50, 69); c.swell(96, 100, 104); c.roll('ti', 43, 96, 100, 40, 108); c.crash(100, 104)
    band(c, H, 100, n, 1.2); c.mel('v1 v2^-1 bs', HM, 100, 90, loop=True); c.mel('tp', HM, 100, 84, loop=True); shout(c, H, 100, n, 88); c.osti('gl', [x for x in H if x[0] >= 100], '0 2 4 5', 0.5, 79, 50, 6)


def groove2(c, h, t0, t1, k=1.0, fill_=True):  # laid-back pop beat
    c.drum('std', 36, 'X..x..x.X.x.....', 0.25, 78 + 10 * k, t0, t1); c.drum('std', 38, '....X.......X..o', 0.25, 72 + 10 * k, t0, t1); c.drum('std', 42, 'xoxoxoxoxoxoxoxo', 0.25, 48 + 8 * k, t0, t1); c.drum('std', 39, '....x.......x...', 0.25, 44 + 12 * k, t0, t1); c.bells(t0, t1, 0.5, 0.45 + 0.3 * k)
    c.bass('fb', h, '1:.75 1:.25 r:.5 5:.5 8:.5 5:.5 3:.5 5:.5', 88, 29); c.comp('pn', h, (0, 1.5, 2.5), 0.6, 60, 53, 70); c.comp('gt', h, (1, 3), 0.18, 58, 57, 74)
    if fill_: c.drum('std', 45, 'x.xx', 0.25, 78, t1 - 1, t1); c.drum('std', 38, 'xxXX', 0.25, 72, t1 - 1, t1)
V1 = 'E5:.5 G5:1 E5:.5 D5:1 C5:1 A4:.5 C5:1 D5:.5 E5:2 F5:.5 A5:1 G5:.5 E5:1 C5:1 D5:1.5 C5:.5 D5:2 E5:.5 G5:1 E5:.5 D5:1 C5:1 A4:.5 C5:1 A4:.5 G4:2 F4:.5 A4:1 C5:.5 D5:1 E5:1 C5:3 r:1'; V1H = 'C:4 Am7:4 F:2 C/E:2 G:4 C:4 Am7:2 C/G:2 F:2 G:2 C:4'
BR = 'A5:1.5 G5:.5 F5:1 E5:1 G5:1.5 F5:.5 E5:1 D5:1 F5:1.5 E5:.5 D5:1 C5:1 D5:4 A5:1.5 G5:.5 F5:1 A5:1 G5:1.5 E5:.5 C5:1 E5:1 D5:1 E5:1 F5:1 A5:1 G5:4'; BRH = 'F:4 Em7:4 Dm7:4 G7:4 F:4 Em7:2 Am7:2 Dm7:4 G7:4'
def tutti(c, m, h, t0, t1, v=88): c.mel('v1 v2^-1', m, t0, v, t1=t1); c.mel('tp', m, t0, v - 6, t1=t1); c.pad('hn hn tb', h, 64, 50, 69); c.pad('va vc', h, 56, 48, 65); c.mel('gl', m, t0, 48, oct=1, t1=t1); c.crash(t0, 96)
def plan(c, parts):  # [(beats, harmony, function)]
    t = 0
    for L, hh, f in parts:
        e = min(c.n, t + L); h = c.H(hh, t, e); f(h, t, e); t = e
        if t >= c.n: break
    return t
def ending(c, t): Z = c.H('F:2 G:2 C:8', t); c.pad('v1 v2 va hn hn tb ch', Z, 84, 50, 84); c.bass('cb fb', Z, '1:8', 84, 28); c.roll('ti', 43, t + 2, t + 4, 40, 104); c.crash(t + 4, 104); c.boom(t + 4, 104); c.osti('gl hp', Z, '0 2 4 5 4 2', 0.5, 72, 58, 6, 1.6, hi=100); c.bells(t, t + 6, 0.5, 0.8)
def own_end1(c):
    n = c.n; c.sw = 0.12; soft = lambda m, k: (lambda h, a, b: (groove2(c, h, a, b, 0.5), c.mel(k, m, a, 80, t1=b), c.pad('v1 v2 va', h, 44, 57, 79))); full = lambda m: (lambda h, a, b: (groove2(c, h, a, b, 1.1), tutti(c, m, h, a, b), shout(c, h, a, b, 76)))
    def intro(h, a, b): c.osti('gt', h, '0 2 3 2 4 3 2 3', 0.5, 50, 70, 10, 1.5); c.bells(a, b, 0.5, 0.7); c.mel('gl', 'G5:.5 E5:.5 C5:1 r:2 A5:.5 F5:.5 D5:1 r:2', a, 58, oct=1, loop=True, t1=b); c.drum('std', 39, '....x.......x...', 0.25, 60, a + 8, b); c.bass('fb', h, '1:3.5 5:.5', 80, 29)
    def march(h, a, b): c.tr = 5; g = c.H(QUH, a, b); groove2(c, g, a, b, 0.7); c.mel('bn^-1 tb^-1', QU, a, 86, t1=a + 16); c.mel('xy pc', QU, a + 16, 78, t1=b); c.tr = 0
    def solo(h, a, b): groove2(c, h, a, b, 0.6); c.mel('vi', 'G5:.5 A5:.5 C6:1 A5:.5 G5:.5 E5:1 D5:.5 E5:.5 G5:1 E5:2 F5:.5 A5:.5 C6:.5 A5:.5 G5:1 E5:1 D5:.5 E5:.5 D5:.5 B4:.5 G4:2 C5:.5 E5:.5 G5:.5 B5:.5 A5:1 G5:1 E5:.5 G5:.5 A5:.5 C6:.5 G5:2 A5:1 F5:1 G5:.5 F5:.5 D5:1 C5:4', a, 82, t1=b); c.pad('oo oo', h, 46, 57, 72)
    def hero(h, a, b): c.tr = -2; g = c.H(MTH + ' ' + MAH, a, b); groove2(c, g, a, b, 1.1); c.mel('tp hn^-1 v1', MT + ' ' + MA, a, 90, loop=True, t1=b); c.pad('v2 va vc', g, 58, 50, 72); c.crash(a, 98); c.tr = 0
    t = plan(c, [(16, V1H, intro), (32, V1H, soft(V1, 'cl')), (32, V1H, soft(V1, 'fl^0 vi')), (32, BRH, full(BR)), (32, V1H, full(V1)), (32, QUH, march), (32, V1H, solo), (32, BRH, soft(BR, 'sv')), (32, MTH, hero), (32, V1H, full(V1)), (max(8, n - 304 - 12), V1H, full(V1))]); ending(c, n - 12)
def own_end2(c):  # slow, warm, every beat in three; grows all the way
    n = c.n; tri = lambda h, a, b, v: (c.osti('pn', h, '0 1 2 3 2 1', 1 / 3, 52, v, 10, 1.4), c.bass('fb', h, '1:1.6667 5:.3333', 78, 29))
    def beat(a, b, k): c.drum('std', 36, 'X....xX.....', 1 / 3, 66 + 16 * k, a, b); c.drum('std', 38, '...X.....X..', 1 / 3, 58 + 18 * k, a, b); c.drum('std', 42, 'xoxxoxxoxxox', 1 / 3, 42 + 12 * k, a, b); c.bells(a, b, 1.0, 0.4 + 0.3 * k)
    def verse(m, k, lv): return lambda h, a, b: (tri(h, a, b, 50 + 8 * lv), beat(a, b, lv) if lv > 0.2 else None, c.mel(k, m, a, 78, t1=b), c.pad('v1 v2 va vc', h, 40 + 14 * lv, 50, 74))
    def big(m, up=0): return lambda h, a, b: (setattr(c, 'tr', up), tri(h, a, b, 60), beat(a, b, 1.0), tutti(c, m, h, a, b, 86), c.pad('ch ch oo', h, 66, 55, 77), c.bass('cb', h, '1:2 1:2', 66, 28), setattr(c, 'tr', 0))
    t = plan(c, [(8, HH, lambda h, a, b: tri(h, a, b, 54)), (32, HH, verse(HM, 'cl', 0.1)), (32, HH, verse(HM, 'sv', 0.4)), (32, BRH, verse(BR, 'fl v1', 0.7)), (32, HH, big(HM)), (32, HH, big(HM, 2)), (max(4, n - 168 - 12), BRH + ' ' + HH, big(BR + ' ' + HM, 2))]); c.tr = 2; ending(c, n - 12); c.tr = 0


SONG = {'own_open': (136 * BEAT, 60 / BEAT, 4, 'room', 0.44), 'own_end1': (195.0, 104, 4, 'room', 0.0), 'own_end2': (192.0, 64, 4, 'big', 0.0)}
if __name__ == '__main__':
    nm = sys.argv[1]; D, bpm, m, hl, off = SONG[nm]; c = Cue(D, bpm, m, seed=77); globals()[nm](c); x = play(c, hall(hl), 5.0); x *= 10 ** ((-14.5 - lufs(x)) / 20); x = limit(x, 0.86).astype(np.float32); x = np.concatenate([np.zeros((int(off * SR), 2), np.float32), x]); os.makedirs(OUTS, exist_ok=True); sf.write(f'{OUTS}/{nm}.wav', x, SR, subtype='FLOAT')
    p = blocks(x); e = -0.691 + 10 * np.log10(np.convolve(p, np.ones(40) / 40, 'valid')[::80] + 1e-9); print(f'{nm}: {len(x) / SR:.1f} s, {c.n} beats at {c.bpm:.1f}, {len(c.ev)} notes, {lufs(x):.1f} LUFS; every 8 s:', ' '.join(f'{v:.0f}' for v in e))
