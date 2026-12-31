"""The fire engine: a cab with four doors, pump panel, compartments with roll-up doors, hose bed, ladder, and a picture for its paint work.
usage: build_engine.py <assets/cars>   (adds 'engine' to cars.json / cars.bin and draws engine.webp)"""
import sys, json, math, os
os.environ.update(OPENBLAS_NUM_THREADS='1', OMP_NUM_THREADS='1')
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFont
OUT = sys.argv[1]; J = json.load(open(f'{OUT}/cars.json')); blob = bytearray(open(f'{OUT}/cars.bin', 'rb').read())
if 'engine' in J: blob = blob[:J['engine']['at']]; del J['engine']
AT = len(blob); L, W, R = 9.6, 2.5, .53; ZW = W / 2; WF, WR = 2.52, -2.45; AR = .66; HP = 3.2
S = 1024; K = S / L; hp = int(HP * K) + 1; im = Image.new('RGBA', (S, S), (250, 250, 250, 255)); d = ImageDraw.Draw(im); F = '/usr/share/fonts/truetype/'
INK, GOLD, WHITE, STEEL, RED, LAMP, YEL = (16, 17, 19, 0), (214, 160, 52, 0), (240, 240, 236, 0), (168, 172, 176, 0), (206, 12, 10, 0), (252, 252, 255, 0), (226, 214, 30, 0)
def font(px, it=False):
    for n in (['liberation/LiberationSans-BoldItalic.ttf'] if it else []) + ['liberation/LiberationSans-Bold.ttf', 'dejavu/DejaVuSans-Bold.ttf']:
        if os.path.exists(F + n): return ImageFont.truetype(F + n, int(px))
    return ImageFont.load_default()
CMP = [(-1.60, -.10, .72, 2.36), (-3.20, -1.70, 1.36, 2.36), (-4.62, -3.30, .72, 2.36)]; WIN = [(3.26, 3.98, 1.60, 2.42), (1.06, 1.78, 1.60, 2.42), (1.98, 3.06, 1.74, 2.42)]; DOORS = [(3.18, 4.06), (.98, 1.86)]; PMP = (.10, .88, .72, 2.36)
def side(y0, right):
    q = lambda x, y: ((.5 + (x if right else -x) / L) * S, y0 + (1 - y / HP) * hp)
    def rect(x0, a, x1, b, c, r=0, ow=0): (u0, v0), (u1, v1) = q(x0, b), q(x1, a); g = (min(u0, u1), v0, max(u0, u1), v1); d.rounded_rectangle(g, r, fill=None if ow else c, outline=c if ow else None, width=ow or 1)
    d.rectangle((0, y0, S, y0 + hp - 1), fill=(250, 250, 250, 255))
    for a, b, c, e in ((-4.8, 4.35, 1.02, 1.30),): rect(a, c, b, e, WHITE); rect(a, c - .055, b, c - .02, GOLD); rect(a, e + .02, b, e + .055, GOLD)
    for x in (WF, WR): u, v = q(x, R); r = AR * K; d.ellipse((u - r - 5, v - r - 5, u + r + 5, v + r + 5), fill=(150, 154, 158, 0)); d.ellipse((u - r, v - r, u + r, v + r), fill=INK)
    for a, b in DOORS:
        rect(a, .72, b, 2.60, (30, 6, 8, 0), 6, 2); h = a + .1 if right or 1 else b - .1; rect(h, 1.40, h + .17, 1.47, STEEL, 2)
    for a, b, e, f in WIN: rect(a - .045, e - .045, b + .045, f + .045, INK, 9); rect(a, e, b, f, (34, 40, 45, 0), 7)
    f = font(.20 * K, 1); t = 'ENGINE'; u, v = q(3.62, 1.16); d.text((u, v), '306', font=font(.24 * K, 1), fill=(150, 14, 18, 0), anchor='mm'); u, v = q(1.42, 1.16); d.text((u, v), 'T10', font=font(.22 * K, 1), fill=(150, 14, 18, 0), anchor='mm')
    for a, b, e, f_ in CMP:
        rect(a - .03, e - .03, b + .03, f_ + .03, INK, 3); rect(a, e, b, f_, STEEL, 2); n = int((f_ - e) / .075)
        for i in range(n): y = e + (i + .5) * (f_ - e) / n; (u0, v0), (u1, _) = q(a, y), q(b, y); d.line((min(u0, u1), v0, max(u0, u1), v0), fill=(126, 130, 134, 0), width=2); d.line((min(u0, u1), v0 + 2, max(u0, u1), v0 + 2), fill=(198, 202, 206, 0), width=1)
        rect(a + .04, e + .05, b - .04, e + .10, (70, 73, 77, 0), 3)
    u, v = q(-2.3, 2.52); d.text((u, v), 'YONKERS FIRE DEPARTMENT', font=font(.17 * K), fill=GOLD, anchor='mm')
    a, b, e, f_ = PMP; rect(a - .02, e - .02, b + .02, f_ + .02, INK, 3); rect(a, e, b, f_, (182, 186, 190, 0), 3)      # the pump
    for i, (px, py, r) in enumerate(((.28, 2.12, .10), (.50, 2.14, .12), (.72, 2.12, .10), (.24, 1.88, .065), (.41, 1.88, .065), (.58, 1.88, .065), (.75, 1.88, .065))):
        u, v = q(px, py); r *= K; d.ellipse((u - r, v - r, u + r, v + r), fill=(60, 62, 66, 0)); r -= 2; d.ellipse((u - r, v - r, u + r, v + r), fill=(236, 236, 230, 0)); d.line((u, v, u - r * .6, v - r * .5), fill=(170, 20, 20, 0), width=2)
    for i in range(6): u, v = q(.19 + i * .12, 1.70); d.rectangle((u - 4, v - 5, u + 4, v + 5), fill=[(180, 24, 24, 0), (30, 70, 160, 0), (220, 170, 30, 0), (30, 120, 60, 0), (230, 230, 226, 0), (30, 30, 32, 0)][i])
    rect(-4.8, .55, 4.35, .70, (120, 124, 128, 0)); [rect(-4.8 + i * .16, .57, -4.72 + i * .16, .68, (150, 154, 158, 0), 2) for i in range(57)]                # diamond plate edge
