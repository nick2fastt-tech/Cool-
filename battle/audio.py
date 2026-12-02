"""Soundtrack for the stickman battle scene: dialogue (dialogue/*.wav), synthesized sound effects and an original score.

usage: python3 audio.py out.wav
"""
import json
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR, DUR = 48000, 58.4
N = int(SR * DUR)
rng = np.random.default_rng(2012)
SFX = np.zeros((2, N)); MUS = np.zeros((2, N)); DIA = np.zeros((2, N)); WET = np.zeros((2, N))


def tv(n): return np.arange(n) / SR
def noise(n): return rng.standard_normal(n)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, min(hi, SR / 2 - 100)], btype='band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, btype='low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, btype='high', fs=SR, output='sos'), x)
def nrm(x): m = np.abs(x).max(); return x / m if m > 0 else x
def env_ar(n, a, r):   # attack / release envelope in seconds
    t = tv(n); d = n / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.minimum(1, (d - t) / max(r, 1e-4))


def put(bus, s, t, g=1.0, pan=0.0, rev=0.15):
    i = int(round(t * SR))
    if i >= N or len(s) == 0:
        return
    if i < 0:
        s = s[-i:]; i = 0
    s = s[:N - i] * g
    gl, gr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    bus[0, i:i + len(s)] += s * gl; bus[1, i:i + len(s)] += s * gr
    WET[0, i:i + len(s)] += s * gl * rev; WET[1, i:i + len(s)] += s * gr * rev


def sweep(f0, f1, dur, curve=3.0):
    n = int(dur * SR); u = tv(n) / dur
    f = f1 + (f0 - f1) * np.exp(-curve * u)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


# ------------------------------------------------------------------ sound effects
def monster_roar(dur, f0=62, bright=1.0):
    n = int(dur * SR); t = tv(n); u = t / dur
    jit = np.cumsum(noise(n)) / SR * 8
    f = f0 * (1 + 0.15 * np.sin(2 * np.pi * 0.7 * t) - 0.2 * u) + jit
    ph = 2 * np.pi * np.cumsum(f) / SR
    saw = sum(np.sin(k * ph) / k for k in range(1, 18))
    growl = bp(saw * (1 + 0.6 * np.sin(2 * np.pi * 31 * t)), 120, 1400)
    scr = np.zeros(n)
    for c in (1700, 2600, 3900):
        m = c * (1 + 0.12 * np.sin(2 * np.pi * (1.3 + c / 4000) * t))
        scr += bp(noise(n), 0.8 * c, 1.25 * c) * (0.6 + 0.4 * np.sin(2 * np.pi * 17 * t + c))
    metal = sum(np.sin(2 * np.pi * fr * t + rng.uniform(0, 6)) * np.exp(-t / 0.9) for fr in (311, 457, 733, 1187))
    s = nrm(growl) + 0.55 * bright * nrm(scr) + 0.12 * metal + 0.4 * nrm(lp(noise(n), 160))
    return nrm(np.tanh(1.6 * s) * env_ar(n, 0.12, dur * 0.4))


def explosion(dur=3.0, size=1.0):
    n = int(dur * SR); t = tv(n)
    boom = sweep(70 * size + 20, 28, dur, 4) * np.exp(-t / (0.6 * size))
    body = nrm(lp(noise(n), 900)) * np.exp(-t / (0.35 * size))
    rumble = nrm(lp(noise(n), 180)) * np.exp(-t / (1.2 * size))
    crack = nrm(hp(noise(n), 2500)) * np.exp(-t / 0.03)
    s = 1.2 * boom + 0.9 * body + 0.8 * rumble + 0.5 * crack
    for _ in range(int(40 * size)):   # crackling debris
        i = int(rng.exponential(0.5 * size) * SR)
        if i < n - 400:
            s[i:i + 300] += rng.uniform(0.05, 0.25) * nrm(hp(noise(300), 1500)) * np.exp(-tv(300) / 0.004)
    return nrm(np.tanh(1.5 * s) * np.minimum(1, t / 0.003))


