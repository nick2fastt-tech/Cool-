"""The city bus: a shell with real door and window openings, everything inside, see-through glass, and light versions for far away.
usage: build_bus.py <assets/cars> [pictures]   (only the pictures, or also replaces 'bus' in cars.json / cars.bin and draws bus.webp)"""
import sys, json, math, os
import numpy as np
from bigpaint import Image, ImageDraw, ImageFont
ONLY = sys.argv[2:3] == ['pictures']
if not ONLY:
    import bpy
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
OUT = sys.argv[1]; J = json.load(open(f'{OUT}/cars.json')); OLD = open(f'{OUT}/cars.bin', 'rb').read()
L, W, H, R = 12.0, 2.55, 3.08, .48; X0, X1, ZW = -6.0, 6.0, W / 2; FL, FR, INZ, CEIL = .36, .70, 1.215, 2.72; WF, WR = 3.35, -2.95
FD, RD = (4.50, 5.70), (-.55, .85); DT = 2.42; WB, WT = 1.22, 2.42
WINR = [(2.75, 4.30), (1.02, 2.58), (-2.35, -.75), (-3.95, -2.50), (-5.40, -4.10)]; WINL = [(4.55, 5.55), (2.75, 4.30), (1.15, 2.60), (-.45, 1.0), (-2.05, -.60), (-3.62, -2.20), (-5.28, -3.77)]
# ------------------------------------------------------------ picture: laid out as 1024 x 1024, saved as 2048 x 2048, alpha 255 = takes the paint colour
S = 1024; im = Image.new('RGBA', (S, S), (250, 250, 250, 255)); d = ImageDraw.Draw(im); k = S / L; hp = 269
BLUE, SKY, YEL, INK, RED = (17, 50, 122, 0), (64, 158, 226, 0), (246, 184, 28, 0), (15, 17, 19, 0), (206, 12, 10, 0); F = '/usr/share/fonts/truetype/'
def font(px, it=False):
    for n in (['liberation/LiberationSans-BoldItalic.ttf', 'dejavu/DejaVuSans-BoldOblique.ttf'] if it else []) + ['liberation/LiberationSans-Bold.ttf', 'dejavu/DejaVuSans-Bold.ttf']:
        if os.path.exists(F + n): return ImageFont.truetype(F + n, px)
    return ImageFont.load_default()
def side(y0, right):
    q = lambda x, y: ((.5 + (x if right else -x) / L) * S, y0 + (1 - y / 3.15) * hp); im.paste((250, 250, 250, 255), (0, y0, S, y0 + hp)); clip = Image.new('RGBA', (S, hp), (0, 0, 0, 0)); g = ImageDraw.Draw(clip); p = lambda x, y: (q(x, y)[0], q(x, y)[1] - y0)
    def rect(x0, a, x1, b, c, r=0): (u0, v0), (u1, v1) = p(x0, b), p(x1, a); g.rounded_rectangle((min(u0, u1), v0, max(u0, u1), v1), r, fill=c)
    base = Image.new('RGBA', (S, hp), (250, 250, 250, 255)); g = ImageDraw.Draw(base)
    g.polygon([p(X0, 0), p(X1, 0), p(X1, .74), p(1.2, .70), p(-2.4, .78), p(X0, 1.30)], fill=BLUE); g.polygon([p(X0, 1.30), p(-2.4, .78), p(1.2, .70), p(X1, .74), p(X1, .80), p(1.2, .775), p(-2.3, .88), p(X0, 1.62)], fill=YEL)
    g.polygon([p(X0, 1.62), p(-2.3, .88), p(-1.2, .85), p(-3.3, 1.25), p(-4.7, 3.15), p(X0, 3.15)], fill=SKY); g.polygon([p(X0, 2.05), p(-5.3, 1.55), p(-5.05, 3.15), p(X0, 3.15)], fill=BLUE)
    rect(-5.55, WB - .06, 5.72 if right else 5.62, WT + .06, INK, 5)
    f = font(.31 * hp / 3.15, True); t = 'T10 LINE'; w = g.textlength(t, font=f); u, v = p(2.02 if right else 2.02, .985); g.text((u - w / 2, v), t, font=f, fill=BLUE, anchor='lm'); f = font(.17 * hp / 3.15); u, v = p(3.35, 2.585); g.text((u, v), 'YONKERS', font=f, fill=BLUE, anchor='mm'); u, v = p(-.2, 2.585); g.text((u, v), '1010', font=f, fill=BLUE, anchor='mm')
    if right:
        for a, b in (FD, RD): rect(a, .30, b, DT + .05, INK, 3); rect(a + .07, .52, (a + b) / 2 - .04, DT - .06, (44, 52, 58, 0), 3); rect((a + b) / 2 + .04, .52, b - .07, DT - .06, (44, 52, 58, 0), 3)
    for x in (WF, WR): u, v = p(x, R); r = .60 * k; r2 = .60 * hp / 3.15; g.ellipse((u - r, v - r2, u + r, v + r2), fill=INK)
    for a, b in (WINR if right else WINL): rect(a, WB, b, WT, (38, 46, 52, 0), 4)
    for x in np.arange(-5.0, 5.2, 1.7): u, v = p(x, .30); g.line([(u, v), (u, v - .42 * hp / 3.15)], fill=(12, 36, 90, 0), width=1)
    rect(-5.72, .92, -5.52, 1.02, RED, 1); rect(5.78, .88, 5.92, .98, (232, 130, 20, 0), 1); im.paste(base, (0, y0))
side(0, True); side(hp, False)
FX, RX, CY = (0, 540, 218, 269), (220, 540, 218, 269), 540
def face(reg, fn):
    x0, y0, w, h = reg; b = Image.new('RGBA', (w, h), (250, 250, 250, 255)); g = ImageDraw.Draw(b); p = lambda z, y: ((.5 + z / W) * w, (1 - y / 3.15) * h)                    # z: to the right as you look at it
    def rect(z0, a, z1, c, col, r=3): u, v = p(z0, c); s, t = p(z1, a); g.rounded_rectangle((u, v, s, t), r, fill=col)
    fn(g, p, rect); im.paste(b, (x0, y0))
def lens(g, p, z, y):
    for r, c in ((.088, (62, 65, 70)), (.080, (176, 180, 186)), (.071, (96, 100, 106)), (.064, (206, 210, 214)), (.046, (246, 248, 246)), (.020, (255, 255, 252))): u, v = p(z, y); a = r / W * FX[2]; b = r / 3.15 * FX[3]; g.ellipse((u - a, v - b, u + a, v + b), fill=c + (0,))
