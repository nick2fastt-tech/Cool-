"""Sound for "Backflip Test" from cues.json (video times). usage: python3 audio.py cues.json out.wav"""
import json, sys, wave
import numpy as np
from scipy.signal import butter, sosfilt
SR = 48000
spec = json.load(open(sys.argv[1]))
N = int(SR * spec['dur'])
rng = np.random.default_rng(3)
mix = np.zeros(N)
tv = lambda n: np.arange(n) / SR
bp = lambda x, lo, hi: sosfilt(butter(2, [lo, hi], btype='band', fs=SR, output='sos'), x)
lp = lambda x, f: sosfilt(butter(2, f, btype='low', fs=SR, output='sos'), x)
nrm = lambda x: x / np.abs(x).max()
def place(s, t, g):
    i = int(t * SR)
    if i < N: mix[i:i + len(s)] += g * s[:N - i]
def swish(dur, lo, hi, attack):
    n = int(dur * SR); u = tv(n) / dur
    return nrm(bp(rng.standard_normal(n), lo, hi)) * np.where(u < attack, u / attack, (1 - u) / (1 - attack)) ** 1.5
def thud(dur, f0, decay, noise_tau=0.018):
    n = int(dur * SR); t = tv(n)
    return nrm(np.sin(2 * np.pi * f0 * t) * np.exp(-t / decay) + 0.7 * nrm(lp(rng.standard_normal(n), 700)) * np.exp(-t / noise_tau))
def spin(dur):   # slowed-down whoosh: deep, swelling through the slow motion
    n = int(dur * SR); u = tv(n) / dur; x = rng.standard_normal(n)
    s = bp(x, 120, 600) * (0.6 + 0.4 * np.sin(np.pi * u)) + 0.6 * bp(x, 600, 2200) * np.sin(np.pi * u) ** 2 + 0.3 * bp(x, 2200, 6000) * u ** 3
    s *= np.sin(np.pi * u) ** 0.8 * (1 + 0.35 * np.sin(2 * np.pi * 2.2 * u * dur))
    rumble = np.sin(2 * np.pi * 48 * tv(n)) * np.sin(np.pi * u) ** 2
    return nrm(nrm(s) + 0.35 * rumble)
for c in spec['cues']:
    ty, t = c['type'], c['t']
    if ty == 'rustle': place(swish(0.3, 500, 4500, 0.35), t, 0.1)
    elif ty == 'swish': place(swish(0.3, 500, 3500, 0.35), t, 0.16)
    elif ty == 'swing': place(swish(0.25, 600, 4000, 0.3), t, 0.3)
    elif ty == 'push': place(thud(0.15, 120, 0.03), t, 0.4); place(swish(0.12, 1500, 6000, 0.2), t, 0.12)
    elif ty == 'spin': place(spin(c['dur']), t, 0.5)
    elif ty == 'land': place(thud(0.35, 85, 0.07), t, 1.0); place(thud(0.15, 140, 0.025), t + 0.03, 0.4)
    elif ty == 'dust': place(swish(0.45, 300, 2500, 0.15), t, 0.22)
    elif ty == 'step': place(thud(0.12, 110, 0.025), t, 0.25)
mix = np.tanh(1.2 * mix / np.abs(mix).max()) / np.tanh(1.2) * 0.9
fade = int(0.05 * SR); mix[-fade:] *= np.linspace(1, 0, fade)
pcm = (np.stack([mix, mix], 1) * 32767).astype(np.int16)
with wave.open(sys.argv[2], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
