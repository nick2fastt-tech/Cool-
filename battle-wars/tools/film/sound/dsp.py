"""Shared sound tools for the film: noise, filters, envelopes, rooms, loudness. Everything 48 kHz, float32, stereo = (n, 2)."""
import numpy as np
from numba import njit
from scipy.signal import butter, sosfilt, fftconvolve, lfilter
from scipy.fft import next_fast_len, rfft, irfft

SR = 48000
TAU = 2 * np.pi


class Rand:  # noise that is the same on every run, but different for every sound
    def __init__(s, seed): s.r = np.random.default_rng(seed)
    def nz(s, n): return s.r.standard_normal(int(n))
    def __call__(s, a=0.0, b=1.0, n=None): return s.r.uniform(a, b, n)


def tt(d): return np.arange(max(1, int(round(d * SR)))) / SR
def hz(m): return 440.0 * 2.0 ** ((np.asarray(m) - 69) / 12)
def bq(x, kind, f, order=2): return sosfilt(butter(order, np.clip(np.asarray(f, float) / (SR / 2), 1e-4, 0.98), kind, output='sos'), x, axis=0)
def lp(x, f, o=2): return bq(x, 'low', f, o)
def hp(x, f, o=2): return bq(x, 'high', f, o)
def bp(x, a, b, o=2): return bq(x, 'band', [a, b], o)


def peak(x, f, g, q=1.0):  # parametric bell
    A = 10 ** (g / 40); w = TAU * f / SR; al = np.sin(w) / (2 * q); a0 = 1 + al / A
    return lfilter(np.array([1 + al * A, -2 * np.cos(w), 1 - al * A]) / a0, np.array([1, -2 * np.cos(w) / a0, (1 - al / A) / a0]), x, axis=0)


def shelf(x, f, g, high=True):  # shelving filter
    A = 10 ** (g / 40); w = TAU * f / SR; c, s = np.cos(w), np.sin(w); al = s / 2 * np.sqrt(2); k = 2 * np.sqrt(A) * al; q = 1 if high else -1
    b = [A * ((A + 1) + q * (A - 1) * c + k), -2 * q * A * ((A - 1) + q * (A + 1) * c), A * ((A + 1) + q * (A - 1) * c - k)]
    a = [(A + 1) - q * (A - 1) * c + k, 2 * q * ((A - 1) - q * (A + 1) * c), (A + 1) - q * (A - 1) * c - k]
    return lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)


@njit(cache=True)
def _svf(x, g, k, mode):
    lo = bd = 0.0; o = np.empty_like(x)
    for i in range(len(x)):
        gi = g[i]; h = (x[i] - (k + gi) * bd - lo) / (1 + gi * (k + gi)); b1 = gi * h + bd; bd = gi * h + b1; l1 = gi * b1 + lo; lo = gi * b1 + l1
        o[i] = b1 if mode == 0 else l1 if mode == 1 else h
    return o


def tvf(x, fc, res=0.7, mode='band'):  # filter whose cutoff moves
    fc = np.broadcast_to(np.asarray(fc, float), (len(x),)); g = np.tan(np.pi * np.clip(fc, 20, 18000) / SR)
    y = _svf(np.ascontiguousarray(x, dtype=np.float64), np.ascontiguousarray(g), 1.0 / res, {'band': 0, 'low': 1, 'high': 2}[mode]); return y / res if mode == 'band' else y


def ad(t, a, d): return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / d)
def smooth(x, a, b): u = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def sweep(f): return TAU * np.cumsum(f) / SR
def sine(f, t=None): return np.sin(sweep(f)) if t is None else np.sin(TAU * f * t)


def fade(x, a=0.003, b=0.02):
    n = len(x); n1, n2 = max(1, min(n, int(a * SR))), max(1, min(n, int(b * SR))); x = np.array(x, dtype=np.float64); s = (slice(None),) + (None,) * (x.ndim - 1)
    x[:n1] *= np.linspace(0, 1, n1)[s]; x[-n2:] *= np.linspace(1, 0, n2)[s]; return x


def wide(x, ms=11, amt=0.5):  # turns a mono sound into a wide one that still adds up to mono
    d = max(1, int(ms * SR / 1000)); y = np.concatenate([np.zeros(d), x])[:len(x)]; y = hp(y, 250); return np.stack([x + amt * y, x - amt * y], 1)