side(0, True); side(hp, False); Y0 = hp * 2; FW = int(W * K) + 1
def face(x0, fn):
    q = lambda z, y: (x0 + (.5 + z / W) * FW, Y0 + (1 - y / HP) * hp)
    def rect(a, y0, b, y1, c, r=0): (u0, v0), (u1, v1) = q(min(a, b), y1), q(max(a, b), y0); d.rounded_rectangle((u0, v0, u1, v1), r, fill=c)
    fn(q, rect)
def front(q, rect):
    rect(-1.12, 1.50, 1.12, 2.52, INK, 12); rect(-1.06, 1.56, -.03, 2.46, (34, 40, 45, 0), 9); rect(.03, 1.56, 1.06, 2.46, (34, 40, 45, 0), 9)
    rect(-.62, .74, .62, 1.42, (196, 200, 204, 0), 9); [rect(-.56, .79 + i * .085, .56, .835 + i * .085, (22, 23, 25, 0), 2) for i in range(7)]; u, v = q(0, 1.455); d.text((u, v), 'YONKERS', font=font(.12 * K), fill=GOLD, anchor='mm')
    for s in (-1, 1):
        rect(s * 1.17, .78, s * .70, 1.02, (190, 194, 198, 0), 6); [rect(s * (c - .095), .81, s * (c + .095), .99, LAMP, 8) for c in (.82, 1.05)]; rect(s * 1.15, 1.07, s * .72, 1.20, RED, 4); rect(s * 1.15, 1.25, s * .72, 1.34, (232, 130, 20, 0), 3)
    rect(-.42, 2.60, .42, 2.76, WHITE, 3); u, v = q(0, 2.68); d.text((u, v), 'ENGINE 306', font=font(.125 * K), fill=(150, 14, 18, 0), anchor='mm')
def rear(q, rect):
    m = Image.new('L', (S, S), 0); md = ImageDraw.Draw(m); a, b = q(-1.2, 2.40), q(1.2, .72); md.rectangle((*a, *b), fill=255); md.rectangle((*q(-.62, 2.36), *q(.62, 1.0)), fill=0); ch = Image.new('RGBA', (S, S), YEL); cd = ImageDraw.Draw(ch); cu = q(0, 0)[0]
    for i in range(-3, 14): y = Y0 + hp - i * 34; [cd.polygon([(cu, y - 60), (cu + s * 200, y + 60), (cu + s * 200, y + 77), (cu, y - 43)], fill=(196, 24, 22, 0)) for s in (-1, 1)]
    im.paste(ch, (0, 0), m); rect(-.60, 1.02, .60, 2.34, STEEL, 4); [rect(-.57, 1.08 + i * .105, .57, 1.10 + i * .105, (122, 126, 130, 0)) for i in range(12)]
    for s in (-1, 1): rect(s * 1.19, .82, s * 1.0, 1.02, RED, 3); rect(s * 1.19, 1.05, s * 1.0, 1.19, (232, 130, 20, 0), 3); rect(s * 1.19, 1.22, s * 1.0, 1.36, (235, 235, 238, 0), 3); rect(s * 1.19, 2.18, s * .98, 2.36, RED, 3)
    rect(-.5, 2.45, .5, 2.62, (250, 250, 250, 255)); u, v = q(0, 2.54); d.text((u, v), 'KEEP BACK 200 FEET', font=font(.085 * K), fill=GOLD, anchor='mm'); rect(-.16, .76, .16, .92, (238, 238, 234, 0), 2); u, v = q(0, .84); d.text((u, v), 'YFD', font=font(.12 * K), fill=(20, 40, 96, 0), anchor='mm')
