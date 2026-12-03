"""Soundtrack for the "No WiFi" Short: realistic foley + background music + the yell.

usage: python3 audio.py cues.json yell.wav music.wav out.wav
"""
import json
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

SR, DUR = 48000, 14.0
N = int(SR * DUR)
rng = np.random.default_rng(11)
dry = np.zeros((N, 2))
wet = np.zeros((N, 2))


def tv(n): return np.arange(n) / SR
def noise(n): return rng.standard_normal(n)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], btype='band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, btype='low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, btype='high', fs=SR, output='sos'), x)
def nrm(x): m = np.abs(x).max(); return x / m if m > 0 else x
def db(d): return 10 ** (d / 20)


def place(s, t, gain_db, pan=0.0, rev=0.15):
    """Add mono sound s at time t (s) with constant-power pan (-1 left .. 1 right)."""
    i = int(round(t * SR))
    if i >= N or i + len(s) <= 0:
        return
    if i < 0:
        s, i = s[-i:], 0
    s = s[:N - i] * db(gain_db)
    a = (pan + 1) * np.pi / 4
    st = np.stack([s * np.cos(a), s * np.sin(a)], 1)
    dry[i:i + len(s)] += st
    wet[i:i + len(s)] += st * rev


def read_wav(path):
    w = wave.open(path)
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32768
    x = x.reshape(-1, w.getnchannels())
    if w.getframerate() != SR:
        x = resample_poly(x, SR, w.getframerate(), axis=0)
    return x


# ------------------------------------------------------------------ foley
def glass_tap(hard=0.0):
    """Fingertip on a tablet's glass: soft flesh click, a dull body knock and a tiny glass/case resonance."""
    n = int(0.09 * SR); t = tv(n)
    click = hp(noise(n), 1800) * np.exp(-t / (0.0016 + 0.0008 * hard))
    knock = np.sin(2 * np.pi * (230 + 40 * hard) * t) * np.exp(-t / 0.012) + 0.5 * lp(noise(n), 600) * np.exp(-t / 0.006)
    ring = sum(a * np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t / d)
               for f, a, d in ((1140, 0.10, 0.018), (2310, 0.05, 0.010), (3870, 0.03, 0.006)))
    s = 0.55 * nrm(click) + (0.8 + 0.6 * hard) * nrm(knock) + ring
    return nrm(s * np.minimum(1, t / 0.0004))


def ui_error():
    """Quiet two-note 'bonk' from the tablet's tiny speaker (band-limited like a real tablet speaker)."""
    n = int(0.35 * SR); s = np.zeros(n)
    for k, f in enumerate((660, 440)):
        i = int(k * 0.11 * SR); tt = tv(n - i)
        s[i:] += (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(4 * np.pi * f * tt)) * np.exp(-tt / 0.07) * np.minimum(1, tt / 0.003)
    return nrm(bp(s, 500, 5000, 3))


def ui_click():
    n = int(0.05 * SR); t = tv(n)
    return nrm(bp(np.sin(2 * np.pi * 1800 * t) * np.exp(-t / 0.006) + 0.3 * noise(n) * np.exp(-t / 0.002), 700, 6000, 3))


def grab():
    """Both hands clamping onto the tablet: aluminium/glass clack plus palm thump."""
    n = int(0.16 * SR); t = tv(n)
    clack = bp(noise(n), 1200, 5500) * np.exp(-t / 0.004)
    case = sum(np.sin(2 * np.pi * f * t) * np.exp(-t / 0.02) * a for f, a in ((740, 0.5), (1650, 0.3), (2900, 0.15)))
    palm = lp(noise(n), 400) * np.exp(-t / 0.018)
    return nrm(0.8 * nrm(clack) + 0.4 * case + 0.7 * nrm(palm))


def footstep(scuff=0.4, heavy=0.5):
    """Shoe on a hard floor: heel thud + sole scuff."""
    n = int(0.35 * SR); t = tv(n)
    heel = np.sin(2 * np.pi * (80 + 60 * np.exp(-t / 0.01)) * t) * np.exp(-t / (0.025 + 0.03 * heavy)) + 0.6 * lp(noise(n), 900) * np.exp(-t / 0.012)
    sc = bp(noise(n), 1500, 7000) * np.exp(-((t - 0.05) / 0.04) ** 2)
    return nrm(nrm(heel) + scuff * nrm(sc))


def whoosh(dur, f0, f1, peak=0.5, flutter=0.0):
    """Air moving past an object: band-passed noise whose centre glides (doppler) under a velocity envelope."""
    n = int(dur * SR); t = tv(n); u = t / dur
    env = np.where(u < peak, (u / peak) ** 2, ((1 - u) / (1 - peak)) ** 1.6)
    out = np.zeros(n); src = noise(n); K = 8; pos = np.linspace(0, 1, K)
    for k in range(K):
        fc = f0 * (f1 / f0) ** pos[k]
        out += bp(src, fc / 1.7, min(fc * 1.7, 18000)) * np.exp(-((u - pos[k]) / (1.2 / K)) ** 2)
    if flutter:
        env = env * (0.65 + 0.35 * np.abs(np.sin(np.pi * flutter * t)))
    return nrm(lp(out, 12000) * env)


