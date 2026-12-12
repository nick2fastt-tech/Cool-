"""Soundtrack for "Out The Way": a street (distant city, a breeze), the traffic going past on both sides with the
doppler and the road roar, a horn, B's car coming in hot and braking hard (tyres squealing, the nose dipping and
rocking back), the engine idling, the door (latch, hinge, and later shut hard), footsteps on the asphalt, a bag of
gummy bears (crinkle, little rubbery bounces off A and the road), A's phone thrown into the windshield (the hit, the
glass cracking, the phone clattering down onto the hood), the four lines, and Kevin MacLeod's "Elevator Music"
underneath, ducked under the talking.

usage: python3 audio.py cues.json vo_dir music.wav out.wav
"""
import json
import os
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt

SR = 48000
rng = np.random.default_rng(7)


def tv(n): return np.arange(n) / SR
def noise(n): return rng.standard_normal(n)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], btype='band', fs=SR, output='sos'), x, axis=0)
def lp(x, f, o=2): return sosfilt(butter(o, f, btype='low', fs=SR, output='sos'), x, axis=0)
def hp(x, f, o=2): return sosfilt(butter(o, f, btype='high', fs=SR, output='sos'), x, axis=0)
def nrm(x): m = np.abs(x).max(); return x / m if m > 0 else x
def db(d): return 10 ** (d / 20)
def fit(x, n): return np.pad(x, (0, max(0, n - len(x))))[:n]


def soft_noise(n, fc):
    """Slow random wobble with unit spread (for jitter, shimmer, roughness)."""
    x = lp(noise(n), fc); return x / (np.std(x) + 1e-12)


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


def modes(x, table):
    """A bank of resonators, each scaled to its own peak gain (so the table's amplitudes are what you hear)."""
    return sum(a * 2 * np.sin(2 * np.pi * f / SR) * resonator(x, f, d) for f, d, a in table)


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


# ------------------------------------------------------------------ people
def rustle(dur, density=70, lo=1100, hi=6500):
    """Cloth movement: sparse crackly noise."""
    n = int(dur * SR); env = np.zeros(n)
    for _ in range(max(1, int(density * dur))):
        i = int(rng.integers(0, n)); m = int(rng.uniform(0.006, 0.035) * SR); seg = np.hanning(m) * rng.uniform(0.3, 1)
        j = min(n, i + m); env[i:j] += seg[:j - i]
    u = tv(n) / dur
    return nrm(bp(noise(n), lo, hi) * env * np.sin(np.pi * u) ** 0.5)


def breath(dur, kind='in'):
    n = int(dur * SR); u = tv(n) / dur; x = noise(n)
    y = 0.9 * bp(x, 450, 900) + 0.6 * bp(x, 1000, 1700) + 0.35 * bp(x, 2200, 3300) + 0.06 * hp(x, 4000)
    if kind == 'in':
        env = (u ** 0.9) * (1 - np.clip((u - 0.9) / 0.1, 0, 1)); y = 0.7 * y + 0.5 * bp(x, 1800, 4200)
    elif kind == 'gasp':   # a sharp, startled intake
        env = np.minimum(1, u / 0.15) * (1 - u) ** 0.7; y = 0.6 * y + 0.8 * bp(x, 1500, 5000)
    else:
        env = np.minimum(1, u / 0.06) * (1 - u) ** 1.4
    return nrm(y * env)


def glottal(f, tilt=0.8):
    """A voice source: the harmonics of f (Hz per sample), falling off by `tilt` each."""
    ph = 2 * np.pi * np.cumsum(f) / SR; out = np.zeros(len(f))
    for k in range(1, 60):
        out += tilt ** k * np.sin(k * ph) * (k * f < 0.42 * SR)
    return out


VOWEL = {   # formants: (Hz, decay s, level)
    'uh': ((640, 0.0045, 1.0), (1190, 0.0035, 0.5), (2450, 0.0022, 0.22), (3400, 0.0016, 0.1)),
    'ah': ((780, 0.004, 1.0), (1240, 0.0035, 0.65), (2600, 0.0022, 0.25), (3500, 0.0016, 0.12)),
    'nn': ((260, 0.008, 1.0), (1150, 0.002, 0.05), (2150, 0.0022, 0.12), (3000, 0.0015, 0.06)),
    'mm': ((240, 0.009, 1.0), (1050, 0.0025, 0.04), (2300, 0.0018, 0.05)),
}


def vocal(dur, f0, f1, vowel, voiced=0.5, breathy=0.6, rough=0.0, env=None, trem=None):
    """A short non-verbal vocal sound (effort, strain, a startled "huh"): a jittery voice source and breath noise,
    both through the vowel's formants."""
    n = int(dur * SR); t = tv(n); u = t / dur
    f = f0 * (f1 / f0) ** u * (1 + 0.012 * soft_noise(n, 18))
    g = glottal(f) * (1 + 0.12 * soft_noise(n, 45))
    if rough > 0:   # a grainy, pressed voice (the vocal folds clamped down hard)
        g = g * np.maximum(0, 1 + rough * soft_noise(n, 0.6 * f0))
    form = VOWEL[vowel]
    v = nrm(modes(g, form)); b = nrm(modes(noise(n), form) + 0.35 * bp(noise(n), 1700, 6000))
    e = env(u) if env is not None else np.minimum(1, u / 0.08) * (1 - u) ** 1.2
    if trem is not None:
        e = e * trem(t)
    return nrm((voiced * v + breathy * b) * e)


