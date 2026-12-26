"""Every sound effect of the film, made from scratch: name -> function(R, d, o) that gives a stereo sound starting at once.
R = seeded noise (each use of a sound is a little different), d = wanted length in seconds or None, o = the cue itself."""
import os
import numpy as np
from dsp import *

FX = {}   # name -> (function, loudness of the loudest moment in LUFS when g = 1, room send)
def fx(name, lv, send=0.5):
    def deco(f): FX[name] = (f, lv, send); return f
    return deco


# ---------------------------------------------------------------- building blocks
def clicks(R, d, rate, lo, hi, dec=0.002, amp=None, env=None):  # many tiny broken bits
    n = int(d * SR); y = np.zeros(n + 2400); k = max(1, int(rate * d)); pos = (R(0, 1, k) if env is None else np.interp(R(0, 1, k), np.cumsum(env) / np.sum(env), np.linspace(0, 1, len(env)))) * (n - 1)
    for p in pos.astype(int): m = int(min(2400, dec * SR * R(2, 8))); y[p:p + m] += R.nz(m) * np.exp(-np.arange(m) / (dec * SR * R(0.5, 1.6))) * R.r.exponential(0.6)
    return bp(y, lo, hi)
def crunch(R, d=0.2, lo=700, hi=5200, v=1.0):  # snow squeezed under a boot
    n = int((d + 0.12) * SR); y = np.zeros(n); k = int(420 * d / 0.2)
    for i, a in zip((np.clip(R.r.beta(1.6, 2.6, k), 0, 1) * d * SR).astype(int), R.r.exponential(1, k)): m = min(60, n - i); y[i:i + m] += a * R.nz(m) * np.exp(-np.arange(m) / R(5, 22))
    y = bp(y, lo, hi) + 0.5 * bp(y, 220, 700); return fade(y / (np.abs(y).max() + 1e-9) * v, 0.001, 0.03)
def thump(f=70, d=0.22, v=1.0, bend=1.4): t = tt(d * 3); return fade(np.sin(sweep(f + f * bend * np.exp(-t * 40))) * np.exp(-t / d * 1.6) * v, 0.002)
def whoosh(R, d=0.5, lo=300, hi=2600, v=1.0, pk=0.55, move=0.8, res=1.3):
    t = tt(d); u = t / d; e = np.where(u < pk, (u / pk) ** 2, ((1 - u) / (1 - pk)) ** 1.6); fc = lo + (hi - lo) * np.sin(np.pi * np.clip(u / pk / 2, 0, 1)) ** 1.5; y = tvf(R.nz(len(t)), fc, res) + 0.35 * lp(R.nz(len(t)), 260); p = move * (u * 2 - 1); return fade(np.stack([y * (1 - p), y * (1 + p)], 1) * e[:, None] * v * 0.75)
def bell(m, d=1.2, bright=1.0, inh=1.0): f = hz(m); t = tt(d * 2.4); return fade(modes(t, [f, f * 2.0 * inh, f * 3.01, f * 4.16, f * 5.43, f * 6.8], [1, 0.42 * bright, 0.26 * bright, 0.2 * bright, 0.12 * bright, 0.08 * bright], [d, d * 0.6, d * 0.42, d * 0.3, d * 0.2, d * 0.13]), 0.0008, 0.05)
def glass(R, f=2200, d=0.35, n=6, v=1.0): t = tt(d * 3); fs = f * np.cumprod(np.r_[1, R(1.18, 1.62, n - 1)]); return fade(modes(t, fs[fs < 17000], np.r_[1, R(0.3, 0.9, n - 1)], d * np.r_[1, R(0.25, 0.8, n - 1)]) * v, 0.0004)
def boomy(R, v=1.0, d=2.2, f=34): t = tt(d); y = np.sin(sweep(f + 80 * np.exp(-t * 9))) * np.exp(-t * 2.0) * 1.1 + lp(R.nz(len(t)), 700) * np.exp(-t * 7) * 1.1 + bp(R.nz(len(t)), 900, 6000) * np.exp(-t * 20) * 0.8; return fade(wide(np.tanh(y * 1.5) * v, 15, 0.35), 0.001, 0.2)
def crackle(R, d, rate, lo=1500, hi=9000): return clicks(R, d, rate, lo, hi, 0.0009)[:int(d * SR)]
def firebed(R, d): t = tt(d); slow = np.clip(1 + 5 * lp(R.nz(len(t)), 7) * 30, 0.35, 2.0); y = lp(R.nz(len(t)), 420) * slow + 0.30 * bp(R.nz(len(t)), 500, 2200) * np.clip(np.abs(lp(R.nz(len(t)), 11)) * 60, 0.2, 2.5); return wide(y * 0.9 + 0.5 * crackle(R, d, 60), 13, 0.4)
def pop_(f0=300, f1=900, d=0.09): t = tt(d); return fade(np.sin(sweep(f0 + (f1 - f0) * (t / d) ** 0.6)) * np.sin(np.pi * t / d) ** 0.6, 0.002, 0.01)
def sparkles(R, n=14, d=0.9, lo=90, hi=110, up=True):
    c = Clip(d + 1.0); sc = [m for m in range(lo, hi) if m % 12 in (2, 4, 6, 9, 11)]; ns = np.sort(R.r.choice(sc, n)); ns = ns if up else ns[::-1]
    for i, m in enumerate(ns): c.add(bell(int(m), R(0.18, 0.5), 0.35), d * (i / n) ** 0.85 + R(0, 0.02), 0.4, R(-0.8, 0.8))
    return fade(c.b, 0.001, 0.1)
def reson(x, f, q): w = TAU * f / SR; r = np.exp(-w / (2 * q)); return lfilter([1 - r], [1, -2 * r * np.cos(w), r * r], x)
VOW = {'a': ((760, 9), (1250, 10), (2600, 14)), 'aw': ((560, 8), (860, 9), (2500, 14)), 'o': ((430, 8), (820, 9), (2500, 14)), 'e': ((520, 9), (1900, 13), (2650, 15)), 'i': ((310, 8), (2250, 14), (3000, 16)), 'u': ((330, 8), (900, 9), (2300, 14))}
def throat(R, f0, vows, breath=0.12, jit=0.012, vib=0.01, bright=1.0):  # a simple singing or shouting throat; vows = [(vowel, weight curve)]
    n = len(f0); t = np.arange(n) / SR; f = f0 * (1 + vib * np.sin(TAU * R(4.6, 6.2) * t + R(0, 6))) * (1 + jit * lp(R.nz(n), 22) * 25); ph = np.cumsum(f) / SR + R(); src = lp(2 * (ph % 1) - 1, 900 * bright, 1) + breath * hp(R.nz(n), 900); y = 0
    for v, w in vows: y = y + w * sum(reson(src, a, q) * g for (a, q), g in zip(VOW[v], (1.0, 0.75, 0.5)))
    return y
def growl(R, d, f0=70, bright=900, rough=27):  # a big chest
    t = tt(d); e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 0.7; f = f0 * (1 + 0.25 * np.sin(np.pi * t / d)) * (1 + 0.05 * lp(R.nz(len(t)), 25) * 18); ph = np.cumsum(f) / SR; src = np.tanh(3 * (2 * (ph % 1) - 1)) * (0.55 + 0.45 * np.sin(TAU * rough * t + 1.5 * np.sin(TAU * 3 * t))); y = peak(peak(lp(src, bright * 2.2, 2), bright * 0.45, 9, 2.2), bright, 8, 2.5) + 0.45 * bp(R.nz(len(t)), 300, 1900) * np.abs(np.sin(TAU * rough / 2 * t)); return np.tanh(y * e * 0.8)
def servo(R, d, f0, f1, res=6): t = tt(d); f = f0 + (f1 - f0) * smooth(t, 0, d); y = (2 * ((np.cumsum(f) / SR) % 1) - 1) * 0.5 + np.sign(np.sin(sweep(f * 2.01))) * 0.25; return tvf(y, f * 5, res) * 0.25 + lp(y, 2200) * 0.3


# ---------------------------------------------------------------- feet and hands
def _step(R, floor, run):
    k = 1.25 if run else 1.0
    if floor == 'snow': y = np.zeros(int(0.42 * SR)); a = crunch(R, R(0.10, 0.15), 650, 4800); b = crunch(R, R(0.07, 0.11), 900, 6000, 0.7); h = thump(R(58, 72), 0.07, 0.5); y[:len(a)] += a; i = int(R(0.055, 0.085) * SR); y[i:i + len(b)] += b[:len(y) - i]; y[:len(h)] += h[:len(y)]
    elif floor == 'stone': t = tt(0.32); y = modes(t, [R(180, 230), R(820, 960), R(1900, 2300), R(3300, 3900)], [0.8, 0.35, 0.28, 0.16], [0.03, 0.016, 0.01, 0.007]) + bp(R.nz(len(t)), 900, 6500) * np.exp(-t * 170) * 0.8 + bp(R.nz(len(t)), 2200, 8000) * smooth(t, 0.02, 0.05) * np.exp(-np.maximum(0, t - 0.05) * 60) * 0.10
    else: t = tt(0.34); y = modes(t, [R(88, 112), R(170, 210), R(330, 420), R(700, 900)], [1.0, 0.7, 0.35, 0.18], [0.045, 0.035, 0.02, 0.012]) + lp(R.nz(len(t)), 1800) * np.exp(-t * 150) * 0.9; i = int(R(0.05, 0.08) * SR); y[i:] += 0.35 * (modes(t, [R(210, 260), R(600, 760)], [1, 0.4], [0.02, 0.012]) + bp(R.nz(len(t)), 1500, 5000) * np.exp(-t * 220) * 0.6)[:len(y) - i]
    return st(fade(y * k, 0.0006, 0.04))
