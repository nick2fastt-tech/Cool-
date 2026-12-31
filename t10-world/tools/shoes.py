"""Four pairs of sneakers with made-up names, more detail for the black running shoes, no real logo under the old ones.
Every dot of the picture knows where on the shoe it is, so seams, panels and letters are drawn on the shoe itself, not on the flat sheet.
usage: shoes.py <assets/humans>   (can be run again and again)"""
import sys, json, math, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
D = sys.argv[1]; J = json.load(open(D + '/humans.json')); B = open(D + '/humans.bin', 'rb').read(); arr = lambda o, t, n: np.frombuffer(B, t, n, o); S = 1024; rs = np.random.default_rng(5)
e = J['parts']['asics_m']; P = arr(e['p'], np.int16, e['np'] * 3).reshape(-1, 3) * 1e-4; w = arr(e['weld'], np.uint16, e['nv']).astype(int); U = arr(e['uv'], np.uint16, e['nv'] * 2).reshape(-1, 2) / 32767; I = arr(e['lod'][0][0], np.uint16, e['lod'][0][1]).reshape(-1, 3).astype(int); Q = P[w]
def raster():
    out, hit, X = np.zeros((S, S, 3)), np.zeros((S, S), bool), U * S
    for t in I:
        a, b, c = X[t]; lo = np.maximum(np.floor(np.min([a, b, c], 0) - 3).astype(int), 0); hi = np.minimum(np.ceil(np.max([a, b, c], 0) + 3).astype(int), S); d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9 or (hi <= lo).any(): continue
        yy, xx = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]] + .5; u = ((b[1] - c[1]) * (xx - c[0]) + (c[0] - b[0]) * (yy - c[1])) / d; v = ((c[1] - a[1]) * (xx - c[0]) + (a[0] - c[0]) * (yy - c[1])) / d; q = 1 - u - v; k = 2.6 / max(math.sqrt(abs(d)), 1); inn = (u >= 0) & (v >= 0) & (q >= 0); s = np.s_[lo[1]:hi[1], lo[0]:hi[0]]; ok = (u > -k) & (v > -k) & (q > -k) & (inn | ~hit[s]); z = u[..., None] * Q[t[0]] + v[..., None] * Q[t[1]] + q[..., None] * Q[t[2]]; out[s][ok] = z[ok]; hit[s] |= inn
    return out
R = raster(); V, H = np.mgrid[0:S, 0:S] / S; x, y, z = R[..., 0], R[..., 1], R[..., 2]; cx = np.where(x > 0, .2045, -.2045)
box = lambda a, b, c, d: (H >= a) & (H < c) & (V >= b) & (V < d)
UP = box(0, .556, 1, 1); TOE = box(.76, .235, 1, .54); FOAM = box(.272, 0, 1, .134); SOLE = box(.012, .235, .28, .55); TONG = box(.255, .134, 1, .235); LACE = box(0, 0, .21, .222); on = np.abs(y) > .1
out_ = (x - cx) * np.sign(cx) > 0                                       # outer side of the foot
h = y + .8330; L = (z + .05) / .277                                    # height over the ground, 0 heel .. 1 toes
hf = np.where(V < .071, (.0655 - V) / .052, (.1265 - V) / .050) * .024                        # height inside the foam wall
sm = lambda a, b, t: (lambda k: k * k * (3 - 2 * k))(np.clip((t - a) / (b - a), 0, 1))
def sdf(poly, X, Y):
    """distance to the edge of a shape, inside is negative"""
    p = np.array(poly, float); d = np.full(X.shape, 9.); ins = np.zeros(X.shape, bool)
    for a, b in zip(p, np.roll(p, -1, 0)):
        g = b - a; t = np.clip(((X - a[0]) * g[0] + (Y - a[1]) * g[1]) / (g @ g + 1e-12), 0, 1); d = np.minimum(d, np.hypot(X - a[0] - g[0] * t, Y - a[1] - g[1] * t)); c = (a[1] > Y) != (b[1] > Y); ins ^= c & (X < (b[0] - a[0]) * (Y - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
    return np.where(ins, -d, d)
rgb = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], float)
class Pic:
    def __init__(s, base): s.a = np.zeros((S, S, 3)); s.a[:] = rgb(base)
    def mix(s, m, c): c = rgb(c) if isinstance(c, str) else c; s.a += (c - s.a) * np.clip(m, 0, 1)[..., None]
    def dark(s, m): s.a *= (1 - np.clip(m, -.6, 1))[..., None]
    def panel(s, where, d, col, edge=.45, stitch=None, grain=None, n=2):
        """a piece sewn on top: its own colour, a cut edge that throws a little shade, one or two rows of stitches"""
        m = where * sm(.0005, -.0005, d); s.dark(where * .34 * sm(.0032, .0002, d) * (d > 0)); s.mix(m, col)
        if grain is not None: s.a *= (1 + m * grain)[..., None]
        s.dark(m * edge * sm(-.0013, -.0001, d)); s.dark(-m * .10 * (sm(-.0036, -.0018, d) - sm(-.0018, -.0008, d)))
        if stitch:
            for k in range(n): q = -d - .0026 - .0024 * k; r = np.sin((z * 1.0 + y * .85) * 2 * math.pi / .0034); s.dark(m * .22 * np.exp(-(q / .0007) ** 2)); s.mix(m * np.exp(-(q / .00045) ** 2) * (r > -.35), stitch)