def debris_rain(dur=2.0, density=60):
    n = int(dur * SR); s = np.zeros(n)
    for _ in range(int(density * dur)):
        i = int(rng.uniform(0, dur * 0.95) * SR); m = int(rng.uniform(0.01, 0.05) * SR)
        f = rng.uniform(300, 3000)
        s[i:i + m] += rng.uniform(0.1, 1) * np.sin(2 * np.pi * f * tv(m)) * np.exp(-tv(m) / (m / SR / 4)) * np.exp(-i / SR / dur)
    return nrm(s + 0.2 * nrm(bp(noise(n), 200, 2000)) * np.exp(-tv(n) / dur))


def glass(dur=1.0):
    n = int(dur * SR); t = tv(n); s = 0.8 * nrm(bp(noise(n), 2500, 11000)) * np.exp(-t / 0.04)
    for _ in range(60):
        on = int(rng.exponential(0.1) * SR)
        if on < n - 10:
            f, d = rng.uniform(2200, 12000), rng.uniform(0.008, 0.08); m = min(n - on, int(d * 6 * SR))
            s[on:on + m] += rng.uniform(0.05, 0.3) * np.sin(2 * np.pi * f * tv(m)) * np.exp(-tv(m) / d)
    return nrm(s)


def jet(dur, peak=0.5, high=1.0):   # Iron Man flyby: rushing noise + turbine whine with a Doppler drop
    n = int(dur * SR); t = tv(n); u = t / dur
    am = np.exp(-((u - peak) / 0.22) ** 2)
    f = 1500 * high * (1.25 - 0.5 / (1 + np.exp(-(u - peak) * 14)))
    whine = np.sin(2 * np.pi * np.cumsum(f) / SR)
    rush = bp(noise(n), 400, 6000)
    return nrm((nrm(rush) + 0.25 * whine) * (0.15 + am))


def flyover(dur):   # the Leviathan passing overhead: huge low whoosh + rumble + armour rattle
    n = int(dur * SR); t = tv(n); u = t / dur
    am = np.exp(-((u - 0.35) / 0.25) ** 2)
    s = nrm(lp(noise(n), 300)) * (0.3 + am) + 0.6 * nrm(bp(noise(n), 300, 2500)) * am
    rattle = nrm(bp(noise(n), 1500, 4000)) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 23 * t))) * am
    return nrm(s + 0.3 * rattle)


def crunch(dur=0.8):   # metal crunch
    n = int(dur * SR); t = tv(n); s = np.zeros(n)
    for fr in (240, 410, 690, 1130, 1720):
        s += np.sin(2 * np.pi * fr * (1 + 0.02 * noise(1)[0]) * t) * np.exp(-t / rng.uniform(0.08, 0.3))
    s = nrm(s) + nrm(bp(noise(n), 300, 3000)) * np.exp(-t / 0.15) + 0.8 * sweep(120, 40, dur) * np.exp(-t / 0.12)
    return nrm(np.tanh(1.4 * s))


def step(gain=1.0):
    n = int(0.12 * SR); t = tv(n)
    return nrm(nrm(lp(noise(n), 900)) * np.exp(-t / 0.02) + 0.5 * nrm(bp(noise(n), 1500, 5000)) * np.exp(-t / 0.01)) * gain


def tear(dur=0.6):
    n = int(dur * SR); s = np.zeros(n)
    for k in range(10):
        i = int(k * dur / 10 * SR); m = int(0.05 * SR)
        s[i:i + m] += nrm(bp(noise(m), 800 + 200 * k, 3000 + 300 * k)) * np.hanning(m)
    return nrm(s)


def creak(dur=0.8):
    n = int(dur * SR); s = np.zeros(n); t0 = 0
    while t0 < dur - 0.03:
        i = int(t0 * SR); m = int(0.02 * SR); f = rng.uniform(150, 400)
        s[i:i + m] += np.sin(2 * np.pi * f * tv(m)) * np.exp(-tv(m) / 0.006)
        t0 += rng.uniform(0.008, 0.03)
    return nrm(lp(s, 2500))


def hulk_roar(dur, f0=95):
    n = int(dur * SR); t = tv(n); u = t / dur
    f = f0 * (1 + 0.25 * np.sin(np.pi * u) - 0.1 * u) + np.cumsum(noise(n)) / SR * 5
    ph = 2 * np.pi * np.cumsum(f) / SR
    src = sum(np.sin(k * ph) / k ** 0.8 for k in range(1, 24)) * (1 + 0.5 * np.sin(2 * np.pi * 38 * t))
    vowel = bp(src, 500, 1100) + 0.7 * bp(src, 1100, 1800) + 0.5 * bp(src, 180, 450)
    s = nrm(vowel) + 0.35 * nrm(bp(noise(n), 300, 3000))
    return nrm(np.tanh(2.2 * s) * env_ar(n, 0.15, dur * 0.35))


