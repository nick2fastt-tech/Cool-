"""The music of the film. Every cue name used in the scenes is a small composition that fits its place to the beat.
All themes are original. score.py <cue> <seconds> [out.wav] plays one of them."""
import sys, hashlib
from orch import *

# ---- themes
TH = 'D5:.5 D5:.25 F5:.5 E5:.25 D5:.5 C5:.5 C5:.25 D5:.5 E5:.75 A5:.5 G5:.25 F5:.5 E5:.25 D5:.5 E5:1 C#5:1'; THH = 'Dm:2 C:2 Bb:2 A:2'
AN = 'A5:.5 A5:.25 C6:.5 Bb5:.25 A5:.5 G5:.5 F5:.25 G5:.5 A5:.75 Bb5:.5 A5:.25 G5:.5 F5:.25 E5:.5 G5:1 E5:.5 C5:.5'; ANH = 'F:2 C:2 Gm:2 C:2'
MT = 'D5:.5 D5:.25 F#5:.5 E5:.25 D5:.5 C#5:.5 C#5:.25 D5:.5 E5:.75 A5:.5 G5:.25 F#5:.5 E5:.25 D5:.5 E5:1 A4:1'; MTH = 'D:2 A/C#:2 Bm:2 A:2'
MA = 'A5:.5 A5:.25 B5:.5 A5:.25 F#5:.5 G5:.5 F#5:.25 G5:.5 A5:.75 B5:.5 A5:.25 G5:.5 F#5:.25 E5:.5 F#5:1 D5:1'; MAH = 'D:2 G:2 Em:2 D:2'
HM = 'E5:1 G5:1 D5:1.5 C5:.5 A4:1 C5:1 G4:2 F4:1 A4:1 C5:1.5 D5:.5 E5:2 D5:2 E5:1 G5:1 D5:1.5 C5:.5 A4:1 C5:1 E5:2 D5:1 C5:1 B4:1.5 C5:.5 C5:4'
HH = 'C:2 G/B:2 Am:2 C/G:2 F:2 Dm:2 C/G:2 G:2 C:2 G/B:2 Am:2 F:2 Dm7:2 G:2 C:4'
HN = 'C5:1 E5:1 B4:1.5 A4:.5 F4:1 A4:1 E4:2 D4:1 F4:1 A4:1.5 B4:.5 C5:2 B4:2 C5:1 E5:1 B4:1.5 A4:.5 F4:1 A4:1 C5:2 B4:1 A4:1 G#4:1.5 A4:.5 A4:4'
HNH = 'Am:2 Em/G:2 F:2 C/E:2 Dm:2 F:2 Am/E:2 E:2 Am:2 Em/G:2 F:2 F:2 Dm6:2 E7:2 Am:4'
BL = 'A4:2 B4:1 C5:2 B4:1 G#4:2 A4:1 E4:3 F4:2 A4:1 D5:2 B4:1 C5:1 B4:1 G#4:1 A4:3'; BLH = 'Am:3 F/A:3 E/G#:3 Am/E:3 F:3 Dm6:3 E7:3 Am:3'
QU = 'D4:.5! G4:.5! G4:.5! A4:.25 Bb4:.25 C5:.5! Bb4:.5! A4:.5! G4:.5! F#4:.5! A4:.5! D5:1 G4:.5! D4:.5! G4:1 Bb4:.5! D5:.5! D5:.5! Eb5:.25 D5:.25 C5:.5! A4:.5! F4:1 Bb4:.5! A4:.5! G4:.5! F#4:.5! G4:1 G4:.5! r:.5'
QUH = 'Gm:2 Cm:2 D:2 Gm:2 Bb:2 F:2 Gm:1 D:1 Gm:2'
FL = 'A4:1 D5:2 E5:1 F#5:3 E5:.5 D5:.5 B5:2 A5:1 F#5:1 E5:4 A4:1 D5:2 E5:1 F#5:2 A5:2 B5:1 A5:1 G5:1 E5:1 D5:4'; FLH = 'D:4 Bm:4 G:4 A:4 D:4 F#m:4 G:2 A:2 D:4'
FW = 'A4:1 D5:1.5 C5:.5 Bb4:1 A4:2 F4:2 G4:1 Bb4:1.5 A4:.5 G4:1 A4:4 D5:1 F5:1.5 E5:.5 D5:1 C5:2 A4:2 Bb4:1 A4:1 G4:1 E4:1 D4:4'; FWH = 'Dm:4 F/C:4 Gm/Bb:4 A:4 Bb:4 F/A:4 Gm:2 A7:2 Dm:4'
MS = 'C4:.5! F4:.5! A4:.5! C5:.5! B4:.5! C5:.5! r:1 D5:.5! C5:.5! A4:.5! F4:.5! G4:1 r:1 C4:.5! E4:.5! G4:.5! Bb4:.5! A4:.5! Bb4:.5! r:1 C5:.5! Bb4:.5! G4:.5! E4:.5! F4:1 r:1'; MSH = 'F:4 F:2 C:2 C7:4 C7:2 F:2'
SC = 'G5:.25 F#5:.25 G5:.25 A5:.25 B5:.5! G5:.5! D5:.5! B4:.5! D5:.5! G5:.5! A5:.25 G#5:.25 A5:.25 B5:.25 C6:.5! A5:.5! F#5:.5! D5:.5! F#5:.5! A5:.5! C6:.25 B5:.25 A5:.25 G5:.25 F#5:.5! A5:.5! D5:.5! E5:.5! F#5:.5! A5:.5! G5:.5! B5:.5! A5:.5! F#5:.5! G5:1 r:1'; SCH = 'G:4 D7:4 D7:4 C:1 D:1 G:2'
SN = 'G5:.25 F#5:.25 G5:.25 A5:.25 Bb5:.5! G5:.5! D5:.5! Bb4:.5! D5:.5! G5:.5! A5:.25 G#5:.25 A5:.25 Bb5:.25 C6:.5! A5:.5! F#5:.5! D5:.5! F#5:.5! A5:.5! C6:.25 Bb5:.25 A5:.25 G5:.25 F#5:.5! A5:.5! D5:.5! Eb5:.5! F#5:.5! A5:.5! G5:.5! Bb5:.5! A5:.5! F#5:.5! G5:1 r:1'; SNH = 'Gm:4 D7:4 D7:4 Cm:1 D:1 Gm:2'
X2 = lambda s, k=2: ' '.join(n if '|' in n else f"{n.split(':')[0]}:{float(n.split(':')[1].rstrip('!')) * k}{'!' if n.endswith('!') else ''}" for n in s.split())  # the same tune, k times as slow


