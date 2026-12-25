#!/usr/bin/env python3
"""Sound for the HD episodes: an original orchestral score, layered sound effects, hall reverb, ducking and mastering.
Usage: python3 tools/hdaudio.py --ep <id>   ->  build/<ep>/audio.wav + build/<ep>/captions.srt
Everything is synthesised here, so there are no samples and nothing to license. No voices."""
import json, os, re, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, lfilter
from scipy.io import wavfile

SR = 48000
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
EP = sys.argv[sys.argv.index('--ep') + 1]
OUT = os.path.join(ROOT, 'build', EP); os.makedirs(OUT, exist_ok=True)
E = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', f"import('{ROOT}/episodes/{EP}.js').then((m) => console.log(JSON.stringify(m.buildEpisode())))"]))
DUR = E['duration']; N = int(round(DUR * SR)); PAD = SR * 5
R = np.random.default_rng(7); TAU = 2 * np.pi

# ---------------------------------------------------------------- helpers
def tt(d): return np.arange(int(d * SR)) / SR
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def bq(x, kind, f, order=2): return sosfilt(butter(order, np.clip(np.asarray(f) / (SR / 2), 1e-4, 0.98), kind, output='sos'), x, axis=0)
def lp(x, f, o=2): return bq(x, 'low', f, o)
def hp(x, f, o=2): return bq(x, 'high', f, o)
def bp(x, a, b, o=2): return bq(x, 'band', [a, b], o)
def peak(x, f, g, q=1.0):  # parametric bell
    A = 10 ** (g / 40); w = TAU * f / SR; al = np.sin(w) / (2 * q); a0 = 1 + al / A
    return lfilter(np.array([1 + al * A, -2 * np.cos(w), 1 - al * A]) / a0, np.array([1, -2 * np.cos(w) / a0, (1 - al / A) / a0]), x, axis=0)
def nz(n): return R.standard_normal(int(n))
def ad(t, a, d): return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / d)
def smooth(x, a, b): u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def sweep(f): return TAU * np.cumsum(f) / SR
def tvf(x, fc, res=0.7, mode='band'):  # state-variable filter whose cutoff moves (block based)
    out = np.zeros_like(x); lo = bd = 0.0; g = np.tan(np.pi * np.clip(fc, 20, 15000) / SR); k = 1 / res; xs = x.tolist(); gs = g.tolist(); o = out
    for i, v in enumerate(xs):
        gi = gs[i]; h = (v - (k + gi) * bd - lo) / (1 + gi * (k + gi)); b1 = gi * h + bd; bd = gi * h + b1; l1 = gi * b1 + lo; lo = gi * b1 + l1; o[i] = b1 if mode == 'band' else l1 if mode == 'low' else h
    return out
def fade(x, a=0.003, b=0.02):
    n1, n2 = max(1, int(a * SR)), max(1, int(b * SR)); x = x.copy(); s = (slice(None),) + (None,) * (x.ndim - 1); x[:n1] *= np.linspace(0, 1, n1)[s]; x[-n2:] *= np.linspace(1, 0, n2)[s]; return x
def wide(x, ms=11, amt=0.5):  # turn a mono sound into a wide one without phase trouble
    d = int(ms * SR / 1000); y = np.concatenate([np.zeros(d), x])[:len(x)]; y = hp(y, 250); return np.stack([x + amt * y, x - amt * y], 1)

class Bus:
    def __init__(s): s.b = np.zeros((N + PAD, 2))
    def add(s, x, t, g=1.0, pan=0.0):
        i = int(round(t * SR))
        if i < 0: x = x[-i:]; i = 0
        if i >= len(s.b): return
        if x.ndim == 1: a = (np.clip(pan, -1, 1) + 1) * np.pi / 4; x = np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2
        elif pan: x = x * np.array([min(1, 1 - pan), min(1, 1 + pan)])
        x = x[:len(s.b) - i]; s.b[i:i + len(x)] += x * g

# ---------------------------------------------------------------- instruments
TAB = {}
def table(f, fc, odd=1.0, slope=1.0):  # band-limited waveform with a soft top end
    f = 2 ** (round(np.log2(f) * 6) / 6); fc = 2 ** (round(np.log2(fc) * 4) / 4); k = (f, fc, odd, slope)
    if k not in TAB:
        n = np.arange(1, max(2, int(15000 / f)) + 1); a = n ** -slope / np.sqrt(1 + (n * f / fc) ** 4) * np.where(n % 2 == 0, odd, 1); ph = np.arange(4097) / 4096; TAB[k] = (a[:, None] * np.sin(TAU * n[:, None] * ph[None])).sum(0) / np.sqrt((a * a).sum() / 2 + 1e-9)
    return TAB[k]
def look(tb, ph): p = (ph % 1.0) * 4096; i = p.astype(int); return tb[i] + (tb[np.minimum(i + 1, 4096)] - tb[i]) * (p - i)
def morph(ph, f, bright, lo, hi, odd=1.0, slope=1.0):  # crossfade dark -> bright tables with 'bright' 0..1
    fs = np.geomspace(lo, hi, 5); q = np.clip(bright, 0, 0.9999) * 4; i = q.astype(int); u = q - i; o = np.zeros_like(ph)
    for j in range(5):
        w = np.where(i == j, 1 - u, 0) + np.where(i == j - 1, u, 0)
        if w.any(): o += w * look(table(f, fs[j], odd, slope), ph)
    return o
def strings(m, d, v=0.7, att=0.09, rel=0.25, voices=6, trem=0, vib=1.0, swell=None):
    t = tt(d + rel); f = hz(m); env = smooth(t, 0, att) * (1 - smooth(t, d, d + rel)); env = env * (swell(t) if swell else 1); o = np.zeros((len(t), 2))
    if trem: env = env * (0.62 + 0.38 * np.sin(TAU * trem * t + R.random() * 6) ** 2)
    for i in range(voices):
        det = (i - (voices - 1) / 2) / voices * 0.0075 + R.normal(0, 0.0008); vb = 1 + vib * 0.0042 * smooth(t, 0.12, 0.6) * np.sin(TAU * (5.1 + 0.5 * R.random()) * t + R.random() * 6) + 0.0012 * np.interp(t, np.arange(0, d + rel + 0.3, 0.15), R.normal(0, 1, len(np.arange(0, d + rel + 0.3, 0.15))))
        ph = np.cumsum(f * (1 + det) * vb) / SR + R.random(); s = morph(ph, f, 0.25 + 0.6 * v * env, 700, 5200, slope=1.05); p = (i / max(1, voices - 1) - 0.5) * 1.3; o += np.stack([s * (1 - p) / 2, s * (1 + p) / 2], 1)
    bow = bp(nz(len(t)), 2200, 7000) * 0.05 * env; o += np.stack([bow, np.roll(bow, 400)], 1); return o * env[:, None] * v * 0.42
