"""Two new songs for the names at the end of movie 2, both on the beat of the dancers.
songs2.py two_end1|two_end2|two_end3  ->  build/film/songs/<name>.wav"""
from songs import *
VA = 'C5:.5 E5:.5 G5:.5 E5:1 D5:.5 C5:1 D5:.5 F5:.5 A5:.5 F5:1 E5:.5 D5:1 E5:1 G5:.5 A5:1 G5:.5 E5:1 D5:3 r:1 C5:.5 E5:.5 G5:.5 E5:1 D5:.5 C5:1 F5:.5 A5:.5 C6:.5 A5:1 G5:.5 F5:1 E5:1 D5:.5 C5:1 D5:.5 B4:1 C5:3 r:1'; VAH = 'C:4 Dm7:4 C/E:2 Am7:2 G:4 C:4 F:4 C/G:2 G7:2 C:4'
CH_ = 'G5:1.5 A5:.5 G5:1 E5:1 F5:1.5 G5:.5 F5:1 D5:1 E5:1.5 F5:.5 E5:1 C5:1 D5:2 G5:2 G5:1.5 A5:.5 C6:1 A5:1 G5:1.5 F5:.5 E5:1 D5:1 C5:1 E5:1 D5:1.5 C5:.5 C5:4'; CHH = 'C:4 Dm7:4 Am7:4 G:4 C:2 F:2 C/G:2 Am7:2 F:2 G7:2 C:4'
WA = 'E5:1 D5:.5 E5:1 G5:1.5 D5:3 C5:1 A4:1 B4:.5 C5:1 E5:1.5 D5:4 E5:1 D5:.5 E5:1 A5:1.5 G5:3 E5:1 F5:1 E5:.5 D5:1 B4:1.5 C5:4'; WAH = 'C:4 G/B:4 F:4 G:4 Am7:4 C/G:4 Dm7:2 G7:2 C:4'
WC = 'C6:1.5 B5:.5 G5:2 A5:1.5 G5:.5 E5:2 F5:1 G5:1 A5:1 C6:1 B5:1.5 A5:.5 G5:2 C6:1.5 B5:.5 G5:2 A5:1.5 C6:.5 E6:2 D6:1 C6:1 B5:1 D6:1 C6:4'; WCH = 'C:4 Am7:4 F:4 G:4 C/E:4 F:2 Am:2 G:4 C:4'


def funk(c, h, t0, t1, k=1.0, fill_=True):  # a party beat with a walking bass
    c.drum('std', 36, 'X..x..X.X..x..x.', 0.25, 80 + 10 * k, t0, t1); c.drum('std', 38, '....X..o.o..X..o', 0.25, 76 + 10 * k, t0, t1); c.drum('std', 42, 'xoXoxoXoxoXoxoXo', 0.25, 50 + 8 * k, t0, t1); c.drum('std', 39, '....X.......X...', 0.25, 56 + 14 * k, t0, t1)
    c.bass('fb', h, '1:.5 1:.25 r:.25 8:.25 r:.25 5:.5 1:.5 r:.25 3:.25 5:.5 8:.5', 92, 29); c.comp('gt', h, (0.5, 1.25, 2.5, 3.25), 0.15, 58, 60, 77); c.comp('pn', h, (0, 1.75, 2.75), 0.35, 62, 55, 72)
    if fill_: c.drum('std', 45, 'x.xX', 0.25, 84, t1 - 1, t1); c.drum('std', 38, 'xXxX', 0.25, 78, t1 - 1, t1)
def anthem(c, h, t0, t1, k=1.0):  # four on the floor, with claps
    c.drum('std', 36, 'X...X...X...X...', 0.25, 76 + 12 * k, t0, t1); c.drum('std', 38, '....X.......X...', 0.25, 62 + 18 * k, t0, t1); c.drum('std', 42, '..x...x...x...x.', 0.25, 54 + 10 * k, t0, t1); c.drum('std', 39, '....x.......x..x', 0.25, 50 + 16 * k, t0, t1); c.bells(t0, t1, 0.5, 0.35 + 0.3 * k)
    c.bass('fb', h, '1:.5 1:.5 8:.5 1:.5 5:.5 1:.5 8:.5 5:.5', 86, 29); c.osti('pn', h, '0 2 4 2 3 2 4 2', 0.5, 58, 58, 8, 1.2)


