"""Soundtrack for "Weak Today": a quiet gym (air handling, a big hard room), A breathing and then straining through his
curls, B's sneakers on the rubber floor, the hex dumbbell dropped in anger (a deep thud through the floor, the steel
handle clinking in the heads, a little hop), the bench creaking as A gets up, the grab, the lift and the throw (effort,
cloth, B flailing, a big whoosh), B landing off-screen in a rack of weight plates (one of them left wobbling), A
dusting off his hands, the two lines, and Kevin MacLeod's "Elevator Music" underneath (ducked under the talking, and
dipped for the punchline).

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


# ------------------------------------------------------------------ feet on the rubber gym floor
def mat_step(force=1.0):
    """A sneaker on rubber gym flooring: a soft, deep heel thump, the sole pressing into the mat, the toe rolling down."""
    n = int(0.3 * SR); t = tv(n)
    thump = np.sin(2 * np.pi * (56 + 60 * np.exp(-t / 0.008)) * t) * np.exp(-t / 0.03) + 0.6 * lp(noise(n), 450) * np.exp(-t / 0.011)
    pat = bp(noise(n), 350, 2200) * np.exp(-t / 0.006)
    k = int(rng.uniform(0.035, 0.055) * SR); toe = np.zeros(n)
    toe[k:] = (0.6 * lp(noise(n - k), 900) + 0.12 * bp(noise(n - k), 1300, 4000)) * np.exp(-t[:n - k] / 0.012)
    s = nrm(thump) * (0.55 + 0.45 * force) + 0.32 * nrm(pat) + 0.28 * nrm(toe)
    return nrm(s)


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


def mat_scuff(dur, squeak=0.0):
    """The sole dragged over the mat: a dull rub (and sometimes the rubber grabbing with a little squeak)."""
    n = int(dur * SR); t = tv(n); u = t / dur
    rough = 1 + 1.6 * np.abs(lp(noise(n), 160)) / 0.04
    s = nrm(bp(noise(n), 400, 3800) * rough * np.minimum(1, t / 0.012) * (1 - u) ** 1.1)
    if squeak > 0:
        s = s + squeak * squeal(dur, rng.uniform(1350, 1700), rng.uniform(950, 1150))
    return nrm(s)


# ------------------------------------------------------------------ the bench and the dumbbell
def slips(dur, rate0, rate1, jit=0.2, shape=0.5):
    """Stick-slip friction: a train of little slips at `rate` per second (sliding from rate0 to rate1)."""
    n = int(dur * SR); x = np.zeros(n); tt = 0.0
    while tt < dur:
        u = tt / dur; i = int(tt * SR)
        x[i] += rng.uniform(0.4, 1.0) * np.sin(np.pi * u) ** shape
        tt += max(0.2, 1 + jit * rng.standard_normal()) / (rate0 + (rate1 - rate0) * u)
    return x


def bench_get_up():
    """Getting up off a flat bench: the vinyl unsticking with a squeak, the steel frame creaking as the weight comes
    off, and the foam of the pad breathing back out."""
    vinyl = modes(slips(0.13, 330, 470), ((880, 0.004, 1.0), (1760, 0.003, 0.55), (3050, 0.002, 0.3)))
    frame = modes(slips(0.24, 42, 30, 0.3), ((310, 0.035, 1.0), (770, 0.025, 0.7), (1630, 0.012, 0.35), (2840, 0.008, 0.2)))
    n = int(0.6 * SR); u = tv(n) / 0.6
    pad = bp(noise(n), 180, 1100) * np.minimum(1, u / 0.15) * (1 - u) ** 2
    s = np.zeros(n)
    s += 0.8 * fit(nrm(vinyl), n)
    k = int(0.05 * SR); s[k:] += 0.6 * fit(nrm(frame), n - k)
    s += 0.25 * nrm(pad)
    return nrm(s)


def dumbbell_thud(force=1.0):
    """A rubber hex dumbbell landing on rubber gym flooring: the deep boom through the floor, the dull knock of the
    rubber head, the steel handle clinking in the heads, and the bench frame next to it buzzing for a moment."""
    n = int(1.4 * SR); t = tv(n)
    boom = np.sin(2 * np.pi * (50 + 95 * np.exp(-t / 0.009)) * t) * np.exp(-t / (0.03 + 0.06 * force))
    sub = np.sin(2 * np.pi * 39 * t + 0.3) * np.exp(-t / 0.13) * np.minimum(1, t / 0.006)
    ex = noise(n) * np.exp(-t / 0.0015)
    knock = modes(ex, ((285, 0.03, 1.0), (560, 0.018, 0.8), (1150, 0.01, 0.4), (2100, 0.006, 0.2)))
    crunch = bp(noise(n), 300, 3000) * np.exp(-t / 0.005)
    ex2 = noise(n) * np.exp(-t / 0.0005)
    clink = modes(ex2, ((2150, 0.07, 1.0), (3380, 0.05, 0.75), (5020, 0.035, 0.5), (6900, 0.022, 0.3)))
    k = int(0.007 * SR); clink[k:] += 0.55 * clink[:n - k]            # (it rattles once in the heads)
    buzz = bp(noise(n), 600, 2800) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 43 * t))) * np.exp(-t / 0.08) * np.minimum(1, t / 0.008)
    s = force * (1.0 * nrm(boom) + 0.5 * nrm(sub) + 0.1 * force * nrm(buzz)) + 0.65 * nrm(knock) + 0.3 * nrm(crunch) + 0.2 * nrm(clink)
    return nrm(s)


# ------------------------------------------------------------------ the throw and the crash
def rip(dur, f_lo=400, f_hi=4200, peak=0.35, q=1.2):
    """A fast swipe through the air: a band of noise sweeping up to the peak and falling away."""
    n = int(dur * SR); u = tv(n) / dur
    shape = np.where(u < peak, (u / peak) ** 1.3, ((1 - u) / (1 - peak)) ** 0.9)
    fc = f_lo * (f_hi / f_lo) ** shape
    s = svf_bp(noise(n), fc, q) + 0.4 * svf_bp(noise(n), fc * 1.9, q * 1.3)
    return nrm(s * shape ** 1.5)


def plate_hit(size=1.0, damp=1.0):
    """A cast-iron weight plate knocked against another (or the rack): a clank and a short, inharmonic ring."""
    n = int(0.8 * SR); t = tv(n)
    ex = noise(n) * np.exp(-t / 0.0006)
    f1 = rng.uniform(300, 420) / size
    ring = modes(ex, [(f1 * m * (1 + 0.012 * rng.standard_normal()), d / damp, a) for m, d, a in
                      ((1.0, 0.16, 1.0), (1.59, 0.12, 0.8), (2.31, 0.1, 0.65), (3.14, 0.075, 0.5), (4.11, 0.055, 0.35), (5.2, 0.04, 0.25), (6.9, 0.028, 0.15))])
    clank = bp(noise(n), 1200, 7000) * np.exp(-t / 0.003)
    return nrm(nrm(ring) + 0.55 * nrm(clank))


def body_slam():
    """A body landing hard on a rubber floor: a heavy whump, the slap of arms and legs, the clothes."""
    n = int(0.8 * SR); t = tv(n)
    whump = np.sin(2 * np.pi * (52 + 70 * np.exp(-t / 0.012)) * t) * np.exp(-t / 0.09) + 0.8 * lp(noise(n), 350) * np.exp(-t / 0.03)
    slaps = np.zeros(n)
    for d in (0.0, 0.035, 0.06, 0.11):
        k = int(d * SR); m = n - k
        slaps[k:] += rng.uniform(0.5, 1) * bp(noise(m), 400, 3500) * np.exp(-t[:m] / 0.008)
    cloth = fit(rustle(0.35, 200, 700, 6000), n) * np.exp(-t / 0.15)
    return nrm(nrm(whump) + 0.5 * nrm(slaps) + 0.3 * nrm(cloth))


def rack_bong():
    """The steel frame of a plate rack taking a hit: a dull, tubular bong."""
    n = int(1.2 * SR); t = tv(n)
    ex = noise(n) * np.exp(-t / 0.001)
    ring = modes(ex, ((215, 0.25, 1.0), (590, 0.18, 0.7), (1150, 0.12, 0.5), (1900, 0.08, 0.3), (2830, 0.05, 0.2)))
    return nrm(ring + 0.4 * nrm(bp(noise(n), 300, 2500) * np.exp(-t / 0.006)))


def crash():
    """B landing off-screen in the free-weights corner: he slams into the floor and the plate rack, the rack bongs,
    plates and dumbbells come down around him and clatter about."""
    n = int(1.6 * SR); s = np.zeros(n)

    def put(x, at, g):
        k = int(at * SR)
        if k < n:
            s[k:] += g * fit(x, n - k)
    put(body_slam(), 0.0, 1.0)
    put(rack_bong(), 0.012, 0.45)
    hits = sorted(rng.exponential(0.11, 11) + 0.025)
    for i, h in enumerate(hits):
        put(plate_hit(rng.uniform(0.7, 1.6), rng.uniform(1.0, 2.2)), h, 0.55 * rng.uniform(0.5, 1) * np.exp(-h / 0.3))
    for h in (0.07, 0.14, 0.22):   # dumbbells off the rack onto the mat
        put(dumbbell_thud(0.5), h + rng.uniform(-0.02, 0.02), 0.35)
    return nrm(s)


def wobble(gap=0.1, ratio=0.8):
    """A plate left spinning down on the floor: wub-wub-wub-wbwbwb, faster and faster, then still."""
    n = int((gap / (1 - ratio) + 0.4) * SR); s = np.zeros(n); tt = 0.0; a = 1.0
    while gap > 0.011:
        m = int(0.07 * SR); t = tv(m); k = int(tt * SR)
        hit = np.sin(2 * np.pi * (85 + 40 * np.exp(-t / 0.008)) * t) * np.exp(-t / 0.025) + 0.5 * bp(noise(m), 500, 3000) * np.exp(-t / 0.004)
        s[k:k + m] += a * hit
        tt += gap; gap *= ratio; a *= 0.93
    k = int(tt * SR); m = n - k; t = tv(m)
    s[k:] += 0.9 * (np.sin(2 * np.pi * 70 * t) * np.exp(-t / 0.04) + 0.4 * bp(noise(m), 400, 2600) * np.exp(-t / 0.006))
    ring = modes(s * 0.02, ((640, 0.1, 1.0), (1020, 0.08, 0.6), (1470, 0.06, 0.4)))
    return nrm(nrm(s) + 0.25 * nrm(ring))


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


# ------------------------------------------------------------------ the mix
def main(cues_path, vo_dir, music_path, out):
    C = json.load(open(cues_path)); DUR = C['dur']; N = int(DUR * SR); L = C['lines']; T = C['T']; EAR = C['ears']
    dry = np.zeros((N, 2)); wet = np.zeros((N, 2))

    def pan_gain(pan):
        a = (np.clip(pan, -1, 1) + 1) * np.pi / 4
        return np.cos(a), np.sin(a)

    def place(s, t, g_db, pan=0.0, rev=0.12):
        i = int(round(t * SR))
        if i >= N or i + len(s) <= 0:
            return
        if i < 0:
            s, i = s[-i:], 0
        s = s[:N - i] * db(g_db)
        if np.ndim(pan) == 0:
            gl, gr = pan_gain(pan)
        else:   # a pan that moves: (from, to) across the sound
            gl, gr = pan_gain(np.linspace(pan[0], pan[1], len(s)))
        st = np.stack([s * gl, s * gr], 1)
        dry[i:i + len(s)] += st; wet[i:i + len(s)] += st * rev

    def place_ear(s, t, g_db, ear, ref=450.0, rev=0.12):   # level from the distance to the camera, pan from the picture
        d = max(120.0, ear['dist']); g = g_db - 20 * np.log10(d / ref)
        place(s if d < 900 else lp(s, 5000), t, g, ear['pan'] * 0.8, rev * (1 + d / 900))

    # ---------------- the gym: air handling and the lights, very low
    t = tv(N)
    bed = np.stack([lp(noise(N), 420) * 0.8 + lp(hp(noise(N), 250), 2600) * 0.08 + lp(noise(N), 80) * (1 + 0.25 * np.sin(2 * np.pi * 0.11 * t + c)) for c in (0, 1.7)], 1)
    bed = bed / np.sqrt(np.mean(bed ** 2)) * db(-52)
    hum = sum(a * np.sin(2 * np.pi * f * t + p) for f, a, p in ((120, 1.0, 0.0), (240, 0.4, 1.0), (360, 0.15, 2.0)))
    dry += bed + (hum * db(-68))[:, None]

    # ---------------- feet: B walking in, settling, backing off from the clank; A's two steps
    for s in C['steps']:
        g = rng.uniform(-1.2, 1.2)
        if s.get('shuffle'):
            quick = s['t'] > T['CLANK']   # (backing away from it in a hurry)
            place_ear(mat_scuff(0.08 if quick else 0.07, 0.35 if quick and s['d'] > 20 else 0.0), s['t'] - 0.05, -30 + g, s, ref=500)
            place_ear(mat_step(0.45 if quick else 0.3), s['t'], -27 + g, s, ref=500)
        elif s['who'] == 'A':
            place_ear(mat_step(0.9), s['t'], -20 + g, s, ref=500)
            place_ear(mat_scuff(0.06), s['t'] - 0.04, -33, s, ref=500)
        else:
            force = 0.35 if s['last'] else min(1.0, 0.45 + s['v'] / 480)
            place_ear(mat_step(force), s['t'], -21 + g - (3 if s['last'] else 0), s, ref=500)

    # ---------------- A curling: out at the top, in on the way down, the second rep sticks
    place_ear(breath(0.34, 'out'), 0.02, -31, EAR['strainA'], ref=500, rev=0.06)
    place_ear(rustle(0.55, 35), 0.4, -39, EAR['curl'])
    place_ear(breath(0.42, 'in'), 0.5, -35, EAR['strainA'], ref=500, rev=0.06)
    place_ear(rustle(0.8, 40), 1.0, -38, EAR['curl'])
    place_ear(vocal(0.18, 118, 104, 'uh', voiced=0.3, breathy=0.85), 1.0, -29, EAR['strainA'], ref=500, rev=0.06)   # hhuh
    place_ear(strain(T['GIVE'] - 1.55), 1.55, -31, EAR['strainA'], ref=500, rev=0.05)
    place_ear(breath(0.26, 'out'), T['GIVE'] - 0.01, -30, EAR['strainA'], ref=500, rev=0.06)   # gives up on it
    place_ear(rustle(0.3, 50), T['GIVE'], -40, EAR['curl'])

    # ---------------- B walks up, hands on hips (and later the clank makes him jump)
    place_ear(rustle(0.4, 60), T['B_STOP'] - 0.02, -38, EAR['b1'])
    place_ear(breath(0.16, 'gasp'), T['CLANK'] + 0.03, -27, EAR['flinch'], ref=500, rev=0.06)
    place_ear(rustle(0.3, 110), T['CLANK'] + 0.02, -34, EAR['flinch'])

    # ---------------- A: glares, breathes in through his nose, holds the dumbbell out... hmph... drops it
    place_ear(nose_in(0.5), T['GLARE0'] + 0.08, -26, EAR['strainA'], ref=500, rev=0.05)
    place_ear(rustle(0.4, 60), T['OUT0'], -36, EAR['curl'])
    place_ear(snort(), T['DROP'] - 0.05, -26, EAR['strainA'], ref=500, rev=0.06)
    place_ear(dumbbell_thud(1.0), T['CLANK'], -9, EAR['clank'], ref=500, rev=0.2)
    place_ear(dumbbell_thud(0.35), C['drop']['tHop'], -21, EAR['clank'], ref=500, rev=0.15)
    place_ear(dumbbell_thud(0.15), C['drop']['tHop'] + 0.055, -33, EAR['clank'], ref=500, rev=0.1)

    # ---------------- A gets up off the bench; B: "whoa"
    place_ear(bench_get_up(), T['RISE0'] + 0.04, -25, EAR['bench'], ref=500, rev=0.12)
    place_ear(rustle(0.45, 80), T['RISE0'], -34, EAR['bench'])
    place_ear(vocal(0.2, 165, 205, 'uh', voiced=0.25, breathy=0.9), T['RISE1'] - 0.08, -31, EAR['flinch'], ref=500, rev=0.06)
    place_ear(rustle(0.3, 90), T['RISE1'] - 0.1, -36, EAR['flinch'])

    # ---------------- the grab and the lift: B gasps, his feet leave the floor, A heaves him up, B flails
    place_ear(grab(), T['GRAB'] - 0.01, -18, EAR['grab'], ref=500, rev=0.1)
    place_ear(breath(0.17, 'gasp'), T['GRAB'] + 0.04, -23, EAR['gasp'], ref=500, rev=0.06)
    place_ear(squeal(0.08, 1900, 1500), T['GRAB'] + 0.07, -33, EAR['grab'], ref=500)
    place_ear(vocal(0.32, 108, 128, 'uh', voiced=0.38, breathy=0.75, rough=0.45, env=lambda u: np.minimum(1, u / 0.3) * (1 - u) ** 0.8),
              T['GRAB'] + 0.12, -23, EAR['grab'], ref=500, rev=0.08)   # hhnngh
    place_ear(rustle(T['OVER'] - T['GRAB'], 110), T['GRAB'], -33, EAR['lift'])
    k = 0
    for tw in np.arange(T['GRAB'] + 0.2, T['REL'] + 0.62, 0.25):   # arms windmilling
        e = EAR['over'] if tw < T['REL'] else EAR['fly']
        side = 0.15 if k % 2 else -0.05
        place(rip(0.17, 350, 2100, 0.5, 1.4), tw, -37 - (4 if tw > T['REL'] else 0) - 20 * np.log10(e['dist'] / 450), e['pan'] * 0.8 + side, 0.12)
        k += 1
    place_ear(breath(0.1, 'out'), T['LIFT1'] + 0.08, -31, EAR['lift'], ref=500, rev=0.06)
    place_ear(breath(0.1, 'gasp'), T['OVER'] + 0.02, -32, EAR['over'], ref=500, rev=0.06)

    # ---------------- the throw: wind up, a yell of effort, the release, B sails off to the right
    place_ear(rustle(0.3, 120), T['WIND'], -33, EAR['throw'])
    place_ear(vocal(0.36, 128, 104, 'ah', voiced=0.5, breathy=0.65, rough=0.55, env=lambda u: np.minimum(1, (u / 0.42) ** 1.5) * np.clip((1 - u) / 0.45, 0, 1)),
              T['THROW'] - 0.02, -18, EAR['throw'], ref=500, rev=0.1)   # hhrrAH
    place(rip(0.62, 170, 1500, 0.22, 0.9), T['REL'] - 0.06, -18, (EAR['throw']['pan'] * 0.8, 0.95), 0.18)
    place(rustle(0.55, 170, 900, 6500), T['REL'], -31, (EAR['fly']['pan'] * 0.8, 1.0), 0.15)
    place_ear(rustle(0.25, 90), T['FOLLOW'] + 0.05, -35, EAR['throw'])

    # ---------------- off-screen: B lands in the plate rack (far right, in the room), a plate wobbles down
    cr = crash(); k0 = L['a1'] - T['CRASH']
    cr = cr * (1 - 0.45 * np.clip((tv(len(cr)) - k0 + 0.04) / 0.06, 0, 1))   # (tucked under "Yeah.")
    place(lp(cr, 7000), T['CRASH'], -12, 0.92, 0.32)
    place(lp(cr, 7000) * 0.12, T['CRASH'] + 0.004, -12, 0.55, 0.0)   # (a little of it spills across)
    place(lp(wobble(), 6000), L['a1'] + 0.26, -24, 0.9, 0.3)

    # ---------------- A dusts off his hands, puts them on his hips, turns to us: "Yeah."
    for k, ts in enumerate(T['DUST0'] + 0.1 + np.arange(1, 4) / 9.2):
        place_ear(dust_stroke(), ts - 0.05, -27 - (2.5 if k == 2 else 0) + rng.uniform(-1, 1), EAR['dust'], ref=500, rev=0.08)
    place_ear(rustle(0.35, 70), T['DUST1'] - 0.02, -36, EAR['a1'])
    place_ear(rustle(0.4, 40), L['a1'] + 0.22, -40, EAR['a1'])

    # ---------------- the two lines
    voice = {}
    for k in ('b1', 'a1'):
        v = read_wav(f'{vo_dir}/{k}.wav').mean(1)
        v = compress(hp(v, 90) / np.sqrt(np.mean(v[np.abs(v) > 0.01] ** 2)) * db(-16))
        v = limit(v[:, None], db(-16 + 10), look=0.002, release=0.03)[0][:, 0]   # (the odd plosive or onset peak, gently)
        voice[k] = v
        place(voice[k], L[k], -4.5, EAR[k]['pan'] * 0.5, rev=0.09)

    # ---------------- a big hard room: early reflections off the walls and mirrors, then a darker tail
    n_ir = int(1.3 * SR); ti = tv(n_ir); irs = []
    for c in range(2):
        tail = lp(noise(n_ir), 4200) * np.exp(-ti / 0.12) + 0.35 * hp(noise(n_ir), 2500) * np.exp(-ti / 0.045)
        ir = tail * np.minimum(1, ti / 0.012)
        for _ in range(9):
            k = int(rng.uniform(0.006, 0.048) * SR); ir[k] += rng.uniform(0.25, 0.6) * rng.choice([-1, 1])
        irs.append(ir / np.sqrt(np.sum(ir ** 2)))
    rev = np.stack([fftconvolve(wet[:, c], irs[c])[:N] for c in range(2)], 1)
    fx = dry + 0.9 * rev

    # ---------------- music: from its first note, under everything, ducked under the talking, dipped for the punchline
    mus = read_wav(music_path)
    on = int(np.argmax(np.abs(mus).max(1) > 0.02)); mus = mus[on:on + N]
    if mus.shape[1] == 1:
        mus = np.repeat(mus, 2, 1)
    mus = np.pad(mus, ((0, max(0, N - len(mus))), (0, 0)))
    mus = mus / np.sqrt(np.mean(mus ** 2)) * db(-30)
    sp = np.zeros(N)
    for k, v in voice.items():
        i = int(L[k] * SR); sp[i:i + len(v)] += np.abs(v[:N - i])
    spe = lp(sp, 3, 1); spe = np.clip(spe / (spe.max() + 1e-9) * 3, 0, 1)
    k = int(0.12 * SR); spe = np.maximum(spe, np.concatenate([spe[k:], np.zeros(k)]))   # (ducks a moment ahead of each line)
    tense = np.clip((t - T['GIVE']) / 0.3, 0, 1) * np.clip((T['CLANK'] + 0.9 - t) / 0.6, 0, 1)   # (he glares; it drops)
    dip = np.clip((t - T['CRASH'] + 0.1) / 0.15, 0, 1)                                              # a hush for "Yeah."
    mus *= ((1 - 0.5 * spe) * (1 - 0.3 * tense) * (1 - 0.45 * dip) * np.minimum(1, t / 0.2) * np.clip((DUR - t) / 0.5, 0, 1))[:, None]

    master = (fx + mus) * db(float(os.environ.get('MASTER_DB', '10.4')))
    if os.environ.get('STEMS'):
        for name, x in (('fx', fx), ('mus', mus)):
            with wave.open(out.replace('.wav', f'_{name}.wav'), 'wb') as w:
                w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x * db(6), -1, 1) * 32767).astype(np.int16).tobytes())
    for name, x in (('fx', fx), ('music', mus)):
        act = np.abs(x).max(1) > 1e-5
        print(f'  {name:6s} rms {20 * np.log10(np.sqrt(np.mean(x[act] ** 2)) + 1e-12):6.1f} dB  peak {20 * np.log10(np.abs(x).max() + 1e-12):6.1f} dB')
    pk = np.abs(master).max()
    master, gr = limit(master, ceiling=0.86)
    print('  limiter: most gain reduction', round(-20 * np.log10(1 - gr + 1e-12), 1), 'dB')
    over = np.maximum(np.abs(master) - 0.9, 0)                # (a safety net only: the limiter keeps it under 0.86)
    master = np.sign(master) * (np.minimum(np.abs(master), 0.9) + 0.08 * np.tanh(over / 0.08))
    f = int(0.01 * SR); master[-f:] *= np.linspace(1, 0, f)[:, None]
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((master * 32767).astype(np.int16).tobytes())
    print('wrote', out, 'peak before limit', round(pk, 3), ' master rms', round(20 * np.log10(np.sqrt(np.mean(master ** 2))), 1), 'dB')


if __name__ == '__main__':
    main(*sys.argv[1:5])