def st(x, pan=0.0):  # mono -> stereo with an equal-power pan
    if x.ndim == 2: return x * np.array([min(1.0, 1 - pan), min(1.0, 1 + pan)]) if pan else x
    a = (np.clip(pan, -1, 1) + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2


class Clip:  # a growing stereo canvas
    def __init__(s, d=1.0): s.b = np.zeros((max(1, int(d * SR)), 2))
    def add(s, x, t=0.0, g=1.0, pan=0.0):
        x = st(np.asarray(x, float), pan); i = int(round(t * SR))
        if i < 0: x = x[-i:]; i = 0
        if i + len(x) > len(s.b): s.b = np.concatenate([s.b, np.zeros((i + len(x) - len(s.b), 2))])
        s.b[i:i + len(x)] += x * g; return s


def modes(t, fs, amps, decs):  # struck metal, glass, wood: a handful of ringing partials
    y = np.zeros(len(t))
    for f, a, d in zip(fs, amps, decs): y += a * np.sin(TAU * f * t) * np.exp(-t / d)
    return y


def room(rt, pre, bright, seed, size=1.0, early=12):  # room answer: early echoes, then a tail whose highs die sooner
    r = np.random.default_rng(seed); n = int((rt * 1.2 + pre) * SR); t = np.arange(n) / SR; o = np.zeros((n, 2)); k = int(pre * SR)
    for c in range(2):
        w = r.standard_normal(n); y = 0
        for a, b, m in ((90, 350, 1.12), (350, 1200, 1.0), (1200, 3800, 0.72), (3800, bright, 0.42)): y = y + bp(w, a, b) * np.exp(-6.91 * t / (rt * m))
        y *= smooth(t, 0, 0.03 * size); o[k:, c] = y[:n - k]
        for i in range(early): j = k + int((0.004 + 0.062 * size * r.random() ** 1.2) * SR); o[min(j, n - 1), c] += r.choice([-1, 1]) * 3.2 * np.exp(-i * 0.13)
    return o / np.sqrt((o ** 2).sum(0).mean())


def conv(x, h):  # reverb of a long signal, piece by piece, in float32
    x = np.asarray(x, np.float32); L = 1 << 18; n = next_fast_len(L + len(h)); H = [rfft(h[:, c].astype(np.float32), n) for c in range(2)]; o = np.zeros((len(x) + len(h), 2), np.float32)
    for i in range(0, len(x), L):
        seg = x[i:i + L]
        if not np.any(seg): continue
        for c in range(2): y = irfft(rfft(seg[:, c], n) * H[c], n); m = min(n, len(o) - i); o[i:i + m, c] += y[:m].astype(np.float32)
    return o[:len(x)]


@njit(cache=True)
def _follow(e, ka, kr):
    s = 0.0; o = np.empty_like(e)
    for i in range(len(e)):
        v = e[i]; k = ka if v > s else kr; s = k * s + (1 - k) * v; o[i] = s
    return o


def follow(x, at, rl, h=48):  # envelope, one value per millisecond block
    e = np.abs(x).max(1) if x.ndim == 2 else np.abs(x); e = e[:len(e) // h * h].reshape(-1, h).max(1).astype(np.float64); return _follow(e, np.exp(-h / SR / at), np.exp(-h / SR / rl))
def spread(e, n, h=48): return np.interp(np.arange(n), np.arange(len(e)) * h + h / 2, e).astype(np.float32)


def kweight(x): k = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x, axis=0); return lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], k, axis=0)
def blocks(x): k = kweight(np.asarray(x, np.float64)); h = int(0.1 * SR); return (k[:len(k) // h * h] ** 2).reshape(-1, h, 2).mean(1).sum(1)
def gate(p):  # integrated loudness from 100 ms powers
    q = np.convolve(p, np.ones(4) / 4, 'valid'); l = -0.691 + 10 * np.log10(q + 1e-12); q = q[l > -70]; l = l[l > -70]
    if not len(q): return -99.0
    th = -0.691 + 10 * np.log10(q.mean()) - 10; return float(-0.691 + 10 * np.log10(q[l > th].mean()))
def lufs(x): x = np.asarray(x); return gate(blocks(x if x.ndim == 2 else np.stack([x, x], 1) / np.sqrt(2)))


@njit(cache=True)
def _limit(up, ceil, W, rel):  # look-ahead limiter gain: sliding minimum, slow release, short average
    n = len(up); g = np.empty(n)
    for i in range(n): g[i] = min(1.0, ceil / max(up[i], 1e-9))
    m = np.empty(n); dq = np.empty(n, np.int64); a = 0; b = 0
    for i in range(n + W):
        if i < n:
            while b > a and g[dq[b - 1]] >= g[i]: b -= 1
            dq[b] = i; b += 1
        j = i - W
        if j >= 0:
            while dq[a] < j - W: a += 1
            m[j] = g[dq[a]]
    s = 1.0; o = np.empty(n)
    for i in range(n):
        r = 1 - (1 - s) * rel; s = min(m[i], r); o[i] = s
    return o


def limit(x, ceil=0.86, ms=4.0, release=0.09):
    from scipy.ndimage import uniform_filter1d
    x = np.asarray(x); a = np.abs(x).max(1).astype(np.float64); mid = np.abs((x[:-1] + x[1:]) * 0.5).max(1); up = a.copy(); up[:-1] = np.maximum(up[:-1], mid * 1.03); W = int(ms * SR / 1000); g = _limit(up, ceil, W, np.exp(-1 / (release * SR))); return x * uniform_filter1d(g, W | 1)[:, None].astype(x.dtype)