def strain(dur):
    """Straining on a stuck rep: breath held behind a pressed voice ("nnnngh"), shaking with his arm."""
    trem = lambda t: 1 + 0.3 * np.sin(2 * np.pi * 9.3 * t) + 0.18 * np.sin(2 * np.pi * 13.7 * t + 1)
    env = lambda u: np.minimum(1, u / 0.25) * (0.75 + 0.25 * np.sin(2 * np.pi * u * dur / 0.9)) * np.clip((1 - u) / 0.08, 0, 1)
    nn = vocal(dur, 92, 104, 'nn', voiced=0.45, breathy=0.55, rough=0.8, env=env, trem=trem)
    n = len(nn); hiss = bp(noise(n), 2800, 7500) * env(tv(n) / dur) * trem(tv(n))   # (air squeezing past his teeth)
    return nrm(nrm(nn) + 0.22 * nrm(hiss))


def nose_in(dur):
    """A long angry breath in through the nose: a narrow, whistly hiss rising."""
    n = int(dur * SR); u = tv(n) / dur; x = noise(n)
    y = modes(x, ((2350, 0.0025, 1.0), (3450, 0.002, 0.7), (5200, 0.0015, 0.35))) + 0.6 * bp(x, 900, 2000) + 0.25 * hp(x, 5000)
    env = (u ** 1.1) * (1 - np.clip((u - 0.88) / 0.12, 0, 1)) * (1 + 0.15 * soft_noise(n, 9))
    return nrm(y * env)


def snort():
    """"Hmph": a hard little burst of air out of the nose with a grunt in it."""
    n = int(0.2 * SR); t = tv(n); x = noise(n)
    air = (modes(x, ((1100, 0.003, 0.8), (2400, 0.0025, 1.0), (3600, 0.002, 0.5))) + 0.5 * bp(x, 500, 900)) * np.exp(-t / 0.045) * np.minimum(1, t / 0.004)
    mm = vocal(0.2, 118, 96, 'mm', voiced=0.8, breathy=0.2, rough=0.4, env=lambda u: np.minimum(1, u / 0.05) * np.exp(-u / 0.3))
    return nrm(nrm(air) + 0.55 * nrm(mm))


def dust_stroke():
    """Palms brushed past each other once: a quick dry swish, a soft pat where they meet."""
    n = int(0.12 * SR); t = tv(n); u = t / 0.12
    swish = bp(noise(n), 1500, 8500) * (1 + 0.5 * np.abs(lp(noise(n), 120)) / 0.03) * np.sin(np.pi * np.minimum(1, u / 0.7)) ** 1.5
    pat = bp(noise(n), 350, 2500) * np.exp(-t / 0.004)
    return nrm(nrm(swish) + 0.45 * nrm(pat))


def grab():
    """Two hands snatching a shirt at the waist: the palms slapping onto him, the cloth bunching up in the fists."""
    n = int(0.4 * SR); t = tv(n)
    slap = bp(noise(n), 500, 4000) * np.exp(-t / 0.005) + 0.7 * lp(noise(n), 500) * np.exp(-t / 0.012)
    thump = np.sin(2 * np.pi * (95 + 60 * np.exp(-t / 0.01)) * t) * np.exp(-t / 0.03)
    crumple = fit(rustle(0.36, 260, 900, 7500), n) * np.exp(-t / 0.1)
    return nrm(0.7 * nrm(slap) + 0.4 * nrm(thump) + nrm(crumple))


def squeal(dur, f0=1500.0, f1=950.0):
    """A rubber sole squeaking on the mat: a bright tone sliding down with stick-slip roughness."""
    n = int(dur * SR); u = tv(n) / dur
    f = (f0 * (f1 / f0) ** u) * (1 + 0.03 * np.sin(2 * np.pi * 27 * tv(n)) + 0.02 * soft_noise(n, 60))
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = sum(np.sin(k * ph) * (0.85 ** k) / k ** 0.5 for k in range(1, 10))
    tone = resonator(tone, 2600, 0.002) + 0.6 * resonator(tone, 3900, 0.0015) + 0.3 * tone
    rough = 0.7 + 0.3 * np.abs(np.sin(2 * np.pi * (48 - 20 * u) * tv(n)))
    env = np.minimum(1, u / 0.05) * np.clip((1 - u) / 0.3, 0, 1) ** 1.2 * rough
    return nrm(nrm(tone) * env)



def rip(dur, f_lo=400, f_hi=4200, peak=0.35, q=1.2):
    """A fast swipe through the air: a band of noise sweeping up to the peak and falling away."""
    n = int(dur * SR); u = tv(n) / dur
    shape = np.where(u < peak, (u / peak) ** 1.3, ((1 - u) / (1 - peak)) ** 0.9)
    fc = f_lo * (f_hi / f_lo) ** shape
    s = svf_bp(noise(n), fc, q) + 0.4 * svf_bp(noise(n), fc * 1.9, q * 1.3)
    return nrm(s * shape ** 1.5)


