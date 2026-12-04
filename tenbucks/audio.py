"""Soundtrack for the ten bucks short: AI dialogue, foley (cloth, the pocket pats, the ten dollar bill, sneakers on a
dirt path, B's zip-off, the chase, A's skid and panting) and the background music.

usage: python3 audio.py cues.json vo_dir music.wav out.wav
"""
import json
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt, sosfilt_zi

SR, DUR = 48000, 15.0
N = int(SR * DUR)
rng = np.random.default_rng(10)
dry = np.zeros((N, 2))
wet = np.zeros((N, 2))
M = 0.00434          # metres per unit (a 415-unit stickman is 1.8 m)


def tv(n): return np.arange(n) / SR
def noise(n): return rng.standard_normal(n)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], btype='band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, btype='low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, btype='high', fs=SR, output='sos'), x)
def nrm(x): m = np.abs(x).max(); return x / m if m > 0 else x
def db(d): return 10 ** (d / 20)


def place(s, t, gain_db, pan=0.0, rev=0.1):
    """Add mono sound s at time t (s) with constant-power pan (-1 left .. 1 right)."""
    i = int(round(t * SR))
    if i >= N or i + len(s) <= 0:
        return
    if i < 0:
        s, i = s[-i:], 0
    s = s[:N - i] * db(gain_db)
    a = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    st = np.stack([s * np.cos(a), s * np.sin(a)], 1)
    dry[i:i + len(s)] += st
    wet[i:i + len(s)] += st * rev


def place_st(st, t, gain_db, rev=0.1):
    i = int(round(t * SR)); st = st[:N - i] * db(gain_db)
    dry[i:i + len(st)] += st; wet[i:i + len(st)] += st * rev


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
    """Tiny grit impacts: pebbles and grains of dirt ticking, mostly near t0 and thinning out over `spread` s."""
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


def breath(dur, kind='in', voiced=0.0):
    n = int(dur * SR); u = tv(n) / dur; x = noise(n)
    y = 0.9 * bp(x, 450, 900) + 0.6 * bp(x, 1000, 1700) + 0.35 * bp(x, 2200, 3300) + 0.06 * hp(x, 4000)
    if kind == 'in':
        env = (u ** 0.9) * (1 - np.clip((u - 0.9) / 0.1, 0, 1))
        y = 0.7 * y + 0.5 * bp(x, 1800, 4200)            # inhales are thinner, more whistly
    else:
        env = np.minimum(1, u / 0.06) * (1 - u) ** 1.4
    if voiced > 0:                                          # a hint of voice on a hard exhale ("hhah")
        f0 = 118 * (1 - 0.12 * u)
        ph = 2 * np.pi * np.cumsum(f0) / SR
        g = sum(np.sin(k * ph) / k for k in range(1, 30))
        vox = resonator(g, 720, 0.004) + 0.6 * resonator(g, 1240, 0.003) + 0.25 * resonator(g, 2600, 0.002)
        y = nrm(y) + voiced * nrm(vox) * np.exp(-u / 0.35)
    return nrm(y * env)


def pat():
    """A palm patting a jeans pocket (an empty one)."""
    n = int(0.14 * SR); t = tv(n)
    body = np.sin(2 * np.pi * (118 + 40 * np.exp(-t / 0.01)) * t) * np.exp(-t / 0.022) + 0.8 * lp(noise(n), 700) * np.exp(-t / 0.014)
    cloth = bp(noise(n), 400, 2800) * np.exp(-t / 0.012)
    crack = bp(noise(n), 2200, 7000) * np.exp(-t / 0.003)
    return nrm(nrm(body) + 0.7 * nrm(cloth) + 0.25 * nrm(crack))


def tap():
    """Fingertip prodding his own chest through a t-shirt."""
    n = int(0.1 * SR); t = tv(n)
    s = np.sin(2 * np.pi * 165 * t) * np.exp(-t / 0.014) + 0.8 * lp(noise(n), 1100) * np.exp(-t / 0.007) + 0.15 * bp(noise(n), 1500, 5000) * np.exp(-t / 0.004)
    return nrm(s)


