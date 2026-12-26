"""A small orchestra: notes written as text -> MIDI -> sampled instruments (FluidSynth). Used by score.py."""
import os, struct, subprocess, tempfile
import numpy as np
from scipy.io import wavfile
from dsp import *

SF = '/usr/share/sounds/sf2/MuseScore_General_Full.sf2'
# name: (bank, program, group, pan 0..127, volume 0..127)
T = {
    'v1': (20, 49, 's', 34, 100), 'v1f': (20, 48, 's', 34, 100), 'v1t': (20, 44, 's', 34, 92), 'v1p': (20, 45, 's', 34, 108), 'v2': (25, 49, 's', 50, 96), 'v2f': (25, 48, 's', 50, 98), 'v2t': (25, 44, 's', 50, 90), 'v2p': (25, 45, 's', 50, 108),
    'va': (30, 49, 's', 74, 98), 'vaf': (30, 48, 's', 74, 100), 'vat': (30, 44, 's', 74, 92), 'vap': (30, 45, 's', 74, 108), 'vc': (40, 49, 's', 88, 102), 'vcf': (40, 48, 's', 88, 104), 'vct': (40, 44, 's', 88, 96), 'vcp': (40, 45, 's', 88, 110),
    'cb': (50, 49, 't', 94, 100), 'cbf': (50, 48, 't', 94, 104), 'cbt': (50, 44, 't', 94, 96), 'cbp': (50, 45, 't', 94, 112), 'sv': (8, 40, 't', 44, 96), 'sc': (0, 42, 't', 78, 100), 'hp': (0, 46, 't', 24, 104), 'pn': (8, 0, 't', 58, 96), 'ce': (0, 8, 't', 40, 104), 'gl': (0, 9, 't', 88, 80), 'mb': (0, 10, 't', 60, 104), 'vi': (0, 11, 't', 52, 100), 'ma': (0, 12, 't', 80, 104), 'xy': (0, 13, 't', 90, 92), 'tl': (0, 14, 't', 98, 90),
    'fl': (0, 73, 'w', 54, 92), 'pc': (0, 72, 'w', 50, 74), 'ob': (0, 68, 'w', 72, 88), 'eh': (0, 69, 'w', 76, 90), 'cl': (0, 71, 'w', 56, 92), 'bn': (0, 70, 'w', 76, 98), 'hn': (0, 60, 'w', 40, 104), 'tp': (0, 56, 'w', 82, 84), 'tm': (0, 59, 'w', 78, 96), 'tb': (0, 57, 'w', 92, 94), 'tu': (0, 58, 'w', 88, 100), 'bs': (0, 61, 'w', 64, 84), 'ch': (0, 52, 'w', 64, 92), 'oo': (0, 53, 'w', 64, 96),
    'ti': (0, 47, 'p', 60, 112), 'kit': (128, 48, 'p', 64, 104), 'std': (128, 0, 'p', 64, 96), 'brs': (128, 40, 'p', 64, 100), 'tk': (0, 116, 'p', 64, 112), 'bd': (8, 116, 'p', 64, 116), 'sn': (128, 56, 'p', 72, 78), 'wb': (0, 115, 'p', 84, 92), 'tb2': (1, 115, 'p', 80, 96), 'rc': (0, 119, 'p', 64, 80), 'ab': (0, 32, 'p', 70, 112), 'gt': (0, 26, 'p', 44, 96), 'or': (0, 19, 'p', 64, 80), 'bg': (0, 92, 'p', 64, 88), 'fb': (0, 33, 'p', 64, 104), 'dr': (128, 16, 'p', 64, 100),
}
RANGE = {'v1': (55, 98), 'v2': (55, 93), 'va': (48, 84), 'vc': (36, 77), 'cb': (28, 55), 'sv': (55, 98), 'sc': (36, 79), 'fl': (60, 96), 'pc': (74, 105), 'ob': (58, 89), 'eh': (52, 81), 'cl': (50, 89), 'bn': (34, 70), 'hn': (41, 77), 'tp': (55, 84), 'tm': (55, 84), 'tb': (40, 70), 'tu': (28, 57), 'bs': (40, 84), 'ch': (45, 84), 'oo': (48, 84), 'ti': (38, 57), 'ce': (60, 105), 'gl': (74, 105), 'mb': (55, 100), 'vi': (53, 89), 'xy': (65, 105), 'ma': (45, 93), 'ab': (28, 57), 'fb': (28, 57), 'gt': (40, 79), 'hp': (28, 100), 'pn': (24, 105), 'tl': (55, 79)}
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
KIND = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'M7': (0, 4, 7, 11), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9), 'dim': (0, 3, 6), 'o7': (0, 3, 6, 9), 'sus4': (0, 5, 7), 'sus2': (0, 2, 7), 'add9': (0, 4, 7, 14), 'madd9': (0, 3, 7, 14), 'aug': (0, 4, 8), '5': (0, 7), '9': (0, 4, 7, 10, 14), 'm9': (0, 3, 7, 10, 14), 'M9': (0, 4, 7, 11, 14)}


