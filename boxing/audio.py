"""Soundtrack for the boxing test: sneakers on a hard floor (light bounce taps, steps, squeaks on the pivots), each punch
cutting the air with a sleeve snap and a sharp exhale through the teeth, the slowed-down shot he rolls under, the fist
taps, and the background music (muffled through the slow motion).

usage: python3 audio.py cues.json music.wav out.wav
"""
import json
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
    f = 2 * np.sin(np.pi * np.clip(fc, 30, SR / 6) / SR); qq = 1 / q
    y = np.empty_like(x); lo = band = 0.0
    for i in range(len(x)):
        hi = x[i] - lo - qq * band
        band += f[i] * hi
        lo += f[i] * band
        y[i] = band
    return y


# ------------------------------------------------------------------ the body
def whoosh(dur, f_lo, f_hi, q=1.4, peak=0.6, sharp=1.6):
    """Air cut by an arm: band-passed noise whose centre rides up with the speed, peaking at full speed."""
    n = int(dur * SR); u = tv(n) / dur
    shape = np.where(u < peak, (u / peak) ** 1.3, ((1 - u) / (1 - peak)) ** 0.8)
    fc = f_lo * (f_hi / f_lo) ** shape
    body = svf_bp(noise(n), fc, q) + 0.35 * svf_bp(noise(n), fc * 2.1, q * 1.3)
    return nrm(body * shape ** sharp)


def cloth_snap(bright=1.0):
    """The sleeve snapping tight as the arm locks out."""
    n = int(0.14 * SR); t = tv(n)
    s = bp(noise(n), 350, 3800 * bright) * np.exp(-t / 0.011) + 0.6 * bp(noise(n), 120, 700) * np.exp(-t / 0.028)
    k = int(0.004 * SR); s[k:] += 0.4 * bp(noise(n - k), 1500, 6000) * np.exp(-t[:n - k] / 0.006)   # the fabric rebounding
    return nrm(s)


def tss(dur=0.17, tone=1.0):
    """A boxer's sharp exhale through the teeth on the punch."""
    n = int(dur * SR); t = tv(n); u = t / dur
    x = noise(n)
    s = 0.9 * bp(x, 3000 * tone, 9500) + 0.35 * bp(x, 1300 * tone, 3000) + 0.18 * bp(x, 450, 1100)
    env = np.minimum(1, t / 0.007) * np.exp(-t / (0.055 * dur / 0.17)) * (1 - u) ** 0.6
    return nrm(s * env)


def breath(dur, kind='in'):
    n = int(dur * SR); u = tv(n) / dur; x = noise(n)
    y = 0.9 * bp(x, 450, 900) + 0.6 * bp(x, 1000, 1700) + 0.35 * bp(x, 2200, 3300) + 0.06 * hp(x, 4000)
    if kind == 'in':
        env = (u ** 0.9) * (1 - np.clip((u - 0.85) / 0.15, 0, 1)); y = 0.6 * y + 0.5 * bp(x, 1800, 4200)
    else:
        env = np.minimum(1, u / 0.06) * (1 - u) ** 1.4
    return nrm(y * env)


def rustle(dur, density=80, lo=1100, hi=6500):
    n = int(dur * SR); env = np.zeros(n)
    for _ in range(max(1, int(density * dur))):
        i = int(rng.integers(0, n)); m = int(rng.uniform(0.006, 0.03) * SR); seg = np.hanning(m) * rng.uniform(0.3, 1)
        j = min(n, i + m); env[i:j] += seg[:j - i]
    u = tv(n) / dur
    return nrm(bp(noise(n), lo, hi) * env * np.sin(np.pi * u) ** 0.5)