def rustle(dur, density=70):
    """Cloth / skin movement: sparse crackly high-mid noise."""
    n = int(dur * SR); env = np.zeros(n)
    for _ in range(int(density * dur)):
        i = int(rng.integers(0, n)); m = int(rng.uniform(0.006, 0.035) * SR); seg = np.hanning(m) * rng.uniform(0.3, 1)
        j = min(n, i + m); env[i:j] += seg[:j - i]
    u = tv(n) / dur
    return nrm(bp(noise(n), 1100, 6500) * env * np.sin(np.pi * u) ** 0.5)


def breath(dur, kind='in'):
    """Breath through the mouth: noise shaped by a few vocal-tract resonances."""
    n = int(dur * SR); u = tv(n) / dur; x = noise(n)
    y = 0.9 * bp(x, 450, 900) + 0.6 * bp(x, 1000, 1700) + 0.35 * bp(x, 2200, 3300) + 0.06 * hp(x, 4000)
    env = (u ** 0.9) * (1 - np.clip((u - 0.9) / 0.1, 0, 1)) if kind == 'in' else np.minimum(1, u / 0.06) * (1 - u) ** 1.4
    return nrm(y * env)


def shatter():
    """Off-screen tablet hitting a hard surface: impact, cracking glass, case clatter and settling shards."""
    n = int(2.2 * SR); t = tv(n); s = np.zeros(n)
    s += 1.0 * np.sin(2 * np.pi * (55 + 90 * np.exp(-t / 0.015)) * t) * np.exp(-t / 0.09)
    s += 0.9 * nrm(lp(noise(n), 1500)) * np.exp(-t / 0.02)
    s += 0.7 * nrm(hp(noise(n), 2500)) * np.exp(-t / 0.012)
    for _ in range(420):   # glass breaking: dense burst of tiny resonant grains, thinning out
        t0 = abs(rng.exponential(0.09)); i = int(t0 * SR); m = int(rng.uniform(0.004, 0.03) * SR)
        if i + m >= n:
            continue
        f = rng.uniform(2500, 11000); tt = tv(m)
        g = (np.sin(2 * np.pi * f * tt) * 0.6 + hp(noise(m), 3000) * 0.5) * np.exp(-tt / rng.uniform(0.002, 0.01))
        s[i:i + m] += g * rng.uniform(0.15, 0.6) * np.exp(-t0 / 0.25)
    tb, gap, amp = 0.05, 0.16, 0.7   # case clatter: bounces getting closer and quieter
    while tb < 0.9 and gap > 0.012:
        i = int(tb * SR); m = int(0.12 * SR); tt = tv(m)
        b = sum(np.sin(2 * np.pi * f * tt) * np.exp(-tt / d) for f, d in ((520, 0.03), (1330, 0.02), (2750, 0.012)))
        b += 0.8 * bp(noise(m), 800, 4000) * np.exp(-tt / 0.006)
        if i + m < n:
            s[i:i + m] += amp * nrm(b)
        tb += gap; gap *= 0.7; amp *= 0.72
    for _ in range(70):   # shards landing / tinkling afterwards
        t0 = 0.25 + rng.exponential(0.35); i = int(t0 * SR); m = int(0.05 * SR)
        if i + m >= n:
            continue
        tt = tv(m); f = rng.uniform(3500, 9500)
        s[i:i + m] += rng.uniform(0.05, 0.22) * (np.sin(2 * np.pi * f * tt) + 0.5 * np.sin(2 * np.pi * f * 1.51 * tt)) * np.exp(-tt / 0.012)
    return nrm(s * np.minimum(1, t / 0.0008))


def skitter(dur=0.6):
    """Glass bits sliding and bouncing across the floor."""
    n = int(dur * SR); s = 0.15 * bp(noise(n), 3000, 9000) * np.exp(-tv(n) / 0.2)
    for _ in range(26):
        t0 = rng.exponential(0.12); i = int(t0 * SR); m = int(0.03 * SR)
        if i + m >= n:
            continue
        tt = tv(m); f = rng.uniform(3000, 9000)
        s[i:i + m] += rng.uniform(0.2, 0.7) * np.sin(2 * np.pi * f * tt) * np.exp(-tt / 0.006) * np.exp(-t0 / 0.25)
    return nrm(s)


def clap(soft=1.0):
    """Hands brushing off dust: soft, flat-palmed slap."""
    n = int(0.12 * SR); t = tv(n)
    s = bp(noise(n), 700, 4500) * np.exp(-t / 0.007) + 0.4 * np.sin(2 * np.pi * 900 * t) * np.exp(-t / 0.008)
    return nrm(s) * soft


def room_tone():
    return nrm(lp(noise(N), 180) * 0.8 + lp(hp(noise(N), 200), 1200) * 0.15)


