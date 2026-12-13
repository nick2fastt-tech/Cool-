"""Sprint Track promo: the gameplay recording cut into a 9:16 (1080x1920, TikTok / YouTube Shorts) video with an AI
voiceover, word-by-word captions, the Roblox profile, race chips, a new-PB callout and an end card.

usage: python3 make.py <gameplay.mp4> <profile.png> <pop.mp4> <riser.mp4> <vo dir> <out.mp4>
"""
import json
import subprocess
import sys
import wave

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.signal import resample_poly

GAME, PROFILE, POP, RISER, VO, OUT = sys.argv[1:7]
W, H, FPS, SR = 1080, 1920, 30, 48000
SRC_W, SRC_H, SRC_DUR = 1920, 864, 47.833
T_FIN200 = 45.45               # the 200m finish (17.22s, a new PB)
END0 = 48.15                   # the end card comes in
DUR = 50.6
FONT = '/usr/share/fonts/opentype/inter/Inter-Black.otf'
FONT_B = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
YEL, WHITE, INK = (255, 210, 58), (255, 255, 255), (12, 12, 16)

# when each voice line starts
LT = {'v1': 0.25, 'v2': 4.0, 'v3': 6.6, 'v4': 11.8, 'v5': 19.4, 'v6': 23.0, 'v7': 27.4, 'v8': 30.5, 'v9': 45.75, 'v10': 48.4}
INFO = json.load(open(f'{VO}/lines.json'))
FIX = {'A': 'eye', 'want': 'wanna', 'Personal': 'personal', 'Best,': 'best!'}


def words_of(k):
    out = []
    for w in INFO[k]['words']:
        txt = FIX.get(w['w'], w['w'])
        if k == 'v2' and txt == 'to' and out and out[-1]['w'] == 'wanna':
            out[-1]['e'] = LT[k] + w['e']; continue
        if txt.startswith('.') and out:   # "18" ".32" -> "18.32"
            out[-1]['w'] += txt; out[-1]['e'] = LT[k] + w['e']; continue
        out.append({'w': txt, 's': LT[k] + w['s'], 'e': LT[k] + w['e']})
    if k == 'v9':
        out[-1]['w'] = out[-1]['w'].rstrip('.') + 's!'
    return out


# caption chunks: up to 3 words / 15 characters, breaking after punctuation
CHUNKS = []
for k in LT:
    ws = words_of(k); cur = []
    for i, w in enumerate(ws):
        cur.append(w)
        if len(cur) == 3 or sum(len(x['w']) + 1 for x in cur) > 15 or w['w'][-1] in '.,!?' or i == len(ws) - 1:
            CHUNKS.append(cur); cur = []
for i, c in enumerate(CHUNKS):   # each chunk shows from its first word until the next chunk (or a short hold)
    nxt = CHUNKS[i + 1][0]['s'] if i + 1 < len(CHUNKS) else DUR
    c_end = min(nxt, c[-1]['e'] + 0.6)
    for w in c: w['c_end'] = c_end

WORD_T = {w['w'].strip('.,!?'): w['s'] for k in ('v3',) for w in words_of(k)}
CHIPS = [('60M', WORD_T['60']), ('100M', WORD_T['100']), ('200M', WORD_T['200']), ('400M', WORD_T['400'])]
T_PROF = next(w['s'] for w in words_of('v2') if w['w'].startswith("here's"))
PROF_END = CHIPS[0][1] - 0.25

ease_back = lambda u: 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2 if u < 1 else 1.0
clamp = lambda v, a=0.0, b=1.0: max(a, min(b, v))


def font(sz, bold=False): return ImageFont.truetype(FONT_B if bold else FONT, sz)


def text_img(txt, sz, fill=WHITE, stroke=9, bold=False):
    f = font(sz, bold); bb = f.getbbox(txt, stroke_width=stroke)
    im = Image.new('RGBA', (bb[2] - bb[0] + 8, bb[3] - bb[1] + 8), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((4 - bb[0], 4 - bb[1]), txt, font=f, fill=fill, stroke_width=stroke, stroke_fill=INK)
    return im


def paste_scaled(dst, im, cx, cy, s, alpha=1.0):
    if s <= 0.01 or alpha <= 0.01: return
    if abs(s - 1) > 0.005: im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
    if alpha < 1: im = im.copy(); im.putalpha(im.getchannel('A').point(lambda a: int(a * alpha)))
    dst.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))


def rounded(im, r, border=0, bcol=WHITE):
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = im.convert('RGBA'); out.putalpha(m)
    if border:
        ImageDraw.Draw(out).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, outline=bcol, width=border)
    return out