def scratch(dur, rate=13.0):
    """Fingernails scratching his head: short gritty strokes."""
    n = int(dur * SR); out = np.zeros(n); k = 0
    while True:
        t0 = k / rate + rng.uniform(-0.006, 0.006); k += 1
        m = int(rng.uniform(0.045, 0.065) * SR); i = int(max(0, t0) * SR)
        if i + m > n:
            break
        u = np.arange(m) / m
        stroke = bp(noise(m), 2400, 9000) * np.sin(np.pi * u) ** 1.5 * (1 + 0.6 * np.sin(2 * np.pi * 180 * np.arange(m) / SR + rng.uniform(0, 6)))
        out[i:i + m] += stroke * rng.uniform(0.6, 1)
    return nrm(out * np.sin(np.pi * tv(n) / dur) ** 0.3)


# ------------------------------------------------------------------ feet on the dirt path
def step(force=1.0, run=True):
    """Sneaker landing on packed dirt with loose grit: heel thump, compressed-dirt crunch, grains ticking, toe."""
    n = int(0.32 * SR); t = tv(n)
    thump = np.sin(2 * np.pi * (58 + 75 * np.exp(-t / 0.008)) * t) * np.exp(-t / 0.026) + 0.8 * lp(noise(n), 650) * np.exp(-t / 0.01)
    crunch = bp(noise(n), 700, 4200) * np.exp(-t / 0.016) * (1 + 1.5 * np.abs(lp(noise(n), 300)) / 0.05)
    g = grains(n, 22 + 18 * force, 0.018)
    s = nrm(thump) * (0.7 + 0.3 * force) + 0.5 * nrm(crunch) + 0.4 * nrm(g)
    if run:   # the forefoot slaps down a moment after the heel
        k = int(rng.uniform(0.022, 0.034) * SR); toe = np.zeros(n); toe[k:] = (0.45 * lp(noise(n - k), 1200) + 0.25 * bp(noise(n - k), 1500, 6000)) * np.exp(-t[:n - k] / 0.01)
        s += nrm(toe) * 0.45
    return nrm(s)


def scuff(dur, lo=700, hi=6000):
    """Shoe sliding or pivoting on dirt."""
    n = int(dur * SR); t = tv(n); u = t / dur
    rough = 1 + 2.2 * np.abs(lp(noise(n), 200)) / 0.05
    s = bp(noise(n), lo, hi) * rough * np.minimum(1, t / 0.012) * (1 - u) ** 1.2
    return nrm(nrm(s) + 0.5 * nrm(grains(n, 30 * dur / 0.1, dur * 0.5)))


def skid(dur):
    """Sneakers skidding to a stop on dirt: a gritty scrape that slows down, pebbles skittering away, dust."""
    n = int(dur * SR); t = tv(n); u = t / dur
    speed = (1 - u) ** 0.8
    rough = 1 + 2.5 * np.abs(lp(noise(n), 220)) / 0.04 * (0.4 + 0.6 * speed)
    scrape = svf_bp(noise(n), 900 + 2600 * speed, 0.9) * rough
    grit = grains(n, 160, dur * 0.45, 1500, 9500)
    hiss = hp(noise(n), 3500) * np.exp(-t / (dur * 0.5))
    env = np.minimum(1, t / 0.02) * np.clip((1 - u) / 0.25, 0, 1) ** 0.8
    return nrm((nrm(scrape) + 0.55 * nrm(grit) + 0.12 * nrm(hiss)) * env)


def whoosh(dur, f_lo=500, f_hi=2200, q=1.4, peak=0.45):
    """Something swung fast through the air: band of noise sweeping up and back down."""
    n = int(dur * SR); u = tv(n) / dur
    shape = np.where(u < peak, (u / peak), (1 - u) / (1 - peak))
    fc = f_lo * (f_hi / f_lo) ** np.sin(np.pi / 2 * shape)
    s = svf_bp(noise(n), fc, q)
    return nrm(s * shape ** 1.6)