def spicc(m, v=0.7): return strings(m, 0.09, v, att=0.012, rel=0.13, voices=5, vib=0) * 1.15
def brass(m, d, v=0.8, att=0.05, rel=0.14, voices=3, hi=5200, fall=False):
    t = tt(d + rel); f = hz(m); env = smooth(t, 0, att) * (0.82 + 0.18 * np.exp(-t * 7)) * (1 - smooth(t, d, d + rel)); br = np.clip(env ** 1.6 * (0.35 + 0.65 * v) * (1 + 0.25 * np.exp(-t * 9)), 0, 1); o = np.zeros((len(t), 2))
    for i in range(voices):
        scoop = 1 - 0.022 * np.exp(-t * 32) + 0.0035 * smooth(t, 0.25, 0.7) * np.sin(TAU * 5.3 * t + i * 2); fl = 1 - (0.12 * smooth(t, d * 0.6, d + rel) if fall else 0); ph = np.cumsum(f * (1 + (i - 1) * 0.0028) * scoop * fl) / SR + R.random(); s = morph(ph, f, br, 420, hi, slope=0.75); p = (i - (voices - 1) / 2) * 0.35; o += np.stack([s * (1 - p) / 2, s * (1 + p) / 2], 1)
    return np.tanh(o * env[:, None] * v * 0.75) * 0.85
def saws(m, d, v=0.7, rel=0.12):  # the heroic synth lead from the main theme
    t = tt(d + rel); f = hz(m); env = smooth(t, 0, 0.008) * (0.75 + 0.25 * np.exp(-t * 8)) * (1 - smooth(t, d, d + rel)); o = np.zeros((len(t), 2))
    for i in range(7): det = 1 + (i - 3) * 0.0036; ph = np.cumsum(np.full(len(t), f * det)) / SR + R.random(); s = morph(ph, f, 0.55 + 0.4 * np.exp(-t * 6), 1200, 8000); p = (i - 3) / 3.2; o += np.stack([s * (1 - p) / 2, s * (1 + p) / 2], 1)
    return o * env[:, None] * v * 0.3
PZ = {}
def pizz(m, v=0.7, dec=0.55):  # plucked string (Karplus-Strong with a body)
    k = (m, dec)
    if k not in PZ:
        f = hz(m); n = int((dec * 2.2 + 0.2) * SR); L = SR / f; Li = int(L - 0.5); fr = L - 0.5 - Li; exc = np.zeros(n); b = lp(nz(Li), min(9000, f * 9)); exc[:Li] = b - b.mean(); g = 0.001 ** (1 / (f * dec * 1.9)); a = np.zeros(Li + 3); a[0] = 1; c1, c2 = (1 - fr) * g, fr * g; a[Li] -= c1 * 0.5; a[Li + 1] -= (c1 + c2) * 0.5; a[Li + 2] -= c2 * 0.5; y = lfilter([1], a, exc); y = peak(peak(y, 240, 5, 1.2), 620, 3, 1.5); y += 0.05 * bp(nz(n), 900, 3500) * np.exp(-tt(n / SR)[:n] * 160); PZ[k] = fade(y / (np.abs(y).max() + 1e-9), 0.0008, 0.05)
    return PZ[k] * v * 0.62
def bell(m, v=0.6, dec=1.3, kind='cel'):  # celesta, glockenspiel, music box, tubular bell
    P = {'cel': [(1, 1, 1), (2.0, 0.28, 0.6), (3.01, 0.10, 0.35), (4.02, 0.16, 0.22), (6.8, 0.05, 0.1)], 'glk': [(1, 1, 1), (2.756, 0.42, 0.45), (5.404, 0.22, 0.2), (8.93, 0.10, 0.1)], 'tub': [(0.5, 0.35, 1.3), (1, 0.8, 1.2), (1.183, 0.30, 0.8), (1.506, 0.45, 0.7), (2, 0.75, 0.6), (2.514, 0.35, 0.4), (2.662, 0.30, 0.35), (3.011, 0.35, 0.3), (4.166, 0.25, 0.2), (5.433, 0.15, 0.15)]}[kind]
    t = tt(dec * 3); f = hz(m); y = sum(a * np.sin(TAU * f * r * t + R.random() * 6) * np.exp(-t / (dec * k)) for r, a, k in P if f * r < 19000); y += 0.25 * hp(nz(len(t)), 3000) * np.exp(-t * 300) * (0.6 if kind != 'cel' else 0.25); return fade(y * v * 0.42, 0.0012, 0.05)
def harp(m, v=0.6): return pizz(m, v, 1.1)
def tuba(m, d, v=0.7): return brass(m, d, v, att=0.035, rel=0.1, voices=2, hi=1500)
def bass(m, d, v=0.8):
    t = tt(d + 0.06); f = hz(m); env = smooth(t, 0, 0.006) * (0.7 + 0.3 * np.exp(-t * 9)) * (1 - smooth(t, d, d + 0.06)); ph = np.cumsum(np.full(len(t), f)) / SR; y = 0.8 * np.sin(TAU * ph) + 0.5 * morph(ph, f, 0.25 + 0.5 * np.exp(-t * 10), 200, 2400); return np.tanh(y * env * v * 1.3) * 0.6
# drums
def kick(v=1.0, big=0): t = tt(0.55 + 0.5 * big); f = 44 + 140 * np.exp(-t * 38) + 46 * np.exp(-t * 9); y = np.sin(sweep(f)) * np.exp(-t * (6.5 - 3 * big)) + 0.35 * bp(nz(len(t)), 1800, 5200) * np.exp(-t * 260); return fade(np.tanh(y * 1.7) * v * 0.8, 0.0008)
def snare(v=1.0): t = tt(0.34); y = 0.6 * np.sin(sweep(178 + 90 * np.exp(-t * 60))) * np.exp(-t * 22) + 0.35 * np.sin(TAU * 331 * t) * np.exp(-t * 30) + 0.75 * bp(nz(len(t)), 1300, 9500) * (0.75 * np.exp(-t * 17) + 0.25 * np.exp(-t * 60)); return fade(np.tanh(y * 1.5) * v * 0.55, 0.0006)
def clap(v=1.0): t = tt(0.3); e = sum(np.where(t > o, np.exp(-(t - o) * k), 0) for o, k in ((0, 190), (0.011, 190), (0.023, 160), (0.034, 24))); return wide(bp(nz(len(t)), 900, 6500) * e * v * 0.5, 9, 0.6)
def hat(v=1.0, d=0.05): t = tt(d * 5); return fade(hp(nz(len(t)), 7500, 4) * np.exp(-t / d) * v * 0.3, 0.0006)
def shaker(v=1.0): t = tt(0.1); return bp(nz(len(t)), 4500, 11000) * np.sin(np.pi * np.clip(t / 0.085, 0, 1)) ** 2 * v * 0.22
def crash(v=1.0, d=1.7): t = tt(d * 2.2); y = hp(nz(len(t)), 3200) * 0.6 + sum(np.sin(TAU * f * t * (1 + 0.0004 * np.sin(9 * t + f))) for f in R.uniform(2600, 9800, 42)) * 0.055; y2 = hp(nz(len(t)), 4200) * 0.4; e = np.exp(-t / d * 1.6) * (0.55 + 0.45 * np.exp(-t * 12)); return fade(np.stack([y + y2, y - y2], 1) * e[:, None] * v * 0.34, 0.001, 0.2)
def timp(m, v=1.0, d=0.9): t = tt(d * 2.4); f = hz(m) * (1 + 0.03 * np.exp(-t * 30)); ph = sweep(f); y = sum(a * np.sin(ph * r) * np.exp(-t / (d * k)) for r, a, k in ((1, 1, 1), (1.504, 0.55, 0.6), (1.742, 0.25, 0.4), (2.0, 0.35, 0.45), (2.245, 0.15, 0.3))) + 0.5 * lp(nz(len(t)), 900) * np.exp(-t * 45); return fade(np.tanh(y * 1.1) * v * 0.6, 0.0012, 0.05)
def taiko(v=1.0): t = tt(1.1); y = np.sin(sweep(62 + 75 * np.exp(-t * 26))) * np.exp(-t * 5) + 0.5 * np.sin(sweep(118 + 60 * np.exp(-t * 30))) * np.exp(-t * 9) + 0.5 * bp(nz(len(t)), 250, 1700) * np.exp(-t * 32); return fade(np.tanh(y * 1.6) * v * 0.75, 0.001, 0.05)
SL = [np.concatenate([R.uniform(3300, 5600, 9), R.uniform(5600, 11500, 13)]) for _ in range(6)]
def sleigh(v=1.0, i=0):  # a shake of many small brass bells
    t = tt(0.32); o = np.zeros((len(t), 2))
    for k, f in enumerate(SL[i % 6]): on = abs(R.normal(0, 0.009)); e = np.where(t > on, np.exp(-(t - on) * R.uniform(14, 34)), 0); s = np.sin(TAU * f * t + R.random() * 6) * e; p = R.uniform(-0.8, 0.8); o += np.stack([s * (1 - p), s * (1 + p)], 1) * 0.5
    o += (hp(nz(len(t)), 6000) * np.exp(-t * 42) * 1.3)[:, None]; return fade(o * v * 0.085, 0.0015, 0.05)
