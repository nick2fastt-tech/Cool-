"""Soundtrack for "Chili Dogs": sneakers on a sidewalk, a light outdoor bed, a blue blur zooming in and skidding to a
stop (rubber squeal + grit), three tongue clicks for the finger wag, the snatch (two air rips, a soft grab, a landing),
two sets of teeth chomping down on nothing, the take-off (a ripping whoosh, a low thump, grit and dust, a gust of wind),
the pocket and the card, the two lines, and Kevin MacLeod's "Elevator Music" underneath (ducked under the talking).

usage: python3 audio.py cues.json vo_dir music.wav out.wav
"""
import json
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt

SR = 48000
rng = np.random.default_rng(11)


def tv(n): return np.arange(n) / SR
def noise(n): return rng.standard_normal(n)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], btype='band', fs=SR, output='sos'), x, axis=0)
def lp(x, f, o=2): return sosfilt(butter(o, f, btype='low', fs=SR, output='sos'), x, axis=0)
def hp(x, f, o=2): return sosfilt(butter(o, f, btype='high', fs=SR, output='sos'), x, axis=0)
def nrm(x): m = np.abs(x).max(); return x / m if m > 0 else x
def db(d): return 10 ** (d / 20)


def read_wav(path):
    w = wave.open(path)
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32768
    x = x.reshape(-1, w.getnchannels())
    if w.getframerate() != SR:
        x = resample_poly(x, SR, w.getframerate(), axis=0)
    return x


def resonator(x, f, decay):
    r = np.exp(-1 / (decay * SR)); w = 2 * np.pi * f / SR
    return lfilter([1 - r], [1, -2 * r * np.cos(w), r * r], x)


def svf_bp(x, fc, q):
    """Band-pass with a moving centre frequency (state-variable filter, fc per sample)."""
    f = 2 * np.sin(np.pi * np.clip(fc, 30, SR / 6) / SR); qq = 1 / q
    y = np.empty_like(x); lo = band = 0.0
    for i in range(len(x)):
        hi = x[i] - lo - qq * band
        band += f[i] * hi
        lo += f[i] * band
        y[i] = band
    return y


def grains(n, count, spread, lo=1800, hi=9000, t0=0.0):
    """Tiny grit impacts, mostly near t0 and thinning out over `spread` s."""
    out = np.zeros(n)
    for _ in range(int(count)):
        i = int((t0 + abs(rng.normal(0, spread))) * SR)
        m = int(rng.uniform(0.0006, 0.003) * SR) + 2
        if i + m >= n:
            continue
        out[i:i + m] += noise(m) * np.exp(-np.arange(m) / (m / 4)) * rng.uniform(0.2, 1)
    return bp(out, lo, hi)


# ------------------------------------------------------------------ people
def rustle(dur, density=70, lo=1100, hi=6500):
    """Cloth movement: sparse crackly noise."""
    n = int(dur * SR); env = np.zeros(n)
    for _ in range(max(1, int(density * dur))):
        i = int(rng.integers(0, n)); m = int(rng.uniform(0.006, 0.035) * SR); seg = np.hanning(m) * rng.uniform(0.3, 1)
        j = min(n, i + m); env[i:j] += seg[:j - i]
    u = tv(n) / dur
    return nrm(bp(noise(n), lo, hi) * env * np.sin(np.pi * u) ** 0.5)


def breath(dur, kind='in', voiced=0.0, f0=112):
    n = int(dur * SR); u = tv(n) / dur; x = noise(n)
    y = 0.9 * bp(x, 450, 900) + 0.6 * bp(x, 1000, 1700) + 0.35 * bp(x, 2200, 3300) + 0.06 * hp(x, 4000)
    if kind == 'in':
        env = (u ** 0.9) * (1 - np.clip((u - 0.9) / 0.1, 0, 1)); y = 0.7 * y + 0.5 * bp(x, 1800, 4200)
    elif kind == 'gasp':   # a sharp, startled intake
        env = np.minimum(1, u / 0.15) * (1 - u) ** 0.7; y = 0.6 * y + 0.8 * bp(x, 1500, 5000)
    else:
        env = np.minimum(1, u / 0.06) * (1 - u) ** 1.4
    if voiced > 0:   # a little voice in it (a sigh)
        f = f0 * (1 - 0.18 * u); ph = 2 * np.pi * np.cumsum(f) / SR
        g = sum(np.sin(k * ph) / k for k in range(1, 30))
        vox = resonator(g, 620, 0.004) + 0.6 * resonator(g, 1100, 0.003) + 0.25 * resonator(g, 2500, 0.002)
        y = nrm(y) + voiced * nrm(vox) * np.minimum(1, u / 0.2) * np.exp(-u / 0.45)
    return nrm(y * env)


