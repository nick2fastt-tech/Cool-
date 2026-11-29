"""Synthesizes the soundtrack for the stickman animation from events.json (all sounds are generated, no samples).

usage: python3 audio.py events.json out.wav
"""
import json
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 48000
DUR = 6.0
N = int(SR * DUR)
rng = np.random.default_rng(11)

dry = np.zeros((2, N))
wet = np.zeros((2, N))


def tv(n):
    return np.arange(n) / SR


def noise(n, r=None):
    return (r or rng).standard_normal(n)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], btype='band', fs=SR, output='sos'), x)


def lp(x, f, order=2):
    return sosfilt(butter(order, f, btype='low', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, btype='high', fs=SR, output='sos'), x)


def nrm(x):
    m = np.abs(x).max()
    return x / m if m > 0 else x


def ring(freqs, decays, amps, dur, r, detune=0.0):
    n = int(dur * SR)
    t = tv(n)
    s = np.zeros(n)
    for f, d, a in zip(freqs, decays, amps):
        f *= 1 + r.uniform(-detune, detune)
        s += a * np.sin(2 * np.pi * f * t + r.uniform(0, 6.28)) * np.exp(-t / d)
    return s


def place(sig, t, gain=1.0, x=960.0, rev=0.15):
    i = int(round(t * SR))
    if i >= N or i < 0:
        return
    s = sig[: N - i] * gain
    pan = float(np.clip((x - 960.0) / 900.0, -0.85, 0.85))
    gl, gr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    dry[0, i:i + len(s)] += s * gl
    dry[1, i:i + len(s)] += s * gr
    wet[0, i:i + len(s)] += s * gl * rev
    wet[1, i:i + len(s)] += s * gr * rev


# ------------------------------------------------------------------ sound designs
def gunshot(seed):
    r = np.random.default_rng(seed)
    n = int(0.9 * SR)
    t = tv(n)
    crack = nrm(hp(noise(n, r), 1800) * np.exp(-t / 0.0022))
    body = nrm(lp(noise(n, r), 3200) * np.exp(-t / 0.034))
    f = 46 + 125 * np.exp(-t / 0.024)
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.085)
    rumble = nrm(lp(noise(n, r), 260) * np.exp(-t / 0.22))
    s = 1.0 * crack + 0.85 * body + 1.05 * boom + 0.5 * rumble
    s *= np.minimum(1.0, t / 0.0004)
    s = np.tanh(2.6 * s) / np.tanh(2.6)
    mech = ring([3100, 4700, 6900, 9100], [0.012, 0.009, 0.006, 0.004], [1, 0.7, 0.5, 0.3], 0.08, r, 0.03)
    k = int(0.011 * SR)
    s[k:k + len(mech)] += 0.22 * mech
    return s


def glass(seed):
    r = np.random.default_rng(seed)
    n = int(1.2 * SR)
    t = tv(n)
    s = 0.9 * nrm(bp(noise(n, r), 2500, 11000) * np.exp(-t / 0.03))
    s += 0.5 * nrm(lp(noise(n, r), 900) * np.exp(-t / 0.02))
    for _ in range(80):
        on = int(r.exponential(0.07) * SR)
        if on >= n - 10:
            continue
        f, d = r.uniform(2200, 12500), r.uniform(0.008, 0.09)
        a = r.uniform(0.05, 0.35) * np.exp(-on / SR / 0.25)
        m = min(n - on, int(d * 6 * SR))
        tt = tv(m)
        s[on:on + m] += a * np.sin(2 * np.pi * f * tt + r.uniform(0, 6.28)) * np.exp(-tt / d)
    return nrm(s)


def tink(seed):
    r = np.random.default_rng(seed)
    f = r.uniform(3500, 9500)
    return ring([f, f * 1.47, f * 2.13], [0.03, 0.02, 0.012], [1, 0.5, 0.3], 0.15, r)


def clink(seed):
    r = np.random.default_rng(seed)
    s = ring([3150, 5480, 8120, 10900, 2300], [0.16, 0.09, 0.06, 0.035, 0.05], [1, 0.7, 0.5, 0.35, 0.3], 0.4, r, 0.05)
    n = len(s)
    s += 0.6 * nrm(hp(noise(n, r), 4000)) * np.exp(-tv(n) / 0.002)
    return s / 2.2


