"""Soundtrack for the game night animation: AI dialogue, the party (walla, laughs, the music coming out of the
speaker), the GTA audio coming out of the TV (full range on the gameplay shot), controller clicks, footsteps on the
floor, the lighter, the gas can, the kick, the plug, and the knife on the steel in the dark.

usage: python3 audio.py cues.json vo_dir music.wav game_audio.wav out.wav
"""
import glob
import json
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt, sosfilt_zi

SR = 48000
rng = np.random.default_rng(24)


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


def imp(n, at=0):
    x = np.zeros(n); x[at] = 1; return x


def svf_bp(x, fc, q):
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
    n = int(dur * SR); env = np.zeros(n)
    for _ in range(max(1, int(density * dur))):
        i = int(rng.integers(0, n)); m = int(rng.uniform(0.006, 0.035) * SR); seg = np.hanning(m) * rng.uniform(0.3, 1)
        j = min(n, i + m); env[i:j] += seg[:j - i]
    u = tv(n) / dur
    return nrm(bp(noise(n), lo, hi) * env * np.sin(np.pi * u) ** 0.5)


def breath(dur, kind='in', voiced=0.0, f0=118):
    n = int(dur * SR); u = tv(n) / dur; x = noise(n)
    y = 0.9 * bp(x, 450, 900) + 0.6 * bp(x, 1000, 1700) + 0.35 * bp(x, 2200, 3300) + 0.06 * hp(x, 4000)
    if kind == 'in':
        env = (u ** 0.9) * (1 - np.clip((u - 0.9) / 0.1, 0, 1)); y = 0.7 * y + 0.5 * bp(x, 1800, 4200)
    else:
        env = np.minimum(1, u / 0.06) * (1 - u) ** 1.4
    if voiced > 0:
        ff = f0 * (1 - 0.12 * u); ph = 2 * np.pi * np.cumsum(ff) / SR
        g = sum(np.sin(k * ph) / k for k in range(1, 30))
        vox = resonator(g, 720, 0.004) + 0.6 * resonator(g, 1240, 0.003) + 0.25 * resonator(g, 2600, 0.002)
        y = nrm(y) + voiced * nrm(vox) * np.exp(-u / 0.35)
    return nrm(y * env)


def whoosh(dur, f_lo=500, f_hi=2200, q=1.4, peak=0.45):
    n = int(dur * SR); u = tv(n) / dur
    shape = np.where(u < peak, (u / peak), (1 - u) / (1 - peak))
    fc = f_lo * (f_hi / f_lo) ** np.sin(np.pi / 2 * shape)
    return nrm(svf_bp(noise(n), fc, q) * shape ** 1.6)


def wood_step(force=1.0, kind='flat'):
    """A shoe on a wooden floor: heel thump, the boards answering, a click (crisp for her flats, soft for sneakers)."""
    n = int(0.3 * SR); t = tv(n)
    thump = np.sin(2 * np.pi * (72 + 60 * np.exp(-t / 0.006)) * t) * np.exp(-t / 0.028) + 0.7 * lp(noise(n), 500) * np.exp(-t / 0.011)
    ex = lp(noise(n), 2500) * np.exp(-t / 0.004)
    boards = resonator(ex, 185, 0.03) + 0.7 * resonator(ex, 330, 0.02) + 0.45 * resonator(ex, 610, 0.012) + 0.25 * resonator(ex, 1150, 0.007)
    if kind == 'flat':
        click = bp(noise(n), 1800, 8000) * np.exp(-t / 0.0028); cl = 0.75
    else:   # sneakers: a rubbery squeak-thud, no click
        click = bp(noise(n), 900, 3500) * np.exp(-t / 0.006); cl = 0.25
    s = nrm(thump) * (0.6 + 0.4 * force) + 0.55 * nrm(boards) + cl * nrm(click)
    k = int(rng.uniform(0.03, 0.06) * SR); toe = np.zeros(n)
    toe[k:] = (0.5 * lp(noise(n - k), 1500) + 0.3 * bp(noise(n - k), 1500, 6000)) * np.exp(-t[:n - k] / 0.008)
    s += 0.35 * nrm(toe)
    return nrm(s)


def scuff(dur, lo=800, hi=5500):
    n = int(dur * SR); t = tv(n); u = t / dur
    rough = 1 + 1.6 * np.abs(lp(noise(n), 180)) / 0.05
    return nrm(bp(noise(n), lo, hi) * rough * np.minimum(1, t / 0.015) * (1 - u) ** 1.3)


