"""Dialogue for the root beer short: Piper voices, trimmed to 48 kHz, plus a laugh built from the storyteller's own voice.

usage: python3 voices.py <voices_dir> <out_dir>          generate every line (best of 5 takes each)
       python3 voices.py <voices_dir> <out_dir> --post   only re-analyse the existing takes
       python3 voices.py <voices_dir> <out_dir> --grunts the robber's grunts
Writes <out_dir>/<id>.wav, <out_dir>/lines.json and talk.js (durations, 100 Hz loudness envelopes and
word timings, which drive the head bobs and hand gestures).
"""
import json
import os
import subprocess
import sys
import wave

import numpy as np
import pyworld as pw
from scipy.signal import butter, resample_poly, sosfilt

SR = 48000
VDIR, OUT = sys.argv[1:3]
os.makedirs(OUT, exist_ok=True)
A, B = 'en_US-joe-medium', 'en_US-norman-medium'   # A tells the story, B is his buddy
LINES = [
    # id, voice, text, length scale, cut after word, longest pause kept (s)
    ('a1', A, "And then they ran out the store before the police got there.", 1.0, None, None),
    ('a2', A, "And when they said to get down, I didn't get down.", 1.02, None, 0.26),
    ('b1', B, "Oh well, I guess that's", 1.0, 'well', None),        # cut off right after "well"
    ('b2', B, "Whoah! What was that, bro?", 1.0, None, 0.2),       # drawn-out "whoa", then the question
    ('a3', A, "I think it was a police car.", 1.05, None, None),
]


def tts(voice, text, length=1.0, noise=0.667):
    tmp = f'{OUT}/_tmp.wav'
    subprocess.run([sys.executable, '-m', 'piper', '-m', f'{VDIR}/{voice}.onnx', '--length-scale', str(length),
                    '--noise-scale', str(noise), '-f', tmp], input=text.encode(), check=True, capture_output=True)
    with wave.open(tmp) as w:
        x, rate = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768, w.getframerate()
    os.remove(tmp)
    return resample_poly(x, SR, rate)


def trim(x, pre=0.06, post=0.12, thr=0.015):
    e = np.abs(x) > thr
    a, b = np.argmax(e), len(e) - np.argmax(e[::-1])
    return x[max(0, a - int(pre * SR)): min(len(x), b + int(post * SR))]


def save(name, x):
    x = x / np.abs(x).max() * 0.95
    with wave.open(f'{OUT}/{name}.wav', 'wb') as o:
        o.setnchannels(1); o.setsampwidth(2); o.setframerate(SR); o.writeframes((x * 32767).astype(np.int16).tobytes())


def tighten(x, max_gap, thr=0.012):
    """Shorten pauses longer than max_gap seconds (keeps the line snappy without touching the words)."""
    hop = SR // 200
    loud = np.array([np.abs(x[i:i + hop]).max() > thr for i in range(0, len(x), hop)])
    keep = np.ones(len(x), bool); i = 0
    while i < len(loud):
        if not loud[i]:
            j = i
            while j < len(loud) and not loud[j]: j += 1
            if (j - i) * hop > max_gap * SR and i > 0 and j < len(loud):
                a = i * hop + int(max_gap * SR / 2); b = j * hop - int(max_gap * SR / 2)
                keep[a:b] = False
            i = j
        else:
            i += 1
    return x[keep]


def envelope(x):
    hop = SR // 100
    r = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2)) for i in range(0, len(x), hop)])
    r = r / (r.max() + 1e-9)
    return [round(float(v), 3) for v in np.convolve(r, np.ones(3) / 3, mode='same')]


def cut_after_word(x, text, word):
    """Find where `word` ends using faster-whisper word timestamps, then cut with a fast fade (sounds interrupted)."""
    from faster_whisper import WhisperModel
    m = WhisperModel('small.en', device='cpu', compute_type='int8')
    y16 = resample_poly(x, 16000, SR).astype(np.float32)
    segs, _ = m.transcribe(y16, word_timestamps=True, language='en')
    end = None
    for s in segs:
        for w in s.words:
            if w.word.strip(' ,.').lower() == word:
                end = w.end
    assert end is not None, 'word not found'
    n = int((end + 0.02) * SR)
    y = x[:n].copy(); f = int(0.025 * SR); y[-f:] *= np.linspace(1, 0, f)
    return y