def two_end1(c):  # party in the middle of the night
    n = c.n; c.sw = 0.1; one = lambda m, k, lv: (lambda h, a, b: (funk(c, h, a, b, lv), c.mel(k, m, a, 82, t1=b), c.pad('v1 v2 va', h, 40 + 14 * lv, 57, 79))); full = lambda m, up=0: (lambda h, a, b: (setattr(c, 'tr', up), funk(c, h, a, b, 1.15), tutti(c, m, h, a, b, 90), shout(c, h, a, b, 80), setattr(c, 'tr', 0)))
    def intro(h, a, b): c.drum('std', 39, 'X...X...X...X.X.', 0.25, 66, a, b); c.drum('std', 36, 'X.....x.X.....x.', 0.25, 82, a + 4, b); c.bass('fb', h, '1:.5 1:.25 r:.25 8:.25 r:.25 5:.5 1:.5 r:.25 3:.25 5:.5 8:.5', 90, 29); c.comp('gt', [x for x in h if x[0] >= a + 8], (0.5, 1.25, 2.5, 3.25), 0.15, 56, 60, 77); c.swell(b - 4, b, 92)
    def robot(h, a, b): c.drum('std', 42, 'x.x.x.x.x.x.x.x.', 0.25, 52, a, b); c.drum('std', 36, 'X.......X.......', 0.25, 78, a, b); c.mel('gl', VA, a, 74, oct=1, t1=b); c.mel('xy', VA, a, 62, t1=b); c.bass('ab', h, '1:1 5:1 3:1 5:1', 78, 29); c.roll('ti', 43, b - 2, b, 40, 96)
    def hero(h, a, b): c.tr = -2; g = c.H(' '.join([MTH, MAH]), a, b); funk(c, g, a, b, 1.1); c.mel('tp hn^-1 v1', ' '.join([MT, MA]), a, 92, loop=True, t1=b); c.pad('v2 va vc', g, 58, 50, 72); c.crash(a, 98); c.tr = 0
    def march(h, a, b): c.tr = 5; g = c.H(QUH, a, b); funk(c, g, a, b, 0.7); c.mel('bn^-1 tb^-1', QU, a, 88, t1=a + 16); c.mel('xy pc', QU, a + 16, 80, t1=b); c.tr = 0
    t = plan(c, [(16, VAH, intro), (32, VAH, one(VA, 'cl', 0.5)), (32, VAH, one(VA, 'fl^0 vi', 0.8)), (32, CHH, full(CH_)), (32, VAH, robot), (32, MTH, hero), (32, QUH, march), (32, CHH, full(CH_)), (32, VAH, one(VA, 'sv vi', 1.0)), (32, CHH, full(CH_, 2))]); c.tr = 2; ending(c, n - 12); c.tr = 0
def two_end2(c):  # nobody has to be alone: one voice, then two, then everybody
    n = c.n; c.sw = 0.0
    def verse(m, k, lv): return lambda h, a, b: (c.osti('pn', h, '0 2 4 2 3 2 4 2', 0.5, 58, 50 + 8 * lv, 8, 1.4), c.bass('fb', h, '1:2 5:1 8:1', 76, 29), anthem(c, h, a, b, lv) if lv > 0.4 else None, c.mel(k, m, a, 80, t1=b), c.pad('v1 v2 va vc', h, 42 + 14 * lv, 50, 74))
    def big(m, up=0, k=1.0): return lambda h, a, b: (setattr(c, 'tr', up), anthem(c, h, a, b, k), tutti(c, m, h, a, b, 86), c.pad('ch ch oo', h, 68, 55, 77), c.bass('cb', h, '1:2 1:2', 66, 28), setattr(c, 'tr', 0))
    def hero(h, a, b): c.tr = -2; g = c.H(' '.join([MTH, MAH]), a, b); anthem(c, g, a, b, 0.6); c.mel('hn', ' '.join([MT, MA]), a, 86, oct=-1, t1=b, loop=True); c.pad('v1 v2 va vc', g, 54, 50, 74); c.roll('ti', 43, b - 4, b, 40, 104); c.tr = 0
    t = plan(c, [(16, WAH, lambda h, a, b: (c.osti('pn', h, '0 2 4 2 3 2 4 2', 0.5, 58, 52, 8, 1.4), c.mel('gl', 'G5:1 E5:1 C6:2 B5:1 G5:1 D5:2', a, 52, oct=0, loop=True, t1=b))), (32, WAH, verse(WA, 'cl', 0.1)), (32, WAH, verse(WA, 'sv', 0.5)), (32, WCH, big(WC, 0, 0.8)), (32, WAH, verse(WA, 'fl v1', 0.7)), (32, WCH, big(WC)), (32, MTH, hero), (32, WCH, big(WC, 2)), (32, WAH, big(WA, 2)), (32, HH, big(HM, 2)), (32, WCH, big(WC, 2, 1.1)), (32, WCH, big(WC, 2, 1.1))]); c.tr = 2; ending(c, n - 12); c.tr = 0