# ------------------------------------------------------------------ dynamics
def compress(x, over_db=3.0, ratio=4.0, win=0.005):
    """Squash the peaks of a voice above its own loudness (+over_db) by `ratio` (RMS detector, smooth gain)."""
    from scipy.ndimage import uniform_filter1d
    act = np.abs(x) > 0.01; rms = np.sqrt(np.mean(x[act] ** 2)); thr = rms * db(over_db)
    env = np.sqrt(np.maximum(uniform_filter1d(x ** 2, int(win * SR)), 0) * 2)
    g = np.where(env > thr, (thr / np.maximum(env, 1e-9)) ** (1 - 1 / ratio), 1.0)
    g = uniform_filter1d(g, int(0.004 * SR))
    y = x * g
    return y * rms / np.sqrt(np.mean(y[act] ** 2))


def limit(x, ceiling=0.89, look=0.005, release=0.08):
    """Look-ahead peak limiter (stereo-linked): the gain dips just before a peak and recovers smoothly."""
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    k = int(look * SR); a = np.abs(x).max(1)
    g = minimum_filter1d(np.minimum(1, ceiling / np.maximum(a, 1e-9)), 2 * k + 1, mode='nearest')
    r = np.exp(-1 / (release * SR)); out = np.empty_like(g); cur = 1.0
    for i in range(len(g)):
        cur = g[i] if g[i] < cur else g[i] + (cur - g[i]) * r
        out[i] = cur
    out = np.minimum(out, uniform_filter1d(out, k))
    return x * out[:, None], 1 - out.min()



# ------------------------------------------------------------------ cars
C_SOUND = 50000.0   # speed of sound in scene units/s (a touch slow: the doppler reads a little more, like it does in films)


def engine(f, load=0.6):
    """An engine from its firing frequency (per sample): a pulsing, slightly uneven harmonic series and combustion noise."""
    n = len(f); ph = 2 * np.pi * np.cumsum(f) / SR; out = np.zeros(n)
    for k in range(1, 14):
        a = k ** -0.85 * (1 + 0.25 * soft_noise(n, 3)) * (1.4 if k in (2, 4) else 1.0)
        out += a * np.sin(k * ph + 0.3 * soft_noise(n, 2)) * (k * f < 0.4 * SR)
    out += 0.45 * np.sin(0.5 * ph)                                   # (the firing is never quite even)
    puls = 1 + 0.7 * np.sin(ph)
    comb = bp(noise(n), 70, 420) * puls * 2.2 + bp(noise(n), 400, 1600) * puls * (0.4 + 0.8 * load)
    return nrm(lp(nrm(out) + 0.6 * nrm(comb), 900 + 900 * load) + 0.12 * nrm(bp(noise(n), 1500, 4000) * puls) * load)


def road_roar(n, speed):
    """Tyres on asphalt and the air going past: grows with speed (speed 1 = ordinary traffic)."""
    s = np.asarray(speed) * np.ones(n)
    tyre = nrm(bp(noise(n), 260, 1400, 3) + 0.35 * bp(noise(n), 1400, 4500)) * (1 + 0.15 * soft_noise(n, 9))
    wind = nrm(lp(hp(noise(n), 300), 3500)) * (1 + 0.3 * soft_noise(n, 1.5))
    return tyre * np.clip(s, 0, 2) ** 1.6 + 0.35 * wind * np.clip(s, 0, 2) ** 2.4


def horn(n, toots):
    """A car horn: two flat-ish notes a third apart, buzzy, through the trumpet's band."""
    t = tv(n); g = np.zeros(n)
    for a, b in toots:
        g += np.clip((t - a) / 0.012, 0, 1) * np.clip((b - t) / 0.02, 0, 1)
    x = sum(sum(np.sin(2 * np.pi * k * f * t) / k ** 0.7 for k in range(1, 12)) for f in (412.0, 518.0))
    x = np.tanh(1.6 * x / 6)
    return nrm(bp(x, 350, 3200) * g)


def propagate(src, xs, ys, zs, lx, ly, lz, ref=1000.0):
    """Moves a source (positions per sample) past a listener: delay (doppler), 1/r level, air absorption, pan."""
    n = len(src); t = np.arange(n) / SR
    dx = xs - lx; r = np.sqrt(dx ** 2 + (ys - ly) ** 2 + (zs - lz) ** 2)
    y = np.interp(t - r / C_SOUND, t, src, left=0.0)
    dull = lp(y, 2200)
    a = np.clip((r - 900) / 2600, 0, 1)
    y = (y * (1 - 0.6 * a) + dull * 0.6 * a) * np.minimum((ref / r) ** np.where(r > ref, 1.5, 1.0), 1.6)
    pan = np.clip(dx / np.sqrt(dx ** 2 + (zs - lz) ** 2) * 0.9, -1, 1)
    ang = (pan + 1) * np.pi / 4
    return np.stack([y * np.cos(ang), y * np.sin(ang)], 1)