def clunk(seed):
    r = np.random.default_rng(seed)
    s = ring([380, 870, 1650, 2650, 4100], [0.06, 0.05, 0.035, 0.025, 0.015], [1, 0.8, 0.6, 0.4, 0.25], 0.3, r, 0.05)
    n = len(s)
    s += 0.9 * nrm(lp(noise(n, r), 1200)) * np.exp(-tv(n) / 0.012)
    return s / 2.5


def paper_hit(seed):
    r = np.random.default_rng(seed)
    n = int(0.35 * SR)
    t = tv(n)
    s = nrm(bp(noise(n, r), 500, 4000) * np.exp(-t / 0.012))
    s += 0.6 * np.sin(2 * np.pi * 150 * t) * np.exp(-t / 0.04)
    s += 0.25 * nrm(bp(noise(n, r), 2000, 7000)) * np.exp(-t / 0.05)
    s += 0.35 * ring([220, 470], [0.07, 0.04], [1, 0.5], 0.35, r)   # wooden stand knock
    return nrm(s)


def metal_click(seed, low=False):
    r = np.random.default_rng(seed)
    fr = [1700, 2900, 4300, 6200] if low else [2600, 4100, 6300, 8800]
    s = ring(fr, [0.03, 0.022, 0.015, 0.01], [1, 0.8, 0.5, 0.3], 0.12, r, 0.04)
    n = len(s)
    s += 0.8 * nrm(hp(noise(n, r), 3000)) * np.exp(-tv(n) / 0.0015)
    return nrm(s)


def swish(dur, lo, hi, seed, attack=0.3):
    r = np.random.default_rng(seed)
    n = int(dur * SR)
    t = tv(n) / dur
    env = np.where(t < attack, t / attack, (1 - t) / (1 - attack)) ** 1.5
    return nrm(bp(noise(n, r), lo, hi)) * env


def mag_insert(seed):
    s = np.zeros(int(0.2 * SR))
    a, b = metal_click(seed), metal_click(seed + 1, True)
    s[:len(a)] += 0.7 * a
    k = int(0.016 * SR)
    s[k:k + len(b)] += b
    t = tv(len(s))
    s += 0.5 * np.sin(2 * np.pi * 300 * t) * np.exp(-t / 0.03)
    return nrm(s)


def slide_pull(seed):
    s = 0.6 * swish(0.09, 1500, 6500, seed, attack=0.6)
    c = metal_click(seed + 3)
    out = np.zeros(len(s) + len(c))
    out[:len(s)] += s
    out[len(s) - 200:len(s) - 200 + len(c)] += 0.5 * c
    return out


def slide_release(seed):
    r = np.random.default_rng(seed)
    s = ring([1700, 2900, 4300, 6200, 8400], [0.05, 0.035, 0.025, 0.015, 0.01], [1, 0.9, 0.6, 0.4, 0.3], 0.25, r, 0.03)
    n = len(s)
    t = tv(n)
    s += 1.2 * nrm(hp(noise(n, r), 2000)) * np.exp(-t / 0.002)
    s += 0.6 * np.sin(2 * np.pi * 120 * t) * np.exp(-t / 0.04)
    return nrm(s)


def holster(seed):
    r = np.random.default_rng(seed)
    n = int(0.25 * SR)
    t = tv(n)
    s = 0.5 * swish(0.12, 300, 2200, seed)
    out = np.zeros(n)
    out[:len(s)] += s
    k = int(0.1 * SR)
    th = 0.9 * np.sin(2 * np.pi * 160 * t[:n - k]) * np.exp(-t[:n - k] / 0.05) + 0.6 * nrm(lp(noise(n - k, r), 900)) * np.exp(-t[:n - k] / 0.015)
    out[k:] += th
    out[k:k + 4000] += 0.25 * metal_click(seed + 5)[:4000]
    return nrm(out)


def step(seed):
    r = np.random.default_rng(seed)
    n = int(0.12 * SR)
    t = tv(n)
    return nrm(lp(noise(n, r), 700) * np.exp(-t / 0.02) + 0.8 * np.sin(2 * np.pi * 85 * t) * np.exp(-t / 0.03))


