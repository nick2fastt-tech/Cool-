"""Soundtrack for "Hide and Seek": an outdoor bed with a few birds, sneakers on concrete (A walking, B running in a
panic, B's sneaky little shuffles round the post), the back of B's head and shoulders bumping the hollow steel post of
the STOP sign (tonk, and the plate buzzing on its bolts), hands rubbing, a head being scratched, a tongue click for the
idea, B's hands on the post, a sneaker squeak as A spins round and another as B freezes, B's sigh, the six lines, and
Kevin MacLeod's "Elevator Music" underneath (ducked under the talking, and for the punchline).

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


def tsk():
    """A tongue click (the "tsk" of a finger wag): a sharp suction pop, then a breath of air."""
    n = int(0.09 * SR); t = tv(n)
    ex = noise(n) * np.exp(-t / 0.0006)
    pop = resonator(ex, 2400, 0.0022) + 0.7 * resonator(ex, 3900, 0.0014) + 0.3 * resonator(ex, 1300, 0.003)
    air = bp(noise(n), 3500, 9000) * np.exp(-np.maximum(0, t - 0.004) / 0.018) * np.minimum(1, t / 0.004)
    return nrm(nrm(pop) + 0.18 * nrm(air))


def hand_rub(dur, rate=4.2):
    """Dry palms rubbed together: a swish on every stroke (two per cycle), skin catching a little."""
    n = int(dur * SR); t = tv(n); u = t / dur
    stroke = np.abs(np.sin(np.pi * rate * t)) ** 1.6
    s = bp(noise(n), 1400, 7000) * stroke * (1 + 0.6 * np.abs(lp(noise(n), 90)) / 0.02)
    return nrm(s * np.minimum(1, u / 0.08) * np.clip((1 - u) / 0.1, 0, 1))


def scratch(dur, rate=6.0):
    """Fingernails in short hair: quick scratchy bursts."""
    n = int(dur * SR); t = tv(n); u = t / dur
    burst = np.clip(np.sin(2 * np.pi * rate * t), 0, 1) ** 0.7
    s = (bp(noise(n), 2500, 9500) + 0.4 * grains(n, 220 * dur, dur, 3000, 9500, 0.0)) * burst
    return nrm(s * np.minimum(1, u / 0.1) * np.clip((1 - u) / 0.15, 0, 1))


def huff(force=1.0):
    """A short panicky breath out (running)."""
    return breath(0.11 + 0.04 * force, 'out')


# ------------------------------------------------------------------ feet on concrete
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


def run_step(force=1.0):
    """A running sneaker: a harder, shorter slap with the toe digging in."""
    n = int(0.22 * SR); t = tv(n)
    thump = np.sin(2 * np.pi * (70 + 90 * np.exp(-t / 0.005)) * t) * np.exp(-t / 0.018) + 0.8 * lp(noise(n), 700) * np.exp(-t / 0.007)
    slap = bp(noise(n), 900, 5000) * np.exp(-t / 0.005)
    grit = grains(n, 16 * force, 0.01, 2000, 9500)
    return nrm(nrm(thump) + 0.6 * nrm(slap) + 0.3 * nrm(grit))


def tiptoe(d=10.0):
    """A careful little shuffle: the sole sliding a short way on the concrete, then set down softly."""
    dur = 0.05 + 0.004 * min(d, 30); n = int((dur + 0.12) * SR); t = tv(n)
    s = np.zeros(n); m = int(dur * SR)
    s[:m] = scuff(dur, 900, 6500) * 0.7
    tap = np.sin(2 * np.pi * (85 + 50 * np.exp(-t / 0.006)) * t) * np.exp(-t / 0.02) + 0.4 * lp(noise(n), 800) * np.exp(-t / 0.008)
    k = int(dur * 0.85 * SR); s[k:] += 0.6 * nrm(tap)[:n - k]
    return nrm(s)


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


def rip(dur, f_lo=400, f_hi=4200, peak=0.35, q=1.2):
    """A fast swipe through the air: a band of noise sweeping up to the peak and falling away."""
    n = int(dur * SR); u = tv(n) / dur
    shape = np.where(u < peak, (u / peak) ** 1.3, ((1 - u) / (1 - peak)) ** 0.9)
    fc = f_lo * (f_hi / f_lo) ** shape
    s = svf_bp(noise(n), fc, q) + 0.4 * svf_bp(noise(n), fc * 1.9, q * 1.3)
    return nrm(s * shape ** 1.5)


# ------------------------------------------------------------------ the sign
def post_bonk():
    """His back and head knocking into a hollow galvanized sign post: a dull body thud, the tube ringing (inharmonic,
    damped by him leaning on it), and the sign plate up top buzzing against its bolts for a moment."""
    n = int(1.8 * SR); t = tv(n)
    ex = noise(n) * np.exp(-t / 0.0015)
    modes = [(395, 0.42, 1.0), (612, 0.30, 0.5), (1085, 0.24, 0.55), (1720, 0.15, 0.3), (2290, 0.11, 0.28), (3460, 0.07, 0.18)]
    ring = sum(a * resonator(ex, f * (1 + 0.004 * rng.standard_normal()), d) for f, d, a in modes)
    ring = ring * np.exp(-t / 0.5)                                  # (he's leaning on it)
    thud = np.sin(2 * np.pi * (85 + 70 * np.exp(-t / 0.008)) * t) * np.exp(-t / 0.035) + 0.7 * lp(noise(n), 500) * np.exp(-t / 0.012)
    k = int(0.11 * SR); head = np.zeros(n)                          # ...and the back of his head, a beat later
    head[k:] = 0.5 * (resonator(ex, 2050, 0.05) + resonator(ex, 3300, 0.03))[:n - k] + 0.4 * thud[:n - k]
    buzz = bp(noise(n), 700, 3200) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 38 * t))) * np.exp(-t / 0.12) * np.minimum(1, t / 0.01)
    return nrm(1.0 * nrm(thud) + 0.75 * nrm(ring) + 0.35 * nrm(head) + 0.22 * nrm(buzz))


def palm_on_post():
    """A hand taking hold of the steel post: a soft slap of skin on metal, a faint ring."""
    n = int(0.5 * SR); t = tv(n)
    ex = noise(n) * np.exp(-t / 0.001)
    slap = bp(noise(n), 600, 4000) * np.exp(-t / 0.006)
    ring = resonator(ex, 1085, 0.12) + 0.6 * resonator(ex, 2290, 0.08)
    return nrm(nrm(slap) + 0.25 * nrm(ring * np.exp(-t / 0.15)))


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

    # ---------------- outdoors: a soft bed of air and far-off traffic, a bird now and then
    t = tv(N)
    bed = np.stack([lp(noise(N), 650) * 0.5 + lp(hp(noise(N), 300), 3000) * 0.06 + lp(noise(N), 90) * 1.4 * (1 + 0.3 * np.sin(2 * np.pi * 0.08 * t + c)) for c in (0, 1.3)], 1)
    dry += bed / np.sqrt(np.mean(bed ** 2)) * db(-50)
    for t0, pan in ((1.9, -0.6), (7.4, 0.5), (12.6, -0.35), (19.6, 0.45)):
        out_b = []
        for _ in range(int(rng.integers(3, 5))):
            d = rng.uniform(0.045, 0.08); m = int(d * SR); tb = tv(m)
            f = np.linspace(rng.uniform(3600, 4700), rng.uniform(2400, 3100), m) * (1 + 0.05 * np.sin(2 * np.pi * 38 * tb))
            ph = 2 * np.pi * np.cumsum(f) / SR; env = np.sin(np.pi * tb / d) ** 2
            out_b += [np.sin(ph) * env + 0.12 * np.sin(2 * ph) * env, np.zeros(int(rng.uniform(0.04, 0.1) * SR))]
        place(nrm(np.concatenate(out_b)), t0, -47, pan, 0.4)

    # ---------------- feet: A walking, B running (puffing), the shuffles (B's very careful ones behind the post)
    nb = 0
    for s in C['steps']:
        g = rng.uniform(-1.2, 1.2)
        if s.get('shuffle'):
            sneaky = s['who'] == 'B' and T['HIDE'] - 0.05 < s['t'] < T['POP']
            if sneaky: place_ear(tiptoe(s['d']), s['t'] - 0.05, -31 + g, s, ref=500)
            else: place_ear(scuff(0.07, 800, 6000), s['t'] - 0.05, -31 + g, s, ref=500); place_ear(pave_step(0.3), s['t'], -28 + g, s, ref=500)
        elif s.get('run'):
            place_ear(run_step(1.0 if not s['last'] else 0.5), s['t'], -18 + g - (4 if s['last'] else 0), s, ref=500)
            nb += 1
            if nb % 2 == 0: place_ear(huff(), s['t'] + 0.03, -31, s, ref=500, rev=0.05)
        else:
            force = 0.35 if s['last'] else min(1.0, 0.45 + s['v'] / 480)
            place_ear(pave_step(force), s['t'], -21 + g - (4 if s['last'] else 0), s, ref=500)

    # ---------------- B: panic, the sign!, in behind it (tonk)
    place_ear(rustle(0.3, 90), 0.0, -34, EAR['panic'])
    place_ear(breath(0.16, 'gasp'), T['SPOT'] - 0.03, -26, EAR['spot'], ref=500)
    place_ear(rustle(0.25, 90), T['SPOT'], -35, EAR['spot'])
    place_ear(post_bonk(), T['HIDE'] - 0.004, -9, EAR['hide'], ref=500, rev=0.12)
    place_ear(rustle(0.2, 100), T['HIDE'] - 0.02, -33, EAR['hide'])
    place_ear(breath(0.12, 'gasp'), T['HIDE'] + 0.12, -31, EAR['hide'], ref=500)     # ...and holds his breath

    # ---------------- A: counts, uncovers, turns, rubs his hands, off he goes
    place_ear(rustle(0.45, 70), T['UNCOVER'], -35, EAR['uncover'])
    place_ear(rustle(0.4, 50), T['TURN_A'], -38, EAR['uncover'])
    place_ear(hand_rub(T['RUB1'] - T['RUB0']), T['RUB0'], -29, EAR['rub'])
    place_ear(rustle(0.3, 70), T['RUB1'], -37, EAR['rub'])
    place_ear(rustle(0.45, 60), T['ARRIVE'] - 0.22, -37, EAR['chin'])                     # hand to his chin
    place_ear(rustle(0.55, 60), T['ARC0'] - 0.1, -37, EAR['back'])                     # hands behind his back
    place_ear(rustle(0.5, 70), T['ARC1'] - 0.06, -36, EAR['scratch'])
    place_ear(scratch(T['SCR1'] - T['SCR0']), T['SCR0'], -30, EAR['scratch'])
    place_ear(rustle(0.2, 70), T['IDEA'] - 0.18, -38, EAR['idea'])
    place_ear(tsk(), T['IDEA'] - 0.03, -23, EAR['idea'], ref=500)                      # aha
    place_ear(rustle(0.5, 60), T['AWAY'] - 0.06, -36, EAR['belly'])
    place_ear(rustle(T['BEL1'] - T['BEL0'], 45, 600, 4200), T['BEL0'], -36, EAR['belly'])  # rubbing his belly
    place_ear(rustle(0.35, 80), T['SHRUG'] - 0.25, -34, EAR['shrug'])

    # ---------------- B: peeks (hands on the post), pops out
    place_ear(rustle(0.4, 60), T['PEEK'], -37, EAR['grip'])
    place_ear(palm_on_post(), T['PEEK'] + 0.3, -28, EAR['grip'], ref=500)
    place_ear(palm_on_post(), T['PEEK'] + 0.39, -30, EAR['grip'], ref=500)
    place_ear(rustle(0.35, 110), T['POP'] - 0.04, -31, EAR['pop'])
    place_ear(scuff(0.09, 900, 6500), T['POP'] + 0.05, -29, EAR['pop'], ref=500)

    # ---------------- A spins round (a pivot squeak, a whoosh of clothes); B freezes (sneakers braking)
    place_ear(rip(0.3, 280, 1900, 0.45, 1.0), T['SPIN'] - 0.02, -27, EAR['spin'], ref=500, rev=0.04)
    place_ear(squeal(0.09, 2300, 1900), T['SPIN'] + 0.06, -29, EAR['spin'], ref=500)
    place_ear(rustle(0.3, 90), T['SPIN'], -33, EAR['point'])
    place_ear(squeal(0.17, 1950, 1250), T['FREEZE'] - 0.15, -21, EAR['freeze'], ref=500)
    place_ear(scuff(0.12, 700, 6000), T['FREEZE'] - 0.13, -29, EAR['freeze'], ref=500)

    # ---------------- the end: B gives up (a big sigh, the foot comes down), A puts his hands on his hips
    place_ear(rustle(0.45, 70), T['SLUMP'] - 0.02, -34, EAR['slump'])
    place_ear(breath(0.95, 'out', voiced=0.3, f0=118), T['SLUMP'] + 0.05, -22, EAR['slump'], ref=500, rev=0.05)
    place_ear(pave_step(0.3), T['SLUMP'] + 0.28, -29, EAR['slump'], ref=500)
    place_ear(rustle(0.35, 60), T['SLUMP'] - 0.08, -38, EAR['smug'])

    # ---------------- the six lines
    voice = {}
    for k in ('a1', 'a2', 'a3', 'a4', 'b1', 'a5'):
        v = read_wav(f'{vo_dir}/{k}.wav').mean(1)
        v = compress(v / np.sqrt(np.mean(v[np.abs(v) > 0.01] ** 2)) * db(-16))
        voice[k] = v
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
    dip = np.clip((t - T['SPIN']) / 0.15, 0, 1) * np.clip((T['FOUND'] + 0.9 - t) / 0.6, 0, 1)    # a hush for "Found you."
    mus *= ((1 - 0.5 * spe) * (1 - 0.55 * dip) * np.minimum(1, t / 0.2) * np.clip((DUR - t) / 0.5, 0, 1))[:, None]

    master = (fx + mus) * db(10.3)
    import os
    if os.environ.get('STEMS'):
        for name, x in (('fx', fx), ('mus', mus)):
            with wave.open(out.replace('.wav', f'_{name}.wav'), 'wb') as w:
                w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x * db(6), -1, 1) * 32767).astype(np.int16).tobytes())
    for name, x in (('fx', fx), ('music', mus)):
        act = np.abs(x).max(1) > 1e-5
        print(f'  {name:6s} rms {20 * np.log10(np.sqrt(np.mean(x[act] ** 2)) + 1e-12):6.1f} dB  peak {20 * np.log10(np.abs(x).max() + 1e-12):6.1f} dB')
    pk = np.abs(master).max()
    master, gr = limit(master)
    print('  limiter: most gain reduction', round(-20 * np.log10(1 - gr + 1e-12), 1), 'dB')
    master = np.clip(0.98 * np.tanh(master / 0.98), -1, 1)   # (a safety net only: the limiter keeps it under 0.89)
    f = int(0.01 * SR); master[-f:] *= np.linspace(1, 0, f)[:, None]
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((master * 32767).astype(np.int16).tobytes())
    print('wrote', out, 'peak before limit', round(pk, 3), ' master rms', round(20 * np.log10(np.sqrt(np.mean(master ** 2))), 1), 'dB')


if __name__ == '__main__':
    main(*sys.argv[1:5])