def skid(dur):
    """Tyres scrubbing under hard braking: a pulsing, wavering screech over a rough roar (strongest at the end)."""
    n = int(dur * SR); t = tv(n); u = t / dur
    f = 1150 * (1 + 0.03 * soft_noise(n, 6)) * (1 - 0.18 * u)
    tone = sum(a * np.sin(2 * np.pi * np.cumsum(f * k) / SR) for k, a in ((1, 1.0), (2, 0.45), (3, 0.2), (1.5, 0.15)))
    tone = tone * np.maximum(0, 1 + 0.6 * soft_noise(n, 22))
    scrub = bp(noise(n), 500, 3500) * (1 + 0.5 * soft_noise(n, 30))
    env = np.clip(u / 0.12, 0, 1) ** 1.5 * (0.6 + 0.4 * u) * np.clip((1 - u) / 0.05, 0, 1)
    return nrm((0.55 * nrm(tone) + 0.6 * nrm(scrub)) * env)


def thump(f_table, n_dur=0.5, click=0.3, click_band=(1500, 7000)):
    n = int(n_dur * SR); t = tv(n)
    ex = noise(n) * np.exp(-t / 0.002)
    body = modes(ex, f_table)
    ck = bp(noise(n), *click_band) * np.exp(-t / 0.004)
    return nrm(nrm(body) + click * nrm(ck))


def door_latch():
    return thump([(1900, 0.012, 1.0), (3100, 0.008, 0.7), (4700, 0.006, 0.5), (420, 0.02, 0.4)], 0.15, 0.8, (2500, 9000))


def door_open_chunk():   # the latch letting go, the door swinging out to its check strap
    return thump([(160, 0.05, 1.0), (330, 0.04, 0.6), (870, 0.02, 0.4), (2300, 0.01, 0.3)], 0.35, 0.5)


def door_slam():
    a = thump([(68, 0.09, 1.0), (112, 0.07, 0.8), (190, 0.05, 0.6), (420, 0.03, 0.35), (1250, 0.012, 0.2)], 0.7, 0.25, (800, 5000))
    b = door_latch()
    out = a.copy(); out[:len(b)] += 0.55 * b
    rattle = bp(noise(len(out)), 2000, 7000) * np.exp(-tv(len(out)) / 0.03) * 0.25
    return nrm(out + rattle)


def chime(n, period=0.62):
    """The 'door open' chime of a car with the keys in it: soft, a long way down under everything."""
    t = tv(n); out = np.zeros(n)
    for t0 in np.arange(0.0, n / SR, period):
        u = t - t0; m = u >= 0
        out[m] += np.sin(2 * np.pi * 1320 * u[m]) * np.exp(-u[m] / 0.12) + 0.3 * np.sin(2 * np.pi * 2640 * u[m]) * np.exp(-u[m] / 0.05)
    return nrm(out)


def suspension(force=1.0):
    """The body settling on its springs: a soft low bump and a little creak."""
    n = int(0.6 * SR); t = tv(n)
    bump_ = lp(noise(n), 90) * np.exp(-t / 0.12) * np.sin(np.pi * np.clip(t / 0.25, 0, 1))
    creak = svf_bp(noise(int(0.18 * SR)), np.linspace(900, 620, int(0.18 * SR)), 12) * np.hanning(int(0.18 * SR))
    out = nrm(bump_); out[int(0.03 * SR):int(0.03 * SR) + len(creak)] += 0.25 * force * nrm(creak)
    return nrm(out)


# ------------------------------------------------------------------ feet, the bag, the bears, the phone, the glass
def street_step(force=1.0):
    """A shoe on asphalt: a dull heel thud and the grit under it."""
    n = int(0.16 * SR); t = tv(n)
    thud = lp(noise(n), 260) * np.exp(-t / 0.018)
    grit = np.zeros(n)
    for _ in range(int(6 + 10 * force)):
        i = int(rng.uniform(0, 0.05) * SR); m = int(0.0015 * SR); grit[i:i + m] += rng.uniform(-1, 1) * np.hanning(m)
    grit = hp(grit, 2500)
    scuff = bp(noise(n), 900, 5000) * np.exp(-t / 0.03) * 0.3
    return nrm(nrm(thud) * (0.6 + 0.4 * force) + 0.35 * nrm(grit) + scuff)


def crinkle(dur, density=260, lo=1800, hi=11000):
    """Plastic packaging being handled: dense sharp crackles."""
    n = int(dur * SR); x = np.zeros(n)
    for _ in range(max(1, int(density * dur))):
        i = int(rng.integers(0, n)); m = int(rng.uniform(0.0004, 0.004) * SR); j = min(n, i + m)
        x[i:j] += rng.uniform(-1, 1) * rng.uniform(0.2, 1) ** 2 * np.exp(-np.arange(j - i) / (m / 4 + 1))
    u = tv(n) / dur
    y = bp(x, lo, hi) + 0.3 * modes(x, [(3200, 0.004, 1.0), (5100, 0.003, 0.7)])
    return nrm(y * np.sin(np.pi * u) ** 0.4)


