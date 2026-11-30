"""Sound for the backflip: crouch rustle, takeoff scuff, spin whoosh, landing thud. usage: python3 audio.py out.wav"""
import sys, wave
import numpy as np
from scipy.signal import butter, sosfilt
SR, DUR = 48000, 3.2
N = int(SR * DUR)
rng = np.random.default_rng(3)
mix = np.zeros(N)
tv = lambda n: np.arange(n) / SR
bp = lambda x, lo, hi: sosfilt(butter(2, [lo, hi], btype='band', fs=SR, output='sos'), x)
lp = lambda x, f: sosfilt(butter(2, f, btype='low', fs=SR, output='sos'), x)
nrm = lambda x: x / np.abs(x).max()
def place(s, t, g):
    i = int(t * SR); mix[i:i + len(s)] += g * s[:N - i]
def swish(dur, lo, hi, attack):
    n = int(dur * SR); u = tv(n) / dur
    env = np.where(u < attack, u / attack, (1 - u) / (1 - attack)) ** 1.5
    return nrm(bp(rng.standard_normal(n), lo, hi)) * env
def thud(dur=0.25, f0=95, decay=0.06):
    n = int(dur * SR); t = tv(n)
    return nrm(np.sin(2 * np.pi * f0 * t) * np.exp(-t / decay) + 0.7 * nrm(lp(rng.standard_normal(n), 700)) * np.exp(-t / 0.018))
place(swish(0.35, 500, 4000, 0.4), 0.6, 0.12)        # crouch rustle
place(thud(0.15, 120, 0.03), 1.04, 0.35)             # takeoff push
place(swish(0.25, 600, 3500, 0.3), 1.0, 0.25)        # arm swing
n = int(0.8 * SR); u = tv(n) / 0.8; x = rng.standard_normal(n)   # spin whoosh, rising then falling pitch
whoosh = (bp(x, 250, 900) * (1 - u) + bp(x, 900, 3000) * (1 - abs(2 * u - 1)) + bp(x, 3000, 7000) * u ** 2) * np.sin(np.pi * u) ** 1.4
place(nrm(whoosh), 1.08, 0.5)
place(thud(), 1.86, 1.0)                              # landing
place(thud(0.12, 140, 0.02), 1.90, 0.4)
place(swish(0.3, 400, 3000, 0.3), 1.88, 0.15)
place(swish(0.3, 600, 4500, 0.35), 2.1, 0.1)          # stand up rustle
mix = np.tanh(1.2 * mix / np.abs(mix).max()) / np.tanh(1.2) * 0.9
pcm = (np.stack([mix, mix], 1) * 32767).astype(np.int16)
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