def teeth(bright=1.0):
    """Biting down hard on nothing: two rows of teeth clacking together, a click of enamel and a dull jaw knock."""
    n = int(0.09 * SR); t = tv(n)
    ex = noise(n) * np.exp(-t / 0.0008)
    click = resonator(ex, 3300 * bright, 0.0016) + 0.8 * resonator(ex, 5200 * bright, 0.001) + 0.5 * resonator(ex, 2100, 0.002)
    jaw = np.sin(2 * np.pi * (190 + 90 * np.exp(-t / 0.004)) * t) * np.exp(-t / 0.012)
    k = int(0.0035 * SR); click2 = np.zeros(n); click2[k:] = 0.45 * click[:n - k]   # the second, smaller contact
    return nrm(nrm(click + click2) + 0.45 * nrm(jaw))


def tsk():
    """A tongue click (the "tsk" of a finger wag): a sharp suction pop, then a breath of air."""
    n = int(0.09 * SR); t = tv(n)
    ex = noise(n) * np.exp(-t / 0.0006)
    pop = resonator(ex, 2400, 0.0022) + 0.7 * resonator(ex, 3900, 0.0014) + 0.3 * resonator(ex, 1300, 0.003)
    air = bp(noise(n), 3500, 9000) * np.exp(-np.maximum(0, t - 0.004) / 0.018) * np.minimum(1, t / 0.004)
    return nrm(nrm(pop) + 0.18 * nrm(air))


def pocket(dur=0.32):
    """A hand going into a back jeans pocket: denim rubbing, a soft knock of knuckles."""
    n = int(dur * SR); t = tv(n)
    s = rustle(dur, 120, 500, 4500) + 0.5 * nrm(bp(noise(n), 200, 900) * np.exp(-((t - dur * 0.4) / (dur * 0.25)) ** 2))
    return nrm(s)


def card_slide(dur=0.12, out=True):
    """A plastic card sliding against denim and leather: a short smooth hiss, a tick at the end."""
    n = int(dur * SR); t = tv(n); u = t / dur
    hiss = svf_bp(noise(n), 2200 + (2200 if out else -800) * u, 1.6) * np.sin(np.pi * u) ** 0.8
    tick = np.zeros(n); k = int(0.85 * n); m = n - k
    tick[k:] = resonator(noise(m) * np.exp(-np.arange(m) / (0.0006 * SR)), 4100, 0.002)
    return nrm(nrm(hiss) + 0.35 * nrm(tick))


def flick():
    """A plastic card flicked with a fingernail: a bright little snap."""
    n = int(0.06 * SR); t = tv(n)
    ex = noise(n) * np.exp(-t / 0.0005)
    s = resonator(ex, 2900, 0.006) + 0.6 * resonator(ex, 4700, 0.004) + 0.3 * resonator(ex, 1700, 0.008)
    return nrm(s)