def creak(dur, f0=90, res=820):
    """A chair creaking: stick-slip pulses through a woody resonance."""
    n = int(dur * SR); u = tv(n) / dur
    f = f0 * (1 + 0.35 * np.sin(np.pi * u) + 0.08 * lp(noise(n), 6) / 0.02)
    ph = np.cumsum(f) / SR; pulses = (np.diff(np.floor(ph), prepend=0) > 0).astype(float) * (0.5 + 0.5 * rng.random(n))
    s = resonator(pulses, res, 0.006) + 0.6 * resonator(pulses, res * 1.73, 0.004) + 0.3 * resonator(pulses, res * 0.52, 0.01)
    return nrm(s * np.sin(np.pi * u) ** 0.7)


# ------------------------------------------------------------------ the controller
def click(soft=1.0):
    n = int(0.03 * SR); t = tv(n)
    s = bp(noise(n), 2500, 9500) * np.exp(-t / 0.0012) + 0.6 * resonator(imp(n), 3300, 0.003) + 0.35 * resonator(imp(n), 5600, 0.002) \
        + 0.5 * lp(noise(n), 1600) * np.exp(-t / 0.003)
    return nrm(s) * soft


def stick(dur):
    n = int(dur * SR); u = tv(n) / dur
    return nrm(bp(noise(n), 500, 2600) * np.sin(np.pi * u) ** 1.5 * (1 + 0.8 * np.abs(lp(noise(n), 90)) / 0.03))


def trigger():
    n = int(0.05 * SR); t = tv(n)
    s = lp(noise(n), 2500) * np.exp(-t / 0.004) + 0.7 * resonator(imp(n), 1700, 0.006) + 0.3 * bp(noise(n), 3000, 8000) * np.exp(-t / 0.002)
    return nrm(s)


# ------------------------------------------------------------------ lighter, gas can, kick, plug
def flint():
    """A plastic lighter: thumb on the flint wheel, sparks, the gas catching."""
    n = int(0.4 * SR); t = tv(n)
    wheel = bp(noise(n), 1500, 9000) * (1 + 2 * np.abs(lp(noise(n), 400)) / 0.04) * (t < 0.055) * np.minimum(1, t / 0.004)
    sparks = np.zeros(n)
    for _ in range(14):
        i = int(rng.uniform(0.02, 0.09) * SR); m = int(0.0015 * SR); sparks[i:i + m] += noise(m) * rng.uniform(0.3, 1)
    sparks = hp(sparks, 3000)
    catch = lp(noise(n), 2200) * np.exp(-np.maximum(0, t - 0.07) / 0.09) * (t > 0.06) * np.minimum(1, (t - 0.06).clip(0) / 0.01)
    whump = lp(noise(n), 260) * np.exp(-np.maximum(0, t - 0.07) / 0.05) * (t > 0.065)
    return nrm(0.8 * nrm(wheel) + 0.5 * nrm(sparks) + 0.55 * nrm(catch) + 0.5 * nrm(whump))


def flame(dur):
    n = int(dur * SR); t = tv(n)
    fl = 1 + 0.3 * lp(noise(n), 8) / 0.03
    return nrm(bp(noise(n), 250, 2600) * fl * np.minimum(1, t / 0.05))


def slosh(dur, amt=1.0):
    """Gasoline sloshing in the can: a wash plus bubbles."""
    n = int(dur * SR); t = tv(n); u = t / dur
    wash = bp(noise(n), 250, 1600) * (np.sin(np.pi * u) ** 1.2) * (1 + 0.8 * lp(noise(n), 12) / 0.03).clip(0)
    bub = np.zeros(n)
    for _ in range(int(16 * amt * dur / 0.4)):
        i = int(rng.uniform(0, 0.85) * n); m = int(rng.uniform(0.015, 0.04) * SR)
        if i + m >= n:
            continue
        tt = tv(m); f = rng.uniform(320, 900) * (1 + 1.4 * tt / tt[-1])
        bub[i:i + m] += np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / (m / SR / 3)) * rng.uniform(0.3, 1)
    return nrm(0.6 * nrm(wash) + nrm(bub))


def can_hit(v=1000.0):
    """The metal jerry can hitting the floor: hollow clank, thud, slosh."""
    n = int(0.6 * SR); t = tv(n); e = imp(n)
    k = min(1.0, v / 1200)
    ring = resonator(e, 395, 0.12) + 0.8 * resonator(e, 880, 0.085) + 0.6 * resonator(e, 1470, 0.06) + 0.35 * resonator(e, 2380, 0.04) + 0.2 * resonator(e, 3600, 0.025)
    thud = np.sin(2 * np.pi * (85 + 50 * np.exp(-t / 0.01)) * t) * np.exp(-t / 0.04) + lp(noise(n), 700) * np.exp(-t / 0.015)
    sl = np.zeros(n); s2 = slosh(0.45, 1.4); sl[int(0.01 * SR):int(0.01 * SR) + len(s2)] = s2
    return nrm((0.5 + 0.5 * k) * nrm(ring) + 0.9 * nrm(thud) + 0.45 * sl)


