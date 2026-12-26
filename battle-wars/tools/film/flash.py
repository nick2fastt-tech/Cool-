"""Looks through finished pictures for things that are wrong for a single picture: flashes, people who blink in or out, a wrong first picture after a cut.
flash.py <scene> [<scene>…]"""
import sys, os, glob, subprocess, json
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')); W, H = 256, 144
def frames(scene):
    for f in sorted(glob.glob(f'{ROOT}/build/film/out/{scene}/[0-9]*.mkv')):
        if 'part' in f: continue
        p = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-threads', '1', '-i', f, '-vf', f'scale={W}:{H}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE); b = p.stdout.read(); p.wait(); a = np.frombuffer(b, np.uint8).reshape(-1, H, W, 3); i0 = int(os.path.basename(f)[:6])
        for i in range(len(a)): yield i0 + i, a[i].astype(np.int16)
def blocks(d): return d.reshape(H // 16, 16, W // 16, 16, 3).mean((1, 3)).max(-1)  # the change in every field of 16 x 16
for sc in sys.argv[1:]:
    P = []; D = {}; out = []; cuts = set(); c = f'{ROOT}/build/film/cues/{sc}.json'
    if os.path.exists(c): cuts = {int(round(t * 24)) for t in json.load(open(c)).get('cuts', [])}
    last = None; hist = []
    for k, f in frames(sc):
        if last is not None and k == last + 1:
            hist.append((k, f))
            if len(hist) > 4: hist.pop(0)
            if len(hist) == 4:  # a b c d: b is odd when it differs from both neighbours but these are alike; c the same way
                (ka, a), (kb, b), (kc, c_), (kd, d) = hist; ab, bc, ac, cd = (blocks(np.abs(x - y)) for x, y in ((a, b), (b, c_), (a, c_), (c_, d))); one = np.minimum(ab, bc) - 1.6 * ac - 6; m = one.max()
                if m > 5 and ab.mean() < 25: q = np.unravel_index(one.argmax(), one.shape); out.append((kb, 'one picture differs', m, q))
                cutab = ab.mean() > 18 or kb in cuts
                if cutab: x = bc - 3.0 * cd - 5; m = x.max(); (out.append((kb, 'first picture after a cut differs', m, np.unravel_index(x.argmax(), x.shape))) if m > 5 and bc.mean() < 18 else None)
                if cd.mean() > 18 or kd in cuts: x = bc - 3.0 * ab - 5; m = x.max(); (out.append((kc, 'last picture before a cut differs', m, np.unravel_index(x.argmax(), x.shape))) if m > 5 and ab.mean() < 18 and bc.mean() < 18 else None)
        else: hist = [(k, f)]
        last = k
    print(f'== {sc}: {last + 1 if last is not None else 0} pictures, {len(out)} findings', flush=True)
    for k, w, m, q in out[:60]: print(f'  {k} ({k / 24:.2f} s) {w}: {m:.0f} at x {(q[1] + 0.5) / (W // 16):.2f} y {(q[0] + 0.5) / (H // 16):.2f}')
