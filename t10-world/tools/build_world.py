"""Turns OpenStreetMap + elevation tiles into the game's world files.
usage: build_world.py <osm folder> <out folder>"""
import sys, json, math, os, random, struct
import numpy as np, shapely
from shapely import LineString, Polygon, Point, MultiPolygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw
import mapbox_earcut as earcut
sys.path.insert(0, os.path.dirname(__file__))
from osm_common import *
SRC, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
rnd = random.Random(10); nrnd = np.random.default_rng(10)
N, W, R, NT = load(SRC)
dem = DEM(SRC + '/dem', 15, 1.2); demF = DEM(SRC + '/dem', 12, .6)
X0, X1, Y0, Y1 = -1290, 1110, -1110, 1290           # playable world, metres
STEP = 3.0
# ---------------------------------------------------------------- roads
HW = dict(motorway=5.5, motorway_link=3.6, trunk=5.5, trunk_link=3.6, primary=6.5, primary_link=3.6, secondary=6.2, secondary_link=3.6,
          tertiary=5.6, tertiary_link=3.6, residential=4.6, unclassified=4.6, living_street=4, service=2.6)
SW = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street'}
# the first block of Maple St sits 1.6 m further north than its map line so the real sidewalks fit
for i in list(N):
    x, y = N[i]
    if -88 < x < -4 and 41 < y < 43.4: N[i] = (x, 44.2)
roads = []; crossings = []
for wid, (nd, t) in W.items():
    c = t.get('highway')
    if c not in HW or t.get('tunnel') == 'yes' or t.get('area') == 'yes': continue
    if t.get('service') in ('parking_aisle', 'drive-through'): hw = 2.8
    else:
        hw = HW[c]; ln = t.get('lanes')
        if ln and ln.isdigit() and c not in ('service',):
            hw = max(hw if c == 'residential' else 3.4, int(ln) * 1.65 + .6)
    pts = [a for a in nd if a in N]
    if len(pts) < 2: continue
    if max(N[a][0] for a in pts) < X0 or min(N[a][0] for a in pts) > X1 or max(N[a][1] for a in pts) < Y0 or min(N[a][1] for a in pts) > Y1: continue
    roads.append(dict(c=c, n=t.get('name', ''), hw=hw, o=1 if t.get('oneway') == 'yes' else 0, l=int(t['lanes']) if t.get('lanes', '').isdigit() else (1 if c == 'service' else 2), nd=pts, br=t.get('bridge') == 'yes'))
used = sorted({a for r in roads for a in r['nd']}); nid = {a: i for i, a in enumerate(used)}
print('roads', len(roads), 'nodes', len(used))
# densify and smooth road heights on the road graph
pos = [N[a] for a in used]; adj = [[] for _ in used]; dens = []
for r in roads:
    idx = [nid[a] for a in r['nd']]; seq = [idx[0]]
    for a, b in zip(idx, idx[1:]):
        (ax, ay), (bx, by) = pos[a], pos[b]; d = math.hypot(bx - ax, by - ay); k = max(1, round(d / 4)); prev = a
        for j in range(1, k):
            pos.append((ax + (bx - ax) * j / k, ay + (by - ay) * j / k)); adj.append([]); c = len(pos) - 1
            adj[prev].append(c); adj[c].append(prev); prev = c; seq.append(c)
        adj[prev].append(b); adj[b].append(prev); seq.append(b)
    r['seq'] = seq
pos = np.array(pos); h = dem(pos[:, 0], pos[:, 1]); h0 = h.copy()
src, dst = [], []
for i, a in enumerate(adj):
    for b in a: src.append(i); dst.append(b)
src = np.array(src); dst = np.array(dst); deg = np.bincount(src, minlength=len(pos)).clip(1)
for _ in range(90):
    avg = np.bincount(src, h[dst], len(pos)) / deg; h = .12 * h0 + .88 * (.5 * h + .5 * avg)
rad = np.zeros(len(pos)); sw = np.zeros(len(pos), bool)
for r in roads:
    for i in r['seq']:
        rad[i] = max(rad[i], r['hw']); sw[i] |= r['c'] in SW
