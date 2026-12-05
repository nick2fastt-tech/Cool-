"""Dialogue for the game night short: Piper voices, trimmed to 48 kHz, best take picked by Whisper, a drunk giggle built
from the drunk guy's own voice, and party walla (short phrases and laughs from every other voice).

usage: python3 voices.py <voices_dir> <out_dir>          generate every line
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
G, L, D = 'en_US-joe-medium', 'en_US-hfc_female-medium', 'en_US-hfc_male-medium'   # the gamer, the lady, the drunk guy
from scipy.signal import butter, sosfilt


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


def giggle(voice, text, base, gaps, keep=0.55, fall=0.04, seed=3, inhale=0.2):
    """A laugh/giggle from the speaker's own syllables, re-timed into a laugh rhythm with a high, falling pitch."""
    x = trim(tts(voice, text, 0.8, 0.9), 0.02, 0.05)
    keep_ = keep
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
    n = len(segs)
    for k, (a, b) in enumerate(segs):
        L = b - a; keep = max(12, int(L * (keep_ if k < n - 1 else 0.9)))   # short punchy 'ha's
        idx = np.linspace(a, a + keep - 1, keep).astype(int)
        base_k = base * (1 - fall * k)                              # starts high, falls through the laugh
        u = np.linspace(0, 1, keep)
        f = base_k * (1.08 - 0.22 * u) * (1 + 0.03 * np.sin(u * 20))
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
    m = int(0.32 * SR); u = np.linspace(0, 1, m); nz = np.random.default_rng(seed).standard_normal(m)
    inh = sosfilt(butter(2, [500, 2600], btype='band', fs=SR, output='sos'), nz) * (u ** 1.2) * (1 - np.clip((u - 0.85) / 0.15, 0, 1))
    y = np.concatenate([y / np.abs(y).max(), np.zeros(int(0.05 * SR)), inhale * inh / np.abs(inh).max()])
    return y




def slur(x, stretch=1.1, wobble=0.05, breath=0.08, seed=5):
    """Drunk delivery: WORLD re-synthesis a bit slower, with a lazy wandering pitch and a breathier voice."""
    f0, t = pw.harvest(x, SR, f0_floor=60, f0_ceil=450, frame_period=5)
    sp = pw.cheaptrick(x, f0, t, SR); ap = pw.d4c(x, f0, t, SR)
    n = int(len(f0) * stretch); src = np.linspace(0, len(f0) - 1, n)
    i0 = np.floor(src).astype(int); i1 = np.minimum(i0 + 1, len(f0) - 1); fr = (src - i0)[:, None]
    f = np.where((f0[i0] > 0) & (f0[i1] > 0), f0[i0] * (1 - fr[:, 0]) + f0[i1] * fr[:, 0], f0[i0])
    u = np.arange(n) * 0.005; rng = np.random.default_rng(seed)
    f = f * (1 + wobble * np.sin(2 * np.pi * 2.3 * u + 1) + 0.5 * wobble * np.sin(2 * np.pi * 5.1 * u)) * (1 + 0.01 * rng.standard_normal(n))
    spn = sp[i0] * (1 - fr) + sp[i1] * fr; apn = np.clip(ap[i0] * (1 - fr) + ap[i1] * fr + breath, 0, 1)
    return pw.synthesize(np.ascontiguousarray(f), np.ascontiguousarray(spn), np.ascontiguousarray(apn), SR, 5)


def cut_into_word(x, word, keep):
    """Cut the line `keep` seconds into `word` (an interrupted, bleeped-by-the-edit ending)."""
    ws = [w for s in transcribe(x, True) for w in s.words if toks(w.word) == [word]]
    assert ws, f'{word!r} not heard'
    return fade_cut(x, ws[-1].start + keep)


if '--post' in sys.argv:
    post(); sys.exit()

ONLY = next((a.split('=', 1)[1].split(',') for a in sys.argv if a.startswith('--only=')), None)
meta = json.load(open(f'{OUT}/lines.json')) if ONLY else {}
want = lambda name: ONLY is None or name in ONLY
def put(name, x, voice, text, **kw):
    save(name, x); meta[name] = dict(voice=voice, text=text, **kw)
def first_word(x, word, pad=0.07):
    ws = [w for s_ in transcribe(x, True) for w in s_.words if toks(w.word) == [word]]
    assert ws, f'{word!r} not heard'
    return fade_cut(x, ws[0].end + pad)

# the lady
if want('l1'):
    x = best_take(L, "This is what's keeping you from getting your grades up?", "this is what's keeping you from getting your grades up", n=7, gap=0.16, punct='?', rising=True)
    put('l1', x, L, "This is what's keeping you from getting your grades up?")
if want('l2'):
    hm = stretch_vowel(trim(tts(L, '[[ˈm]].', 1.4), 0.0, 0.0), 0.5, 214, 192, 0.35)
    hm = np.concatenate([0.25 * norm(sosfilt(butter(2, [700, 2500], btype='band', fs=SR, output='sos'), np.random.default_rng(2).standard_normal(int(0.07 * SR)))) * np.linspace(0, 1, int(0.07 * SR)) ** 1.5 * np.abs(hm).max(), hm])   # the breathy 'h' of 'hmm'
    ok = best_take(L, 'Okay.', 'okay', n=4, length=1.08)
    put('l2', np.concatenate([hm * 0.8, silence(0.28), ok]), L, 'Hmm... okay.', parts={'hmm': 0.0, 'okay': round((len(hm) + int(0.28 * SR)) / SR, 3)})