FX, RX = 0, FW + 4; face(FX, front); face(RX, rear)
CELL = {}; cx, cy = RX + FW + 14, Y0 + 14
for i, (n, c) in enumerate(dict(paint=(250, 250, 250, 255), white=WHITE, gold=GOLD, steel=(196, 200, 204, 0), plate=(150, 154, 158, 0), ink=INK, rub=(26, 27, 29, 0), hose=(206, 190, 140, 0), hose2=(196, 160, 52, 0), red=(168, 20, 22, 0), blue=(40, 80, 170, 0), lens=(214, 26, 20, 0), alu=(182, 186, 190, 0), tan=(120, 104, 78, 0), bar=(236, 238, 240, 0)).items()):
    x, y = cx + (i % 5) * 34, cy + (i // 5) * 34; d.rectangle((x - 14, y - 14, x + 14, y + 14), fill=c); CELL[n] = (x / S, y / S)
im.save(f'{OUT}/engine.webp', quality=86, method=6, exact=True)
# ------------------------------------------------------------ shapes. x forward, y up, z right. kind: 0 picture, 40 glass, 80 black, 120 chrome
T = []
def quad(ps, n, uv, mt=0, two=False):
    ps = [np.array(p, float) for p in ps]; ns = n if isinstance(n, list) else [n] * len(ps); ns = [np.array(q, float) / (np.linalg.norm(q) + 1e-9) for q in ns]; uvs = uv if isinstance(uv, list) else [CELL[uv] if isinstance(uv, str) else uv] * len(ps)
    g = np.cross(ps[1] - ps[0], ps[2] - ps[0]); g = g if np.linalg.norm(g) > 1e-9 or len(ps) < 4 else np.cross(ps[2] - ps[0], ps[3] - ps[0]); o = list(range(len(ps)))
    if g @ sum(ns) < 0: o = o[::-1]
    for a in range(1, len(o) - 1):
        if np.linalg.norm(np.cross(ps[o[a]] - ps[o[0]], ps[o[a + 1]] - ps[o[0]])) > 1e-8: T.append([(ps[i], ns[i], uvs[i], mt) for i in (o[0], o[a], o[a + 1])])
    if two: quad(ps, [-q for q in ns], uvs, mt)
SIDE = lambda x, y, right: (.5 + (x if right else -x) / L * .998, ((0 if right else hp) + (1 - min(y, 3.19) / HP) * hp) / S)
FUV = lambda x0, z, y: ((x0 + (.5 + z / W * .995) * FW) / S, (Y0 + (1 - min(y, 3.19) / HP) * hp) / S)
def box(x0, x1, y0, y1, z0, z1, c='paint', mt=0, skip=''):
    f = {'x+': ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0)), 'x-': ([(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)], (-1, 0, 0)), 'y+': ([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0)), 'y-': ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)), 'z+': ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1)), 'z-': ([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1))}
    for s, (ps, n) in f.items():
        if s not in skip: quad(ps, n, c, mt)
def soft(x0, x1, y0, y1, z0, z1, r, c='paint', mt=0):
    """a box with round looking edges"""
    lo, hi = np.array((x0, y0, z0), float), np.array((x1, y1, z1), float); V = lambda a, s, u, v: (lambda p: p)([None])
    def pt(a, sg):                                                                     # a: axis of the face, sg: three signs
        p = np.zeros(3); n = np.zeros(3)
        for i in range(3): e = hi[i] if sg[i] > 0 else lo[i]; p[i] = e if i == a else e - sg[i] * r
        n[a] = sg[a]; return p, n
    for a in range(3):
        u, v = (a + 1) % 3, (a + 2) % 3
        for s in (-1, 1):
            q = []
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)): g = [0] * 3; g[a], g[u], g[v] = s, i, j; q.append(pt(a, g))
            quad([p for p, _ in q], [n for _, n in q], c, mt)
        for s in (-1, 1):
            for t in (-1, 1):                                                          # the edge between faces a and u
                q = []
                for f, w in ((a, -1), (a, 1), (u, 1), (u, -1)): g = [0] * 3; g[a], g[u], g[v] = s, t, w; q.append(pt(f, g))
                quad([p for p, _ in q], [n for _, n in q], c, mt)
    for i in (-1, 1):
        for j in (-1, 1):
            for k in (-1, 1): q = [pt(a, (i, j, k)) for a in range(3)]; quad([p for p, _ in q], [n for _, n in q], c, mt)