# ---------------------------------------------------------------- height raster
gx = np.arange(X0, X1 + .1, STEP); gy = np.arange(Y0, Y1 + .1, STEP); GX, GY = np.meshgrid(gx, gy)
H = dem(GX, GY); tree = cKDTree(pos); d, ii = tree.query(np.c_[GX.ravel(), GY.ravel()], k=6, distance_upper_bound=22)
ok = np.isfinite(d); ii[~ok] = 0; w = np.where(ok, 1 / (d ** 2 + 1.0) ** 1.5, 0); s = w.sum(1)
hr = np.where(s > 0, (w * h[ii]).sum(1) / np.maximum(s, 1e-12), 0); edge = np.where(ok, d - rad[ii] - 3.2, 99).min(1)
cov = np.clip(1 - edge / 7, 0, 1); cov = cov * cov * (3 - 2 * cov); H = (H.ravel() * (1 - cov) + hr * cov).reshape(H.shape)
RIVER = (H < 1.45) & (GX < -700); H[RIVER] = -3.0
def Hq(x, y):
    fx = (np.asarray(x, float) - X0) / STEP; fy = (np.asarray(y, float) - Y0) / STEP
    ix = np.clip(np.floor(fx).astype(int), 0, H.shape[1] - 2); iy = np.clip(np.floor(fy).astype(int), 0, H.shape[0] - 2); u = np.clip(fx - ix, 0, 1); v = np.clip(fy - iy, 0, 1)
    return (H[iy, ix] * (1 - u) + H[iy, ix + 1] * u) * (1 - v) + (H[iy + 1, ix] * (1 - u) + H[iy + 1, ix + 1] * u) * v
# ---------------------------------------------------------------- surface polygons
def buf(r, extra=0): return LineString([N[a] for a in r['nd']]).buffer(r['hw'] + extra, quad_segs=5, cap_style='round')
bld = []
def poly_of(nd):
    p = [N[a] for a in nd if a in N]
    if len(p) < 4: return None
    q = Polygon(p)
    if not q.is_valid: q = q.buffer(0)
    if q.geom_type == 'MultiPolygon': q = max(q.geoms, key=lambda g: g.area)
    return q if q.area > 8 else None
for wid, (nd, t) in W.items():
    if 'building' in t and t.get('building') not in ('no', 'roof'):
        q = poly_of(nd)
        if q is not None: bld.append((q, t))
for rid, (mem, t) in R.items():
    if 'building' in t:
        for ty, ref, role in mem:
            if role == 'outer' and ref in W:
                q = poly_of(W[ref][0])
                if q is not None: bld.append((q, t))