def shriek(dur):   # Chitauri soldier
    n = int(dur * SR); t = tv(n)
    f = 1100 + 500 * np.sin(2 * np.pi * 7 * t) + 300 * t
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * (0.6 + 0.4 * np.sin(2 * np.pi * 43 * t))
    s = nrm(tone) + 0.8 * nrm(bp(noise(n), 1500, 5500)) * (0.5 + 0.5 * np.sin(2 * np.pi * 29 * t))
    return nrm(np.tanh(1.8 * s) * env_ar(n, 0.05, 0.3))


def clang(f0=650, dur=1.6):   # shield ring
    n = int(dur * SR); t = tv(n)
    s = sum(a * np.sin(2 * np.pi * f0 * r * t) * np.exp(-t / d) for r, a, d in ((1, 1, 0.9), (2.76, 0.6, 0.5), (5.4, 0.4, 0.3), (8.9, 0.25, 0.15)))
    return nrm(s + 0.6 * nrm(hp(noise(n), 3000)) * np.exp(-t / 0.004))


def click(f=3000, dur=0.06):
    n = int(dur * SR); t = tv(n)
    return nrm(np.sin(2 * np.pi * f * t) * np.exp(-t / 0.008) + 0.7 * nrm(hp(noise(n), 3000)) * np.exp(-t / 0.002))


def crackle(dur):   # fire
    n = int(dur * SR); s = 0.15 * nrm(bp(noise(n), 300, 1500))
    for _ in range(int(dur * 25)):
        i = int(rng.uniform(0, dur) * SR); m = 150
        if i < n - m:
            s[i:i + m] += rng.uniform(0.2, 1) * nrm(hp(noise(m), 1500)) * np.exp(-tv(m) / 0.002)
    return nrm(s)


def ambience():   # distant battle: rumble, faraway explosions, wind
    s = 0.5 * nrm(lp(noise(N), 120)) + 0.25 * nrm(bp(noise(N), 300, 1200))
    for _ in range(14):
        t0 = rng.uniform(0, DUR - 3); e = lp(explosion(2.5, 0.6), 600)
        i = int(t0 * SR); s[i:i + len(e)] += rng.uniform(0.15, 0.4) * e[:N - i]
    return nrm(s)


# ------------------------------------------------------------------ original score
def mtof(m): return 440 * 2 ** ((m - 69) / 12)


def brass(f, dur, bright=1.0):
    n = int(dur * SR); t = tv(n)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t / 0.4)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    cut = 600 + 2600 * bright * np.minimum(1, t / 0.12) * np.exp(-t / (dur * 1.5 + 0.3)) + 500
    s = np.zeros(n)
    for k in range(1, 16):
        s += np.sin(k * ph + rng.uniform(0, 6)) / k * np.exp(-(k * f / cut) ** 2)
    return s * env_ar(n, 0.06, min(0.3, dur * 0.4))


def strings(f, dur, att=0.35):
    n = int(dur * SR); t = tv(n); s = np.zeros(n)
    for d in (-0.006, 0.0, 0.007):
        ph = 2 * np.pi * np.cumsum(f * (1 + d) * (1 + 0.003 * np.sin(2 * np.pi * 5.6 * t + d * 900))) / SR
        s += sum(np.sin(k * ph) / k for k in range(1, 12))
    return lp(s, 2600) * env_ar(n, att, min(0.6, dur * 0.4))


def timpani(f=73.4, dur=1.4, g=1.0):
    n = int(dur * SR); t = tv(n)
    s = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.15 * np.exp(-t / 0.05))) / SR) * np.exp(-t / 0.55)
    return nrm(s + 0.35 * nrm(lp(noise(n), 500)) * np.exp(-t / 0.03)) * g


def taiko(dur=0.9):
    n = int(dur * SR); t = tv(n)
    return nrm(sweep(120, 52, dur, 6) * np.exp(-t / 0.25) + 0.6 * nrm(lp(noise(n), 700)) * np.exp(-t / 0.04))