def tube(a, b, r, c, n=6, mt=0, cap=False):
    a, b = np.array(a, float), np.array(b, float); u = b - a; u /= np.linalg.norm(u); s = np.cross(u, (0, 1, 0) if abs(u[1]) < .9 else (1, 0, 0)); s /= np.linalg.norm(s); t = np.cross(u, s); D = [s * math.cos(i / n * math.tau) + t * math.sin(i / n * math.tau) for i in range(n + 1)]
    for i in range(n): quad([a + D[i] * r, a + D[i + 1] * r, b + D[i + 1] * r, b + D[i] * r], [D[i], D[i + 1], D[i + 1], D[i]], c, mt)
    if cap: [quad([p + D[i] * r for i in range(n)], w, c, mt) for p, w in ((a, -u), (b, u))]
def ball(x, y, z, r, c, mt, n=8, m=5, sx=1):
    P = lambda i, j: np.array((math.cos(j * math.pi / m) * sx, math.sin(j * math.pi / m) * math.cos(i * math.tau / n), math.sin(j * math.pi / m) * math.sin(i * math.tau / n)))
    for i in range(n):
        for j in range(m): q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; quad([np.array((x, y, z)) + v * r for v in q], q, c, mt)
def arch(cx, sg, n):
    x0, x1, y0, y1, r = cx - AR, cx + AR, .62, 1.30, AR - .02; a0 = math.asin((y0 - R) / r); A = sorted({a0, math.pi - a0, *np.linspace(a0, math.pi - a0, n), math.atan2(y1 - R, x1 - cx), math.atan2(y1 - R, x0 - cx)}); P = [(cx + r * math.cos(a), R + r * math.sin(a)) for a in A]; Q = []
    for a in A: u, v = math.cos(a), math.sin(a); t = min((x1 - cx) / u if u > 1e-6 else (x0 - cx) / u if u < -1e-6 else 9, (y1 - R) / v if v > 1e-6 else (y0 - R) / v if v < -1e-6 else 9); Q.append((cx + u * t, R + v * t))
    z = sg * ZW
    for i in range(len(A) - 1):
        quad([(*P[i], z), (*P[i + 1], z), (*Q[i + 1], z), (*Q[i], z)], (0, 0, sg), [SIDE(q[0], q[1], sg > 0) for q in (P[i], P[i + 1], Q[i + 1], Q[i])]); m = (A[i] + A[i + 1]) / 2; e = sg * .045; o = lambda p, k: (cx + (p[0] - cx) * k, R + (p[1] - R) * k)
        quad([(*P[i], z + e), (*P[i + 1], z + e), (*P[i + 1], sg * .72), (*P[i], sg * .72)], (-math.cos(m), -math.sin(m), 0), 'rub', 80)
        quad([(*P[i], z + e), (*P[i + 1], z + e), (*o(P[i + 1], 1.07), z + e), (*o(P[i], 1.07), z + e)], (0, 0, sg), 'steel', 120); quad([(*o(P[i], 1.07), z), (*o(P[i + 1], 1.07), z), (*o(P[i + 1], 1.07), z + e), (*o(P[i], 1.07), z + e)], (math.cos(m), math.sin(m), 0), 'steel', 120)
    quad([(*p, sg * .72) for p in P], (0, 0, sg), 'rub', 80)
