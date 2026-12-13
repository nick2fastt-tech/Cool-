"""AI voiceover for the Sprint Track promo: one wav per line plus word timings (for the captions).

usage: python3 voice.py <piper voices dir> <out dir> [voice]
"""
import json
import os
import subprocess
import sys
import wave

import numpy as np
from scipy.signal import resample_poly

SR = 48000
VDIR, OUT = sys.argv[1], sys.argv[2]
VOICE = sys.argv[3] if len(sys.argv) > 3 else 'en_US-ryan-high'
os.makedirs(OUT, exist_ok=True)

# id: (text spoken, caption text, length scale)
LINES = {
    'v1': ("I'm making a track and field game on Roblox. It's called Sprint Track.", None, 0.92),
    'v2': ("If you wanna check it out, here's the account.", None, 0.92),
    'v3': ("Right now there are four races. The sixty, the hundred, the two hundred, and the four hundred meter.", None, 0.9),
    'v4': ("Switch between left and right to sprint, and keep an eye on your stamina.", None, 0.92),
    'v5': ("After every race, a countdown sends you straight to the next one.", None, 0.92),
    'v6': ("You get live splits, your personal best, and the world record, right on screen.", None, 0.92),
    'v7': ("Here's the two hundred.", None, 0.92),
    'v8': ("My best is eighteen point three two. Let's see if I can beat it.", None, 0.92),
    'v9': ("New personal best! Seventeen point two two!", None, 0.88),
    'v10': ("Updates are every week!", None, 0.92),
}


def tts(text, length):
    tmp = f'{OUT}/_tmp.wav'
    subprocess.run([sys.executable, '-m', 'piper', '-m', f'{VDIR}/{VOICE}.onnx', '--length-scale', str(length), '-f', tmp],
                   input=text.encode(), check=True, capture_output=True)
    with wave.open(tmp) as w:
        x, rate = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768, w.getframerate()
    os.remove(tmp)
    x = resample_poly(x, SR, rate)
    e = np.abs(x) > 0.015
    a, b = np.argmax(e), len(e) - np.argmax(e[::-1])
    return x[max(0, a - int(0.03 * SR)): min(len(x), b + int(0.1 * SR))]


def main():
    from faster_whisper import WhisperModel
    model = WhisperModel('medium.en', device='cpu', compute_type='int8')
    info = {}
    for k, (text, _, length) in LINES.items():
        x = tts(text, length)
        with wave.open(f'{OUT}/{k}.wav', 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())
        pad = np.concatenate([np.zeros(16000), resample_poly(x, 1, 3), np.zeros(16000)]).astype(np.float32)
        segs, _ = model.transcribe(pad, language='en', word_timestamps=True, beam_size=5, initial_prompt='Sprint Track, Roblox, PB.')
        words = [{'w': wd.word.strip(), 's': round(wd.start - 1, 3), 'e': round(wd.end - 1, 3)} for s in segs for wd in s.words]
        info[k] = {'text': text, 'dur': round(len(x) / SR, 3), 'words': words}
        print(k, info[k]['dur'], ' '.join(w['w'] for w in words))
    json.dump(info, open(f'{OUT}/lines.json', 'w'), indent=1)


main()
