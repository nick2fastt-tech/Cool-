"""Adds real houses where the first map had none (run once, after build_world.py):
python3 more_buildings.py <folder with building.json, address.json> <assets/world>
Outlines: Overture Maps buildings (OpenStreetMap, Esri Community Maps, Microsoft). House numbers: Overture addresses.
Numbers of houses, trees and cars that were there before never change: new ones are added at the end, a tree in the way becomes null."""
import json, math, struct, sys, random
import numpy as np, shapely, shapely.geometry as sg
from shapely.ops import unary_union
from shapely.strtree import STRtree
from PIL import Image, ImageDraw
SRC, OUT = sys.argv[1], sys.argv[2]; W = json.load(open(OUT + '/world.json')); rnd = random.Random(77)
LAT0, LON0 = 40.93215, -73.8935; MX = math.cos(math.radians(LAT0)) * 111319.49; MY = 111132.9
X0, X1, Y0, Y1 = W['b']; N = [(W['nodes'][i] / 10, W['nodes'][i + 1] / 10) for i in range(0, len(W['nodes']), 2)]; W['buildings'] = W['buildings'][:W.get('old', len(W['buildings']))]; W['old'] = len(W['buildings'])
h = np.asarray(Image.open(OUT + '/height.png').convert('RGB')).astype(float); H = np.maximum(-3, (h[..., 0] * 256 + h[..., 1]) / 65535 * (W['hmax'] - W['hmin']) + W['hmin'])
def land(x, y):
    u = np.clip((np.asarray(x) - X0) / W['step'], 0, W['hw'] - 1.001); v = np.clip((np.asarray(y) - Y0) / W['step'], 0, W['hh'] - 1.001); i = u.astype(int); j = v.astype(int); a = u - i; b = v - j
    return (H[j, i] * (1 - a) + H[j, i + 1] * a) * (1 - b) + (H[j + 1, i] * (1 - a) + H[j + 1, i + 1] * a) * b
def wkb(s): return shapely.from_wkb(bytes.fromhex(s))
def local(g): return shapely.transform(g, lambda c: np.stack([(c[:, 0] - LON0) * MX, (c[:, 1] - LAT0) * MY], 1))
SW = ('primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street'); roads = [(r, sg.LineString([N[i] for i in r[5:]])) for r in W['roads'] if len(r) > 6]
walk = unary_union([g.buffer(r[2] / 10 + (2.75 if r[0] in SW else .5), quad_segs=4) for r, g in roads if r[0] not in ('footway', 'path', 'steps')]); shapely.prepare(walk)
faces = [(r, g) for r, g in roads if r[0] in SW or r[0] == 'service']; rtree = STRtree([g for _, g in faces])
oldP = [sg.Polygon([(b[5 + k] / 10, b[6 + k] / 10) for k in range(0, len(b) - 5, 2)]).buffer(0) for b in W['buildings']]; T = STRtree(oldP)
adr = [(a['number'], a['street'], local(wkb(a['geometry']))) for a in json.load(open(SRC + '/address.json')) if a['number'] and a['street']]; atree = STRtree([a[2] for a in adr])
def side(q):
    """the edge that best faces a street, the street and the distance to it. a front with bay windows is made of short pieces: they count together"""
    p = np.asarray(q.exterior.coords)[:-1]; E = []
    for k in range(len(p)):
        a, b = p[k], p[(k + 1) % len(p)]; L = math.hypot(*(b - a))
        if L < 1.65: continue
        m = (a + b) / 2; n = np.array([(b - a)[1], -(b - a)[0]]) / L; o = sg.Point(*(m + n * 1.5)); j = rtree.nearest(o); f = faces[j][1]; dd = f.distance(o) + (6 if faces[j][0][0] == 'service' else 0)
        c = shapely.ops.nearest_points(o, f)[1]; v = np.array([c.x - o.x, c.y - o.y]); al = float(v @ n / max(math.hypot(*v), 1e-6)) if dd > .3 else 1
        far = sg.LineString([m + n * .3, m + n * max(3, min(dd, 40))]); E.append([dd + (1 - al) * 9 + (25 if q.crosses(far) else 0), k, j, dd, n, L])
    best = None
    if not any(e[5] >= 2.2 for e in E): return None
    for e in E:
        g = sum(h[5] for h in E if h[4] @ e[4] > .9 and abs(h[3] - e[3]) < 3 and h[0] < 25); sc = e[0] - min(g, 14) * .25 - min(e[5], 14) * .12
        if best is None or sc < best[0]: best = (sc, *e[1:5])
    return best