def lamp(rect, a, y, b, t, c): rect(a, y, b, t, tuple(int(v * .42) for v in c[:3]) + (0,), 3); rect(a + .012, y + .014, b - .012, t - .014, c, 2); [rect(a + .03, h, b - .03, h + .012, tuple(min(255, int(v * 1.12 + 14)) for v in c[:3]) + (0,), 0) for h in np.arange(y + .035, t - .03, .034)]
def front(g, p, rect):
    rect(-1.3, 0, 1.3, .60, BLUE, 0); rect(-1.3, .60, 1.3, .67, YEL, 0); rect(-1.17, .98, 1.17, 2.93, INK, 12); rect(-1.0, 2.53, 1.0, 2.84, (8, 8, 8, 0), 3); rect(-.62, .22, .62, .50, (22, 24, 27, 0), 4)
    for s in (-1, 1): rect(min(s * 1.17, s * .74), .66, max(s * 1.17, s * .74), .88, (20, 22, 25, 0), 5); [lens(g, p, s * z, .77) for z in (1.045, .86)]; rect(min(s * 1.2, s * 1.06), .52, max(s * 1.2, s * 1.06), .60, (232, 130, 20, 0), 2)
    u, v = p(0, .80); g.text((u, v), 'T10 LINE', font=font(17, True), fill=BLUE, anchor='mm')
def rear(g, p, rect):
    rect(-1.3, 0, 1.3, .95, BLUE, 0); rect(-1.3, .95, 1.3, 1.02, YEL, 0); rect(-.86, .42, .86, .88, (20, 22, 24, 0), 3); [rect(-.80, y, .80, y + .03, (52, 56, 60, 0), 0) for y in np.arange(.48, .86, .075)]; rect(-1.0, 1.34, 1.0, 2.24, (238, 239, 240, 255), 4); g.line([p(-1, 1.34), p(1, 1.34)], fill=(150, 152, 155, 0)); rect(-.95, 2.36, .95, 2.86, SKY, 6)
    u, v = p(0, 2.675); g.text((u, v), 'T10 LINE', font=font(27, True), fill=(250, 250, 250, 0), anchor='mm'); u, v = p(0, 1.80); g.text((u, v), 'YONKERS', font=font(21), fill=BLUE, anchor='mm'); u, v = p(0, 1.52); g.text((u, v), 'RIDE WITH US', font=font(12), fill=BLUE, anchor='mm'); rect(-.18, .24, .18, .38, (236, 236, 230, 0), 1); u, v = p(0, .31); g.text((u, v), 'T10-B', font=font(9), fill=BLUE, anchor='mm')
    for s in (-1, 1): [lamp(rect, min(s * 1.2, s * 1.04), a, max(s * 1.2, s * 1.04), a + .20, c) for a, c in ((1.10, RED), (1.34, (232, 130, 20, 0)), (1.58, RED))]; rect(min(s * 1.2, s * 1.0), 2.60, max(s * 1.2, s * 1.0), 2.72, RED, 2)
face(FX, front); face(RX, rear)
PAL = dict(wall=(203, 206, 208), wall2=(176, 181, 186), ceil=(228, 230, 231), floor=(58, 61, 66), floor2=(74, 77, 82), yel=(246, 184, 28), steel=(176, 180, 184), black=(19, 20, 22), dash=(33, 35, 38), seat=(24, 62, 138), seat2=(18, 44, 104), shell=(148, 154, 160), light=(255, 252, 240), red=(196, 24, 18), blue=(17, 50, 122), green=(24, 150, 70), white=(240, 241, 242), grey=(118, 122, 127), box=(66, 92, 134), screen=(60, 170, 220), rub=(12, 12, 13), tan=(150, 118, 82)); CELL = {}
for i, (n, c) in enumerate(PAL.items()): x, y = 440 + (i % 20) * 28, CY + i // 20 * 28; d.rectangle((x, y, x + 27, y + 27), fill=c + (0,)); CELL[n] = ((x + 14) / S, (y + 14) / S)
# seat cloth, floor, the cards over the windows, small signs
rs = np.random.default_rng(3); SC = (440, 610, 128, 128); d.rectangle((440, 610, 567, 737), fill=(23, 60, 134, 0))
for _ in range(210): x, y = 440 + rs.integers(0, 122), 610 + rs.integers(0, 122); c = [(64, 158, 226, 0), (246, 184, 28, 0), (12, 36, 92, 0), (12, 36, 92, 0)][rs.integers(0, 4)]; a = rs.integers(0, 2); d.rectangle((x, y, x + (5 if a else 1), y + (1 if a else 5)), fill=c)
FC = (570, 610, 128, 128); d.rectangle((570, 610, 697, 737), fill=(60, 63, 68, 0)); [d.point((570 + rs.integers(0, 128), 610 + rs.integers(0, 128)), fill=[(92, 96, 102, 0), (40, 42, 46, 0), (120, 124, 130, 0)][rs.integers(0, 3)]) for _ in range(2600)]
ADS = [((20, 90, 170), 'YONKERS', 'MY HOME TOWN'), ((236, 236, 232), 'T10 LINE', 'EVERY DAY  ·  EVERY NIGHT'), ((190, 38, 28), 'HOT PIZZA', 'ANY SLICE  ·  NEW MAIN ST'), ((246, 184, 28), 'BE KIND', 'GIVE UP YOUR SEAT'), ((24, 120, 70), 'CITY MUSIC NIGHT', 'EVERY FRIDAY'), ((72, 40, 120), 'T10-WORLD', 'THE BEGINNING')]; AD = []
for i, (c, a, b) in enumerate(ADS):
    x, y = (i % 6) * 170, 812; d.rectangle((x, y, x + 167, y + 51), fill=c + (0,)); fg = (250, 250, 250, 0) if sum(c) < 520 else (17, 50, 122, 0); d.text((x + 84, y + 19), a, font=font(23 if len(a) < 12 else 17), fill=fg, anchor='mm'); d.text((x + 84, y + 39), b, font=font(9), fill=fg, anchor='mm'); AD.append((x / S, y / S, 168 / S, 52 / S))
def sign(x, y, w, h, bg, lines):
    d.rectangle((x, y, x + w - 1, y + h - 1), fill=bg + (0,)); [d.text((x + w / 2, y + h * v), t, font=font(px), fill=c + (0,), anchor='mm') for v, t, px, c in lines]; return (x / S, y / S, w / S, h / S)
