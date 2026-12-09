"""Dialogue for "Hide and Seek": Piper voices, trimmed to 48 kHz, best take picked by Whisper.

usage: python3 voices.py <voices_dir> <out_dir> [ids]    generate every line (or just the ones named)
       python3 voices.py <voices_dir> <out_dir> --post   only re-analyse the existing takes
Writes <out_dir>/<id>.wav, <out_dir>/lines.json and talk.js (durations, 100 Hz loudness envelopes, word timings
and the start of each spoken part, which drive the head bobs and the gestures).
"""
import json
import os
import subprocess
import sys
import wave

import numpy as np
import pyworld as pw
from scipy.signal import resample_poly

SR = 48000
VDIR, OUT = sys.argv[1:3]
os.makedirs(OUT, exist_ok=True)
A, B = 'en_US-joe-medium', 'en_US-bryce-medium'   # A counts and seeks, B hides (and wants pizza)


def tts(voice, text, length=1.0, noise=0.667, noise_w=0.8):
    tmp = f'{OUT}/_tmp.wav'
    subprocess.run([sys.executable, '-m', 'piper', '-m', f'{VDIR}/{voice}.onnx', '--length-scale', str(length),
                    '--noise-scale', str(noise), '--noise-w', str(noise_w), '-f', tmp],
                   input=text.encode(), check=True, capture_output=True)
    with wave.open(tmp) as w:
        x, rate = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768, w.getframerate()
    os.remove(tmp)
    return resample_poly(x, SR, rate)


def trim(x, pre=0.04, post=0.1, thr=0.015):
    e = np.abs(x) > thr
    a, b = np.argmax(e), len(e) - np.argmax(e[::-1])
    return x[max(0, a - int(pre * SR)): min(len(x), b + int(post * SR))]


def norm(x):
    return x / (np.abs(x).max() + 1e-9)


def save(name, x):
    x = norm(x) * 0.95
    with wave.open(f'{OUT}/{name}.wav', 'wb') as o:
        o.setnchannels(1); o.setsampwidth(2); o.setframerate(SR); o.writeframes((x * 32767).astype(np.int16).tobytes())


def read(name):
    with wave.open(f'{OUT}/{name}.wav') as w:
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768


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


_whisper = None


def transcribe(x, words=False):
    global _whisper
    if _whisper is None:
        from faster_whisper import WhisperModel
        _whisper = WhisperModel('medium.en', device='cpu', compute_type='int8')
    segs, _ = _whisper.transcribe(resample_poly(x, 16000, SR).astype(np.float32), language='en', word_timestamps=words)
    return list(segs)


def heard(x):
    return ' '.join(s.text.strip() for s in transcribe(x))


def toks(s):
    return [w.strip(".,!?'\"-") for w in s.lower().split() if w.strip(".,!?'\"-")]


def rise(x):
    """Pitch movement (semitones) of the last voiced 150 ms against the 300 ms before it: > 0 sounds like a question."""
    f0, _ = pw.harvest(x, SR, f0_floor=60, f0_ceil=500, frame_period=10); idx = np.nonzero(f0)[0]
    if len(idx) < 30: return 0.0
    end = idx[-1]; a = f0[max(0, end - 14): end + 1]; b = f0[max(0, end - 45): end - 15]
    a, b = a[a > 0], b[b > 0]
    return float(12 * np.log2(np.median(a) / np.median(b))) if len(a) and len(b) else 0.0


def best_take(voice, text, want, n=6, length=1.0, gap=None, punct=None, rising=False):
    """Generate n takes and keep the one whisper understands best (bonus for the right punctuation / a rising end)."""
    best = None
    for k in range(n):
        x = trim(tts(voice, text, length))
        if gap: x = tighten(x, gap)
        h = heard(x); got = toks(h); w = toks(want)
        sc = sum(1 for i, t in enumerate(w) if t in got[max(0, i - 2): i + 3]) / len(w) - 0.1 * max(0, len(got) - len(w))
        if punct and punct in h: sc += 0.3
        r = rise(x) if rising else 0.0
        if rising: sc += 0.08 * np.clip(r, -6, 6)
        print(f'    {text!r} take {k}: {sc:+.2f}  rise {r:+.1f}  heard {h!r}')
        if best is None or sc > best[0]: best = (sc, x)
    return best[1]


