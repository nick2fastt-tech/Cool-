"""Looks at the finished film from start to end: check.py film.mp4 sheet.jpg.   Every picture is decoded; reports size, length, broken pictures, stops, black parts, one-picture glitches and loudness."""
import sys, os, subprocess, json
import numpy as np
from concurrent.futures import ThreadPoolExecutor
F, SHEET = sys.argv[1:3]; ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')); ALL = 'op1 op2 op3 op4 sky hq1 mall1 dusk clean blip mall2 fight1 low flight lair chase robot throne free deliver morning credits_a post'.split()
j = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', F], capture_output=True, text=True).stdout); v, a = j['streams'][:2]; N = int(v['nb_frames']); D = float(j['format']['duration']); print(f"{v['codec_name']} {v['width']}x{v['height']} {v['r_frame_rate']} {N} pictures, {int(D // 60)}:{D % 60:05.2f}, sound {a['codec_name']} {a['sample_rate']} {float(a['duration']):.2f} s, {int(j['format']['size']) / 2 ** 20:.1f} MiB (limit 400)")
P = 4; cut = [round(i * N / P) for i in range(P + 1)]; ALL += 'base city home signal'.split() if N > 51000 else []
def part(i):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-threads', '1', '-ss', f'{cut[i] / 24:.5f}', '-i', F, '-an', '-frames:v', str(cut[i + 1] - cut[i]), '-vf', 'scale=64:36:flags=area,format=gray', '-f', 'rawvideo', '-'], capture_output=True); return np.frombuffer(p.stdout, np.uint8).reshape(-1, 36, 64), p.stderr.decode()[-300:]
def clock(n): s = n / 24; return f'{int(s // 60)}:{s % 60:05.2f}'
with ThreadPoolExecutor(P) as ex: R = list(ex.map(part, range(P)))
V = np.concatenate([r[0] for r in R]).astype(np.int16); print('decoded', len(V), 'errors:', [r[1] for r in R if r[1]] or 'none')
d = np.r_[99, np.abs(np.diff(V, axis=0)).mean((1, 2))]; b = V.mean((1, 2))
def runs(m, k): x = np.flatnonzero(np.diff(np.r_[0, m.astype(int), 0])); return [(s, e) for s, e in zip(x[::2], x[1::2]) if e - s >= k]
print('black:', [f'{clock(s)} for {(e - s) / 24:.1f} s' for s, e in runs(b < 17.2, 24)]); print('standing still:', [f'{clock(s)} for {(e - s) / 24:.1f} s' for s, e in runs((d < 0.002) & (b > 18), 24)])
g = [n for n in range(1, len(V) - 1) if d[n] > 12 and d[n + 1] > 12 and np.abs(V[n - 1] - V[n + 1]).mean() < 4]; print('one-picture glitches:', [clock(n) for n in g] or 'none')
ofs = 0; miss = []
for s in ALL:
    n = int(open(f'{ROOT}/build/film/out/{s}/frames.txt').read()); miss += [] if ofs == 0 or d[max(0, ofs - 1):ofs + 2].max() > .3 or b[ofs] < 18 else [s]; ofs += n
print('scene list adds up to', ofs, 'pictures; film has', len(V), '| scene starts without a visible change:', miss or 'none')
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', F, '-vn', '-ac', '1', '-ar', '12000', '-f', 'f32le', '-'], capture_output=True).stdout, np.float32); q = 20 * np.log10(np.sqrt((x[:len(x) // 60000 * 60000].reshape(-1, 60000) ** 2).mean(1)) + 1e-6); print('loudness every 5 s: middle', round(float(np.median(q)), 1), 'dB; quiet parts:', [clock(i * 120) for i in np.flatnonzero(q < -45)])
T = np.linspace(20, D - 8, 70); os.makedirs(f'{ROOT}/tmp/fs', exist_ok=True)
def one(i): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-threads', '1', '-ss', f'{T[i]:.2f}', '-i', F, '-frames:v', '1', '-vf', f"scale=240:-1,drawtext=text='{int(T[i] // 60)}\\:{int(T[i] % 60):02d}':x=4:y=4:fontsize=15:fontcolor=yellow:box=1:boxcolor=black", f'{ROOT}/tmp/fs/{i:03d}.jpg'])
with ThreadPoolExecutor(4) as ex: list(ex.map(one, range(70)))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{ROOT}/tmp/fs/%03d.jpg', '-vf', 'tile=10x7', '-frames:v', '1', SHEET])