SG = dict(line=sign(0, 868, 256, 26, (246, 184, 28), [(.5, 'PLEASE STAND BEHIND THE YELLOW LINE', 12, (16, 17, 19))]), exit=sign(260, 868, 128, 48, (24, 130, 64), [(.5, 'EXIT', 32, (250, 250, 250))]), wel=sign(392, 868, 170, 48, (17, 50, 122), [(.34, 'WELCOME ABOARD', 16, (250, 250, 250)), (.72, 'T10 LINE', 14, (246, 184, 28))]), fare=sign(566, 868, 96, 96, (28, 30, 34), [(.22, 'TAP', 26, (90, 210, 130)), (.52, 'HERE', 18, (240, 240, 240)), (.82, ')))', 20, (90, 210, 130))]), em=sign(666, 868, 128, 48, (190, 30, 22), [(.5, 'EMERGENCY EXIT', 13, (250, 250, 250))]), ride=sign(0, 920, 256, 60, (8, 8, 9), [(.5, 'T10 LINE', 44, (255, 150, 20))]))
im.save(f'{OUT}/bus.webp', quality=90, method=5, exact=True)
# the same shape as a yellow school bus (empty, nobody in it)
def yellow():
    INK2 = (18, 18, 20, 0); Y = (250, 250, 250, 255)
    for y0, right in ((0, True), (hp, False)):
        g = ImageDraw.Draw(im); q = lambda x, y: ((.5 + (x if right else -x) / L) * S, y0 + (1 - y / 3.15) * hp)
        def rect(x0, a, x1, b, c, r=0): (u0, v0), (u1, v1) = q(x0, b), q(x1, a); g.rounded_rectangle((min(u0, u1), v0, max(u0, u1), v1), r, fill=c)
        rect(-6, 0, 6, 3.15, Y); rect(-5.55, WB - .06, 5.72 if right else 5.62, WT + .06, INK2, 5); [rect(-6, y, 6, y + .07, INK2) for y in (.42, .80, 1.08)]
        if right:
            for a, b in (FD, RD): rect(a, .30, b, DT + .05, INK2, 3); rect(a + .07, .52, (a + b) / 2 - .04, DT - .06, (44, 52, 58, 0), 3); rect((a + b) / 2 + .04, .52, b - .07, DT - .06, (44, 52, 58, 0), 3)
        for x in (WF, WR): u, v = q(x, R); r = .60 * k; r2 = .60 * hp / 3.15; g.ellipse((u - r, v - r2, u + r, v + r2), fill=INK2)
        for a, b in (WINR if right else WINL): rect(a, WB, b, WT, (38, 46, 52, 0), 4)
        u, v = q(1.9, 2.72); g.text((u, v), 'YONKERS SCHOOLS', font=font(17), fill=INK2, anchor='mm'); u, v = q(-3.6, 2.72); g.text((u, v), '27', font=font(17), fill=INK2, anchor='mm'); rect(-5.72, .92, -5.52, 1.02, RED, 1)
    def fr(g, p, rect):
        rect(-1.17, .98, 1.17, 2.42, INK2, 12); rect(-1.3, .20, 1.3, .58, INK2, 0); rect(-1.0, 2.53, 1.0, 2.84, (246, 184, 28, 0), 3); u, v = p(0, 2.69); g.text((u, v), 'SCHOOL BUS', font=font(25), fill=INK2, anchor='mm')
        for s in (-1, 1): rect(min(s * 1.17, s * .80), .66, max(s * 1.17, s * .80), .88, INK2, 5); lens(g, p, s * 1.0, .77); rect(min(s * 1.2, s * 1.06), 2.86, max(s * 1.2, s * 1.06), 2.98, (232, 130, 20, 0), 2)
    def rr(g, p, rect):
        rect(-1.3, .20, 1.3, .58, INK2, 0); [rect(-1.3, y, 1.3, y + .06, INK2, 0) for y in (.80, 1.08)]; rect(-.95, 1.30, .95, 2.24, INK2, 6); rect(-.88, 1.36, .88, 2.18, (38, 46, 52, 0), 4); u, v = p(0, 2.62); g.text((u, v), 'SCHOOL BUS', font=font(27), fill=INK2, anchor='mm')
        for s in (-1, 1): [lamp(rect, min(s * 1.2, s * 1.04), a, max(s * 1.2, s * 1.04), a + .18, c) for a, c in ((.88, RED), (1.20, (232, 130, 20, 0)))]; rect(min(s * 1.2, s * 1.0), 2.80, max(s * 1.2, s * 1.0), 2.94, RED, 2)
    face(FX, fr); face(RX, rr); im.save(f'{OUT}/school.webp', quality=88, method=5, exact=True)
yellow()
if ONLY: sys.exit()
# ------------------------------------------------------------ shapes. game axes: x forward, y up, z right
T = []                                                                                 # corner lists: (p, n, uv, kind, door)
def quad(ps, n, uv, mt=0, door=0, two=False):
    ps = [np.array(p, float) for p in ps]; ns = n if isinstance(n, list) else [n] * len(ps); ns = [np.array(q, float) / (np.linalg.norm(q) + 1e-9) for q in ns]; uvs = uv if isinstance(uv, list) else [uv] * len(ps); g = np.cross(ps[1] - ps[0], ps[2] - ps[0]); g = g if np.linalg.norm(g) > 1e-9 or len(ps) < 4 else np.cross(ps[2] - ps[0], ps[3] - ps[0]); o = list(range(len(ps)))
    if g @ sum(ns) < 0: o = o[::-1]
    for a in range(1, len(o) - 1): T.append([(ps[i], ns[i], uvs[i], mt, door) for i in (o[0], o[a], o[a + 1])])
    if two: quad(ps, [-q for q in ns], uvs, mt, door)
def reg(r, a, b): return (r[0] + r[2] * a, r[1] + r[3] * b)
def box(x0, x1, y0, y1, z0, z1, c, mt=10, skip='', door=0, top=None):
    uv = CELL[c] if isinstance(c, str) else c; P = lambda x, y, z: (x, y, z); f = {'x+': ([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], (1, 0, 0)), 'x-': ([P(x0, y0, z0), P(x0, y1, z0), P(x0, y1, z1), P(x0, y0, z1)], (-1, 0, 0)), 'y+': ([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], (0, 1, 0)), 'y-': ([P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], (0, -1, 0)), 'z+': ([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], (0, 0, 1)), 'z-': ([P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)], (0, 0, -1))}
    for s, (ps, n) in f.items():
        if s not in skip: quad(ps, n, CELL[top] if s == 'y+' and top else uv, mt, door)
def tube(a, b, r, c, n=6, mt=10, door=0):
    a, b = np.array(a, float), np.array(b, float); u = b - a; u /= np.linalg.norm(u); s = np.cross(u, (0, 1, 0) if abs(u[1]) < .9 else (1, 0, 0)); s /= np.linalg.norm(s); t = np.cross(u, s); D = [s * math.cos(i / n * math.tau) + t * math.sin(i / n * math.tau) for i in range(n + 1)]
    for i in range(n): quad([a + D[i] * r, a + D[i + 1] * r, b + D[i + 1] * r, b + D[i] * r], [D[i], D[i + 1], D[i + 1], D[i]], CELL[c] if isinstance(c, str) else c, mt, door)