FC = [(4.06, ZW, .06, 1), (4.19, 1.205, .42, .9), (4.27, 1.11, .82, .57), (4.31, .94, .99, .12), (4.33, 0, 1, 0)]; ROWS = [(.62, 0, 0), (.72, 0, 0), (1.30, 0, 0), (1.56, 0, 0), (1.60, 0, 0), (1.74, 0, 0), (2.42, 0, 0), (2.46, 0, 0), (2.62, 0, .1), (2.75, .035, .5), (2.83, .11, 1.05), (2.86, .24, 1.45)]
rake = lambda x, y: x - max(0, y - 1.5) * .10 * max(0, min(1, (x - 3.9) / .3))
def cab(lod):
    fc = FC if lod < 2 else [FC[0], FC[2], FC[4]]; rows = ROWS if lod < 2 else [ROWS[i] for i in (0, 2, 3, 6, 8, 11)]; xs = sorted({.90, 4.06, *([v for w in WIN for v in w[:2]] if lod < 2 else [1.0, 4.0]), WF - AR, WF + AR})
    per = [(x, ZW, 0, 1, 'R') for x in xs] + [(*c, 'F') for c in fc[1:]]; per += [(x, -z, a, -b, 'F') for x, z, a, b in fc[1:][::-1][1:]] + [(x, -ZW, 0, -1, 'L') for x in xs[::-1]]
    def pt(c, r): x, z, a, b, _ = per[c]; y, i, t = rows[r]; return np.array((rake(x, y) - a * i, y, z - b * i)), np.array((a * math.cos(t), math.sin(t), b * math.cos(t)))
    for c in range(len(per) - 1):
        A, B = per[c], per[c + 1]; s = 'R' if A[4] == 'R' and B[4] == 'R' else 'L' if A[4] == 'L' and B[4] == 'L' else 'F'
        for r in range(len(rows) - 1):
            xm, ym, zm = (A[0] + B[0]) / 2, (rows[r][0] + rows[r + 1][0]) / 2, (A[1] + B[1]) / 2; h = 0
            if s != 'F' and abs(xm - WF) < AR and ym < 1.30: continue
            if s != 'F': h = any(a < xm < b and e < ym < f for a, b, e, f in WIN) if lod < 2 else 1.56 < ym < 2.42 and 1 < xm < 4
            elif 1.56 < ym < 2.46 and abs(zm) < 1.14: h = 1
            q = [pt(c, r), pt(c + 1, r), pt(c + 1, r + 1), pt(c, r + 1)]; ps, ns = [a for a, _ in q], [b for _, b in q]
            top = ym > 2.62; uv = [CELL['white']] * 4 if top else [SIDE(p[0], p[1], s == 'R') for p in ps] if s != 'F' else [FUV(FX, -p[2] if 0 else -p[2], p[1]) for p in ps]
            quad(ps, ns, uv, 40 if h else 0)
    e = len(rows) - 1; pts = [pt(c, e)[0] for c in range(len(per))]; n = len(pts)
    for i in range(n // 2): a, b, c, f = pts[i], pts[i + 1], pts[n - 2 - i], pts[n - 1 - i]; quad([a, b, c, f] if i < n // 2 - 1 else [a, b, f], (0, 1, 0), 'white')
    quad([(.90, .62, -ZW), (.90, .62, ZW), (.90, 2.75, ZW), (.90, 2.75, -ZW)], (-1, 0, 0), 'paint'); quad([(.90, 2.75, -ZW), (.90, 2.75, ZW), (.90, 2.86, 1.0), (.90, 2.86, -1.0)], (-1, 0, 0), 'white'); [arch(WF, s, 13 if lod == 0 else 8) for s in (1, -1)] if lod < 2 else None
    box(.9, 4.0, .56, .63, -.72, .72, 'rub', 80, 'y+'); 
def bed(lod):
    xs = sorted({-4.70, .90, *([v for c in CMP for v in c[:2]] + [*PMP[:2]] if lod < 1 else []), WR - AR, WR + AR}); ys = [.62, .72, 1.30, 1.36, 2.36, 2.62] if lod < 2 else [.62, 1.30, 2.62]; HO = [*CMP, PMP] if lod < 1 else []
    for sg in (1, -1):
        for a, b in zip(xs, xs[1:]):
            for e, f in zip(ys, ys[1:]):
                x, y = (a + b) / 2, (e + f) / 2
                if abs(x - WR) < AR and y < 1.30 and lod < 2 or any(p < x < q and u < y < v for p, q, u, v in HO): continue
                quad([(a, e, sg * ZW), (b, e, sg * ZW), (b, f, sg * ZW), (a, f, sg * ZW)], (0, 0, sg), [SIDE(p, q, sg > 0) for p, q in ((a, e), (b, e), (b, f), (a, f))])
        for i, (a, b, e, f) in enumerate(HO):                                          # doors sit a little inside
            z, w = sg * ZW, sg * (ZW - .045); quad([(a, e, w), (b, e, w), (b, f, w), (a, f, w)], (0, 0, sg), [SIDE(p, q, sg > 0) for p, q in ((a, e), (b, e), (b, f), (a, f))]); O = [(a, e), (b, e), (b, f), (a, f)]; [quad([(*O[k], z), (*O[(k + 1) % 4], z), (*O[(k + 1) % 4], w), (*O[k], w)], [(0, 1, 0), (-1, 0, 0), (0, -1, 0), (1, 0, 0)][k], 'steel', 0) for k in range(4)]
        if lod < 2: arch(WR, sg, 13 if lod == 0 else 8)
    rb = [(-1.2, .72), (1.2, .72), (1.2, 2.40), (-1.2, 2.40)]; quad([(-4.70, .62, -ZW), (-4.70, .62, ZW), (-4.70, 2.62, ZW), (-4.70, 2.62, -ZW)], (-1, 0, 0), [FUV(RX, z, y) for z, y in ((-ZW, .62), (ZW, .62), (ZW, 2.62), (-ZW, 2.62))])
    # the bed for the hoses: walls, floor, folded hose in long rows
    for sg in (1, -1): box(-4.70, .30, 2.62, 2.66, *sorted((sg * ZW, sg * (ZW - .16))), 'alu', 0, 'y-'); quad([(-4.70, 2.36, sg * (ZW - .16)), (.30, 2.36, sg * (ZW - .16)), (.30, 2.66, sg * (ZW - .16)), (-4.70, 2.66, sg * (ZW - .16))], (0, 0, -sg), 'alu')
    if lod < 2:
        W4 = [(-1.05, 'hose'), (-.52, 'hose2'), (0, 'hose'), (.52, 'hose')]
        for k, (z, c) in enumerate(W4):
            if lod: box(-4.55, -.35, 2.36, 2.58 + .02 * (k % 2), z, z + .50, c, 0, 'y-'); continue
            for i in range(6): soft(-4.60 + .03 * (i % 2), -.32 - .04 * (i % 3), 2.40, 2.57 + .018 * ((i * 7 + k * 3) % 4), z + .012 + i * .081, z + .012 + i * .081 + .076, .028, c)
        [box(-4.62, -.30, 2.36, 2.72, z - .012, z + .012, 'alu') for z in (-.54, -.02, .50)] if not lod else None
    else: quad([(-4.6, 2.56, -1.08), (.3, 2.56, -1.08), (.3, 2.56, 1.08), (-4.6, 2.56, 1.08)], (0, 1, 0), 'hose')
    box(.30, .90, 2.60, 2.66, -ZW, ZW, 'plate', 0, 'y-'); box(-4.70, 4.0, .56, .62, -.72, .72, 'rub', 80, 'y+') if lod < 2 else None
    box(-5.02 + .22, -4.70, .56, .63, -1.22, 1.22, 'plate', 0, 'x+')
def bits(lod):
    # bumper, tray, bell, siren
    if lod < 2: soft(4.20, 4.80, .56, .90, -1.22, 1.22, .06, 'steel', 120) if lod == 0 else box(4.20, 4.80, .56, .90, -1.22, 1.22, 'steel', 120, 'x-')
    else: box(4.20, 4.80, .56, .90, -1.22, 1.22, 'steel', 120, 'x-')
    box(4.32, 4.74, .90, .915, -1.1, 1.1, 'plate', 0, 'y-')
    # light bar
    for a, b, c in ((-.98, -.42, 'lens'), (-.42, .42, 'bar'), (.42, .98, 'lens')): (soft(3.42, 3.78, 2.90, 3.06, a + .01, b - .01, .04, c) if lod == 0 else box(3.42, 3.78, 2.86, 3.06, a, b, c, 0, 'y-'))
    if lod < 1:
        box(3.46, 3.74, 2.85, 2.91, -.8, .8, 'ink', 80); ball(4.74, 1.02, .62, .13, 'steel', 120, 10, 6); tube((4.70, .90, -.62), (4.70, 1.0, -.62), .03, 'steel', 6, 120); tube((4.70, 1.0, -.62), (4.70, 1.2, -.62), .11, 'gold', 10, 0, True); ball(4.70, 1.2, -.62, .07, 'gold', 0, 8, 4)
        for i in range(5): soft(4.36, 4.70, .915, .965 + .012 * (i % 2), -.44 + i * .17, -.29 + i * .17, .02, 'hose2')
        # headlight frames, grille frame
        for s in (1, -1):
            for y in (.77, 1.03): box(4.300, 4.345, y - .012, y + .012, *sorted((s * .69, s * 1.12)), 'steel', 120, 'x-')
            for z in (.69, .935, 1.12): x = 4.300 if z < 1 else 4.262; box(x, x + .045, .77, 1.03, s * z - .012, s * z + .012, 'steel', 120, 'x-')
            # mirrors, grab rails, steps, side lamps
            tube((4.12, 2.36, s * 1.22), (4.36, 2.40, s * 1.44), .018, 'steel', 5, 120); tube((4.12, 1.72, s * 1.24), (4.36, 1.76, s * 1.44), .018, 'steel', 5, 120); soft(4.31, 4.41, 1.70, 2.38, s * 1.45 - .12, s * 1.45 + .12, .03, 'ink', 80); quad([(4.309, 1.75, s * 1.45 - .09), (4.309, 1.75, s * 1.45 + .09), (4.309, 2.33, s * 1.45 + .09), (4.309, 2.33, s * 1.45 - .09)], (-1, 0, 0), (.5, .5), 40)
            for x in (3.12, .94): tube((x, 1.35, s * 1.31), (x, 2.30, s * 1.31), .017, 'steel', 6, 120); [tube((x, y, s * 1.24), (x, y, s * 1.31), .014, 'steel', 5, 120) for y in (1.38, 2.27)]
            for a, b in DOORS: box(a + .05, b - .05, .40, .44, *sorted((s * .95, s * 1.22)), 'plate'); [box(x - .02, x + .02, .44, .62, *sorted((s * 1.0, s * 1.04)), 'rub', 80) for x in (a + .12, b - .12)]
            for x in (-4.55, -2.45, .5): box(x - .09, x + .09, 2.44, 2.54, *sorted((s * ZW, s * (ZW + .025))), 'lens', 0, 'y-')
            # pump: caps, handles
            for x, y, r in ((.30, 1.32, .095), (.66, 1.32, .095), (.48, 1.02, .16)): z = s * (ZW - .045); tube((x, y, z), (x, y, z + s * .10), r, 'steel', 12, 120, True); [tube((x + math.cos(t) * r, y + math.sin(t) * r, z + s * .06), (x + math.cos(t) * r * 1.3, y + math.sin(t) * r * 1.3, z + s * .06), .013, 'steel', 4, 120) for t in (.8, .8 + math.pi)]
            for i in range(6): x = .19 + i * .12; tube((x, 1.58, s * (ZW - .045)), (x, 1.58, s * (ZW + .035)), .009, 'steel', 4, 120); ball(x, 1.58, s * (ZW + .04), .018, ['red', 'blue', 'gold', 'steel', 'white', 'ink'][i], 0, 6, 4)
            box(-4.70, .88, 2.655, 2.68, *sorted((s * (ZW - .02), s * (ZW - .05))), 'steel', 120)
            # steps on the back, handles
            tube((-4.76, 1.0, s * .80), (-4.76, 2.4, s * .80), .017, 'steel', 6, 120); [tube((-4.70, y, s * .80), (-4.76, y, s * .80), .013, 'steel', 5, 120) for y in (1.02, 2.38)]
        # two hard hoses on the left, a ladder on the right
        for k, y in enumerate((2.83, 2.83)): z = -1.14 + k * .17; tube((-4.4, y, z), (.2, y, z), .075, 'ink', 9, 80); [tube((x, y, z), (x + .14, y, z), .085, 'steel', 9, 120, True) for x in (-4.5, .15)]
        [box(x - .02, x + .02, 2.62, 2.80, -1.22, -.86, 'steel', 120) for x in (-3.6, -.6)]
        for y in (2.74, 3.16): box(-4.5, .5, y - .035, y + .035, 1.12, 1.16, 'alu', 0); box(-4.3, .3, y - .03, y + .03, 1.18, 1.215, 'alu', 0)
        for i in range(17): x = -4.35 + i * .295; tube((x, 2.74, 1.14), (x, 3.16, 1.14), .016, 'alu', 5, 0)
        [box(x - .02, x + .02, 2.62, 3.2, 1.10, 1.12, 'steel', 120) for x in (-3.6, -.6)]
        # water gun, box on the cab roof, horns, lamps on poles
        tube((.60, 2.66, 0), (.60, 2.92, 0), .10, 'red', 10, 0, True); ball(.60, 2.98, 0, .12, 'steel', 120, 10, 6); tube((.60, 3.0, 0), (1.28, 3.10, 0), .055, 'red', 9, 0, True); tube((1.28, 3.10, 0), (1.42, 3.12, 0), .075, 'ink', 9, 80, True); soft(1.5, 2.5, 2.84, 3.0, -.5, .5, .05, 'white')
        for z in (.62, .80): tube((2.55, 2.94, z), (3.15, 2.94, z), .03, 'steel', 8, 120); tube((3.15, 2.94, z), (3.30, 2.94, z), .055, 'steel', 8, 120, True)
        for s in (1, -1): soft(-4.66, -4.52, 2.70, 2.88, s * .98 - .09, s * .98 + .09, .03, 'lens')
        for z in (-.34, .02): tube((4.33, 1.56, z), (4.25, 2.22, z + .34), .009, 'rub', 4, 80)
        box(4.245, 4.30, 1.56, 2.46, -.022, .022, 'rub', 80); [quad([(4.36, .62, z), (4.36, .62, z + .02), (4.36, .9, z + .02), (4.36, .9, z)], (1, 0, 0), 'steel', 120) for z in ()]
    elif lod == 1:
        for s in (1, -1): box(4.31, 4.41, 1.70, 2.38, s * 1.45 - .12, s * 1.45 + .12, 'ink', 80); tube((4.12, 2.36, s * 1.22), (4.36, 2.36, s * 1.44), .02, 'steel', 3, 120)
        box(-4.4, .2, 2.74, 2.9, -1.2, -.9, 'ink', 80); [box(-4.5, .5, y - .035, y + .035, 1.12, 1.2, 'alu') for y in (2.74, 3.16)]; [box(-4.35 + i * .59, -4.31 + i * .59, 2.74, 3.16, 1.13, 1.17, 'alu', 0, 'y+y-') for i in range(9)]; box(.55, 1.4, 2.66, 3.1, -.08, .08, 'red')
    else: box(-4.5, .5, 2.62, 3.1, 1.10, 1.2, 'alu')
# ------------------------------------------------------------ pack: same format as the other cars
def put(a):
    global blob; blob += b'\0' * (-len(blob) % 4); o = len(blob); blob += a.tobytes(); return o
rng = np.random.default_rng(1); DIR = rng.normal(size=(24, 3)); DIR /= np.linalg.norm(DIR, axis=1, keepdims=True)
def ray(a):
    """one direction for all corners: how much of it is blocked, and how much it counts"""
    v, P, N, tri = a; A, E1, E2 = tri[:, 0], tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]; dn = N @ v; w = np.abs(dn); hit = np.zeros(len(P))
    for sg in (1, -1):
        m = np.where((dn > 0) == (sg > 0))[0]; v_ = v * sg; h = np.cross(v_, E2); a = np.einsum('ij,ij->i', E1, h); ok = np.abs(a) > 1e-9; f = np.where(ok, 1 / np.where(ok, a, 1), 0)
        for s in range(0, len(m), 300):
            i = m[s:s + 300]; o = P[i] + N[i] * .012; q = o[:, None] - A[None]; u = np.einsum('ijk,jk->ij', q, h) * f; r = np.cross(q, E1[None]); vv = (r @ v_) * f; t = np.einsum('ijk,jk->ij', r, E2) * f; b = ((u > 0) & (vv > 0) & (u + vv < 1) & (t > .001) & (t < .8) & ok).any(1); g = (v_[1] < 0) & (o[:, 1] < .9) & ((o[:, 1] + .02) / max(1e-6, -v_[1]) < .9); hit[i] = w[i] * (b | g)
    return hit, w