@fx('step', -33, 0.5)
def step(R, d, o): return _step(R, o.get('floor', 'wood'), False)
@fx('runstep', -29.5, 0.5)
def runstep(R, d, o): return _step(R, o.get('floor', 'wood'), True)
@fx('patter', -25, 0.5)
def patter(R, d, o):  # lots of small feet
    d = d or 1.4; c = Clip(d + 0.4); t = 0.0
    while t < d: c.add(_step(R, o.get('floor', 'wood'), True), t, R(0.4, 1.0) * min(1, (d - t) * 3 + 0.2), R(-0.6, 0.6)); t += R(0.035, 0.085)
    return c.b
@fx('squelch', -25)
def squelch(R, d, o): t = tt(0.34); f = 420 + 500 * np.sin(np.pi * t / 0.34) ** 2 + 90 * np.sin(TAU * 31 * t); return wide(fade(tvf(R.nz(len(t)), f, 5) * np.sin(np.pi * t / 0.34) ** 0.6 * (0.55 + 0.45 * np.sin(TAU * 38 * t)) + 0.5 * bp(R.nz(len(t)), 1800, 5200) * np.exp(-t * 26), 0.004, 0.05), 7, 0.3)
@fx('slip', -23)
def slip(R, d, o): t = tt(0.42); f = 700 + 1900 * (t / 0.42) ** 1.6; y = np.sin(sweep(f)) * np.sin(np.pi * t / 0.42) ** 0.8 * 0.55 + tvf(R.nz(len(t)), f * 1.4, 4) * 0.25 * np.exp(-t * 4); return wide(fade(y, 0.01, 0.05), 9, 0.3)
@fx('clap', -23)
def clap_(R, d, o): t = tt(0.22); y = sum(bp(R.nz(len(t)), 700, 5200) * np.where(t > q, np.exp(-np.maximum(0, t - q) * 190), 0) * a for q, a in ((0, 0.6), (0.009, 0.8), (0.017, 1.0))) + 0.5 * bp(R.nz(len(t)), 600, 3000) * np.exp(-t * 34) * 0.25; return st(fade(y, 0.0004, 0.05))
@fx('snap', -23)
def snap(R, d, o): t = tt(0.2); return st(fade(bp(R.nz(len(t)), 1400, 5200) * np.exp(-t * 75) * 1.5 + 0.7 * np.sin(TAU * 2350 * t) * np.exp(-t * 85) + 0.5 * np.sin(TAU * 1240 * t) * np.exp(-t * 70), 0.0004))
@fx('cloth_pull', -29)
def cloth(R, d, o): t = tt(0.42); e = np.sin(np.pi * t / 0.42) ** 0.7 * (0.5 + 0.5 * np.abs(np.sin(TAU * R(5, 8) * t + R(0, 3)))); return wide(fade(tvf(R.nz(len(t)), 1400 + 1500 * np.sin(np.pi * t / 0.42), 0.9) * e, 0.02, 0.06), 8, 0.4)
@fx('paper', -28)
def paper(R, d, o): d = d or 0.7; e = np.sin(np.pi * np.linspace(0, 1, 60)) + 0.4 * R(0, 1, 60); y = clicks(R, d, 260, 1800, 11000, 0.0012, env=e); return wide(fade(y + 0.12 * hp(R.nz(len(y)), 4000) * np.interp(np.arange(len(y)), np.linspace(0, len(y), 60), e), 0.01, 0.05), 6, 0.5)
@fx('cardboard', -26)
def cardboard(R, d, o): c = Clip(0.7); c.add(thump(150, 0.05), 0, 0.8).add(bp(R.nz(int(0.3 * SR)), 300, 2600) * np.sin(np.pi * tt(0.3) / 0.3) * (0.4 + 0.6 * np.abs(np.sin(TAU * 17 * tt(0.3)))) * 0.6, 0.03).add(modes(tt(0.15), [240, 420, 690], [1, 0.6, 0.4], [0.03, 0.02, 0.015]), 0.3, 0.7); return fade(c.b, 0.001, 0.05)


# ---------------------------------------------------------------- doors, wood, metal, kitchen
def creak_(R, d, f=34, bright=1.0):  # wood that sticks and slips
    t = tt(d); rate = f * (1 + 0.55 * np.sin(np.pi * t / d) + 0.5 * lp(R.nz(len(t)), 3) * 60); ph = np.cumsum(np.clip(rate, 8, 160)) / SR; p = np.diff(np.floor(ph), prepend=0) * R(0.5, 1.0, len(t)); y = sum(reson(p, a * R(0.94, 1.06), q) * g for a, q, g in ((430, 14, 1), (760, 18, 0.9), (1280, 22, 0.8 * bright), (2150, 24, 0.5 * bright))); return y * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 0.5
@fx('creak', -27)
def creak(R, d, o): return wide(fade(creak_(R, d or R(0.7, 1.0), R(28, 40)), 0.02, 0.08), 9, 0.3)
@fx('door', -24)
def door(R, d, o): c = Clip(1.0); c.add(clicks(R, 0.05, 160, 900, 6000), 0, 1.2).add(modes(tt(0.1), [620, 1450, 2700], [0.7, 0.5, 0.3], [0.02, 0.012, 0.008]), 0.012, 0.8).add(creak_(R, 0.45, 46) * 6, 0.09, 0.35).add(whoosh(R, 0.5, 200, 900, 0.5, 0.45, 0.2), 0.08); return fade(c.b, 0.001, 0.05)
@fx('door_close', -22)
def door_close(R, d, o): c = Clip(0.8); c.add(whoosh(R, 0.3, 200, 800, 0.4, 0.8, 0.1), 0).add(thump(82, 0.11), 0.24, 1.0).add(modes(tt(0.3), [165, 310, 540, 900], [1, 0.6, 0.35, 0.2], [0.06, 0.04, 0.025, 0.015]), 0.24, 0.8).add(modes(tt(0.1), [900, 2100, 3400], [0.7, 0.5, 0.3], [0.015, 0.01, 0.007]), 0.275, 0.7); return fade(c.b, 0.002, 0.05)
@fx('door_glass', -23)
def door_glass(R, d, o): c = Clip(1.3); c.add(whoosh(R, 0.6, 250, 1300, 0.6, 0.5, 0.4), 0).add(thump(95, 0.09), 0.08, 0.6); [c.add(glass(R, R(1500, 2300), 0.09, 5), 0.1 + i * 0.035, 0.16) for i in range(5)]; return fade(c.b, 0.002, 0.06)
@fx('slam', -15)
def slam(R, d, o): c = Clip(1.4); c.add(boomy(R, 0.8, 1.2, 46), 0).add(modes(tt(0.9), [150, 247, 393, 611, 930], [1, 0.8, 0.6, 0.4, 0.25], [0.14, 0.11, 0.08, 0.06, 0.04]), 0, 0.8).add(clicks(R, 0.2, 120, 800, 6000), 0.01, 0.6); return fade(c.b, 0.0008, 0.1)
@fx('slam_soft', -20)
def slam_soft(R, d, o): c = Clip(0.7); c.add(thump(74, 0.14), 0, 1).add(modes(tt(0.4), [150, 260, 430], [1, 0.6, 0.3], [0.07, 0.05, 0.03]), 0, 0.7).add(lp(R.nz(int(0.2 * SR)), 900) * np.exp(-tt(0.2) * 40), 0, 0.8); return fade(c.b, 0.001, 0.05)
@fx('thud', -20)
def thud(R, d, o): c = Clip(0.7); c.add(thump(R(58, 70), 0.17), 0).add(lp(R.nz(int(0.25 * SR)), 600) * np.exp(-tt(0.25) * 30), 0, 1.1).add(modes(tt(0.2), [130, 240], [0.6, 0.4], [0.05, 0.03]), 0); return fade(c.b, 0.001, 0.05)
@fx('thump_small', -25)
def thump_small(R, d, o): c = Clip(0.4); c.add(thump(R(92, 120), 0.07), 0).add(lp(R.nz(int(0.12 * SR)), 1200) * np.exp(-tt(0.12) * 55), 0, 0.8); return fade(c.b, 0.001, 0.04)
@fx('soft_hit', -24)
def soft_hit(R, d, o): c = Clip(0.4); c.add(thump(R(100, 125), 0.06), 0, 0.9).add(bp(R.nz(int(0.14 * SR)), 250, 2600) * np.exp(-tt(0.14) * 48), 0, 1.0); return fade(c.b, 0.001, 0.04)
@fx('land', -20)
def land(R, d, o): c = Clip(0.6); c.add(thump(66, 0.15), 0).add(_step(R, o.get('floor', 'wood'), True), 0, 0.9).add(_step(R, o.get('floor', 'wood'), True), 0.028, 0.6).add(cloth(R, None, o), 0.01, 0.16); return c.b
@fx('land_small', -24)
def land_small(R, d, o): c = Clip(0.5); c.add(thump(88, 0.09), 0, 0.8).add(_step(R, o.get('floor', 'wood'), True), 0, 0.9); return c.b
@fx('body_fall', -19.5)
def body_fall(R, d, o): c = Clip(0.9); c.add(thump(60, 0.16), 0).add(lp(R.nz(int(0.3 * SR)), 1100) * np.exp(-tt(0.3) * 26), 0, 0.9).add(thump(84, 0.1), 0.11, 0.6).add(cloth(R, None, o), 0.05, 0.4).add(crunch(R, 0.2) if o.get('floor') == 'snow' else _step(R, 'wood', True), 0.1, 0.5); return fade(c.b, 0.001, 0.05)
def metal(R, f=420, d=0.6, n=9, v=1.0): t = tt(d * 2.6); fs = f * np.cumprod(np.r_[1, R(1.12, 1.55, n - 1)]); fs = fs[fs < 15000]; return modes(t, fs, np.r_[0.8, R(0.35, 1.0, len(fs) - 1)], d * np.r_[1, R(0.2, 0.75, len(fs) - 1)]) * v + 0.8 * hp(R.nz(len(t)), 2500) * np.exp(-t * 160)
@fx('clang', -19)
def clang(R, d, o): return wide(fade(metal(R, R(330, 520), 0.5), 0.0005, 0.1), 7, 0.4)
@fx('clatter', -22)
def clatter(R, d, o):
    c = Clip(1.2); t = 0
    for i in range(9): c.add(metal(R, R(700, 1500), R(0.06, 0.16), 7), t, R(0.35, 1) * 0.85 ** i, R(-0.4, 0.4)); t += R(0.05, 0.13)
    return fade(c.b, 0.0005, 0.08)