def zip_off():
    """B's take-off: sneakers ripping the dirt, the air rush as he goes, and the spray of grit and dust."""
    n = int(1.2 * SR); t = tv(n)
    push = np.sin(2 * np.pi * (48 + 60 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.06) + 0.7 * lp(noise(n), 400) * np.exp(-t / 0.03)
    fc = 300 + 2300 * np.exp(-((t - 0.07) / 0.09) ** 2) + 900 * np.exp(-t / 0.4)
    rush = svf_bp(noise(n), fc, 0.8) * (np.minimum(1, t / 0.03) * np.exp(-np.maximum(0, t - 0.06) / 0.28))
    rip = scuff(0.22, 600, 7000); rp = np.zeros(n); rp[:len(rip)] = rip
    spray = grains(n, 700, 0.22, 1400, 9500, t0=0.01)
    sand = hp(noise(n), 2500) * np.exp(-t / 0.35) * np.minimum(1, t / 0.02)
    return nrm(0.9 * nrm(push) + 1.0 * nrm(rush) + 0.6 * rp + 0.55 * nrm(spray) + 0.18 * nrm(sand))


# ------------------------------------------------------------------ the ten dollar bill
def crinkle(dur, dens=120, lo=2000, hi=10000):
    n = int(dur * SR); env = np.zeros(n)
    for _ in range(max(1, int(dens * dur))):
        i = int(rng.integers(0, n)); m = int(rng.uniform(0.002, 0.009) * SR); j = min(n, i + m)
        env[i:j] += (np.exp(-np.arange(m) / (m / 3)) * rng.uniform(0.2, 1))[:j - i]
    return nrm(bp(noise(n), lo, hi) * env)


def bill_slide(dur):
    """The folded bill drawn out of a jeans pocket: paper against denim."""
    n = int(dur * SR); u = tv(n) / dur
    fric = bp(noise(n), 1400, 7500) * (1 + 0.8 * np.abs(lp(noise(n), 60)) / 0.03) * np.sin(np.pi * u) ** 0.7
    denim = bp(noise(n), 500, 2500) * np.sin(np.pi * u) * 0.5
    return nrm(nrm(fric) + 0.5 * nrm(denim) + 0.45 * crinkle(dur, 90))


def bill_snap():
    """A bill snapped open between two hands: a sharp paper crack with a short papery ring and rattle."""
    n = int(0.25 * SR); t = tv(n); imp = np.zeros(n); imp[0] = 1; imp[int(0.016 * SR)] = 0.35
    crack = bp(noise(n), 700, 9500) * (np.exp(-t / 0.0022) + 0.35 * np.exp(-np.maximum(0, t - 0.016) / 0.002) * (t >= 0.016))
    ring = resonator(imp, 1850, 0.006) + 0.6 * resonator(imp, 3300, 0.004) + 0.3 * resonator(imp, 820, 0.008)
    tail = crinkle(0.25, 60) * np.exp(-t / 0.05)
    return nrm(nrm(crack) + 0.45 * nrm(ring) + 0.3 * tail)


def flaps(times, dur=None, soft=1.0):
    """Paper flapping: one quick 'fwip' and crinkle each time the bill changes direction."""
    end = (dur or (max(times) + 0.1)); n = int(end * SR); out = np.zeros(n)
    for t0 in times:
        m = int(0.045 * SR); i = int(t0 * SR)
        if i + m > n:
            continue
        u = np.arange(m) / m
        fwip = bp(noise(m), 500, 3000) * np.sin(np.pi * u) ** 2
        out[i:i + m] += (soft * nrm(fwip) + 0.8 * crinkle(0.045, 260)) * rng.uniform(0.6, 1)
    return nrm(out)


# ------------------------------------------------------------------ outdoors
def ambience():
    t = tv(N)
    def bed(): return lp(noise(N), 700) * 0.5 + lp(hp(noise(N), 300), 3000) * 0.08 + lp(noise(N), 80) * 1.6 * (1 + 0.3 * np.sin(2 * np.pi * 0.07 * t))
    return np.stack([nrm(bed()), nrm(bed())], 1)


def bird():
    out = []
    for _ in range(int(rng.integers(3, 6))):
        d = rng.uniform(0.045, 0.085); n = int(d * SR); t = tv(n)
        f = np.linspace(rng.uniform(3600, 4800), rng.uniform(2300, 3100), n) * (1 + 0.05 * np.sin(2 * np.pi * 38 * t))
        ph = 2 * np.pi * np.cumsum(f) / SR; env = np.sin(np.pi * t / d) ** 2
        out += [np.sin(ph) * env + 0.12 * np.sin(2 * ph) * env, np.zeros(int(rng.uniform(0.04, 0.11) * SR))]
    return nrm(np.concatenate(out))


# ------------------------------------------------------------------ mix
def main(cues_path, vo_dir, music_path, out):
    C = json.load(open(cues_path)); L = C['lines']; T = C['T']
    voice = {}
    for k in ('a1', 'b1', 'a2', 'b2'):
        v = read_wav(f'{vo_dir}/{k}.wav').mean(1)
        voice[k] = v / np.sqrt(np.mean(v[np.abs(v) > 0.01] ** 2)) * db(-16)   # same speech level for every line
    xs = lambda arr, t: float(np.interp(t, np.arange(len(arr)) / 100, arr))
    PA, PB = -0.15, 0.15

    # outdoor bed + far-off birds
    place_st(ambience(), 0, -48, rev=0)
    for t0, pan in ((2.4, -0.7), (6.1, 0.6), (11.9, -0.5), (14.3, 0.6)):
        place(bird(), t0, -46, pan, rev=0.4)

    # dialogue
    for k, g in (('a1', 0.5), ('b1', 0.0), ('a2', 0.0), ('b2', 0.5)):
        place(voice[k], L[k], g, PA if k[0] == 'a' else PB, rev=0.05)

    # ---- A calls him out
    place(rustle(0.25), 0.28, -42, PA); place(scuff(0.09), 0.3, -46, PA)
    place(rustle(0.4), 0.45, -37, PA)
    place(whoosh(0.24, 450, 1400), L['a1'] + 0.02, -38, PA); place(rustle(0.3), L['a1'], -34, PA)
    place(rustle(0.15), T['YOU'] - 0.2, -37, PA)
    place(whoosh(0.2, 600, 2600, peak=0.4), T['YOU'] - 0.03, -27, PA); place(rustle(0.22), T['YOU'] - 0.02, -31, PA)
    place(scuff(0.08), T['YOU'] + 0.02, -39, PA)
    # B: startled, looks behind him, "me?", palms up
    place(rustle(0.38), 1.62, -31, PB); place(scuff(0.08), 1.64, -36, PB); place(step(0.3, False), 1.72, -36, PB)
    place(rustle(0.3), T['WHAT'] + 0.02, -33, PB); place(scuff(0.14), T['WHAT'] + 0.06, -36, PB)
    place(rustle(0.22), T['ME'] - 0.12, -35, PB); place(tap(), T['ME'] + 0.055, -24, PB)
    place(whoosh(0.12, 500, 1400), T['ME'] + 0.0, -40, PA); place(rustle(0.14), T['ME'] + 0.0, -38, PA)   # A: "yes, you"
    place(rustle(0.32), T['DID'] - 0.02, -32, PB); place(rustle(0.2), T['DO'] - 0.02, -36, PB)

    # ---- "Uhh... I forgot." A scratches his head and shrugs; B crosses his arms, then hands on hips
    place(rustle(0.36), T['UHH'] + 0.12, -34, PA)
    place(scratch(T['FORGOT'] - T['UHH'] - 0.44), T['UHH'] + 0.42, -33, PA)
    place(rustle(0.45), T['UHH'] + 0.08, -31, PB); place(pat(), T['UHH'] + 0.44, -33, PB)
    place(rustle(0.3), T['FORGOT'] + 0.04, -31, PA); place(scuff(0.12), T['FORGOT'] + 0.08, -38, PA)
    place(rustle(0.16), T['FORGOT'] + 0.4, -41, PB)
    place(rustle(0.3), 5.88, -33, PB); place(pat(), 6.095, -30, PB + 0.05); place(pat(), 6.11, -31, PB - 0.05)
    place(rustle(0.4), 6.48, -34, PA); place(scuff(0.1), 6.62, -41, PA)

    # ---- the ten bucks
    place(rustle(0.25), T['POCKET'], -33, PB)
    place(rustle(0.16, 140, 450, 3500), T['POCKET'] + 0.2, -27, PB)              # digging in the back pocket
    place(bill_slide(0.22), T['BILL_OUT'], -23, PB); place(rustle(0.2), T['BILL_OUT'] + 0.02, -34, PB)
    place(bill_snap(), T['SNAP'] - 0.004, -10, PB)
    place(flaps([0.0, 0.07, 0.14]), T['SNAP'] + 0.05, -31, PB); place(rustle(0.2), T['SNAP'] + 0.04, -35, PB)
    place(rustle(0.18), 7.62, -41, PA)                                              # A leans in to look
    wig = [T['FORGETTING'] + (k + 0.25) / (2 * 4.6) for k in range(int((T['THIS'] - T['FORGETTING']) * 2 * 4.6))]
    place(flaps([w - T['FORGETTING'] for w in wig]), T['FORGETTING'], -30, PB)
    place(whoosh(0.18, 700, 2400, peak=0.35), T['THIS'] + 0.0, -33, PB); place(flaps([0.0, 0.06]), T['THIS'] + 0.12, -27, PB)
    wave_t = [T['THIS'] + 0.3 + (k + 0.3) / (2 * 3.1) for k in range(int((T['SPIN'] - T['THIS'] - 0.3) * 2 * 3.1))]
    for w in wave_t:
        e = min(1.0, (w - T['THIS'] - 0.3) / 0.15, (T['SPIN'] - w) / 0.15)
        place(flaps([0.0]), w, -33 + 6 * np.log10(max(e, 0.05)), PB + 0.08)

    # ---- the penny drops (no music here)
    for dt, p in ((-0.006, -0.05), (0.008, 0.05)):
        place(pat(), T['PAT1'] + dt, -13, PA + p)                                   # front pockets: pat pat
    place(rustle(0.14), T['PAT1'] + 0.05, -36, PA)
    for dt, p in ((-0.004, -0.05), (0.01, 0.05)):
        place(pat(), T['PAT2'] + dt, -14.5, PA + p)                                 # back pockets: pat pat
    place(rustle(0.2), T['LOOKDOWN'] + 0.0, -38, PA)
    place(breath(0.17, 'in'), T['REALIZE'] + 0.02, -13, PA)                         # sharp gasp
    place(rustle(0.2), T['REALIZE'] + 0.03, -31, PA)

    # ---- B whips round and is gone
    place(rustle(0.15), T['SPIN'] + 0.02, -32, PB); place(scuff(0.1), T['SPIN0'] - 0.01, -29, PB)
    place(whoosh(0.13, 600, 1800, peak=0.5), T['SPIN0'], -29, PB); place(scuff(0.13, 900, 7000), T['SPIN0'] + 0.03, -27, PB)
    place(zip_off(), T['ZIP'] - 0.005, -7, PB + 0.1, rev=0.14)
    listener = lambda t: 280.0 if t < T['LUNGE'] else max(280.0, xs(C['camX'], t))   # the camera stays with A in the chase
    r0 = 1.4
    for s in C['stepsB']:
        if s['t'] >= DUR:
            break
        r = max(r0, abs(s['x'] - listener(s['t'])) * M)
        snd = step(1.0, True)
        snd = lp(snd, float(np.clip(9000 * (r0 / r) ** 0.6, 1100, 9000)))
        place(snd, s['t'], -13 - 20 * np.log10(r / r0), float(np.clip((s['x'] - listener(s['t'])) / 2500, -0.7, 0.75)), rev=0.12 + 0.05 * min(1, r / 20))
    # the bill fluttering in his fist as he runs off
    fl = [T['ZIP'] + 0.05 + k / 16 for k in range(int(1.2 * 16))]
    for w in fl:
        r = max(r0, abs(xs(C['xB'], w) - listener(w)) * M)
        place(flaps([0.0], soft=0.5), w, -31 - 20 * np.log10(r / r0), float(np.clip((xs(C['xB'], w) - listener(w)) / 2500, -0.7, 0.75)))

    # ---- A goes after him
    place(breath(0.2, 'out', voiced=0.35), T['LUNGE'] + 0.02, -21, PA)              # effort
    place(scuff(0.14), T['LUNGE'], -24, PA)
    place(step(1.0, False), C['pushA'], -18, PA)
    nA = 0
    for s in C['stepsA']:
        vn = s['v'] / 1450
        if s['last']:
            place(scuff(0.12), s['t'], -21, PA); place(step(0.4, False), s['t'] + 0.01, -21, PA); continue
        place(step(0.5 + 0.5 * vn, True), s['t'], -15 + 3 * vn, PA * 0.4)
        nA += 1
        if nA >= 2 and s['t'] < T['BRAKE'] and nA % 2 == 0:
            place(breath(0.16, 'out', voiced=0.15), s['t'] + 0.02, -29, PA * 0.4)    # breathing hard as he runs
    for sk in C['skids']:
        if sk['len'] > 40:
            place(skid(0.42), sk['t'] - 0.01, -12, PA * 0.4, rev=0.12)

    # ---- bent over, panting; then straightens up and shakes his fist after him
    bt = np.arange(len(C['breath'])) / 100; bv = np.array(C['breath'])
    t_on, t_off = T['PANT'] - 0.2, T['FRUST'] + 0.25
    dv = np.gradient(bv)
    turns = [(bt[i], 'out' if dv[i - 1] > 0 else 'in') for i in range(1, len(bv)) if t_on <= bt[i] <= t_off and np.sign(dv[i]) != np.sign(dv[i - 1])]
    clean = []   # alternate in/out (the window's ramp can add a spurious turn); the straighten-up takes over at the end
    for ta, kind in turns:
        if ta > T['FRUST'] + 0.05:
            break
        if clean and clean[-1][1] == kind:
            clean[-1] = (ta, kind)
        else:
            clean.append((ta, kind))
    place(breath(0.17, 'out', voiced=0.3), clean[0][0] - 0.19, -17, PA)            # a big exhale as he stops
    for (ta, kind), nxt in zip(clean, clean[1:] + [(T['FRUST'] + 0.08, '')]):
        d = max(0.12, min(0.32, nxt[0] - ta))
        if kind == 'out':
            place(breath(d, 'out', voiced=0.3), ta, -13.5, PA)
        else:
            place(breath(d * 0.9, 'in'), ta + 0.01, -19, PA)
    place(rustle(0.35), T['FRUST'] + 0.02, -31, PA)
    place(breath(0.3, 'out', voiced=0.2), T['FRUST'] + 0.08, -20, PA)
    place(breath(0.22, 'in'), T['FRUST'] + 0.36, -23, PA)
    place(whoosh(0.17, 500, 1700), T['FRUST'] + 0.32, -31, PA)
    shake = rustle(DUR - T['FRUST'] - 0.42, 160) * (0.55 + 0.45 * np.sin(2 * np.pi * (52 / (2 * np.pi)) * tv(int((DUR - T['FRUST'] - 0.42) * SR))))
    place(nrm(shake), T['FRUST'] + 0.42, -29, PA)

    # ---- music: under the talking, cut dead when he pats his pockets, back in with the chase
    mu = read_wav(music_path)[int(0.46 * SR): int(40.46 * SR)]   # skip the track's half second of silence so it starts with the video
    pw = np.mean(mu ** 2, 1); sos = butter(1, 0.5, btype='low', fs=SR, output='sos')
    lev = np.sqrt(sosfilt(sos, pw, zi=sosfilt_zi(sos) * pw[:SR].mean())[0] + 1e-8)   # level out its quiet passages
    mu = mu * np.clip((db(-25) / lev) ** 0.7, db(-6), db(9))[:, None]
    mus = np.zeros((N, 2))
    cut = int((T['PAT1'] - 0.06) * SR); a = mu[:cut].copy(); f = int(0.012 * SR); a[-f:] *= np.linspace(1, 0, f)[:, None]
    mus[:cut] = a
    r_in = int((T['ZIP'] + 0.08) * SR); seg = mu[cut: cut + (N - r_in)].copy()
    seg *= np.minimum(1, np.arange(len(seg)) / (0.35 * SR))[:, None]
    mus[r_in:] = seg
    sp = np.zeros(N)
    for kk in ('a1', 'b1', 'a2', 'b2'):
        i = int(L[kk] * SR); v = voice[kk]; sp[i:i + len(v)] += np.abs(v[:N - i])
    spe = lp(sp, 3, 1); spe = np.clip(spe / (spe.max() + 1e-9) * 3, 0, 1)
    mus *= (db(-8) * (1 - 0.55 * spe))[:, None]

    n_ir = int(0.8 * SR); ti = tv(n_ir)
    irs = [lp(noise(n_ir), 6000) * np.exp(-ti / 0.12) for _ in range(2)]   # outdoors: short, sparse reflections
    irs = [ir / np.sqrt(np.sum(ir ** 2)) for ir in irs]
    rev = np.stack([fftconvolve(wet[:, c], irs[c])[:N] for c in range(2)], 1)
    master = dry + 0.5 * rev + mus
    pk = np.abs(master).max()
    master = np.tanh(master / pk * 1.6) / np.tanh(1.6) * 0.95    # soft limiter
    fade = int(0.6 * SR); master[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 1.5
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((master * 32767).astype(np.int16).tobytes())
    print('wrote', out, 'peak before limit', round(pk, 3))


if __name__ == '__main__':
    main(*sys.argv[1:5])
