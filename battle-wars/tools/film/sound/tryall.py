"""Plays every cue once at a typical length and measures it: loudness, balance, silence at the ends, notes per second."""
import sys, time, warnings
warnings.filterwarnings('ignore')
import soundfile as sf
from score import *
LEN = dict(flight_calm=34, flight_joy=20, flight_city=17, launch=2.8, power_up=4.5, sleigh_reveal=14, castle_reveal=14, danger_rise=6, fight_one=52, fight_go=22, chase=30, chase_fun=26, crash=6, sting_low=6, bleak_theme=24, sneak=17, quozz_march=29, tiny=9, tender=30, gentle=20, farewell=22, low_theme=29, message=34, walk_home=24, hope_small=7, hope_rise=20, resolve=6, resolve_big=7.6, shine=9, mess=30, scramble=22, awkward=8, waiting=20, waiting_soft=13, decide=71.5, clean_fast=6.3, mystery_end=7, mystery_star=40, time_stops=13, mall_joy=34, morning=14, morning_joy=20, finale_soft=20, finale=9, win_small=5, go=6, title=9.2)
names = sys.argv[2].split(',') if len(sys.argv) > 2 else list(TAB)
for n in names:
    t = time.time(); x, c = render(n, LEN[n]); m = x.mean(1); f = np.abs(np.fft.rfft(m * np.hanning(len(m)))) ** 2; q = np.fft.rfftfreq(len(m), 1 / SR); tot = f.sum(); b = [f[(q >= a) & (q < z)].sum() / tot for a, z in ((0, 120), (120, 500), (500, 2000), (2000, 6000), (6000, 24000))]
    e = np.sqrt(np.convolve(m ** 2, np.ones(4800) / 4800, 'same')[::2400]); e = 20 * np.log10(e + 1e-6); d = int(c.D * 20); body = e[:d]
    print(f"{n:14s} {c.D:5.1f}s bpm {c.bpm:5.1f} beats {c.n:3d} notes/s {len(c.ev) / c.D:5.1f} peak {20 * np.log10(np.abs(x).max()):5.1f} lufs {lufs(x[:int(c.D * SR)]):6.1f}  low {b[0]:.2f} lowmid {b[1]:.2f} mid {b[2]:.2f} high {b[3]:.3f} air {b[4]:.4f}  level start {body[:10].mean():.0f} mid {np.median(body):.0f} end {body[-10:].mean():.0f} min {body.min():.0f}  {time.time() - t:.1f}s", flush=True)
    sf.write(f'{sys.argv[1]}/{n}.wav', x, SR, subtype='PCM_16')
