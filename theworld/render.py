"""Render one THE WORLD visualizer video.

    python3 render.py SANDS                  # full video into OUT_DIR
    python3 render.py SANDS --still 12       # one frame as JPG (for checking)
    python3 render.py SANDS --clip 10 20     # a test clip

Build the layers once first: matte.py, then build_sky.py, then build_earth.py.

Layers: generated sky (cover in the middle), atmosphere glow, rotating Earth,
figure, title, PA label. Stars glow and twinkle and the bloom follows the kick.
SANDS fades in (stars, then Earth, then figure, then title). CROWN OF THORNS
eases the Earth to a stop and lets the stars settle back to the cover.
"""
import sys
import time
import subprocess
import numpy as np
import cv2
from common import *

SONGS_DIR = os.environ.get('SONGS_DIR', '/home/user/Cool-/Nick - WAVs (Mixed)')
OUT_DIR = os.environ.get('OUT_DIR', '/home/user/Cool-/THE WORLD - YouTube')
REV_SECONDS = 180.0            # one turn of the Earth every 3 minutes
OMEGA = 360.0 / REV_SECONDS    # deg/s
LON0 = 100.0                   # longitude under the figure at t=0 (deg E)
FIRST, LAST = 'SANDS', 'CROWN OF THORNS'
LAST_OUTRO = 240.6             # CROWN OF THORNS: outro starts, Earth begins to slow
LAST_TAIL = 3.0                # seconds of stillness after the last song ends


def ease(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)