# ------------------------------------------------------------------ feet on a sidewalk
def pave_step(force=1.0):
    """Sneaker on concrete: heel thump, the rubber gripping the rough surface, a few grains of grit."""
    n = int(0.3 * SR); t = tv(n)
    thump = np.sin(2 * np.pi * (62 + 70 * np.exp(-t / 0.007)) * t) * np.exp(-t / 0.024) + 0.7 * lp(noise(n), 600) * np.exp(-t / 0.009)
    slap = bp(noise(n), 800, 4200) * np.exp(-t / 0.006)
    grit = grains(n, 10 + 10 * force, 0.012, 2000, 9000)
    k = int(rng.uniform(0.03, 0.045) * SR); toe = np.zeros(n)
    toe[k:] = (0.5 * lp(noise(n - k), 1100) + 0.3 * bp(noise(n - k), 1400, 5500)) * np.exp(-t[:n - k] / 0.009)
    s = nrm(thump) * (0.6 + 0.4 * force) + 0.42 * nrm(slap) + 0.22 * nrm(grit) + 0.32 * nrm(toe)
    return nrm(s)


def scuff(dur, lo=700, hi=6000):
    n = int(dur * SR); t = tv(n); u = t / dur
    rough = 1 + 2.2 * np.abs(lp(noise(n), 200)) / 0.05
    s = bp(noise(n), lo, hi) * rough * np.minimum(1, t / 0.012) * (1 - u) ** 1.2
    return nrm(nrm(s) + 0.4 * nrm(grains(n, 30 * dur / 0.1, dur * 0.5)))


def plant(force=1.0):
    """Small sneakers landing flat: a quick double tap and a squeak of rubber."""
    n = int(0.2 * SR); t = tv(n)
    s = np.sin(2 * np.pi * (95 + 80 * np.exp(-t / 0.005)) * t) * np.exp(-t / 0.018) + 0.6 * lp(noise(n), 900) * np.exp(-t / 0.007)
    k = int(0.018 * SR); s[k:] += 0.6 * s[:n - k]
    return nrm(nrm(s) + 0.3 * force * nrm(bp(noise(n), 1500, 6000) * np.exp(-t / 0.005)))


# ------------------------------------------------------------------ the fast guy
def zoom_in(dur):
    """Something tiny coming in very, very fast: an air rush climbing in pitch and level, with a thin whistle on top."""
    n = int(dur * SR); u = tv(n) / dur
    amp = (u ** 2.6) * np.minimum(1, (1 - u) / 0.04 + 0.0)
    fc = 500 * (3800 / 500) ** (u ** 1.6)
    rush = svf_bp(noise(n), fc, 1.2) + 0.5 * svf_bp(noise(n), fc * 0.45, 0.9)
    f = 900 * (1700 / 900) ** (u ** 2); ph = 2 * np.pi * np.cumsum(f) / SR
    whistle = (np.sin(ph) + 0.3 * np.sin(2 * ph)) * (0.25 + 0.75 * u)
    return nrm(nrm(rush) * amp + 0.12 * nrm(whistle) * amp)


def squeal(dur, f0=1500.0, f1=950.0):
    """Rubber soles squealing as they skid: a bright tone sliding down with stick-slip roughness."""
    n = int(dur * SR); u = tv(n) / dur
    f = (f0 * (f1 / f0) ** u) * (1 + 0.03 * np.sin(2 * np.pi * 27 * tv(n)) + 0.02 * lp(noise(n), 60) / 0.02)
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = sum(np.sin(k * ph) * (0.85 ** k) / k ** 0.5 for k in range(1, 10))
    tone = resonator(tone, 2600, 0.002) + 0.6 * resonator(tone, 3900, 0.0015) + 0.3 * tone
    rough = 0.7 + 0.3 * np.abs(np.sin(2 * np.pi * (48 - 20 * u) * tv(n)))
    env = np.minimum(1, u / 0.05) * np.clip((1 - u) / 0.3, 0, 1) ** 1.2 * rough
    return nrm(nrm(tone) * env)


def skid(dur):
    """Gritty scrape of the soles sliding on concrete, slowing down, grit skittering away."""
    n = int(dur * SR); t = tv(n); u = t / dur
    speed = (1 - u) ** 0.8
    rough = 1 + 2.5 * np.abs(lp(noise(n), 220)) / 0.04 * (0.4 + 0.6 * speed)
    scrape = svf_bp(noise(n), 900 + 2600 * speed, 0.9) * rough
    grit = grains(n, 140, dur * 0.45, 1500, 9500)
    env = np.minimum(1, t / 0.015) * np.clip((1 - u) / 0.25, 0, 1) ** 0.8
    return nrm((nrm(scrape) + 0.5 * nrm(grit)) * env)