# ------------------------------------------------------------------ mix
def main(cues_path, yell_path, music_path, out):
    C = json.load(open(cues_path))
    taps = C['taps']
    place(room_tone(), 0, -52, 0, rev=0)

    # excited little bounce and lifting his finger
    place(rustle(0.35), 0.28, -34, 0.0, rev=0.05)
    place(rustle(0.4), 1.12, -33, 0.1, rev=0.05)

    # taps; slow retries show a spinner then fail again with the error bonk
    for k, t in enumerate(taps):
        hard = min(1.0, max(0.0, (t - 4.6) / 2.2))
        close = 3 if (1.55 <= t < 3.72 or 5.6 <= t < 6.42) else 0   # louder in the close-up shots
        place(glass_tap(hard), t, -17 + 7 * hard + close, 0.15, rev=0.06)
        if k > 0:
            place(ui_click(), t + 0.02, -36, 0.15, rev=0.05)
            nxt = taps[k + 1] if k + 1 < len(taps) else 99
            if nxt - t > 0.25:
                place(ui_error(), t + min(0.22, 0.5 * (nxt - t)), -27, 0.15, rev=0.1)
    place(ui_click(), C['T_PLAY'] + 0.06, -30, 0.15, rev=0.05)
    place(ui_error(), C['T_ERR'], -24, 0.15, rev=0.1)

    # big breath in, then the yell (very loud), then panting
    place(breath(0.24, 'in'), C['T_STOP'] + 0.01, -22, 0.0, rev=0.08)
    y = read_wav(yell_path).mean(1)
    place(nrm(y), C['T_YELL'], -1.0, 0.0, rev=0.22)
    for k in range(4):
        place(breath(0.18, 'out'), 8.56 + k * 0.42, -31 - 2 * k, 0.0, rev=0.06)

    # grab, wind-up, step and throw
    place(grab(), C['T_GRAB'] + 0.05, -10, 0.1, rev=0.12)
    place(rustle(0.55), C['T_GRAB'] + 0.12, -27, 0.0, rev=0.08)
    place(whoosh(0.5, 300, 700, 0.7), C['T_GRAB'] + 0.15, -25, -0.1, rev=0.1)    # lifting it overhead
    for s in C['steps']:
        place(footstep(0.3 + 0.3 * s['heavy'], s['heavy']), s['t'], -13 - 10 * (1 - s['heavy']), 0.0, rev=0.15)
    place(whoosh(0.42, 450, 1600, 0.7), C['T_REL'] - 0.3, -7, 0.2, rev=0.12)     # arms whipping forward
    place(breath(0.22, 'out'), C['T_REL'] - 0.06, -24, 0.0, rev=0.1)            # effort exhale on release
    place(whoosh(0.7, 1400, 600, 0.12, flutter=4.8), C['T_REL'], -13, 0.75, rev=0.2)   # spinning away
    place(rustle(0.35), 10.35, -32, 0.0, rev=0.05)

    # off-screen crash (to the right, a bit distant) and bits skittering back into frame
    place(lp(shatter(), 9000), C['T_CRASH'], 1.5, 0.8, rev=0.45)
    place(skitter(0.7), C['T_CRASH'] + 0.1, -18, 0.6, rev=0.3)

    # dusting off his hands, satisfied exhale, hands behind head
    for k, t in enumerate(C['claps']):
        place(clap(1 - 0.1 * k), t, -19, 0.0, rev=0.12)
    place(breath(0.55, 'out'), 12.2, -27, 0.0, rev=0.1)
    place(rustle(0.6), 12.5, -31, 0.0, rev=0.06)

    # background music: under the start, cut dead at the yell, back once he's calmed down
    mu = read_wav(music_path)
    mus = np.zeros((N, 2))
    a = mu[:int(7.22 * SR)].copy()
    a[-int(0.012 * SR):] *= np.linspace(1, 0, int(0.012 * SR))[:, None]
    mus[:len(a)] += a
    r0 = int(11.4 * SR); seg = mu[int(7.22 * SR): int(7.22 * SR) + (N - r0)].copy()
    seg *= np.minimum(1, np.arange(len(seg)) / (1.2 * SR))[:, None]
    mus[r0:r0 + len(seg)] += seg
    mus *= db(-8)

    n_ir = int(1.1 * SR); ti = tv(n_ir)
    irs = [lp(noise(n_ir), 5000) * np.exp(-ti / 0.22) for _ in range(2)]   # small room, decorrelated L/R
    irs = [ir / np.sqrt(np.sum(ir ** 2)) for ir in irs]
    rev = np.stack([fftconvolve(wet[:, c], irs[c])[:N] for c in range(2)], 1)
    master = dry + 0.55 * rev + mus
    pk = np.abs(master).max()
    master = np.tanh(master / pk * 1.15) / np.tanh(1.15) * 0.95    # soft limiter
    fade = int(0.6 * SR); master[-fade:] *= np.linspace(1, 0, fade)[:, None]
    pcm = (master * 32767).astype(np.int16)
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    print('wrote', out, 'peak before limit', round(pk, 3))


if __name__ == '__main__':
    main(*sys.argv[1:5])