def pill(txt, sz, bg, fg=INK, padx=34, pady=18):
    f = font(sz); bb = f.getbbox(txt)
    w, h = bb[2] - bb[0] + 2 * padx, bb[3] - bb[1] + 2 * pady
    im = Image.new('RGBA', (w + 12, h + 14), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([6, 10, w + 6, h + 10], h // 2, fill=(0, 0, 0, 110))
    d.rounded_rectangle([6, 4, w + 6, h + 4], h // 2, fill=bg, outline=INK, width=5)
    d.text((6 + padx - bb[0], 4 + pady - bb[1]), txt, font=f, fill=fg)
    return im


# ---------------------------------------------------------------- the graphics that don't change
prof = Image.open(PROFILE).convert('RGB')
PROF_CARD = rounded(prof.resize((840, int(840 * prof.height / prof.width)), Image.LANCZOS), 36, 8)
av = prof.crop((38, 676, 258, 896)).resize((230, 230), Image.LANCZOS)
m = Image.new('L', av.size, 0); ImageDraw.Draw(m).ellipse([0, 0, 229, 229], fill=255)
AVATAR = av.convert('RGBA'); AVATAR.putalpha(m)
ImageDraw.Draw(AVATAR).ellipse([0, 0, 229, 229], outline=WHITE, width=8)
TITLE = text_img('SPRINT TRACK', 104, YEL, 10)
SUB = text_img('a Roblox track & field game', 46, WHITE, 6, bold=True)
CHIP_IMG = [pill(c, 54, WHITE) for c, _ in CHIPS]
PB = pill('NEW PB!  17.22s', 70, YEL)
END_A = text_img('UPDATES', 150, YEL, 12)
END_B = text_img('EVERY WEEK!', 118, WHITE, 11)
END_C = text_img('TacosDev  @ILoveTacos_T10', 50, WHITE, 6, bold=True)
END_D = text_img('Sprint Track on Roblox', 46, YEL, 6, bold=True)
BAND_Y, CROP = 610, (300, 1620)


def caption_layer(img, t):
    cur = [c for c in CHUNKS if c[0]['s'] <= t < c[-1]['c_end']]
    if not cur: return
    c = cur[-1]; age = t - c[0]['s']
    s = 0.82 + 0.18 * ease_back(clamp(age / 0.12))
    parts = [text_img(w['w'], 84, YEL if w['s'] <= t < (c[j + 1]['s'] if j + 1 < len(c) else c[-1]['c_end']) else WHITE, 10) for j, w in enumerate(c)]
    gap = 22; tw = sum(p.width for p in parts) + gap * (len(parts) - 1); th = max(p.height for p in parts)
    row = Image.new('RGBA', (tw, th), (0, 0, 0, 0)); x = 0
    for p in parts: row.alpha_composite(p, (x, (th - p.height) // 2)); x += p.width + gap
    if row.width > W - 80: row = row.resize((W - 80, int(row.height * (W - 80) / row.width)), Image.LANCZOS)
    paste_scaled(img, row, W / 2, 1420, s)


def frame(t, game):
    # background: the same picture, blown up, blurred and darkened
    small = game.resize((240, 108), Image.BILINEAR).crop((66, 0, 174, 108)).resize((108, 192), Image.BILINEAR)
    bg = small.filter(ImageFilter.GaussianBlur(5)).resize((W, H), Image.BILINEAR)
    img = Image.blend(bg, Image.new('RGB', (W, H), (8, 10, 20)), 0.5).convert('RGBA')
    cw = CROP[1] - CROP[0]
    band = rounded(game.crop((CROP[0], 0, CROP[1], 864)).resize((W - 40, int((W - 40) * 864 / cw)), Image.LANCZOS), 28, 6)
    img.alpha_composite(band, (20, BAND_Y))
    # title
    tin = clamp((t - 0.1) / 0.25) * (1 - clamp((t - END0) / 0.2))
    paste_scaled(img, TITLE, W / 2, 330, 0.85 + 0.15 * ease_back(clamp((t - 0.1) / 0.25)), tin)
    paste_scaled(img, SUB, W / 2, 425, 1.0, min(tin, clamp((t - 0.35) / 0.25)))
    # the four races, popping in as he says them
    if CHIPS[0][1] - 0.1 <= t < 15.0:
        out = clamp((15.0 - t) / 0.25); xs = [170, 400, 660, 905]
        for (cimg, (_, tc)), x in zip(zip(CHIP_IMG, CHIPS), xs):
            u = clamp((t - tc) / 0.18)
            if u > 0: paste_scaled(img, cimg, x, 528, (0.5 + 0.5 * ease_back(u)) * (0.7 + 0.3 * out), min(u * 3, 1) * out)
    # new PB
    if t >= T_FIN200:
        u = clamp((t - T_FIN200) / 0.2); fade = 1 - clamp((t - END0) / 0.2)
        paste_scaled(img, PB, W / 2, 528, 0.5 + 0.5 * ease_back(u), min(1, u * 3) * fade)
    # the account
    if T_PROF <= t < PROF_END + 0.2:
        u = clamp((t - T_PROF) / 0.22); o = clamp((PROF_END + 0.2 - t) / 0.2)
        paste_scaled(img, PROF_CARD, W / 2, 960, (0.55 + 0.45 * ease_back(u)) * (0.9 + 0.1 * o), min(1, u * 3) * o)
    # the end card
    if t >= END0:
        u = clamp((t - END0) / 0.3)
        img = Image.blend(img, Image.new('RGBA', (W, H), (8, 10, 20, 255)), 0.62 * u)
        paste_scaled(img, AVATAR, W / 2, 560, 0.5 + 0.5 * ease_back(clamp((t - END0) / 0.25)), u)
        paste_scaled(img, END_A, W / 2, 830, 0.5 + 0.5 * ease_back(clamp((t - END0 - 0.15) / 0.22)), clamp((t - END0 - 0.15) / 0.1))
        paste_scaled(img, END_B, W / 2, 985, 0.5 + 0.5 * ease_back(clamp((t - END0 - 0.3) / 0.22)), clamp((t - END0 - 0.3) / 0.1))
        paste_scaled(img, END_D, W / 2, 1125, 1.0, clamp((t - END0 - 0.5) / 0.2))
        paste_scaled(img, END_C, W / 2, 1195, 1.0, clamp((t - END0 - 0.6) / 0.2))
    caption_layer(img, t)
    return img.convert('RGB')


# ---------------------------------------------------------------- sound: voice, pops, the riser
def read_audio(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vn', '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float64) / 32768


def build_audio(path):
    N = int(DUR * SR); mix = np.zeros(N)
    def place(x, t, g=1.0):
        i = int(t * SR); x = x[:max(0, N - i)]; mix[i:i + len(x)] += x * g
    for k, t0 in LT.items():
        with wave.open(f'{VO}/{k}.wav') as w:
            v = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
        v = v / np.sqrt(np.mean(v[np.abs(v) > 0.01] ** 2)) * 10 ** (-17 / 20)
        place(v, t0)
    pop = read_audio(POP)[:int(0.3 * SR)]; pop = pop / np.abs(pop).max() * 10 ** (-9 / 20)
    pop[-int(0.02 * SR):] *= np.linspace(1, 0, int(0.02 * SR))
    for t in [T_PROF] + [tc for _, tc in CHIPS] + [T_FIN200, END0]:
        place(pop, t - 0.01)
    riser = read_audio(RISER); riser = riser / np.abs(riser).max() * 10 ** (-7 / 20)
    place(riser, T_FIN200 - len(riser) / SR + 0.05)
    mix[-int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))
    pk = np.abs(mix).max()
    if pk > 0.89: mix *= 0.89 / pk
    st = np.repeat(mix[:, None], 2, 1)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype(np.int16).tobytes())


def main():
    wav = OUT.replace('.mp4', '_mix.wav'); build_audio(wav)
    dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', GAME, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-r', str(FPS), '-'], stdout=subprocess.PIPE)
    enc = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                            '-i', wav, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-profile:v', 'high', '-level:v', '4.1',
                            '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709',
                            '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
                            '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-shortest', '-movflags', '+faststart', OUT], stdin=subprocess.PIPE)
    n = int(round(DUR * FPS)); last = None; fsz = SRC_W * SRC_H * 3
    for i in range(n):
        t = i / FPS
        buf = dec.stdout.read(fsz) if dec.poll() is None or last is None else b''
        if len(buf) == fsz: last = Image.frombuffer('RGB', (SRC_W, SRC_H), buf)
        enc.stdin.write(frame(t, last).tobytes())
        if i % 150 == 0: print(f'{t:5.1f}s', flush=True)
    enc.stdin.close(); enc.wait(); dec.kill()
    print('wrote', OUT)


if __name__ == '__main__':
    if len(sys.argv) > 7:   # stills: make.py ... out.mp4 t1 t2 ... -> pngs next to out
        dec_t = [float(x) for x in sys.argv[7:]]
        for t in dec_t:
            raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(min(t, SRC_DUR - 0.05)), '-i', GAME, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
            frame(t, Image.frombuffer('RGB', (SRC_W, SRC_H), raw)).save(OUT.replace('.mp4', f'_{t:05.2f}.png'))
    else:
        main()
