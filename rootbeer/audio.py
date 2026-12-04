"""Soundtrack for the root beer short: AI dialogue, foley, the police car (doppler fly-by, brakes, impact, siren)
and the background music.

usage: python3 audio.py cues.json vo_dir music.wav out.wav
"""
import json
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt, sosfilt_zi

SR, DUR = 48000, 20.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
dry = np.zeros((N, 2))
wet = np.zeros((N, 2))
M = 0.00429          # metres per street unit (a 420-unit stickman is 1.8 m)
C_SND = 343.0


def tv(n): return np.arange(n) / SR
def noise(n): return rng.standard_normal(n)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], btype='band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, btype='low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, btype='high', fs=SR, output='sos'), x)
def nrm(x): m = np.abs(x).max(); return x / m if m > 0 else x
def db(d): return 10 ** (d / 20)


def place(s, t, gain_db, pan=0.0, rev=0.12):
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


def place_st(st, t, gain_db, rev=0.12):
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


# ------------------------------------------------------------------ people
def rustle(dur, density=70):
    """Cloth movement: sparse crackly high-mid noise."""
    n = int(dur * SR); env = np.zeros(n)
    for _ in range(int(density * dur)):
        i = int(rng.integers(0, n)); m = int(rng.uniform(0.006, 0.035) * SR); seg = np.hanning(m) * rng.uniform(0.3, 1)
        j = min(n, i + m); env[i:j] += seg[:j - i]
    u = tv(n) / dur
    return nrm(bp(noise(n), 1100, 6500) * env * np.sin(np.pi * u) ** 0.5)


def breath(dur, kind='in'):
    n = int(dur * SR); u = tv(n) / dur; x = noise(n)
    y = 0.9 * bp(x, 450, 900) + 0.6 * bp(x, 1000, 1700) + 0.35 * bp(x, 2200, 3300) + 0.06 * hp(x, 4000)
    env = (u ** 0.9) * (1 - np.clip((u - 0.9) / 0.1, 0, 1)) if kind == 'in' else np.minimum(1, u / 0.06) * (1 - u) ** 1.4
    return nrm(y * env)


def creak(dur=0.24, pitch=1.0):
    """Metal folding chair taking weight: stick-slip pulses exciting the tube resonances."""
    n = int(dur * SR); t = tv(n)
    rate = (55 + 70 * np.sin(np.pi * t / dur)) * pitch
    ph = np.cumsum(rate) / SR
    pulses = (np.diff(np.floor(ph), prepend=0) > 0) * rng.uniform(0.4, 1, n)
    out = sum(a * resonator(pulses, f * pitch, d) for f, a, d in ((780, 1, 0.02), (1690, 0.7, 0.012), (2870, 0.4, 0.008), (4350, 0.2, 0.005)))
    out += 0.15 * bp(noise(n), 2000, 6000) * pulses.cumsum() / max(1, pulses.sum())
    return nrm(out * np.sin(np.pi * t / dur) ** 0.6)


def slap():
    """Palm slapping a knee through jeans."""
    n = int(0.16 * SR); t = tv(n)
    crack = bp(noise(n), 800, 5000) * np.exp(-t / 0.006)
    body = np.sin(2 * np.pi * 135 * t) * np.exp(-t / 0.028) + 0.6 * lp(noise(n), 450) * np.exp(-t / 0.02)
    return nrm(0.75 * nrm(crack) + nrm(body))


def gulp():
    n = int(0.14 * SR); t = tv(n)
    f = 230 * np.exp(-t / 0.025) + 85
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.035) + 0.35 * lp(noise(n), 700) * np.exp(-t / 0.018)
    return nrm(s * np.minimum(1, t / 0.004))


def glugs(dur):
    """Root beer glugging in the bottle: rising-pitch bubbles."""
    n = int(dur * SR); out = np.zeros(n)
    for _ in range(int(dur * 16)):
        d = rng.uniform(0.01, 0.03); m = int(d * SR); i = int(rng.integers(0, max(1, n - m))); t = tv(m)
        f = rng.uniform(380, 1100) * (1 + 1.4 * t / d)
        out[i:i + m] += np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (d / 2.5)) * rng.uniform(0.3, 1)
    return nrm(bp(out, 250, 4500) * np.sin(np.pi * tv(n) / dur) ** 0.3)


def lips():
    n = int(0.03 * SR); t = tv(n)
    return nrm(bp(noise(n), 1500, 7000) * np.exp(-t / 0.004) + 0.4 * np.sin(2 * np.pi * 900 * t) * np.exp(-t / 0.006))