@fx('plates', -26)
def plates(R, d, o):
    d = d or 1.2; c = Clip(d + 0.5); t = 0.02
    while t < d: c.add(glass(R, R(1500, 2700), R(0.05, 0.12), 6), t, R(0.3, 1), R(-0.4, 0.4)); c.add(thump(R(240, 330), 0.02), t, 0.3); t += R(0.10, 0.24)
    return fade(c.b, 0.0005, 0.08)
@fx('can_roll', -26)
def can_roll(R, d, o): d = d or 1.3; t = tt(d); w = np.linspace(17, 7, len(t)); ph = np.cumsum(w) / SR; y = sum(reson(R.nz(len(t)), f, 30) * g for f, g in ((640, 1), (1480, 0.8), (2900, 0.5))) * (0.35 + 0.65 * np.abs(np.sin(np.pi * ph)) ** 3); return wide(fade(y * np.exp(-t / d * 1.5), 0.01, 0.15), 8, 0.4)
@fx('avalanche', -15, 0.6)
def avalanche(R, d, o):  # a whole closet comes out
    d = d or 2.3; c = Clip(d + 0.8); env = lambda x: np.sin(np.pi * np.clip(x / d, 0, 1)) ** 0.5
    for i in range(70): t = R(0, 1) ** 1.25 * d; k = R(); q = R(-0.8, 0.8); a = R(0.3, 1.0) * env(t + 0.08); c.add(thump(R(60, 130), R(0.05, 0.12)) if k < 0.4 else metal(R, R(600, 1600), R(0.05, 0.14), 6) * 0.45 if k < 0.65 else glass(R, R(1500, 2800), 0.08, 5) * 0.4 if k < 0.78 else cardboard(R, None, o) * 0.7, t, a, q)
    x = tt(d); c.add(wide(lp(R.nz(len(x)), 520) * env(x) * 0.8 + bp(R.nz(len(x)), 700, 3600) * env(x) * 0.22, 14, 0.5), 0).add(boomy(R, 0.5, 1.4, 40), 0.25, 0.8); return fade(c.b, 0.01, 0.2)
@fx('crash_soft', -17)
def crash_soft(R, d, o):
    c = Clip(1.4); c.add(boomy(R, 0.7, 1.0, 50), 0)
    for i in range(16): c.add(cardboard(R, None, o) if R() < 0.5 else thump(R(90, 160), 0.06), R(0, 0.5), R(0.3, 0.9), R(-0.6, 0.6))
    return fade(c.b, 0.001, 0.1)
@fx('crash_gifts', -17)
def crash_gifts(R, d, o):
    c = Clip(1.6)
    for i in range(26): c.add(cardboard(R, None, o) if R() < 0.6 else sleigh_(R) * 0.5 if R() < 0.4 else thump(R(80, 150), 0.07), R(0, 1) ** 1.5 * 0.9, R(0.35, 1.0), R(-0.7, 0.7))
    return fade(c.b, 0.001, 0.12)
@fx('bowling', -14, 0.7)
def bowling(R, d, o):  # a perfect strike
    c = Clip(1.8); c.add(boomy(R, 0.55, 0.9, 58), 0)
    for i in range(15): t = tt(0.3); c.add(modes(t, [R(520, 760), R(1250, 1500), R(2200, 2700)], [1, 0.55, 0.3], [0.05, 0.03, 0.02]) + bp(R.nz(len(t)), 900, 5000) * np.exp(-t * 150) * 0.6, R(0, 1) ** 1.8 * 0.75, R(0.4, 1.0), R(-0.7, 0.7))
    return fade(c.b, 0.0008, 0.1)
@fx('click', -29)
def click(R, d, o): t = tt(0.08); return st(fade(modes(t, [1150, 2600, 4400], [0.6, 0.6, 0.4], [0.008, 0.006, 0.004]) + hp(R.nz(len(t)), 2000) * np.exp(-t * 420) * 0.6, 0.0004))
@fx('beep', -25)
def beep(R, d, o): t = tt(0.16); return st(fade((np.sin(TAU * 1180 * t) + 0.25 * np.sin(TAU * 2360 * t)) * (t < 0.12), 0.004, 0.03) * 0.8)


# ---------------------------------------------------------------- bodies: sleep, noses, mouths, a crowd
@fx('snore', -27)
def snore(R, d, o):
    a = tt(1.15); f = 44 + 10 * np.sin(np.pi * a / 1.15); e = np.sin(np.pi * a / 1.15) ** 0.8; p = np.diff(np.floor(np.cumsum(f) / SR), prepend=0); y = (reson(p, 280, 5) * 1.4 + reson(p, 620, 7) + reson(p, 1500, 8) * 0.5) * 9 * e + 0.10 * bp(R.nz(len(a)), 300, 2400) * e
    b = tt(0.8); z = bp(R.nz(len(b)), 900, 5200) * np.sin(np.pi * b / 0.8) ** 1.2 * 0.16; return st(fade(np.r_[y, np.zeros(int(0.12 * SR)), z], 0.02, 0.05))
@fx('sniff', -29)
def sniff(R, d, o): t = tt(0.2); one = lambda: bp(R.nz(len(t)), 1300, 7000) * np.sin(np.pi * t / 0.2) ** 0.7 * (0.8 + 0.4 * t / 0.2); return st(fade(np.r_[one(), np.zeros(int(0.09 * SR)), one() * 1.15], 0.01, 0.03))
@fx('cough', -24)
def cough(R, d, o): t = tt(0.26); one = lambda k: (bp(R.nz(len(t)), 350, 3200) * 1.2 + throat(R, np.linspace(230, 150, len(t)) * k, [('a', 1.0)], 0.6) * 1.2) * np.minimum(1, t / 0.008) * np.exp(-t * 15); return st(fade(np.r_[one(1), np.zeros(int(0.07 * SR)), one(0.92) * 0.8], 0.002, 0.04))
@fx('slurp', -24)
def slurp(R, d, o): d = d or 1.0; t = tt(d); f = 700 + 1500 * (t / d) + 260 * np.sin(TAU * 11 * t); y = tvf(R.nz(len(t)), f, 5) * (0.45 + 0.55 * (np.sin(TAU * (24 + 14 * t / d) * t) > -0.2)) * smooth(t, 0, 0.12); return wide(fade(lp(y, 6500), 0.02, 0.03), 7, 0.25)
@fx('suck', -20)
def suck(R, d, o): d = d or 1.0; t = tt(d); u = t / d; y = tvf(R.nz(len(t)), 250 + 2600 * u ** 2.2, 2.2) * u ** 1.5; c = Clip(d + 0.4); c.add(wide(fade(y, 0.02, 0.015), 11, 0.5), 0).add(pop_(520, 160, 0.13), d - 0.02, 1.4).add(thump(90, 0.09), d - 0.01, 1.0); return c.b
def crowd(R, d, n, f, vows, gl=(1.0, 1.0), sp=0.12, br=0.2, clap_n=0):
    c = Clip(d + 0.6)
    for i in range(n):
        q = R(0.75, 1.0) * d; t = tt(q); u = t / q; f0 = f * R(0.72, 1.55) * (gl[0] + (gl[1] - gl[0]) * smooth(u, 0.1, 0.95)); e = smooth(t, 0, R(0.04, 0.10)) * (1 - smooth(u, 0.55, 1.0)); w = [(v, np.interp(u, *k)) for v, k in vows]; c.add(throat(R, f0, w, br, 0.015, 0.012, R(0.8, 1.5)) * e, R(0, sp), R(0.4, 1.0), R(-0.9, 0.9))
    x = tt(d); c.add(wide(bp(R.nz(len(x)), 500, 3800) * smooth(x, 0, 0.1) * (1 - smooth(x / d, 0.5, 1)) * 0.05, 13, 0.5), 0)
    for i in range(clap_n): c.add(clap_(R, None, {}), R(0.1, d), R(0.05, 0.16), R(-0.9, 0.9))
    return fade(c.b, 0.01, 0.1)