SIDE = lambda x, y, right: ((.5 + (x if right else -x) / L * .998), ((0 if right else hp) + (1 - y / 3.15) * hp) / S)
def fuv(rg, z, y): return ((rg[0] + (.5 + z / W * .995) * rg[2]) / S, (rg[1] + (1 - y / 3.15) * rg[3]) / S)
ROUND = [(2.70, 0), (2.82, .016), (2.93, .075), (3.015, .195), (3.055, .40)]
def shell(xs, rows, holes, front_n, lod, opaque):
    """the skin: a ring of columns (right side, front, left side, back) times rows"""
    per = []; fc = [(5.72, ZW, 0, 1), (5.83, 1.25, .38, .92), (5.92, 1.17, .72, .69), (5.965, 1.04, .93, .37), (5.99, .62, .995, .06), (6.0, .0, 1, 0)]; fc = fc if front_n > 5 else [fc[0], fc[2], fc[3], fc[5]] if front_n > 3 else [fc[0], fc[3]]
    for x in xs: per.append((x, ZW, 0, 1, 'R'))
    per += [(x, z, a, b, 'F') for x, z, a, b in fc]; per += [(x, -z, a, -b, 'F') for x, z, a, b in fc[::-1][1 if front_n > 3 else 0:]]
    for x in xs[::-1]: per.append((x, -ZW, 0, -1, 'L'))
    bc = [(-5.90, ZW, 0, 1), (-5.97, 1.245, -.70, .70), (-6.0, 1.17, -1, .1)]; bc = bc if front_n > 3 else [bc[0], bc[2]]; per += [(x, -z, a, -b, 'B') for x, z, a, b in bc]; per += [(x, z, a, b, 'B') for x, z, a, b in bc[::-1]]; per.append(per[0]); nr = len(rows)
    def pt(c, r):
        x, z, a, b, _ = per[c]; y, i = rows[r]; rake = .0 if x < 5.5 else .13 * max(0, (min(y, 2.9) - 1.0) / 1.9) ** 1.2 * (x - 5.5) / .5; return np.array((x - a * i - rake, y, z - b * i)), np.array((a, 0, b)) * math.cos(NR[r]) + np.array((0, math.sin(NR[r]), 0))
    NR = [0 if y < 2.7 else {2.70: .08, 2.82: .32, 2.93: .75, 3.015: 1.2, 3.055: 1.5}.get(y, .3) for y, _ in rows]
    for c in range(len(per) - 1):
        A, B = per[c], per[c + 1]; s = 'F' if A[4] == 'F' and B[4] == 'F' else 'B' if A[4] == 'B' and B[4] == 'B' else 'R' if A[1] > 0 and B[1] > 0 and abs(A[0] - B[0]) > .001 and A[4] in 'RB' and B[4] in 'RF' else 'L' if A[1] < 0 and B[1] < 0 else 'B'
        for r in range(nr - 1):
            xm, zm, ym = (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (rows[r][0] + rows[r + 1][0]) / 2; h = holes(s, xm, ym, zm)
            if h == 'open': continue
            q = [pt(c, r), pt(c + 1, r), pt(c + 1, r + 1), pt(c, r + 1)]; ps, ns = [a for a, _ in q], [b for _, b in q]
            if s in 'RL': uv = [SIDE(p[0], p[1], s == 'R') for p in ps]
            elif s == 'F': uv = [fuv(FX, -p[2], p[1]) for p in ps]                       # seen from the front, the bus's right side is on your left
            else: uv = [fuv(RX, p[2], p[1]) for p in ps]
            quad(ps, ns, uv, 40 if h == 'glass' else 0)
    a = nr - 1
    n = len(per) - 1                                                                       # roof: strips from one side to the other
    pts = [pt(c, a)[0] for c in range(n)]; R_ = sorted([p for p in pts if p[2] > .01], key=lambda p: p[0]); L_ = sorted([p for p in pts if p[2] < -.01], key=lambda p: p[0]); wt = SIDE(0, 2.78, True)
    if front_n > 3: R_.append(pts[[i for i in range(n) if abs(per[i][1]) < 1e-6][0]]); L_.append(R_[-1])
    for i in range(min(len(R_), len(L_)) - 1):
        for u, v in ((R_, 1), (L_, -1)): m0, m1 = np.array((u[i][0], 3.08, 0)), np.array((u[i + 1][0], 3.08 if u[i + 1][0] < 5.4 else u[i + 1][1], 0)); quad([u[i], u[i + 1], m1, m0], [(0, 1, .08 * v), (0, 1, .08 * v), (0, 1, 0), (0, 1, 0)], wt, 0)
    y = rows[0][0]; Rb = [np.array((per[c][0], y, per[c][1])) for c in range(n)]; box(-5.95, 5.9, y - .02, y + .001, -1.2, 1.2, CELL['rub'], 80, 'x+x-z+z-y+')
def arch(cx, sg, lod):
    """wheel opening: skin between a half circle and the panel around it, and the dark well behind"""
    x0, x1, y0, y1, r = cx - .66, cx + .66, .30, 1.10, .575; a0 = math.asin((y0 - R) / r); A = sorted({a0, math.pi - a0, *np.linspace(a0, math.pi - a0, 15 if lod == 0 else 9), math.atan2(y1 - R, x1 - cx), math.atan2(y1 - R, x0 - cx)}); P = [(cx + r * math.cos(a), R + r * math.sin(a)) for a in A]; Q = []
    for a in A: u, v = math.cos(a), math.sin(a); t = min((x1 - cx) / u if u > 1e-6 else (x0 - cx) / u if u < -1e-6 else 9, (y1 - R) / v if v > 1e-6 else (y0 - R) / v if v < -1e-6 else 9); Q.append((cx + u * t, R + v * t))
    z = sg * ZW
    for i in range(len(A) - 1): quad([(*P[i], z), (*P[i + 1], z), (*Q[i + 1], z), (*Q[i], z)], (0, 0, sg), [SIDE(q[0], q[1], sg > 0) for q in (P[i], P[i + 1], Q[i + 1], Q[i])], 0); m = (A[i] + A[i + 1]) / 2; quad([(*P[i], z), (*P[i + 1], z), (*P[i + 1], sg * .80), (*P[i], sg * .80)], (-math.cos(m), -math.sin(m), 0), CELL['rub'], 80)
    quad([(*p, sg * .80) for p in P], (0, 0, sg), CELL['rub'], 80)
inh = lambda x, y, l: any(a < x < b and WB < y < WT for a, b in l); ina = lambda x, y: y < 1.10 and any(abs(x - c) < .66 for c in (WF, WR))
def near():
    xs = sorted({-5.90, 5.72, 5.62, *[v for a in WINR + WINL + [FD, RD] for v in a], *[c + s * .66 for c in (WF, WR) for s in (-1, 1)]}); xs = [x for x in xs if -5.9 <= x <= 5.72]; rows = [(y, 0) for y in (.30, FL, 1.04, 1.10, WB, DT, 2.52)] + ROUND
    def holes(s, x, y, z):
        if s in 'RL':
            if ina(x, y): return 'open'
            if s == 'R' and any(a < x < b and FL < y < DT for a, b in (FD, RD)): return 'open'
            return 'open' if inh(x, y, WINR if s == 'R' else WINL) else ''
        return 'open' if s == 'F' and 1.04 < y < DT and abs(z) < 1.2 else ''
    shell(xs, rows, holes, 6, 0, False); [arch(c, s, 0) for c in (WF, WR) for s in (1, -1)]
    # inner skin with the same openings, and the edges of the openings
    ys = [FL, .70, 1.04, 1.10, WB, DT]
    for sg, wn in ((1, WINR), (-1, WINL)):
        for a, b in zip(xs, xs[1:]):
            for r in range(len(ys) - 1):
                x, y = (a + b) / 2, (ys[r] + ys[r + 1]) / 2
                if inh(x, y, wn) or sg > 0 and any(p < x < q and y < DT for p, q in (FD, RD)): continue
                quad([(a, ys[r], sg * INZ), (b, ys[r], sg * INZ), (b, ys[r + 1], sg * INZ), (a, ys[r + 1], sg * INZ)], (0, 0, -sg), CELL['wall2' if y < WB else 'wall'], 10)
        for a, b in wn: O = [(a, WB), (b, WB), (b, WT), (a, WT)]; [quad([(*O[i], sg * ZW), (*O[(i + 1) % 4], sg * ZW), (*O[(i + 1) % 4], sg * INZ), (*O[i], sg * INZ)], [(0, 1, 0), (-1, 0, 0), (0, -1, 0), (1, 0, 0)][i], CELL['rub'], 80) for i in range(4)]
        # cove with cards and a light strip, then the ceiling
        cv = [(DT, INZ), (2.50, INZ - .03), (2.70, .86), (CEIL, .74)]
        for a, b in zip(np.linspace(-5.88, 5.62, 9), np.linspace(-5.88, 5.62, 9)[1:]):
            for i, c in enumerate(('wall', 'wall', 'light')):
                n = np.array((0, -(cv[i][1] - cv[i + 1][1]), -sg * (cv[i + 1][0] - cv[i][0]))) if i else np.array((0, -.2, -sg)); quad([(a, cv[i][0], sg * cv[i][1]), (b, cv[i][0], sg * cv[i][1]), (b, cv[i + 1][0], sg * cv[i + 1][1]), (a, cv[i + 1][0], sg * cv[i + 1][1])], n, CELL[c], 14 if i == 2 else 10)
        for j, x in enumerate(np.arange(-5.1, 4.1, 1.02)):
            u = AD[(j * 5 + (3 if sg < 0 else 0)) % 6]; n = np.array((0, -.33, -sg * .20)); n /= np.linalg.norm(n); o = n * .012; q = [((x + (.44 if sg > 0 else -.44), 2.515, sg * (INZ - .045))), (x - (.44 if sg > 0 else -.44), 2.515, sg * (INZ - .045)), (x - (.44 if sg > 0 else -.44), 2.685, sg * .888), (x + (.44 if sg > 0 else -.44), 2.685, sg * .888)]
            quad([np.array(p) + o for p in q], n, [(u[0], u[1] + u[3]), (u[0] + u[2], u[1] + u[3]), (u[0] + u[2], u[1]), (u[0], u[1])] if True else 0, 10)
    quad([(-5.88, CEIL, -.74), (5.62, CEIL, -.74), (5.62, CEIL, .74), (-5.88, CEIL, .74)], (0, -1, 0), CELL['ceil'], 10)
    # floor: low in front, two steps, high at the back
    fl = lambda x0, x1, y, z0=-INZ, z1=INZ: [quad([(a, y, c), (b, y, c), (b, y, e), (a, y, e)], (0, 1, 0), [((FC[0] + 4 + (u % 1) * 120) / S, (FC[1] + 4 + (v % 1) * 120) / S) for u, v in ((0, 0), (.999, 0), (.999, .999), (0, .999))], 10) for a, b in zip(np.linspace(x0, x1, max(2, round((x1 - x0) / 1.2) + 1)), np.linspace(x0, x1, max(2, round((x1 - x0) / 1.2) + 1))[1:]) for c, e in ((z0, (z0 + z1) / 2), ((z0 + z1) / 2, z1))]
    fl(-1.75, 5.72, FL); fl(-2.05, -1.75, FL + .17); fl(-5.88, -2.05, FR)
    for x, y in ((-1.75, FL), (-2.05, FL + .17)): quad([(x, y, -INZ), (x, y, INZ), (x, y + .17, INZ), (x, y + .17, -INZ)], (1, 0, 0), CELL['floor2'], 10); box(x - .035, x + .001, y + .165, y + .174, -INZ, INZ, 'yel', 10, 'y-')
    for a, b in (FD, RD): quad([(a, FL, INZ), (b, FL, INZ), (b, FL, ZW), (a, FL, ZW)], (0, 1, 0), CELL['yel'], 10); box(a, b, .28, FL, ZW - .02, ZW + .001, 'rub', 80, 'y-z-x+x-'); [quad([(x, FL, ZW), (x, DT, ZW), (x, DT, INZ), (x, FL, INZ)], (n, 0, 0), CELL['rub'], 80) for x, n in ((a, 1), (b, -1))]; quad([(a, DT, ZW), (b, DT, ZW), (b, DT, INZ), (a, DT, INZ)], (0, -1, 0), CELL['rub'], 80)
    u = SG['line']; quad([(4.36, FL + .006, .95), (4.36, FL + .006, -.35), (4.24, FL + .006, -.35), (4.24, FL + .006, .95)], (0, 1, 0), [(u[0], u[1]), (u[0] + u[2], u[1]), (u[0] + u[2], u[1] + u[3]), (u[0], u[1] + u[3])], 10)
    # back wall
    quad([(-5.88, FR, -INZ), (-5.88, CEIL, -INZ), (-5.88, CEIL, INZ), (-5.88, FR, INZ)], (1, 0, 0), CELL['wall'], 10); u = AD[0]; quad([(-5.87, 1.92, -.75), (-5.87, 1.92, .75), (-5.87, 2.38, .75), (-5.87, 2.38, -.75)], (1, 0, 0), [(u[0] + u[2], u[1] + u[3]), (u[0], u[1] + u[3]), (u[0], u[1]), (u[0] + u[2], u[1])], 10)
    # wheel boxes
    for sg in (1, -1): box(WF - .66, WF + .66, FL, 1.09, *sorted((sg * .76, sg * INZ)), 'wall2', 10, 'y-z+' if sg > 0 else 'y-z-', top='shell'); box(WR - .66, WR + .66, FR, 1.09, *sorted((sg * .76, sg * INZ)), 'wall2', 10, 'y-z+' if sg > 0 else 'y-z-', top='shell'); [tube((WF - .55, 1.42, sg * .80), (WF + .55, 1.42, sg * .80), .017, 'yel'), *[tube((WF + q * .55, 1.09, sg * .80), (WF + q * .55, 1.42, sg * .80), .017, 'yel') for q in (-1, 1)]]
    # driver: stand, seat, screen behind, dashboard, wheel, fare box
    box(4.52, 5.62, FL, FL + .06, -INZ, -.36, 'floor2', 10, 'y-'); box(4.47, 4.51, FL, 1.35, -INZ, -.34, 'wall2'); box(4.47, 4.51, 1.35, 2.35, -.40, -.34, 'black'); box(4.47, 4.51, 1.35, 2.35, -INZ, -1.15, 'black'); box(4.47, 4.51, 2.28, 2.35, -1.15, -.40, 'black'); u = SG['wel']; quad([(4.465, 1.02, -1.12), (4.465, 1.02, -.42), (4.465, 1.26, -.42), (4.465, 1.26, -1.12)], (-1, 0, 0), [(u[0], u[1] + u[3]), (u[0] + u[2], u[1] + u[3]), (u[0] + u[2], u[1]), (u[0], u[1])], 10)
    box(4.72, 5.12, .80, .92, -1.02, -.56, 'seat2'); box(4.70, 4.80, .92, 1.62, -1.0, -.58, 'seat2'); box(4.84, 5.0, FL + .06, .80, -.88, -.70, 'black'); box(4.70, 4.79, 1.64, 1.84, -.92, -.66, 'seat2')
    box(5.42, 5.86, FL, 1.0, -1.16, .42, 'dash', 10, 'y-'); quad([(5.42, 1.0, -1.16), (5.42, 1.0, -.30), (5.62, 1.16, -.30), (5.62, 1.16, -1.16)], (-.62, .78, 0), CELL['black'], 10); quad([(5.62, 1.16, -1.16), (5.62, 1.16, -.30), (5.90, 1.06, -.30), (5.90, 1.06, -1.16)], (.3, .95, 0), CELL['dash'], 10); quad([(5.42, 1.0, -.30), (5.62, 1.16, -.30), (5.90, 1.06, -.30), (5.90, 1.0, -.30)], (0, 0, 1), CELL['dash'], 10); [quad([(5.455, 1.035, z), (5.455, 1.035, z + .20), (5.57, 1.127, z + .20), (5.57, 1.127, z)], (-.62, .78, 0), CELL[c], 14) for z, c in ((-1.02, 'screen'), (-.52, 'green'))]
    c0 = np.array((5.27, 1.10, -.79)); ax = np.array((-.50, .866, 0)); e1 = np.array((.866, .50, 0)); e2 = np.array((0, 0, 1)); ring = [c0 + .235 * (e1 * math.cos(i / 16 * math.tau) + e2 * math.sin(i / 16 * math.tau)) for i in range(17)]; [tube(ring[i], ring[i + 1], .016, 'black', 5) for i in range(16)]; tube(c0, c0 - ax * .42, .035, 'black', 6); [tube(c0, ring[i], .012, 'black', 4) for i in (2, 8, 14)]
    box(4.86, 5.10, FL, 1.28, -.30, -.06, 'box', 10, 'y-', top='steel'); box(4.90, 5.06, 1.28, 1.40, -.26, -.10, 'black', 10, 'y-'); u = SG['fare']; quad([(4.89, 1.03, -.052), (5.07, 1.03, -.052), (5.07, 1.21, -.052), (4.89, 1.21, -.052)], (0, 0, 1), [(u[0], u[1] + u[3]), (u[0] + u[2], u[1] + u[3]), (u[0] + u[2], u[1]), (u[0], u[1])], 14)
    # seats
    prof = [(.23, .40), (.245, .455), (.20, .475), (-.10, .455), (-.17, .48), (-.215, .60), (-.275, .98), (-.31, 1.03), (-.345, 1.00), (-.325, .90), (-.26, .50), (-.20, .405)]
    def seat(x, z, y, ry=0, w=.215, leg=True):
        c, s = math.cos(ry), math.sin(ry); tr = lambda a, b, t: (x + a * c + t * s, y + b, z - a * s + t * c); nr = lambda a, b, t=0: (a * c + t * s, b, -a * s + t * c)
        for i in range(len(prof)):
            (a0, b0), (a1, b1) = prof[i], prof[(i + 1) % len(prof)]; n = (b1 - b0, -(a1 - a0)); n = (-n[0], -n[1]); cl = 1 <= i <= 6; l = math.hypot(*n); n = (n[0] / l, n[1] / l); m = ((a0 + a1) / 2 + .05, (b0 + b1) / 2 - .6); vv = i / 7
            uv = [((SC[0] + 6 + f * 116) / S, (SC[1] + 6 + g * 116) / S) for f, g in ((0, vv), (1, vv), (1, min(1, vv + .14)), (0, min(1, vv + .14)))] if cl else CELL['shell']; quad([tr(a0, b0, -w), tr(a0, b0, w), tr(a1, b1, w), tr(a1, b1, -w)], nr(n[0], n[1]), uv, 10)
        for t in (-w, w): cap = [(5, 6, 9, 10), (6, 7, 8, 9), (4, 5, 10, 11), (3, 4, 11), (0, 1, 2, 3), (0, 3, 11)]; [quad([tr(*prof[i], t) for i in f], nr(0, 0, 1 if t > 0 else -1), CELL['shell'], 10) for f in cap]
        SEATS.append([round(x, 3), round(y, 3), round(z, 3), round(ry, 4)])
    SEATS.clear(); rowsL = [2.15, 1.37, .59, -.19, -.97]; rowsR = [2.15, 1.45]
    for sg, rw in ((-1, rowsL), (1, rowsR)):
        for x in rw:
            for z in (.985, .535): seat(x, sg * z, FL)
            box(x - .05, x + .05, FL, FL + .40, *sorted((sg * .55, sg * .66)), 'steel', 10, 'y-y+'); box(x - .16, x + .18, FL + .33, FL + .40, *sorted((sg * .34, sg * 1.2)), 'grey', 10, 'y+')
    for sg in (-1, 1):
        for x in (-2.86, -3.62, -4.38):
            for z in (.985, .535): seat(x, sg * z, FR)
            box(x - .16, x + .18, FR + .33, FR + .40, *sorted((sg * .34, sg * 1.2)), 'grey', 10, 'y+'); (x < -3.62) and box(x - .05, x + .05, FR, FR + .40, *sorted((sg * .55, sg * .66)), 'steel', 10, 'y-y+')
    for z in (-.95, -.475, 0, .475, .95): seat(-5.42, z, FR, 0, .225)
    box(-5.75, -5.22, FR, FR + .40, -1.2, 1.2, 'grey', 10, 'y-x-y+')
    # poles, rails, bell cord, signs
    PO = [(4.40, -.32), (2.50, -.33), (2.50, .33), (.95, -.33), (1.02, .33), (-.62, -.33), (-.64, .34), (-2.52, -.33), (-2.52, .33), (-4.02, -.33), (-4.02, .33)]
    for x, z in PO: tube((x, FL if x > -1.7 else FR, z), (x, CEIL, z), .0175, 'yel', 7)
    for sg in (-1, 1): tube((-4.9, 2.36, sg * .40), (4.4, 2.36, sg * .40), .0165, 'yel', 6); [tube((x, 2.36, sg * .40), (x, 2.68, sg * .40), .012, 'steel', 5) for x in (-4.9, -3.2, -1.4, .3, 2.0, 3.7)]; tube((-5.6, 1.83, sg * (INZ - .012)), (4.3 if sg < 0 else 2.6, 1.83, sg * (INZ - .012)), .005, 'yel', 4); [tube((x, 2.36, sg * .40), (x + .02, 2.14, sg * .40), .008, 'black', 4) for x in np.arange(-3.6, 3.6, .9)]
    for x0, x1 in ((4.46, 4.30), (.98, .98)): tube((x0, 1.25, INZ - .05), (x0, 1.25, .55), .0165, 'yel', 6); tube((x0, FL, .55), (x0, 1.25, .55), .0165, 'yel', 6)
    for x, z in ((2.50, -.33), (1.02, .33), (-.62, -.33), (-2.52, .33), (-4.02, -.33)): box(x - .03, x + .03, 1.42, 1.53, z - .032, z + .032, 'yel', 10); s = -1 if z < 0 else 1; quad([(x - .018, 1.45, z - s * .034), (x + .018, 1.45, z - s * .034), (x + .018, 1.50, z - s * .034), (x - .018, 1.50, z - s * .034)], (0, 0, -s), CELL['red'], 14)
    box(4.30, 4.36, 2.46, 2.68, -.62, .62, 'black', 10); quad([(4.296, 2.49, .58), (4.296, 2.49, -.58), (4.296, 2.65, -.58), (4.296, 2.65, .58)], (-1, 0, 0), [(1, 1), (0, 1), (0, 0), (1, 0)], 14, 21); quad([(4.292, 2.475, -.10), (4.292, 2.475, .10), (4.292, 2.488, .10), (4.292, 2.488, -.10)], (-1, 0, 0), CELL['red'], 14, 22)
    u = SG['exit']; quad([(.42, 2.455, INZ - .02), (-.12, 2.455, INZ - .02), (-.12, 2.60, INZ - .125), (.42, 2.60, INZ - .125)], (0, -.5, -.86), [(u[0], u[1] + u[3]), (u[0] + u[2], u[1] + u[3]), (u[0] + u[2], u[1]), (u[0], u[1])], 14); u = SG['em']; quad([(-3.55, 1.12, -INZ + .008), (-3.2, 1.12, -INZ + .008), (-3.2, 1.2, -INZ + .008), (-3.55, 1.2, -INZ + .008)], (0, 0, 1), [(u[0], u[1] + u[3]), (u[0] + u[2], u[1] + u[3]), (u[0] + u[2], u[1]), (u[0], u[1])], 10)
    # doors: two leaves each, they swing in (code 1 2 front, 3 4 rear)
    for a, b, k0 in ((*FD, 1), (*RD, 3)):
        m = (a + b) / 2
        for x0, x1, c in ((m + .006, b - .012, k0), (a + .012, m - .006, k0 + 1)): z0, z1 = ZW - .045, ZW - .008; [box(p, q, r, s, z0, z1, 'rub', 80, '', c) for p, q, r, s in ((x0, x0 + .065, FL + .01, DT - .01), (x1 - .065, x1, FL + .01, DT - .01), (x0 + .065, x1 - .065, FL + .01, FL + .13), (x0 + .065, x1 - .065, DT - .08, DT - .01))]; tube(((x0 + x1) / 2 - .16, 1.0, z0 - .05), ((x0 + x1) / 2 + .16, 1.35, z0 - .05), .014, 'yel', 5, 10, c)
    # outside: route signs, mirrors, roof boxes, bumper, wipers, bike rack, lamps
    fz = lambda z: 5.862 - .02 * abs(z); q = [(5.868, 2.53, .98), (5.868, 2.53, -.98), (5.852, 2.80, -.98), (5.852, 2.80, .98)]; quad([(p[0] + .035, p[1], p[2]) for p in q], (1, .05, 0), [(0, 1), (1, 1), (1, 0), (0, 0)], 14, 20); quad([(2.80, 2.20, ZW - .02), (4.20, 2.20, ZW - .02), (4.20, 2.40, ZW - .02), (2.80, 2.40, ZW - .02)], (0, 0, 1), [(0, 1), (1, 1), (1, 0), (0, 0)], 14, 20); quad([(-6.012, 2.36, -.46), (-6.012, 2.36, .46), (-6.012, 2.50, .46), (-6.012, 2.50, -.46)], (-1, 0, 0), [(0, 1), (1, 1), (1, 0), (0, 0)], 14, 20)
    for sg in (1, -1): tube((5.78, 2.62, sg * 1.18), (6.12, 2.55, sg * 1.36), .018, 'black', 5, 80); tube((6.12, 2.55, sg * 1.36), (6.14, 2.38, sg * 1.37), .018, 'black', 5, 80); box(6.09, 6.17, 1.98, 2.38, sg * 1.37 - .12, sg * 1.37 + .12, 'black', 80, 'x-'); quad([(6.089, 2.0, sg * 1.37 - .1), (6.089, 2.0, sg * 1.37 + .1), (6.089, 2.36, sg * 1.37 + .1), (6.089, 2.36, sg * 1.37 - .1)], (-1, 0, 0), CELL['steel'], 40); box(5.93, 6.07, .32, .58, *sorted((sg * .25, sg * 1.12)), CELL['rub'], 80, 'x-')
    box(-5.2, -2.9, 3.04, 3.27, -.88, .88, SIDE(0, 2.78, True), 0, 'y-'); box(-2.55, -1.0, 3.04, 3.17, -.70, .70, SIDE(0, 2.78, True), 0, 'y-'); box(.6, 2.6, 3.04, 3.20, -.80, .80, SIDE(0, 2.78, True), 0, 'y-'); [box(x, x + .7, 3.27, 3.285, -.55, .55, 'grey', 80, 'y-') for x in (-4.9, -4.0)]
    [tube((6.0, 1.06, z), (5.97, 1.72, z - .34), .011, 'rub', 4, 80) for z in (.70, -.18)]; [tube((6.06, y, -.72), (6.06, y, .72), .017, 'steel', 5, 120) for y in (.66, 1.22)]; [tube((6.06, .66, z), (6.06, 1.22, z), .015, 'steel', 5, 120) for z in (-.72, -.24, .24, .72)]
def glass():
    for sg, wn in ((1, WINR), (-1, WINL)):
        for a, b in wn: quad([(a, WB, sg * (ZW - .012)), (b, WB, sg * (ZW - .012)), (b, WT, sg * (ZW - .012)), (a, WT, sg * (ZW - .012))], (0, 0, sg), (.5, .5), 40); box(a, b, 2.06, 2.10, *sorted((sg * (ZW - .03), sg * (ZW - .006))), 'rub', 80, 'x+x-')
    fc = [(5.83, 1.25, .38, .92), (5.92, 1.17, .72, .69), (5.965, 1.04, .93, .37), (5.99, .62, .995, .06), (6.0, .0, 1, 0)]; fc = [q for q in fc if q[1] < 1.2]; fc = fc + [(x, -z, a, -b) for x, z, a, b in fc[::-1][1:]]; rk = lambda x, y: x - .13 * max(0, (y - 1.0) / 1.9) ** 1.2 * (x - 5.5) / .5
    for p, q in zip(fc, fc[1:]):
        for y0, y1 in ((1.04, 1.7), (1.7, DT)): quad([(rk(p[0], y0), y0, p[1]), (rk(q[0], y0), y0, q[1]), (rk(q[0], y1), y1, q[1]), (rk(p[0], y1), y1, p[1])], [(p[2], .06, p[3]), (q[2], .06, q[3]), (q[2], .06, q[3]), (p[2], .06, p[3])], (.5, .5), 40)
    for a, b, k0 in ((*FD, 1), (*RD, 3)):
        m = (a + b) / 2
        for x0, x1, c in ((m + .006, b - .012, k0), (a + .012, m - .006, k0 + 1)): quad([(x0 + .06, FL + .12, ZW - .025), (x1 - .06, FL + .12, ZW - .025), (x1 - .06, DT - .07, ZW - .025), (x0 + .06, DT - .07, ZW - .025)], (0, 0, 1), (.5, .5), 40, c)
    quad([(4.49, 1.35, -1.15), (4.49, 1.35, -.40), (4.49, 2.28, -.40), (4.49, 2.28, -1.15)], (-1, 0, 0), (.5, .5), 40)
def far(lv):
    xs = sorted({-5.90, 5.72, *([v for a in WINR for v in a] + [v for a in WINL for v in a] + [*FD, *RD] if lv == 1 else [-5.3, 5.6]), *([c + s * .66 for c in (WF, WR) for s in (-1, 1)] if lv < 3 else [])}); rows = [(y, 0) for y in ((.30, 1.10, WB, WT) if lv < 3 else (.30, WB, WT))] + (ROUND if lv == 1 else [ROUND[0], ROUND[2], ROUND[4]] if lv == 2 else [ROUND[0], ROUND[4]])
    def holes(s, x, y, z):
        if s in 'RL' and lv < 3 and ina(x, y): return 'open'
        if lv == 1: return 'glass' if s in 'RL' and (inh(x, y, WINR if s == 'R' else WINL)) or s == 'F' and WB < y < WT and abs(z) < 1.2 else ''
        return 'glass' if WB < y < WT and (s in 'RL' and -5.3 < x < 5.6 or s == 'F') else ''
    shell(xs, rows, holes, 6 if lv == 1 else 4 if lv == 2 else 2, lv, True)
    if lv < 3: [arch(c, s, lv) for c in (WF, WR) for s in (1, -1)]
    if lv < 3: u = SG['ride']; quad([(5.905, 2.53, .98), (5.905, 2.53, -.98), (5.89, 2.80, -.98), (5.89, 2.80, .98)], (1, .05, 0), [(u[0], u[1] + u[3]), (u[0] + u[2], u[1] + u[3]), (u[0] + u[2], u[1]), (u[0], u[1])], 14); box(-5.2, -2.9, 3.04, 3.27, -.88, .88, SIDE(0, 2.78, True), 0, 'y-'); box(.6, 2.6, 3.04, 3.20, -.80, .80, SIDE(0, 2.78, True), 0, 'y-')
    if lv == 1: [box(6.09, 6.17, 1.98, 2.38, sg * 1.37 - .12, sg * 1.37 + .12, 'black', 80) for sg in (1, -1)]; [tube((5.78, 2.62, sg * 1.18), (6.13, 2.38, sg * 1.36), .018, 'black', 4, 80) for sg in (1, -1)]
# ------------------------------------------------------------ pack: same format as the other cars, the 4th number of a normal is the moving part
SEATS = []; blob = bytearray()
def put(a):
    global blob; blob += b'\0' * (-len(blob) % 4); o = len(blob); blob += a.tobytes(); return o
rng = np.random.default_rng(1); DIR = rng.normal(size=(26, 3)); DIR /= np.linalg.norm(DIR, axis=1, keepdims=True)
def pack(tris, bake=True):
    co = [tuple(c[0]) for t in tris for c in t]; tree = BVHTree.FromPolygons([Vector(p) for p in co], [(i, i + 1, i + 2) for i in range(0, len(co), 3)]) if bake else None; cache = {}
    def ao(p, n, mt):
        if not bake or mt == 40 or 13 < mt < 20: return 1
        q = (*np.round(p, 2), *np.round(n, 1))
        if q in cache: return cache[q]
        h = t = 0; o = Vector(p + n * .012)
        for v in DIR: v = v if v @ n > 0 else -v; w = v @ n; t += w; hit = v[1] < 0 and p[1] < .9 and (p[1] + .02) / -v[1] < .9 or tree.ray_cast(o, Vector(v), .8)[0] is not None; h += 0 if hit else w
        cache[q] = r = .18 + .82 * (h / t) ** .75; return r
    key = {}; P, N, U, C, I = [], [], [], [], []
    for t in tris:
        for p, n, uv, mt, dr in t:
            q = (*np.round(p, 4), *np.round(n, 2), round(uv[0], 4), round(uv[1], 4), mt, dr)
            if q not in key: key[q] = len(P); P.append(p); N.append((*(np.array(n) * 127), dr)); U.append(uv); C.append((mt, int(ao(np.array(p), np.array(n), mt) * 255)))
            I.append(key[q])
    assert len(P) < 65536; return dict(n=len(P), ni=len(I), p=put(np.round(np.array(P) * 2000).astype(np.int16)), nn=put(np.round(np.array(N)).astype(np.int8)), uv=put(np.round(np.clip(np.array(U), 0, 1) * 65535).astype(np.uint16)), c=put(np.array(C, np.uint8)), i=put(np.array(I, np.uint16)))
def copy(e): f = lambda o, t, n: put(np.frombuffer(OLD, t, n, o)); n = e['n']; return dict(n=n, ni=e['ni'], p=f(e['p'], np.int16, n * 3), nn=f(e['nn'], np.int8, n * 4), uv=f(e['uv'], np.uint16, n * 2), c=f(e['c'], np.uint8, n * 2), i=f(e['i'], np.uint16, e['ni']))
new = {}
for name, m in J.items(): new[name] = {**m, 'wheel': [copy(w) for w in m['wheel']], **({'lod': [copy(l) for l in m['lod']]} if name != 'bus' else {})}
def run(f, *a, bake=True): T.clear(); f(*a); r = pack(list(T), bake); print(f.__name__, a, 'triangles', r['ni'] // 3, 'corners', r['n'], flush=True); return r
b = new['bus']; b.pop('in', None); b.pop('glass', None); full = run(near); b['lod'] = [run(far, 1), run(far, 1), run(far, 2), run(far, 3)]; b['lod'][0] = b['lod'][1]; b['full'] = full; b['glass'] = run(glass, bake=False); near_seats = list(SEATS); b.update(L=L, W=W, H=3.1, R=R, wf=WF, wr=WR, tw=ZW - .19, hood=1.5, seat=[4.9, .5, -.79], big=0, seats=near_seats)
open(f'{OUT}/cars.bin', 'wb').write(blob); json.dump(new, open(f'{OUT}/cars.json', 'w'), separators=(',', ':')); print(len(blob), 'bytes', len(near_seats), 'seats')