new, used, lost = [], [], 0
for b in json.load(open(SRC + '/building.json')):
    for g in shapely.get_parts(local(wkb(b['geometry']))):
        g = sg.Polygon(g.exterior).simplify(.25).buffer(0)
        if g.geom_type != 'Polygon' or g.area < 14: continue
        c = g.centroid
        if not (X0 + 14 < c.x < X1 - 14 and Y0 + 14 < c.y < Y1 - 14): continue
        near = [oldP[i] for i in T.query(g.buffer(.3)) if oldP[i].intersects(g)]; cut = sum(o.intersection(g).area for o in near)
        if cut > g.area * .3: continue
        new.append([g, b, near])
new.sort(key=lambda a: -a[0].area); done = []; nums = []
for g, b, near in new:
    # clear of the sidewalk: first move it back a little, then cut what is left over
    v = g.intersection(walk).area
    if v > .3:
        s = side(g); best = (v, g)
        if s:
            for d in np.arange(.4, 3.3, .4):
                q = shapely.transform(g, lambda c: c - s[4] * d); w = q.intersection(walk).area + 3 * sum(q.intersection(o).area for o in done[-1200:] if o.intersects(q)) - 3 * sum(g.intersection(o).area for o in done[-1200:] if o.intersects(g))
                if w < best[0] - .2: best = (w, q)
        g = best[1]
    q = g.difference(walk) if g.intersects(walk) else g
    for o in near: q = q.difference(o.buffer(.05))
    for o in done:
        if o.intersects(q) and o.intersection(q).area > .4: q = q.difference(o.buffer(.03))
    if q.geom_type != 'Polygon': q = max((p for p in getattr(q, 'geoms', []) if p.geom_type == 'Polygon'), key=lambda p: p.area, default=None)
    if q is None or q.is_empty or q.area < 12 or q.area < g.area * .5: lost += 1; continue
    q = sg.polygon.orient(sg.Polygon(q.exterior).simplify(.2), 1.0); p = np.asarray(q.exterior.coords)[:-1]
    if len(p) < 3: lost += 1; continue
    A = q.area; s = side(q)
    if s is None: lost += 1; continue
    inn = [adr[i] for i in atree.query(q.buffer(4)) if q.distance(adr[i][2]) < 4]; own = [a for a in inn if q.distance(a[2]) < .4] or inn; R = q.minimum_rotated_rectangle; e = np.asarray(R.exterior.coords); wd = sorted([math.dist(e[0], e[1]), math.dist(e[1], e[2])]); c = q.centroid
    st, hg = None, b['height']; cl = b['class'] or ''; back = s[3] > 30 and not own
    if A < 46 or (back and A < 90) or wd[0] < 3.6: st = 'garage'; hg = min(hg or 3, 3.4)
    elif cl in ('church', 'cathedral', 'chapel'): st = 'church'; hg = hg or 11
    elif cl in ('industrial', 'warehouse'): st = 'factory'; hg = hg or 7
    elif cl in ('retail', 'commercial', 'supermarket'): st = 'shop'; hg = hg or 5
    elif cl == 'school': st = 'block'; hg = hg or 11
    elif A < 215 or wd[0] < 9.2: st = 'house'
    elif A < 1500: st = 'apart'
    else: st = 'block'
    if not hg or hg < 2.4:
        if st == 'house': hg = rnd.choices([7.2, 8.6, 9.4, 10.2, 11.2], [2, 3, 5, 5, 3])[0]
        elif st == 'apart': hg = rnd.choices([10.4, 12.6, 13.6, 15.8, 16.6], [3, 5, 6, 3, 2])[0]
        else: hg = rnd.choice([10, 13, 16])
    elif st == 'house' and hg < 5.6 and own: hg = rnd.choice([7.2, 8.6, 9.4])
    # the measured heights are too low for many houses: the number of homes inside tells how many floors there must be
    nu = len(own)
    if st in ('house', 'apart', 'block'): hg = max(hg, 15.2 if nu >= 15 and A > 240 else 12.3 if nu >= 9 else 9.3 if nu >= 4 else 8.4 if nu >= 2 and A > 90 else 0)
    z = land(p[:, 0], p[:, 1]); done.append(q); W['buildings'].append([st, round(hg * 10), s[1], round(float(z.min()) * 10), round(float(z.max()) * 10)] + [int(round(v * 10)) for v in p.ravel()])