def two_end3(c):  # the same song a little shorter and at the speed of the second dance of the new credits (82 beats a minute)
    n = c.n; c.sw = 0.0
    def verse(m, k, lv): return lambda h, a, b: (c.osti('pn', h, '0 2 4 2 3 2 4 2', 0.5, 58, 50 + 8 * lv, 8, 1.4), c.bass('fb', h, '1:2 5:1 8:1', 76, 29), anthem(c, h, a, b, lv) if lv > 0.4 else None, c.mel(k, m, a, 80, t1=b), c.pad('v1 v2 va vc', h, 42 + 14 * lv, 50, 74))
    def big(m, up=0, k=1.0): return lambda h, a, b: (setattr(c, 'tr', up), anthem(c, h, a, b, k), tutti(c, m, h, a, b, 86), c.pad('ch ch oo', h, 68, 55, 77), c.bass('cb', h, '1:2 1:2', 66, 28), setattr(c, 'tr', 0))
    def hero(h, a, b): c.tr = -2; g = c.H(' '.join([MTH, MAH]), a, b); anthem(c, g, a, b, 0.6); c.mel('hn', ' '.join([MT, MA]), a, 86, oct=-1, t1=b, loop=True); c.pad('v1 v2 va vc', g, 54, 50, 74); c.roll('ti', 43, b - 4, b, 40, 104); c.tr = 0
    plan(c, [(28, WAH, lambda h, a, b: (c.osti('pn', h, '0 2 4 2 3 2 4 2', 0.5, 58, 52, 8, 1.4), c.mel('gl', 'G5:1 E5:1 C6:2 B5:1 G5:1 D5:2', a, 52, oct=0, loop=True, t1=b))), (32, WAH, verse(WA, 'cl', 0.1)), (32, WAH, verse(WA, 'sv', 0.5)), (32, WCH, big(WC, 0, 0.8)), (32, MTH, hero), (32, WCH, big(WC, 2)), (32, HH, big(HM, 2)), (32, WCH, big(WC, 2, 1.1))]); c.tr = 2; ending(c, n - 12); c.tr = 0

SONG = {'two_end1': (316 * 60 / 88.0, 88.0, 4, 'room', 0.0), 'two_end2': (380 * 0.625, 96.0, 4, 'big', 0.0), 'two_end3': (264 * 60 / 82.0, 82.0, 4, 'big', 0.0)}
if __name__ == '__main__':
    nm = sys.argv[1]; D, bpm, m, hl, off = SONG[nm]; c = Cue(D, bpm, m, seed=78); globals()[nm](c); x = play(c, hall(hl), 5.0); x *= 10 ** ((-14.5 - lufs(x)) / 20); x = limit(x, 0.86).astype(np.float32); os.makedirs(OUTS, exist_ok=True); sf.write(f'{OUTS}/{nm}.wav', x, SR, subtype='FLOAT')
    p = blocks(x); e = -0.691 + 10 * np.log10(np.convolve(p, np.ones(40) / 40, 'valid')[::80] + 1e-9); print(f'{nm}: {len(x) / SR:.1f} s, {c.n} beats at {c.bpm:.1f}, {len(c.ev)} notes, {lufs(x):.1f} LUFS; every 8 s:', ' '.join(f'{v:.0f}' for v in e))