def clack(bright=1.0):
    """A small plastic thing (the lighter, the plug) hitting the floor."""
    n = int(0.08 * SR); t = tv(n); e = imp(n)
    s = resonator(e, 2700 * bright, 0.008) + 0.6 * resonator(e, 4300 * bright, 0.005) + 0.5 * bp(noise(n), 2000, 9000) * np.exp(-t / 0.0015) \
        + 0.4 * lp(noise(n), 900) * np.exp(-t / 0.004)
    return nrm(s)


def kick_hit():
    """Her shoe smacking his hands (and the can in them)."""
    n = int(0.35 * SR); t = tv(n); e = imp(n)
    slap = bp(noise(n), 900, 6000) * np.exp(-t / 0.004)
    thwack = lp(noise(n), 1200) * np.exp(-t / 0.018) + np.sin(2 * np.pi * (105 + 60 * np.exp(-t / 0.008)) * t) * np.exp(-t / 0.035)
    bonk = resonator(e, 360, 0.07) + 0.7 * resonator(e, 820, 0.05) + 0.4 * resonator(e, 1390, 0.03)
    return nrm(0.7 * nrm(slap) + nrm(thwack) + 0.55 * nrm(bonk))


def plug_pull():
    n = int(0.25 * SR); t = tv(n); e = imp(n, int(0.035 * SR))
    scrape = bp(noise(n), 1200, 7000) * (t < 0.04) * np.minimum(1, t / 0.005)
    tock = resonator(e, 950, 0.012) + 0.5 * resonator(e, 2100, 0.006)
    ping = resonator(e, 3900, 0.03) + 0.4 * resonator(e, 6100, 0.02)
    return nrm(0.6 * nrm(scrape) + nrm(tock) + 0.35 * nrm(ping))


def tv_off():
    """The TV losing power: a little electrical pop and the speakers' thump."""
    n = int(0.2 * SR); t = tv(n)
    pop = hp(np.exp(-t / 0.0008), 300) + 0.4 * bp(noise(n), 3000, 12000) * np.exp(-t / 0.0015)
    thump = np.sin(2 * np.pi * 60 * t) * np.exp(-t / 0.025)
    return nrm(nrm(pop) + 0.5 * nrm(thump))


# ------------------------------------------------------------------ the knife
def shing(dur=0.26):
    """Steel on a honing steel: a bright, ringing scrape that slides up, then the blade rings off the tip."""
    n = int((dur + 0.7) * SR); t = tv(n); u = np.clip(t / dur, 0, 1)
    env = np.sin(np.pi * u) ** 0.6 * (t < dur) * (0.6 + 0.4 * u)
    x = noise(n) * env * (1 + 1.2 * np.abs(lp(noise(n), 700)) / 0.05)
    sweep = 1 + 0.18 * u
    sc = 0
    for f, d, g in ((2900, 0.012, 0.6), (4300, 0.01, 0.8), (5900, 0.008, 1.0), (7700, 0.006, 0.8), (9800, 0.005, 0.5)):
        sc = sc + g * svf_bp(x, f * sweep, 18)
    tail_x = np.zeros(n); tail_x[int(dur * SR)] = 1
    ting = resonator(tail_x, 4820, 0.35) + 0.7 * resonator(tail_x, 7260, 0.28) + 0.45 * resonator(tail_x, 9150, 0.22) + 0.3 * resonator(tail_x, 3100, 0.4)
    return nrm(nrm(sc) + 0.5 * nrm(ting) + 0.25 * nrm(bp(x, 6000, 14000)))


