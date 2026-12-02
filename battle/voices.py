"""Generate the dialogue with Piper voices, then match each line's timing and average pitch to the original scene.
usage: python3 voices.py <voices_dir> <out_dir> [audition]
"""
import json, os, subprocess, sys, wave
import numpy as np, pyworld as pw
from scipy.signal import resample_poly

LINES = [   # id, speaker, text, start, end (seconds in the scene), target median pitch (Hz), Piper speaking speed
    ('widow1', 'widow', "I don't see how that's a party.", 5.50, 7.15, 190, 1.08),
    ('cap1', 'cap', 'Doctor Banner,', 15.42, 15.98, 128, 0.85),
    ('cap2', 'cap', 'now might be a really good time for you to get angry.', 17.98, 19.98, 137, 0.8),
    ('banner1', 'banner', "That's my secret, Cap.", 20.85, 22.05, 128, 0.88),
    ('banner2', 'banner', "I'm always angry.", 24.92, 25.88, 112, 0.84),
    ('iron1', 'iron', 'Hold on!', 37.85, 38.52, 175, 1.1),
]
CANDS = {'widow': ['kristin-medium', 'hfc_female-medium', 'amy-medium', 'lessac-medium'],
         'cap': ['ryan-high', 'joe-medium', 'john-medium', 'norman-medium', 'bryce-medium', 'hfc_male-medium'],
         'banner': ['ryan-high', 'joe-medium', 'john-medium', 'norman-medium', 'bryce-medium', 'hfc_male-medium'],
         'iron': ['ryan-high', 'joe-medium', 'john-medium', 'norman-medium', 'bryce-medium', 'hfc_male-medium']}
SR = 48000

def synth(vdir, voice, text, path, length=1.0):
    subprocess.run([sys.executable, '-m', 'piper', '-m', f'{vdir}/en_US-{voice}.onnx', '--length-scale', str(length), '-f', path],
                   input=text.encode(), check=True, capture_output=True)
    w = wave.open(path); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768
    x = resample_poly(x, SR, w.getframerate())
    e = np.abs(x) > 0.02; i0, i1 = np.argmax(e), len(e) - np.argmax(e[::-1])
    return x[max(0, i0 - 1900):min(len(x), i1 + 960)]

def f0_median(x):
    f0, t = pw.harvest(x, SR, f0_floor=60, f0_ceil=450, frame_period=5)
    v = f0[f0 > 0]; return float(np.median(v)) if len(v) else 0.0

def retime_repitch(x, dur, f0_target):
    """WORLD vocoder: stretch to `dur` seconds and move the median pitch to f0_target (formants kept)."""
    f0, t = pw.harvest(x, SR, f0_floor=60, f0_ceil=450, frame_period=5)
    sp = pw.cheaptrick(x, f0, t, SR); ap = pw.d4c(x, f0, t, SR)
    n_new = max(2, int(round(dur / 0.005)))
    idx = np.linspace(0, len(f0) - 1, n_new)
    i0 = np.floor(idx).astype(int); i1 = np.minimum(i0 + 1, len(f0) - 1); k = (idx - i0)[:, None]
    sp2 = sp[i0] * (1 - k) + sp[i1] * k; ap2 = ap[i0] * (1 - k) + ap[i1] * k
    f02 = np.where((f0[i0] > 0) & (f0[i1] > 0), f0[i0] * (1 - k[:, 0]) + f0[i1] * k[:, 0], 0)
    med = np.median(f0[f0 > 0]); f02 = f02 * (f0_target / med)
    y = pw.synthesize(np.ascontiguousarray(f02), np.ascontiguousarray(sp2), np.ascontiguousarray(ap2), SR, 5)
    return y / max(1e-9, np.abs(y).max()) * 0.95

def save(path, y):
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes())

if __name__ == '__main__':
    vdir, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
    if len(sys.argv) > 3 and sys.argv[3] == 'audition':
        for lid, who, text, a, b, tgt, spd in LINES:
            for v in CANDS[who]:
                x = synth(vdir, v, text, f'{out}/_tmp.wav')
                print(f'{lid:8s} {v:18s} dur {len(x)/SR:5.2f}s (target {b-a:4.2f})  f0 {f0_median(x):6.1f} (target {tgt})')
        sys.exit()
    CAST = json.load(open('cast.json'))
    meta = []
    for lid, who, text, a, b, tgt, spd in LINES:
        x = synth(vdir, CAST[who], text, f'{out}/_tmp.wav', spd)
        y = retime_repitch(x, b - a, tgt)
        save(f'{out}/{lid}.wav', y)
        hop = SR // 100   # mouth-open curve at 100 Hz from the loudness envelope
        env = [float(np.sqrt((y[i:i + hop] ** 2).mean())) for i in range(0, len(y), hop)]
        m = max(env) or 1
        meta.append({'id': lid, 'who': who, 'text': text, 'start': a, 'end': b, 'mouth': [round(min(1, (e / m) ** 0.6 * 1.15), 3) for e in env]})
        print(lid, CAST[who], f'{len(y)/SR:.2f}s')
    json.dump(meta, open('dialogue.json', 'w'))