def laugh():
    """Storyteller's laugh: his own 'ha' syllables, re-timed into a real laugh rhythm with a high, falling pitch."""
    x = trim(tts(A, "Ha! Ha! Ha! Ha! Ha! Ha!", 0.8, 0.9), 0.02, 0.05)
    f0, t = pw.harvest(x, SR, f0_floor=60, f0_ceil=500, frame_period=5)
    sp = pw.cheaptrick(x, f0, t, SR); ap = pw.d4c(x, f0, t, SR)
    voiced = f0 > 0
    # split into syllables on voicing
    segs, i = [], 0
    while i < len(voiced):
        if voiced[i]:
            j = i
            while j < len(voiced) and voiced[j]: j += 1
            if j - i > 8: segs.append((max(0, i - 14), j))   # include the breathy 'h' before the vowel
            i = j
        else:
            i += 1
    out_f0, out_sp, out_ap = [], [], []
    gaps = [0.075, 0.07, 0.08, 0.085, 0.1, 0.12]
    n = len(segs)
    for k, (a, b) in enumerate(segs):
        L = b - a; keep = int(L * (0.62 if k < n - 1 else 0.9))   # short punchy 'ha's
        idx = np.linspace(a, a + keep - 1, keep).astype(int)
        base = 215 * (1 - 0.055 * k)                              # starts high, falls through the laugh
        u = np.linspace(0, 1, keep)
        f = base * (1.08 - 0.22 * u) * (1 + 0.03 * np.sin(u * 20))
        f[:min(10, keep)] = 0                                     # aspirated onset
        a_ = ap[idx].copy(); a_[:10] = np.maximum(a_[:10], 0.92)
        a_ = np.clip(a_ + 0.12, 0, 1)                             # breathier than speech
        loud = (1 - 0.1 * k)
        out_f0.append(f); out_sp.append(sp[idx] * loud ** 2); out_ap.append(a_)
        g = int(gaps[min(k, len(gaps) - 1)] * 1000 / 5)           # breath gap between 'ha's
        out_f0.append(np.zeros(g)); out_sp.append(np.repeat(sp[idx][-1:] * 0.02, g, 0)); out_ap.append(np.ones((g, ap.shape[1])))
    f0n = np.concatenate(out_f0); spn = np.concatenate(out_sp); apn = np.concatenate(out_ap)
    y = pw.synthesize(f0n, np.ascontiguousarray(spn), np.ascontiguousarray(apn), SR, 5)
    # closing inhale
    m = int(0.32 * SR); u = np.linspace(0, 1, m); nz = np.random.default_rng(3).standard_normal(m)
    inh = sosfilt(butter(2, [500, 2600], btype='band', fs=SR, output='sos'), nz) * (u ** 1.2) * (1 - np.clip((u - 0.85) / 0.15, 0, 1))
    y = np.concatenate([y / np.abs(y).max(), np.zeros(int(0.05 * SR)), 0.18 * inh / np.abs(inh).max()])
    return y


_whisper = None


def heard(x):
    global _whisper
    if _whisper is None:
        from faster_whisper import WhisperModel
        _whisper = WhisperModel('medium.en', device='cpu', compute_type='int8')
    segs, _ = _whisper.transcribe(resample_poly(x, 16000, SR).astype(np.float32), language='en')
    return ' '.join(s.text for s in segs)


def words(s):
    s = s.lower().replace('whoah', 'whoa').replace('woah', 'whoa')
    return [w.strip(".,!?'\"-") for w in s.split() if w.strip(".,!?'\"-")]


def score(x, text):
    """How well whisper understands the take (word overlap) minus a penalty for pitch cracks."""
    want, got = words(text), words(heard(x))
    hit = sum(1 for i, w in enumerate(want) if w in got[max(0, i - 2): i + 3])
    f0, _ = pw.harvest(x, SR, f0_floor=60, f0_ceil=500, frame_period=10)
    v = f0[f0 > 0]; crack = max(0.0, np.percentile(v, 98) - 240) / 40 if len(v) else 0
    return hit / len(want) - 0.15 * crack


def read(name):
    w = wave.open(f'{OUT}/{name}.wav')
    return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768


def word_times(x):
    heard(x[:SR // 10])   # loads the model
    segs, _ = _whisper.transcribe(resample_poly(x, 16000, SR).astype(np.float32), language='en', word_timestamps=True)
    return [[w.word.strip(), round(w.start, 3), round(w.end, 3)] for s in segs for w in s.words]


def post():
    meta = json.load(open(f'{OUT}/lines.json'))
    for name, m in meta.items():
        x = read(name)
        m['dur'] = round(len(x) / SR, 3); m['env'] = envelope(x / np.abs(x).max()); m['words'] = word_times(x)
        print(name, m['dur'], ' '.join(w[0] for w in m['words']))
    json.dump(meta, open(f'{OUT}/lines.json', 'w'))
    talk = {k: {'dur': v['dur'], 'env': v['env'], 'words': v['words']} for k, v in meta.items()}
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'talk.js'), 'w').write('window.TALK = ' + json.dumps(talk) + ';\n')


if '--post' in sys.argv:
    post(); sys.exit()


# the robber's pain grunts and the "oof" when the car gets him (a different, rougher voice)
R = 'en_US-hfc_male-medium'
GRUNTS = [('rob_agh', 'Agh!'), ('rob_ugh', 'Ugh!'), ('rob_oof', 'Oof!')]
if '--grunts' in sys.argv:
    for name, text in GRUNTS:
        for k in range(6):   # keep the first take whisper hears as the intended grunt
            x = trim(tts(R, text, 1.0, 0.9), 0.02, 0.08); h = heard(x)
            if words(h) and words(h)[0] in ('agh', 'ugh', 'ah', 'uh', 'argh', 'oof', 'ooh') and (words(h)[0][0] == words(text)[0][0] or k == 5):
                break
        save(name, x); print(name, round(len(x) / SR, 2), h)
    sys.exit()

meta = {}
for name, voice, text, ls, cut, gap in LINES:
    best = None
    for k in range(5):
        x = trim(tts(voice, text, ls))
        if gap:
            x = tighten(x, gap)
        sc = score(x, text if not cut else text.split(cut)[0] + cut)
        print(f'  {name} take {k}: {sc:.2f}')
        if best is None or sc > best[0]:
            best = (sc, x)
        if sc >= 0.999:
            break
    x = best[1]
    if cut:
        x = cut_after_word(x, text, cut)
    save(name, x)
    meta[name] = {'voice': voice, 'text': text, 'dur': round(len(x) / SR, 3), 'env': envelope(x / np.abs(x).max())}
    print(f'{name}: {len(x)/SR:.2f}s  {text}')
y = laugh(); save('laugh', y)
meta['laugh'] = {'voice': A, 'text': '(laughs)', 'dur': round(len(y) / SR, 3), 'env': envelope(y / np.abs(y).max())}
print(f'laugh: {len(y)/SR:.2f}s')
json.dump(meta, open(f'{OUT}/lines.json', 'w'))
post()