if want('l3'): put('l3', best_take(L, "Don't come crying to me when you fail.", "don't come crying to me when you fail", n=6, gap=0.15), L, "Don't come crying to me when you fail.")
if want('l4'): put('l4', best_take(L, 'Oh no. You gotta leave, dude.', 'oh no you gotta leave dude', n=6, gap=0.16), L, 'Oh no, you gotta leave, dude.')

# the gamer
if want('g1'): put('g1', best_take(G, 'Yes.', 'yes', n=4, length=1.1), G, 'Yes.')
if want('g2'):
    x = best_take(G, 'You mother father!', 'you mother father', n=6, length=0.95)
    put('g2', cut_into_word(x, 'father', 0.085), G, 'You motha f-')

# the drunk guy
# (single interjections are unstable in TTS, so each 'huh' is cut from a longer phrase)
def huh_take(text, punct, n=10):
    best = None
    texts = text if isinstance(text, list) else [text]
    for k in range(n):
        x = trim(tts(D, texts[k % len(texts)]))
        ws = [w for s_ in transcribe(x, True) for w in s_.words if toks(w.word) == ['huh']]
        if not ws: continue
        y = slur(fade_cut(x, ws[0].end + 0.12), 1.04, 0.02, 0.03); h = heard(y)
        h2 = heard(np.concatenate([silence(0.5), y, silence(0.5)]))   # must also read as "huh" with room around it
        sc = (toks(h) == ['huh']) + (toks(h2) == ['huh']) + 0.5 * (punct in h)
        print(f'    huh {text!r} take {k}: {sc} heard {h!r}')
        if best is None or sc > best[0]: best = (sc, y)
        if sc >= 2.5: break
    return best[1]
if want('d1'): put('d1', huh_take('Huh? What?', '?'), D, 'Huh?')
if want('d2'): put('d2', huh_take(['Huh! Look at this.', 'Huh! Check this out.', 'Huh! Hey, look.', 'Huh! Whoa.'], '!', n=16), D, 'Huh!')
if want('d3'): put('d3', slur(best_take(D, 'Come on! That was my mac and cheese!', 'come on that was my mac and cheese', n=6, gap=0.18), 1.06, 0.05), D, 'Come on! That was my mac and cheese!')
if want('dg1'): put('dg1', giggle(D, 'Heh! Heh! Heh! Heh! Heh! Heh! Heh!', 205, [0.05, 0.055, 0.05, 0.06, 0.07, 0.08, 0.1], keep=0.5, fall=0.035, seed=11, inhale=0.25), D, '(giggles)')
if want('dg2'): put('dg2', giggle(D, 'Heh! Heh! Heh! Heh!', 225, [0.05, 0.05, 0.06, 0.09], keep=0.5, fall=0.04, seed=12, inhale=0.15), D, '(giggles)')
if want('dg3'): put('dg3', giggle(D, 'Heh! Heh! Heh!', 190, [0.06, 0.07, 0.1], keep=0.55, fall=0.05, seed=13, inhale=0.0), D, '(giggles)')

json.dump(meta, open(f'{OUT}/lines.json', 'w'))
post()

if ONLY: sys.exit()
# party walla: everybody else at the party (kept out of talk.js; the mix scatters these quietly behind the dialogue)
W = os.path.join(OUT, 'walla'); os.makedirs(W, exist_ok=True)
others = ['en_US-amy-medium', 'en_US-kristin-medium', 'en_US-lessac-medium', 'en_US-ryan-high', 'en_US-hfc_male-medium',
          'en_US-john-medium', 'en_US-bryce-medium']
phrases = ['No way, dude!', "That's crazy.", 'Did you see that?', 'Bro, come on!', 'I love this song!', "Where'd the chips go?",
           'Oh my god.', 'Wait, wait, wait.', 'For real?', 'Pass me a cup.', 'You gotta try this.', 'Turn it up!', 'Nah, nah, nah.',
           'She said what?', 'Yo, this is my jam!', "Okay, okay, I'm dancing.", 'Who brought the speaker?', "I'm so full.",
           "That's what I'm saying!", 'Shut up, no.', 'Hold my drink.', 'Ayy!']
for i, p in enumerate(phrases):
    v = others[i % len(others)]
    y = trim(tts(v, p, float(np.random.default_rng(i).uniform(0.9, 1.1))))
    save(f'walla/w{i:02d}', y)
for i, v in enumerate(others):
    save(f'walla/laugh{i}', giggle(v, 'Ha! Ha! Ha! Ha! Ha!', 230 if v in others[:3] else 150, [0.07, 0.075, 0.085, 0.1, 0.12], keep=0.6, seed=20 + i, inhale=0.12))
print('walla done')