# ------------------------------------------------------------------ mix
def main(cues_path, vo_dir, music_path, game_path, out):
    C = json.load(open(cues_path)); L = C['lines']; T = C['T']; DUR = C['dur']
    N = int(SR * DUR)
    shots = C['shots']
    T_END = DUR - 0.08                                   # cut off mid-word

    def shot_at(t):
        s = shots[0]
        for x in shots:
            if t >= x['t0']:
                s = x
        return s

    def cam_db_pan(p, t, ref=380.0, lo=-22.0, hi=4.0):
        s = shot_at(t)
        if s['cam'] is None:
            return (-9.0 if s['kind'] == 'game' else -120.0), 0.0
        cam, tgt = np.array(s['cam'], float), np.array(s['tgt'], float)
        rel = np.array(p, float) - cam; d = np.linalg.norm(rel)
        fwd = (tgt - cam) / np.linalg.norm(tgt - cam); right = np.array([fwd[2], 0, -fwd[0]]); right /= np.linalg.norm(right)
        pan = float(np.clip(np.dot(rel / d, right), -1, 1)) * 0.75
        return float(np.clip(-20 * np.log10(max(d, 120) / ref), lo, hi)), pan

    layers = {}

    def layer(name):
        if name not in layers:
            layers[name] = [np.zeros((N, 2)), np.zeros((N, 2))]   # dry, reverb send
        return layers[name]

    def place(name, s, t, gain_db, pan=0.0, rev=0.12, end=None):
        dry, wet = layer(name)
        i = int(round(t * SR))
        if i >= N or i + len(s) <= 0:
            return
        if i < 0:
            s, i = s[-i:], 0
        lim = N - i if end is None else max(0, int(end * SR) - i)
        s = s[:lim] * db(gain_db)
        if s.ndim == 1:
            a = (np.clip(pan, -1, 1) + 1) * np.pi / 4
            s = np.stack([s * np.cos(a), s * np.sin(a)], 1)
        dry[i:i + len(s)] += s; wet[i:i + len(s)] += s * rev

    def place_at(name, s, t, p, gain_db, rev=0.12, ref=380.0, dull=True):
        g, pan = cam_db_pan(p, t, ref)
        if g < -60:
            return
        if dull and g < -4:   # far away: a little duller
            s = lp(s, float(np.clip(16000 * db(g + 4) ** 0.8, 2500, 16000)))
        place(name, s, t, gain_db + g, pan, rev + 0.04 * max(0, -g) / 10)

    # where everybody is
    G_POS = [C['gPos'][0], 260, C['gPos'][1] + 40]
    lp_ = C['lPos']

    def l_pos(t):
        k = 'A' if t < T['WALK_IN'] + 1.5 else 'B' if t < T['WALK_OFF'] + 1.5 else 'C' if t < T['RUN'] + 0.5 else 'D'
        return [lp_[k][0], 300, lp_[k][1]]

    def d_pos(t):
        if t < T['SULK'] + 1.5:
            return [C['dPos'][0], 300, C['dPos'][1]]
        return [C['d1'][0], 220, C['d1'][1]]

    # ---------------- dialogue
    voice = {}
    for k in L:
        v = read_wav(f'{vo_dir}/{k}.wav').mean(1)
        voice[k] = v / np.sqrt(np.mean(v[np.abs(v) > 0.01] ** 2)) * db(-16)
    for k in L:
        who = k[0]
        p = G_POS if who == 'g' else l_pos(L[k]) if who == 'l' else d_pos(L[k])
        if k == 'g2':
            place('dlg', voice[k], L[k], 1.0, 0.0, rev=0.1, end=T_END)
            continue
        g, pan = cam_db_pan(p, L[k] + 0.2)
        g = float(np.clip(g, -7, 2)) * 0.6                 # dialogue stays up front, only a hint of distance
        gain = {'dg': -3.0, 'd': 0.0, 'l': 0.0, 'g': 0.5}['dg' if k.startswith('dg') else who] + (3.0 if k in ('d1', 'd2') else 0.0)
        place('dlg', voice[k], L[k], gain + g, pan * 0.6, rev=0.07)
    sp = np.zeros(N)
    for k in L:
        i = int(L[k] * SR); v = voice[k]; sp[i:i + len(v)] += np.abs(v[:N - i])
    spe = lp(sp, 3, 1); spe = np.clip(spe / (np.percentile(spe[spe > 1e-4], 90) + 1e-9), 0, 1)

    # ---------------- the party: walla bed and laughs
    wfiles = sorted(glob.glob(f'{vo_dir}/walla/w*.wav')); lfiles = sorted(glob.glob(f'{vo_dir}/walla/laugh*.wav'))
    phrases = [read_wav(f).mean(1) for f in wfiles]; laughs = [read_wav(f).mean(1) for f in lfiles]
    bed = np.zeros((N, 2))
    t_on = T['KNIFE']
    for j in range(95):
        ph = phrases[j % len(phrases)]
        rate = rng.uniform(0.93, 1.08)
        ph = resample_poly(ph, 100, int(round(100 * rate)))
        ph = ph / (np.sqrt(np.mean(ph[np.abs(ph) > 0.01] ** 2)) + 1e-9)
        t0 = rng.uniform(-1.0, t_on); pan = rng.uniform(-0.85, 0.85); g = db(rng.uniform(-9, -2))
        i = int(max(0, t0) * SR); s = ph[int(max(0, -t0) * SR):][:max(0, N - i)] * g
        a = (pan + 1) * np.pi / 4; bed[i:i + len(s)] += np.stack([s * np.cos(a), s * np.sin(a)], 1)
    for t0 in (2.6, 6.4, 9.0, 13.1, 15.9, 19.0, 25.2, 29.4, 32.2):
        lg = laughs[int(rng.integers(0, len(laughs)))]; lg = lg / (np.sqrt(np.mean(lg[np.abs(lg) > 0.01] ** 2)) + 1e-9)
        i = int(t0 * SR); s = lg[:max(0, N - i)] * db(rng.uniform(-5, -1)); pan = rng.uniform(-0.7, 0.7); a = (pan + 1) * np.pi / 4
        bed[i:i + len(s)] += np.stack([s * np.cos(a), s * np.sin(a)], 1)
    bed = lp(hp(bed, 160), 5200)                                 # across the room, through the music
    PARTY = [-60, 300, -700]

    # per-shot level of a fixed source, smoothed across the cuts
    def shot_env(p, ref, lo, hi, game_db):
        env = np.zeros(N); pan = np.zeros(N)
        for s in shots:
            i0, i1 = int(s['t0'] * SR), min(N, int(s['t1'] * SR) + 1)
            if s['kind'] == 'game':
                g, pn = game_db, 0.0
            elif s['kind'] == 'knife':
                g, pn = -140.0, 0.0
            else:
                g, pn = cam_db_pan(p, (s['t0'] + s['t1']) / 2, ref, lo, hi)
            env[i0:i1] = db(g); pan[i0:i1] = pn
        k = int(0.012 * SR); ker = np.hanning(2 * k + 1); ker /= ker.sum()
        env = np.convolve(env, ker, mode='same'); pan = np.convolve(pan, ker, mode='same')
        return env, pan

    def pan_stereo(x, pan):
        a = (np.clip(pan, -1, 1) + 1) * np.pi / 4
        m = x.mean(1) if x.ndim == 2 else x
        side = (x[:, 0] - x[:, 1]) / 2 if x.ndim == 2 else 0
        return np.stack([m * np.cos(a) * 1.41 + side * 0.6, m * np.sin(a) * 1.41 - side * 0.6], 1)

    env, pan = shot_env(PARTY, 520, -10, 3, -11)
    party = bed * db(-22) * env[:, None] * (1 - 0.65 * spe)[:, None]
    party = 0.6 * party + 0.4 * pan_stereo(party, pan * 0.5)
    pd, pw = layer('party'); pd += party; pw += party * 0.45

    # ---------------- the music, out of the speaker in the corner
    mu = read_wav(music_path)[int(0.46 * SR):]
    pwr = np.mean(mu ** 2, 1); sos = butter(1, 0.5, btype='low', fs=SR, output='sos')
    lev = np.sqrt(sosfilt(sos, pwr, zi=sosfilt_zi(sos) * pwr[:SR].mean())[0] + 1e-8)
    mu = mu * np.clip((db(-25) / lev) ** 0.7, db(-6), db(9))[:, None]
    mu = mu[:N] if len(mu) >= N else np.concatenate([mu, np.zeros((N - len(mu), 2))])
    mu = np.tanh(bp(mu, 75, 12500) * 1.6) / 1.6                    # a party speaker, pushed a bit
    env, pan = shot_env(C['speaker'], 700, -8, 3, -10)
    music = mu * db(3) * env[:, None] * (1 - 0.5 * spe)[:, None]
    music = 0.55 * music + 0.45 * pan_stereo(music, pan * 0.6)
    md, mw = layer('music'); md += music; mw += music * 0.55

    # ---------------- the game, out of the TV (and full range on the gameplay shot)
    ga = read_wav(game_path)
    ga = ga / (np.sqrt(np.mean(ga ** 2)) + 1e-9)
    gp = np.mean(ga ** 2, 1); sos2 = butter(1, 0.6, btype='low', fs=SR, output='sos')
    glev = np.sqrt(sosfilt(sos2, gp, zi=sosfilt_zi(sos2) * gp[:SR].mean())[0] + 1e-8)
    ga_room = ga * np.clip(1 / glev, db(-4), db(8))[:, None] ** 0.8          # someone sets the TV volume once; quiet scenes still read
    ga = ga * np.clip(1 / glev, db(-6), db(14))[:, None]                      # full screen: levelled
    gi = np.zeros((N, 2)); n_g = min(len(ga), int(T['YANK'] * SR)); gi[:n_g] = ga[:n_g]
    f = int(0.003 * SR); gi[n_g - f:n_g] *= np.linspace(1, 0, f)[:, None]          # dead the instant the plug comes out
    gr = np.zeros((N, 2)); gr[:n_g] = ga_room[:n_g]; gr[n_g - f:n_g] *= np.linspace(1, 0, f)[:, None]
    room_tv = bp(gr.mean(1), 150, 8500); room_tv = room_tv + 0.35 * resonator(room_tv, 240, 0.01) + 0.2 * resonator(room_tv, 1900, 0.004)
    room_tv = room_tv / (np.sqrt(np.mean(room_tv[:n_g] ** 2)) + 1e-9)
    room_tv = np.tanh(room_tv * 0.5) / 0.5                                          # small TV speakers: no big peaks
    env, pan = shot_env(C['tv'], 520, -12, 2, -140)
    tvr = room_tv[:, None] * env[:, None] * db(-29) * (1 - 0.45 * spe)[:, None]
    tvr = pan_stereo(np.repeat(tvr, 2, 1), pan)
    td, tw = layer('tv'); td += tvr; tw += tvr * 0.35
    gsh = [s for s in shots if s['kind'] == 'game']
    full_env = np.zeros(N)
    for s in gsh:
        full_env[int(s['t0'] * SR):int(s['t1'] * SR)] = 1
    k = int(0.008 * SR); ker = np.hanning(2 * k + 1); ker /= ker.sum(); full_env = np.convolve(full_env, ker, mode='same')
    gd, _ = layer('game'); gd += np.tanh(gi * 0.45) / 0.45 * db(-20) * full_env[:, None]

    # ---------------- the gamer: controller clicks while he plays, the chair, the freeze
    def push_at(t):
        pts = [(0, 0), (1.6, 0), (2.1, 1), (3.6, 1), (4.3, 0.3), (8.6, 0.3), (9.2, 1), (15.4, 0.6), (19.5, 0.6), (20.4, 1), (28.6, 1), (29.4, 0.7), (30.3, 1.15)]
        xs, ys = zip(*pts); return float(np.interp(t, xs, ys))
    t = 0.15
    while t < T['YANK']:
        pu = push_at(t); rate = 3.0 + 6.5 * pu
        r = rng.random()
        if r < 0.62:
            place_at('G', click(rng.uniform(0.6, 1)), t, G_POS, -20, rev=0.05, ref=300)
            if rng.random() < 0.7:
                place_at('G', click(0.45), t + rng.uniform(0.05, 0.13), G_POS, -26, rev=0.05, ref=300)
        elif r < 0.85:
            place_at('G', stick(rng.uniform(0.08, 0.22)), t, G_POS, -30, rev=0.04, ref=300)
        else:
            place_at('G', trigger(), t, G_POS, -24, rev=0.05, ref=300)
        if pu > 0.8 and rng.random() < 0.25:   # mashing
            for kk in range(int(rng.integers(2, 5))):
                place_at('G', click(rng.uniform(0.6, 1)), t + 0.06 * (kk + 1), G_POS, -21, rev=0.05, ref=300)
        t += rng.exponential(1 / rate)
    for t0 in (2.0, 9.1, 20.3, 30.2):
        place_at('G', creak(0.35, 80, 760), t0, G_POS, -33, rev=0.1, ref=300)
        place_at('G', rustle(0.3), t0, G_POS, -38, ref=300)
    place_at('G', rustle(0.6, 50), 32.55, G_POS, -34, ref=300)               # the controller sinks into his lap
    place_at('G', creak(0.5, 70, 700), 32.75, G_POS, -32, rev=0.1, ref=300)  # and he turns, slowly
    place_at('G', rustle(0.2), T['YANK'] + 0.02, G_POS, -36, ref=300)

    # ---------------- the lady
    for key, kind, force in (('stepsL1', 'walk', 0.7), ('stepsL2', 'walk', 0.65), ('stepsL3', 'run', 1.0)):
        for s in C[key]:
            p = [s['x'], 0, s['z']]
            snd = wood_step(force * (0.6 + 0.4 * min(1, s['v'] / 400)), 'flat')
            place_at('L', snd, s['t'], p, -21 if kind == 'walk' else -16, rev=0.12)
            if kind == 'run':
                place_at('L', rustle(0.18, 120), s['t'] - 0.05, p, -32)
    place_at('L', rustle(0.3), 7.62, l_pos(7.7), -33)                                  # hand on her hip
    place_at('L', whoosh(0.22, 400, 1300), L['l1'] + 0.02, l_pos(L['l1']), -36); place_at('L', rustle(0.3), L['l1'], l_pos(L['l1']), -33)
    place_at('L', rustle(0.25), C['lines']['l1'] + 1.2, l_pos(9.0), -36)
    place_at('L', rustle(0.4), L['l2'] - 0.25, l_pos(L['l2']), -31)                     # arms crossed
    place_at('L', rustle(0.3), L['l3'] + 0.05, l_pos(L['l3']), -33)
    place_at('L', whoosh(0.3, 300, 1100, q=1.0), T['WALK_OFF'] - 0.32, l_pos(T['WALK_OFF']), -36)   # turns on her heel (hair swish)
    place_at('L', rustle(0.35), T['WALK_OFF'] - 0.3, l_pos(T['WALK_OFF']), -32)
    kp = [C['kickTgt'][0], 120, C['kickTgt'][2]]
    place_at('L', whoosh(0.2, 450, 2400, peak=0.75), T['KICK'] - 0.17, kp, -18)       # the leg
    place_at('L', rustle(0.25, 120), T['KICK'] - 0.2, kp, -30)
    place_at('L', wood_step(0.9, 'flat'), T['KICK'] + 0.62, [lp_['D'][0], 0, lp_['D'][1]], -20)   # foot back down
    place_at('L', rustle(0.3), T['KICK'] + 0.72, l_pos(23), -33)
    place_at('L', whoosh(0.22, 450, 1500), T['LEAVE'] - 0.18, l_pos(T['LEAVE']), -33); place_at('L', rustle(0.3), T['LEAVE'] - 0.2, l_pos(T['LEAVE']), -32)

    # ---------------- the drunk guy: lighter, can, kick, sulk, plug
    dp = d_pos(20)
    place_at('D', rustle(0.3), L['dg1'], dp, -36)
    place_at('D', rustle(0.2), T['FLICK'] - 0.25, dp, -35)
    place_at('D', flint(), T['FLICK'] - 0.07, dp, -14, rev=0.08)
    place_at('D', flame(T['KICK'] - T['FLICK']), T['FLICK'], dp, -42, rev=0.05)
    place_at('D', rustle(0.3), L['d1'] - 0.03, dp, -32)
    place_at('D', rustle(0.3), L['d2'] - 0.1, dp, -32); place_at('D', slosh(0.55), L['d2'] - 0.02, dp, -24)
    place_at('D', slosh(0.5, 0.6), L['d2'] + 0.6, dp, -30)
    place_at('D', slosh(0.45, 0.7), T['KICK'] - 0.42, dp, -28); place_at('D', rustle(0.25), T['KICK'] - 0.45, dp, -34)
    place_at('D', kick_hit(), T['KICK'], kp, -6, rev=0.15)
    place_at('D', breath(0.22, 'in', voiced=0.0), T['KICK'] + 0.03, dp, -24)          # a startled gasp
    place_at('D', rustle(0.35, 120), T['KICK'] + 0.02, dp, -30)
    place_at('D', whoosh(0.45, 300, 900, q=1.1, peak=0.3), T['KICK'] + 0.02, kp, -30)  # the can spinning off
    place_at('D', slosh(0.6, 1.2), T['KICK'] + 0.05, kp, -28)
    for b in C['bounces']['can']:
        place_at('D', can_hit(b['v']), b['t'], [C['canRest'][0], 0, C['canRest'][2]], -9 + 20 * np.log10(b['v'] / 1200), rev=0.15)
    for j, b in enumerate(C['bounces']['lighter']):
        lt = [C['canRest'][0] - 90, 0, C['canRest'][2] - 90]
        place_at('D', clack(1.0), b['t'], lt, -14 + 20 * np.log10(b['v'] / 1300), rev=0.12)
        if j == len(C['bounces']['lighter']) - 1:   # skitters to a stop
            for kk in range(4):
                place_at('D', clack(1.1), b['t'] + 0.06 + 0.05 * kk, lt, -28 - 4 * kk, rev=0.1)
    for t0 in (T['KICK'] + 0.55, T['KICK'] + 0.8):
        place_at('D', scuff(0.18), t0, dp, -30)                                       # shuffles round to look
    place_at('D', rustle(0.35), L['d3'] + 0.02, dp, -31)
    place_at('D', rustle(0.3), T['CHEESE'] - 0.4, dp, -32)
    place_at('D', rustle(0.4, 40), L['l4'] + 0.2, dp, -36)                            # shoulders drop
    for s in C['stepsD']:
        p = [s['x'], 0, s['z']]
        place_at('D', wood_step(0.6, 'sneaker'), s['t'], p, -22, rev=0.12)
        if not s['last']:
            place_at('D', scuff(0.16), s['t'] + 0.08, p, -33)                          # dragging his feet
    op = [C['outlet'][0], 60, C['outlet'][2] - 60]
    place_at('D', rustle(0.4), C['crouch'], op, -31); place_at('D', creak(0.2, 120, 1400), C['crouch'] + 0.15, op, -38)
    place_at('D', rustle(0.25), T['YANK'] - 0.4, op, -33)
    place_at('D', plug_pull(), T['YANK'] - 0.035, op, -13, rev=0.1)
    place_at('D', whoosh(0.2, 600, 2200), T['YANK'] + 0.02, op, -34)                  # the cable whips
    place_at('D', clack(0.75), C['plugDrop'], op, -20, rev=0.1); place_at('D', clack(0.8), C['plugDrop'] + 0.07, op, -30, rev=0.1)
    place_at('tv', tv_off(), T['YANK'], C['tv'], -24, rev=0.1)

    # ---------------- the room's own sound (under everything in the room shots)
    n = N; room = lp(noise(n), 180) * 0.6 + lp(hp(noise(n), 200), 2500) * 0.05
    room_env = np.ones(N); room_env[int(T['KNIFE'] * SR):] = 0
    rd, _ = layer('room'); rd += np.stack([room, lp(noise(n), 180) * 0.6], 1) * db(-50) * room_env[:, None]

    # ---------------- the knife in the dark
    kn0 = int(T['KNIFE'] * SR)
    dark = (lp(noise(N), 70) * 1.0 + lp(noise(N), 400) * 0.15 + hp(noise(N), 6000) * 0.01)
    denv = np.zeros(N); denv[kn0:] = np.minimum(1, (np.arange(N - kn0)) / (0.6 * SR))
    kd, _ = layer('knife'); kd += np.stack([dark, lp(noise(N), 70) + lp(noise(N), 400) * 0.15], 1) * db(-44) * denv[:, None]
    for j, s0 in enumerate(C['strokes']):
        place('knife', shing(C['strokeD']), s0, -8 + (1.5 if j == 0 else 0), 0.08 * (-1) ** j, rev=0.3)
        place('knife', scuff(0.18, 2500, 9000), s0 - 0.28, -36, 0.0, rev=0.2)          # the blade back up to the tip
    place('knife', breath(0.6, 'out', voiced=0.12, f0=100), 35.35, -30, 0, rev=0.15)  # slow, heavy breath
    place('knife', breath(0.45, 'in'), 34.5, -34, 0, rev=0.15)

    # ---------------- reverb and master
    def room_ir(rt, n_s, seed_shift=0):
        n_ir = int(n_s * SR); ti = tv(n_ir)
        irs = []
        for c in range(2):
            ir = lp(noise(n_ir), 7000) * np.exp(-ti * 6.9 / rt)
            for _ in range(10):   # early reflections off the walls
                d = int(rng.uniform(0.004, 0.03) * SR); ir[d] += rng.uniform(0.3, 0.8) * rng.choice([-1, 1])
            irs.append(ir / np.sqrt(np.sum(ir ** 2)))
        return irs
    ir_room = room_ir(0.55, 0.9)
    ir_dark = room_ir(1.1, 1.6)
    send = np.zeros((N, 2)); send_dark = np.zeros((N, 2)); master = np.zeros((N, 2))
    for name, (dry, wet) in layers.items():
        master += dry
        if name == 'knife':
            send_dark += wet
        else:
            send += wet
    send_dark[int(T['KNIFE'] * SR):] += layers['dlg'][1][int(T['KNIFE'] * SR):] * 2
    rev = np.stack([fftconvolve(send[:, c], ir_room[c])[:N] for c in range(2)], 1)
    rev2 = np.stack([fftconvolve(send_dark[:, c], ir_dark[c])[:N] for c in range(2)], 1)
    cut = int(T['KNIFE'] * SR); f = int(0.006 * SR)
    rev[cut:cut + f] *= np.linspace(1, 0, f)[:, None]; rev[cut + f:] = 0                  # the cut to black kills the room
    master[cut:cut + f] -= 0; master = master + 0.55 * rev + 0.5 * rev2
    # everything from the room stops dead on the cut to black
    rm = np.ones(N); rm[cut:] = 0
    for name in ('party', 'music', 'tv', 'game', 'G', 'L', 'D', 'room'):
        if name in layers:
            master -= layers[name][0] * (1 - rm)[:, None]
    for name, (dry, wet) in sorted(layers.items()):
        act = np.abs(dry).max(1) > 1e-5
        print(f'  {name:6s} rms(active) {20 * np.log10(np.sqrt(np.mean(dry[act] ** 2)) + 1e-12):6.1f} dB  peak {20 * np.log10(np.abs(dry).max() + 1e-12):6.1f} dB')
    pk = np.abs(master).max()
    master = np.tanh(master * 1.25) / np.tanh(1.25) * 0.95                                  # soft limiter on a fixed gain
    e = int(T_END * SR); f = int(0.004 * SR)
    master[e - f:e] *= np.linspace(1, 0, f)[:, None]; master[e:] = 0                      # "You motha f-"
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((master * 32767).astype(np.int16).tobytes())
    print('wrote', out, 'peak before limit', round(pk, 3), 'layers', sorted(layers))


if __name__ == '__main__':
    main(*sys.argv[1:6])