def riser(d, v=1.0): t = tt(d); u = t / d; n = nz(len(t)); y = tvf(n, 300 * (28 ** u), 1.6) * u ** 2 * 0.5; y2 = tvf(nz(len(t)), 420 * (24 ** u), 1.6) * u ** 2 * 0.5; tone = sum(np.sin(sweep(hz(50 + q) * 2 ** (u * 1.0))) for q in (0, 7, 12)) * u ** 2.4 * 0.10; return fade(np.stack([y + tone, y2 + tone], 1) * v, 0.02, 0.006)
def revcym(d, v=1.0): return crash(v, 1.2)[:int(d * SR)][::-1]

# ---------------------------------------------------------------- the score (120 bpm, D minor -> D major)
B = {k: Bus() for k in ('orch', 'pluck', 'drum', 'low', 'lead')}; Q = 0.125
def ch(root, kind): return [root + i for i in ((0, 3, 7) if kind == 'm' else (0, 4, 7))]
TH = [74, 0, 74, 77, 0, 76, 74, 0, 72, 0, 72, 74, 0, 76, 0, 0, 81, 0, 79, 77, 0, 76, 74, 0, 76, 0, 0, 0, 73, 0, 0, 0]   # the BATTLE WARS theme
AN = [81, 0, 81, 84, 0, 82, 81, 0, 79, 0, 77, 79, 0, 81, 0, 0, 82, 0, 81, 79, 0, 77, 76, 0, 79, 0, 0, 0, 76, 0, 72, 0]   # its playful answer
MJ = [74, 0, 74, 78, 0, 76, 74, 0, 73, 0, 73, 74, 0, 76, 0, 78]                                                         # and the Christmas version, in D major
def mel(seq, t0, fn, st=Q):
    for i, m in enumerate(seq):
        if not m: continue
        j = i + 1
        while j < len(seq) and not seq[j]: j += 1
        fn(t0 + i * st, m, min((j - i) * st, 0.62), i)
hum = lambda s=0.004: R.normal(0, s)

# 0:00 the snowy square: harp and celesta fall with the camera
for m, p, g in ((50, -0.3, 0.8), (57, 0.3, 0.7), (62, -0.5, 0.65), (65, 0.4, 0.55), (69, -0.2, 0.5), (76, 0.3, 0.42)): B['orch'].add(strings(m, 1.85, g, att=0.5, rel=0.35, swell=lambda t: 0.35 + 0.75 * smooth(t, 0, 1.7)), 0.0, 0.30, p * 0.4)
for i, m in enumerate([98, 93, 89, 86, 88, 84, 81, 77, 81, 76, 74, 69, 74]): t = 0.12 + i * Q; B['pluck'].add(bell(m, 0.42 + 0.02 * i, 1.1), t, 0.7, 0.55 - i * 0.09); B['pluck'].add(harp(m - 12, 0.4), t + 0.01, 0.5, 0.5 - i * 0.08)
B['drum'].add(revcym(0.9, 0.5), 1.02, 0.55); B['low'].add(timp(38, 0.55), 1.88, 0.8)
# 0:02 cheeky pizzicato groove while the team says hello
prog = [(2, 'd'), (3, 'C'), (4, 'b'), (5, 'a'), (6, 'd'), (7, 'F'), (8, 'b'), (9, 'C'), (10, 'd')]; CH = {'d': (50, 'm'), 'C': (48, 'M'), 'b': (46, 'M'), 'a': (45, 'M'), 'F': (53, 'M')}
for t0, c in prog:
    r, k = CH[c]; tri = ch(r, k); lvl = 0.75 + 0.03 * (t0 - 2); end = 10.76
    for b, (off, m) in enumerate([(0, r - 12), (0.5, r - 5 if r - 5 >= 40 else r - 12 + 7)]):
        if t0 + off < end: B['low'].add(pizz(m, 0.95, 0.7), t0 + off + hum(), lvl, -0.1); B['low'].add(bass(m, 0.16, 0.5), t0 + off, 0.5)
    for off in (0.25, 0.75):
        if t0 + off < end:
            for i, m in enumerate(tri): B['pluck'].add(pizz(m + 12, 0.55, 0.35), t0 + off + 0.004 * i + hum(), lvl * 0.8, -0.35 + 0.3 * i)
    if t0 >= 6:
        for s in range(8):
            if t0 + s * Q < end: B['orch'].add(spicc(tri[[0, 1, 2, 1, 0, 2, 1, 2][s]] + 12, 0.5 + 0.035 * (t0 - 6) + (0.12 if s % 4 == 0 else 0)), t0 + s * Q + hum(0.003), 0.5, 0.25)
def cheeky(t, m, d, i):
    if t < 10.76: B['pluck'].add(bell(m + 12, 0.62, 0.8, 'glk'), t + hum(0.003), 0.62, 0.22); B['pluck'].add(pizz(m, 0.7, 0.45), t + hum(0.003), 0.75, -0.2)