# homes and the lot on the north side of Maple St that the map is missing
def rect(x0, y0, x1, y1): return Polygon([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
bld += [(rect(-52.6, 52.6, -45.4, 65.5), {'hero': 'gray'}), (rect(-33.8, 54.2, -25.6, 65.5), {'hero': 'cream'}), (rect(-38.4, 57.2, -33.8, 64.5), {'hero': 'creamannex'})]
HERO = {(-19, 34): 'blue', (-53, 21): 'tudor', (-64, 21): 'brick4', (20, 29): 'church', (33, 66): 'armory', (74, 88): 'armory2'}
B = []
for q, t in bld:
    c = q.centroid
    if not (X0 + 5 < c.x < X1 - 5 and Y0 + 5 < c.y < Y1 - 5): continue
    hero = t.get('hero')
    for (hx, hy), n in HERO.items():
        if abs(c.x - hx) < 5 and abs(c.y - hy) < 5: hero = n
    B.append([q, t, hero])
roadU = unary_union([buf(r) for r in roads]); swU = unary_union([buf(r, 2.9) for r in roads if r['c'] in SW])
bU = unary_union([b[0] for b in B]); sideU = swU.difference(roadU).difference(bU.buffer(.02))
lots = []
for wid, (nd, t) in W.items():
    if t.get('amenity') == 'parking' and t.get('parking', 'surface') == 'surface':
        q = poly_of(nd)
        if q is not None: lots.append(q)
lots += [rect(-23.5, 51.4, -8.4, 78)]                                  # corner lot, Maple & Waverly
drive = [rect(-48.6, 12, -43.6, 37.2), rect(-43.8, 51.2, -38.6, 66)]    # driveways
lotU = unary_union(lots).difference(roadU).difference(sideU).difference(bU)
drvU = unary_union(drive).difference(roadU).difference(sideU)
# ---------------------------------------------------------------- 1 m type raster: 0 yard 1 road 2 sidewalk 3 lot 4 building 5 water 6 green 7 paved
wpx, hpx = int(X1 - X0), int(Y1 - Y0); im = Image.new('L', (wpx, hpx), 0); dr = ImageDraw.Draw(im)
def fill(g, v):
    for p in ([g] if g.geom_type == 'Polygon' else getattr(g, 'geoms', [])):
        if p.geom_type != 'Polygon' or p.is_empty: continue
        dr.polygon([(x - X0, Y1 - y) for x, y in p.exterior.coords], fill=v)
        for i in p.interiors: holes.append((i, v))
GREEN = {('leisure', 'park'), ('leisure', 'garden'), ('leisure', 'pitch'), ('landuse', 'grass'), ('landuse', 'forest'), ('natural', 'wood'), ('landuse', 'cemetery'), ('natural', 'scrub'), ('leisure', 'golf_course'), ('leisure', 'playground')}
PAVED = {('landuse', 'commercial'), ('landuse', 'retail'), ('landuse', 'industrial'), ('amenity', 'school'), ('landuse', 'railway'), ('place', 'square')}
greens = []; holes = []
for want, v in ((PAVED, 7), (GREEN, 6)):
    for wid, (nd, t) in W.items():
        if any((k, t.get(k)) in want for k in t):
            q = poly_of(nd)
            if q is not None: fill(q, v); (greens.append(q) if v == 6 else 0)
green_hand = Polygon([(-90, 49.5), (-55, 50.5), (-55, 66), (-62, 66.5)]); greens.append(green_hand); fill(green_hand, 6)
def draw_layer(g, v):
    """polygons with holes, painted via a mask"""
    m = Image.new('1', im.size, 0); md = ImageDraw.Draw(m)
    for p in (g.geoms if hasattr(g, 'geoms') else [g]):
        if p.geom_type != 'Polygon': continue
        md.polygon([(x - X0, Y1 - y) for x, y in p.exterior.coords], fill=1)
    for p in (g.geoms if hasattr(g, 'geoms') else [g]):
        if p.geom_type != 'Polygon': continue
        for i in p.interiors: md.polygon([(x - X0, Y1 - y) for x, y in i.coords], fill=0)
    im.paste(v, mask=m)
def draw_simple(polys, v):
    for p in polys: dr.polygon([(x - X0, Y1 - y) for x, y in p.exterior.coords], fill=v)
draw_layer(lotU, 3); draw_layer(drvU, 7)
draw_simple([g for r in roads if r['c'] in SW for g in [buf(r, 2.9)]], 2); draw_simple([buf(r) for r in roads], 1); draw_simple([b[0] for b in B], 4)
T = np.asarray(im).copy()
yy, xx = np.mgrid[0:hpx, 0:wpx]; T[(Hq(X0 + xx + .5, Y1 - yy - .5) < .2)] = 5
Image.fromarray(T).save(f'{OUT}/type.png', optimize=True)
hs = np.round((H - H.min()) / (H.max() - H.min()) * 65535).astype(np.uint32)
Image.fromarray(np.dstack([hs >> 8, hs & 255, np.zeros_like(hs)]).astype(np.uint8)).save(f'{OUT}/height.png', optimize=True)
# ---------------------------------------------------------------- ground meshes, 200 m chunks, conforming cells
CH = 200; mats = ['road', 'walk', 'curb', 'white', 'yellow', 'lot', 'drive']; blob = bytearray(); chunks = []
prev = {}
def tri(poly):
    rings = [np.asarray(poly.exterior.coords)[:-1]] + [np.asarray(i.coords)[:-1] for i in poly.interiors]
    v = np.vstack(rings).astype(np.float32); e = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    return v, earcut.triangulate_float32(v, e)
class Mesh:
    def __init__(s): s.v = []; s.i = []; s.n = 0
    def add(s, xy, z, idx):
        s.v.append(np.c_[xy, z]); s.i.append(np.asarray(idx, np.uint32) + s.n); s.n += len(xy)
def split_cells(g, bx, cell):
    x0, y0, x1, y1 = bx; xs = np.arange(x0, x1, cell); ys = np.arange(y0, y1, cell); XX, YY = np.meshgrid(xs, ys)
    cells = shapely.box(XX.ravel(), YY.ravel(), XX.ravel() + cell, YY.ravel() + cell); shapely.prepare(g)
    cells = cells[shapely.intersects(g, cells)]
    if not len(cells): return []
    full = shapely.contains(g, cells); out = list(cells[full])
    for p in shapely.intersection(cells[~full], g): out += [q for q in (p.geoms if hasattr(p, 'geoms') else [p]) if q.geom_type == 'Polygon' and q.area > .002]
    return out
def ribbon(m, line, hw, dz, cell=4):
    """thin strip following a line"""
    L = LineString(line); n = max(1, math.ceil(L.length / cell)); p = np.array([L.interpolate(k / n, normalized=True).coords[0] for k in range(n + 1)])
    t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; nn = np.c_[-t[:, 1], t[:, 0]] * hw
    a, b = p + nn, p - nn; xy = np.empty((2 * len(p), 2)); xy[0::2] = a; xy[1::2] = b
    idx = [k for q in range(n) for k in (2 * q, 2 * q + 1, 2 * q + 2, 2 * q + 1, 2 * q + 3, 2 * q + 2)]
    m.add(xy, Hq(xy[:, 0], xy[:, 1]) + dz, idx)
# markings gathered by chunk
marks = {}
def mark(kind, line, hw, clip=None):
    # each piece goes to the chunk it lies in, so a long street is never stored far from its own chunk
    c = lambda a, b: (int(((a[0] + b[0]) / 2 - X0) // CH), int(((a[1] + b[1]) / 2 - Y0) // CH)); i = 0
    while i < len(line) - 1:
        k = c(line[i], line[i + 1]); j = i + 1
        while j < len(line) - 1 and c(line[j], line[j + 1]) == k: j += 1
        marks.setdefault(k, []).append((kind, line[i:j + 1], hw)); i = j
nodeuse = {}
for r in roads:
    if r['c'] == 'service': continue
    for a in r['nd']: nodeuse[a] = nodeuse.get(a, 0) + (1 if a in (r['nd'][0], r['nd'][-1]) else 2)
junction = [N[a] for a, k in nodeuse.items() if k > 2]; jt = cKDTree(junction)
def cut_near(L, gap):
    """parts of the centre line away from junctions"""
    out = []; n = max(2, int(L.length / 1.5)); cur = []
    for k in range(n + 1):
        p = L.interpolate(k / n, normalized=True).coords[0]
        if jt.query(p)[0] > gap: cur.append(p)
        else:
            if len(cur) > 3: out.append(cur)
            cur = []
    if len(cur) > 3: out.append(cur)
    return out
def off(line, d):
    p = np.asarray(line); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    return p + np.c_[-t[:, 1], t[:, 0]] * d
for r in roads:
    if r['c'] in ('service',): continue
    L = LineString([N[a] for a in r['nd']])
    if L.length < 12: continue
    big = r['c'] in ('primary', 'secondary', 'tertiary', 'trunk', 'motorway', 'motorway_link', 'trunk_link', 'primary_link')
    for part in cut_near(L, r['hw'] + 7):
        if not r['o'] and big:
            mark('yellow', off(part, .16), .055); mark('yellow', off(part, -.16), .055)
        nl = r['l'] if big else 1
        if big and nl > 1:
            lw = 2 * (r['hw'] - .5) / nl
            for k in range(1, nl):
                o = -r['hw'] + .5 + lw * k
                if not r['o'] and abs(o) < .6: continue
                q = off(part, o); ln = LineString(q); s0 = 0
                while s0 + 3 < ln.length: mark('white', [ln.interpolate(s0).coords[0], ln.interpolate(s0 + 3).coords[0]], .06); s0 += 12
        if big:
            for sg in (-1, 1): mark('white', off(part, sg * (r['hw'] - .25)), .05)
rl = [LineString([N[a] for a in r['nd']]) for r in roads]; rt = STRtree(rl); xw = []
for i, t in NT.items():
    if t.get('highway') != 'crossing' or i not in N: continue
    p = Point(N[i]); best = None
    for k in rt.query(p.buffer(3)):
        if roads[k]['c'] == 'service': continue
        dd = rl[k].distance(p)
        if dd < 2 and (best is None or dd < best[0]): best = (dd, k)
    if best: xw.append((N[i], best[1]))
xw.append(((-84.5, 44.2), next(k for k, r in enumerate(roads) if r['n'] == 'Maple Street')))
for (x, y), k in xw:
    L = rl[k]; s0 = L.project(Point(x, y)); a = np.array(L.interpolate(max(0, s0 - .5)).coords[0]); b = np.array(L.interpolate(min(L.length, s0 + .5)).coords[0])
    t = b - a; t /= np.linalg.norm(t) + 1e-9; n = np.array([-t[1], t[0]]); hw = roads[k]['hw'] - .3; c = np.array([x, y])
    for sg in (-1, 1): mark('white', [tuple(c + t * 1.45 * sg - n * hw), tuple(c + t * 1.45 * sg + n * hw)], .13)
    m = int(2 * hw / 1.15)
    for q in range(m + 1): e = c + n * (-hw + 2 * hw * q / m); mark('white', [tuple(e - t * 1.4), tuple(e + t * 1.4)], .2)
stops = [N[i] for i, t in NT.items() if t.get('highway') == 'stop' and i in N]
for x, y in stops:
    for k in rt.query(Point(x, y).buffer(3)):
        if rl[k].distance(Point(x, y)) < 1.5 and roads[k]['c'] != 'service':
            L = rl[k]; s0 = L.project(Point(x, y)); a = np.array(L.interpolate(max(0, s0 - .5)).coords[0]); b = np.array(L.interpolate(min(L.length, s0 + .5)).coords[0]); t = b - a; t /= np.linalg.norm(t) + 1e-9; n = np.array([-t[1], t[0]]); hw = roads[k]['hw'] - .4
            mark('white', [tuple(np.array([x, y]) - n * hw), tuple(np.array([x, y]) + n * hw)], .25); break
swIn = swU.buffer(-.3); shapely.prepare(swIn); shapely.prepare(roadU); roadE, sideE = roadU.boundary, sideU.boundary; tot = 0
def build_chunk(cc):
        cx, cy = cc
        bx = (X0 + cx * CH, Y0 + cy * CH, X0 + (cx + 1) * CH, Y0 + (cy + 1) * CH); bb = box(*bx); ms = {m: Mesh() for m in mats}
        near = math.hypot((bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2) < 420; cell = 5 if near else 10
        for g, m, dz in ((roadU, 'road', 0), (sideU, 'walk', .15), (lotU, 'lot', .04), (drvU, 'drive', .06)):
            gi = g.intersection(bb)
            if gi.is_empty: continue
            for q in split_cells(gi, bx, cell):
                v, ix = tri(q)
                if len(ix): ms[m].add(v, Hq(v[:, 0], v[:, 1]) + dz, ix)
        # curbs: vertical face + 15 cm top along road edge; skirts on the outer edge of the walk
        rb = roadE.intersection(bb)
        for ln in (rb.geoms if hasattr(rb, 'geoms') else [rb]):
            if ln.geom_type != 'LineString' or ln.length < .05: continue
            mp = ln.interpolate(.5, normalized=True)
            if not swIn.intersects(mp): continue
            p = np.asarray(shapely.segmentize(ln, 4 if near else 8).coords); t = np.gradient(p, axis=0) if len(p) > 1 else p; t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; nn = np.c_[-t[:, 1], t[:, 0]]
            k = len(p) // 2; sg = -1 if roadU.contains(Point(*(p[k] + nn[k] * .1))) else 1; o = p + nn * .16 * sg; z = Hq(p[:, 0], p[:, 1])
            xy = np.vstack([p, p, o]); zz = np.r_[z - .05, z + .155, z + .157]; n = len(p); idx = []
            for a in range(n - 1):
                for r0 in (0, n): idx += [r0 + a, r0 + a + 1, r0 + a + n, r0 + a + 1, r0 + a + n + 1, r0 + a + n]
            ms['curb'].add(xy, zz, idx)
        sb = sideE.intersection(bb) if near else shapely.GeometryCollection()
        for ln in (sb.geoms if hasattr(sb, 'geoms') else [sb]):
            if ln.geom_type != 'LineString' or ln.length < .05 or roadU.distance(ln.interpolate(.5, normalized=True)) < .1: continue
            p = np.asarray(shapely.segmentize(ln, 4).coords); z = Hq(p[:, 0], p[:, 1]); n = len(p)
            ms['walk'].add(np.vstack([p, p]), np.r_[z + .15, z - .5], [k for a in range(n - 1) for k in (a, a + 1, a + n, a + 1, a + n + 1, a + n)])
        for kind, line, hw in marks.get((cx, cy), []): ribbon(ms[kind], line, hw, .018, 4)
        out = {}
        for m in mats:
            M = ms[m]
            if not M.n: continue
            v = np.vstack(M.v); ix = np.concatenate(M.i); v[:, 0] -= bx[0]; v[:, 1] -= bx[1]
            q = np.round(np.c_[v[:, 0], v[:, 2], v[:, 1]] * 100).astype(np.int16)
            big = M.n > 65535; out[m] = (M.n, len(ix), 1 if big else 0, q.tobytes() + ix.astype(np.uint32 if big else np.uint16).tobytes())
        return bx, out
if __name__ == '__main__':
    import multiprocessing as mp_
    cells = [(cx, cy) for cx in range(int((X1 - X0) // CH)) for cy in range(int((Y1 - Y0) // CH))]
    with mp_.get_context('fork').Pool(4) as pool:
        for bx, out in pool.imap(build_chunk, cells, 2):
            ent = dict(x=bx[0], y=bx[1], m={})
            for m, (n, k, big, data) in out.items():
                ent['m'][m] = [len(blob), n, k, big]; blob += data; blob += b'\0' * (-len(blob) % 4); tot += k // 3
            if ent['m']: chunks.append(ent)
open(f'{OUT}/ground.bin', 'wb').write(blob); print('ground tris', tot, 'bytes', len(blob))
# ---------------------------------------------------------------- buildings
bl = []; rtree = STRtree([LineString([N[a] for a in r['nd']]) for r in roads if r['c'] in SW or r['c'] == 'service']); rgeo = [r for r in roads if r['c'] in SW or r['c'] == 'service']
for q, t, hero in B:
    q = q.simplify(.25); 
    if q.geom_type != 'Polygon' or q.is_empty: continue
    q = shapely.geometry.polygon.orient(q, 1.0); p = np.asarray(q.exterior.coords)[:-1]; A = q.area
    z = Hq(p[:, 0], p[:, 1]); kind = t.get('building', 'yes'); hgt = None
    try: hgt = float(str(t.get('height', '')).split()[0])
    except Exception: pass
    lv = t.get('building:levels'); lv = float(lv) if lv and lv.replace('.', '').isdigit() else None
    if hgt is None and lv: hgt = lv * 3.1 + .8
    big = A > 900
    if kind in ('garage', 'garages', 'shed'): st = 'garage'; hgt = hgt or 3
    elif kind in ('church', 'cathedral', 'chapel') or t.get('amenity') == 'place_of_worship': st = 'church'; hgt = hgt or 11
    elif kind in ('retail', 'commercial', 'supermarket') or 'shop' in t: st = 'shop'; hgt = hgt or 6.5
    elif kind in ('industrial', 'warehouse'): st = 'factory'; hgt = hgt or 7
    elif kind == 'parking': st = 'parking'; hgt = hgt or 12
    elif kind in ('house', 'detached', 'residential', 'terrace') or A < 190: st = 'house'; hgt = hgt or rnd.choice([8.4, 9.2, 9.6, 10.4, 11.5])
    elif kind == 'apartments' or A < 1500: st = 'apart'; hgt = hgt or rnd.choice([12.5, 13.5, 15.8, 16.5, 19])
    else: st = 'block'; hgt = hgt or rnd.choice([12, 15, 18, 21])
    if t.get('name') == 'Yonkers City Hall': st = 'cityhall'; hgt = 19.5
    # front edge = the long edge that best faces a street
    best = None
    for k in range(len(p)):
        a, b = p[k], p[(k + 1) % len(p)]; L = math.hypot(*(b - a))
        if L < 2.2: continue
        m = (a + b) / 2; n = np.array([(b - a)[1], -(b - a)[0]]) / L; o = m + n * 1.5; j = rtree.nearest(Point(*o)); dd = rtree.geometries[j].distance(Point(*o)) + (6 if rgeo[j]['c'] == 'service' else 0)
        far = LineString([m + n * .3, m + n * max(3, min(dd, 40))]); blocked = q.crosses(far)
        sc = dd - min(L, 14) * .25 + (25 if blocked else 0)
        if best is None or sc < best[0]: best = (sc, k)
    bl.append([hero or st, round(hgt * 10), best[1] if best else 0, round(float(z.min()) * 10), round(float(z.max()) * 10)] + [int(round(v * 10)) for v in p.ravel()])
print('buildings', len(bl))
# ---------------------------------------------------------------- trees, poles, cars
bU0 = bU.buffer(1.2); shapely.prepare(bU0); keep = unary_union([roadU, sideU, lotU, drvU, bU.buffer(1.4)]); shapely.prepare(keep); shapely.prepare(bU); shapely.prepare(roadU)
trees = []; occupied = []
def tadd(x, y, ty, sc): trees.append([round(x * 10), round(y * 10), ty, round(sc * 100)])
# hand placed from the video: big trees on the slope, by the wall, along the lot
for x, y, ty, sc in [(-86, 53.5, 0, 1.05), (-79, 54.5, 1, 1.15), (-72, 55.5, 0, 1.2), (-65.5, 55, 2, 1.1), (-60, 58.5, 1, 1.0), (-79, 60.5, 2, 1.0), (-69, 63.5, 0, 1.0), (-56.4, 60, 0, .8),
                     (-39.6, 34.2, 1, 1.0), (-36.2, 33.2, 2, 1.12), (-32.6, 34.0, 0, .95), (-58, 33.4, 3, .8), (-71, 34, 0, 1.0), (-76.5, 33.5, 1, .9), (-84, 34.8, 2, .8), (-42, 63.5, 1, .9), (-22, 80.5, 0, .9), (-14, 81.5, 1, .85), (-60.5, 5, 1, 1.1), (-45, 6, 2, 1.0), (-35, 8, 0, 1.1)]: tadd(x, y, ty, sc)
hand = Polygon([(-95, -2), (-95, 82), (4, 82), (4, 26), (-28, 26), (-28, -2)]); shapely.prepare(hand)
for r in roads:                                                            # street trees
    if r['c'] not in SW: continue
    L = LineString([N[a] for a in r['nd']]); s0 = rnd.uniform(4, 12)
    while s0 < L.length - 5:
        a = np.array(L.interpolate(s0).coords[0]); b = np.array(L.interpolate(s0 + .5).coords[0]); t = (b - a) / (np.linalg.norm(b - a) + 1e-9)
        for sg in (-1, 1):
            if rnd.random() < .27:
                p = a + np.array([-t[1], t[0]]) * sg * (r['hw'] + .9)
                if not hand.contains(Point(*p)) and not roadU.contains(Point(*p)) and jt.query(p)[0] > 11 and not bU0.contains(Point(*p)): tadd(p[0], p[1], rnd.choice([0, 1, 2]), rnd.uniform(.55, .95))
        s0 += rnd.uniform(9, 17)
cnt = 0
for q in greens:                                                            # parks and woods
    n = int(min(q.area / 95, 420)); x0, y0, x1, y1 = q.bounds
    for _ in range(n):
        x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1); p = Point(x, y)
        if q.contains(p) and not hand.contains(p) and not keep.contains(p) and Hq(x, y) > 1.5: tadd(x, y, rnd.choice([0, 0, 1, 1, 2, 3]), rnd.uniform(.8, 1.35)); cnt += 1
g = nrnd.uniform([X0 + 5, Y0 + 5], [X1 - 5, Y1 - 5], (26000, 2)); pt = shapely.points(g); mask = ~shapely.contains(keep, pt) & ~shapely.contains(hand, pt); g = g[mask]; dist = np.array([shapely.distance(bU, q) for q in shapely.points(g[:1])]) if len(g) else 0
hz = Hq(g[:, 0], g[:, 1]); g = g[hz > 1.6]
for x, y in g[:9000]: tadd(x, y, rnd.choice([0, 1, 2, 2, 0, 3]), rnd.uniform(.6, 1.15))
print('trees', len(trees))
poles = []; lamps = []
def road_pole(r, side, gap, start):
    L = LineString([N[a] for a in r['nd']]); s0 = start; seq = []
    while s0 < L.length - 2:
        a = np.array(L.interpolate(s0).coords[0]); b = np.array(L.interpolate(min(L.length, s0 + .5)).coords[0]); t = (b - a) / (np.linalg.norm(b - a) + 1e-9); n = np.array([-t[1], t[0]]) * side; p = a + n * (r['hw'] + .55)
        if not roadU.contains(Point(*p)): seq.append([round(p[0] * 10), round(p[1] * 10), round(math.degrees(math.atan2(-n[1], -n[0])))])
        s0 += gap
    return seq
for r in roads:
    if r['n'] == 'Maple Street' or r['c'] not in SW: continue
    if r['c'] in ('residential', 'unclassified'):
        s = road_pole(r, rnd.choice([-1, 1]), 34, 9)
        if s: poles.append(s)
    else:
        for sd in (-1, 1): lamps += road_pole(r, sd, 42, 8 if sd > 0 else 29)
mp = next(r for r in roads if r['n'] == 'Maple Street')
poles.append([[-877, 392, 90], [-622, 392, 90], [-405, 392, 90], [-118, 392, 90], [95, 383, 90], [420, 366, 90], [720, 295, 78], [1090, 205, 72]])
cars = []
for r in roads:
    if r['c'] not in ('residential', 'unclassified', 'tertiary') : continue
    L = LineString([N[a] for a in r['nd']]); 
    for sd in ((1,) if r['n'] == 'Maple Street' else (-1, 1)):
        s0 = rnd.uniform(6, 12)
        while s0 < L.length - 6:
            a = np.array(L.interpolate(s0).coords[0]); b = np.array(L.interpolate(s0 + .5).coords[0]); t = (b - a) / (np.linalg.norm(b - a) + 1e-9); n = np.array([-t[1], t[0]]) * sd; p = a + n * (r['hw'] - 1.12)
            if rnd.random() < (.9 if r['n'] == 'Maple Street' else .55) and jt.query(p)[0] > 13:
                fwd = t if (r['o'] or sd < 0) else -t
                if not any(abs(p[0] - c[0] / 10) + abs(p[1] - c[1] / 10) < 4.6 for c in cars[-60:]): cars.append([round(p[0] * 10), round(p[1] * 10), round(math.degrees(math.atan2(fwd[1], fwd[0]))), rnd.choices(range(6), [30, 34, 8, 14, 9, 5])[0], rnd.randrange(12)])
            s0 += rnd.uniform(5.6, 8.5)
print('poles', sum(map(len, poles)), 'lamps', len(lamps), 'cars', len(cars))
sig = [[round(N[i][0] * 10), round(N[i][1] * 10)] for i, t in NT.items() if t.get('highway') == 'traffic_signals' and i in N and X0 < N[i][0] < X1 and Y0 < N[i][1] < Y1]
# far ring: hills, Hudson, Palisades
fs = 130; fx = np.arange(-9100, 9101, fs); fy = np.arange(-9100, 9101, fs); FX, FY = np.meshgrid(fx, fy); FZ = np.round(demF(FX, FY) * 10).astype(np.int16)
open(f'{OUT}/far.bin', 'wb').write(FZ.tobytes())
json.dump(dict(b=[X0, X1, Y0, Y1], step=STEP, hw=len(gx), hh=len(gy), hmin=float(H.min()), hmax=float(H.max()), tw=wpx, th=hpx, far=[-9100, fs, len(fx)],
               nodes=[int(round(v * 10)) for a in used for v in N[a]], roads=[[r['c'], r['n'], round(r['hw'] * 10), r['o'], r['l']] + [nid[a] for a in r['nd']] for r in roads],
               chunks=[[c['x'], c['y'], c['m']] for c in chunks], buildings=bl, trees=trees, poles=poles, lamps=lamps, cars=cars, signals=sig, stops=[[round(x * 10), round(y * 10)] for x, y in stops if X0 < x < X1 and Y0 < y < Y1]), open(f'{OUT}/world.json', 'w'), separators=(',', ':'))
for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(f'{OUT}/{f}'))