@fx('crowd_cheer', -20, 0.8)
def crowd_cheer(R, d, o): d = d or 2.6; return crowd(R, d, 34, 300, [('i', ([0, 0.08, 0.16], [1, 0.5, 0])), ('e', ([0, 0.08, 0.3, 1], [0, 1, 1, 0.8])), ('a', ([0, 0.2, 0.6, 1], [0, 0.4, 0.6, 0.6]))], (0.9, 0.82), 0.5, 0.35, int(26 * d))
@fx('crowd_gasp', -24, 0.8)
def crowd_gasp(R, d, o): c = Clip(1.4); c.add(crowd(R, 0.55, 16, 300, [('a', ([0, 1], [1, 1]))], (0.75, 1.2), 0.10, 1.4), 0, 0.8); x = tt(0.5); c.add(wide(bp(R.nz(len(x)), 900, 5200) * np.sin(np.pi * x / 0.5) ** 0.8 * 0.35, 12, 0.6), 0); return c.b
@fx('crowd_aww', -23, 0.8)
def crowd_aww(R, d, o): return crowd(R, d or 1.6, 26, 270, [('aw', ([0, 1], [1, 1])), ('o', ([0, 1], [0.1, 0.6]))], (1.08, 0.74), 0.16, 0.2)


# ---------------------------------------------------------------- air
@fx('whoosh', -21)
def whoosh1(R, d, o): return whoosh(R, d or 0.55, 240, 2600, 1.4, 0.55, 0.9)
@fx('whoosh_s', -24)
def whoosh_s(R, d, o): return whoosh(R, d or 0.28, 480, 3300, 1.2, 0.48, 0.5)
@fx('zoom', -21)
def zoom(R, d, o): t = tt(0.5); u = t / 0.5; y = np.sin(sweep(260 + 1900 * u ** 2)) * np.sin(np.pi * u) * 0.35; return whoosh(R, 0.5, 300, 4200, 1.1, 0.4, 1.0) + wide(y, 9, 0.5)
@fx('fall', -22)
def fall(R, d, o): d = d or 1.0; t = tt(d); u = t / d; f = 1500 * (1 - u) ** 1.2 + 260 + 14 * np.sin(TAU * 7 * t); return wide(fade((np.sin(sweep(f)) + 0.12 * np.sin(2 * sweep(f))) * np.minimum(1, t / 0.03) * (1 - 0.35 * u) + 0.10 * tvf(R.nz(len(t)), f, 8), 0.02, 0.04), 9, 0.25)
@fx('fall_far', -27, 1.0)
def fall_far(R, d, o): return lp(fall(R, d or 1.8, o), 2400) * np.linspace(1, 0.2, len(tt(d or 1.8)))[:, None]
@fx('wind_cold', -25, 0.3)
def wind_cold(R, d, o): return wind(R, d or 2.6, 300, 900, 2.6)
def wind(R, d, lo, mv, res): t = tt(d); k = max(4, int(d * 1.5)); a = lambda: np.interp(t, np.linspace(0, d, k), R(0.25, 1.0, k)); mk = lambda: tvf(R.nz(len(t)), lo + mv * a(), res) * a(); return fade(np.stack([mk(), mk()], 1) + 0.10 * hp(np.stack([R.nz(len(t)), R.nz(len(t))], 1), 4500), min(0.8, d * 0.2), min(1.0, d * 0.3))
@fx('blizzard', -19, 0.4)
def blizzard(R, d, o): d = d or 3.0; return wind(R, d, 340, 1500, 2.8) + 0.5 * wind(R, d, 120, 300, 1.2) + fade(wide(crackle(R, d, 220, 3500, 12000) * 0.5, 9, 0.7), 0.4, 0.5)
@fx('tornado', -18, 0.4)
def tornado(R, d, o): d = d or 3.0; t = tt(d); r = np.sin(TAU * np.cumsum(1.6 + 1.2 * smooth(t, 0, d * 0.6)) / SR); y = tvf(R.nz(len(t)), 420 + 260 * r, 2.0) * (0.7 + 0.3 * r) + 0.9 * lp(R.nz(len(t)), 180); return fade(np.stack([y * (0.75 + 0.4 * r), y * (0.75 - 0.4 * r)], 1), min(0.5, d * 0.2), min(0.8, d * 0.25))


# ---------------------------------------------------------------- comedy
@fx('pop', -22)
def pop(R, d, o): c = Clip(0.3); c.add(pop_(R(240, 320), R(760, 980), 0.09), 0).add(bp(R.nz(900), 800, 5000) * np.exp(-np.arange(900) / 160), 0, 0.35); return c.b
@fx('plop', -23)
def plop(R, d, o): c = Clip(0.4); c.add(thump(140, 0.07), 0, 0.8).add(crunch(R, 0.12), 0, 0.5).add(pop_(420, 170, 0.12), 0.01, 0.7); return c.b
@fx('boing', -21)
def boing(R, d, o): t = tt(0.75); f = 150 * (1 + 0.55 * np.exp(-t * 3)) * (1 + 0.20 * np.exp(-t * 3.2) * np.sin(TAU * 21 * t)); ph = sweep(f); y = (np.sin(ph + 1.8 * np.exp(-t * 4) * np.sin(2.01 * ph)) + 0.3 * np.sin(3 * ph)) * np.exp(-t * 4.6); return wide(fade(y, 0.003, 0.1), 9, 0.3)
@fx('squeak', -27)
def squeak(R, d, o): t = tt(0.19); f = R(820, 1000) + 420 * np.sin(np.pi * t / 0.19) + 26 * np.sign(np.sin(TAU * 61 * t)); return st(fade((np.sin(sweep(f)) + 0.45 * np.sin(2 * sweep(f)) + 0.2 * np.sin(3 * sweep(f))) * np.sin(np.pi * t / 0.19) ** 0.6 + 0.10 * tvf(R.nz(len(t)), f * 1.5, 5), 0.006, 0.02))
@fx('squeak_up', -27)
def squeak_up(R, d, o): t = tt(0.21); f = R(980, 1120) + 900 * (t / 0.21) ** 1.4 + 26 * np.sign(np.sin(TAU * 66 * t)); return st(fade((np.sin(sweep(f)) + 0.4 * np.sin(2 * sweep(f))) * np.sin(np.pi * t / 0.21) ** 0.6 + 0.10 * tvf(R.nz(len(t)), f * 1.5, 5), 0.006, 0.02))
@fx('honk', -20)
def honk(R, d, o):  # a goose with an opinion
    def one(k, l): t = tt(l); f = 370 * k * (1 + 0.10 * np.sin(np.pi * t / l)); ph = np.cumsum(f) / SR; s = np.tanh(2.6 * (2 * (ph % 1) - 1)); return (reson(s, 980, 6) * 1.2 + reson(s, 1650, 8) + reson(s, 2900, 9) * 0.6 + 0.10 * bp(R.nz(len(t)), 900, 4000)) * np.sin(np.pi * t / l) ** 0.4
    c = Clip(0.7); c.add(one(1, 0.2), 0).add(one(1.12, 0.26), 0.24, 1.0); return fade(c.b, 0.004, 0.03)
@fx('popper', -18)
def popper(R, d, o): c = Clip(1.2); c.add(bp(R.nz(int(0.12 * SR)), 300, 7000) * np.exp(-tt(0.12) * 60), 0, 1.6).add(thump(130, 0.05), 0, 1.0).add(wide(clicks(R, 0.9, 120, 3000, 11000, 0.0012), 9, 0.7), 0.06, 0.25).add(whoosh(R, 0.4, 900, 4200, 0.4, 0.2, 0.6), 0.02); return fade(c.b, 0.0005, 0.1)
@fx('record_stop', -20)
def record_stop(R, d, o): t = tt(0.5); f = np.interp(t, [0, 0.12, 0.2, 0.34, 0.5], [900, 2600, 700, 1900, 120]); y = tvf(R.nz(len(t)), f, 5) + 0.45 * np.sin(sweep(f * 0.6)) * (0.6 + 0.4 * np.sin(TAU * 90 * t)); return wide(fade(y * np.exp(-t * 2.4), 0.003, 0.05), 6, 0.3)
@fx('whistle', -25)
def whistle(R, d, o):
    c = Clip(1.0)
    for dt, a, b, l in ((0, 1480, 1500, 0.15), (0.2, 1660, 1680, 0.13), (0.38, 1980, 1470, 0.36)): x = tt(l); f = a + (b - a) * smooth(x / l, 0.2, 1) + 22 * np.sin(TAU * 6 * x); c.add(fade((np.sin(sweep(f)) + 0.05 * bp(R.nz(len(x)), 1200, 4000)) * np.sin(np.pi * np.clip(x / l, 0, 1)) ** 0.4, 0.012, 0.03), dt)
    return c.b
@fx('crunch', -23)
def crunch1(R, d, o): c = Clip(0.6); c.add(crunch(R, 0.10, 900, 7000), 0).add(crunch(R, 0.12, 700, 5200), 0.13, 0.8).add(crunch(R, 0.10, 900, 6000), 0.29, 0.5); return c.b
@fx('snow_hit', -19)
def snow_hit(R, d, o): t = tt(0.6); y = 1.2 * bp(R.nz(len(t)), 260, 3800) * np.exp(-t * 26) + 0.9 * lp(R.nz(len(t)), 500) * np.exp(-t * 20); c = Clip(0.7); c.add(wide(np.tanh(y * 1.5), 8, 0.35), 0).add(crunch(R, 0.2), 0, 0.8).add(thump(95, 0.12), 0, 0.9); return fade(c.b, 0.0006, 0.05)
@fx('splat', -20)
def splat(R, d, o): c = Clip(0.7); c.add(snow_hit(R, d, o), 0, 0.6).add(squelch(R, None, o), 0.02, 0.8); return fade(c.b, 0.0006, 0.05)
@fx('sting_soft', -24, 0.8)
def sting_soft(R, d, o):  # three small notes that say: uh-oh
    c = Clip(2.0)
    for i, m in enumerate((74, 73, 68)): c.add(bell(m, 0.5, 0.6), i * 0.17, 0.8, -0.2 + 0.2 * i).add(bell(m - 12, 0.4, 0.3), i * 0.17, 0.6)
    return c.b