def cymbal(dur=3.0, swell=False):
    n = int(dur * SR); t = tv(n)
    e = (t / dur) ** 2 if swell else np.exp(-t / 1.1)
    return nrm(hp(noise(n), 4000)) * e


def chord(notes, t0, dur, inst, g, pan_spread=0.5):
    for k, m in enumerate(notes):
        s = inst(mtof(m), dur)
        put(MUS, s, t0, g, pan=(k / max(1, len(notes) - 1) - 0.5) * pan_spread, rev=0.4)


def score():
    Dm, Bb, Gm, A, F, C = [50, 57, 62, 65], [46, 53, 58, 62], [43, 50, 55, 58], [45, 52, 57, 61], [41, 48, 53, 57], [48, 55, 60, 64]
    # A: the burst
    put(MUS, taiko(), 0.45, 0.9, rev=0.4); chord([38, 50, 53, 57], 0.45, 1.4, brass, 0.16)
    chord([38, 45], 0.0, 3.7, strings, 0.12)
    for k, m in enumerate([50, 52, 53, 55, 57]): put(MUS, brass(mtof(m), 0.32), 2.0 + k * 0.32, 0.12, rev=0.35)
    # B: tension under the Leviathan's approach
    for t0, ch in ((3.64, Dm), (7.36, Bb), (9.8, Gm), (12.72, A)):
        chord([c - 12 for c in ch[:2]], t0, (7.36 if t0 == 3.64 else 2.6) + 0.4, strings, 0.09)
    for k in range(int((15.4 - 3.64) / 0.25)):   # cello pulse
        put(MUS, strings(mtof(38), 0.22, att=0.02), 3.64 + k * 0.25, 0.05 + 0.03 * (k % 2), rev=0.2)
    put(MUS, cymbal(1.6, swell=True), 7.4, 0.12, rev=0.3); chord([38, 50, 57], 9.0, 1.2, brass, 0.13); put(MUS, taiko(), 9.0, 0.7)
    put(MUS, taiko(), 11.62, 0.6); put(MUS, taiko(), 12.08, 0.6)
    # C: quiet pad under the dialogue
    for k, ch in enumerate([Dm, Bb, Gm, A, Dm]):
        chord([c - 12 for c in ch], 15.4 + k * 2.2, 2.6, strings, 0.05)
    # D: rising swell into the punch
    for k in range(12): chord([50 + k, 57 + k], 26.3 + k * 0.25, 0.3, strings, 0.035 + 0.008 * k)
    snare = np.zeros(int(2.97 * SR))
    for k in range(int(2.97 / 0.06)):
        i = int(k * 0.06 * SR) + int(rng.uniform(0, 0.006) * SR); m = int(0.04 * SR)
        if i + m < len(snare): snare[i:i + m] += nrm(bp(noise(m), 1500, 6000)) * np.exp(-tv(m) / 0.01) * (k / 50)
    put(MUS, snare, 26.3, 0.35, rev=0.3); put(MUS, cymbal(2.9, swell=True), 26.3, 0.18, rev=0.3)
    chord([38, 50, 53, 57, 62], 29.27, 1.8, brass, 0.2); put(MUS, taiko(), 29.27, 1.0); put(MUS, cymbal(3.0), 29.27, 0.25, rev=0.4)
    # E: action ostinato
    beat = 60 / 140
    for k in range(int((41.6 - 29.9) / beat)):
        tt = 29.9 + k * beat
        if k % 4 in (0, 3) or k % 8 == 6: put(MUS, taiko(0.6), tt, 0.38 if k % 4 == 0 else 0.22, rev=0.25)
        put(MUS, brass(mtof([38, 41, 38, 36][k % 4]), beat * 0.8, 0.6), tt, 0.06, rev=0.2)
    chord([38, 50, 53, 57], 39.35, 1.5, brass, 0.18); put(MUS, cymbal(2.5), 39.35, 0.2)
    chord([34, 46, 50, 53], 41.6, 2.4, brass, 0.2); put(MUS, taiko(), 41.6, 1.0); put(MUS, timpani(46.25, 2.0), 41.6, 0.5)
    # F: aftermath drone
    chord([38, 45, 50], 42.4, 5.2, strings, 0.06)
    # G: heroic finale (original melody)
    roll = np.zeros(int(1.7 * SR))
    for k in range(int(1.7 / 0.05)):
        e = timpani(73.4, 0.3, 0.2 + 0.8 * k / 34); i = int(k * 0.05 * SR); roll[i:i + len(e)] += e[:len(roll) - i]
    put(MUS, roll, 47.36, 0.25, rev=0.3)
    prog_ch = [[50, 54, 57, 62], [47, 50, 54, 59], [43, 50, 55, 59], [45, 52, 57, 61], [50, 54, 57, 62], [43, 47, 50, 55], [45, 49, 52, 57], [50, 54, 57, 62]]
    for k, ch in enumerate(prog_ch):
        t0 = 49.0 + k * 1.15
        chord([c - 12 for c in ch], t0, 1.35, strings, 0.07); chord(ch[1:], t0, 1.2, brass, 0.06)
        put(MUS, timpani(mtof(ch[0] - 12), 1.0), t0, 0.35)
    melody = [(69, 0.6), (74, 1.1), (73, 0.3), (71, 0.3), (69, 0.55), (66, 0.3), (67, 0.3), (69, 0.6), (71, 0.4), (69, 0.3), (67, 0.3), (66, 0.6), (64, 0.5), (66, 0.4), (69, 0.6), (74, 1.5)]
    t0 = 49.0
    for m, d in melody:
        put(MUS, brass(mtof(m), d * 1.05, 1.1), t0, 0.12, rev=0.45); put(MUS, brass(mtof(m - 12), d * 1.05, 0.8), t0, 0.06, rev=0.45); t0 += d
    chord([38, 50, 54, 57, 62, 66], 57.0, 1.5, brass, 0.14); put(MUS, cymbal(1.5), 57.0, 0.25); put(MUS, timpani(73.4, 1.4), 57.0, 0.6)