def step(kind='good'):
    """Sneaker on asphalt. 'bad' = the hurt foot: softer, with the toe dragging."""
    n = int(0.45 * SR); t = tv(n)
    heel = np.sin(2 * np.pi * (75 + 50 * np.exp(-t / 0.012)) * t) * np.exp(-t / 0.035) + 0.7 * lp(noise(n), 1000) * np.exp(-t / 0.01)
    grit = bp(noise(n), 1800, 8000) * np.exp(-t / 0.02)
    s = nrm(heel) + 0.45 * nrm(grit)
    if kind == 'bad':
        drag = bp(noise(n), 900, 6000) * np.exp(-((t - 0.17) / 0.09) ** 2) * (1 + 0.5 * np.sin(2 * np.pi * 40 * t))
        s = 0.55 * s + 0.6 * nrm(drag)
    return nrm(s)


# ------------------------------------------------------------------ the street
def moving(src, xfun, d, t0, t1, far_lp=1800, ref=None):
    """Render a source moving along the street at perpendicular distance d (m). xfun(t) gives its lateral position (m,
    +right). Uses the real propagation delay, so doppler, 1/r loudness and air absorption all come out naturally."""
    i0, i1 = int(t0 * SR), min(N, int(t1 * SR)); t = np.arange(i0, i1) / SR
    tau = t.copy()
    for _ in range(3):
        tau = t - np.hypot(xfun(tau), d) / C_SND
    x = xfun(tau); r = np.hypot(x, d); ref = ref or d
    full = np.interp(tau * SR, np.arange(len(src)), src); dull = np.interp(tau * SR, np.arange(len(src)), lp(src, far_lp))
    w = np.clip((r - d) / (5 * d), 0, 1)
    y = ((1 - w) * full + w * dull) * (ref / r)
    a = (np.clip(x / r, -1, 1) * 0.85 + 1) * np.pi / 4
    out = np.zeros((N, 2)); out[i0:i1, 0] = y * np.cos(a); out[i0:i1, 1] = y * np.sin(a)
    return out


def engine(n, f0, harm=16, rough=0.35):
    """Engine: harmonic stack on the firing frequency (f0 may be an array) with combustion roughness."""
    f0 = np.broadcast_to(f0, (n,)).astype(float)
    ph = 2 * np.pi * np.cumsum(f0 * (1 + 0.004 * lp(noise(n), 8) / 0.05)) / SR
    s = sum(np.sin(k * ph + rng.uniform(0, 6)) / k ** 0.75 for k in range(1, harm + 1))
    s *= 1 + rough * lp(noise(n), 60) / np.std(lp(noise(n), 60))
    return lp(s, 2500)


def car_source(n, f0, tyres=1.0, wind=0.4):
    tyre = bp(noise(n), 250, 2600)
    return nrm(0.75 * nrm(engine(n, f0)) + tyres * nrm(tyre) + wind * nrm(hp(noise(n), 2200)))


def screech(dur):
    """Tyres locking up: a rough, wavering squeal plus rubber scrub."""
    n = int(dur * SR); t = tv(n); u = t / dur
    f = (1250 - 180 * u) * (1 + 0.035 * np.sin(2 * np.pi * 5.5 * t) + 0.02 * lp(noise(n), 25) / 0.02)
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = np.sin(ph) + 0.45 * np.sin(2 * ph + 1) + 0.2 * np.sin(3 * ph + 2) + 0.1 * np.sin(4.03 * ph)
    am = 0.75 + 0.25 * lp(noise(n), 80) / np.std(lp(noise(n), 80))
    scrub = bp(noise(n), 1200, 7000)
    env = np.minimum(1, t / 0.025) * np.clip((1 - u) / 0.15, 0, 1) ** 0.7
    return nrm((nrm(tone * am) + 0.45 * nrm(scrub)) * env)


def impact():
    """Push bar + bumper into a person: dull body thud, hood panel bonk, plastic crack."""
    n = int(0.9 * SR); t = tv(n)
    thud = np.sin(2 * np.pi * (52 + 75 * np.exp(-t / 0.018)) * t) * np.exp(-t / 0.085)
    bonk = sum(a * np.sin(2 * np.pi * f * t + p) * np.exp(-t / d) for f, a, d, p in ((172, 1, 0.2, 0), (395, 0.6, 0.13, 1), (745, 0.35, 0.08, 2), (1310, 0.2, 0.05, 3)))
    crack = bp(noise(n), 1500, 8000) * np.exp(-t / 0.011)
    smack = lp(noise(n), 1600) * np.exp(-t / 0.018)
    return nrm(1.2 * nrm(thud) + 0.45 * nrm(bonk) + 0.35 * nrm(crack) + 0.7 * nrm(smack))