@fx('tick_stuck', -26)
def tick_stuck(R, d, o):
    c = Clip(1.0)
    for i in range(6): c.add(_tick(R, 1.0 if i % 2 else 1.18), i * 0.115 + 0.01 * R(), 0.95 - 0.12 * i)
    return c.b
def _tick(R, k=1.0): t = tt(0.09); return fade(modes(t, [1900 * k, 3300 * k, 5200 * k], [0.8, 0.6, 0.4], [0.010, 0.007, 0.005]) + hp(R.nz(len(t)), 2500) * np.exp(-t * 480) * 0.5 + 0.35 * thump(320 * k, 0.012)[:len(t)].sum() * 0, 0.0003)
@fx('ticks', -26)
def ticks(R, d, o):
    d = d or 1.0; c = Clip(d + 0.1); t = 0; i = 0
    while t < d: c.add(_tick(R, 1.12 if i % 2 else 0.94), t, 0.9); t += 0.125; i += 1
    return c.b
@fx('clock_tick', -26, 0.8)
def clock_tick(R, d, o): c = Clip(0.5); c.add(_tick(R, 0.62), 0).add(modes(tt(0.3), [310, 760], [0.7, 0.4], [0.05, 0.03]), 0, 0.6); return c.b


# ---------------------------------------------------------------- hits and blasts
@fx('hit', -16)
def hit(R, d, o): c = Clip(0.9); t = tt(0.3); c.add(thump(R(66, 80), 0.16), 0, 1.1).add(np.tanh(3 * bp(R.nz(len(t)), 300, 4200) * np.exp(-t * 34)), 0, 0.8).add(modes(tt(0.2), [R(200, 250), R(480, 560)], [0.8, 0.4], [0.03, 0.02]), 0, 0.8); return fade(c.b, 0.0006, 0.08)
@fx('boom', -12.5, 0.7)
def boom(R, d, o): c = Clip(2.6); c.add(boomy(R, 1.0), 0).add(wide(crackle(R, 1.2, 60, 1200, 7000) * np.exp(-tt(1.2) * 3), 9, 0.6), 0.06, 0.6); return c.b
@fx('crash_far', -21, 1.0)
def crash_far(R, d, o): return lp(boom(R, d, o), 900) + 0.15 * clatter(R, d, o)[0:1].sum() * 0
@fx('mega_step', -15, 0.6)
def mega_step(R, d, o): c = Clip(1.6); c.add(boomy(R, 0.9, 1.2, 30), 0).add(metal(R, 120, 0.35, 8), 0.005, 0.35).add(servo(R, 0.35, 210, 120), -0.0, 0.10).add(crunch(R, 0.3, 400, 3000), 0.02, 0.4); return fade(c.b, 0.001, 0.1)
@fx('mega_land', -12, 0.8)
def mega_land(R, d, o): c = Clip(2.6); c.add(boomy(R, 1.2, 2.2, 27), 0).add(metal(R, 95, 0.7, 10), 0, 0.5).add(metal(R, 260, 0.4, 9), 0.05, 0.25).add(crunch(R, 0.6, 300, 3500), 0.03, 0.6).add(wide(clicks(R, 1.2, 90, 500, 4000, 0.003, env=np.linspace(1, 0, 50)), 11, 0.6), 0.1, 0.5); return fade(c.b, 0.001, 0.2)
@fx('mega_hit', -13, 0.7)
def mega_hit(R, d, o): c = Clip(1.9); c.add(boomy(R, 1.0, 1.4, 36), 0).add(metal(R, 170, 0.6, 11), 0, 0.7).add(metal(R, 470, 0.35, 9), 0.012, 0.35); return fade(c.b, 0.0006, 0.15)


# ---------------------------------------------------------------- powers
@fx('zap', -18)
def zap(R, d, o): t = tt(d or 0.55); k = (d or 0.55); g = (np.sin(TAU * 60 * t + 3 * np.sin(TAU * 23 * t)) > 0.2) * 1.0; y = bp(R.nz(len(t)), 2000, 11000) * g * 0.8 + 0.4 * np.sign(np.sin(sweep(90 + 60 * lp(R.nz(len(t)), 30) * 8))) * g; y += 1.6 * R.nz(len(t)) * np.exp(-t * 90); return fade(wide(hp(y, 260) * np.exp(-t / k * 3), 7, 0.6), 0.0005, 0.05)
@fx('electric', -23)
def electric(R, d, o): d = round((d or 1.4) * 100) / 100; t = tt(d); g = np.clip(lp(R.nz(len(t)), 14) * 26 + 0.35, 0, 1); b = (np.sin(TAU * 60 * t + 2 * np.sin(TAU * 7 * t)) > 0.1); y = bp(R.nz(len(t)), 1800, 10000) * b * g + 0.25 * np.sign(np.sin(TAU * 120 * t)) * (0.4 + g) * 0.4 + 0.8 * crackle(R, d, 26, 2500, 12000); return fade(wide(hp(y, 180), 8, 0.6), 0.03, min(0.25, d * 0.3))
@fx('thunder', -14, 0.7)
def thunder(R, d, o): c = Clip(3.4); t = tt(0.5); c.add(wide(np.tanh(4 * bp(R.nz(len(t)), 700, 9000) * np.exp(-t * 14) * (0.4 + 0.6 * (R.nz(len(t)) > 0))), 9, 0.7), 0, 0.8); x = tt(3.2); roll = np.interp(x, np.linspace(0, 3.2, 22), R(0.2, 1.0, 22)); c.add(wide(lp(R.nz(len(x)), 150) * 7 * roll * np.exp(-x * 1.1) + lp(R.nz(len(x)), 600) * roll * np.exp(-x * 3) * 1.2, 17, 0.5), 0.02).add(boomy(R, 0.8, 1.8, 32), 0.01); return fade(c.b, 0.0008, 0.5)
@fx('thunder_far', -24, 0.8)
def thunder_far(R, d, o): return lp(thunder(R, d, o)[int(0.2 * SR):], 420)
@fx('fire_big', -17)
def fire_big(R, d, o): d = d or 1.3; c = Clip(d + 0.3); x = tt(0.75); c.add(wide(np.tanh((lp(R.nz(len(x)), 800) * 1.6 + bp(R.nz(len(x)), 700, 4200) * 0.8) * ad(x, 0.05, 0.2) * 1.7), 12, 0.4), 0).add(thump(72, 0.18), 0.01, 0.8); y = tt(d); c.add(firebed(R, d) * (smooth(y, 0, 0.12) * (1 - smooth(y / d, 0.45, 1)))[:, None], 0.02, 0.9).add(whoosh(R, min(d, 0.9), 180, 1500, 0.9, 0.35, 0.5), 0); return fade(c.b, 0.002, 0.15)
@fx('fire_loop', -25)
def fire_loop(R, d, o): return fade(firebed(R, d or 4.0), 0.3, 0.5)
@fx('fire_ring', -18)
def fire_ring(R, d, o): d = d or 1.6; t = tt(d); p = np.sin(TAU * 1.3 * t); y = firebed(R, d); y = y * np.stack([0.7 + 0.5 * p, 0.7 - 0.5 * p], 1); return fade(y + whoosh(R, d, 220, 1700, 0.8, 0.4, 0.2), 0.05, 0.3)
@fx('flame_small', -27)
def flame_small(R, d, o): d = d or 0.9; t = tt(d); return fade((firebed(R, d) * 0.7 + 0) * (ad(t, 0.05, 0.4) + 0.25)[:, None] + whoosh(R, d, 400, 1600, 0.4, 0.15, 0.1), 0.004, 0.2)
@fx('sizzle', -26)
def sizzle(R, d, o): d = d or 0.9; t = tt(d); return fade(wide(hp(R.nz(len(t)), 3800) * np.exp(-t / d * 3) * (0.6 + 0.4 * np.abs(lp(R.nz(len(t)), 40) * 9)) + 0.4 * crackle(R, d, 90, 3000, 12000), 8, 0.6), 0.008, 0.1)
@fx('match', -26)
def match(R, d, o): c = Clip(1.0); t = tt(0.16); c.add(bp(R.nz(len(t)), 1800, 7500) * np.sin(np.pi * t / 0.16) * (0.6 + 0.4 * np.sin(TAU * 90 * t)), 0, 0.8).add(flame_small(R, 0.7, o), 0.13, 1.2); return c.b
@fx('snuff', -26)
def snuff(R, d, o): c = Clip(0.8); c.add(whoosh(R, 0.18, 1500, 300, 0.7, 0.2, 0.1), 0).add(sizzle(R, 0.45, o), 0.03, 0.5).add(thump(130, 0.05), 0.01, 0.5); return c.b
@fx('time', -17, 0.9)
def time_(R, d, o):  # everything stops
    c = Clip(2.6); x = tt(1.6); f = 40 + 820 * np.exp(-x * 4.2); y = np.sin(sweep(f)) * np.exp(-x * 2) + 0.35 * np.tanh(2 * np.sin(sweep(f * 0.5))) * np.exp(-x * 3.2); c.add(wide(y * 0.8, 19, 0.6), 0).add(boomy(R, 0.7, 1.6, 34), 0.01, 0.5).add(whoosh(R, 0.9, 2600, 300, 0.6, 0.12, 0.6), 0)
    for i, m in enumerate((86, 91, 98)): c.add(bell(m, 1.3, 0.5), 0.05 + i * 0.03, 0.22, -0.5 + 0.5 * i)
    return c.b