def bear_body(v):
    """A gummy bear bouncing off a shirt: a tiny dull tup."""
    n = int(0.06 * SR); t = tv(n)
    return nrm(bp(noise(n), 300, 1800) * np.exp(-t / 0.006) + 0.4 * bp(noise(n), 2000, 6000) * np.exp(-t / 0.002))


def bear_road(v):
    """A gummy bear on asphalt: a soft rubbery tick."""
    n = int(0.08 * SR); t = tv(n); ex = noise(n) * np.exp(-t / 0.0008)
    f = rng.uniform(0.85, 1.2)
    return nrm(modes(ex, [(950 * f, 0.008, 1.0), (1700 * f, 0.006, 0.6), (2900 * f, 0.004, 0.35)]) + 0.2 * bp(noise(n), 3000, 9000) * np.exp(-t / 0.002))


def windshield_hit():
    """A phone hitting laminated glass hard: a sharp clack, the panel's dull thunk, and the crack running out."""
    n = int(0.9 * SR); t = tv(n)
    ex = noise(n) * np.exp(-t / 0.0005)
    clack = modes(ex, [(2150, 0.018, 1.0), (3420, 0.014, 0.8), (5230, 0.01, 0.6), (7800, 0.006, 0.4)])
    panel = modes(ex, [(175, 0.09, 1.0), (262, 0.07, 0.7), (415, 0.05, 0.5), (690, 0.03, 0.3)])
    cr = np.zeros(n)
    for _ in range(420):   # the crack spreading: a burst of tiny sharp snaps
        tt = 0.004 + rng.exponential(0.035); i = int(tt * SR)
        if i >= n - 200: continue
        m = int(rng.uniform(0.0002, 0.0012) * SR); cr[i:i + m] += rng.uniform(-1, 1) * np.exp(-tt / 0.06) * np.hanning(m)
    cr = hp(cr, 1800) + 0.4 * modes(cr, [(4300, 0.02, 1.0), (6100, 0.015, 0.7)])
    tink = np.sin(2 * np.pi * 5200 * t) * np.exp(-t / 0.05) * 0.2
    return nrm(0.8 * nrm(clack) + 0.9 * nrm(panel) + 0.7 * nrm(cr) + tink + 0.35 * hp(ex, 3000))


def phone_clack(force=1.0):
    n = int(0.12 * SR); t = tv(n); ex = noise(n) * np.exp(-t / 0.0006)
    return nrm(modes(ex, [(1800, 0.01, 1.0), (2900, 0.008, 0.8), (4400, 0.006, 0.5), (650, 0.015, 0.4)]) * force)


def phone_slide(dur):
    """The phone sliding down the glass: a rubbery stutter (its case) and a fine scrape."""
    n = int(dur * SR); u = tv(n) / dur
    chatter = np.maximum(0, np.sin(2 * np.pi * np.cumsum(28 + 30 * u) / SR)) ** 6
    x = bp(noise(n), 1200, 6000) * (0.3 + chatter) + 0.4 * modes(noise(n) * chatter * 0.05, [(1100, 0.01, 1.0), (2300, 0.008, 0.5)])
    return nrm(x * np.sin(np.pi * u) ** 0.6)


def bird(f0=3600.0):
    n = int(0.11 * SR); u = tv(n) / 0.11
    f = f0 * (1 + 0.25 * np.sin(np.pi * u)) * (1 + 0.04 * np.sin(2 * np.pi * 38 * tv(n)))
    return nrm(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * u) ** 2)


