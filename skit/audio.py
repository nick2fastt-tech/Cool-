"""Soundtrack for the "Big Back" skit: synthesized effects + the two text-to-speech lines.

usage: python3 audio.py events.json out.wav tts_ugly_48k.wav tts_yum_48k.wav
"""
import json
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR, DUR = 48000, 16.0
N = int(SR * DUR)
rng = np.random.default_rng(5)
mix = np.zeros(N)
wet = np.zeros(N)


def tv(n): return np.arange(n) / SR
def noise(n): return rng.standard_normal(n)
def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], btype='band', fs=SR, output='sos'), x)
def lp(x, f): return sosfilt(butter(2, f, btype='low', fs=SR, output='sos'), x)
def hp(x, f): return sosfilt(butter(2, f, btype='high', fs=SR, output='sos'), x)
def nrm(x): m = np.abs(x).max(); return x / m if m > 0 else x


def place(s, t, g, rev=0.12):
    i = int(round(t * SR))
    if i >= N:
        return
    s = s[:N - i] * g
    mix[i:i + len(s)] += s
    wet[i:i + len(s)] += s * rev


def load(path):
    w = wave.open(path)
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32768
    return x.reshape(-1, w.getnchannels()).mean(1)


def sweep(f0, f1, dur, tau, decay):
    n = int(dur * SR); t = tv(n)
    f = f1 + (f0 - f1) * np.exp(-t / tau)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / decay) * np.minimum(1, t / 0.003)


def swish(dur, lo, hi, attack=0.3):
    n = int(dur * SR); u = tv(n) / dur
    return nrm(bp(noise(n), lo, hi)) * np.where(u < attack, u / attack, (1 - u) / (1 - attack)) ** 1.5


def thud(dur=0.2, f0=100, decay=0.05, ntau=0.015):
    n = int(dur * SR); t = tv(n)
    return nrm(np.sin(2 * np.pi * f0 * t) * np.exp(-t / decay) + 0.7 * nrm(lp(noise(n), 700)) * np.exp(-t / ntau))


def step():
    return thud(0.12, 95, 0.025, 0.012)


def shock():   # cartoon "dun!" stab: two detuned low brass-ish tones
    n = int(0.6 * SR); t = tv(n); s = np.zeros(n)
    for f in (110, 116.5, 220):
        s += np.sign(np.sin(2 * np.pi * f * t)) * 0.3 + np.sin(2 * np.pi * f * t)
    return nrm(lp(s, 1800) * np.exp(-t / 0.22) * np.minimum(1, t / 0.01))


def growl(dur):   # angry rumble
    n = int(dur * SR); t = tv(n); u = t / dur
    am = 0.6 + 0.4 * np.sin(2 * np.pi * 11 * t) ** 2
    s = lp(noise(n), 260) * am + 0.5 * np.sin(2 * np.pi * (62 + 6 * np.sin(2 * np.pi * 3 * t)) * t)
    return nrm(s) * np.sin(np.pi * u) ** 0.6


def hiss():
    return swish(0.35, 3000, 9000, 0.1)


def stomp():
    s = thud(0.45, 60, 0.12, 0.03)
    s[:int(0.3 * SR)] += 0.4 * nrm(lp(noise(int(0.3 * SR)), 400)) * np.exp(-tv(int(0.3 * SR)) / 0.08)
    return nrm(s)


def pop():
    s = sweep(260, 1200, 0.1, 0.02, 0.035)
    n = int(0.6 * SR); out = np.zeros(n); out[:len(s)] += s
    for k, f in enumerate((1568, 2093, 2637)):     # little sparkle
        i = int((0.05 + k * 0.05) * SR); tt = tv(n - i)
        out[i:] += 0.35 * np.sin(2 * np.pi * f * tt) * np.exp(-tt / 0.12)
    return nrm(out)


def spin(dur):   # frisbee whirr
    n = int(dur * SR); t = tv(n); u = t / dur
    s = bp(noise(n), 500, 2500) * (0.5 + 0.5 * np.sin(2 * np.pi * 22 * t) ** 2)
    return nrm(s) * np.sin(np.pi * u) ** 0.7


def splat():
    n = int(0.5 * SR); t = tv(n)
    s = nrm(bp(noise(n), 200, 2500)) * np.exp(-t / 0.05)
    s += 0.9 * np.sin(2 * np.pi * (180 * np.exp(-t / 0.05) + 70) * t) * np.exp(-t / 0.06)
    for _ in range(8):   # wet squelch blips
        i = int(rng.uniform(0.01, 0.2) * SR); m = int(0.04 * SR)
        if i + m < n:
            s[i:i + m] += 0.25 * sweep(rng.uniform(300, 700), rng.uniform(900, 1500), 0.04, 0.01, 0.015)
    return nrm(s)