@fx('freeze', -20, 0.8)
def freeze(R, d, o):
    d = d or 1.2; c = Clip(d + 1.0); t = tt(d); c.add(wide(hp(R.nz(len(t)), 4200) * smooth(t, 0, 0.1) * np.exp(-t / d * 2.4) * 0.5, 9, 0.8), 0).add(whoosh(R, min(0.7, d), 2600, 700, 0.6, 0.2, 0.4), 0)
    for i in range(int(26 * d)): u = R() ** 1.4; c.add(glass(R, R(2600, 6200), R(0.03, 0.10), 5), u * d, R(0.15, 0.5), R(-0.8, 0.8))
    return fade(c.b, 0.004, 0.1)
@fx('ice_crack', -21, 0.8)
def ice_crack(R, d, o):
    c = Clip(1.1)
    for i in range(9): t = tt(0.09); c.add(bp(R.nz(len(t)), 1200, 9000) * np.exp(-t * 130) + modes(t, [R(1500, 2600), R(3400, 5200)], [0.7, 0.5], [0.012, 0.008]), R() ** 1.7 * 0.55, R(0.4, 1.1), R(-0.6, 0.6))
    t = tt(0.5); c.add(modes(t, [R(260, 340), R(590, 700)], [0.5, 0.3], [0.09, 0.06]), 0, 0.8); return fade(c.b, 0.0005, 0.1)
@fx('ice_break', -16, 0.8)
def ice_break(R, d, o):
    c = Clip(2.2); c.add(boomy(R, 0.55, 0.9, 60), 0).add(ice_crack(R, None, o), 0, 1.0)
    for i in range(44): c.add(glass(R, R(1700, 6000), R(0.04, 0.16), 6), 0.02 + R() ** 1.6 * 1.2, R(0.15, 0.6) * 0.9, R(-0.9, 0.9))
    return fade(c.b, 0.0005, 0.2)
@fx('roar', -17, 0.6)
def roar(R, d, o): c = Clip(1.6); c.add(wide(growl(R, 1.25, 84, 1100), 14, 0.5), 0).add(wide(growl(R, 1.1, 128, 1500), 9, 0.5), 0.03, 0.5).add(whoosh(R, 1.0, 300, 1800, 0.4, 0.3, 0.3), 0); return fade(c.b, 0.02, 0.1)
@fx('growl_box', -23)
def growl_box(R, d, o): c = Clip(1.2); c.add(growl(R, 0.8, 54, 520, 21), 0); t = tt(0.5); c.add(modes(t, [170, 320], [0.5, 0.3], [0.05, 0.03]) + 0.2 * lp(R.nz(len(t)), 500) * np.abs(np.sin(TAU * 13 * t)) * np.exp(-t * 5), 0.1, 0.8); return fade(lp(c.b, 1500), 0.02, 0.1)
def hum(R, d, fs, am=0.7, det=1.004): t = tt(d); y = [sum(np.sin(TAU * f * (det if c else 1) * t + 1.4 * np.sin(TAU * (am + 0.13 * i) * t + c)) / (1 + 0.4 * i) for i, f in enumerate(fs)) for c in range(2)]; return np.stack(y, 1)
@fx('hum_box', -30, 0.4)
def hum_box(R, d, o): d = d or 4.0; return fade(hum(R, d, (98, 147, 196, 294, 440)) * 0.3 + 0.05 * sparkles(R, max(3, int(2 * d)), d, 92, 108)[:int(d * SR)], 0.4, 0.6)
@fx('hum_low', -27, 0.4)
def hum_low(R, d, o): d = d or 4.0; return fade(hum(R, d, (49, 73.5, 98, 147), 0.4), 0.5, 0.8)
@fx('star_hum', -26, 0.8)
def star_hum(R, d, o): d = d or 4.0; t = tt(d); y = hum(R, d, (293.7, 440, 587.3, 740, 880, 1174.7), 0.9) * 0.16 * (0.75 + 0.25 * np.sin(TAU * 1.1 * t))[:, None]; c = Clip(d + 0.8); c.add(fade(y, 0.5, 0.8), 0).add(sparkles(R, int(4 * d), d, 90, 112, True), 0, 0.35); return c.b
@fx('star_burst', -16.5, 1.0)
def star_burst(R, d, o):
    c = Clip(3.0); c.add(boomy(R, 0.45, 1.4, 44), 0).add(sparkles(R, 26, 0.7, 88, 116), 0, 1.1).add(whoosh(R, 1.1, 500, 5200, 1.0, 0.12, 0.3), 0)
    for i, m in enumerate((74, 78, 81, 86, 90, 93)): c.add(bell(m, 1.4, 0.7), 0.0 + i * 0.012, 0.32, -0.6 + 0.24 * i)
    return c.b
@fx('star_take', -20, 1.0)
def star_take(R, d, o): c = Clip(2.4); c.add(star_burst(R, d, o)[::-1][-int(1.0 * SR):] * np.linspace(0, 1, int(1.0 * SR))[:, None] ** 2, 0, 0.6).add(bell(74, 1.2, 0.5), 0.98, 0.5).add(bell(68, 1.4, 0.5), 1.0, 0.6).add(thump(60, 0.3), 0.98, 0.8); return c.b
@fx('sparkle', -26, 0.8)
def sparkle(R, d, o): return sparkles(R, 16, 0.7)
@fx('chime', -25, 0.9)
def chime(R, d, o): c = Clip(2.0); [c.add(bell(m, 0.9, 0.5), i * 0.075, 0.6, -0.3 + 0.2 * i) for i, m in enumerate((86, 90, 93, 98))]; return c.b
@fx('power_up', -19)
def power_up(R, d, o): d = d or 1.2; t = tt(d); u = t / d; f = 70 * 2 ** (3.2 * u ** 1.3); y = tvf(np.tanh(2 * (2 * ((np.cumsum(f) / SR) % 1) - 1)), 300 + 5200 * u ** 1.5, 2.2) * (0.3 + 0.7 * u); c = Clip(d + 0.6); c.add(wide(fade(y, 0.02, 0.03), 12, 0.5), 0, 0.6).add(whoosh(R, d, 200, 3600, 0.7, 0.92, 0.3), 0).add(bell(86, 0.6, 0.6), d - 0.02, 0.5); return c.b
@fx('power_on', -20)
def power_on(R, d, o): c = Clip(1.3); t = tt(0.75); f = 110 * 2 ** (2 * smooth(t, 0, 0.45)); y = tvf(np.tanh(2 * (2 * ((np.cumsum(f) / SR) % 1) - 1)), 500 + 3000 * smooth(t, 0, 0.4), 2.0) * np.exp(-np.maximum(0, t - 0.35) * 7); c.add(wide(fade(y, 0.005, 0.05), 11, 0.5), 0, 0.6).add(thump(70, 0.15), 0, 0.8); [c.add(bell(m, 0.6, 0.5), 0.32 + 0.05 * i, 0.4, -0.3 + 0.3 * i) for i, m in enumerate((81, 86, 93))]; return c.b
@fx('power_down', -20)
def power_down(R, d, o): d = d or 1.4; t = tt(d); u = t / d; f = 520 * 2 ** (-3.8 * u ** 0.8); y = tvf(np.tanh(2 * (2 * ((np.cumsum(f) / SR) % 1) - 1)), 3600 * (1 - u) ** 1.6 + 140, 2.0) * (1 - 0.6 * u); return wide(fade(y, 0.004, 0.25), 12, 0.5)
@fx('buzz_up', -24)
def buzz_up(R, d, o): d = d or 0.9; t = tt(d); f = 140 + 520 * (t / d) ** 1.5; y = (np.sin(sweep(f)) + 0.6 * np.sign(np.sin(sweep(f * 1.5)))) * (0.6 + 0.4 * np.sin(TAU * (18 + 22 * t / d) * t)); return wide(fade(lp(y, 4200), 0.05, 0.03), 8, 0.4)


