"""Roblox zombie Short: best clips from the screen recording, 9:16 4K 60 fps,
bold pop-in captions, punch-in zooms and hit sounds (Flamingo-style edit).

    python3 make.py SOURCE.mp4 OUT.mp4
"""
import os
import sys
import subprocess
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

SRC, OUT = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.environ.get('FONT', os.path.join(HERE, 'LuckiestGuy.ttf'))
POP = os.environ.get('POP_SFX', '')
W, H, FPS = 2160, 3840, 60
SW, SH = 1330, 598
TMP = os.environ.get('TMP_DIR', '/tmp')

# (start, end, crop width in source px, punch-ins [(time, zoom)]) in source seconds
SEGS = [
    (78.30, 80.00, 1000, []),
    (80.00, 84.70, 1330, []),
    (94.20, 97.00, 1100, []),
    (138.00, 142.00, 760, [(139.96, 1.22)]),
    (154.80, 158.30, 760, [(156.00, 1.38)]),
    (175.00, 176.10, 760, []),
    (177.15, 180.30, 760, [(177.84, 1.15)]),
    (181.85, 183.10, 760, [(182.42, 1.2)]),
    (184.05, 185.60, 760, []),
    (200.05, 205.10, 760, [(203.42, 1.3)]),
    (230.60, 232.40, 760, []),
    (233.10, 235.10, 760, [(234.22, 1.15)]),
    (236.20, 237.70, 760, [(236.28, 1.35)]),
]
# caption chunks: (source time, text); highlighted words are coloured
CAPS = [
    (78.30, 'I DIED...'),
    (81.70, 'OH GOSH'), (82.66, 'I KNOW WHERE'), (83.08, 'THE LOCATION IS AT'), (83.96, 'SO WE GOT IT'),
    (94.20, 'NOW I\'M A ZOMBIE'), (95.32, 'HE LEFT?'),
    (138.16, 'I KNOW'), (139.96, 'HE\'S BACK'),
    (155.00, 'NO,'), (155.38, 'SHE\'S DEAD'), (156.00, 'SHE\'S DEAD BRO'),
    (175.08, 'WHERE YOU GOING?'), (177.22, 'WHY YOU RUNNING BRO?'), (179.60, 'WHERE YOU RUNNING?'),
    (181.88, 'LOOK AT HIM RUN'), (184.12, 'HE\'S RUNNING AWAY'), (184.88, 'TO THE MOTEL'),
    (200.62, 'THIS GUY\'S AIM'), (201.22, 'IS CRAZY'), (202.64, 'THIS GUY\'S AIM IS'),
    (203.42, 'LITERALLY CRAZY'), (204.10, 'WHERE IS HE AIMING AT?'),
    (230.72, 'HE LEFT THE GAME'), (233.14, 'EXACTLY'), (233.68, 'HE LEFT THE GAME'),
    (236.28, 'I TOOK MY WIN'),
]
HOOK = ['ROBLOX TURNED', 'ME INTO A ZOMBIE...']
HOT = {'DIED...': (255, 60, 60), 'DEAD': (255, 60, 60), 'BRO': (255, 60, 60), 'ZOMBIE': (90, 255, 90),
       'ZOMBIE...': (90, 255, 90), 'CRAZY': (255, 60, 60), 'RUNNING': (255, 225, 40), 'RUN': (255, 225, 40),
       'RUNNING?': (255, 225, 40), 'LEFT': (255, 225, 40), 'LEFT?': (255, 225, 40), 'WIN': (90, 255, 90),
       'BACK': (255, 225, 40), 'MOTEL': (255, 225, 40), 'LITERALLY': (255, 225, 40), 'GOSH': (255, 225, 40)}
BOOMS = [156.00, 203.42, 236.28]          # source times that get a bass hit

# ---- timeline
timeline, t = [], 0.0
for a, b, cw, pz in SEGS:
    timeline.append((t, a, b, cw, pz))
    t += b - a
TOTAL = t
N = int(round(TOTAL * FPS))


def src_to_out(ts):
    for t0, a, b, _, _ in timeline:
        if a <= ts < b:
            return t0 + ts - a
    return None


caps = []
for i, (ts, txt) in enumerate(CAPS):
    t0 = src_to_out(ts)
    nxt = src_to_out(CAPS[i + 1][0]) if i + 1 < len(CAPS) else TOTAL
    seg_end = next(t0s + b - a for t0s, a, b, _, _ in timeline if a <= ts < b)
    caps.append((t0, min(nxt, seg_end + 0.25, t0 + 2.2), txt))