def boom():   # deep meme boom
    n = int(1.6 * SR); t = tv(n)
    f = 38 + 30 * np.exp(-t / 0.08)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.55)
    s = np.tanh(3.0 * s) + 0.35 * nrm(lp(noise(n), 300)) * np.exp(-t / 0.05)
    return nrm(s * np.minimum(1, t / 0.004))


def peel():
    n = int(0.45 * SR); s = np.zeros(n)
    for k in range(6):
        i = int(k * 0.06 * SR); m = int(0.06 * SR)
        s[i:i + m] += sweep(rng.uniform(250, 500), rng.uniform(700, 1100), 0.06, 0.02, 0.025)[:m]
    return nrm(s + 0.3 * swish(0.45, 800, 3000, 0.5))


def chomp(big=False):
    n = int(0.25 * SR); t = tv(n)
    s = nrm(bp(noise(n), 1200, 7000)) * np.exp(-t / 0.035)
    for _ in range(14 if big else 9):   # crunch crackles
        i = int(rng.uniform(0, 0.12) * SR); m = int(0.008 * SR)
        if i + m < n:
            s[i:i + m] += rng.uniform(0.3, 0.8) * nrm(hp(noise(m), 2500))
    s += 0.5 * thud(0.25, 140, 0.03, 0.01)
    return nrm(s)


def munch():
    n = int(0.16 * SR); t = tv(n)
    return nrm(bp(noise(n), 300, 2000) * np.sin(np.pi * t / t[-1]) ** 2 + 0.3 * np.sin(2 * np.pi * 160 * t) * np.exp(-t / 0.04))


def slap():
    n = int(0.25 * SR); t = tv(n)
    return nrm(nrm(bp(noise(n), 800, 6000)) * np.exp(-t / 0.012) + 0.5 * np.sin(2 * np.pi * 220 * t) * np.exp(-t / 0.03))


def sigh():
    return swish(0.7, 300, 1800, 0.25)


def main(events, out, ugly, yum):
    tts_u, tts_y = load(ugly), load(yum)
    for k, e in enumerate(json.load(open(events))):
        ty, t = e['type'], e['t']
        if ty == 'step': place(step(), t, 0.22)
        elif ty == 'tts_ugly': place(tts_u, t, 0.95 / np.abs(tts_u).max(), rev=0.05)
        elif ty == 'tts_yum': place(tts_y, t, 0.95 / np.abs(tts_y).max(), rev=0.05)
        elif ty == 'shock': place(shock(), t, 0.3, rev=0.3)
        elif ty == 'growl': place(growl(e['dur']), t, 0.35)
        elif ty == 'hiss': place(hiss(), t, 0.08)
        elif ty == 'stomp': place(stomp(), t, 0.8, rev=0.25)
        elif ty == 'pop': place(pop(), t, 0.35, rev=0.25)
        elif ty == 'swish': place(swish(0.25, 500, 3500), t, 0.25)
        elif ty == 'whoosh': place(swish(0.3, 300, 4000, 0.6), t, 0.45)
        elif ty == 'spin': place(spin(e['dur']), t, 0.3)
        elif ty == 'splat': place(splat(), t, 0.9, rev=0.2)
        elif ty == 'stagger': place(step(), t, 0.3)
        elif ty == 'boom': place(boom(), t, 1.0, rev=0.35)
        elif ty == 'peel': place(peel(), t, 0.3)
        elif ty == 'chomp': place(chomp(e.get('big', False)), t, 0.7 if e.get('big') else 0.55)
        elif ty == 'munch': place(munch(), t, 0.18)
        elif ty == 'rub': place(swish(0.7, 500, 3000, 0.4), t, 0.1)
        elif ty == 'slap': place(slap(), t, 0.6, rev=0.2)
        elif ty == 'sigh': place(sigh(), t, 0.25)
        elif ty == 'pat': place(thud(0.1, 150, 0.02, 0.01), t, 0.25)
        elif ty == 'plop': place(thud(0.1, 230, 0.02, 0.008), t, 0.14)
    n = int(1.0 * SR); t = tv(n)
    ir = lp(noise(n), 4500) * np.exp(-t / 0.25); ir /= np.sqrt(np.sum(ir ** 2))
    master = mix + 0.5 * fftconvolve(wet, ir)[:N]
    master = np.tanh(1.15 * master / np.abs(master).max()) / np.tanh(1.15) * 0.92
    master[-int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))
    pcm = (np.stack([master, master], 1) * 32767).astype(np.int16)
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    print('wrote', out)


if __name__ == '__main__':
    main(*sys.argv[1:5])