# ---------------------------------------------------------------- blasters, goo, rubber balls
@fx('laser', -21)
def laser(R, d, o): t = tt(0.34); f = 240 + 2600 * np.exp(-t * 13); y = np.sin(sweep(f) + 1.2 * np.sin(sweep(f * 1.5))) * np.exp(-t * 9) + 0.4 * bp(R.nz(len(t)), 1500, 8000) * np.exp(-t * 60); return wide(fade(y, 0.001, 0.05), 6, 0.4)
@fx('pew', -23)
def pew(R, d, o): t = tt(0.3); f = 500 + 2200 * np.exp(-t * 10); return st(fade((np.sin(sweep(f)) + 0.3 * np.sin(2 * sweep(f))) * np.exp(-t * 8), 0.002, 0.05))
@fx('ping', -25)
def ping(R, d, o): c = Clip(0.8); t = tt(0.5); f0 = R(1500, 2300); c.add(np.sin(sweep(f0 + 900 * np.exp(-t * 16))) * np.exp(-t * 9), 0).add(glass(R, f0 * 1.5, 0.12, 5), 0, 0.4); return fade(c.b, 0.0005, 0.05)
@fx('goo_shot', -21)
def goo_shot(R, d, o): c = Clip(0.6); t = tt(0.3); c.add(np.sin(sweep(180 + 420 * np.exp(-t * 14))) * np.exp(-t * 11), 0).add(squelch(R, None, o), 0.02, 0.7).add(whoosh(R, 0.25, 500, 1800, 0.5, 0.3, 0.3), 0.01); return fade(c.b, 0.001, 0.05)
def rubber(R): t = tt(0.16); f = R(260, 520); return fade((np.sin(sweep(f * (1 + 0.5 * np.exp(-t * 70)))) * np.exp(-t * 38) + bp(R.nz(len(t)), 900, 4200) * np.exp(-t * 160) * 0.5), 0.0006, 0.02)
@fx('balls_rustle', -25)
def balls_rustle(R, d, o): d = d or 1.0; c = Clip(d + 0.3); [c.add(rubber(R), R() * d, R(0.15, 0.6), R(-0.7, 0.7)) for _ in range(int(46 * d))]; return fade(c.b, 0.05, 0.15)
@fx('balls_burst', -16)
def balls_burst(R, d, o): d = d or 1.8; c = Clip(d + 0.4); c.add(boomy(R, 0.5, 0.9, 70), 0).add(whoosh(R, 0.8, 250, 2400, 0.9, 0.2, 0.4), 0); [c.add(rubber(R), 0.03 + R() ** 1.7 * d, R(0.25, 1.0), R(-0.9, 0.9)) for _ in range(int(110 * d))]; return fade(c.b, 0.001, 0.2)
@fx('cup_catch', -25)
def cup_catch(R, d, o): c = Clip(0.4); t = tt(0.12); c.add(modes(t, [310, 720, 1350], [0.8, 0.5, 0.3], [0.03, 0.02, 0.01]) + bp(R.nz(len(t)), 600, 3500) * np.exp(-t * 70) * 0.7, 0).add(rubber(R), 0.004, 0.5); return c.b


# ---------------------------------------------------------------- bells, sleigh, clock, castle
def sleigh_(R): t = tt(0.32); return fade(modes(t, R(4200, 9800, 9), R(0.4, 1.0, 9), R(0.03, 0.09, 9)) * 0.35 + hp(R.nz(len(t)), 7000) * np.exp(-t * 55) * 0.25, 0.0006, 0.05)
@fx('sleigh_bells', -24, 0.6)
def sleigh_bells(R, d, o):
    d = d or 1.9; c = Clip(d + 0.5); n = int(d / 0.135)
    for i in range(n): c.add(sleigh_(R), i * 0.135 + R(0, 0.012), (1.0 if i % 2 == 0 else 0.6) * np.sin(np.pi * (i + 1) / (n + 1)) ** 0.5, R(-0.35, 0.35))
    return c.b
@fx('bell', -21, 1.0)
def bell_(R, d, o): f = 330 * R(0.94, 1.06); t = tt(3.4); return wide(fade(modes(t, [f * 0.5, f, f * 1.19, f * 1.5, f * 2, f * 2.74, f * 3.76, f * 5.1], [0.5, 0.9, 0.45, 0.35, 0.8, 0.4, 0.3, 0.2], [1.6, 1.2, 0.8, 0.7, 0.6, 0.35, 0.22, 0.14]) + hp(R.nz(len(t)), 2500) * np.exp(-t * 180) * 0.4, 0.0005, 0.5), 9, 0.3)
@fx('bell_small', -25, 0.9)
def bell_small(R, d, o): return wide(bell(R(96, 98), 0.9, 1.0, 1.02), 7, 0.3)
@fx('clock_strike', -17, 1.0)
def clock_strike(R, d, o): f = 98; t = tt(5.0); return wide(fade(modes(t, [f, f * 2, f * 2.4, f * 3, f * 4, f * 5.33, f * 6.7, f * 8.2], [1, 0.8, 0.6, 0.45, 0.55, 0.3, 0.22, 0.14], [2.4, 1.8, 1.3, 1.0, 0.8, 0.5, 0.35, 0.22]) + bp(R.nz(len(t)), 300, 3000) * np.exp(-t * 60) * 0.6, 0.0006, 1.0), 13, 0.4)
@fx('clock_spin', -22, 0.8)
def clock_spin(R, d, o):
    d = d or 1.6; c = Clip(d + 0.3); t = 0; i = 0
    while t < d: c.add(_tick(R, 0.7 + 0.5 * (i % 2)), t, 0.8, 0.3 * (-1) ** i); t += 0.03 + 0.09 * abs(1 - 2 * t / d) ** 2; i += 1
    c.add(whoosh(R, d, 300, 2200, 0.6, 0.5, 0.5), 0); return c.b
@fx('gears', -26, 0.8)
def gears(R, d, o):
    d = d or 2.4; c = Clip(d + 0.4); t = 0; k = 0
    while t < d: c.add(modes(tt(0.16), [R(140, 160), R(330, 380), R(900, 1050), R(1900, 2200)], [0.9, 0.6, 0.35, 0.2], [0.05, 0.03, 0.015, 0.01]), t, 0.75 if k % 4 else 1.1, -0.3 if k % 2 else 0.3); t += 0.25 + R(-0.006, 0.006); k += 1
    x = tt(d); c.add(wide(lp(R.nz(len(x)), 220) * 1.6 * (0.6 + 0.4 * np.sin(TAU * 2 * x)), 12, 0.4), 0, 0.5); return fade(c.b, min(0.3, d * 0.1), min(0.8, d * 0.2))
@fx('cane_tap', -24, 0.8)
def cane_tap(R, d, o): c = Clip(0.6); c.add(modes(tt(0.3), [410, 980, 2250, 4100], [0.8, 0.6, 0.45, 0.25], [0.05, 0.035, 0.02, 0.012]), 0).add(thump(150, 0.03), 0, 0.5); return fade(c.b, 0.0005, 0.05)
@fx('cane_hit', -16, 1.0)
def cane_hit(R, d, o): c = Clip(2.0); c.add(boomy(R, 0.7, 1.2, 44), 0).add(cane_tap(R, None, o), 0, 1.2).add(freeze(R, 0.7, o), 0.02, 0.6).add(bell(62, 1.4, 0.6), 0, 0.5); return c.b
@fx('note', -26, 0.8)
def note(R, d, o): return wide(bell(81, 0.7, 0.6), 7, 0.3)
@fx('button_hum', -26, 0.6)
def button_hum(R, d, o): d = d or 1.6; t = tt(d); return fade(hum(R, d, (220, 277.2, 329.6, 440), 1.4) * (0.75 + 0.25 * np.sin(TAU * 5 * t))[:, None] * 0.3, 0.12, 0.35)
@fx('lamp_off', -21, 0.8)
def lamp_off(R, d, o): c = Clip(0.7); c.add(modes(tt(0.2), [180, 420, 1050], [1, 0.6, 0.3], [0.05, 0.03, 0.015]), 0).add(thump(75, 0.10), 0, 0.8).add(hum(R, 0.25, (120, 240)) * np.exp(-tt(0.25) * 16)[:, None], 0, 0.2); return fade(c.b, 0.0008, 0.05)
@fx('lamps_on', -21, 0.8)
def lamps_on(R, d, o): c = Clip(1.6); [c.add(lamp_off(R, None, o), i * 0.16, 0.7, -0.5 + 0.25 * i) for i in range(5)]; c.add(hum(R, 1.0, (120, 240, 360)) * np.exp(-tt(1.0) * 3)[:, None], 0.1, 0.12); return c.b
@fx('radar', -26, 0.6)
def radar(R, d, o): c = Clip(1.4); t = tt(0.9); c.add(np.sin(TAU * 1320 * t) * np.exp(-t * 6) + 0.3 * np.sin(TAU * 660 * t) * np.exp(-t * 5), 0); return c.b
@fx('radio_on', -25)
def radio_on(R, d, o): t = tt(0.35); return st(fade(bp(R.nz(len(t)), 700, 3600) * (0.5 + 0.5 * (np.sin(TAU * 37 * t) > 0)) * np.exp(-t * 6) + 0.5 * np.sin(TAU * 1500 * t) * (t < 0.05), 0.001, 0.05))