def sound_effects():
    put(SFX, ambience(), 0.0, 0.10, rev=0.3)
    # 1: burst out of the tower, Iron Man jets away
    put(SFX, explosion(3.5, 1.4), 0.45, 0.8, -0.4); put(SFX, glass(1.5), 0.5, 0.35, -0.4); put(SFX, debris_rain(3.0, 50), 0.6, 0.3, -0.3)
    put(SFX, monster_roar(2.4, 58), 0.7, 0.55, -0.2); put(SFX, jet(3.6, 0.55), 0.0, 0.35, 0.3)
    for t0, d in ((3.7, 3.6), (8.0, 5.0), (12.8, 13.5)): put(SFX, crackle(d), t0, 0.08, 0.3)
    # 5-7: corner, flyover, swoop and car crashes
    put(SFX, monster_roar(2.0, 66), 7.5, 0.5, 0.3); put(SFX, jet(1.6, 0.6), 7.4, 0.25, 0.1)
    put(SFX, flyover(1.3), 8.85, 0.85); put(SFX, monster_roar(1.6, 52, 1.3), 9.0, 0.45)
    put(SFX, flyover(2.6), 10.2, 0.6, 0.3); put(SFX, monster_roar(1.8, 60), 10.6, 0.45, 0.4)
    for tc, pan in ((11.62, 0.4), (12.08, 0.6)): put(SFX, crunch(0.9), tc, 0.6, pan); put(SFX, glass(0.8), tc + 0.02, 0.3, pan)
    # 8: Banner's footsteps on debris
    for k in range(7): put(SFX, step(0.6), 12.9 + k * 0.48, 0.12, 0.1)
    put(SFX, monster_roar(2.2, 55), 22.0, 0.25, 0.0); put(SFX, monster_roar(2.5, 58), 26.0, 0.4, -0.2)
    # 12: transformation
    put(SFX, hulk_roar(1.6, 120), 26.7, 0.35, -0.1); put(SFX, creak(1.2), 27.0, 0.3); put(SFX, tear(0.7), 27.25, 0.35)
    put(SFX, hulk_roar(1.2, 88), 28.0, 0.4)
    # 13: the punch
    put(SFX, explosion(2.5, 1.0), 29.27, 0.95); put(SFX, crunch(1.2), 29.27, 0.8); put(SFX, monster_roar(1.4, 48, 1.4), 29.35, 0.5)
    put(SFX, debris_rain(2.5, 70), 29.4, 0.35)
    # 14-16: the flip
    put(SFX, creak(2.5), 30.8, 0.3, 0.2); put(SFX, flyover(3.0), 31.0, 0.45); put(SFX, monster_roar(2.5, 50), 33.8, 0.4)
    put(SFX, creak(2.0), 36.0, 0.35); put(SFX, jet(1.9, 0.7, 1.1), 37.4, 0.4, -0.3)
    # 17-18: missile
    put(SFX, sweep(400, 2400, 0.4) * np.exp(-tv(int(0.4 * SR)) / 0.2) + 0.5 * nrm(bp(noise(int(0.4 * SR)), 1000, 6000)), 38.95, 0.3)
    put(SFX, explosion(3.0, 1.3), 39.35, 1.0); put(SFX, monster_roar(1.8, 70, 1.5), 39.45, 0.5)
    spark = np.zeros(int(1.4 * SR))
    for _ in range(90):
        i = int(rng.uniform(0, 1.3) * SR); m = 200
        spark[i:i + m] += rng.uniform(0.2, 1) * nrm(hp(noise(m), 4000)) * np.exp(-tv(m) / 0.003)
    put(SFX, spark, 39.4, 0.3)
    # 19: crash
    put(SFX, explosion(4.0, 1.8), 41.6, 1.0); put(SFX, crunch(1.0), 41.62, 0.7, -0.4); put(SFX, glass(1.0), 41.64, 0.35, -0.4)
    put(SFX, debris_rain(3.5, 80), 41.7, 0.4)
    # 20-21: Chitauri
    put(SFX, creak(2.5), 42.8, 0.25, 0.3); put(SFX, shriek(1.1), 46.0, 0.5, 0.1)
    # 22: Hulk roar, landing and team
    put(SFX, hulk_roar(1.8, 90), 47.4, 0.8); put(SFX, jet(2.7, 0.8), 47.5, 0.3, 0.2)
    put(SFX, explosion(1.2, 0.5), 50.1, 0.5, 0.2); put(SFX, clang(380, 0.8), 50.1, 0.25, 0.2)
    put(SFX, creak(0.7), 50.45, 0.25, -0.3); put(SFX, sweep(200, 90, 0.5) * 0.5 + nrm(lp(noise(int(0.5 * SR)), 300)) * 0.5, 51.3, 0.3, 0.4)
    put(SFX, click(2500), 52.9, 0.3, -0.2); put(SFX, click(1800), 53.0, 0.25, -0.2); put(SFX, clang(650, 1.6), 53.6, 0.35, 0.3)
    put(SFX, hulk_roar(1.0, 100), 54.35, 0.35, -0.3)


