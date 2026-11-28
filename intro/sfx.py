# Synthesizes intro sound effects and writes sfx.wav (5 s, 44.1 kHz stereo).
import numpy as np, wave
SR = 44100; N = SR * 5
out = np.zeros(N)
rng = np.random.default_rng(3)

def add(sig, at, gain=1.0):
    i = int(at * SR); j = min(N, i + len(sig)); out[i:j] += gain * sig[: j - i]

def noise(d): return rng.standard_normal(int(d * SR))
def env(n, attack, release):
    t = np.linspace(0, 1, n); a = np.clip(t / attack, 0, 1); r = np.clip((1 - t) / release, 0, 1); return a * r

def lowpass(x, a):  # one-pole, a in (0,1): higher = brighter
    y = np.zeros_like(x); s = 0.0
    for k, v in enumerate(x): s += a * (v - s); y[k] = s
    return y

def whoosh(d, rise=True):
    n = int(d * SR); x = noise(d)
    sweep = np.linspace(0.02, 0.35, n) if rise else np.linspace(0.35, 0.02, n)
    y = np.zeros(n); s = 0.0
    for k in range(n): s += sweep[k] * (x[k] - s); y[k] = s
    return y * env(n, 0.6 if rise else 0.15, 0.4 if rise else 0.85) * 3

def mix(*xs):
    n = max(len(x) for x in xs); y = np.zeros(n)
    for x in xs: y[:len(x)] += x
    return y

def tone(f, d, decay, f_end=None):
    t = np.arange(int(d * SR)) / SR
    f_t = f if f_end is None else np.linspace(f, f_end, len(t))
    return np.sin(2 * np.pi * np.cumsum(f_t) / SR) * np.exp(-decay * t)

# 0.0: rising whoosh into the title
add(whoosh(0.7), 0.0, 0.5)
# title impact: low boom + thump at ~0.75s
add(mix(tone(90, 0.8, 6, 45), 0.4 * tone(180, 0.3, 14)), 0.72, 0.8)
add(lowpass(noise(0.25), 0.15) * env(int(0.25*SR), 0.02, 0.9) * 3, 0.72, 0.4)
# underline swipe
add(whoosh(0.4), 0.75, 0.25)
# subscribe button pop-in
add(tone(400, 0.18, 22, 900), 1.05, 0.35)
# cursor swish
add(whoosh(0.5), 1.6, 0.18)
# mouse click (two short ticks)
for k, dt in enumerate((0.0, 0.07)):
    add(tone(2400 - 600*k, 0.03, 160) + 0.6 * lowpass(noise(0.03), 0.6) * np.exp(-200*np.arange(int(0.03*SR))/SR), 2.17 + dt, 0.7)
# subscribed: bright two-note chime
add(mix(tone(1318.5, 0.9, 5), 0.3 * tone(2637, 0.6, 8)), 2.3, 0.28)
add(mix(tone(1760, 1.0, 4.5), 0.3 * tone(3520, 0.6, 8)), 2.42, 0.28)
# bell ding-ding
for dt in (2.55, 2.75):
    add(mix(tone(2093, 0.5, 9), 0.5 * tone(3140, 0.3, 14)), dt, 0.15)
# comment bubble pop
add(tone(300, 0.15, 25, 1400), 2.9, 0.45)
add(tone(1200, 0.2, 18, 1800), 3.0, 0.15)
# outro: falling whoosh + soft low hit into the fade
add(whoosh(0.8, rise=False), 4.2, 0.45)
add(tone(70, 0.9, 4, 40), 4.3, 0.5)

out = out / max(1e-9, np.abs(out).max()) * 0.89
st = np.stack([out, out], axis=1)
with wave.open('sfx.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype(np.int16).tobytes())
print('ok')