# ---- building blocks
def warm(c, H, v=58, lo=52, hi=76, sw=(0.7, 1.0)): c.pad('v1 v2 va vc', H, v, lo, hi); c.dyn('v1 v2 va vc', [(0, sw[0]), (c.n * 0.6, sw[1]), (c.n, sw[1] * 0.92)])
def low(c, H, v=66, pat='1:4'): c.bass('cb', H, pat, v, 28); c.bass('vc', H, pat, v - 6, 40)
def drive(c, H, v=74, lo=50, step=0.25): c.osti('vaf v2f', H, '0 1 2 1 3 1 2 1', step, lo + 5, v, 14); c.osti('vcf', H, '0 0 2 0 0 0 1 0', step, 40, v + 2, 16); c.bass('cbf', H, '1:.5! 1:.5! 1:.5! 5:.5!', v + 4, 28)
def war(c, t0=0, t1=None, v=88, hat=True):  # fight drums
    c.drum('tk', 41, 'X..x..x.X..x..xx', 0.25, v, t0, t1); c.drum('bd', 36, 'X.......X...x...', 0.25, v, t0, t1); c.drum('kit', 38, '....x..o....x.oo', 0.25, v - 14, t0, t1)
    if hat: c.drum('dr', 42, 'xoooxoooxoooxoxo', 0.25, v - 34, t0, t1); c.drum('dr', 36, 'X.....x.X.x.....', 0.25, v - 10, t0, t1); c.drum('dr', 38, '....X.......X...', 0.25, v - 12, t0, t1)
def swingkit(c, t0=0, t1=None, v=74): c.drum('brs', 51, 'x.xo', 0.5, v - 6, t0, t1); c.drum('brs', 36, 'x...o...', 0.5, v - 10, t0, t1); c.drum('brs', 38, '..x...x.', 0.5, v - 8, t0, t1); c.drum('brs', 44, '..x.', 0.5, v - 16, t0, t1)
def brass(c, H, v=88, d=0.4, beats=(0, 1.5, 3)): c.comp('tp', H, beats, d, v - 6, 62, 78); c.comp('hn tb^-1', H, beats, d, v, 53, 67)
def horns(c, txt, t0=0, v=88, **k): return c.mel('hn^-1 tb^-1', txt, t0, v, **k)
def button(c, sym, v=104, t=None):  # last chord with everything
    t = c.n - 1 if t is None else t; c.stab(t, sym, v, 0.9); c.boom(t, v); c.crash(t, v - 6)