def stretch_vowel(x, dur, f_start, f_end, breathy_end=0.5):
    """WORLD re-synthesis of a short vowel held for `dur` seconds with a falling, hesitant pitch (a thinking 'uhh')."""
    f0, t = pw.harvest(x, SR, f0_floor=60, f0_ceil=400, frame_period=5)
    sp = pw.cheaptrick(x, f0, t, SR); ap = pw.d4c(x, f0, t, SR)
    v = np.nonzero(f0)[0]
    a, b = v[0] + (v[-1] - v[0]) // 5, v[-1] - (v[-1] - v[0]) // 4          # steady middle of the vowel
    n = int(dur * 1000 / 5); u = np.linspace(0, 1, n)
    src = a + (b - a) * (0.5 - 0.5 * np.cos(np.pi * u))                     # glide slowly through the steady part
    i0 = np.floor(src).astype(int); fr = (src - i0)[:, None]; i1 = np.minimum(i0 + 1, len(f0) - 1)
    spn = sp[i0] * (1 - fr) + sp[i1] * fr; apn = ap[i0] * (1 - fr) + ap[i1] * fr
    rng = np.random.default_rng(4)
    f = f_start * (f_end / f_start) ** u * (1 + 0.012 * np.sin(u * 23) + 0.006 * rng.standard_normal(n))
    apn = np.clip(apn + breathy_end * np.clip((u - 0.6) / 0.4, 0, 1)[:, None] ** 2, 0, 1)   # trails off into breath
    amp = np.minimum(1, u / 0.06) * (1 - 0.65 * np.clip((u - 0.55) / 0.45, 0, 1))
    spn = spn * (amp ** 2)[:, None]
    y = pw.synthesize(np.ascontiguousarray(f), np.ascontiguousarray(spn), np.ascontiguousarray(apn), SR, 5)
    fo = int(0.04 * SR); y[-fo:] *= np.linspace(1, 0, fo)
    return y


def fade_cut(x, keep):
    """Cut a sound off abruptly after `keep` seconds (a quick 20 ms fade, so it sounds interrupted, not clicked)."""
    y = x[:int(keep * SR)].copy(); f = int(0.02 * SR); y[-f:] *= np.linspace(1, 0, f) ** 1.5
    return y


def silence(s):
    return np.zeros(int(s * SR))


def word_times(x):
    return [[w.word.strip(), round(w.start, 3), round(w.end, 3)] for s in transcribe(x, True) for w in s.words]


def post():
    meta = json.load(open(f'{OUT}/lines.json'))
    for name, m in meta.items():
        x = read(name)
        m['dur'] = round(len(x) / SR, 3); m['env'] = envelope(norm(x)); m['words'] = word_times(x)
        print(name, m['dur'], ' '.join(w[0] for w in m['words']), m.get('parts'))
    json.dump(meta, open(f'{OUT}/lines.json', 'w'))
    talk = {k: {'dur': v['dur'], 'env': v['env'], 'words': v['words'], 'parts': v.get('parts', {})} for k, v in meta.items()}
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'talk.js'), 'w').write('window.TALK = ' + json.dumps(talk) + ';\n')


if '--post' in sys.argv:
    post(); sys.exit()

def gen_a1():   # "Eight... nine... ten!"  each number on its own, spaced out like a real count, the last one louder
    parts = []
    for word, want, gain in (('Eight.', 'eight', 0.72), ('Nine.', 'nine', 0.78), ('Ten!', 'ten', 1.0)):
        x = best_take(A, word, want, n=5, length=1.08 if word != 'Ten!' else 1.0)
        parts += [norm(x) * gain, silence(0.46)]
    return A, 'Eight... nine... ten!', np.concatenate(parts[:-1])


def gen_a2():
    return A, 'Ready or not, here I come!', best_take(A, 'Ready or not, here I come!', 'ready or not here i come', n=6, length=0.95, gap=0.12)


def gen_a3():
    return A, "Where'd he go?", best_take(A, "Where'd he go?", "where'd he go", n=6, length=1.0)


def gen_a4():   # the bait, said loud enough for the whole street to hear
    t = "Man, I'm starving. Guess I'll get pizza by myself."
    return A, t, best_take(A, t, "man i'm starving guess i'll get pizza by myself", n=8, length=0.95, gap=0.16)


def gen_b1():   # B can't help himself
    return B, 'Wait! I want pizza!', best_take(B, 'Wait! I want pizza!', 'wait i want pizza', n=8, length=0.9, gap=0.08)


def gen_a5():   # "Found you."  (smug). Piper can mumble this one, so try a few spellings and keep what Whisper hears best
    best = None
    for text in ('Found you.', 'Found you!', 'Found ya.', 'Found you...'):
        for length in (1.0, 1.12):
            x = best_take(A, text, 'found you', n=4, length=length)
            h = toks(heard(x)); sc = ('found' in h) + ('you' in h or 'ya' in h) - 0.3 * max(0, len(h) - 2)
            print(f'  {text!r} {length}: heard {h} -> {sc}')
            if best is None or sc > best[0]: best = (sc, x)
    return A, 'Found you.', best[1]


LINES = {'a1': gen_a1, 'a2': gen_a2, 'a3': gen_a3, 'a4': gen_a4, 'b1': gen_b1, 'a5': gen_a5}
only = [a for a in sys.argv[3:] if not a.startswith('--')]
meta = json.load(open(f'{OUT}/lines.json')) if only and os.path.exists(f'{OUT}/lines.json') else {}
for name, gen in LINES.items():
    if only and name not in only: continue
    voice, text, x = gen()
    save(name, x); meta[name] = {'voice': voice, 'text': text}
json.dump(meta, open(f'{OUT}/lines.json', 'w'))
post()