# ---------------------------------------------------------------- engines, saucers, beams, traffic
def engine(R, d, f0, f1, hiss=1.0, pan=(0, 0)): t = tt(d); u = t / d; f = f0 + (f1 - f0) * smooth(u, 0, 0.6); y = tvf(R.nz(len(t)), f * 6, 1.3) * hiss + 0.9 * lp(R.nz(len(t)), 180) + 0.22 * np.tanh(3 * np.sin(sweep(f))) + 0.12 * np.sin(sweep(f * 2.01)); p = pan[0] + (pan[1] - pan[0]) * u; return np.stack([y * (1 - np.maximum(0, p)), y * (1 + np.minimum(0, p))], 1)
@fx('jets', -21, 0.4)
def jets(R, d, o): d = d or 2.0; return fade(engine(R, d, 90, 150), min(0.4, d * 0.2), min(0.8, d * 0.3))
@fx('boost', -17, 0.5)
def boost(R, d, o): d = d or 1.6; t = tt(d); c = Clip(d + 0.2); c.add(boomy(R, 0.7, 1.2, 40), 0).add(engine(R, d, 110, 260, 1.3) * (ad(t, 0.05, d * 0.45))[:, None], 0, 1.1).add(whoosh(R, d, 260, 3400, 0.9, 0.25, 0.9), 0); return fade(c.b, 0.002, 0.3)
@fx('ship_rise', -20, 0.7)
def ship_rise(R, d, o): d = d or 2.4; t = tt(d); u = t / d; y = hum(R, d, (55, 82.5, 110, 220), 3.0) * 0.4 + wide(tvf(R.nz(len(t)), 300 + 1300 * u, 1.6) * 0.5 + 0.25 * np.sin(sweep(180 + 500 * u ** 2)) * (0.7 + 0.3 * np.sin(TAU * 7 * t)), 11, 0.5); return fade(y * (0.4 + 0.6 * u)[:, None], 0.2, 0.5)
@fx('ship_go', -17, 0.7)
def ship_go(R, d, o): d = d or 1.6; t = tt(d); u = t / d; y = wide(np.sin(sweep(260 + 1500 * u ** 2)) * 0.35 * (0.6 + 0.4 * np.sin(TAU * 11 * t)) * (1 - u) + tvf(R.nz(len(t)), 500 + 2800 * np.sin(np.pi * np.clip(u * 1.6, 0, 1)), 1.4) * np.exp(-u * 3), 13, 0.6); return fade(y + whoosh(R, d, 240, 3200, 0.8, 0.2, 1.0), 0.01, 0.4)
@fx('saucer_by', -20, 0.6)
def saucer_by(R, d, o): d = d or 1.4; t = tt(d); u = t / d; dop = 1.18 - 0.36 * smooth(u, 0.35, 0.65); y = (np.sin(sweep(330 * dop * (1 + 0.05 * np.sin(TAU * 9 * t)))) * 0.45 + 0.2 * np.sin(sweep(495 * dop)) + 0.35 * tvf(R.nz(len(t)), 900 * dop, 1.6)) * np.exp(-((u - 0.5) / 0.2) ** 2); p = 1.6 * (u - 0.5); p = p if o.get('i', 0) % 2 == 0 else -p; return fade(np.stack([y * np.clip(1 - p, 0.15, 1.7), y * np.clip(1 + p, 0.15, 1.7)], 1), 0.05, 0.1)
@fx('hover_up', -23, 0.6)
def hover_up(R, d, o): d = d or 1.3; t = tt(d); u = t / d; return fade(wide(np.sin(sweep(150 + 240 * u ** 1.3)) * 0.5 * (0.7 + 0.3 * np.sin(TAU * 8 * t)) + 0.4 * tvf(R.nz(len(t)), 400 + 1100 * u, 1.5), 11, 0.5), 0.1, 0.35)
@fx('beam_on', -17, 0.7)
def beam_on(R, d, o): c = Clip(2.0); t = tt(1.5); c.add(hum(R, 1.5, (110, 164.8, 220, 440), 5.0) * (ad(t, 0.12, 0.6) * 0.45)[:, None], 0).add(boomy(R, 0.6, 1.1, 48), 0).add(whoosh(R, 0.7, 400, 4200, 0.8, 0.3, 0.2), 0); return c.b
@fx('beam_off', -20, 0.7)
def beam_off(R, d, o): return power_down(R, 0.8, o) + 0
@fx('car_alarm', -26, 1.0)
def car_alarm(R, d, o): d = d or 2.4; t = tt(d); f = 700 + 500 * (np.sin(TAU * 2.2 * t) > 0); return st(fade(lp(np.sign(np.sin(sweep(f))) * 0.6, 2600), 0.02, 0.3))
@fx('train_toot', -20, 0.8)
def train_toot(R, d, o): c = Clip(1.2); [c.add(fade(sum(np.sin(TAU * f * tt(l) * (1 + 0.004 * np.sin(TAU * 6 * tt(l)))) for f in (587, 740, 880)) * 0.3 + 0.10 * bp(R.nz(len(tt(l))), 1500, 6000), 0.02, 0.05), at) for at, l in ((0, 0.24), (0.32, 0.55))]; return c.b
@fx('train_run', -27, 0.6)
def train_run(R, d, o):
    d = d or 4.0; c = Clip(d + 0.3); t = 0; i = 0
    while t < d: x = tt(0.10); c.add(bp(R.nz(len(x)), 500, 3800) * np.exp(-x * 42), t, 0.9 if i % 4 == 0 else 0.5, 0.2 * np.sin(t)); c.add(metal(R, 900, 0.03, 5), t + 0.03, 0.12); t += 0.15; i += 1
    return fade(c.b, 0.1, 0.4)


# ---------------------------------------------------------------- show business
@fx('drumroll', -24, 0.8)
def drumroll(R, d, o):
    d = d or 1.6; c = Clip(d + 0.8); t = 0
    while t < d: x = tt(0.09); c.add((bp(R.nz(len(x)), 1600, 8000) * np.exp(-x * 60) + 0.6 * np.sin(TAU * 190 * x) * np.exp(-x * 55)), t, 0.3 + 0.7 * (t / d) ** 1.5 + R(-0.05, 0.05), R(-0.15, 0.15)); t += 0.034
    return fade(c.b, 0.01, 0.03)
@fx('fanfare', -20, 0.9)
def fanfare(R, d, o):  # a toy trumpet that means it
    c = Clip(1.8)
    for at, m, l in ((0, 74, 0.12), (0.14, 74, 0.12), (0.28, 78, 0.12), (0.42, 81, 0.75)):
        for k, g in ((0, 1.0), (-5 if m != 81 else -7, 0.6)): t = tt(l + 0.08); f = hz(m + k) * (1 + 0.006 * np.sin(TAU * 5.6 * t) * smooth(t, 0.2, 0.4)); s = 2 * ((np.cumsum(np.broadcast_to(f, t.shape)) / SR) % 1) - 1; e = smooth(t, 0, 0.02) * (1 - smooth(t, l, l + 0.08)); c.add(tvf(s, 900 + 3600 * e * (1 - 0.4 * t / l), 1.1) * e, at, 0.5 * g, 0.2 if k else -0.2)
    return c.b
@fx('title_rise', -18, 0.9)
def title_rise(R, d, o): d = d or 2.0; t = tt(d); u = t / d; c = Clip(d + 0.1); c.add(whoosh(R, d, 160, 5200, 1.1, 0.985, 0.3), 0).add(wide(fade(np.tanh(2 * np.sin(sweep(55 * 2 ** (2 * u ** 2)))) * u ** 2 * 0.35, 0.02, 0.02), 13, 0.5), 0).add(sparkles(R, int(16 * d), d, 80, 112), 0, 0.5); return fade(c.b[:int((d + 0.1) * SR)], 0.05, 0.05)
@fx('title_hit', -11, 1.0)
def title_hit(R, d, o): c = Clip(4.0); c.add(boomy(R, 1.2, 3.0, 28), 0).add(thunder(R, None, o), 0, 0.6).add(metal(R, 110, 1.6, 10), 0, 0.3).add(star_burst(R, None, o), 0.02, 0.6); return c.b

# spoken noise of a hall full of people, for the mall
def murmur(R, d, n=26):
    c = Clip(d + 1)
    for i in range(int(n * d / 2.2)):
        l = R(0.5, 1.8); t = tt(l); syl = np.clip(np.sin(TAU * R(3.2, 5.2) * t + R(0, 6)) + 0.35, 0, 1) ** 0.8; f = R(110, 260) * (1 + 0.18 * np.sin(TAU * R(0.5, 1.4) * t + R(0, 6))); v = R.r.choice(['a', 'e', 'o', 'i', 'u'], 2); w = 0.5 + 0.5 * np.sin(TAU * R(1.5, 3) * t); c.add(lp(throat(R, f, [(v[0], w), (v[1], 1 - w)], 0.25), 2600) * syl * np.sin(np.pi * t / l) ** 0.4, R(0, d), R(0.2, 1.0) ** 2, R(-1, 1))
    return c.b[:int(d * SR)]


def make(name, seed=0, d=None, o=None, level=True):  # the finished effect at its proper loudness for g = 1
    f, lv, send = FX[name]; x = np.asarray(f(Rand(abs(hash_(name)) % 100000 + seed * 7919), d, o or {}), float); x = hp(x, 28); return (x * 10 ** ((lv - loudest(x)) / 20) if level else x), send
def hash_(s): h = 2166136261; 
def hash_(s):
    h = 2166136261
    for ch in s: h = ((h ^ ord(ch)) * 16777619) & 0xffffffff
    return h
def loudest(x):  # loudness of the loudest 0.2 s
    p = blocks(np.concatenate([x, np.zeros((int(0.3 * SR), 2))])); q = np.convolve(p, np.ones(2) / 2, 'valid') if len(p) > 1 else p; return -0.691 + 10 * np.log10(q.max() + 1e-12)


if __name__ == '__main__':
    import sys, time
    from scipy.io import wavfile
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); pick = sys.argv[2].split(',') if len(sys.argv) > 2 else list(FX)
    for n in pick:
        t = time.time(); x, s = make(n, 1); pk = np.abs(x).max(); sp = np.abs(np.fft.rfft(x.mean(1))) ** 2; f = np.fft.rfftfreq(len(x), 1 / SR); ce = np.exp((np.log(np.maximum(f, 20)) * sp).sum() / sp.sum())
        print(f'{n:13s} {len(x) / SR:5.2f} s  peak {20 * np.log10(pk + 1e-9):6.1f} dB  centre {ce:6.0f} Hz  made in {time.time() - t:.2f} s' + ('  NaN!' if not np.isfinite(x).all() else ''))
        wavfile.write(f'{out}/{n}.wav', SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