# ------------------------------------------------------------------ the mix
def main(cues_path, vo_dir, music_path, out):
    C = json.load(open(cues_path)); DUR = C['dur']; N = int(DUR * SR); L = C['lines']; T = C['T']; EAR = C['ears']
    dry = np.zeros((N, 2)); wet = np.zeros((N, 2)); t = tv(N)
    REF = 2700.0   # (everything on screen is about this far from the camera)

    def pan_gain(pan):
        a = (np.clip(pan, -1, 1) + 1) * np.pi / 4
        return np.cos(a), np.sin(a)

    def place(s, t0, g_db, pan=0.0, rev=0.1):
        i = int(round(t0 * SR))
        if i >= N or i + len(s) <= 0:
            return
        if i < 0:
            s, i = s[-i:], 0
        s = s[:N - i] * db(g_db)
        gl, gr = pan_gain(pan)
        st = np.stack([s * gl, s * gr], 1)
        dry[i:i + len(s)] += st; wet[i:i + len(s)] += st * rev

    def place_ear(s, t0, g_db, ear, rev=0.1):
        d = max(400.0, ear['dist']); place(s, t0, g_db - 20 * np.log10(d / REF), ear['pan'] * 0.8, rev)

    # where we're listening from: in front of the camera, following the picture (eased across the cuts)
    lx = np.zeros(N)
    for s in C['shotsX']:
        lx[int(s['t0'] * SR):int(s['t1'] * SR) + 1] = s['x']
    lx = lp(lp(lx - lx[0], 2.5, 1)[::-1], 2.5, 1)[::-1] + lx[0]
    LY, LZ = 200.0, -1500.0

    # ---------------- the street: the city a long way off, a breeze, a bird or two
    bed = np.stack([lp(noise(N), 180) * 1.4 + lp(bp(noise(N), 200, 1400), 900) * 0.35 * (1 + 0.3 * soft_noise(N, 0.2)) for _ in range(2)], 1)
    bed = bed / np.sqrt(np.mean(bed ** 2)) * db(-44)
    breeze = np.stack([lp(hp(noise(N), 150), 900) * (0.6 + 0.4 * np.clip(soft_noise(N, 0.15), -1.5, 1.5)) for _ in range(2)], 1)
    dry += bed + breeze / np.sqrt(np.mean(breeze ** 2)) * db(-52)
    for tb, f0, p in ((0.7, 3700, -0.7), (0.82, 3900, -0.7), (6.1, 3300, 0.8), (11.9, 4100, -0.5), (12.02, 3800, -0.5), (15.0, 3500, 0.6)):
        place(bird(f0), tb, -47, p, 0.3)

    # ---------------- the traffic: each car's engine and tyres, carried past us (doppler, level, pan)
    traffic = np.zeros((N, 2))
    for k, c in enumerate(C['traffic']):
        xs = c['dir'] * c['v'] * (t - c['tc'])
        if np.min(np.abs(xs - lx)) > 9000:
            continue
        f = (40 + 8 * rng.uniform()) * (1 + 0.03 * soft_noise(N, 0.4))
        src = 0.55 * engine(f, 0.45) + road_roar(N, c['v'] / 2300) * 0.9
        if c['honk']:   # leans on it going past the guy in the road
            src = src + 1.5 * horn(N, [(1.0, 1.14), (1.24, 1.78)])
        x_mid = xs + c['dir'] * -550   # (the middle of the car)
        traffic += propagate(src, x_mid, 60.0, c['z'] - 150, lx, LY, LZ)

    # ---------------- B's car: in fast, hard on the brakes, rocks to a stop, and sits there idling
    D = 2690.0; u = np.clip((t - T['BRAKE']) / (T['STOP'] - T['BRAKE']), 0, 1)
    xB = np.where(t < T['BRAKE'], C['carB']['xStop'] + D + C['carB']['v0'] * (T['BRAKE'] - t), C['carB']['xStop'] + D * (1 - u) ** 2)
    vB = np.where(t < T['BRAKE'], 1.0, 1 - u) * C['carB']['v0'] / 2300
    fB = np.where(t < T['BRAKE'] - 0.1, 58, 0) + np.where(t >= T['BRAKE'] - 0.1, 25 + 33 * np.exp(-np.maximum(0, t - T['BRAKE'] + 0.1) / 0.35), 0)
    fB = lp(fB, 6, 1) * (1 + 0.015 * soft_noise(N, 1.2))
    load = np.clip(1 - (t - T['BRAKE'] + 0.1) / 0.15, 0.15, 1)
    engB = engine(fB, 0.6) * (0.35 + 0.65 * load) * np.where(t > T['STOP'], 0.55, 1.0)
    srcB = 0.6 * engB + 0.9 * road_roar(N, vB)
    car_b = propagate(srcB, xB + 300, 60.0, C['carB']['z'] - 150, lx, LY, LZ)
    sk = skid(T['STOP'] - T['BRAKE'] - 0.12)
    i0 = int((T['BRAKE'] + 0.1) * SR); skx = np.zeros(N); skx[i0:i0 + len(sk)] = sk
    car_b += propagate(skx * 1.3, xB + 200, 0.0, C['carB']['z'] - 150, lx, LY, LZ)
    door_open = (t > T['DOOR0']) & (t < T['SLAM'])
    car_b *= (1 + 0.4 * lp(door_open.astype(float), 8, 1))[:, None]   # (the idle is louder with the door open)
    place_ear(suspension(1.0), T['STOP'] - 0.02, -14, EAR['door'], 0.1)

    # ---------------- the door: the handle, the latch, it swings out; later he shuts it on the bag
    place_ear(door_latch(), T['DOOR0'] - 0.05, -22, EAR['door'], 0.12)
    place_ear(door_open_chunk(), T['DOOR0'] + 0.02, -20, EAR['door'], 0.12)
    place_ear(thump([(240, 0.04, 1.0), (520, 0.025, 0.5)], 0.25, 0.2), T['DOOR1'] - 0.12, -27, EAR['door'], 0.1)   # (the check strap)
    ch = chime(int((T['SLAM'] - T['DOOR0'] - 0.3) * SR))
    place_ear(ch, T['DOOR0'] + 0.3, -44, EAR['door'], 0.05)
    place_ear(door_slam(), T['SLAM'], -9, EAR['door'], 0.25)
    place_ear(suspension(0.6), T['SLAM'] + 0.01, -22, EAR['door'], 0.1)

    # ---------------- B gets out: the seat, his clothes, his feet on the road
    place_ear(rustle(0.7, 90, 600, 5000), T['SWING0'] - 0.05, -31, EAR['door'])
    place_ear(svf_bp(noise(int(0.25 * SR)), np.linspace(700, 520, int(0.25 * SR)), 9) * np.hanning(int(0.25 * SR)) * 2, T['UP0'] + 0.05, -33, EAR['door'])   # seat creak
    place_ear(breath(0.3, 'out'), T['UP1'] - 0.15, -33, EAR['b1'], 0.05)
    for s in C['steps']:
        g = rng.uniform(-1.5, 1.5)
        place_ear(street_step(1.0 if s['who'] == 'A' else 0.8), s['t'] - 0.01, -21 + g, s, 0.08)
    place_ear(rustle(0.4, 70), T['TURNA'] - 0.15 + 0.4, -34, EAR['throwA'])

    # ---------------- "No." ... B leans into the car, finds the bag, backs out
    place_ear(breath(0.35, 'out'), T['FED'] + 0.05, -30, EAR['b1'], 0.05)   # (unbelievable)
    place_ear(rustle(0.5, 100), T['IN0'], -31, EAR['bag'])
    place_ear(svf_bp(noise(int(0.2 * SR)), np.linspace(620, 480, int(0.2 * SR)), 9) * np.hanning(int(0.2 * SR)) * 2, T['IN1'] - 0.05, -34, EAR['bag'])
    place_ear(crinkle(0.35), T['BAG'] - 0.1, -26, EAR['bag'])
    place_ear(rustle(0.4, 90), T['OUT'], -32, EAR['bag'])
    place_ear(crinkle(0.25, 150), T['OUT'] + 0.15, -31, EAR['bag'])

    # ---------------- gummy bears: a hand in the bag, a flick, and the little bounces off A and the road
    for k, tr in enumerate(T['THROWS']):
        e = EAR['throwsB'][k]
        place_ear(crinkle(0.2, 300), tr - 0.34, -27 + rng.uniform(-1, 1), e)
        place(rip(0.17, 500, 3000, 0.5, 1.3), tr - 0.08, -33 - 20 * np.log10(e['dist'] / REF), e['pan'] * 0.8, 0.08)
        place_ear(rustle(0.25, 90), tr - 0.15, -35, e)
    for b in C['bears']:
        v = min(1.0, b['v'] / 2500)
        if b['kind'] == 'body':
            place_ear(bear_body(v), b['t'], -27 + 6 * np.log10(v + 0.05) + rng.uniform(-1.5, 1.5), b, 0.05)
        else:
            place_ear(bear_road(v), b['t'], -30 + 9 * np.log10(v + 0.03) + rng.uniform(-1.5, 1.5), b, 0.05)
    first = min(b['t'] for b in C['bears'] if b['kind'] == 'body')
    place_ear(breath(0.18, 'out'), first + 0.05, -32, EAR['a1'], 0.05)          # (A, barely bothered)
    place_ear(rustle(0.3, 60), first + 0.02, -38, EAR['a1'])

    # ---------------- the phone: he winds up, lets it go, it smacks into the windshield and slides down onto the hood
    place_ear(rustle(0.45, 110), T['TURNA'], -32, EAR['throwA'])
    place_ear(vocal(0.24, 130, 108, 'uh', voiced=0.35, breathy=0.8, rough=0.3, env=lambda u: np.minimum(1, (u / 0.35) ** 1.5) * np.clip((1 - u) / 0.5, 0, 1)),
              T['PREL'] - 0.12, -25, EAR['throwA'], 0.06)
    place(rip(0.26, 700, 4200, 0.35, 1.4), T['PREL'] - 0.04, -26, (EAR['throwA']['pan'] + EAR['hit']['pan']) * 0.4, 0.08)
    place_ear(windshield_hit(), T['HIT'], -6, EAR['hit'], 0.22)
    place_ear(suspension(0.5), T['HIT'] + 0.01, -26, EAR['hit'], 0.1)
    place_ear(phone_clack(0.6), T['HIT'] + 0.16, -24, EAR['hit'], 0.1)
    place_ear(phone_slide(0.34), T['HIT'] + 0.16, -29, EAR['hit'], 0.08)
    place_ear(phone_clack(0.9), T['HIT'] + 0.5, -23, EAR['hit'], 0.1)
    place_ear(phone_clack(0.4), T['HIT'] + 0.56, -32, EAR['hit'], 0.08)
    place_ear(breath(0.2, 'gasp'), T['HIT'] + 0.04, -23, EAR['b2'], 0.06)            # B jumps out of his skin
    place_ear(rustle(0.35, 120), T['HIT'] + 0.02, -31, EAR['b2'])
    land = T['BAGDROP'] + 0.34
    place_ear(crinkle(0.18, 400), land - 0.01, -26, EAR['b2'])
    place_ear(bear_body(1) * 0.8, land, -27, EAR['b2'])
    for k in range(5):
        place_ear(bear_road(0.3), land + 0.04 + 0.05 * k + rng.uniform(0, 0.03), -36, EAR['b2'], 0.05)
    place_ear(rustle(0.4, 80), 17.05, -33, EAR['b2'])
    place_ear(breath(0.5, 'in'), 17.15, -31, EAR['b2'], 0.05)

    # ---------------- the lines
    voice = {}; vox_parts = []
    for k in ('b1', 'a1', 'a2', 'b2'):
        v = read_wav(f'{vo_dir}/{k}.wav').mean(1)
        v = compress(hp(v, 90) / np.sqrt(np.mean(v[np.abs(v) > 0.01] ** 2)) * db(-16))
        v = limit(v[:, None], db(-16 + 10), look=0.002, release=0.03)[0][:, 0]
        voice[k] = v
        before = dry.copy()
        place(v, L[k], -4.5 + (1.0 if k == 'b2' else 0.0), EAR[k]['pan'] * 0.5, rev=0.05)
        vox_parts.append(dry - before)

    # the traffic sits back a little under the talking (and the car is ours: louder while it's the story)
    sp = np.zeros(N)
    for k, v in voice.items():
        i = int(L[k] * SR); sp[i:i + len(v)] += np.abs(v[:N - i])
    spe = lp(sp, 3, 1); spe = np.clip(spe / (spe.max() + 1e-9) * 3, 0, 1)
    kk = int(0.12 * SR); spe = np.maximum(spe, np.concatenate([spe[kk:], np.zeros(kk)]))
    dry += traffic * db(-12) * (1 - 0.35 * spe)[:, None] + car_b * db(-6) * (1 - 0.3 * spe)[:, None]
    wet += traffic * db(-12) * 0.06 + car_b * db(-6) * 0.08

    # ---------------- outside: a slap off the buildings across the street, and a short open tail
    n_ir = int(0.7 * SR); ti = tv(n_ir); irs = []
    for c in range(2):
        ir = lp(noise(n_ir), 3500) * np.exp(-ti / 0.09) * np.minimum(1, ti / 0.03) * 0.5
        for d0, a in ((0.045, 0.7), (0.083, 0.45), (0.12, 0.3), (0.19, 0.2)):
            k = int((d0 + rng.uniform(-0.004, 0.004)) * SR); ir[k] += a * rng.choice([-1, 1])
        irs.append(ir / np.sqrt(np.sum(ir ** 2)))
    rev = np.stack([fftconvolve(wet[:, c], irs[c])[:N] for c in range(2)], 1)
    fx = dry + 0.8 * rev

    # ---------------- music: from its first note, under everything, ducked under the talking
    mus = read_wav(music_path)
    on = int(np.argmax(np.abs(mus).max(1) > 0.02)); mus = mus[on:on + N]
    if mus.shape[1] == 1:
        mus = np.repeat(mus, 2, 1)
    mus = np.pad(mus, ((0, max(0, N - len(mus))), (0, 0)))
    mus = mus / np.sqrt(np.mean(mus ** 2)) * db(-32)
    hush = np.clip((t - T['HIT'] + 0.05) / 0.08, 0, 1) * np.clip((T['HIT'] + 0.9 - t) / 0.5, 0, 1)   # (a beat for the glass)
    mus *= ((1 - 0.5 * spe) * (1 - 0.5 * hush) * np.minimum(1, t / 0.2) * np.clip((DUR - t) / 0.5, 0, 1))[:, None]

    master = (fx + mus) * db(float(os.environ.get('MASTER_DB', '9.3')))
    if os.environ.get('DEBUG'):
        vox = sum(vox_parts); parts = (('traffic', traffic * db(-12)), ('carB', car_b * db(-6)), ('voice', vox), ('fx-rest', fx - vox - traffic * db(-12) - car_b * db(-6)), ('music', mus))
        for i in range(int(DUR * 2)):
            sl = slice(i * SR // 2, (i + 1) * SR // 2)
            print(f'{i / 2:5.1f}', '  '.join(f'{nm} {20 * np.log10(np.sqrt(np.mean(x[sl] ** 2)) + 1e-9):6.1f}' for nm, x in parts))
    for name, x in (('fx', fx), ('music', mus)):
        act = np.abs(x).max(1) > 1e-5
        print(f'  {name:6s} rms {20 * np.log10(np.sqrt(np.mean(x[act] ** 2)) + 1e-12):6.1f} dB  peak {20 * np.log10(np.abs(x).max() + 1e-12):6.1f} dB')
    pk = np.abs(master).max()
    master, gr = limit(master, ceiling=0.86)
    print('  limiter: most gain reduction', round(-20 * np.log10(1 - gr + 1e-12), 1), 'dB')
    over = np.maximum(np.abs(master) - 0.9, 0)
    master = np.sign(master) * (np.minimum(np.abs(master), 0.9) + 0.08 * np.tanh(over / 0.08))
    f = int(0.01 * SR); master[-f:] *= np.linspace(1, 0, f)[:, None]
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((master * 32767).astype(np.int16).tobytes())
    print('wrote', out, 'peak before limit', round(pk, 3), ' master rms', round(20 * np.log10(np.sqrt(np.mean(master ** 2))), 1), 'dB')


if __name__ == '__main__':
    main(*sys.argv[1:5])
