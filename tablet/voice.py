"""Shouted line for the tablet short: Piper male voice, then pitched up, sped up and driven hard like a real yell.
usage: python3 voice.py <voices_dir> out.wav"""
import subprocess, sys, wave
import numpy as np, pyworld as pw
from scipy.signal import resample_poly, butter, sosfilt
SR = 48000
vdir, out = sys.argv[1:3]
subprocess.run([sys.executable, '-m', 'piper', '-m', f'{vdir}/en_US-ryan-high.onnx', '--length-scale', '1.1', '--noise-scale', '0.8', '-f', out],
               input=b"Why can't I play this?!", check=True, capture_output=True)
w = wave.open(out); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768
x = resample_poly(x, SR, w.getframerate())
e = np.abs(x) > 0.02; x = x[max(0, np.argmax(e) - 1900):len(e) - np.argmax(e[::-1]) + 2400]
f0, t = pw.harvest(x, SR, f0_floor=60, f0_ceil=500, frame_period=5)
sp = pw.cheaptrick(x, f0, t, SR); ap = pw.d4c(x, f0, t, SR)
k = np.linspace(0, 1, len(f0))
f0s = f0 * 1.42 * (1 + 0.25 * np.sin(np.pi * k))          # raised, strained pitch that peaks mid-line
sp2 = sp * (1 + 1.6 * np.linspace(0, 1, sp.shape[1])[None, :] ** 0.7)   # brighter, pushed voice
ap2 = np.clip(ap * 0.85, 0, 1)
y = pw.synthesize(f0s, sp2, ap2, SR, 5)
y = y / np.abs(y).max()
y = np.tanh(3.2 * y) / np.tanh(3.2)                        # vocal strain / mic overload
y = y + 0.25 * sosfilt(butter(2, [1800, 4500], btype='band', fs=SR, output='sos'), y)
y = y / np.abs(y).max() * 0.98
with wave.open(out, 'wb') as o:
    o.setnchannels(1); o.setsampwidth(2); o.setframerate(SR); o.writeframes((y * 32767).astype(np.int16).tobytes())
print(f'{len(y)/SR:.2f}s')
