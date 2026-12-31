"""Police uniform: a dark shirt with a body armour carrier, badge, name tag, radio pouch, patches and big POLICE letters, and trousers with a belt.
Drawn on the shape of the shirt and the trousers, so everything sits where it belongs on every body.
usage: police.py <assets/humans>"""
import sys, json, math, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
D = sys.argv[1]; J = json.load(open(D + '/humans.json')); B = open(D + '/humans.bin', 'rb').read(); arr = lambda o, t, n: np.frombuffer(B, t, n, o); S = 1024; rs = np.random.default_rng(9)
def sheet(k):
    """where every dot of the picture is on the body"""
    e = J['parts'][k]; P = arr(e['p'], np.int16, e['np'] * 3).reshape(-1, 3) * 1e-4; w = arr(e['weld'], np.uint16, e['nv']).astype(int); U = arr(e['uv'], np.uint16, e['nv'] * 2).reshape(-1, 2) / 32767; I = arr(e['lod'][0][0], np.uint16, e['lod'][0][1]).reshape(-1, 3).astype(int); Q = P[w]; N = np.zeros_like(P); c = np.cross(P[w[I[:, 1]]] - P[w[I[:, 0]]], P[w[I[:, 2]]] - P[w[I[:, 0]]])
    for i in range(3): np.add.at(N, w[I[:, i]], c)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; A = np.c_[Q, N[w]]; out, hit, X = np.zeros((S, S, 6)), np.zeros((S, S), bool), U * S
    for t in I:
        a, b, c = X[t]; lo = np.maximum(np.floor(np.min([a, b, c], 0) - 4).astype(int), 0); hi = np.minimum(np.ceil(np.max([a, b, c], 0) + 4).astype(int), S); d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9 or (hi <= lo).any(): continue
        yy, xx = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]] + .5; u = ((b[1] - c[1]) * (xx - c[0]) + (c[0] - b[0]) * (yy - c[1])) / d; v = ((c[1] - a[1]) * (xx - c[0]) + (a[0] - c[0]) * (yy - c[1])) / d; q = 1 - u - v; k_ = 3.2 / max(math.sqrt(abs(d)), 1); inn = (u >= 0) & (v >= 0) & (q >= 0); s = np.s_[lo[1]:hi[1], lo[0]:hi[0]]; ok = (u > -k_) & (v > -k_) & (q > -k_) & (inn | ~hit[s]); z = u[..., None] * A[t[0]] + v[..., None] * A[t[1]] + q[..., None] * A[t[2]]; out[s][ok] = z[ok]; hit[s] |= inn
    return out, (np.abs(out).sum(-1) > 0)