def rip(dur, f_lo=400, f_hi=4200, peak=0.35, q=1.2):
    """A fast swipe through the air: a band of noise sweeping up to the peak and falling away."""
    n = int(dur * SR); u = tv(n) / dur
    shape = np.where(u < peak, (u / peak) ** 1.3, ((1 - u) / (1 - peak)) ** 0.9)
    fc = f_lo * (f_hi / f_lo) ** shape
    s = svf_bp(noise(n), fc, q) + 0.4 * svf_bp(noise(n), fc * 1.9, q * 1.3)
    return nrm(s * shape ** 1.5)


def grab():
    """Snatching a chili dog: a soft squish of bun and a quick slap of glove."""
    n = int(0.12 * SR); t = tv(n)
    squish = bp(noise(n), 300, 2200) * np.exp(-t / 0.02) * (1 + 0.8 * np.abs(lp(noise(n), 150)) / 0.03)
    slap = np.sin(2 * np.pi * (220 + 120 * np.exp(-t / 0.003)) * t) * np.exp(-t / 0.01) + 0.6 * bp(noise(n), 900, 5000) * np.exp(-t / 0.004)
    return nrm(0.8 * nrm(squish) + nrm(slap))


def scrabble(dur, rate=30.0):
    """Feet scrabbling on the spot before the take-off: a fast flutter of rubber on concrete."""
    n = int(dur * SR); out = np.zeros(n); k = 0
    while k / rate < dur - 0.012:
        i = int((k / rate + rng.uniform(-0.003, 0.003)) * SR); m = int(0.012 * SR)
        if 0 <= i and i + m < n:
            out[i:i + m] += (bp(noise(m), 600, 5000) * np.exp(-np.arange(m) / (0.003 * SR))) * rng.uniform(0.5, 1)
        k += 1
    return nrm(out * np.minimum(1, tv(n) / dur * 2))