# every house number that is inside or in front of a house
allP = [sg.Polygon([(b[5 + k] / 10, b[6 + k] / 10) for k in range(0, len(b) - 5, 2)]).buffer(0) for b in W['buildings']]; AT = STRtree(allP); no = {}
for n, s, p in adr:
    if not (X0 < p.x < X1 and Y0 < p.y < Y1): continue
    i = int(AT.nearest(p)); d = allP[i].distance(p)
    if d < 6: no.setdefault(i, {}).setdefault((n, s), []).append(d)
W['no'] = {str(i): [list(min(v, key=lambda k: (min(v[k]) > .2, -len(v[k])))), sum(len(x) for x in v.values())] for i, v in no.items()}
W['no'] = {k: [v[0][0], v[0][1], v[1]] for k, v in W['no'].items()}
# landmarks without a number of their own get a name: js/elm.js finds them by it
for x, y, n in [(108, 164, 'shop strip'), (-14, 176, 'stone church'), (-22, 150, 'mansard house'), (117, 426, 'saint casimir')]:
    i = int(AT.nearest(sg.Point(x, y)))
    if allP[i].distance(sg.Point(x, y)) < 6: W['no'][str(i)] = ['', n, 0]
# ground: 4 = house, 8 = concrete between houses that stand close together
t = Image.open(OUT + '/type.png').convert('L'); k = t.width / (X1 - X0); a = np.array(t); a[a == 8] = 0; t = Image.fromarray(a); d = ImageDraw.Draw(t); px = lambda q: [((x - X0) * k, (Y1 - y) * k) for x, y in q.exterior.coords]
narrow = unary_union([q.buffer(2.1, join_style='mitre') for q in done if q.area > 40]).buffer(-.9).difference(walk); front = []
for q in done:
    s = side(q)
    if q.area < 40 or s[3] > 16: continue
    p = np.asarray(q.exterior.coords)[:-1]; e, f = p[s[1]], p[(s[1] + 1) % len(p)]; w = max(0, min(9, s[3] - 4))
    if rnd.random() < .72: front.append(sg.Polygon([e, f, f + s[4] * w, e + s[4] * w]).buffer(0))
pave = np.zeros_like(a); pi = Image.fromarray(pave); pd = ImageDraw.Draw(pi)
for q in shapely.get_parts(unary_union([narrow] + front).difference(walk)):
    if q.geom_type == 'Polygon' and q.area > 1:
        pd.polygon(px(q), fill=1)
        for r in q.interiors: pd.polygon([((x - X0) * k, (Y1 - y) * k) for x, y in r.coords], fill=0)
pave = np.asarray(pi) > 0; a = np.array(t); a[pave & (a == 0)] = 8; t = Image.fromarray(a); d = ImageDraw.Draw(t)
for q in done: d.polygon(px(q), fill=4)
# in front of shops the sidewalk goes up to the wall, and no tree hides the sign
SHOPS = {'Elm Street': '97 95 91 102 106 107 115 130 133 140 149 152 154 157 158 165 167 201 206', 'Ash Street': '35 112', 'Oak Street': '81 94 114 62 43', 'Maple Street': '63 58', 'Linden Street': '100', 'Nepperhan Avenue': '178 193 197 199 201 209 217 223', 'Walnut Street': '331 353', 'Park Hill Avenue': '65', 'shop strip': ''}
SHP = [allP[int(i)] for i, v in W['no'].items() if v[1] in SHOPS and (not v[0] or v[0] in SHOPS[v[1]].split())]; n2 = np.array(t); gg = [q.buffer(4.6, join_style=2) for q in SHP]
for q in gg:
    m = Image.new('L', t.size); ImageDraw.Draw(m).polygon(px(q), fill=1); n2[(np.asarray(m) > 0) & ((n2 == 0) | (n2 == 6))] = 8
t = Image.fromarray(n2); t.save(OUT + '/type.png', optimize=True)
# trees that would stand in the new houses
D = STRtree([q.buffer(1.3) for q in done]); DB = [q.buffer(1.3) for q in done]; gone = 0
for i, q in enumerate(W['trees']):
    if q and any(DB[j].contains(sg.Point(q[0] / 10, q[1] / 10)) for j in D.query(sg.Point(q[0] / 10, q[1] / 10))): W['trees'][i] = None; gone += 1
for i, q in enumerate(W['trees']):
    if q and any(g.distance(sg.Point(q[0] / 10, q[1] / 10)) < 6.4 for g in SHP): W['trees'][i] = None; gone += 1
json.dump(W, open(OUT + '/world.json', 'w'), separators=(',', ':'))
import collections; print('new', len(done), 'lost', lost, collections.Counter(b[0] for b in W['buildings'][W['old']:]), 'trees gone', gone, 'numbers', len(W['no']), 'paved cells', int((np.asarray(t) == 8).sum()))