# ---------------------------------------------------------------- static data
class Static:
    def __init__(self):
        sky = load('sky.npy')
        glow = load('glow.npy')
        self.sky, self.glow = sky, glow
        self.man_a = load('man_a.npy')
        self.man_rgb = load('man_rgb.npy')
        self.title_a = load('title_a.npy')
        self.title_rgb = load('title_rgb.npy')
        self.pa_a = load('pa_a.npy')
        self.pa_rgb = load('pa_rgb.npy')
        g = np.load(cache('earth_geom.npz'))
        self.y0, self.y1, self.x0, self.x1 = [int(v) for v in g['box']]
        self.wt = int(g['wt'])
        self.map_x0 = g['map_x0']
        self.map_y = g['map_y']
        self.day = np.load(cache('tex_day.npy')).astype(np.float32)
        self.day = grade(self.day)
        self.aux = np.load(cache('tex_aux.npy')).astype(np.float32)
        self._lighting(g['L'], g['z'], g['E'])
        bx = (slice(self.y0, self.y1), slice(self.x0, self.x1))
        self.bx = bx
        self.box_man_a = np.ascontiguousarray(self.man_a[bx])[..., None]
        self.box_man_rgb = np.ascontiguousarray(self.man_rgb[bx])
        self.box_pa_a = np.ascontiguousarray(self.pa_a[bx])[..., None]
        self.box_pa_rgb = np.ascontiguousarray(self.pa_rgb[bx])
        self.sub_man = sub_box(self.box_man_a[..., 0] > 0.002)
        self.sub_pa = sub_box(self.box_pa_a[..., 0] > 0.002)
        self._shadow()
        self.l_surf_amb = (self.l_surf + self.amb).astype(np.float32)
        self.cloud_rgb = (self.l_cloud * 0.97 + self.amb * 0.6).astype(np.float32)
        self.shadow_T = (self.shadow * self.T).astype(np.float32)
        self.gold = np.array([1.0, 0.76, 0.40], np.float32)
        # plate: everything static, the Earth box left as sky + glow
        p = sky + glow
        outside = np.ones(self.man_a.shape, np.float32)
        outside[bx] = 0
        over(p, self.title_rgb, self.title_a, 1.0)
        over(p, self.man_rgb, self.man_a * outside, 1.0)
        self.dither = (np.random.default_rng(5).random((OUT_H, OUT_W, 1), np.float32) - 0.5) / 255.0
        p += self.dither
        self.plate = p
        # glow band rows (for the beat pulse)
        rows = np.where(glow.max((1, 2)) > 0.004)[0]
        self.gy0, self.gy1 = int(rows.min()), int(rows.max()) + 1
        self.glow_band = np.ascontiguousarray(glow[self.gy0:self.gy1])
        st = np.load(cache('stars.npz'))
        self.s_peak, self.s_size, self.s_cyx = st['peak'], st['size'], st['cyx']
        keep = self.s_peak[st['labs']] > 0.12          # faint dust stays still
        self.s_idx, self.s_lab = st['idx'][keep], st['labs'][keep]
        self.s_val = st['vals'][keep].astype(np.float32)
        self._star_params()

    def _lighting(self, L, z, E):
        D = smoothstep(-0.025, 0.11, L)                     # surface in sunlight
        Dc = smoothstep(-0.06, 0.09, L)                     # cloud tops stay lit longer
        bright = 0.80 + 0.28 * smoothstep(0.05, 0.6, L)
        twi = np.exp(-((L - 0.01) / 0.05) ** 2)             # sunset band
        sun = np.array([1.0, 0.985, 0.96], np.float32)
        warm = np.array([1.0, 0.55, 0.30], np.float32)
        tws = (twi * 0.35)[..., None]
        twc = (twi * 0.85)[..., None]
        self.l_surf = ((bright * D)[..., None] * (sun * (1 - tws) + warm * tws)).astype(np.float32)
        self.l_cloud = ((bright * Dc)[..., None] * (sun * (1 - twc) + warm * twc)).astype(np.float32)
        self.night = (1 - smoothstep(-0.05, 0.06, L)).astype(np.float32)[..., None]
        self.amb = np.array([0.040, 0.055, 0.095], np.float32)
        zz = np.maximum(z, 0.010)
        T = np.exp(-0.030 / zz)
        haze_amt = (1 - T) * (0.40 + 0.60 * smoothstep(-0.12, 0.10, L))
        self.T = T[..., None].astype(np.float32)
        self.haze = (haze_amt[..., None] * np.array([0.60, 0.80, 1.0], np.float32) * 1.08).astype(np.float32)
        self.e_alpha = smoothstep(-1.0, -5.0, E).astype(np.float32)[..., None]

    def _shadow(self):
        """Soft contact shadow under the shoes (fixed in screen space)."""
        foot = (self.box_man_a[..., 0] > 0.5).astype(np.float32)
        h, w = foot.shape
        rows = np.arange(h)[:, None]
        bottom = np.where(foot.any(0), h - 1 - np.argmax(foot[::-1], 0), -1)
        band = ((rows <= bottom[None, :]) & (rows >= bottom[None, :] - 7) & (bottom[None, :] > 0)).astype(np.float32)
        sh = cv2.GaussianBlur(np.roll(band, 4, axis=0), (0, 0), sigmaX=9, sigmaY=3.5)
        sh2 = cv2.GaussianBlur(np.roll(band, 6, axis=0), (0, 0), sigmaX=26, sigmaY=8)
        self.shadow = (1 - np.clip(sh * 0.75 + sh2 * 0.35, 0, 0.8))[..., None].astype(np.float32)

    def _star_params(self):
        n = len(self.s_peak)
        rng = np.random.default_rng(99)
        pk = np.clip(self.s_peak, 0, 1)
        self.tw_amp = ((0.10 + 0.42 * smoothstep(0.05, 0.6, pk)) * (0.6 + 0.8 * rng.random(n))).astype(np.float32)
        self.tw_f1 = (0.06 + 0.30 * rng.random(n)).astype(np.float32)
        self.tw_f2 = (0.16 + 0.45 * rng.random(n)).astype(np.float32)
        self.tw_p1 = (rng.random(n) * 2 * np.pi).astype(np.float32)
        self.tw_p2 = (rng.random(n) * 2 * np.pi).astype(np.float32)
        hid = np.where((pk > 0.25) & (self.s_size >= 4))[0]
        self.h_id = hid
        self.h_y = np.clip((self.s_cyx[hid, 0] / 4).astype(int), 0, OUT_H // 4 - 1)
        self.h_x = np.clip((self.s_cyx[hid, 1] / 4).astype(int), 0, OUT_W // 4 - 1)
        self.h_w = (pk[hid] ** 1.5 * np.sqrt(self.s_size[hid] / 10.0)).astype(np.float32)
        self.sparkle_ids = np.where((pk > 0.5) & (self.s_size >= 8))[0]
        # cross-shaped sparkle sprite (diffraction spikes)
        r = 60
        yy, xx = np.mgrid[-r:r + 1, -r:r + 1].astype(np.float32)
        spike = np.exp(-np.abs(yy) / 1.1) * np.exp(-np.abs(xx) / 18.0) + np.exp(-np.abs(xx) / 1.1) * np.exp(-np.abs(yy) / 18.0)
        core = np.exp(-(xx * xx + yy * yy) / (2 * 2.2 ** 2))
        halo = np.exp(-(xx * xx + yy * yy) / (2 * 9.0 ** 2)) * 0.25
        spr = spike * 0.8 + core + halo
        self.sprite = (spr[..., None] * np.array([0.82, 0.90, 1.0], np.float32)).astype(np.float32)


S = None


def sub_box(mask):
    ys, xs = np.where(mask)
    return (slice(int(ys.min()), int(ys.max()) + 1), slice(int(xs.min()), int(xs.max()) + 1))


def over(frame, rgb, a, k):
    if k <= 0:
        return
    aa = a[..., None] * k if a.ndim == 2 else a * k
    frame *= 1 - aa
    frame += rgb * aa


def grade(day):
    """Push NASA's natural colours toward the cover's vivid blue/green."""
    lum = day @ LUM
    d = lum[..., None] + (day - lum[..., None]) * 1.30
    d = d * np.array([0.90, 1.03, 1.20], np.float32) + np.array([0.0, 0.010, 0.040], np.float32)
    return (np.clip(d, 0, None) ** 0.92).astype(np.float32)


# ---------------------------------------------------------------- earth
def earth(theta_deg):
    st = S
    shift = (LON0 + 180.0 - 90.0 - theta_deg) / 360.0 * st.wt
    mx = st.map_x0 + np.float32(shift % st.wt)
    np.mod(mx, st.wt, out=mx)
    day = cv2.remap(st.day, mx, st.map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    aux = cv2.remap(st.aux, mx, st.map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    c = np.clip((aux[..., 1:2] - 0.10) * (1 / 0.78), 0, 1)
    col = day
    col *= st.l_surf_amb
    city = aux[..., 0:1] * 1.7
    city += aux[..., 3:4] * 0.45
    city *= st.night
    city *= 1 - 0.75 * c
    col += city * st.gold
    cl = st.cloud_rgb - col
    cl *= c
    col += cl
    col *= st.shadow_T
    col += st.haze
    return col


# ---------------------------------------------------------------- per-frame pieces
def add_stars(frame, t, amt):
    st = S
    g = st.tw_amp * (0.65 * np.sin(2 * np.pi * st.tw_f1 * t + st.tw_p1) + 0.35 * np.sin(2 * np.pi * st.tw_f2 * t + st.tw_p2))
    g *= amt
    flat = frame.reshape(-1, 3)
    flat[st.s_idx] += st.s_val * g[st.s_lab][:, None]
    return g


def add_halos(frame, g, amt, pulse):
    """Soft glow around bright stars, breathing with each star and the beat."""
    st = S
    w = st.h_w * (1 + g[st.h_id] * 1.4) * amt * (0.55 + 0.9 * pulse)
    low = np.zeros((OUT_H // 4, OUT_W // 4), np.float32)
    np.add.at(low, (st.h_y, st.h_x), w)
    low = cv2.GaussianBlur(low, (0, 0), 2.0) * 0.16 + cv2.GaussianBlur(low, (0, 0), 6.0) * 0.10
    low3 = low[..., None] * np.array([0.55, 0.72, 1.0], np.float32)
    up = cv2.resize(low3, (OUT_W, OUT_H), interpolation=cv2.INTER_LINEAR)
    cv2.add(frame, up, dst=frame)


def add_sparkles(frame, t, events):
    st = S
    for (t0, sid, dur, k) in events:
        u = (t - t0) / dur
        if 0 <= u <= 1:
            env = np.sin(np.pi * u) ** 2 * k
            cy, cx = st.s_cyx[sid]
            cy, cx = int(round(cy)), int(round(cx))
            r = st.sprite.shape[0] // 2
            ya, yb, xa, xb = max(cy - r, 0), min(cy + r + 1, OUT_H), max(cx - r, 0), min(cx + r + 1, OUT_W)
            if yb > ya and xb > xa:
                frame[ya:yb, xa:xb] += st.sprite[ya - cy + r:yb - cy + r, xa - cx + r:xb - cx + r] * env


def make_sparkles(dur, seed, stop=None):
    rng = np.random.default_rng(seed)
    ev, t = [], 1.0
    end = (stop if stop is not None else dur) - 1.5
    while True:
        t += rng.exponential(1.7)
        if t > end:
            break
        ev.append((t, int(rng.choice(S.sparkle_ids)), 0.7 + 0.6 * rng.random(), 0.35 + 0.45 * rng.random()))
    return ev


def compose(t, o):
    """o: theta, fade (sky, earth, fig, title), star_amt, pulse, sparkles"""
    st = S
    fade = o.get('fade')
    pulse = o.get('pulse', 0.0)
    amt = o.get('star_amt', 1.0)
    if fade is None:
        frame = st.plate.copy()
        a_sky = a_earth = a_fig = a_title = 1.0
    else:
        # 'lights up' reveal: the figure, title and planet block the stars
        # from the start as dark silhouettes, then their light comes up.
        a_sky, a_earth, a_fig, a_title = fade
        frame = st.sky * a_sky + st.glow * a_earth
        frame += st.dither
        over(frame, st.title_rgb * a_title, st.title_a, 1.0)
        outside = np.ones(st.man_a.shape, np.float32)
        outside[st.bx] = 0
        over(frame, st.man_rgb * a_fig, st.man_a * outside, 1.0)
    if amt > 0:
        g = add_stars(frame, t, amt * a_sky)
        add_halos(frame, g, amt * a_sky, pulse)
    if pulse > 0:
        frame[st.gy0:st.gy1] += st.glow_band * (0.14 * pulse * a_earth)
    if o.get('sparkles'):
        add_sparkles(frame, t, o['sparkles'])
    box = frame[st.bx]
    e = earth(o['theta'])
    if a_earth < 1:
        e *= a_earth
    e -= box
    e *= st.e_alpha
    box += e
    m, p = st.sub_man, st.sub_pa
    if a_fig >= 1:
        over(box[m], st.box_man_rgb[m], st.box_man_a[m], 1.0)
    else:
        over(box[m], st.box_man_rgb[m] * a_fig, st.box_man_a[m], 1.0)
    over(box[p], st.box_pa_rgb[p], st.box_pa_a[p], a_title)
    return frame


def to8(frame):
    return cv2.convertScaleAbs(frame, alpha=255.0)


# ---------------------------------------------------------------- song timing
def probe_duration(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                         capture_output=True, text=True).stdout
    return float(out.strip())


def beat_envelope(path, n_frames):
    """Kick/bass envelope per video frame, 0..1, fast attack, slow release."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', '12000',
                          '-af', 'lowpass=f=140,lowpass=f=140', '-f', 'f32le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, np.float32)
    hop = 12000 / FPS
    n = min(n_frames, int(len(x) / hop))
    e = np.zeros(n_frames, np.float32)
    for i in range(n):
        seg = x[int(i * hop):int((i + 1) * hop)]
        e[i] = np.sqrt(np.mean(seg * seg) + 1e-12)
    lo, hi = np.percentile(e[:n], 30), np.percentile(e[:n], 97)
    v = np.clip((e - lo) / max(hi - lo, 1e-6), 0, 1)
    out = np.zeros_like(v)
    s = 0.0
    for i, val in enumerate(v):
        s = val if val > s else s * 0.86
        out[i] = s
    return out ** 1.4


class Song:
    def __init__(self, name):
        self.name = name
        self.wav = os.path.join(SONGS_DIR, name + '.wav')
        self.audio_dur = probe_duration(self.wav)
        self.tail = LAST_TAIL if name == LAST else 0.0
        self.dur = self.audio_dur + self.tail
        self.n = int(round(self.dur * FPS))
        self.seed = sum(map(ord, name))

    def theta(self, t):
        if self.name != LAST:
            return OMEGA * t
        t1, t2 = LAST_OUTRO, self.audio_dur
        D = t2 - t1
        if t <= t1:
            return OMEGA * t
        u = min((t - t1) / D, 1.0)
        # velocity 1 - smoothstep(u); its integral is u - u^3 + u^4/2
        return OMEGA * (t1 + D * (u - u ** 3 + 0.5 * u ** 4))

    def star_amt(self, t):
        if self.name != LAST:
            return 1.0
        return float(1 - ease((t - LAST_OUTRO) / (self.audio_dur - LAST_OUTRO)))

    def fade(self, t):
        if self.name != FIRST or t >= 10.5:
            return None
        return (float(ease(t / 4.0)), float(ease((t - 2.5) / 4.5)),
                float(ease((t - 5.0) / 3.5)), float(ease((t - 6.5) / 4.0)))

    def opts(self, t, pulse, sparkles):
        amt = self.star_amt(t)
        return {'theta': self.theta(t), 'fade': self.fade(t), 'star_amt': amt,
                'pulse': float(pulse) * amt, 'sparkles': sparkles}


# ---------------------------------------------------------------- main
def encode(song, out_path, t_a=0.0, t_b=None):
    t_b = song.dur if t_b is None else t_b
    f_a, f_b = int(round(t_a * FPS)), int(round(t_b * FPS))
    env = beat_envelope(song.wav, song.n)
    stop = LAST_OUTRO if song.name == LAST else None
    sparkles = make_sparkles(song.dur, song.seed, stop)
    tmp = out_path + '.part.mp4'
    cmd = ['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{OUT_W}x{OUT_H}',
           '-r', str(FPS), '-i', '-', '-ss', f'{t_a:.3f}', '-i', song.wav,
           '-map', '0:v', '-map', '1:a',
           '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
           '-c:v', 'libx264', '-preset', os.environ.get('X264_PRESET', 'fast'), '-crf', os.environ.get('CRF', '19'),
           '-profile:v', 'high', '-level:v', '5.0', '-g', str(FPS * 2), '-bf', '3',
           '-x264-params', 'aq-mode=3:deblock=-1,-1',
           '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
           '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-af', 'apad',
           '-t', f'{(f_b - f_a) / FPS:.3f}', '-movflags', '+faststart', '-f', 'mp4', tmp]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    t0 = time.time()
    for i in range(f_a, f_b):
        t = i / FPS
        fr = compose(t, song.opts(t, env[min(i, len(env) - 1)], sparkles))
        p.stdin.write(to8(fr).tobytes())
        if (i - f_a) % 300 == 0:
            el = time.time() - t0
            print(f'{song.name}: {i - f_a}/{f_b - f_a} frames, {(i - f_a + 1) / max(el, 1e-3):.1f} fps', flush=True)
    p.stdin.close()
    if p.wait() != 0:
        raise SystemExit('ffmpeg failed')
    os.replace(tmp, out_path)
    print('wrote', out_path, f'{time.time() - t0:.0f}s')


if __name__ == '__main__':
    name = sys.argv[1]
    S = Static()
    song = Song(name)
    if '--still' in sys.argv:
        t = float(sys.argv[sys.argv.index('--still') + 1])
        env = beat_envelope(song.wav, song.n)
        sp = make_sparkles(song.dur, song.seed, LAST_OUTRO if name == LAST else None)
        f = compose(t, song.opts(t, env[min(int(t * FPS), len(env) - 1)], sp))
        out = os.path.join(WORK, f'still_{name.replace(" ", "_")}_{t:g}.jpg')
        cv2.imwrite(out, to8(f)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 93])
        print(out)
    elif '--clip' in sys.argv:
        i = sys.argv.index('--clip')
        a, b = float(sys.argv[i + 1]), float(sys.argv[i + 2])
        encode(song, os.path.join(WORK, f'clip_{name.replace(" ", "_")}_{a:g}-{b:g}.mp4'), a, b)
    else:
        os.makedirs(OUT_DIR, exist_ok=True)
        encode(song, os.path.join(OUT_DIR, f'Nick - {name}.mp4'))