def shade(P, N, tri):
    """how much sky each corner sees"""
    with Pool(4) as p: r = p.map(ray, [(v, P, N, tri) for v in DIR])
    return .18 + .82 * (1 - sum(h for h, _ in r) / np.maximum(sum(w for _, w in r), 1e-6)) ** .75
def pack(tris, bake=True):
    key = {}; P, N, U, M, I = [], [], [], [], []
    for t in tris:
        for p, n, uv, mt in t:
            q = (*np.round(p, 4), *np.round(n, 2), round(uv[0], 4), round(uv[1], 4), mt)
            if q not in key: key[q] = len(P); P.append(p); N.append(n); U.append(uv); M.append(mt)
            I.append(key[q])
    P, N, M = np.array(P), np.array(N), np.array(M); a = shade(P, N, np.array([[c[0] for c in t] for t in tris])) if bake else np.ones(len(P)) * .9; a[M == 40] = 1; assert len(P) < 65536
    return dict(n=len(P), ni=len(I), p=put(np.round(P * 2000).astype(np.int16)), nn=put(np.round(np.c_[N * 127, np.zeros(len(N))]).astype(np.int8)), uv=put(np.round(np.clip(np.array(U), 0, 1) * 65535).astype(np.uint16)), c=put(np.c_[M, (a * 255)].astype(np.uint8)), i=put(np.array(I, np.uint16)))