def pc(s): return (NOTE[s[0]] + s.count('#') - s[1:].count('b')) % 12
def n2m(s): i = 1; i += len(s) > 1 and s[1] in '#b'; return NOTE[s[0]] + (s[1] == '#' if i == 2 else 0) - (s[1] == 'b' if i == 2 else 0) + 12 * (int(s[i:]) + 1)
def P(s):  # "G4:1 B4+D5:1.5 r:1 | ..." -> [(start, length, [midi…])], a dot after the length = short
    t, o = 0.0, []
    for w in s.replace('|', ' ').split():
        n, d = w.split(':'); short = d.endswith('!'); d = float(d.rstrip('!'))
        if n != 'r': o.append((t, d * (0.45 if short else 1), [n2m(x) for x in n.split('+')]))
        t += d
    return o, t
def chord(s):
    s, _, b = s.partition('/'); i = 2 if len(s) > 1 and s[1] in '#b' else 1; r = pc(s[:i]); return r, KIND[s[i:]], pc(b) if b else r


class Cue:
    def __init__(s, D, bpm, meter=4, seed=1, swing=0.0, tr=0):
        x = D * bpm / 60; s.m = meter; n = round(x / meter) * meter if x >= 3 * meter else max(2, round(x)); n = n if abs(n / x - 1) < 0.07 or x < 4 else max(2, round(x)); s.n = n; s.bpm = n * 60 / D; s.D = D; s.ev = []; s.cc_ = []; s.r = np.random.default_rng(seed); s.sw = swing; s.tr = tr; s.sl = []; s.send = 0.36; s.lv = -20.0; s.air = 0.0; s.extra = []
    def sec(s, beat): return beat * 60 / s.bpm
    def swing(s, t):
        if not s.sw: return t
        b = np.floor(t); f = t - b; return b + (f * (1 + s.sw) if f <= 0.5 else 0.5 * (1 + s.sw) + (f - 0.5) * (1 - s.sw))
    def add(s, k, t, d, m, v=80, tr=True):
        if t >= s.n - 1e-6 or t < -1e-6: return
        a = s.swing(t); m = int(m + (s.tr if tr else 0)); q = RANGE.get(k if k in RANGE else k[:2])
        while q and tr and m < q[0]: m += 12
        while q and tr and m > q[1]: m -= 12
        s.ev.append((k, a, max(0.05, s.swing(min(t + d, s.n + 0.5)) - a), m, int(np.clip(v + s.r.normal(0, 3.0), 12, 126))))
    def H(s, txt, t0=0.0, t1=None):  # chords "Dm:4 Bb:4", repeated until t1
        seq = [w.split(':') for w in txt.replace('|', ' ').split()]; o, t, t1 = [], t0, s.n if t1 is None else min(t1, s.n); i = 0
        while t < t1 - 1e-6: a, d = seq[i % len(seq)]; d = float(d); o.append((t, min(d, t1 - t), *chord(a))); t += d; i += 1
        return o
    def mel(s, ks, txt, t0=0.0, v=80, oct=0, leg=0.97, t1=None, loop=False):
        nt, L = P(txt); t1 = s.n if t1 is None else min(t1, s.n); k = 0
        while True:
            for a, d, ms in nt:
                t = t0 + k * L + a
                if t >= t1 - 1e-6: break
                for key in ks.split(): key, _, o = key.partition('^'); [s.add(key, t, min(d * leg, t1 - t), m + 12 * (oct + int(o or 0)), v + (5 if abs(t % s.m) < 1e-6 else 0)) for m in ms]
            k += 1
            if not loop or t0 + k * L >= t1 - 1e-6: return t0 + k * L
    def tones(s, h, lo, hi): return [m for m in range(lo, hi + 1) if (m - h[2]) % 12 in {i % 12 for i in h[3]}]
    def pad(s, ks, H, v=62, lo=52, hi=76, leg=1.02, swell=0):  # sustained chords, each part moving as little as possible
        ks = ks.split(); prev = None
        for h in H:
            c = s.tones(h, lo, hi); n = len(ks)
            if prev is None: step = max(1, len(c) // n); pick = [c[min(len(c) - 1, i * step)] for i in range(n)]
            else:
                pick = []
                for p in prev: q = sorted(c, key=lambda m: (abs(m - p) + (3 if m in pick else 0))); pick.append(q[0])
                have = {(m - h[2]) % 12 for m in pick}; need = [i % 12 for i in h[3][:3] if i % 12 not in have]
                for w in need: j = max(range(n), key=lambda i: sum((pick[i] - h[2]) % 12 == (x - h[2]) % 12 for x in pick)); q = [m for m in c if (m - h[2]) % 12 == w]; pick[j] = min(q, key=lambda m: abs(m - pick[j])) if q else pick[j]
            prev = pick = sorted(pick)
            for k, m in zip(ks, pick): s.add(k, h[0], h[1] * leg, m, v)
    def bass(s, ks, H, pat='1:4', v=74, lo=36, leg=0.95):  # pattern of root/fifth/third/octave with lengths, restarted with every chord
        q = [w.split(':') for w in pat.split()]
        for h in H:
            t, i = 0.0, 0
            while t < h[1] - 1e-6:
                w, d = q[i % len(q)]; short = d.endswith('!'); d = float(d.rstrip('!')); r = lo + (h[4] - lo) % 12; rr = lo + (h[2] - lo) % 12; f = next((x for x in h[3] if x in (6, 7, 8)), 7); m = {'1': r, '5': rr + f - (12 if rr + f > lo + 14 else 0), '8': r + 12, '3': rr + h[3][1], 'r': None}[w]
                if m is not None:
                    for k in ks.split(): k, _, o = k.partition('^'); s.add(k, h[0] + t, min(d * (0.4 if short else leg), h[1] - t), m + 12 * int(o or 0), v + (6 if t == 0 else 0))
                t += d; i += 1
    def osti(s, ks, H, idx, step=0.25, lo=50, v=70, acc=16, leg=0.8, hi=None):  # running chord notes
        idx = [None if x in ('.', None) else int(x) for x in (idx.split() if isinstance(idx, str) else idx)]
        for h in H:
            c = s.tones(h, lo, (hi or lo + 26)); k = 0
            while k * step < h[1] - 1e-6:
                i = idx[int(round((h[0] + k * step) / step)) % len(idx)]
                if i is not None:
                    for q in ks.split(): q, _, o = q.partition('^'); s.add(q, h[0] + k * step, step * leg, c[min(i, len(c) - 1)] + 12 * int(o or 0), v + (acc if (h[0] + k * step) % 1 < 1e-6 else 0))
                k += 1
    def comp(s, ks, H, beats, d=0.4, v=60, lo=55, hi=72, m=None):  # short chords on given beats of the bar
        m = m or s.m
        for h in H:
            c = s.tones(h, lo, hi)[:4]; b = np.floor(h[0] / m) * m
            while b < h[0] + h[1]:
                for x in beats:
                    if h[0] - 1e-6 <= b + x < h[0] + h[1] - 1e-6:
                        for k in ks.split(): k, _, o = k.partition('^'); [s.add(k, b + x, d, q + 12 * int(o or 0), v) for q in c[:3]]
                b += m
    def drum(s, k, note, pat, step=0.25, v=84, t0=0.0, t1=None):  # X loud, x normal, o soft
        t1 = s.n if t1 is None else min(t1, s.n); pat = pat.replace(' ', ''); i = 0
        while t0 + i * step < t1 - 1e-6:
            q = pat[i % len(pat)]
            if q != '.': s.add(k, t0 + i * step, step, note, v + {'X': 22, 'x': 0, 'o': -26, 'g': -40}[q], tr=False)
            i += 1
    def roll(s, k, note, t0, t1, v0=30, v1=100, step=0.125):
        n = max(1, int((t1 - t0) / step)); [s.add(k, t0 + i * step, step * 1.4, note, v0 + (v1 - v0) * (i / n) ** 1.4, tr=k == 'ti') for i in range(n)]
    def dyn(s, ks, pts): [s.cc_.append((k, b, int(np.clip(x * 127, 0, 127)))) for k in ks.split() for b, x in s._line(pts)]
    def _line(s, pts):
        o = []
        for (a, x), (b, y) in zip(pts, pts[1:]): n = max(1, int((b - a) / 0.25)); o += [(a + (b - a) * i / n, x + (y - x) * i / n) for i in range(n)]
        return o + [pts[-1]]
    def bells(s, t0=0.0, t1=None, step=0.5, g=0.7, acc=1.0):  # sleigh bells
        t1 = s.n if t1 is None else min(t1, s.n); i = 0
        while t0 + i * step < t1 - 1e-6: s.sl.append((t0 + i * step, g * (acc if i % 2 == 0 else 0.6))); i += 1
    def crash(s, t, v=100): s.add('kit', t, 4, 57, v, tr=False); s.add('kit', t, 4, 49, v - 12, tr=False)
    def boom(s, t, v=105): s.add('bd', t, 2, 36, v, tr=False); s.add('tk', t, 2, 41, v - 6, tr=False)
    def swell(s, t0, t1, v=92): s.roll('kit', 57, t0, t1, 14, v, 0.125)
    def stab(s, t, sym, v=108, d=0.5, lo=40):  # the whole orchestra, once
        h = (t, d, *chord(sym)); low = lo + (h[4] - lo) % 12; [s.add(k, t, d, low + o, v) for k, o in (('cbf', -12 if low - 12 >= 28 else 0), ('vcf', 0), ('tu', -12 if low > 45 else 0), ('tb', 0))]; c = s.tones(h, 57, 84); [s.add(k, t, d, c[min(i, len(c) - 1)], v) for k, i in (('hn', 0), ('hn', 1), ('tp', 3), ('tp', 4), ('v1f', 6), ('v2f', 5), ('vaf', 2))]


def midi(tracks, ev, cc, bpm, path):
    ch = {k: i for i, k in enumerate(tracks)}; q = []; TP = 480
    for k, c in ch.items(): b, p, _, pan, vol = T[k]; q += [(0, 0, bytes([0xB0 | c, 0, b >> 7])), (0, 1, bytes([0xB0 | c, 32, b & 127])), (0, 2, bytes([0xC0 | c, p])), (0, 3, bytes([0xB0 | c, 7, vol])), (0, 3, bytes([0xB0 | c, 10, pan])), (0, 3, bytes([0xB0 | c, 11, 127]))]
    for k, b, x in cc:
        if k in ch: q.append((max(1, int(b * TP)), 4, bytes([0xB0 | ch[k], 11, x])))
    for k, t, d, m, v in ev:
        a = max(2, int(t * TP)); q.append((a, 6, bytes([0x90 | ch[k], int(np.clip(m, 0, 127)), v]))); q.append((a + max(20, int(d * TP)), 5, bytes([0x80 | ch[k], int(np.clip(m, 0, 127)), 0])))
    q.sort(key=lambda x: (x[0], x[1])); o = bytearray(b'\x00\xff\x51\x03' + int(60e6 / bpm).to_bytes(3, 'big')); last = 0
    def vl(n):
        b = [n & 127]; n >>= 7
        while n: b.append(128 | (n & 127)); n >>= 7
        return bytes(reversed(b))
    for t, _, b in q: o += vl(t - last) + b; last = t
    o += vl(480 * 6) + b'\xff\x2f\x00'; open(path, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, TP) + b'MTrk' + struct.pack('>I', len(o)) + bytes(o))