mel(TH, 2.0, cheeky); mel(AN, 6.0, cheeky); mel(TH[:6], 10.0, cheeky)
for i in range(int((10.75 - 2) / Q)):
    t = 2 + i * Q
    if i % 2 == 0: B['drum'].add(sleigh(0.9 if i % 4 == 0 else 0.55, i // 2), t + hum(0.003), 0.75)
    B['drum'].add(shaker(0.8 if i % 4 == 2 else 0.4), t + hum(0.003), 0.55, 0.35)
    if i % 16 in (0, 6, 8): B['drum'].add(kick(0.55), t, 0.55)
    if i % 8 == 4: B['drum'].add(clap(0.45), t, 0.5)
B['drum'].add(crash(0.4, 0.9), 7.88, 0.4)
# 0:10.75 Leon stops the music itself; a frozen, glassy chord hangs in the air
FROZEN = Bus()
for m, p in ((50, 0), (62, -0.6), (69, 0.6), (76, -0.3), (77, 0.35), (84, 0.1)): FROZEN.add(strings(m, 2.45, 0.42, att=0.35, rel=0.5, trem=0, vib=0.35), 11.0, 0.42, p * 0.5)
for t, m, p in ((11.25, 93, -0.4), (11.75, 88, 0.45), (12.0, 86, -0.2), (12.55, 98, 0.3), (12.9, 93, -0.45)): x = bell(m, 0.5, 1.5); FROZEN.add(x, t, 0.5, p); FROZEN.add(x[:int(0.45 * SR)][::-1] * 0.5, t - 0.45, 0.5, -p)
for t in (11.0, 11.22, 12.0, 12.22, 13.0, 13.22): FROZEN.add(fade(lp(kick(0.7, 0.4), 130), 0.01), t, 0.7 if t % 1 < 0.1 else 0.45)
FROZEN.add(riser(0.98, 0.8), 13.02, 0.7); FROZEN.add(revcym(0.95, 0.9), 13.04, 0.8)
for i in range(16): t = 13.0 + i / 16; FROZEN.add(snare(0.2 + 0.055 * i), t, 0.55, 0.1); FROZEN.add(timp(45, 0.15 + 0.045 * i, 0.4), t + 0.01, 0.6, -0.2)
for k in B: B[k].b[int(1.93 * SR):int(12 * SR)] *= 1.42  # lift the groove under the greetings
# 0:14 full orchestra, the whole theme
def hero(t, m, d, i, g=1.0, br=(0, -12), top=True):
    v = 0.95 if i % 8 == 0 else 0.82
    for o, p in zip(br, (0.18, -0.25)): B['lead'].add(brass(m + o, d * 0.92, v), t, 0.62 * g, p)
    B['lead'].add(saws(m, d * 0.9, 0.7), t, 0.42 * g); B['pluck'].add(bell(m + 12, 0.7, 1.0, 'glk'), t, 0.55 * g, 0.3)
    if top: B['orch'].add(strings(m + 12, d * 0.95, 0.75, att=0.03, rel=0.12), t, 0.45 * g, -0.25)
def tutti(t0, r, k, d=1.0, g=1.0, drums=True, run=True):
    tri = ch(r, k)
    for i, m in enumerate([r, tri[2], r + 12, tri[1] + 12]): B['orch'].add(strings(m, d * 0.95, 0.75, att=0.03), t0, 0.42 * g, [-0.4, 0.4, -0.2, 0.3][i])
    for i, m in enumerate([tri[0] + 12, tri[1] + 12, tri[2] + 12]):
        for off, l in ((0, 0.3), (0.375, 0.14), (0.75, 0.2)):
            if off < d: B['lead'].add(brass(m - 12 if i == 2 else m, l, 0.72, hi=3600), t0 + off, 0.27 * g, [-0.5, 0.45, 0][i])
    for s in range(int(d / Q)):
        if run: B['orch'].add(spicc([tri[0], tri[2], tri[0] + 12, tri[2]][s % 4] + 12, 0.8 if s % 4 == 0 else 0.6), t0 + s * Q, 0.55 * g, 0.35)
        if s % 8 in (0, 2, 3, 5, 6): B['low'].add(bass(r - 12 if r - 12 >= 33 else r, 0.11, 0.95), t0 + s * Q, 0.85 * g)
        if drums:
            if s % 2 == 0: B['drum'].add(sleigh(1.0 if s % 4 == 0 else 0.65, s), t0 + s * Q, 0.85 * g)
            B['drum'].add(hat(0.8 if s % 4 == 2 else 0.42), t0 + s * Q, 0.55 * g, -0.3)
            if s % 8 in (0, 3, 6): B['drum'].add(kick(1.0), t0 + s * Q, 0.9 * g)
            if s % 8 == 4: B['drum'].add(snare(1.0), t0 + s * Q, 0.85 * g); B['drum'].add(clap(0.8), t0 + s * Q, 0.6 * g)
    B['low'].add(timp(r - 12 if r >= 50 else r, 0.8), t0, 0.7 * g); B['drum'].add(taiko(0.9), t0, 0.75 * g, -0.15)
for t0, c in ((14, 'd'), (15, 'C'), (16, 'b'), (17, 'a')): tutti(t0, *CH[c], d=1.0 if t0 < 17 else 0.5)
mel(TH[:28], 14.0, hero)
B['drum'].add(crash(1.0), 14.0, 0.95); B['drum'].add(crash(0.7), 16.0, 0.7, 0.4); B['drum'].add(kick(1, 1), 14.0, 0.9)
for o in (0, -12, -24): B['lead'].add(brass(73 + o, 0.2, 0.95), 17.5, 0.6, 0.1)
B['orch'].add(strings(69, 0.2, 0.9, att=0.01), 17.5, 0.6); B['low'].add(timp(33, 1.0, 1.1), 17.5, 1.0); B['drum'].add(taiko(1), 17.5, 0.9); B['drum'].add(crash(0.55, 0.8), 17.5, 0.6)
# 0:18 Greg: a very sleepy tuba
for t, m in ((18.0, 38), (18.5, 45), (19.0, 38), (19.5, 45)): B['low'].add(tuba(m, 0.17, 0.62), t, 0.62); B['low'].add(pizz(m, 0.8, 0.6), t, 0.7)
for t, m in ((18.25, 62), (18.75, 65), (19.25, 62), (19.75, 65)): B['pluck'].add(pizz(m, 0.6, 0.3), t, 0.6, 0.3); B['pluck'].add(pizz(m + 7 if m == 62 else m + 4, 0.5, 0.3), t, 0.5, 0.35)
for t, m in ((19.0, 86), (19.125, 89), (19.25, 93)): B['pluck'].add(bell(m, 0.5, 0.9), t, 0.5, -0.3)
# 0:20 something is moving in that box
for i, m in enumerate([50, 51, 50, 53, 50, 51, 53, 56, 57, 56]): B['low'].add(pizz(m - 12, 0.9, 0.5), 20.25 + i * 0.25, 0.8, -0.1)
for m, p in ((62, -0.4), (65, 0.4), (68, 0), (74, 0.2)): B['orch'].add(strings(m, 2.2, 0.5, att=0.4, rel=0.12, trem=7.5, swell=lambda t: 0.3 + 0.8 * smooth(t, 0, 2.1)), 20.4, 0.42, p)
for t, m in ((20.75, 92), (21.5, 91), (22.0, 98), (22.06, 95), (22.12, 92)): B['pluck'].add(bell(m, 0.5, 1.0), t, 0.55, 0.3)
B['drum'].add(revcym(0.6, 0.6), 21.35, 0.5); B['orch'].add(strings(75, 0.3, 0.9, att=0.01, trem=14), 21.96, 0.55, 0.2)
# 0:23 silence for the snowball ... two shy notes
for t, m in ((23.46, 62), (24.6, 57)): B['pluck'].add(pizz(m, 0.6, 0.4), t, 0.65)
# 0:25 everybody together again
for m, p in ((46, 0), (58, -0.3), (62, 0.3), (65, -0.4), (70, 0.4)): B['orch'].add(strings(m, 0.85, 0.6, att=0.15), 25.0, 0.5, p)
for r, k, t0 in ((53, 'M', 26.0), (48, 'M', 27.0)):
    tri = ch(r, k)
    for i, m in enumerate([r, r + 12, tri[1] + 12, tri[2] + 12]): B['orch'].add(strings(m, 0.95, 0.7, att=0.06, swell=lambda t: 0.8 + 0.35 * t), t0, 0.5, [0, -0.4, 0.4, 0.1][i])
    for off in (0, 0.5): B['low'].add(bass(r - 12, 0.3, 0.8), t0 + off, 0.75); B['drum'].add(kick(0.85), t0 + off, 0.75)
    for off in (0.25, 0.75): B['drum'].add(clap(0.8), t0 + off, 0.7); [B['pluck'].add(pizz(m + 12, 0.7, 0.35), t0 + off, 0.6, 0.3) for m in tri]
mel([77, 0, 79, 0, 81, 0, 82, 0, 84, 0, 81, 84, 0, 86, 84, 0, 82, 0, 79, 82, 0, 84, 88, 0], 25.0, lambda t, m, d, i: (B['pluck'].add(bell(m + 12, 0.7, 1.0, 'glk'), t, 0.65, 0.25), B['orch'].add(strings(m, d, 0.7, att=0.03, rel=0.15), t, 0.42, -0.2), B['lead'].add(brass(m - 12, d * 0.9, 0.6, hi=2600), t, 0.42, -0.1)))
for i in range(16): B['drum'].add(sleigh(0.95 if i % 2 == 0 else 0.55, i), 26.0 + i * Q, 0.85)
for i in range(8): B['drum'].add(snare(0.25 + 0.08 * i), 27.5 + i / 16, 0.6)
B['drum'].add(crash(0.5, 0.9), 26.0, 0.55)
# 0:28 the title: BATTLE - WARS - CHRISTMAS SHORT FILM
def stab(t, r, k, d, v):
    tri = ch(r, k)
    for i, m in enumerate([r - 12, r, tri[1] + 12, tri[2] + 12, r + 24]): B['lead'].add(brass(m, d, v), t, 0.42, [-0.1, 0.1, -0.45, 0.45, 0.1][i]); B['orch'].add(strings(m + (12 if i > 1 else 0), d, 0.9, att=0.012), t, 0.42, [0.2, -0.2, 0.5, -0.5, 0][i])
    B['low'].add(timp(r - 12 if r >= 46 else r, 1.0, 1.1), t, 0.95); B['low'].add(bass(r - 12 if r >= 46 else r, d, 1), t, 0.9); B['drum'].add(kick(1, 1), t, 0.9); B['drum'].add(taiko(1), t, 0.9); B['drum'].add(crash(0.9, 1.2), t, 0.75)
stab(28.75, 46, 'M', 0.2, 0.95); stab(29.0, 48, 'M', 0.62, 1.0)
for i in range(12): B['low'].add(timp(45, 0.25 + 0.05 * i, 0.35), 29.25 + i / 16, 0.6); B['drum'].add(snare(0.2 + 0.06 * i), 29.25 + i / 16, 0.6)
for i, m in enumerate([69, 73, 76, 81, 85, 88, 93, 97]): B['pluck'].add(harp(m, 0.6), 29.5 + i / 16, 0.6, -0.6 + 0.17 * i); B['pluck'].add(bell(m, 0.45, 0.8), 29.5 + i / 16, 0.45, -0.5 + 0.15 * i)
B['drum'].add(revcym(0.8, 0.8), 29.2, 0.7)
B['drum'].add(crash(1.0), 30.0, 0.95); B['drum'].add(kick(1, 1), 30.0, 0.7); tutti(30.0, 50, 'M', 1.0, 1.0); tutti(31.0, 45, 'M', 1.0, 1.0); mel(MJ, 30.0, hero)
for t, m in ((30.0, 74), (30.5, 69), (31.0, 73), (31.5, 69)): B['pluck'].add(bell(m, 0.55, 1.6, 'tub'), t, 0.5, -0.35)
stab(32.0, 50, 'M', 1.15, 1.0); [B['lead'].add(brass(m, 1.15, 0.9), 32.0, 0.42, p) for m, p in ((81, 0.2), (86, -0.1))]; B['pluck'].add(bell(74, 0.7, 2.0, 'tub'), 32.0, 0.6, -0.3)
for i, m in enumerate([86, 90, 93, 98, 102]): B['pluck'].add(bell(m, 0.55, 1.2), 32.25 + i * 0.125, 0.6, -0.4 + 0.2 * i)
for i in range(8): B['drum'].add(sleigh(0.95 - 0.09 * i, i), 32.0 + i * Q, 0.85)

# ---------------------------------------------------------------- sound effects
def crunch(v=1.0, d=0.2):  # snow squeezed underfoot: hundreds of tiny breaking grains
    n = int((d + 0.12) * SR); y = np.zeros(n); k = int(420 * d / 0.2)
    for i, a in zip((np.clip(R.beta(1.6, 2.6, k), 0, 1) * d * SR).astype(int), R.exponential(1, k)): y[i:i + 60] += a * nz(min(60, n - i)) * np.exp(-np.arange(min(60, n - i)) / R.uniform(5, 22))
    y = bp(y, 700, 5200) + 0.5 * bp(y, 220, 700); return fade(y / np.abs(y).max() * v * 0.7, 0.001, 0.03)
def thump(f=70, d=0.22, v=1.0): t = tt(d * 3); return fade(np.sin(sweep(f + f * 1.4 * np.exp(-t * 40))) * np.exp(-t / d * 1.6) * v, 0.002)
def whoosh(d=0.5, lo=300, hi=2600, v=1.0, pk=0.55, move=0.8):
    t = tt(d); u = t / d; e = np.where(u < pk, (u / pk) ** 2, ((1 - u) / (1 - pk)) ** 1.6); fc = lo + (hi - lo) * np.sin(np.pi * np.clip(u / pk / 2, 0, 1)) ** 1.5; y = tvf(nz(len(t)), fc, 1.3) + 0.4 * lp(nz(len(t)), 260); p = move * (u * 2 - 1); return fade(np.stack([y * (1 - p), y * (1 + p)], 1) * e[:, None] * v * 0.75)
def spark(n=14, d=0.9, v=1.0, lo=90, hi=110, up=True):
    o = Bus.__new__(Bus); o.b = np.zeros((int((d + 1.2) * SR), 2)); sc = [0, 2, 4, 7, 9]; ns = np.sort(R.integers(lo, hi, n)); ns = ns if up else ns[::-1]
    for i, m in enumerate(ns): o.add(bell(int(m), R.uniform(0.25, 0.6), 0.35, 'glk'), d * (i / n) ** 0.85 + R.uniform(0, 0.02), v * 0.42, R.uniform(-0.8, 0.8))
    return fade(o.b, 0.001, 0.1)
def crackle(d, rate, lo=1500, hi=9000, v=1.0):
    n = int(d * SR); y = np.zeros(n)
    for i in R.integers(0, max(1, n - 400), int(rate * d)): L = R.integers(20, 300); y[i:i + L] += nz(L) * np.exp(-np.arange(L) / (L / 5)) * R.exponential(0.6)
    return bp(y, lo, hi) * v
def firebed(d, v=1.0): t = tt(d); y = lp(nz(len(t)), 420) * (0.8 + 0.5 * lp(nz(len(t)), 7) * 40) + 0.35 * bp(nz(len(t)), 500, 2200) * (0.6 + 12 * np.abs(lp(nz(len(t)), 11))); return fade(wide((y * 0.9 + 0.55 * crackle(d, 60)) * v * 0.55, 13, 0.4), 0.06, 0.3)
def zapfx(v=1.0, d=0.5): t = tt(d); g = (np.sin(TAU * 60 * t + 3 * np.sin(TAU * 23 * t)) > 0.2) * 1.0; y = bp(nz(len(t)), 2000, 11000) * g * 0.8 + 0.4 * np.sign(np.sin(sweep(90 + 60 * lp(nz(len(t)), 30) * 8))) * g; y += 1.4 * nz(len(t)) * np.exp(-t * 90); return fade(wide(hp(y, 300) * np.exp(-t / d * 3) * v * 0.55, 7, 0.6), 0.0005, 0.05)
def growlfx(d, f0=70, v=1.0, bright=900): t = tt(d); e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 0.7; f = f0 * (1 + 0.25 * np.sin(np.pi * t / d)) * (1 + 0.05 * lp(nz(len(t)), 25) * 18); ph = np.cumsum(f) / SR; y = morph(ph, f0, 0.5 + 0.3 * e, 200, 3000) * (0.55 + 0.45 * np.sin(TAU * 27 * t + 1.5 * np.sin(TAU * 3 * t))); y = peak(peak(y, bright * 0.45, 9, 2.2), bright, 8, 2.5) + 0.35 * bp(nz(len(t)), 300, 1900) * np.abs(np.sin(TAU * 13.5 * t)); return fade(np.tanh(y * e * 0.8) * v * 0.5, 0.02, 0.05)
def boomfx(v=1.0): t = tt(2.2); y = np.sin(sweep(34 + 80 * np.exp(-t * 9))) * np.exp(-t * 2.0) * 1.1 + lp(nz(len(t)), 700) * np.exp(-t * 7) * 1.1 + bp(nz(len(t)), 900, 6000) * np.exp(-t * 20) * 0.8; return fade(wide(np.tanh(y * 1.5) * v * 0.8, 15, 0.35), 0.001, 0.2)
def fworks(v=1.0): d = 1.7; t = tt(d); w = tt(0.42); pre = np.sin(sweep(700 + 1500 * w / 0.42)) * 0.05 * np.sin(np.pi * w / 0.42); y = lp(nz(len(t)), 900) * np.exp(-t * 9) * 1.4 + np.sin(sweep(60 + 60 * np.exp(-t * 20))) * np.exp(-t * 7) + 0.8 * crackle(d, 130, 2500, 9000) * smooth(t, 0.12, 0.35) * np.exp(-t * 2.4); return pre * v, wide(lp(y, 6500) * v * 0.5, 17, 0.6)
def splatfx(v=1.0, big=False): t = tt(0.7); y = 1.2 * bp(nz(len(t)), 260, 3800) * np.exp(-t * 26) + 0.9 * lp(nz(len(t)), 500) * np.exp(-t * 20); y[:int(0.32 * SR)] += crunch(1.1, 0.2)[:int(0.32 * SR)]; k = thump(95 if not big else 62, 0.12 if not big else 0.3, 1.0); y[:min(len(y), len(k))] += k[:len(y)]; return fade(wide(np.tanh(y * 1.5) * v * 0.7, 8, 0.35), 0.0006, 0.05)
def pop(f0=300, f1=900, d=0.09, v=1.0): t = tt(d); return fade(np.sin(sweep(f0 + (f1 - f0) * (t / d) ** 0.6)) * np.sin(np.pi * t / d) ** 0.6 * v * 0.6, 0.002, 0.01)
def reverse_hit(d, v=1.0): return (boomfx(1.0)[:int(d * SR)] * 0.6 + crash(0.8, 0.8)[:int(d * SR)] * 0.7)[::-1] * v

FX, DRY = Bus(), Bus(); CAPN = {'aaron': 74, 'flare': 72, 'eric': 79, 'leon': 69, 'greg': 62, 'everyone': 81}
def wind(d, v): t = tt(d); a = lambda s: np.interp(t, np.linspace(0, d, 24), R.uniform(0.35, 1.0, 24)); mk = lambda: tvf(nz(len(t)), 260 + 420 * a(0), 2.4) * a(1); return fade(np.stack([mk(), mk()], 1) * v * 0.16 + np.stack([hp(nz(len(t)), 5000), hp(nz(len(t)), 5000)], 1) * 0.004, 0.8, 1.0)
def play(e):
    n, t, g, p = e['name'], e['t'], e['g'], e.get('pan', 0); d = e.get('dur', 1.0); F = lambda x, dt=0, k=1.0, q=None: FX.add(x, t + dt, g * k, p if q is None else q)
    if n == 'wind': FX.add(wind(d, 1), t, g)
    elif n == 'swoop': F(whoosh(d, 180, 1500, 1.6, 0.6, 0.5))
    elif n == 'sparkle': F(spark(16, 0.7), 0, 1.7)
    elif n == 'popup': F(pop(220, 760, 0.13)); F(whoosh(0.22, 500, 2600, 0.5, 0.5))
    elif n == 'tap':
        x = tt(0.35); gl = sum(a * np.sin(TAU * f * x) * np.exp(-x * k) for f, a, k in ((1830, .5, 60), (2960, .45, 75), (4720, .3, 95), (740, .7, 48))) + 0.9 * lp(nz(len(x)), 3000) * np.exp(-x * 190); DRY.add(fade(gl * 0.75 + 0.9 * np.pad(thump(120, 0.05), (0, max(0, len(x) - len(thump(120, 0.05)))))[:len(x)], 0.0005), t, g, p)
    elif n == 'whooshS': F(whoosh(0.26, 500, 3200, 1.3, 0.45, 0.4))
    elif n == 'whoosh': F(whoosh(0.52, 260, 2800, 1.7, 0.6, 0.9))
    elif n == 'shiver': [F(bp(nz(700), 1800, 4200) * np.exp(-np.arange(700) / 70) * R.uniform(0.5, 1), i * 0.052 + R.uniform(0, 0.008), 1.1) for i in range(int(d / 0.052))]
    elif n == 'ignite': x = tt(0.75); F(wide(np.tanh((lp(nz(len(x)), 800) * 1.6 + bp(nz(len(x)), 700, 4200) * 0.8) * ad(x, 0.045, 0.16) * 1.6) * 0.8, 12, 0.4)); F(thump(75, 0.16), 0.01, 0.8)
    elif n == 'fire': F(firebed(d))
    elif n == 'snowLand': F(thump(62, 0.2), 0, 0.95); F(crunch(1.0, 0.24)); F(whoosh(0.35, 800, 4200, 0.35, 0.15), 0.02)
    elif n == 'steps': [F(crunch(1.3, 0.15), i * e.get('gap', 0.3), 1, -0.2 + 0.4 * i) for i in range(e.get('n', 2))]
    elif n == 'snap': x = tt(0.2); DRY.add(fade((bp(nz(len(x)), 1400, 5200) * np.exp(-x * 75) * 1.5 + 0.7 * np.sin(TAU * 2350 * x) * np.exp(-x * 85) + 0.5 * np.sin(TAU * 1240 * x) * np.exp(-x * 70)), 0.0004), t, g * 0.9, -0.15); F(bp(nz(4000), 1500, 5000) * np.exp(-np.arange(4000) / 500), 0, 0.5)
    elif n == 'timeStop': x = tt(1.5); f = 40 + 820 * np.exp(-x * 4.2); y = np.sin(sweep(f)) * np.exp(-x * 2) + 0.4 * morph(np.cumsum(f) / SR, 100, 0.4 + 0 * x, 300, 2500) * np.exp(-x * 3.2); F(wide(y * 0.6, 19, 0.6)); F(boomfx(0.7), 0.01, 0.6); F(whoosh(0.9, 2600, 300, 0.6, 0.12), 0)
    elif n == 'field': x = tt(d); y = sum(np.sin(TAU * f * x + 1.6 * np.sin(TAU * r * x)) for f, r in ((220, .7), (331, 1.1), (442, .5), (663, 1.7))) * 0.09; F(fade(np.stack([y * (0.7 + 0.3 * np.sin(TAU * 0.9 * x)), y * (0.7 - 0.3 * np.sin(TAU * 0.9 * x))], 1), 0.3, 0.35))
    elif n == 'ting': F(bell(105, 0.9, 0.9, 'glk')); F(bell(110, 0.4, 0.6, 'glk'), 0.03)
    elif n == 'timeGo': F(reverse_hit(0.35)); F(whoosh(0.5, 300, 3600, 1, 0.65), 0.05)
    elif n == 'crouch': F(crunch(0.7, 0.22)); F(pop(300, 150, 0.2, 0.4))
    elif n == 'boom': F(boomfx(1.0))
    elif n == 'zap': F(zapfx(1.0)); F(zapfx(0.5, 0.35), 0.3); F(zapfx(0.4, 0.3), 0.72)
    elif n == 'roar': F(wide(growlfx(1.15, 86, 1.0, 1100), 14, 0.5)); F(wide(growlfx(1.0, 129, 0.5, 1500), 9, 0.5), 0.03)
    elif n == 'lightsRise': [F(bell(74 + [0, 2, 4, 7, 9][i % 5] + 12 * (i // 5), 0.6, 0.5, 'glk'), i * 0.045, 0.6, -0.3 + 0.08 * i) for i in range(12)]
    elif n == 'starHit': F(spark(22, 0.45, 1, 92, 114)); F(bell(98, 0.9, 1.6)); F(bell(86, 0.7, 1.6), 0, 0.8)
    elif n == 'firework': a, b = fworks(1); F(a, -0.42, 0.8); F(b)
    elif n == 'sparkler': F(fade(wide(crackle(d, 210, 3500, 12000, 1.0) * 0.6 + hp(nz(d * SR), 6000) * 0.05, 5, 0.5), 0.1, 0.4))
    elif n == 'jingle': [F(sleigh(0.9 * np.sin(np.pi * min(1, (i + 1) / (d / 0.0625))) ** 0.4, i), i * 0.0625 + hum(0.006), 0.6) for i in range(int(d / 0.0625))]
    elif n == 'plop': F(thump(140, 0.07), 0, 0.9); F(crunch(1.0, 0.16)); F(pop(420, 170, 0.12, 0.6), 0.01)
    elif n == 'blinkS': F(pop(900, 1300, 0.045, 0.6)); F(pop(1300, 900, 0.045, 0.5), 0.08)
    elif n == 'shake': x = tt(0.14); F(fade((bp(nz(len(x)), 300, 1700) * np.exp(-x * 42) * 1.2 + 0.8 * np.sin(TAU * 185 * x) * np.exp(-x * 38)), 0.001)); F(sleigh(0.6, int(t * 10)), 0.01, 0.5)
    elif n == 'growl': F(growlfx(0.75, 58, 1.8, 620))
    elif n == 'lid': F(pop(180, 620, 0.12, 1.0)); F(whoosh(0.3, 500, 3000, 0.6, 0.25), 0.02)
    elif n == 'throwW': F(whoosh(0.32, 500, 3000, 1.7, 0.8, -0.9))
    elif n == 'splat': F(splatfx(1.0))
    elif n == 'splatBig': F(splatfx(1.25, True)); F(boomfx(0.55), 0, 0.7); F(crunch(1.0, 0.35), 0.05)
    elif n == 'slide': F(fade(wide(tvf(nz(d * SR), np.linspace(2400, 500, int(d * SR)), 0.9) * 0.45, 9, 0.5), 0.12, 0.2)); F(crunch(0.5, 0.4), 0.1)
    elif n == 'whistle':  # innocent little whistle
        for dt, a, b, l in ((0, 1480, 1500, 0.15), (0.2, 1660, 1680, 0.13), (0.38, 1980, 1470, 0.36)): x = tt(l); f = a + (b - a) * smooth(x / l, 0.2, 1) + 22 * np.sin(TAU * 6 * x); F(fade((np.sin(sweep(f)) + 0.05 * bp(nz(len(x)), 1200, 4000)) * np.sin(np.pi * np.clip(x / l, 0, 1)) ** 0.4 * 0.5, 0.012, 0.03), dt)
    elif n == 'snowDrop': F(crunch(0.6, 0.12)); F(pop(300, 160, 0.09, 0.4))
    elif n == 'slam': F(boomfx(0.95)); x = tt(0.9); F(sum(np.sin(TAU * f * x) * np.exp(-x * k) for f, k in ((210, 7), (347, 9), (593, 12), (911, 16), (1530, 22))) * 0.2); F(crunch(1.0, 0.25), 0.02, 0.8)
    elif n == 'ribbon': x = tt(0.42); F(fade(wide(tvf(nz(len(x)), np.linspace(700, 3400, len(x)), 1.0) * (0.55 + 0.45 * np.sin(TAU * 26 * x)) * np.sin(np.pi * x / 0.42) * 0.8, 9, 0.5))); F(crunch(0.4, 0.08), 0.4)
    elif n == 'cap': F(bell(CAPN[e['who']], 0.55, 0.12, 'cel'), 0, 1.6, 0)
    else: raise SystemExit(f'unknown sound {n}')
for e in E['sfx']: play(e)

# ---------------------------------------------------------------- reverb and mixing
def ir(rt, pre, bright, seed, size=1.0):  # room response: early echoes, then a tail whose highs die sooner
    r = np.random.default_rng(seed); n = int((rt * 1.25 + pre) * SR); t = np.arange(n) / SR; o = np.zeros((n, 2)); k = int(pre * SR)
    for c in range(2):
        w = r.standard_normal(n); y = 0
        for a, b, m in ((90, 350, 1.12), (350, 1200, 1.0), (1200, 3800, 0.72), (3800, bright, 0.42)): y = y + bp(w, a, b) * np.exp(-6.91 * t / (rt * m))
        y *= smooth(t, 0, 0.03 * size); o[k:, c] = y[:n - k]
        for i in range(12): j = k + int((0.004 + 0.062 * size * r.random() ** 1.2) * SR); o[j, c] += r.choice([-1, 1]) * 3.2 * np.exp(-i * 0.13)
    return o / np.sqrt((o ** 2).sum(0).mean())
def wet(x, h): return np.stack([fftconvolve(x[:, c], h[:, c])[:len(x)] for c in range(2)], 1)
HALL, ROOM = ir(2.3, 0.022, 9000, 3), ir(0.9, 0.008, 10000, 5, 0.6)
b = {k: v.b for k, v in B.items()}
b['orch'] = peak(peak(hp(b['orch'], 45), 320, 1.5, 1.0), 2600, -2.0, 0.9); b['lead'] = peak(hp(b['lead'], 60), 3000, 1.5, 0.8); b['low'] = lp(b['low'], 7000)
send = 0.50 * b['orch'] + 0.42 * b['pluck'] + 0.17 * hp(b['drum'], 180) + 0.10 * hp(b['low'], 120) + 0.36 * b['lead']
music = 0.95 * b['orch'] + 0.95 * b['pluck'] + 0.95 * b['drum'] + 1.0 * b['low'] + 0.95 * b['lead'] + wet(send, HALL) * 0.36
# Leon stops time: the record slows to a halt, then only the frozen chord is left
i0, L = int(10.75 * SR), int(0.42 * SR); u = np.arange(L) / L; pos = i0 + np.cumsum((1 - u) ** 1.6); m0 = music.copy()
for c in range(2): music[i0:i0 + L, c] = np.interp(pos, np.arange(len(m0)), m0[:, c]) * (1 - smooth(u, 0.75, 1))
i1 = int(13.98 * SR); music[i0 + L:i1] = 0; fr = FROZEN.b; music += fr + wet(hp(fr, 120), HALL) * 0.36 * np.where(np.arange(len(fr)) < int(14.6 * SR), 1, 0)[:, None]
# snow on the lens muffles everything for a moment
a, z = int(28.0 * SR), int(28.62 * SR); mf = lp(music[a - SR:z + SR], 420, 2)[SR:SR + z - a]; w = np.interp(np.arange(z - a) / SR, [0, 0.02, 0.42, 0.62], [0, 1, 1, 0])[:, None]; music[a:z] = music[a:z] * (1 - w) + mf * w * 1.2
fx = hp(FX.b, 28); fx = fx + wet(hp(fx, 150), ROOM) * 0.16 + wet(hp(fx, 200), HALL) * 0.10; dry = DRY.b + wet(DRY.b, ROOM) * 0.10
# the music steps back a little whenever a big effect hits
def follow(x, at, rl):
    e = np.abs(x).max(1); h = 48; e = e[:len(e) // h * h].reshape(-1, h).max(1); ka, kr = np.exp(-h / SR / at), np.exp(-h / SR / rl); o = np.zeros(len(e)); s = 0.0
    for i, v in enumerate(e): k = ka if v > s else kr; s = k * s + (1 - k) * v; o[i] = s
    return np.interp(np.arange(len(x)), np.arange(len(o)) * h + h / 2, o)
duck = 1 - 0.42 * np.clip((follow(fx + dry, 0.004, 0.16) - 0.12) / 0.6, 0, 1); MUS, SFX = 0.62, 0.80
mix = music * MUS * duck[:, None] + (fx + dry) * SFX
# mastering: gentle glue, a touch of air, then loudness and a look-ahead limiter
g = follow(mix, 0.012, 0.18); mix *= (1 / (1 + np.maximum(0, g / 0.42 - 1) * 0.45))[:, None]; mix = hp(mix, 26); mix = peak(mix, 95, 1.2, 0.8); mix = mix + 0.12 * hp(mix, 7500)
mid, side = mix.mean(1), (mix[:, 0] - mix[:, 1]) / 2; side = hp(side, 130) * 1.12; mix = np.stack([mid + side, mid - side], 1)[:N]
def lufs(x):
    k = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x, axis=0); k = lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], k, axis=0); h = int(0.1 * SR); p = (k[:len(k) // h * h] ** 2).reshape(-1, h, 2).mean(1).sum(1); q = np.convolve(p, np.ones(4) / 4, 'valid'); l = -0.691 + 10 * np.log10(q + 1e-12); q = q[l > -70]; l = l[l > -70]; th = -0.691 + 10 * np.log10(q.mean()) - 10; return -0.691 + 10 * np.log10(q[l > th].mean())
def limit(x, ceil=0.86):
    from scipy.ndimage import maximum_filter1d, minimum_filter1d, uniform_filter1d
    up = np.maximum(np.abs(x).max(1), np.abs(np.stack([np.interp(np.arange(N) + 0.5, np.arange(N), x[:, c]) for c in range(2)], 1)).max(1)); g = np.minimum(1, ceil / np.maximum(up, 1e-9)); W = int(0.004 * SR) * 2 + 1; g = minimum_filter1d(g, W); rel = np.exp(-1 / (0.09 * SR)); s = 1.0; gl = g.tolist(); o = np.empty(N)
    for i, v in enumerate(gl): s = v if v < s else 1 - (1 - s) * rel if 1 - (1 - s) * rel < v else v; o[i] = s
    return x * uniform_filter1d(o, W)[:, None]
TARGET = -14.0; t = np.arange(N) / SR; mix = mix * (np.interp(t, [0, 0.03, DUR - 0.75, DUR - 0.03, DUR], [0, 1, 1, 0, 0]) ** 1.0)[:, None]; gain = 10 ** ((TARGET - lufs(mix)) / 20)
for _ in range(4): out = limit(mix * gain); gain *= 10 ** ((TARGET - lufs(out)) / 20)
out = limit(mix * gain); wavfile.write(os.path.join(OUT, 'audio.wav'), SR, (np.clip(out, -1, 1) * 32767 + R.uniform(-0.5, 0.5, out.shape)).round().astype(np.int16))
if '--stems' in sys.argv:
    for n, x in (('music', music[:N] * MUS), ('fx', (fx + dry)[:N] * SFX)): wavfile.write(os.path.join(OUT, f'stem_{n}.wav'), SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
NAMES = {'aaron': 'Aaron', 'flare': 'Flare', 'eric': 'Eric', 'leon': 'Leon', 'greg': 'Greg', 'everyone': 'Everyone'}
ts = lambda x: '%02d:%02d:%02d,%03d' % (x // 3600, x // 60 % 60, x % 60, round(x % 1 * 1000) % 1000)
open(os.path.join(OUT, 'captions.srt'), 'w').write('\n'.join(f"{i + 1}\n{ts(c['t0'])} --> {ts(c['t1'])}\n{NAMES.get(c['who'], c['who'])}: {c['text']}\n" for i, c in enumerate(E['captions'])))
print(f"audio {DUR:.2f}s  loudness {lufs(out):.1f} LUFS  peak {20 * np.log10(np.abs(out).max()):.1f} dB  limiter max {20 * np.log10((np.abs(mix * gain).max() + 1e-9) / 0.86):.1f} dB")