def run(lod):
    T.clear(); cab(lod); bed(lod); bits(lod); r = pack(list(T)); print('lod', lod, 'triangles', r['ni'] // 3, 'corners', r['n'], flush=True); return r
def wheels():
    o = []
    for e in J['truck']['wheel']:
        g = lambda k, t, n: np.frombuffer(bytes(blob), t, n, e[k]).copy(); p = g('p', np.int16, e['n'] * 3).reshape(-1, 3).astype(float); p[:, :2] *= R / J['truck']['R']; p[:, 2] *= 1.1; o.append(dict(n=e['n'], ni=e['ni'], p=put(np.round(p).astype(np.int16)), **{k: e[k] for k in ('nn', 'uv', 'c', 'i')}))
    return o
l0 = [run(i) for i in (0, 1, 2)]; J['engine'] = dict(lod=[*l0, l0[2]], wheel=wheels(), L=L, W=W, H=2.95, R=R, wf=WF, wr=WR, tw=1.02, hood=1.5, seat=[3.42, .70, .62], big=0, at=AT)
open(f'{OUT}/cars.bin', 'wb').write(blob); json.dump(J, open(f'{OUT}/cars.json', 'w'), separators=(',', ':')); print(len(blob) - AT, 'new bytes', os.path.getsize(f'{OUT}/engine.webp'), 'picture')