def render_text(lines, size, stroke):
    font = ImageFont.truetype(FONT, size)
    pad = stroke * 2 + 20
    widths = [font.getbbox(l)[2] for l in lines]
    lh = int(size * 1.08)
    img = Image.new('RGBA', (max(widths) + 2 * pad, lh * len(lines) + 2 * pad), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for li, line in enumerate(lines):
        x = pad + (max(widths) - widths[li]) // 2
        y = pad + li * lh
        for word in line.split(' '):
            col = HOT.get(word.strip(',?.!'), HOT.get(word, (255, 255, 255)))
            # drop shadow, then outlined word
            d.text((x + 10, y + 14), word, font=font, fill=(0, 0, 0, 160), stroke_width=stroke, stroke_fill=(0, 0, 0, 160))
            d.text((x, y), word, font=font, fill=col + (255,), stroke_width=stroke, stroke_fill=(0, 0, 0, 255))
            x += font.getbbox(word + ' ')[2]
    a = np.asarray(img).astype(np.float32) / 255.0
    return a[:, :, [2, 1, 0, 3]]          # RGBA -> BGRA (frames are BGR)


def wrap(txt, maxw=1900, size=210):
    font = ImageFont.truetype(FONT, size)
    words, lines, cur = txt.split(), [], ''
    for w in words:
        cand = (cur + ' ' + w).strip()
        if font.getbbox(cand)[2] > maxw and cur:
            lines.append(cur)
            cur = w
        else:
            cur = cand
    lines.append(cur)
    return lines


cap_imgs = [render_text(wrap(txt), 210, 16) for _, _, txt in caps]
hook_img = render_text(HOOK, 150, 13)


def over(frame, rgba, cx, cy, scale=1.0, alpha=1.0):
    if scale != 1.0:
        rgba = cv2.resize(rgba, None, fx=scale, fy=scale, interpolation=cv2.INTER_LINEAR)
    h, w = rgba.shape[:2]
    x0, y0 = int(cx - w / 2), int(cy - h / 2)
    xa, ya, xb, yb = max(x0, 0), max(y0, 0), min(x0 + w, W), min(y0 + h, H)
    if xb <= xa or yb <= ya:
        return
    sub = rgba[ya - y0:yb - y0, xa - x0:xb - x0]
    al = sub[:, :, 3:4] * alpha
    frame[ya:yb, xa:xb] = frame[ya:yb, xa:xb] * (1 - al) + sub[:, :, :3] * 255 * al


def pop_scale(dt):
    if dt < 0.07:
        return 0.6 + 0.55 * dt / 0.07
    if dt < 0.16:
        return 1.15 - 0.15 * (dt - 0.07) / 0.09
    return 1.0


def zoom_at(ts, a, b, pz):
    z = 1.0 + 0.05 * (ts - a) / max(b - a, 1e-3)          # slow push-in
    for tp, zp in pz:
        if ts >= tp:
            u = min((ts - tp) / 0.12, 1.0)
            z *= 1 + (zp - 1) * (1 - (1 - u) ** 3)
    return z


# the recording goes black here; hold the last good frame instead
FREEZE_AT = {94.20: 96.70}


def segment_frames(a, b):
    b = FREEZE_AT.get(a, b)
    cmd = ['ffmpeg', '-v', 'error', '-ss', f'{a:.3f}', '-t', f'{b - a + 0.1:.3f}', '-i', SRC,
           '-vf', f'fps={FPS},scale={SW}:{SH}', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-']
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    last = None
    while True:
        buf = p.stdout.read(SW * SH * 3)
        if len(buf) < SW * SH * 3:
            break
        last = np.frombuffer(buf, np.uint8).reshape(SH, SW, 3)
        yield last
    p.wait()
    while True:              # pad if the decoder came up short
        yield last


# ---- video
FG_CY = 1650
CAP_CY = 2960
HOOK_CY = 520
vcmd = ['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS),
        '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-profile:v', 'high', '-level:v', '5.2',
        '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        os.path.join(TMP, 'zs_video.mp4')]
enc = subprocess.Popen(vcmd, stdin=subprocess.PIPE)
fi = 0
for si, (t0, a, b, cw, pz) in enumerate(timeline):
    n_end = int(round((t0 + b - a) * FPS))
    gen = segment_frames(a, b)
    while fi < n_end:
        t = fi / FPS
        ts = a + (t - t0)
        src = next(gen)
        # blurred background
        bh = 480
        bw = int(SW * bh / SH)
        small = cv2.resize(src, (bw, bh), interpolation=cv2.INTER_AREA)
        cx = bw // 2
        small = small[:, cx - 135:cx + 135]
        small = cv2.GaussianBlur(small, (0, 0), 6)
        frame = cv2.resize(small, (W, H), interpolation=cv2.INTER_LINEAR).astype(np.float32) * 0.42
        # foreground with zoom
        z = zoom_at(ts, a, b, pz)
        crw, crh = cw / z, SH / z
        x0 = (SW - crw) / 2
        y0 = (SH - crh) / 2
        fh = int(round(W * SH / cw))
        M = np.array([[W / crw, 0, -x0 * W / crw], [0, fh / crh, -y0 * fh / crh]], np.float32)
        fg = cv2.warpAffine(src, M, (W, fh), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        fg = cv2.addWeighted(fg, 1.35, cv2.GaussianBlur(fg, (0, 0), 3), -0.35, 0)   # light sharpen
        y = FG_CY - fh // 2
        frame[y:y + fh] = fg
        cv2.rectangle(frame, (0, y), (W - 1, y + fh - 1), (255, 255, 255), 6)
        # white flash on each cut
        if si > 0 and t - t0 < 0.05:
            frame = frame * 0.6 + 255 * 0.4
        # hook title for the first 3 s
        if t < 3.2:
            over(frame, hook_img, W / 2, HOOK_CY, pop_scale(t), min(1.0, (3.2 - t) / 0.2))
        for ci, (c0, c1, _) in enumerate(caps):
            if c0 <= t < c1:
                over(frame, cap_imgs[ci], W / 2, CAP_CY, pop_scale(t - c0))
        enc.stdin.write(np.clip(frame, 0, 255).astype(np.uint8).tobytes())
        fi += 1
        if fi % 300 == 0:
            print(f'{fi}/{N}', flush=True)
enc.stdin.close()
enc.wait()

# ---- audio: the same cuts with 10 ms fades, bass hits and a pop on the hook
parts, labels = [], []
for i, (t0, a, b, _, _) in enumerate(timeline):
    parts.append(f'[0:a]atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,aresample=48000,'
                 f'afade=t=in:d=0.01,afade=t=out:st={b - a - 0.012:.3f}:d=0.012[s{i}]')
    labels.append(f'[s{i}]')
parts.append(''.join(labels) + f'concat=n={len(labels)}:v=0:a=1[voice]')
mix = ['[voice]']
inputs = ['-i', SRC]
k = 1
for bt in BOOMS:
    ms = int(src_to_out(bt) * 1000)
    inputs += ['-f', 'lavfi', '-t', '0.9', '-i',
               "aevalsrc='0.9*sin(2*PI*(42+60*exp(-t*14))*t)*exp(-t*4.5)':s=48000"]
    parts.append(f'[{k}:a]adelay={ms}|{ms},volume=1.4[b{k}]')
    mix.append(f'[b{k}]')
    k += 1
if POP and os.path.exists(POP):
    inputs += ['-i', POP]
    parts.append(f'[{k}:a]aresample=48000,pan=mono|c0=c0,volume=0.6[pop]')
    mix.append('[pop]')
parts.append(''.join(mix) + f'amix=inputs={len(mix)}:normalize=0,atrim=0:{TOTAL:.3f},'
             'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]')
acmd = ['ffmpeg', '-y', '-v', 'error'] + inputs + ['-filter_complex', ';'.join(parts), '-map', '[aout]',
                                                   '-c:a', 'aac', '-b:a', '320k', '-ac', '2', os.path.join(TMP, 'zs_audio.m4a')]
subprocess.run(acmd, check=True)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', os.path.join(TMP, 'zs_video.mp4'), '-i', os.path.join(TMP, 'zs_audio.m4a'),
                '-map', '0:v', '-map', '1:a', '-c', 'copy', '-shortest', '-movflags', '+faststart', OUT + '.part.mp4'], check=True)
os.replace(OUT + '.part.mp4', OUT)
print('wrote', OUT, f'{TOTAL:.2f}s')