def dialogue():
    meta = json.load(open('dialogue.json'))
    pans = {'widow': 0.15, 'cap': -0.2, 'banner': 0.1, 'iron': 0.0}
    for d in meta:
        w = wave.open(f"dialogue/{d['id']}.wav")
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32768
        put(DIA, x, d['start'], 0.9 / np.abs(x).max(), pans[d['who']], rev=0.08)
    return meta


def main(out):
    meta = dialogue(); sound_effects(); score()
    duck = np.ones(N)   # lower music and effects under the lines
    for d in meta:
        a, b = int((d['start'] - 0.15) * SR), int((d['end'] + 0.25) * SR); duck[a:b] = 0.42
    k = int(0.12 * SR); duck = np.convolve(duck, np.ones(k) / k, mode='same')
    n = int(2.2 * SR); t = tv(n); ir = np.zeros((2, n))
    for ch in range(2):
        ir[ch] = lp(noise(n), 6000) * np.exp(-t / 0.55); ir[ch] /= np.sqrt(np.sum(ir[ch] ** 2))
    master = DIA + (SFX + MUS) * duck
    for ch in range(2): master[ch] += 0.3 * fftconvolve(WET[ch], ir[ch])[:N] * (0.6 + 0.4 * duck)
    master = np.tanh(1.3 * master / np.abs(master).max()) / np.tanh(1.3) * 0.93
    f = int(0.4 * SR); master[:, -f:] *= np.linspace(1, 0, f)
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((master.T * 32767).astype(np.int16).tobytes())
    print('wrote', out)


if __name__ == '__main__':
    main(sys.argv[1])