def spin(dur, total, seed):
    r = np.random.default_rng(seed)
    n = int(dur * SR)
    u = tv(n) / dur
    theta = total * (-(np.cos(np.pi * u) - 1) / 2)      # same easing as the picture
    speed = np.gradient(theta) * SR
    am = (0.25 + 0.75 * (0.5 + 0.5 * np.cos(theta)) ** 2) * (speed / speed.max())
    lo = nrm(bp(noise(n, r), 400, 1400))
    hi = nrm(bp(noise(n, r), 1400, 4000))
    return nrm((lo + 0.5 * hi) * am)


def blow(seed):
    s = swish(0.3, 250, 2200, seed, attack=0.2)
    return s + 0.3 * swish(0.3, 2500, 6000, seed + 1, attack=0.2)


# ------------------------------------------------------------------ mix
def main(events_path, out_path):
    events = json.load(open(events_path))
    tinks = 0
    for k, e in enumerate(events):
        ty, t, x = e['type'], e['t'], e.get('x', 960)
        sd = 1000 + k
        if ty == 'shot':
            s = gunshot(sd)
            place(s, t, 1.0, x, rev=0.5)
            echo = lp(s, 2500)
            place(echo, t + 0.115, 0.2, x + 400, rev=0.3)
            place(echo, t + 0.27, 0.09, x - 300, rev=0.3)
        elif ty == 'glass':
            place(glass(sd), t, 0.55, x, rev=0.25)
        elif ty == 'tink':
            if tinks < 70:
                place(tink(sd), t, 0.05 * min(1.0, e['v'] / 500), x, rev=0.15)
                tinks += 1
        elif ty == 'clink':
            place(clink(sd), t, 0.28 * min(1.0, e['v'] / 600) + 0.04, x, rev=0.15)
        elif ty == 'clunk':
            place(clunk(sd), t, 0.42 * min(1.0, e['v'] / 500) + 0.05, x, rev=0.15)
        elif ty == 'paper':
            place(paper_hit(sd), t, 0.42, x, rev=0.25)
        elif ty == 'magrelease':
            place(metal_click(sd), t, 0.22, x)
        elif ty == 'pouch':
            place(swish(0.16, 400, 3500, sd, attack=0.25), t, 0.16, x)
        elif ty == 'maginsert':
            place(mag_insert(sd), t, 0.5, x, rev=0.2)
        elif ty == 'slidepull':
            place(slide_pull(sd), t, 0.4, x, rev=0.2)
        elif ty == 'sliderelease':
            place(slide_release(sd), t, 0.5, x, rev=0.25)
        elif ty == 'draw':
            place(swish(0.22, 400, 2600, sd, attack=0.25), t, 0.42, x)
            place(metal_click(sd + 1), t + 0.07, 0.07, x)
        elif ty == 'step':
            place(step(sd), t, 0.16, x)
        elif ty == 'rustle':
            place(swish(0.18, 600, 4500, sd, attack=0.35), t, 0.07 * e.get('v', 0.6), x)
        elif ty == 'blow':
            place(blow(sd), t, 0.2, x)
        elif ty == 'spin':
            place(spin(e['dur'], e['total'], sd), t, 0.22, x)
        elif ty == 'holster':
            place(holster(sd), t - 0.1, 0.38, x, rev=0.15)

    # stereo reverb: decaying noise impulse response with a few early reflections
    n = int(1.3 * SR)
    t = tv(n)
    ir = np.zeros((2, n))
    for ch in range(2):
        tail = lp(noise(n), 5000) * np.exp(-t / 0.32)
        for d, a in [(0.013, 0.5), (0.021, 0.35), (0.034, 0.25), (0.047, 0.2)]:
            tail[int((d + 0.002 * ch) * SR)] += a * 6
        ir[ch] = tail / np.sqrt(np.sum(tail ** 2))
    mix = dry.copy()
    for ch in range(2):
        mix[ch] += 0.55 * fftconvolve(wet[ch], ir[ch])[:N]

    peak = np.abs(mix).max()
    mix = np.tanh(1.15 * mix / peak) / np.tanh(1.15) * 0.93
    fade = int(0.02 * SR)
    mix[:, -fade:] *= np.linspace(1, 0, fade)
    pcm = (np.clip(mix.T, -1, 1) * 32767).astype(np.int16)
    with wave.open(out_path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print('wrote', out_path, 'peak dBFS', round(20 * np.log10(np.abs(mix).max()), 2))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