def climb(c, t0, t1, root=38, v=72):  # chromatic climb of trembling strings
    n = max(2, int((t1 - t0) // 2)); L = (t1 - t0) / n
    for i in range(n):
        m = root + i
        for k, o in (('cbt', -0), ('vct', 12), ('vat', 19), ('v2t', 27), ('v1t', 36)): c.add(k, t0 + i * L, L * 1.03, m + o, v + 14 * i / n)
        c.add('tb', t0 + i * L, L * 0.9, m + 12, v - 14 + 30 * i / n); c.add('hn', t0 + i * L, L * 0.9, m + 19, v - 12 + 30 * i / n)
    c.dyn('cbt vct vat v2t v1t tb hn', [(t0, 0.4), (t1, 1.0)]); c.roll('ti', 38, max(t0, t1 - 6), t1, 24, 104); c.swell(max(t0, t1 - 5), t1, 100)
def glint(c, H, t0=0, t1=None, v=54, k='ce'): h = [x for x in H if x[0] >= t0 and (t1 is None or x[0] < t1)]; c.osti(k, h, '0 2 1 3 2 4 3 5', 0.5, 72, v, 6, 1.4)


# ---- sky and flying
def flight_calm(c): c.tr = 2; H = c.H(HH); warm(c, H, 54); c.bass('cbp', H, '1:2 5:2', 72); c.osti('hp', H, '0 1 2 3 4 3 2 1', 0.5, 52, 58, 8, 1.6); c.mel('fl', HM, 4, 78, t1=36); c.mel('cl^-1', HM, 36, 74); c.mel('v1^0 fl', HM, 68, 66, loop=True); c.bells(0, None, 0.5, 0.5); c.mel('gl', 'r:3 G5:.5 C6:.5', 0, 50, oct=1, loop=True)
def flight_joy(c):
    H = c.H(FLH); c.pad('v2 va vc', H, 64, 50, 72); c.osti('v2f vaf', H, '0 2 4 2 3 2 4 2', 0.25, 57, 62, 14); c.bass('cb tu', H, '1:1.5 1:.5 5:1 1:1', 78, 28); c.mel('v1 hn^-1', FL, 0, 92, loop=True); c.mel('tp', FL, 16, 74, loop=True) if c.n > 20 else None; c.mel('fl pc', FL, 0, 66, loop=True, oct=0)
    c.drum('ti', 38, 'X.....x.X...x.x.', 0.25, 84); c.drum('kit', 38, 'x.oox.oox.oox.xo', 0.25, 56); c.bells(0, None, 0.5, 0.9); [c.crash(t, 92) for t in range(0, c.n, 16)]; c.osti('gl', H, '0 2 4 5', 0.5, 79, 52, 6)
def flight_city(c): H = c.H(FLH); warm(c, H, 52, 50, 74, (0.6, 0.95)); c.osti('hp', H, '0 2 4 5 6 5 4 2', 0.5, 45, 62, 8, 1.8); c.mel('ob', FL, 4, 72, t1=36); c.mel('oo^-1', FL, 4, 62, loop=True); c.bass('cb', H, '1:4', 60, 28); glint(c, H, 0, None, 44)
def launch(c): c.mel('v1f v2f^-1 fl', 'A4:.25 B4:.25 C#5:.25 D5:.25 E5:.25 F#5:.25 G5:.25 A5:.25', 0, 90, loop=True, t1=c.n - 1); H = c.H('A7:9'); c.pad('hn hn tb tp', H, 84, 50, 74); c.dyn('hn tb tp', [(0, 0.4), (c.n, 1)]); c.roll('ti', 45, 0, c.n, 40, 110); c.swell(0, c.n, 108)
def power_up(c):
    n = c.n; H = c.H(f'Bb:{n / 4} C:{n / 4} D:{n / 4} E:{n / 4}'); c.pad('v1t v2t vat vct', H, 78, 52, 80); c.dyn('v1t v2t vat vct', [(0, 0.35), (n, 1)]); c.pad('hn hn tb', H, 80, 50, 69); c.dyn('hn tb', [(0, 0.3), (n, 1)]); c.bass('cbt tu', H, '1:4', 84, 28)
    t, i = 0.0, 0
    while t < n: d = 0.5 - 0.375 * t / n; h = next(x for x in reversed(H) if x[0] <= t + 1e-6); q = c.tones(h, 60, 96); c.add('ce', t, d, q[i % len(q)], 60 + 40 * t / n); c.add('hp', t, d, q[i % len(q)] - 12, 60 + 40 * t / n); t += d; i += 1
    c.roll('ti', 38, n * 0.3, n, 26, 112); c.swell(n * 0.4, n, 112)
def sleigh_reveal(c): H = c.H('D:4 E/D:4 G/D:4 D:4'); warm(c, H, 56, 54, 79, (0.9, 0.5)); c.osti('hp', H, '0 1 2 3 4 5 6 7', 0.25, 50, 62, 6, 2, hi=86); c.mel('hn^-1', 'A4:1 D5:2 E5:1 F#5:4', 0, 78); c.mel('ce^1', 'r:8 A5:1 F#5:1 E5:1 D5:1 F#5:4', 0, 60, loop=True); c.bells(0, 8, 0.5, 0.7); c.bass('cbp', H, '1:4', 66)
def castle_reveal(c):
    H = c.H('Dm:3 Bbm/Db:3 Dm:3 F#m/C#:3 Dm:3 Bbm:3 Gm:3 A7:3'); c.pad('ch ch oo', H, 78, 55, 77); c.pad('tb tb hn', H, 84, 45, 64); c.bass('cbt tu', H, '1:3', 86, 26); c.pad('v1t v2t vat', H, 62, 60, 84); c.osti('ce', H, '3 . 5 . 4 .', 0.5, 72, 50, 4)
    q = c.n * 0.33; c.dyn('ch oo tb hn cbt tu v1t v2t vat', [(0, 0.55), (q * 0.55, 1.0), (q, 0.62), (c.n * 0.6, 0.42), (c.n, 0.36)]); c.boom(0, 104); c.boom(6, 96); c.roll('ti', 38, 0, 3, 90, 40)

# ---- danger and fights
def danger_rise(c):
    n = c.n
    if n <= 22: climb(c, 0, n); c.drum('bd', 36, 'X.x.....', 0.5, 74, 0, n - 4); c.drum('tk', 41, 'xxxxxxxx', 0.25, 78, n - 4, n); return
    a = n - 14; H = c.H('Dm:8 Bb/D:8 Edim/D:8 Dm:8', 0, a); c.osti('vcf cbf^-1', H, '0 0 1 0 2 0 1 0', 0.5, 38, 66, 12); c.mel('vaf', 'D4:.5! D4:.5! Eb4:.5! D4:.5! F4:.5! D4:.5! Eb4:.5! D4:.5!', 0, 58, loop=True, t1=a); c.pad('v1t v2t', H, 50, 69, 86); c.pad('hn tb', H, 66, 48, 62); c.dyn('hn tb', [(0, 0.3), (a, 0.95)]); c.dyn('v1t v2t', [(0, 0.4), (a, 0.9)])
    c.drum('bd', 36, 'X.x.....', 0.5, 80, 0, a); c.drum('tk', 41, 'x...x...x..xx.x.', 0.25, 70, a * 0.4, a); climb(c, a, n)
def fight(c, start='A', fun=True):
    n = c.n; t, i = 0, 0; plan = {'A': ['A', 'B', 'R', 'A2', 'M', 'B2']}[start]
    while t < n - 1e-6:
        L = min(16 if n > 40 else 8, n - t); p = plan[i % len(plan)]; e = t + L; tr = 2 if i % 6 in (3, 4, 5) else 0; c.tr = tr
        if p in ('A', 'A2'): H = c.H(THH, t, e); drive(c, H); c.mel('tp hn^-1', TH, t, 94, loop=True, t1=e); c.mel('tb^-2', TH, t, 82, loop=True, t1=e); c.mel('v1f', TH, t, 84, loop=True, t1=e); (c.mel('pc fl', TH, t, 62, loop=True, t1=e, oct=0) if p == 'A2' else None)
        if p in ('B', 'B2'): H = c.H(ANH, t, e); drive(c, H, 72); c.mel('v1f v2f^-1', AN, t, 92, loop=True, t1=e); c.mel('hn^-1', AN, t, 86, loop=True, t1=e); brass(c, H, 82, 0.35)
        if p == 'R': H = c.H('Dm:4 Eb/D:4', t, e); c.osti('vcf cbf^-1', H, '0 0 . 0 2 . 0 1', 0.25, 38, 84, 16); c.osti('vaf v2f', H, '0 . 2 0 . 2 1 .', 0.25, 57, 70, 14); brass(c, H, 92, 0.3, (0, 0.75, 1.5, 3)); c.mel('xy', 'r:2 A5:.25 D6:.25 A5:.25 F5:.25 r:1', t, 78, loop=True, t1=e) if fun else None
        if p == 'M': H = c.H(MTH, t, e); drive(c, H, 72); c.mel('tp hn^-1', MT, t, 96, loop=True, t1=e); c.mel('v1f fl', MT, t, 84, loop=True, t1=e, oct=0); c.bells(t, e, 0.5, 0.8)
        war(c, t, e); c.crash(t, 104); c.boom(t, 108); c.drum('dr', 47, '............xxXX', 0.25, 84, e - 4, e) if L >= 8 else None; t = e; i += 1
    c.tr = 0
def fight_one(c): fight(c)
def fight_go(c):
    if c.n > 14: return fight(c)
    H = c.H(THH); drive(c, H, 80); horns(c, TH, 0, 98); c.mel('tp v1f', TH, 0, 94); war(c); c.crash(0, 108); c.boom(0, 112); c.swell(c.n - 3, c.n, 108)
def chase(c):
    n = c.n; H = c.H('Dm:4 Dm:4 Bb:4 A:4 Gm:4 Dm:4 Eb:4 A:4'); c.osti('vaf v2f', H, '0 1 2 3 2 1 2 1', 0.25, 57, 78, 16); c.osti('vcf cbf^-1', H, '0 0 2 0', 0.5, 38, 86, 14); war(c, 0, n, 92); c.crash(0, 108); c.boom(0, 112)
    t = 0; seq = [('tp hn^-1 v1f', TH), ('v1f v2f^-1 hn^-1', AN)]; i = 0; c.mel('tb^-1 hn^-1', 'D4:1.5 Eb4:.5 F4:1.5 E4:.5 D4:3 r:1', 0, 90)
    t = 8
    while t < n: k, m = seq[i % 2]; H2 = c.H(THH if i % 2 == 0 else ANH, t, min(n, t + 8)); c.mel(k, m, t, 94); c.comp('tb^-1 tu^-2', H2, (0, 1.5, 3), 0.35, 88, 53, 67); c.crash(t, 96) if i % 2 == 0 else None; t += 8; i += 1
def chase_fun(c):
    n = c.n; H = c.H(SNH); c.mel('xy pc', SN, 0, 80, loop=True); c.mel('v1p cl', SN, 0, 84, loop=True, oct=0); c.bass('cbp bn tu', H, '1:1! 5:1!', 86, 31); c.comp('v2p vap', H, (0.5, 1.5, 2.5, 3.5), 0.25, 82, 57, 72); c.drum('std', 42, 'x.xo', 0.25, 50); c.drum('brs', 38, '..x...xo', 0.25, 72); c.drum('wb', 72, 'x..x..x.', 0.25, 62)
    for t in range(16, n, 32): horns(c, 'G4:.5! r:.5 G4:.5! r:.5 Bb4:.5! A4:.5! G4:.5! D4:.5!', t, 90); c.crash(t, 90)
    if n > 40: c.osti('vaf v2f', [h for h in H if h[0] >= 32], '0 1 2 1', 0.25, 57, 62, 12)
def crash(c): n = c.n; [c.mel(k, 'D6:.25 C#6:.25 C6:.25 B5:.25 Bb5:.25 A5:.25 Ab5:.25 G5:.25 F#5:.25 F5:.25 E5:.25 Eb5:.25 D5:.25 C#5:.25 C5:.25 B4:.25', 0, v, oct=o) for k, v, o in (('v1f', 90, 0), ('v2f', 84, -1), ('tp', 84, -1), ('tb', 90, -2))]; h = c.H(f'Dm:{n}'); c.pad('vct cbt vat', h, 78, 34, 60); c.dyn('vct cbt vat', [(0, 1), (4, 0.9), (n, 0.25)]); c.stab(4, 'Dm', 112, 1.5); c.boom(4, 116); c.crash(4, 110); c.roll('ti', 38, 0, 4, 60, 112); [c.boom(4 + 3 * i, 92 - 9 * i) for i in range(1, 6)]
def sting_low(c): n = c.n; h = c.H(f'Dm:{n}'); c.pad('vct cbt', h, 74, 33, 50); c.pad('tb bn', h, 62, 44, 58); c.add('va', 0, n, 58, 52); c.add('v2', 0, n, 69, 44); c.dyn('vct cbt tb bn va v2', [(0, 0.5), (1.5, 1.0), (n, 0.25)]); c.add('pn', 0, 4, 26, 84); c.add('pn', 0, 4, 38, 78); c.boom(0, 72); [c.add('ce', 2 + 2 * i, 2, m, 56) for i, m in enumerate((82, 81, 77, 76))]

# ---- the cold man
def bleak_theme(c):
    n = c.n; H = c.H(BLH); c.mel('ce', 'E6:1 B5:1 B5:1', 0, 52, loop=True); c.drum('wb', 84, 'xoo', 1, 46); c.bass('cbp', H, '1:3', 82, 28); c.comp('vap v2p', H, (1, 2), 0.3, 58, 55, 69, 3); c.pad('v1 v2 va', H, 40, 64, 84); c.dyn('v1 v2 va', [(0, 0.35), (n * 0.7, 0.8), (n, 0.5)])
    c.mel('cl^-1 bn^-1', BL, 0, 84); (c.mel('sc^-1 hn^-1', BL, 24, 80), c.mel('eh', BL, 48, 78), c.mel('oo', BL, 48, 60, oct=0), c.mel('v1', BL, 72, 74, loop=True)); c.pad('oo oo', [h for h in H if h[0] >= 24], 48, 57, 72); c.bass('cb', [h for h in H if h[0] >= 24], '1:3', 60, 28)
def sneak(c):
    H = c.H('Dm:4 Dm:4 Gm:4 A7:4'); c.mel('cbp vcp', 'D3:.5! r:.5 A3:.5! r:.5 Ab3:.5! r:.5 F3:.5! r:.5 D3:.5! r:.5 F3:.5! E3:.5! D3:.5! r:1.5 G3:.5! r:.5 D4:.5! r:.5 C#4:.5! r:.5 Bb3:.5! r:.5 A3:.5! r:.5 C#4:.5! E4:.5! A3:.5! r:1.5', 0, 86, loop=True, oct=-1)
    c.mel('bn^-1', 'r:8 D4:.5 F4:.5! A4:1 G#4:.5 A4:.5! r:1 G4:.5 E4:.5! C#4:1 D4:.5! r:1.5', 0, 76, loop=True); c.mel('ce', 'r:4 A5:.5 r:.5 Bb5:.5 r:.5 A5:1 r:1', 0, 54, loop=True); c.drum('wb', 76, 'x...o...x.o.o...', 0.5, 56); c.comp('v2p vap', H, (1.5, 3.5), 0.25, 56, 60, 72); c.add('v1t', 0, c.n, 81, 30); c.dyn('v1t', [(0, 0.3), (c.n, 0.6)])

# ---- the little commander
def quozz_march(c):
    H = c.H(QUH); L = 16; c.bass('tu cbp', H, '1:1! 5:1!', 92, 29); c.comp('hn', H, (0.5, 1.5, 2.5, 3.5), 0.25, 64, 53, 66); c.comp('v2p vap', H, (0.5, 1.5, 2.5, 3.5), 0.25, 72, 57, 70); c.drum('sn', 38, 'X..xX.xxX..xXoxo', 0.25, 72); c.drum('kit', 36, 'x.......x.......', 0.25, 84); c.drum('kit', 49, '........o.......', 0.25, 54)
    for i, t in enumerate(range(0, c.n, L)): k, v = [('bn^-1 tb^-1', 90), ('pc cl', 84), ('tp tb^-1', 90), ('xy pc bn^-1', 84)][i % 4]; c.mel(k, QU, t, v); (c.mel('v1p', QU, t, 80) if i % 2 else None)
    c.crash(0, 88)
def tiny(c): c.tr = 5; H = c.H(X2(QUH, 1)); c.mel('mb', QU.replace('!', ''), 0, 84, leg=1.6, oct=1); c.osti('mb', H, '0 1 2 1', 0.5, 62, 50, 6, 1.6); c.pad('v1 v2 va', H, 40, 60, 79); c.dyn('v1 v2 va', [(0, 0.2), (c.n, 0.9)]); c.mel('sv', 'r:8 D5:2 C5:2 Bb4:2 G4:2', 0, 62)

# ---- warm and sad
def tender(c):
    c.tr = -7 if c.n > 40 else -5; H = c.H(HH); c.osti('pn', H, '0 2 1 2', 0.5, 48, 52, 6, 1.8); c.mel('pn', HM, 0, 72, leg=1.3); c.pad('v2 va vc', H, 50, 48, 70); c.dyn('v2 va vc', [(0, 0.35), (min(c.n, 24), 0.9), (c.n, 0.75)]); c.bass('cb', H, '1:4', 52, 28); c.mel('sv', HM, 32, 74); c.mel('sc^-1', 'r:4 C5:2 B4:2 r:4 D5:2 B4:2 r:4 C5:2 A4:2 G4:4 r:4', 0, 60, loop=True); c.mel('fl', HM, 64, 66, loop=True); c.mel('sc^-1', HM, 64, 62, loop=True)
def gentle(c): c.tr = 7 - 12; H = c.H(HH); warm(c, H, 52, 50, 72, (0.55, 0.95)); c.bass('cbp', H, '1:4', 58, 28); c.osti('hp', H, '0 1 2 3 4 3 2 1', 0.5, 48, 54, 6, 1.8); c.mel('cl', HM, 0, 74, t1=32); c.mel('ob', HM, 32, 70, t1=64); c.mel('hn^-1 v1', HM, 64, 66, loop=True); c.mel('ce', 'r:3 G5:.5 E5:.5', 0, 44, oct=1, loop=True)
def farewell(c): H = c.H(FWH); warm(c, H, 54, 48, 74, (0.5, 1.0)); c.bass('cb', H, '1:4', 58, 28); c.osti('hp', H, '0 2 4 2', 0.5, 45, 50, 5, 1.8); c.mel('sv', FW, 0, 84); c.mel('v1 sc^-1', FW, 32, 78, loop=True); c.pad('oo oo', H, 44, 57, 72); c.dyn('oo', [(0, 0.2), (c.n, 0.9)])
def low_theme(c): S = X2(TH); H = c.H(X2(THH)); c.mel('pn^-1', S, 0, 70, leg=1.25); c.osti('pn', H, '0 . 2 .', 0.5, 40, 44, 4, 2); c.pad('v2 va vc', H, 46, 48, 67); c.dyn('v2 va vc', [(0, 0.2), (min(16, c.n), 0.75), (c.n, 0.9)]); c.mel('sc^-1', S, 16, 82); c.bass('cb', [h for h in H if h[0] >= 16], '1:4', 54, 28); c.mel('sv', X2(AN), 32, 78); c.mel('cl^-1', X2(AN), 32, 60)
def message(c):
    n = c.n; H = c.H(HNH); c.drum('vi', 88, 'x...', 1, 42, 0, n * 0.6); c.mel('pn', HN, 0, 66, leg=1.3); c.osti('pn', H, '0 . 1 .', 0.5, 40, 42, 4, 2); c.pad('v1 v2 va vc', H, 46, 50, 74); c.dyn('v1 v2 va vc', [(0, 0.12), (n * 0.35, 0.4), (n * 0.8, 1.0), (n, 0.9)]); c.mel('sc', HN, 32, 74, oct=-1); c.mel('oo', HN, 32, 44, oct=-1)
def walk_home(c): H = c.H(HNH); c.osti('pn', H, '0 2 1 2', 0.5, 45, 50, 6, 1.7); c.bass('cbp', H, '1:2 5:2', 66, 28); c.mel('cl', HN, 4, 74); c.mel('v1 fl', HN, 36, 62, loop=True); c.pad('v2 va vc', H, 44, 50, 69); c.dyn('v2 va vc', [(0, 0.3), (c.n, 0.85)]); c.mel('gl', 'r:2 E5:.5 r:3.5 B4:.5 r:1.5', 0, 40, oct=1, loop=True)
def hope_small(c): n = c.n; k = n / 4; H = c.H(f'Bb:{k} C:{k} D:{2 * k}'); warm(c, H, 60, 50, 78, (0.35, 1.0)); c.bass('cb', H, '1:8', 62, 28); c.osti('hp', H, '0 1 2 3 4 5 6 7', 0.25, 48, 56, 6, 2, hi=84); c.mel('hn^-1', f'F5:{k / 2} D5:{k / 2} G5:{k / 2} E5:{k / 2} F#5:{k} A5:{k}', 0, 78); c.mel('fl', f'r:{2 * k} D5:.5 E5:.5 F#5:1 A5:{max(0.5, 2 * k - 2)}', 0, 66)
def hope_rise(c):
    n = c.n; H = c.H('D:4 G/D:4 Bm:4 A:4' if n > 14 else 'G:2 A:2'); c.osti('vaf v2f', H, '0 1 2 1 3 1 2 1', 0.25, 55, 60, 12); c.pad('v1 hn hn', H, 66, 55, 79); c.bass('cb vc^0', H, '1:2 1:2', 70, 28); c.mel('hn^-1', MT, 8 if n > 24 else 0, 86, loop=True); c.mel('tp v1', MT, 24, 86, loop=True); c.drum('kit', 38, 'xoooxoooxoooxoxx', 0.25, 52, n * 0.3); c.drum('ti', 45, 'x.......x.......', 0.25, 74); c.dyn('vaf v2f v1 hn cb vc tp', [(0, 0.4), (n * 0.9, 1.0), (n, 1.0)]); c.swell(n - 4, n, 100); c.roll('ti', 45, n - 3, n, 40, 104)
def resolve(c):
    n = c.n
    if n <= 8: H = c.H('G:2 A:2'); warm(c, H, 66, 50, 78, (0.5, 1)); c.bass('cb tu', H, '1:2', 74, 28); c.mel('hn^-1 tp^-1', 'D5:.5 D5:.25 F#5:.5 E5:.25 A5:2.5', max(0, n - 4), 86); c.roll('ti', 45, 0, n, 30, 104); c.swell(max(0, n - 4), n, 96); return
    H = c.H(X2(MTH)); c.osti('vaf v2f', H, '0 1 2 1', 0.5, 55, 56, 10); warm(c, H, 58, 50, 76, (0.45, 1)); c.bass('cb', H, '1:2 1:2', 66, 28); c.mel('hn^-1', X2(MT), 0, 82, loop=True); c.drum('kit', 38, 'x.oox.oox.oox.xx', 0.25, 44, n * 0.4); c.swell(n - 4, n, 90); c.roll('ti', 45, n - 3, n, 30, 96)
def resolve_big(c):
    n = c.n; H = c.H(MTH if n < 12 else MTH + ' ' + MAH); warm(c, H, 78, 50, 81, (0.6, 1)); c.mel('hn^-1 tp^-1 v1', MT if n < 12 else MT + ' ' + MA, 0, 92, loop=True); c.bass('cb tu tb', H, '1:2', 82, 28); c.pad('ch ch', H, 62, 57, 76); c.dyn('ch hn tp', [(0, 0.5), (n, 1)]); c.drum('ti', 38, 'x.......x...x.x.', 0.25, 84); c.roll('ti', 45, n - 3, n, 40, 108); c.swell(n - 4, n, 104); c.crash(0, 84); c.bells(0, None, 0.5, 0.5)
def shine(c):
    n = c.n; c.tr = 2; H = c.H(HH); c.osti('hp', H, '0 1 2 3 4 5 6 7', 0.25, 48, 68, 6, 2, hi=88); c.osti('ce gl', H, '3 5 4 6', 0.5, 72, 58, 8, 1.5, hi=98); warm(c, H, 66, 55, 84, (0.6, 1)); c.mel('v1 hn^-1', HM, 0, 80, loop=True); c.pad('ch oo', H, 58, 57, 76); c.bass('cb', H, '1:2', 66, 28); c.bells(0, None, 0.5, 0.6); c.crash(0, 70)
def decide_part(c): pass

# ---- funny
def mess(c):
    H = c.H(MSH); c.mel('bn^-1', MS, 0, 84, t1=16); c.mel('cl', MS, 16, 78, t1=32); c.mel('bn^-1 pc', MS, 32, 78, loop=True); c.bass('cbp tu', H, '1:1! 5:1!', 78, 29); c.comp('v2p vap v1p', H, (1, 3), 0.25, 74, 57, 74); c.drum('wb', 74, 'o..xo...o..xo.x.', 0.5, 58); c.drum('brs', 38, '..x...x.', 0.5, 58); c.mel('xy', 'r:3 C6:.25 A5:.25 F5:.25 C5:.25 r:12', 0, 66, loop=True)
def scramble(c): n = c.n; H = c.H(SCH); c.mel('xy fl', SC, 0, 84, loop=True); c.mel('v1f', SC, 0, 80, loop=True); c.bass('cbp tu bn', H, '1:1! 5:1!', 90, 31); c.comp('v2p vap hn', H, (0.5, 1.5, 2.5, 3.5), 0.25, 76, 57, 72); c.drum('std', 42, 'xoxo', 0.25, 54); c.drum('std', 38, '..x...x.', 0.25, 74); c.drum('std', 36, 'x...x...', 0.25, 78); [horns(c, 'G4:.5! B4:.5! D5:.5! B4:.5! G4:1 r:1', t, 86) for t in range(12, n, 16)]; button(c, 'G', 100)
def awkward(c): H = c.H('F:4 E:4 Eb:4 D:4'); c.mel('cbp vcp^1', 'F3:.5! r:1.5 E3:.5! r:1.5 Eb3:.5! r:1.5 D3:.5! r:1.5', 0, 78, loop=True, oct=-1); c.mel('bn^-1', 'r:1 C4:.5! Db4:.5! r:3 B3:.5! C4:.5! r:3', 0, 74, loop=True); c.drum('wb', 72, '..x...x.', 0.5, 54); c.mel('tm', 'r:4 F5:.5 E5:.5 Eb5:1 r:2', 0, 60, loop=True); c.comp('v2p', H, (3,), 0.25, 54, 62, 72)
def waiting(c): c.sw = 0.0; H = c.H('FM7:4 Dm7:4 Gm7:4 C9:4'); c.comp('gt', H, (0, 1.5, 2.5), 0.5, 66, 52, 69); c.bass('ab', H, '1:1.5 5:.5 5:1.5 1:.5', 84, 29); c.mel('vi', 'A5:1.5 G5:.5 E5:1 C5:1 D5:1.5 E5:.5 F5:2 Bb5:1.5 A5:.5 G5:1 F5:1 E5:3 r:1', 0, 74, loop=True); c.drum('brs', 42, 'xoxoxoxo', 0.5, 50); c.drum('brs', 37, 'x..x..x...x..x..', 0.25, 54); c.drum('brs', 36, 'x..x....', 0.5, 58); c.mel('gl', 'r:12 C6:.5 E6:.5 G6:3', 0, 46, loop=True)
def waiting_soft(c): c.tr = 5; H = c.H('C:4 F/C:4 G/B:4 C:4'); c.comp('v1p v2p vap', H, (0, 2), 0.3, 64, 57, 76); c.mel('ce', 'E5:.5 G5:.5 C6:1 r:2 D5:.5 F5:.5 A5:1 r:2 D5:.5 G5:.5 B5:1 r:2 G5:3 r:1', 0, 66, loop=True); c.bass('cbp', H, '1:4', 66, 28); c.pad('v1 va', H, 34, 64, 79)
def groove(c, t0, t1, big=False, plan='ABMC'):  # the cleaning song
    t, i = t0, 0
    while t < t1 - 1e-6:
        L = min(16, t1 - t); e = t + L; p = plan[i % len(plan)]; H = c.H({'A': THH, 'B': ANH, 'M': MTH, 'C': MAH}[p], t, e); m = {'A': TH, 'B': AN, 'M': MT, 'C': MA}[p]
        k = {'A': 'cl bn^-1 xy', 'B': 'v1p fl pc', 'M': 'tp^0 cl xy', 'C': 'v1f fl hn^-1'}[p]; c.mel(k, m, t, 86, loop=True, t1=e); c.bass('ab tu', H, '1:.5! 1:.5! 5:.5! 8:.5!', 92, 31); c.comp('v2p vap', H, (0.5, 1.5, 2.5, 3.5), 0.25, 78, 57, 72); c.comp('hn tb^-1', H, (1.5, 3.5), 0.25, 72 + 14 * big, 53, 67)
        c.drum('std', 42, 'x.xox.xo', 0.25, 58, t, e); c.drum('std', 36, 'X...x.x.X..x....', 0.25, 84, t, e); c.drum('std', 38, '....X.......X..o', 0.25, 78, t, e); c.drum('std', 39, '....x.......x...', 0.25, 60, t, e); c.drum('wb', 74, 'x..x..x.', 0.25, 56, t, e)
        if big: c.mel('tp hn^-1 v1f', m, t, 96, loop=True, t1=e); drive(c, H, 70); war(c, t, e, 84, False); c.bells(t, e, 0.5, 0.8); c.pad('ch ch', H, 60, 57, 76)
        c.crash(t, 92 if big else 78); c.drum('std', 47, 'xxXX', 0.25, 78, e - 1, e); t = e; i += 1
def decide(c):
    n = c.n; a = 8 * round(n * 0.135 / 8) or 8; b = n - 4 * round(n * 0.165 / 4); H = c.H('Dm:4 Dm:4 Bb:4 A:4', 0, a); c.osti('vcf cbf^-1', H, '0 . 0 0 2 . 0 .', 0.25, 38, 66, 14); c.mel('bn^-1', TH, 0, 72, loop=True, t1=a); c.drum('sn', 38, 'xoxoxoxoxoxoxxxx', 0.25, 50, 0, a); c.swell(a - 4, a, 84); groove(c, a, b)
    H = c.H('Dm:4 Eb:4 Edim:4 A7:4', b, n); c.mel('cbp vcp^1', 'D3:.5! r:.5 D3:.5! r:.5 Eb3:.5! r:.5 D3:.5! r:.5', b, 80, loop=True, oct=-1); c.pad('v1t v2t vat', H, 52, 62, 82); c.dyn('v1t v2t vat', [(b, 0.25), (n, 1)]); c.roll('kit', 38, n - 10, n, 14, 92, 0.125); c.roll('ti', 38, n - 6, n, 20, 100); c.mel('bn^-1', 'r:4 A4:.5! Bb4:.5! A4:.5! r:2.5', b, 70, loop=True)
def clean_fast(c):
    big = c.n > 20; groove(c, 0, c.n, True, 'MCAB' if big else 'M'); button(c, 'D', 104) if not big else None
def mystery_end(c): n = c.n; H = c.H(f'Dm9:{n / 2} E7:{n / 2}'); c.pad('v1 v2 va', H, 42, 62, 84); c.pad('vc cb', H, 44, 34, 52); c.dyn('v1 v2 va vc cb', [(0, 0.3), (n * 0.5, 0.9), (n, 0.5)]); c.mel('ce', 'A5:.5 E6:.5 D6:1.5 r:.5 G#5:.5 D6:.5 B5:2', 0, 62, loop=True); c.mel('cl^-1', f'r:1 A4:1 F4:1 E4:{max(1, n - 3)}', 0, 58); c.add('pn', 0, 4, 38, 60)
def mystery_star(c):
    n = c.n; H = c.H('D:4 E/D:4 D:4 E/D:4 Bm:4 G:4 Em:4 A:4'); c.osti('ce', H, '0 3 2 4 1 3 2 5', 0.5, 69, 46, 5, 1.6); c.pad('v1 v2 va', H, 42, 60, 81); c.dyn('v1 v2 va', [(0, 0.3), (n * 0.5, 0.7), (n, 0.95)]); c.pad('oo oo', H, 40, 57, 74); c.bass('cb', H, '1:4', 48, 28); c.osti('hp', H, '0 2 4 .', 1.0, 45, 48, 4, 1.9); c.mel('hn^-1', 'r:4 A4:2 D5:2 E5:4 r:4 F#5:2 E5:2 D5:4 r:8', 0, 58, loop=True); c.mel('cl^-1', X2('A4:2 B4:1 C5:2 B4:1 G#4:2', 1), 16, 56)
def time_stops(c): n = c.n; h = c.H('Em9:8 F#m7:8'); c.pad('v1 v2 va', h, 40, 66, 88); c.pad('bg bg', h, 50, 60, 80); c.drum('wb', 88, 'x.', 1, 60); c.mel('ce', 'B5:2 F#5:2 A5:2 E5:2', 0, 60, oct=1, loop=True); c.mel('oo', 'r:4 E5:4 F#5:4 D5:4', 0, 50, loop=True); c.dyn('v1 v2 va oo', [(0, 0.9), (2, 0.5), (n, 0.8)]); c.bass('cb', h, '1:8', 52, 28); c.mel('hn^-1', X2(TH), 8, 58, t1=n)

# ---- christmas
def mall_joy(c):
    c.tr = 7 - 12; c.sw = 0.24; n = c.n; H = c.H(HH, 4); I = c.H('C:2 G:2', 0, 4); c.bass('ab', I + H, '1:1 3:1', 92, 31); swingkit(c); c.bells(0, None, 0.5, 1.0); c.comp('gt', H, (1, 3), 0.4, 62, 52, 67); c.mel('v1f v2f', 'G4:.5 A4:.5 B4:.5 C5:.5 D5:.5 E5:.5 F5:.5 G5:.5', 0, 78, oct=1)
    for i, t in enumerate(range(4, n, 32)): c.mel(['v1 gl^1', 'tp cl', 'v1^1 fl hn^-1'][i % 3], HM, t, 84); c.comp('tm tb^-1', [h for h in H if t <= h[0] < t + 32], (1.5, 3), 0.3, 72, 60, 76)
    c.pad('v2 va vc', H, 52, 50, 72); c.crash(4, 76); c.mel('xy', 'r:6 G5:.5 E5:.5 C5:.5 G4:.5', 4, 66, oct=1, loop=True)
def morning(c): c.tr = 7 - 12; H = c.H(HH); warm(c, H, 50, 52, 79, (0.2, 1.0)); c.osti('hp', H, '0 1 2 3 4 3 2 1', 0.5, 52, 52, 6, 1.8); c.mel('fl', HM, 0, 72, oct=1); c.mel('ob', HM, 32, 70, oct=1); c.mel('v1 hn^-1', HM, 64, 74, loop=True); c.bass('cb', H, '1:4', 50, 28); c.mel('gl', 'r:3 G5:.5 C6:.5', 0, 42, oct=1, loop=True)
def morning_joy(c):
    c.tr = 2; n = c.n; H = c.H(HH); c.osti('vaf v2f', H, '0 1 2 1', 0.25, 55, 66, 12); c.bass('cbp tu', H, '1:1! 5:1!', 86, 29); c.bells(0, None, 0.5, 1.0); c.drum('sn', 38, 'x..ox.oox..ox.xx', 0.25, 58); c.drum('kit', 36, 'x.......x.......', 0.25, 84); c.pad('hn hn', H, 60, 53, 70); [c.crash(t, 92) for t in range(0, n, 32)]
    for i, t in enumerate(range(0, n, 32)): c.mel(['v1 tp gl^1', 'v1 fl^1 hn^-1'][i % 2], HM, t, 90)
def finale_soft(c): c.tr = 2; n = c.n; H = c.H(HH); c.osti('pn', H, '0 2 1 2', 0.5, 48, 54, 6, 1.7); c.mel('pn', HM, 0, 76, leg=1.3); warm(c, H, 58, 50, 78, (0.25, 1.0)); c.mel('v1 hn^-1', HM, 16 if n < 40 else 32, 78); c.pad('oo ch', H, 52, 55, 74); c.dyn('oo ch', [(0, 0.1), (n, 1)]); c.bass('cb', H, '1:4', 60, 28); c.swell(n - 4, n, 92); c.roll('ti', 45, n - 3, n, 26, 96)
def finale(c):
    n = c.n; e = n - 4; H = c.H(MTH if e <= 8 else MTH + ' ' + MAH, 0, e); drive(c, H, 78); c.mel('tp hn^-1 v1', MT if e <= 8 else MT + ' ' + MA, 0, 98, loop=True, t1=e); c.mel('fl gl^1', MT, 0, 74, loop=True, t1=e); c.pad('ch ch', H, 74, 57, 77); war(c, 0, e, 88, False); c.bells(0, n, 0.5, 1.0); c.crash(0, 108); Z = c.H('G/D:1.5 D:2.5', e, n); c.pad('v1 v2 va hn tb ch', Z, 96, 50, 84); c.bass('cb tu', Z, '1:3', 96, 28); c.crash(e, 104); c.crash(e + 1.5, 112); c.boom(e, 108); c.boom(e + 1.5, 116); c.roll('ti', 38, e + 1.5, n, 96, 60); c.osti('hp ce', Z, '0 1 2 3 4 5 6 7', 0.25, 55, 76, 0, 2, hi=90)
def win_small(c): n = c.n; c.mel('tp hn^-1 v1f', 'A4:.25 D5:.25 F#5:.25 A5:.75 F#5:.5 A5:2', 0, 94); H = c.H('D:1.5 G:.5 D:4'); c.pad('v2 va tb', H, 72, 50, 74); c.bass('cbp tu', H, '1:2', 90, 28); c.drum('sn', 38, 'xxxxX.x.X.......', 0.25, 74, 0, 4); c.crash(1.5 if n > 2 else 0, 90); c.osti('gl', H, '0 2 4 5', 0.25, 79, 58, 6, hi=100); c.bells(0, None, 0.5, 0.7); (c.osti('v1p v2p vap', c.H('D:2 A7:2', 6), '0 1 2 1', 0.5, 57, 60, 8), c.bass('cbp', c.H('D:2 A7:2', 6), '1:1! 5:1!', 72, 28)) if n > 7 else None
def go(c): n = c.n; H = c.H(THH if n <= 8 else THH + ' ' + ANH); drive(c, H, 80); c.mel('tp hn^-1 v1f', TH if n <= 8 else TH + ' ' + AN, 0, 98, loop=True); c.mel('tb^-2', TH, 0, 86); war(c, 0, n - 1, 92); c.crash(0, 108); c.boom(0, 112); button(c, 'D5' if n < 6 else 'Dm', 110)
def title(c):  # the two seconds before the big hit belong to a rise
    n = c.n; h = c.H('A7:4', 0, 4); c.pad('v1t v2t vat vct', h, 78, 50, 84); c.dyn('v1t v2t vat vct', [(0, 0.2), (4, 1)]); c.roll('ti', 45, 1, 4, 24, 116); c.swell(0, 4, 116); c.mel('hn^-1', 'A4:1 C#5:1 E5:1 G5:1', 0, 80); H = c.H(THH, 4, 12); drive(c, H, 84); c.mel('tp hn^-1 v1f', TH, 4, 104); c.mel('tb^-2 v2f^-1', TH, 4, 92); c.pad('ch ch', H, 80, 57, 76); war(c, 4, 12, 94); c.crash(4, 116); c.boom(4, 118)
    if n > 12: Z = c.H('Bb:1 C:1 D:9', 12); c.pad('v1 v2 va hn tb tp ch', Z, 100, 50, 86); c.bass('cb tu', Z, '1:9', 100, 26); [(c.boom(t, 108), c.crash(t, 104)) for t in (12, 13, 14)]; c.roll('ti', 38, 14, n, 100, 40)


TAB = {  # beats a minute, beats a bar, loudness, hall
    'flight_calm': (88, 4, -20, 'big'), 'flight_joy': (138, 4, -16, 'big'), 'flight_city': (100, 4, -20, 'big'), 'launch': (132, 2, -16, 'big'), 'power_up': (120, 4, -16, 'big'), 'sleigh_reveal': (92, 4, -19, 'big'), 'castle_reveal': (72, 3, -16, 'cold'), 'danger_rise': (132, 2, -17, 'big'), 'fight_one': (144, 4, -15, 'big'), 'fight_go': (144, 4, -15, 'big'), 'chase': (160, 4, -15, 'big'), 'chase_fun': (168, 4, -17, 'room'), 'crash': (120, 2, -15, 'big'), 'sting_low': (80, 2, -20, 'cold'),
    'bleak_theme': (100, 3, -18, 'cold'), 'sneak': (100, 4, -20, 'room'), 'quozz_march': (116, 4, -17, 'room'), 'tiny': (84, 4, -21, 'room'), 'tender': (72, 4, -21, 'big'), 'gentle': (76, 4, -21, 'big'), 'farewell': (66, 4, -19, 'big'), 'low_theme': (66, 4, -21, 'big'), 'message': (72, 4, -21, 'big'), 'walk_home': (78, 4, -20, 'big'), 'hope_small': (84, 4, -19, 'big'), 'hope_rise': (116, 4, -17, 'big'), 'resolve': (100, 2, -18, 'big'), 'resolve_big': (92, 2, -16, 'big'), 'shine': (104, 4, -18, 'big'),
    'mess': (112, 4, -19, 'room'), 'scramble': (172, 4, -17, 'room'), 'awkward': (92, 4, -22, 'room'), 'waiting': (108, 4, -22, 'room'), 'waiting_soft': (84, 4, -22, 'room'), 'decide': (126, 4, -17, 'room'), 'clean_fast': (152, 4, -15.5, 'big'), 'mystery_end': (72, 2, -21, 'cold'), 'mystery_star': (72, 4, -21, 'cold'), 'time_stops': (66, 4, -20, 'cold'), 'mall_joy': (138, 4, -18, 'room'), 'morning': (84, 4, -20, 'big'), 'morning_joy': (144, 4, -16, 'big'), 'finale_soft': (88, 4, -18, 'big'), 'finale': (112, 2, -14.5, 'big'), 'win_small': (132, 2, -17, 'big'), 'go': (138, 2, -15, 'big'), 'title': (112, 2, -13.5, 'big'),
}
HALLS = {}
def hall(k): return HALLS.setdefault(k, {'big': lambda: room(2.5, 0.028, 9000, 3, 1.2, 14), 'cold': lambda: room(4.2, 0.04, 8000, 9, 1.6, 12), 'room': lambda: room(1.3, 0.014, 9500, 6, 0.7, 14)}[k]())


def compose(name, D, seed=0):
    bpm, meter, lv, _ = TAB[name]; c = Cue(D, bpm, meter, seed=int(hashlib.md5(f'{name}{seed}'.encode()).hexdigest()[:6], 16) % 9999); globals()[name](c); return c
def render(name, D, seed=0, tail=3.0):
    c = compose(name, D, seed); x = play(c, hall(TAB[name][3]), tail); body = x[:int(D * SR)]; g = 10 ** ((TAB[name][2] - lufs(body)) / 20); x = x * g
    return limit(x, 0.8).astype(np.float32), c


if __name__ == '__main__':
    import soundfile as sf, time
    nm, D = sys.argv[1], float(sys.argv[2]); t = time.time(); x, c = render(nm, D); print(f'{nm} {D:.1f}s beats {c.n} bpm {c.bpm:.1f} notes {len(c.ev)} peak {20 * np.log10(np.abs(x).max() + 1e-9):.1f} dB lufs {lufs(x):.1f} in {time.time() - t:.1f}s')
    if len(sys.argv) > 3: sf.write(sys.argv[3], x, SR, subtype='PCM_16')