def body_fall():
    n = int(0.7 * SR); t = tv(n)
    thump = np.sin(2 * np.pi * (44 + 45 * np.exp(-t / 0.03)) * t) * np.exp(-t / 0.11)
    smack = bp(noise(n), 350, 3000) * np.exp(-t / 0.022)
    scrape = bp(noise(n), 1500, 8000) * np.exp(-((t - 0.16) / 0.12) ** 2) * 0.45
    return nrm(nrm(thump) + 0.6 * nrm(smack) + scrape)


def sack_and_coins():
    n = int(0.8 * SR); t = tv(n)
    thud = np.sin(2 * np.pi * (70 + 40 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.06) + 0.5 * lp(noise(n), 900) * np.exp(-t / 0.03)
    coins = np.zeros(n)
    for _ in range(26):
        i = int(rng.uniform(0, 0.32) ** 1.6 * SR); m = int(0.18 * SR); tt = tv(m); j = min(n, i + m)
        ping = sum(np.sin(2 * np.pi * f * tt + rng.uniform(0, 6)) * np.exp(-tt / rng.uniform(0.02, 0.07)) for f in rng.uniform(2800, 8500, 3))
        coins[i:j] += ping[:j - i] * rng.uniform(0.2, 1)
    return nrm(nrm(thud) + 0.4 * nrm(coins))


def paper(dur):
    return nrm(rustle(dur, 30) * 0.6 + 0.4 * bp(noise(int(dur * SR)), 3000, 9000) * np.sin(np.pi * tv(int(dur * SR)) / dur) * 0.2)


def siren(dur):
    """US police siren: two 'whoop' chirps then the fast yelp. Harsh speaker tone through a horn, with street slapback."""
    n = int(dur * SR); t = tv(n); f = np.empty(n)
    def seg(a, b): return (t >= a) & (t < b)
    def ramp(a, b): return np.clip((t - a) / (b - a), 0, 1)
    f[:] = 760 + 820 * np.abs(((t - 1.0) * 7.0) % 2 - 1) ** 0.85   # yelp, ~3.5 sweeps a second
    for s0 in (0.0, 0.48):
        m = seg(s0, s0 + 0.48)
        f[m] = (520 + 930 * np.sin(np.pi / 2 * ramp(s0, s0 + 0.3)) - 600 * ramp(s0 + 0.3, s0 + 0.48) ** 1.5)[m]
    m = seg(0.96, 1.0); f[m] = 760
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = sum(np.sin(k * ph) / k for k in (1, 3, 5, 7, 9, 11)) + 0.12 * np.sin(2 * ph)
    s = np.tanh(2.2 * bp(s, 500, 5500))
    out = s.copy()
    for d, g in ((0.043, 0.32), (0.105, 0.2), (0.21, 0.1)):   # reflections off the street
        k = int(d * SR); out[k:] += g * lp(s[:-k], 3500)
    return nrm(out * np.minimum(1, t / 0.02))


def ambience():
    t = tv(N)
    def bed(): return lp(noise(N), 800) * 0.5 + lp(hp(noise(N), 300), 3500) * 0.1 + lp(noise(N), 85) * 1.6 * (1 + 0.25 * np.sin(2 * np.pi * 0.06 * t))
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
    C = json.load(open(cues_path)); L = C['lines']; car = C['car']
    voice = {k: nrm(read_wav(f'{vo_dir}/{k}.wav').mean(1)) for k in ('a1', 'laugh', 'a2', 'b1', 'b2', 'a3', 'rob_agh', 'rob_ugh', 'rob_oof')}
    insert = [(a, b) for (a, k), (b, _) in zip(C['cuts'], C['cuts'][1:] + [[DUR, '']]) if k == 'st']   # street cut-ins: close perspective

    # outdoor bed + a couple of far-off birds
    place_st(ambience(), 0, -47, rev=0)
    for t0, pan in ((1.9, -0.7), (6.8, 0.6), (12.9, -0.5), (18.6, 0.7)):
        place(bird(), t0, -45, pan, rev=0.4)

    # dialogue: A on the left, B on the right
    PAN = {'a': -0.22, 'b': 0.22}
    for k in ('a1', 'laugh', 'a2', 'b1', 'b2', 'a3'):
        place(voice[k], L[k], {'laugh': -4.5, 'b1': -2.0}.get(k, -4.0), PAN['a' if k == 'laugh' else k[0]], rev=0.05)

    # body movement on the chairs
    for t0, who in C['creaks']:
        place(creak(rng.uniform(0.18, 0.3), rng.uniform(0.9, 1.15)), t0, -29, PAN[who.lower()] * 1.4, rev=0.08)
        place(rustle(0.3), t0 + 0.02, -36, PAN[who.lower()] * 1.4, rev=0.04)
    for s in C['slaps']:
        place(slap(), s, -13, -0.3, rev=0.1)
    for who, wins in C['sips'].items():
        p = PAN[who.lower()] * 1.4
        for k, (a, b) in enumerate(wins):
            place(rustle(0.3), a, -37, p, rev=0.04)
            place(lips(), a + 0.29, -33, p, rev=0.05)
            end = min(b - 0.3, DUR)
            if end - a - 0.33 > 0.2:
                place(glugs(end - a - 0.33), a + 0.33, -37, p, rev=0.05)
            g = a + 0.45
            while g < end - 0.1:
                place(gulp(), g, -27, p, rev=0.05); g += rng.uniform(0.38, 0.48)
        if who == 'B':
            place(breath(0.5, 'out'), wins[0][1] - 0.22, -31, p, rev=0.06)   # "ahh"

    # ---- first pass: police car flies by behind them, left to right
    T_CAR, v1, d1 = C['T_CAR'], 34.0, 7.0   # passes close enough to swallow B's "Oh well-"
    n_src = int((DUR + 1) * SR)
    src1 = car_source(n_src, 118 * np.ones(n_src), tyres=1.1, wind=0.5)
    pass1 = moving(src1, lambda tt: v1 * (tt - T_CAR), d1, T_CAR - 2.6, T_CAR + 3.5)
    tt = tv(N); env = np.clip((tt - (T_CAR - 2.4)) / 1.0, 0, 1) * np.clip((T_CAR + 3.4 - tt) / 1.2, 0, 1)
    pass1 *= env[:, None]
    place_st(pass1 / np.abs(pass1).max(), 0, -4.5, rev=0.12)
    from_whoosh = bp(noise(int(0.5 * SR)), 300, 3000) * np.hanning(int(0.5 * SR)) ** 2
    place(nrm(from_whoosh), T_CAR - 0.25, -16, 0.1, rev=0.15)
    place(rustle(0.4), T_CAR - 0.1, -33, 0, rev=0.04)

    # ---- the robber limping (far away in the wide shots, close in the cut-ins)
    def close(t): return any(a <= t < b for a, b in insert)
    bad_n = 0
    for s in C['steps']:
        t0 = s['t']
        if t0 < C['cuts'][6][0] - 0.8:
            continue
        g = -15 if close(t0) else -38
        place(step(s['foot']) if close(t0) else lp(step(s['foot']), 3000), t0, g + (0 if s['foot'] == 'good' else -2), 0.0 if close(t0) else -0.4, rev=0.1)
        if s['foot'] == 'bad' and close(t0):
            bad_n += 1
            if bad_n % 2 == 1 and t0 < C['T_SEE'] - 0.25:
                place(voice['rob_agh' if bad_n % 4 == 1 else 'rob_ugh'], t0 + 0.04, -13, 0.0, rev=0.08)
            place(breath(0.22, 'out'), t0 + 0.32, -27, 0.0, rev=0.06)
    place(breath(0.2, 'in'), C['T_SEE'], -15, 0.0, rev=0.08)   # gasp when he sees the car

    # ---- second pass: car comes back from the right, brakes too late
    TB, TS, XB, VC2, A = C['T_BRAKE'], C['T_STOP'], car['XB'], car['VC2'], car['CAR_A']
    def car_x(t):   # car centre along the street (units), from the render
        t = np.asarray(t, float); u = np.clip(t - TB, 0, TS - TB)
        return np.where(t < TB, XB + VC2 * (TB - t), XB - (VC2 * u - 0.5 * A * u * u))
    lis = car['X_HIT']
    def xm(t): return (car_x(t) - 566 - lis) * M   # the push bar end, relative to the listener (m)
    t_on = car['T_ENTER2'] + 0.6
    f2 = np.full(n_src, 92.0); ts = np.arange(n_src) / SR
    f2 = np.where(ts > TB, 92 - 52 * np.clip((ts - TB) / (TS - TB), 0, 1), f2)   # revs drop under braking, then idle
    src2 = car_source(n_src, f2, tyres=1.0, wind=0.15)
    tyre_gain = np.clip(1 - (ts - TB) / (TS - TB), 0, 1)
    idle = nrm(engine(n_src, 38.0 + 0 * ts, harm=10, rough=0.5))
    src2 = np.where(ts < TS, src2 * (0.35 + 0.65 * tyre_gain), 0) + np.where(ts >= TS - 0.1, 0.22 * idle, 0)
    pass2 = moving(src2, xm, 7.0, t_on, DUR)
    tt = tv(N); pass2 *= np.clip((tt - t_on) / 1.0, 0, 1)[:, None]
    far = tt >= C['T_BACK']
    pass2[far] = sosfilt(butter(1, 1500, btype='low', fs=SR, output='sos'), pass2, axis=0)[far] * db(-9)   # cut back to the guys: car is now far away
    place_st(pass2 / np.abs(pass2[:int(C['T_HIT'] * SR)]).max(), 0, -9, rev=0.12)
    place(screech(TS - TB + 0.06), TB, -8, 0.25, rev=0.2)
    place(impact(), C['T_HIT'], -1.5, 0.15, rev=0.2)
    place(voice['rob_oof'], C['T_HIT'] + 0.015, -6, 0.1, rev=0.12)
    place(sack_and_coins(), C['T_BAGLAND'], -15, -0.15, rev=0.15)
    place(body_fall(), C['T_LAND'], -6, -0.3, rev=0.15)
    place(paper(2.2), C['T_HIT'] + 0.1, -36, 0.0, rev=0.1)
    place(lp(voice['rob_ugh'], 2500), 18.75, -33, -0.45, rev=0.25)   # faint groan from the street at the end

    # ---- siren: close in the cut-in, distant once we are back on the guys
    sir = siren(DUR - C['T_SIREN'] + 0.1)
    st = np.zeros(N); i = int(C['T_SIREN'] * SR); st[i:i + len(sir)] = sir[:N - i]
    k = int(C['T_BACK'] * SR); x = int(0.03 * SR)
    g = np.ones(N) * db(-6.5); g[k:] = db(-15.5); g[k - x:k + x] = np.linspace(db(-6.5), db(-15.5), 2 * x)
    st = np.where(np.arange(N) < k, st, lp(st, 3500)) * g
    a1, a2 = (0.12 + 1) * np.pi / 4, (-0.25 + 1) * np.pi / 4
    pan = np.where(np.arange(N) < k, a1, a2)
    s2 = np.stack([st * np.cos(pan), st * np.sin(pan)], 1)
    dry[:] += s2; wet[:] += s2 * 0.2

    # ---- music: under the conversation, cut dead at the hit, back in when they look at each other
    mu = read_wav(music_path)[int(0.46 * SR): int(40.46 * SR)]   # skip the track's half second of silence so it starts with the video
    pw = np.mean(mu ** 2, 1); sos = butter(1, 0.5, btype='low', fs=SR, output='sos')
    lev = np.sqrt(sosfilt(sos, pw, zi=sosfilt_zi(sos) * pw[:SR].mean())[0] + 1e-8)   # level out its quiet passages
    mu = mu * np.clip((db(-25) / lev) ** 0.7, db(-6), db(9))[:, None]
    mus = np.zeros((N, 2))
    cut = int(C['T_HIT'] * SR); a = mu[:cut].copy(); f = int(0.01 * SR); a[-f:] *= np.linspace(1, 0, f)[:, None]
    mus[:cut] = a
    r0 = int(18.35 * SR); seg = mu[cut: cut + (N - r0)].copy(); seg *= np.minimum(1, np.arange(len(seg)) / (0.9 * SR))[:, None]
    mus[r0:] = seg
    # duck under the dialogue
    sp = np.zeros(N)
    for kk in ('a1', 'laugh', 'a2', 'b1', 'b2', 'a3'):
        i = int(L[kk] * SR); v = voice[kk]; sp[i:i + len(v)] += np.abs(v[:N - i])
    spe = lp(sp, 3, 1); spe = np.clip(spe / (spe.max() + 1e-9) * 3, 0, 1)
    mus *= (db(-11) * (1 - 0.5 * spe))[:, None]

    n_ir = int(0.8 * SR); ti = tv(n_ir)
    irs = [lp(noise(n_ir), 6000) * np.exp(-ti / 0.12) for _ in range(2)]   # outdoors: short, sparse reflections
    irs = [ir / np.sqrt(np.sum(ir ** 2)) for ir in irs]
    rev = np.stack([fftconvolve(wet[:, c], irs[c])[:N] for c in range(2)], 1)
    master = dry + 0.5 * rev + mus
    pk = np.abs(master).max()
    master = np.tanh(master / pk * 1.6) / np.tanh(1.6) * 0.95    # soft limiter
    fade = int(0.5 * SR); master[-fade:] *= np.linspace(1, 0, fade)[:, None]
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((master * 32767).astype(np.int16).tobytes())
    print('wrote', out, 'peak before limit', round(pk, 3))


if __name__ == '__main__':
    main(*sys.argv[1:5])