sm = lambda a, b, t: (lambda k: k * k * (3 - 2 * k))(np.clip((t - a) / (b - a), 0, 1)); rgb = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], float)
def sdf(poly, X, Y):
    p = np.array(poly, float); d = np.full(X.shape, 9.); ins = np.zeros(X.shape, bool)
    for a, b in zip(p, np.roll(p, -1, 0)):
        g = b - a; t = np.clip(((X - a[0]) * g[0] + (Y - a[1]) * g[1]) / (g @ g + 1e-12), 0, 1); d = np.minimum(d, np.hypot(X - a[0] - g[0] * t, Y - a[1] - g[1] * t)); c = (a[1] > Y) != (b[1] > Y); ins ^= c & (X < (b[0] - a[0]) * (Y - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
    return np.where(ins, -d, d)
rect = lambda X, Y, cx, cy, w, h, r=.004: np.hypot(np.maximum(np.abs(X - cx) - w / 2 + r, 0), np.maximum(np.abs(Y - cy) - h / 2 + r, 0)) + np.minimum(np.maximum(np.abs(X - cx) - w / 2 + r, np.abs(Y - cy) - h / 2 + r), 0) - r
fine = np.asarray(Image.fromarray((rs.random((S, S)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7)), float) / 255 - .5; soft = np.asarray(Image.fromarray((rs.random((S, S)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7)), float) / 255 - .5
class Pic:
    def __init__(s, base): s.a = np.zeros((S, S, 3)); s.a[:] = rgb(base)
    def mix(s, m, c): c = rgb(c) if isinstance(c, str) else c; s.a += (c - s.a) * np.clip(m, 0, 1)[..., None]
    def dark(s, m): s.a *= (1 - np.clip(m, -.8, 1))[..., None]
    def piece(s, w, d, col, along=None, stitch=None, edge=.4, e=.0011, shade=.35):
        m = w * sm(e, -e, d); s.dark(w * shade * sm(.007, .0004, d) * (d > 0)); s.mix(m, col); s.dark(m * edge * sm(-.003, -.0003, d)); s.dark(-m * .18 * (sm(-.008, -.005, d) - sm(-.005, -.002, d)))
        if stitch is not None: q = -d - .0055; s.mix(m * .8 * np.exp(-(q / .0010) ** 2) * (np.sin(along * 2 * math.pi / .0075) > -.3), stitch)
FONT = next(f for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf') if os.path.exists(f))
def text(t, wide, tall, sp=1.0):
    n = 900; im = Image.new('L', (n, int(n * tall / wide)), 0); g = ImageDraw.Draw(im); f = ImageFont.truetype(FONT, int(im.height * .98)); k = len(t)
    for i, c in enumerate(t): g.text((n * (i + .5) / k, im.height * .5), c, font=f, fill=255, anchor='mm')
    return np.asarray(im, float) / 255
def put(mask, X, Y, cx, cy, wide, tall, w):
    i, j = ((X - cx) / wide + .5) * mask.shape[1], (.5 - (Y - cy) / tall) * mask.shape[0]; ok = w & (i >= 0) & (i < mask.shape[1] - 1) & (j >= 0) & (j < mask.shape[0] - 1); o = np.zeros((S, S)); o[ok] = mask[j[ok].astype(int), i[ok].astype(int)]; return o
def shield(X, Y, cx, cy, w, h): return sdf([(cx + a * w, cy + b * h) for a, b in ((-.42, .40), (-.20, .36), (0, .52), (.20, .36), (.42, .40), (.50, .10), (.40, -.22), (0, -.52), (-.40, -.22), (-.50, .10))], X, Y)
def save(p, n): Image.fromarray(p.a.clip(0, 255).astype(np.uint8)).save(f'{D}/tex/{n}.webp', quality=86, method=6); return p.a.clip(0, 255).astype(np.uint8)
def shirt():
    G, on = sheet('tuck_m'); x, y, z, nx, ny, nz = [G[..., i] for i in range(6)]; H, V = np.mgrid[0:S, 0:S][::-1] / S; front = on & (V < .5) & (H < .70); back = on & (V >= .5) & (H < .70); collar = on & (H > .60) & (V > .80); sleeve = on & (np.abs(x) > .200 + .10 * np.clip(.56 - y, 0, .2)) ; cuff = on & (H > .64) & (V < .45); front &= ~collar; back &= ~collar
    p = Pic('#1b2438'); tw = .10 * np.sin((x + y) * 2 * math.pi / .0042); p.a *= (1 + on * (tw + fine * .22 + soft * .7))[..., None]; p.mix(collar | cuff, '#172034'); p.a *= (1 + (collar | cuff) * fine * .2)[..., None]
    p.dark((front | back) * .5 * np.exp(-((np.abs(x) - (.196 + .05 * np.clip(.56 - y, 0, .2))) / .0016) ** 2) * (y > .40))                                    # sleeve seams
    # patch on both shoulders: a shield with a star
    pv = on & (np.abs(x) > .19) & (y > .42); a = z - .030; b = y - .505 + (np.abs(x) - .262) * .35
    for f_ in (front, back): d = shield(a, b, 0, 0, .070, .078); w = pv & f_; p.piece(w, d, '#d3a93b', shade=.2); p.piece(w, d + .0045, '#142a63', edge=.2, shade=0); star = sdf([(math.sin(i * math.pi / 5) * r * .0175, .006 + math.cos(i * math.pi / 5) * r * .0175) for i, r in enumerate([1, .42] * 5)], a, b); p.mix(w * sm(.0008, -.0008, star), '#f0d684')
    # shirt front: buttons under the vest edge
    p.dark(front * .45 * np.exp(-((x - .012) / .0012) ** 2) * (y > .55))
    # the armour carrier, front and back, with straps over the shoulders
    half = lambda Y: np.interp(Y, [.24, .27, .40, .46, .52, .56, .585], [.150, .176, .186, .176, .132, .120, .118])
    vest = np.maximum(np.maximum(np.abs(x) - half(y), .245 - y), y - .582); neck = np.hypot(x / 1.0, (y - .640) / 1.12) - .098; vest = np.maximum(vest, -neck); strap = np.maximum(np.maximum(np.abs(np.abs(x) - .098) - .027, .55 - y), y - .70); body = np.minimum(vest, strap)
    for f_ in (front, back):
        p.piece(f_, body, '#14161b', along=x + y, stitch='#30343d', shade=.55); m = f_ * sm(.001, -.001, body); p.a *= (1 + m * (.16 * np.sin(x * 2 * math.pi / .0034) * np.sin(y * 2 * math.pi / .0034) + fine * .3 + soft * .9))[..., None]
        for i in range(4): yy = .275 + i * .030; q = np.abs(y - yy) - .0095; w = f_ & (np.abs(x) < half(y) - .014); p.piece(w, q, '#1d2027', edge=.5, shade=.6); p.dark(w * (q < 0) * .55 * np.exp(-(((x + .019) % .038 - .019) / .0013) ** 2))        # rows of loops
    # front: zip, letters, badge, name, pouches
    p.dark(front * (body < 0) * .7 * np.exp(-(x / .0022) ** 2)); p.mix(front * (body < 0) * np.exp(-(x / .0011) ** 2) * (np.sin(y * 2 * math.pi / .004) > 0) * .5, '#8b8f97')

    d = rect(x, y, -.078, .470, .118, .034); p.piece(front, d, '#0c0d10', along=x, stitch='#3a3e47', shade=.5); p.mix(put(text("POLICE", .104, .024), x, y, -.078, .470, .104, .024, front), '#e9ebee')
    d = shield(x, y, .082, .478, .050, .060); p.piece(front, d, '#c99a2e', shade=.6, edge=.5); r = np.hypot(x - .082, y - .479); p.piece(front, d + .0045, '#e7c564', shade=.25, edge=.35); p.dark(front * (d < 0) * .30 * (np.sin(np.arctan2(y - .479, x - .082) * 22) > 0) * (r > .0125)); p.piece(front, r - .0118, '#1d3f8f', shade=.35); p.mix(front * sm(.0007, -.0007, sdf([(.082 + math.sin(i * math.pi / 5) * q * .0092, .479 + math.cos(i * math.pi / 5) * q * .0092) for i, q in enumerate([1, .42] * 5)], x, y)), '#f7e6a8')
    d = rect(x, y, .082, .428, .066, .0150, .002); p.piece(front, d, '#cfd3d9', shade=.5, edge=.3); p.mix(put(text('OFFICER', .056, .0095), x, y, .082, .428, .056, .0095, front), '#1a1c20')
    for cx, w_ in ((-.092, .062), (.030, .040), (.086, .040), (-.030, .040)): d = rect(x, y, cx, .335, w_, .088, .006); p.piece(front, d, '#191b21', along=x + y, stitch='#363a43', shade=.8, edge=.5); d = rect(x, y, cx, .366, w_ + .004, .034, .005); p.piece(front, d, '#20232a', along=x + y, stitch='#3b404a', shade=.7, edge=.5); p.piece(front, np.hypot(x - cx, y - .357) - .0042, '#55595f', shade=.4)
    # back: big letters
    d = rect(x, y, 0, .455, .262, .066); p.piece(back, d, '#0c0d10', along=x, stitch='#3a3e47', shade=.5); p.mix(put(text('POLICE', .236, .050), -x, y, 0, .455, .236, .050, back), '#eef0f2'); return save(p, 'cop')
def trousers():
    G, on = sheet('slacks_m'); x, y, z, nx, ny, nz = [G[..., i] for i in range(6)]; H, V = np.mgrid[0:S, 0:S][::-1] / S; band = on & (V < .1); p = Pic('#161d2f'); tw = .10 * np.sin((x + y) * 2 * math.pi / .0044); p.a *= (1 + on * (tw + fine * .24 + soft * .9))[..., None]; leg = np.interp(y, [-.75, -.3, .1], [.198, .151, .108]); side = np.abs(x) - leg; a = z - .010
    ang = np.arctan2(side, a); out = on & ~band & (side > .02) & (y < .13)
    p.piece(on & ~band & (y < .15), np.abs(a) - .0085 + 9 * (side < .0), '#101626', shade=.25, edge=.3)                                                                    # stripe along the side
    d = rect(a, y, .012, -.105, .118, .150, .008); p.piece(out, d, '#182034', along=y + a, stitch='#38445f', shade=.7, edge=.5); d = rect(a, y, .012, -.046, .126, .036, .006); p.piece(out, d, '#1b243a', along=y + a, stitch='#38445f', shade=.7, edge=.5)
    knee = on & ~band & (z > .02); p.dark(knee * .5 * np.exp(-((y + .235) / .0016) ** 2)); p.dark(knee * .5 * np.exp(-((y + .395) / .0016) ** 2)); p.dark((on & ~band & (z > 0)) * .35 * np.exp(-((np.abs(x) - leg) / .0022) ** 2) * (y < -.42)); p.dark(on * (y < -.725) * .3)
    p.mix(band, '#0d0e11'); p.a *= (1 + band * (.12 * np.sin(H * S * .9) * np.sin(V * S * .9) + fine * .4))[..., None]; p.mix(band * .8 * np.exp(-((np.abs(V - .055) - .019) / .0010) ** 2) * (np.sin(H * S * .55) > -.3), '#34373e'); return save(p, 'copants')
def one():
    a, b = shirt(), trousers()
    for n, src in (('cop', 'tuck'), ('copants', 'slacks')):
        for s in 'mf': J['parts'][f'{n}_{s}'] = J['parts'][f'{src}_{s}'] | {'tex': n}
        if n not in J['layers']: J['layers'].append(n)
    json.dump(J, open(D + '/humans.json', 'w'), separators=(',', ':'))
    if len(sys.argv) > 2: Image.fromarray(np.hstack([a, b])).save(sys.argv[2])
one()