fine = np.asarray(Image.fromarray((rs.random((S, S)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7)), float) / 255 - .5; soft = np.asarray(Image.fromarray((rs.random((S, S)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)), float) / 255 - .5
knit = .16 * np.sin(z * 2 * math.pi / .0030) * np.sin((y + .6 * np.abs(x - cx)) * 2 * math.pi / .0026) + fine * .16
leather = fine * .10 + soft * .9; suede = fine * .34 + soft * 1.5
FONT = next(f for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf') if os.path.exists(f))
def stamp(draw, wide, tall):
    """a small drawing or word as a mask"""
    n = 700; im = Image.new('L', (n, int(n * tall / wide)), 0); draw(ImageDraw.Draw(im), im.size); return np.asarray(im.filter(ImageFilter.GaussianBlur(1.2)), float) / 255
def put(mask, cz, ch, wide, tall, where, tilt=0):
    """lays a mask on the side of the shoe; letters read the right way from outside and from inside"""
    d = np.where(out_ == (x > 0), -1, 1); a, b = (z - cz) * d, h - ch; c, s = math.cos(tilt), math.sin(tilt); a, b = a * c + b * s, b * c - a * s; i, j = (a / wide + .5) * mask.shape[1], (.5 - b / tall) * mask.shape[0]; ok = (i >= 0) & (i < mask.shape[1] - 1) & (j >= 0) & (j < mask.shape[0] - 1) & where; o = np.zeros((S, S)); o[ok] = mask[j[ok].astype(int), i[ok].astype(int)]; return o
def word(t, wob=0):
    def d(g, s):
        n = len(t); f = ImageFont.truetype(FONT, int(s[1] * .82))
        for k, c in enumerate(t): g.text((s[0] * (k + .5) / n, s[1] * (.5 + wob * (-1) ** k)), c, font=f, fill=255, anchor='mm')
    return d
def worm(g, s):      # a worm that wanted to be a stripe
    p = [(s[0] * (.06 + .88 * t), s[1] * (.52 + .26 * math.sin(t * 13) * (1 - .3 * t))) for t in np.linspace(0, 1, 90)]; r = s[1] * .12
    for a, b in p: g.ellipse([a - r, b - r, a + r, b + r], fill=255)
    a, b = p[-1]; r *= 1.6; g.ellipse([a - r, b - r, a + r, b + r], fill=255); g.ellipse([a - r * .1, b - r * .5, a + r * .5, b + r * .1], fill=0)
def star(g, s):      # a star that fell on its face
    p = []; r_ = [1, .42, .72, .45, .95, .38, .6, .44, .86, .40]
    for k, r in enumerate(r_): a = k * math.pi / 5 - 1.35; p.append((s[0] * (.5 + .47 * r * math.cos(a)), s[1] * (.52 + .47 * r * math.sin(a))))
    g.polygon(p, fill=255)
    for dx in (-.09, .09): g.ellipse([s[0] * (.5 + dx) - 26, s[1] * .46 - 26, s[0] * (.5 + dx) + 26, s[1] * .46 + 26], fill=0)
def blob(g, s):      # three puddles
    for a, b, r in ((.22, .62, .20), (.52, .42, .27), (.82, .66, .15)): g.ellipse([s[0] * (a - r * .8), s[1] * (b - r), s[0] * (a + r * .8), s[1] * (b + r)], fill=255)
def spoon(g, s):     # a bent spoon
    p = [(s[0] * (.34 + .60 * t), s[1] * (.58 - .34 * math.sin(t * 2.6))) for t in np.linspace(0, 1, 60)]; r = s[1] * .075
    for a, b in p: g.ellipse([a - r, b - r, a + r, b + r], fill=255)
    g.ellipse([s[0] * .04, s[1] * .32, s[0] * .40, s[1] * .84], fill=255); g.ellipse([s[0] * .10, s[1] * .42, s[0] * .32, s[1] * .72], fill=110)
def under(p, foam, sole, line=None, lace='#f2f2ee', tongue=None):
    """foam wall, tread, laces, tongue"""
    k = FOAM; p.mix(k, foam); p.a *= (1 + k * (fine * .10 + soft * .5))[..., None]; g = np.abs(((z * 1000) % 11) - 5.5); lo = hf < .0095; p.dark(k * lo * .16 * sm(1.4, .5, g)); p.dark(k * .30 * np.exp(-((hf - .0100) / .0009) ** 2)); p.dark(k * .22 * sm(.004, 0, hf)); p.dark(k * .16 * np.exp(-((hf - .0185) / .0007) ** 2))
    if line: p.mix(k * np.exp(-((hf - .0142) / .0014) ** 4), line)
    k = SOLE & on; p.mix(k, sole); a = z * 1000; b = np.abs(x - cx) * 1000; r = np.abs(((a + 1.4 * np.abs((b % 16) - 8)) % 10) - 5); p.dark(k * .42 * sm(1.5, .6, r)); p.a *= (1 + k * fine * .16)[..., None]; p.dark(k * .5 * np.exp(-((L - .42) / .012) ** 2))
    k = LACE; p.mix(k, lace); a, b = H * S, V * S; p.dark(k * (.15 + .15 * np.sin((a + b) * .75) * np.sin((a - b) * .75))); p.a *= (1 + k * fine * .2)[..., None]
    if tongue: k = TONG; p.mix(k, tongue); p.a *= (1 + k * (knit * .8))[..., None]
def shade(p):
    k = (UP | TOE) & on; p.dark(k * .42 * sm(.0300, .0225, h) * (h < .034)); p.dark(k * .10 * sm(.55, .0, np.clip((h - .02) / .07, 0, 1))); p.dark(UP * on * .28 * sm(.0040, .0, np.minimum(np.abs(h - .0965), 9)))
def holes(p, ring):
    """the holes for the laces, in a row on both sides"""
    r = np.abs(x - cx)
    for i in range(5): a = .092 + i * .0125; d = np.hypot(z - a, (r - (.0245 + .0012 * i))); p.mix(UP * on * sm(.0036, .0030, d), ring); p.mix(UP * on * sm(.0020, .0015, d), '#141416')
T_ = lambda: None
SIDE = UP & on; CAP = lambda l: np.where(TOE, (.80 - np.sqrt(((np.abs(x) - .2045) / .046) ** 2 + ((z - .155) / .068) ** 2)) * .046, sdf(l, z, h)); hh = lambda *l: [(a, b) for a, b in l]
QUART = hh((-.06, .024), (.030, .020), (.066, .050), (.074, .080), (.060, .110), (-.06, .110)); EYE = hh((.058, .110), (.076, .064), (.100, .052), (.150, .040), (.172, .060), (.172, .110)); MUD = hh((.100, .010), (.118, .036), (.150, .043), (.250, .047), (.250, .010)); HEEL = hh((-.070, .010), (.012, .010), (.006, .050), (-.012, .074), (-.020, .110), (-.070, .110))
def finish(p, name):
    a = p.a.clip(0, 255).astype(np.uint8); Image.fromarray(a).save(f'{D}/tex/{name}.webp', quality=86, method=6); return a
def court():
    p = Pic('#ecebe6'); k = (UP | TOE) & on; p.a *= (1 + k * leather)[..., None]; g = np.hypot(((z * 1000 + 2) % 6) - 3, ((np.abs(x - cx) * 1000) % 6) - 3); p.dark((TOE & on) * (z > .165) * (z < .200) * (np.abs(x - cx) < .024) * .75 * sm(1.1, .7, g))
    p.panel(SIDE, sdf(QUART, z, h), '#f3f2ee', stitch='#cfcdc6', grain=leather); p.panel(SIDE, sdf(EYE, z, h), '#f5f4f0', stitch='#cfcdc6', grain=leather); p.panel(SIDE | (TOE & on), CAP(MUD), '#efeee9', stitch='#cfcdc6', grain=leather); p.panel(SIDE, sdf(HEEL, z, h), '#1f3f7d', stitch='#7f97c4', grain=leather, n=1); holes(p, '#d6d5cf')
    p.mix(put(stamp(worm, 74, 26), .050, .0525, .066, .025, SIDE, .12) * .96, '#1f3f7d'); p.mix(put(stamp(word('ZOOP', .05), 30, 9), -.015, .046, .028, .0092, SIDE), '#f4f3ee'); under(p, '#f0efe9', '#e4e1d8', '#1f3f7d', '#f6f5f1', '#eceae4'); shade(p); return finish(p, 'court')
def wobl():
    p = Pic('#8f98a3'); k = (UP | TOE) & on; p.a *= (1 + k * knit)[..., None]; p.panel(SIDE, sdf(hh((-.06, .010), (.060, .010), (.030, .040), (.002, .058), (-.012, .110), (-.06, .110)), z, h), '#e8642b', stitch='#f7b28d', grain=leather); p.panel(SIDE, sdf(EYE, z, h), '#3b4350', stitch='#9aa4b2', grain=leather); p.panel(SIDE | (TOE & on), CAP(MUD), '#4a5360', stitch='#9aa4b2', grain=suede * .7)
    for i in range(4): a = .036 + i * .013; p.panel(SIDE, np.abs((z - a) + (h - .05) * .55) - .0018 + 9 * ((h < .024) | (h > .072)), '#dfe4ea', edge=.25)
    holes(p, '#cfd5dc'); p.panel(SIDE, sdf([(.054 + .0225 * math.cos(t), .0475 + .0185 * math.sin(t)) for t in np.linspace(0, 6.283, 28)[:-1]], z, h), '#3b4350', stitch='#9aa4b2', n=1); p.mix(put(stamp(star, 34, 32), .054, .0475, .034, .030, SIDE, .25), '#ffd24a'); p.mix(put(stamp(word('WOBL', .06), 34, 10), -.006, .036, .036, .0112, SIDE), '#fff6ea'); under(p, '#eef0f2', '#e8642b', '#ffd24a', '#f1f3f5', '#49525f'); shade(p); return finish(p, 'wobl')
def blorp():
    p = Pic('#26272b'); k = (UP | TOE) & on; p.a *= (1 + k * suede)[..., None]; p.panel(SIDE, sdf(QUART, z, h), '#2d2f34', stitch='#d9d6cc', grain=suede); p.panel(SIDE, sdf(EYE, z, h), '#1d1e22', stitch='#d9d6cc', grain=suede); p.panel(SIDE | (TOE & on), CAP(MUD), '#222327', stitch='#d9d6cc', grain=suede); p.panel(SIDE, sdf(HEEL, z, h), '#17181b', stitch='#d9d6cc', grain=leather); holes(p, '#8c8d90')
    p.mix(put(stamp(blob, 56, 30), .045, .054, .046, .029, SIDE), '#7ed957'); p.mix(put(stamp(word('BLORP', .07), 38, 10), -.013, .043, .030, .0092, SIDE), '#f1efe6'); under(p, '#f1ede2', '#a8713a', '#26272b', '#ecebe4', '#1b1c1f'); shade(p); return finish(p, 'blorp')
def bonk():
    p = Pic('#f1f0ec'); k = (UP | TOE) & on; p.a *= (1 + k * leather)[..., None]; g = np.hypot(((z * 1000 + 2) % 6) - 3, ((np.abs(x - cx) * 1000) % 6) - 3); p.dark((TOE & on) * (z > .165) * (z < .200) * (np.abs(x - cx) < .022) * .7 * sm(1.1, .7, g)); p.panel(SIDE, sdf(EYE, z, h), '#b5202a', stitch='#e88b90', grain=leather); p.panel(SIDE | (TOE & on), CAP(MUD), '#b5202a', stitch='#e88b90', grain=leather); p.panel(SIDE, sdf(HEEL, z, h), '#b5202a', stitch='#e88b90', grain=leather); p.panel(SIDE, sdf(hh((-.06, .074), (.066, .078), (.060, .110), (-.06, .110)), z, h), '#1a1b1e', stitch='#8b8c90', grain=leather, n=1); holes(p, '#f1f0ec')
    p.mix(put(stamp(spoon, 72, 34), .048, .0510, .064, .030, SIDE, .10) * .97, '#1a1b1e'); p.mix(put(stamp(word('BONK', .06), 32, 10), -.015, .046, .028, .0092, SIDE), '#f7f6f2'); under(p, '#f4f3ef', '#b5202a', None, '#1a1b1e', '#1a1b1e'); shade(p); return finish(p, 'bonk')
def plain():
    """leather without a name; takes every colour"""
    p = Pic('#e6e5e1'); k = (UP | TOE) & on; p.a *= (1 + k * leather)[..., None]
    for l, c in ((QUART, '#eceBe7'), (EYE, '#dddcd7'), (MUD, '#d8d7d2'), (HEEL, '#d2d1cc')): p.panel(SIDE | (TOE & on if l is MUD else SIDE), CAP(MUD) if l is MUD else sdf(l, z, h), c, stitch='#b9b7b0', grain=leather)
    holes(p, '#a9a8a4'); under(p, '#d9d6ce', '#8d8a84', None, '#f1f0ec', '#c9c8c3'); shade(p); return finish(p, 'hightops')
def runner():
    """the player's black pair: same lines, now with fabric, seams and shade"""
    f = D + '/tex/asics.webp'; p = Pic('#000000'); p.a = np.asarray(Image.open(f).convert('RGB'), float).copy(); k = (UP | TOE) & on; lum = p.a.max(-1); cloth = k & (lum < 60); p.a += (cloth * (9 + 26 * knit))[..., None]
    for sh in (EYE, MUD, HEEL): d = CAP(MUD) if sh is MUD else sdf(sh, z, h); w_ = (SIDE | (TOE & on if sh is MUD else SIDE)) & (lum < 70); q = -d - .0026; r = np.sin((z + y * .85) * 2 * math.pi / .0034); p.a += (w_ * (d < 0) * 7)[..., None]; p.dark(w_ * .5 * np.exp(-(d / .0009) ** 2)); p.mix(w_ * .75 * np.exp(-(q / .0005) ** 2) * (r > -.35), '#6d7077')
    k = FOAM & on; p.a += (k * (10 + 40 * fine))[..., None]; g = np.abs(((z * 1000) % 11) - 5.5); p.dark(k * (hf < .0095) * .4 * sm(1.4, .5, g)); p.dark(k * .5 * np.exp(-((hf - .0100) / .0009) ** 2)); a, b = H * S, V * S; p.a += (LACE * (14 + 16 * np.sin((a + b) * .75) * np.sin((a - b) * .75)))[..., None]; shade(p); return p
made = [court(), wobl(), blorp(), bonk()]; plain()
f = D + '/tex/asics.webp'
if J['parts']['asics_m'].get('sewn') != 1: finish(runner(), 'asics'); J['parts']['asics_m']['sewn'] = 1
for n in ('court', 'wobl', 'blorp', 'bonk'):
    for s in 'mf': J['parts'][f'{n}_{s}'] = {k: v for k, v in J['parts'][f'asics_{s}'].items() if k != 'sewn'} | {'tex': n}
    if n not in J['layers']: J['layers'].append(n)
for s in 'mf': J['parts'][f'hightops_{s}'] = J['parts'][f'court_{s}'] | {'tex': 'hightops'}
g = Image.open(D + '/tex/sneakers.webp').convert('RGB'); a = np.asarray(g, float).copy(); x0, y0, x1, y1 = 268, 150, 326, 226; m = np.zeros(a.shape[:2]); m[y0:y1, x0:x1] = 1; m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4)), float)[..., None] / 255
if not J['parts']['sneakers_m'].get('clean'): src = np.asarray(Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(14)), float) + fine[..., None] * 12; Image.fromarray((a + (src - a) * m).clip(0, 255).astype(np.uint8)).save(D + '/tex/sneakers.webp', quality=88, method=6); J['parts']['sneakers_m']['clean'] = 1
json.dump(J, open(D + '/humans.json', 'w'), separators=(',', ':'))
if len(sys.argv) > 2: Image.fromarray(np.vstack([np.hstack(made[:2]), np.hstack(made[2:])])).resize((1400, 1400)).save(sys.argv[2])