def play(c, hall, tail=3.0):  # Cue -> stereo sound (with reverb)
    rng = np.random.default_rng(5); h = lambda k: rng.normal(0, 0.006 if T[k][2] != 'p' else 0.003) * c.bpm / 60
    ev = [(k, max(0, t + h(k)), d, m, v) for k, t, d, m, v in c.ev]; n = int((c.D + tail) * SR); out = np.zeros((n, 2), np.float32); send = np.zeros((n, 2), np.float32)
    with tempfile.TemporaryDirectory() as td:
        jobs = []
        for g in 'stwp':
            tr = sorted({e[0] for e in ev if T[e[0]][2] == g})
            for i in range(0, len(tr), 16):
                part = tr[i:i + 16]; mid, wav = f'{td}/{g}{i}.mid', f'{td}/{g}{i}.wav'; midi(part, [e for e in ev if e[0] in part], c.cc_, c.bpm, mid)
                jobs.append((g, wav, subprocess.Popen(['fluidsynth', '-ni', '-o', 'synth.dynamic-sample-loading=1', '-o', 'synth.midi-bank-select=mma', '-o', 'synth.reverb.active=0', '-o', 'synth.chorus.active=0', '-o', 'synth.polyphony=512', '-O', 'float', '-g', '0.35', '-r', str(SR), '-F', wav, SF, mid], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)))
        for g, wav, p in jobs:
            p.wait(); _, x = wavfile.read(wav); x = x.astype(np.float32) if x.dtype.kind == 'f' else x.astype(np.float32) / 32768; x = x[:n]
            if g == 's': x = shelf(peak(x, 2900, -1.6, 0.8), 7000, -2.0)
            if g == 'w': x = peak(x, 1400, -0.8, 0.8)
            out[:len(x)] += x; send[:len(x)] += x * (0.75 if g == 'p' else 1.0)
    from sfx import sleigh_
    for b, g in c.sl: y = sleigh_(Rand(int(b * 97) % 9973)) * g * 0.10; i = int(c.sec(b) * SR); y = y[:n - i]; out[i:i + len(y)] += np.stack([y * 0.8, y], 1); send[i:i + len(y)] += np.stack([y, y * 0.8], 1) * 0.5
    for t, x in c.extra: i = int(t * SR); x = x[:n - i]; out[i:i + len(x)] += x; send[i:i + len(x)] += x * 0.6
    return out + conv(hp(send, 140), hall) * c.send