def blast_off():
    """The take-off: a ripping air burst, a low thump through the ground, grit spraying, the rush trailing off."""
    n = int(1.4 * SR); t = tv(n)
    thump = np.sin(2 * np.pi * (44 + 70 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.09) + 0.8 * lp(noise(n), 260) * np.exp(-t / 0.05)
    fc = 350 + 3800 * np.exp(-((t - 0.035) / 0.05) ** 2) + 1200 * np.exp(-t / 0.3)
    rush = svf_bp(noise(n), fc, 0.8) * np.minimum(1, t / 0.012) * np.exp(-np.maximum(0, t - 0.05) / 0.32)
    crack = bp(noise(n), 1200, 9000) * np.exp(-t / 0.012)
    spray = grains(n, 900, 0.25, 1400, 9500, t0=0.005)
    sand = hp(noise(n), 2500) * np.exp(-t / 0.4) * np.minimum(1, t / 0.02)
    return nrm(1.0 * nrm(thump) + 0.95 * nrm(rush) + 0.4 * nrm(crack) + 0.45 * nrm(spray) + 0.15 * nrm(sand))


def gust(dur):
    """The wind of it washing over them: a broad swell of air that dies away."""
    n = int(dur * SR); u = tv(n) / dur
    fc = 380 + 900 * np.exp(-((u - 0.2) / 0.25) ** 2)
    s = svf_bp(noise(n), fc, 0.7) + 0.4 * lp(noise(n), 220)
    flutter = 1 + 0.3 * np.sin(2 * np.pi * (7 + 5 * u) * tv(n))
    return nrm(s * flutter * np.minimum(1, u / 0.12) * (1 - u) ** 1.6)


# ------------------------------------------------------------------ the mix
def main(cues_path, vo_dir, music_path, out):
    C = json.load(open(cues_path)); DUR = C['dur']; N = int(DUR * SR); L = C['lines']; T = C['T']; EAR = C['ears']
    dry = np.zeros((N, 2)); wet = np.zeros((N, 2))

    def pan_gain(pan):
        a = (np.clip(pan, -1, 1) + 1) * np.pi / 4
        return np.cos(a), np.sin(a)

    def place(s, t, g_db, pan=0.0, rev=0.08):
        i = int(round(t * SR))
        if i >= N or i + len(s) <= 0:
            return
        if i < 0:
            s, i = s[-i:], 0
        s = s[:N - i] * db(g_db); gl, gr = pan_gain(pan)
        st = np.stack([s * gl, s * gr], 1)
        dry[i:i + len(s)] += st; wet[i:i + len(s)] += st * rev

    def place_ear(s, t, g_db, ear, ref=450.0, rev=0.08):   # level from the distance to the camera, pan from the picture
        d = max(120.0, ear['dist']); g = g_db - 20 * np.log10(d / ref)
        place(s if d < 900 else lp(s, 5000), t, g, ear['pan'] * 0.8, rev * (1 + d / 900))

    def place_path(s, t0, g_db, path, ref=450.0, rev=0.06):   # a moving source: gain and pan follow it sample by sample
        i0 = int(round(t0 * SR)); n = min(len(s), N - i0)
        if n <= 0:
            return
        tt = t0 + np.arange(n) / SR; pt = np.array([p['t'] for p in path])
        pan = np.interp(tt, pt, [p['pan'] for p in path]) * 0.85
        dist = np.maximum(110.0, np.interp(tt, pt, [p['dist'] for p in path]))
        g = db(g_db) * (ref / dist) ** 0.9; gl, gr = pan_gain(pan)
        x = s[:n] * g
        dry[i0:i0 + n, 0] += x * gl; dry[i0:i0 + n, 1] += x * gr
        wet[i0:i0 + n, 0] += x * gl * rev; wet[i0:i0 + n, 1] += x * gr * rev

    # ---------------- outdoors: a soft bed of air and far-off traffic, a bird or two
    t = tv(N)
    bed = np.stack([lp(noise(N), 650) * 0.5 + lp(hp(noise(N), 300), 3000) * 0.06 + lp(noise(N), 90) * 1.4 * (1 + 0.3 * np.sin(2 * np.pi * 0.08 * t + c)) for c in (0, 1.3)], 1)
    dry += bed / np.sqrt(np.mean(bed ** 2)) * db(-50)
    for t0, pan in ((1.1, -0.6), (6.3, 0.55), (10.6, -0.4)):
        out_b = []
        for _ in range(int(rng.integers(3, 5))):
            d = rng.uniform(0.045, 0.08); m = int(d * SR); tb = tv(m)
            f = np.linspace(rng.uniform(3600, 4700), rng.uniform(2400, 3100), m) * (1 + 0.05 * np.sin(2 * np.pi * 38 * tb))
            ph = 2 * np.pi * np.cumsum(f) / SR; env = np.sin(np.pi * tb / d) ** 2
            out_b += [np.sin(ph) * env + 0.12 * np.sin(2 * ph) * env, np.zeros(int(rng.uniform(0.04, 0.1) * SR))]
        place(nrm(np.concatenate(out_b)), t0, -47, pan, 0.4)

    # ---------------- footsteps (both of them), the turn round
    for s in C['steps']:
        force = 0.35 if s['last'] else min(1.0, 0.5 + s['v'] / 480)
        place_ear(pave_step(force), s['t'], -21 + rng.uniform(-1.2, 1.2) - (4 if s['last'] else 0), s, ref=500)
    for s in C['turns']:
        place_ear(scuff(0.11, 900, 6000), s['t'] - 0.08, -33, s, ref=500)
        place_ear(pave_step(0.3), s['t'], -28, s, ref=500)

    # ---------------- the stroll: the dogs go up
    for who, tr in (('A', 2.36), ('B', 2.5)):
        place(rustle(0.45, 60), tr, -38, -0.1 if who == 'A' else 0.1)

    # ---------------- here he comes
    SP = C['sonicPath']
    zin = zoom_in(T['SKID'] - T['SON_IN'] + 0.4)
    place_path(zin, T['SON_IN'] - 0.4, 0, SP, ref=500)
    sk = T['STOP'] - T['SKID'] + 0.1
    place_path(squeal(sk, 1650, 900), T['SKID'] - 0.005, -6, SP, ref=500)
    place_path(skid(sk + 0.06), T['SKID'] - 0.01, -5, SP, ref=500)
    place_path(plant(0.8), T['STOP'] - 0.01, -15, SP, ref=500)
    place(grains(int(0.5 * SR), 160, 0.16, 1500, 9000), T['STOP'] - 0.02, -30, 0.25, 0.1)   # grit settling
    # tsk, tsk, tsk
    for i, tk in enumerate(C['wagTicks']):
        place(tsk(), tk - 0.004, -17 - 1.5 * i, 0.0, 0.08)
    place(rustle(0.2, 80), T['STOP'] + 0.02, -36, 0.1)
    # the snatch: out, grab both, back
    place(rip(0.12, 500, 5200, 0.6), T['DART'] - 0.035, -9, 0.15, 0.06)
    place(grab(), T['GRAB'] - 0.004, -15, -0.15, 0.08)
    place(grab(), T['GRAB'] + 0.006, -17, 0.1, 0.08)
    place(rip(0.11, 600, 4200, 0.35), T['GRAB'], -11, 0.2, 0.06)
    place(plant(1.0), T['BACK'] - 0.005, -18, 0.25, 0.08)
    place(plant(0.4), T['BACK'] + 0.16, -27, 0.25, 0.08)                     # the little hop
    # ... chomp. on nothing.
    place_ear(teeth(1.0), T['CHOMP_A'] - 0.003, -11, EAR['chompA'], ref=700)
    place_ear(teeth(0.92), T['CHOMP_B'] - 0.003, -12, EAR['chompB'], ref=700)
    # the spin, the feet, gone
    place(rip(T['REV'] - T['SPIN'] + 0.06, 400, 2000, 0.5), T['SPIN'] - 0.02, -27, 0.3, 0.06)
    place(scuff(0.07, 1200, 7000), T['REV'] - 0.03, -29, 0.3)
    place(scrabble(T['GO'] - T['REV'] + 0.03, 34), T['REV'], -25, 0.3, 0.05)
    place_path(blast_off(), T['GO'] - 0.01, -3, SP, ref=500, rev=0.1)
    zo = rip(0.5, 300, 3000, 0.08, 0.9)
    place_path(zo, T['GO'], -13, SP, ref=500)
    place(gust(1.1), T['GO'] + 0.08, -17, -0.15, 0.12)
    place(grains(int(0.9 * SR), 500, 0.3, 1500, 9500, t0=0.1), T['GO'] + 0.05, -29, -0.3, 0.1)   # grit raining down on them
    # the guys: startled
    place_ear(breath(0.16, 'gasp'), T['GO'] + 0.2, -27, EAR['flinchA'], ref=700)
    place_ear(breath(0.15, 'gasp'), T['GO'] + 0.24, -29, EAR['flinchB'], ref=700)
    place(rustle(0.35, 90), T['GO'] + 0.2, -33, -0.1)

    # ---------------- after: looking at their hands, B's hands on his head, A's sigh, the card
    place(rustle(0.4, 60), T['GO'] + 0.6, -38, -0.1)
    place(rustle(0.32, 80), T['HOW'] + 0.17, -34, 0.2)                       # hands up to his head
    place(rustle(0.3, 70), T['HOW'] + 0.05, -36, -0.15)                      # A points
    place(rustle(0.25, 70), T['HE'] + 0.02, -37, -0.15)                      # ...and shrugs
    place(breath(0.75, 'out', voiced=0.28, f0=104), T['HOW'] + 1.05, -24, -0.1, 0.06)   # the sigh
    place(rustle(0.35, 70), T['HOW'] + 1.62, -37, 0.2)                       # B's hands come down
    place_ear(pocket(0.34), T['POCKET'] + 0.02, -22, EAR['pocket'], ref=450)
    place_ear(card_slide(0.12, True), T['CARD'] + 0.02, -19, EAR['card'], ref=450)
    place(rustle(0.3, 70), T['CARD'] + 0.05, -37, 0.0)
    place_ear(flick(), T['MCD'] + 0.06, -31, EAR['card'], ref=450)
    place_ear(card_slide(0.11, False), T['PUT'] + 0.13, -22, EAR['put'], ref=450)
    place_ear(pocket(0.26), T['PUT'] + 0.18, -30, EAR['put'], ref=450)
    for k in (0.13, 0.41):
        place_ear(rustle(0.16, 60, 900, 5000), T['NOD'] + k - 0.08, -38, EAR['nod'], ref=450)

    # ---------------- the two lines
    voice = {}
    for k in ('a1', 'a2'):
        v = read_wav(f'{vo_dir}/{k}.wav').mean(1)
        voice[k] = v / np.sqrt(np.mean(v[np.abs(v) > 0.01] ** 2)) * db(-16)
        place(voice[k], L[k], -4.5, EAR[k]['pan'] * 0.5, rev=0.05)

    # ---------------- outdoors: short, sparse reflections
    n_ir = int(0.7 * SR); ti = tv(n_ir); irs = []
    for c in range(2):
        ir = lp(noise(n_ir), 6000) * np.exp(-ti / 0.11)
        for _ in range(5):
            k = int(rng.uniform(0.008, 0.06) * SR); ir[k] += rng.uniform(0.2, 0.5) * rng.choice([-1, 1])
        irs.append(ir / np.sqrt(np.sum(ir ** 2)))
    rev = np.stack([fftconvolve(wet[:, c], irs[c])[:N] for c in range(2)], 1)
    fx = dry + 0.5 * rev

    # ---------------- music: from its first note, under everything, ducked under the talking and the take-off
    mus = read_wav(music_path)
    on = int(np.argmax(np.abs(mus).max(1) > 0.02)); mus = mus[on:on + N]
    if mus.shape[1] == 1:
        mus = np.repeat(mus, 2, 1)
    mus = np.pad(mus, ((0, max(0, N - len(mus))), (0, 0)))
    mus = mus / np.sqrt(np.mean(mus ** 2)) * db(-30)
    sp = np.zeros(N)
    for k in ('a1', 'a2'):
        i = int(L[k] * SR); v = voice[k]; sp[i:i + len(v)] += np.abs(v[:N - i])
    spe = lp(sp, 3, 1); spe = np.clip(spe / (spe.max() + 1e-9) * 3, 0, 1)
    go = np.clip((t - T['GO']) / 0.02, 0, 1) * np.exp(-np.maximum(0, t - T['GO']) / 0.6)
    mus *= ((1 - 0.5 * spe) * (1 - 0.6 * go) * np.minimum(1, t / 0.2) * np.clip((DUR - t) / 0.5, 0, 1))[:, None]

    master = (fx + mus) * db(10.5)
    import os
    if os.environ.get('STEMS'):
        for name, x in (('fx', fx), ('mus', mus)):
            with wave.open(out.replace('.wav', f'_{name}.wav'), 'wb') as w:
                w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x * db(6), -1, 1) * 32767).astype(np.int16).tobytes())
    for name, x in (('fx', fx), ('music', mus)):
        act = np.abs(x).max(1) > 1e-5
        print(f'  {name:6s} rms {20 * np.log10(np.sqrt(np.mean(x[act] ** 2)) + 1e-12):6.1f} dB  peak {20 * np.log10(np.abs(x).max() + 1e-12):6.1f} dB')
    pk = np.abs(master).max()
    master = np.clip(0.98 * np.tanh(master / 0.98), -1, 1)   # soft limiter that tops out just under full scale
    f = int(0.01 * SR); master[-f:] *= np.linspace(1, 0, f)[:, None]
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((master * 32767).astype(np.int16).tobytes())
    print('wrote', out, 'peak before limit', round(pk, 3), ' master rms', round(20 * np.log10(np.sqrt(np.mean(master ** 2))), 1), 'dB')


if __name__ == '__main__':
    main(*sys.argv[1:5])