# ------------------------------------------------------------------ sneakers on a hard floor
def sneaker_step(force=1.0):
    """Rubber sole landing on a hard sports floor: a soft thump, the floor answering, a little rubber grip."""
    n = int(0.28 * SR); t = tv(n)
    thump = np.sin(2 * np.pi * (68 + 55 * np.exp(-t / 0.006)) * t) * np.exp(-t / 0.026) + 0.6 * lp(noise(n), 450) * np.exp(-t / 0.01)
    ex = lp(noise(n), 2500) * np.exp(-t / 0.004)
    floor = resonator(ex, 210, 0.022) + 0.6 * resonator(ex, 390, 0.014) + 0.3 * resonator(ex, 780, 0.008)
    grip = bp(noise(n), 900, 3800) * np.exp(-t / 0.007)
    s = nrm(thump) * (0.55 + 0.45 * force) + 0.45 * nrm(floor) + 0.28 * nrm(grip)
    return nrm(s)


def squeak(dur=0.12, f0=1250.0, wob=0.12):
    """Sneaker squeak: rubber stick-slip on the floor, a bright wobbling tone with a gritty edge."""
    n = int(dur * SR); u = tv(n) / dur
    f = f0 * (1 + wob * np.sin(np.pi * u) - 0.05 * u + 0.025 * lp(noise(n), 40) / 0.02)
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = sum(np.sin(k * ph) * (0.9 ** k) / k ** 0.6 for k in range(1, 9))
    tone = resonator(tone, 2400, 0.002) + 0.6 * resonator(tone, 3700, 0.0015) + 0.25 * tone
    grit = bp(noise(n), 2000, 7000) * (0.4 + np.abs(lp(noise(n), 300)) / 0.04)
    env = np.minimum(1, u / 0.12) * np.minimum(1, (1 - u) / 0.25) * (0.75 + 0.25 * np.sin(2 * np.pi * 34 * u * dur))
    return nrm((nrm(tone) + 0.22 * nrm(grit)) * env)


def scuff(dur, lo=700, hi=5000):
    n = int(dur * SR); t = tv(n); u = t / dur
    rough = 1 + 1.6 * np.abs(lp(noise(n), 160)) / 0.05
    return nrm(bp(noise(n), lo, hi) * rough * np.minimum(1, t / 0.012) * (1 - u) ** 1.3)


def fist_tap():
    """Two bare fists knocking together: a dull knuckle knock."""
    n = int(0.12 * SR); t = tv(n)
    ex = lp(noise(n), 3000) * np.exp(-t / 0.0025)
    s = resonator(ex, 330, 0.012) + 0.7 * resonator(ex, 620, 0.008) + 0.35 * resonator(ex, 1500, 0.004)
    s = nrm(s) + 0.35 * nrm(bp(noise(n), 1500, 6000) * np.exp(-t / 0.003))
    return nrm(s)


# ------------------------------------------------------------------ the slow motion
def slow_pass(dur):
    """The shot going over his head, slowed right down: a deep tearing whoosh with a flutter of air."""
    n = int(dur * SR); u = tv(n) / dur; x = noise(n)
    pk = 0.45; shape = np.where(u < pk, (u / pk) ** 1.6, ((1 - u) / (1 - pk)) ** 1.1)
    fc = 120 * (1100 / 120) ** shape
    s = svf_bp(x, fc, 1.1) + 0.5 * svf_bp(noise(n), fc * 2.6, 1.6) * shape
    flutter = 1 + 0.35 * np.sin(2 * np.pi * (9 + 14 * shape) * tv(n))
    rumble = lp(noise(n), 90) / 0.02 * 0.15 + np.sin(2 * np.pi * 46 * tv(n)) * 0.6
    return nrm(nrm(s * flutter) * shape ** 1.2 + 0.35 * nrm(rumble) * shape ** 2)


def time_drop(dur):
    """The world slowing down: a low swell that sinks in pitch."""
    n = int(dur * SR); u = tv(n) / dur
    f = 95 * (0.45 ** u); ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) + 0.3 * np.sin(2 * ph) + 0.5 * lp(noise(n), 260) / 0.03
    return nrm(s * np.minimum(1, u / 0.05) * (1 - u) ** 1.5)


def time_rise(dur):
    """... and snapping back to speed: a short rising rush."""
    n = int(dur * SR); u = tv(n) / dur
    fc = 300 * (4000 / 300) ** (u ** 1.5)
    return nrm(svf_bp(noise(n), fc, 1.3) * u ** 2.2 * np.minimum(1, (1 - u) / 0.08))


def main(cues_path, music_path, out):
    C = json.load(open(cues_path)); DUR = C['dur']; N = int(DUR * SR)
    dry = np.zeros((N, 2)); send = np.zeros((N, 2))

    def place(s, t, g_db, pan=0.0, rev=0.12):
        i = int(round(t * SR))
        if i >= N: return
        if i < 0: s = s[-i:]; i = 0
        s = s[:N - i]; g = db(g_db); l, r = np.sqrt(0.5 * (1 - pan)), np.sqrt(0.5 * (1 + pan))
        dry[i:i + len(s), 0] += s * g * l; dry[i:i + len(s), 1] += s * g * r
        send[i:i + len(s), 0] += s * g * l * rev; send[i:i + len(s), 1] += s * g * r * rev

    # ---------------- punches
    spec = {'jab': (700, 3800, 1.6, -13, 0.25, 1.1), 'cross': (600, 3400, 1.5, -10.5, 0.15, 1.0), 'hook': (430, 2600, 1.3, -10.5, -0.1, 0.9)}
    for p in C['punches']:
        lo, hi, q, g, pan, tone = spec[p['kind']]
        t0 = p['start'] - 0.02; dur = p['ext'] - t0 + 0.09
        place(whoosh(dur, lo, hi, q, peak=(p['ext'] - t0) / dur), t0, g, pan, 0.1)
        place(cloth_snap(1.0 if p['kind'] != 'hook' else 0.8), p['ext'] - 0.012, g - 4, pan, 0.12)
        place(tss(0.17 + 0.03 * (p['kind'] == 'hook'), tone), p['start'] + 0.02, -18 + (1 if p['kind'] == 'cross' else 0), 0.0, 0.15)
        place(rustle(p['home'] - p['start'] + 0.05, 90), p['start'] - 0.01, -27, pan, 0.08)
        place(whoosh(p['home'] - p['back'] + 0.03, 400, 1400, 1.2, 0.4, 2.0), p['back'], g - 13, pan, 0.08)   # pulling it back

    # ---------------- feet
    for b in C['bounces']:
        place(lp(sneaker_step(0.15), 1800), b, -35 + rng.uniform(-1.5, 1.5), 0.0, 0.06)
    for st in C['steps']:
        pan = -0.08 if st['foot'] == 'L' else 0.08
        if st['pivot']:
            place(squeak(0.09, rng.uniform(1150, 1450), 0.1), st['lift'] + 0.01, -27, pan, 0.1)
            place(scuff(0.09, 900, 5000), st['lift'], -31, pan, 0.06)
        else:
            place(sneaker_step(st['force']), st['t'], -21 + 7 * st['force'], pan, 0.1)
            if st['drag']: place(scuff(st['t'] - st['lift'], 700, 4500), st['lift'], -29, pan, 0.06)
            if st['force'] >= 0.8: place(scuff(0.12, 600, 4000), st['t'] + 0.01, -30, pan, 0.08)   # dust kicked off the floor

    # ---------------- the dodge
    d, sl = C['dodge'], C['slow']
    place(whoosh(0.2, 260, 1200, 1.2, 0.5), d['slip'] - 0.02, -21, 0.0, 0.1)
    place(rustle(0.25, 90), d['slip'], -27, 0.0, 0.08)
    place(whoosh(d['up'] - d['duck'], 140, 700, 1.0, 0.45, 1.4), d['duck'], -19, 0.0, 0.15)           # rolling under, slowed
    place(rustle(d['up'] - d['duck'], 50, 700, 4000), d['duck'], -30, 0.0, 0.1)
    s0, s1 = C['streak']; dur = (s1 - s0) * 1.35
    sp = slow_pass(dur)
    pan_env = np.linspace(0.65, -0.65, len(sp))                                                          # passing across
    g = db(-9); i = int(s0 * SR) - int(0.12 * SR); m = min(len(sp), N - i)
    dry[i:i + m, 0] += sp[:m] * g * np.sqrt(0.5 * (1 - pan_env[:m])); dry[i:i + m, 1] += sp[:m] * g * np.sqrt(0.5 * (1 + pan_env[:m]))
    send[i:i + m] += np.stack([sp[:m], sp[:m]], 1) * g * 0.25
    place(time_drop(0.9), sl[0] - 0.03, -15, 0.0, 0.2)
    place(time_rise(sl[3] - sl[2] + 0.05), sl[2], -22, 0.0, 0.1)
    place(squeak(0.13, 1350, 0.15), C['steps'][5]['lift'] - 0.01, -20, 0.05, 0.12)                    # push-off to step out
    place(breath(0.35, 'in'), d['rise'] - 0.3, -30, 0.0, 0.1)

    # ---------------- fists, breaths
    for t in C['taps']:
        place(fist_tap(), t, -16 + rng.uniform(-1, 1), 0.0, 0.12)
    place(breath(0.3, 'in'), C['punches'][0]['start'] - 0.32, -32, 0.0, 0.1)
    place(breath(0.45, 'out'), C['taps'][1] + 0.18, -33, 0.0, 0.1)

    # ---------------- room: a small hard room, faint tone
    n_ir = int(0.7 * SR); ti = tv(n_ir); irs = []
    for c in range(2):
        ir = lp(noise(n_ir), 6500) * np.exp(-ti * 6.9 / 0.45)
        for _ in range(8):
            k = int(rng.uniform(0.003, 0.025) * SR); ir[k] += rng.uniform(0.3, 0.7) * rng.choice([-1, 1])
        irs.append(ir / np.sqrt(np.sum(ir ** 2)))
    rev = np.stack([fftconvolve(send[:, c], irs[c])[:N] for c in range(2)], 1)
    tone = np.stack([lp(noise(N), 300) + 0.2 * bp(noise(N), 300, 2000), lp(noise(N), 300) + 0.2 * bp(noise(N), 300, 2000)], 1)
    fx = dry + 0.5 * rev + tone / np.sqrt(np.mean(tone ** 2)) * db(-58)

    # ---------------- music underneath, muffled and dipped through the slow motion
    mus = read_wav(music_path)
    on = int(np.argmax(np.abs(mus).max(1) > 0.02)); mus = mus[on:on + N]                                # skip the silent lead-in
    if mus.shape[1] == 1: mus = np.repeat(mus, 2, 1)
    mus = np.pad(mus, ((0, max(0, N - len(mus))), (0, 0)))
    mus = mus / np.sqrt(np.mean(mus ** 2)) * db(-29)
    t = tv(N)
    slow_w = np.clip(np.minimum((t - sl[0]) / (sl[1] - sl[0]), (sl[3] - t) / (sl[3] - sl[2])), 0, 1)
    slow_w = slow_w * slow_w * (3 - 2 * slow_w)
    muff = lp(mus, 420, 4)
    mus = (mus * (1 - slow_w)[:, None] + muff * slow_w[:, None] * 1.4) * (1 - 0.35 * slow_w)[:, None]
    mus *= np.minimum(1, t / 0.25)[:, None] * np.clip((DUR - t) / 0.35, 0, 1)[:, None]

    master = (fx + mus) * db(8)
    for name, x in (('fx', fx), ('music', mus)):
        act = np.abs(x).max(1) > 1e-5
        print(f'  {name:6s} rms {20 * np.log10(np.sqrt(np.mean(x[act] ** 2)) + 1e-12):6.1f} dB  peak {20 * np.log10(np.abs(x).max() + 1e-12):6.1f} dB')
    pk = np.abs(master).max()
    master = np.tanh(master * 1.25) / np.tanh(1.25) * 0.95
    f = int(0.01 * SR); master[-f:] *= np.linspace(1, 0, f)[:, None]
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((master * 32767).astype(np.int16).tobytes())
    print('wrote', out, 'peak before limit', round(pk, 3))


if __name__ == '__main__':
    main(*sys.argv[1:4])
