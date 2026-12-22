"""Original indoor gym, modelled in code and lit with a path-traced lightmap.

usage: python gym.py <out dir> [lightmap size] [samples]
Writes gym.bin / gym.json (geometry by material) and gym_light.webp, gym_floor_light.webp.
"""
import sys, os, json, math, time
import numpy as np, bpy, bmesh
from mathutils import Vector, Matrix
out = sys.argv[1]; SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else 1024; SPP = int(sys.argv[3]) if len(sys.argv) > 3 else 96
X, Z0, Z1, H, DOOR = 20.0, -13.5, 13.5, 9.5, 2.6
MATS = ['wall', 'wallTrim', 'pad', 'deck', 'steel', 'duct', 'lamp', 'glass', 'riser', 'seat', 'rail', 'bench', 'black', 'orange', 'exit', 'door']
ALB = dict(wall=(.62, .58, .52), wallTrim=(.10, .11, .13), pad=(.035, .045, .075), deck=(.46, .46, .46), steel=(.30, .30, .31), duct=(.55, .56, .57), lamp=(1, 1, 1), glass=(.8, .85, .9), riser=(.035, .035, .04), seat=(.05, .055, .07), rail=(.05, .05, .055), bench=(.5, .33, .18), black=(.03, .03, .03), orange=(.7, .25, .06), exit=(.1, .6, .3), door=(.12, .13, .15))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bm = bmesh.new()
def quad(a, b, c, d, m):
    f = bm.faces.new([bm.verts.new(p) for p in (a, b, c, d)]); f.material_index = MATS.index(m); return f
def box(x0, x1, y0, y1, z0, z1, m, skip=''):
    v = lambda x, y, z: (x, y, z)
    if 'b' not in skip: quad(v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1), m)
    if 't' not in skip: quad(v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0), m)
    if 'n' not in skip: quad(v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), m)
    if 's' not in skip: quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), m)
    if 'w' not in skip: quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), m)
    if 'e' not in skip: quad(v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), m)
def bar(a, b, r, m, n=4):
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); s = d.orthogonal().normalized(); t = d.cross(s); A = [a + (s * math.cos(k * 2 * math.pi / n + .785) + t * math.sin(k * 2 * math.pi / n + .785)) * r for k in range(n)]; B = [p + (b - a) for p in A]
    for k in range(n): quad(A[k], A[(k + 1) % n], B[(k + 1) % n], B[k], m)
# --- walls, with a high strip of windows on the long sides and a wide doorway to the field
WY0, WY1 = 5.9, 7.9; PIER = 5.0
for z, side in ((Z0, -1), (Z1, 1)):
    def w(x0, x1, y0, y1, m='wall'):
        if side < 0: quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), m)
        else: quad((x1, y0, z), (x0, y0, z), (x0, y1, z), (x1, y1, z), m)
    if side > 0: w(-X, -DOOR, 0, 3.1); w(DOOR, X, 0, 3.1); w(-X, X, 3.1, WY0)
    else: w(-X, X, 0, WY0)
    w(-X, X, WY1, H)
    for k in range(8):
        x0 = -X + k * PIER; w(x0, x0 + .45, WY0, WY1); w(x0 + PIER - .45, x0 + PIER, WY0, WY1); a, b = x0 + .45, x0 + PIER - .45; d = z + side * .28
        zz = sorted((z, d)); quad((a, WY0, zz[0]), (a, WY0, zz[1]), (b, WY0, zz[1]), (b, WY0, zz[0]), 'wall'); box(a - .01, a, WY0, WY1, *zz, 'wall', 'tbns'); box(b, b + .01, WY0, WY1, *zz, 'wall', 'tbns')
        for m in range(1, 4): xx = a + (b - a) * m / 4; box(xx - .035, xx + .035, WY0, WY1, d - .05, d + .05, 'wallTrim')
        box(a, b, WY0 + .97, WY0 + 1.03, d - .05, d + .05, 'wallTrim'); box(a, b, WY0, WY0 + .07, d - .05, d + .05, 'wallTrim')
        quad(*( [(a, WY0, d), (b, WY0, d), (b, WY1, d), (a, WY1, d)] if side < 0 else [(b, WY0, d), (a, WY0, d), (a, WY1, d), (b, WY1, d)] ), 'glass')
for s in (-1, 1):
    p = [(s * X, 0, Z0), (s * X, 0, Z1), (s * X, H, Z1), (s * X, H, Z0)]; quad(*(p[::-1] if s > 0 else p)[::1], 'wall')
    for k in range(18): z = Z0 + k * 1.5; box(*sorted((s * X, s * (X - .07))), .12, 2.25, z + .02, z + 1.48, 'pad')      # crash pads behind each hoop
    box(*sorted((s * X, s * (X - .03))), 4.55, 4.8, Z0, Z1, 'wallTrim')
for x0, x1 in ((-X, -DOOR - .2), (DOOR + .2, X)):
    n = int((x1 - x0) / 1.6); 
    for k in range(n): a = x0 + (x1 - x0) * k / n; box(a + .02, a + (x1 - x0) / n - .02, .12, 2.25, Z1 - .06, Z1, 'pad')
box(-X, X, 4.55, 4.8, Z1 - .03, Z1, 'wallTrim'); box(-X, X, 4.55, 4.8, Z0, Z0 + .03, 'wallTrim')
for s in (-1, 1): box(*sorted((s * DOOR, s * (DOOR + .16))), 0, 3.2, Z1 - .14, Z1 + .45, 'door')
box(-DOOR - .16, DOOR + .16, 3.1, 3.3, Z1 - .14, Z1 + .45, 'door'); box(-.55, .55, 3.45, 3.75, Z1 - .1, Z1 - .01, 'exit')
for s in (-1, 1): box(*sorted((s * (DOOR - .06), s * (DOOR - .01))), .02, 3.05, Z1 + .3, Z1 + 1.5, 'door')            # doors standing open
# --- roof: ribbed deck on open-web joists
rib = .32; n = int(2 * X / rib)
for k in range(n):
    x = -X + k * rib; P = [(x, H), (x + .15, H), (x + .19, H - .07), (x + .28, H - .07), (x + .32, H)]
    for (a, ya), (b, yb) in zip(P, P[1:]): quad((a, ya, Z1), (a, ya, Z0), (b, yb, Z0), (b, yb, Z1), 'deck')
for k in range(9):
    x = -X + 2.2 + k * 4.45; t, b = H - .15, H - 1.05; box(x - .07, x + .07, t, t + .08, Z0, Z1, 'steel', 'ns'); box(x - .07, x + .07, b - .08, b, Z0, Z1, 'steel', 'ns'); N = 18
    for i in range(N): za = Z0 + (Z1 - Z0) * i / N; zb = Z0 + (Z1 - Z0) * (i + 1) / N; bar((x, b if i % 2 else t, za), (x, t if i % 2 else b, zb), .035, 'steel')
for z in (-6.5, 0, 6.5): box(-X, X, H - 1.02, H - .96, z - .03, z + .03, 'steel', 'we')
for z in (-10.6, 10.4):
    m = 14
    for i in range(m): a, b = [2 * math.pi * k / m for k in (i, i + 1)]; quad((-X, 7.95 + .36 * math.sin(a), z + .36 * math.cos(a)), (-X, 7.95 + .36 * math.sin(b), z + .36 * math.cos(b)), (X, 7.95 + .36 * math.sin(b), z + .36 * math.cos(b)), (X, 7.95 + .36 * math.sin(a), z + .36 * math.cos(a)), 'duct')
    for x in range(-18, 19, 4): box(x - .25, x + .25, 7.52, 7.62, z - .16, z + .16, 'steel')
LAMPS = [(x, z) for x in (-15.6, -9.3, -3.1, 3.1, 9.3, 15.6) for z in (-7.4, -2.5, 2.5, 7.4)]
for x, z in LAMPS: box(x - .75, x + .75, 8.02, 8.12, z - .27, z + .27, 'steel', 'b'); quad((x - .7, 8.015, z - .23), (x + .7, 8.015, z - .23), (x + .7, 8.015, z + .23), (x - .7, 8.015, z + .23), 'lamp'); bar((x - .5, 8.12, z), (x - .5, H - .1, z), .012, 'steel', 3); bar((x + .5, 8.12, z), (x + .5, H - .1, z), .012, 'steel', 3)
# --- bleachers
ROWS, RH, RD, BX = 6, .42, .62, 16.0
for r in range(ROWS):
    z1 = -9.72 - r * RD; z0 = z1 - RD; y = RH * (r + 1); quad((-BX, y - RH, z1), (BX, y - RH, z1), (BX, y - .10, z1), (-BX, y - .10, z1), 'riser'); quad((-BX, y - .02, z1), (BX, y - .02, z1), (BX, y - .02, z0), (-BX, y - .02, z0), 'riser')
    for k in range(8): a = -BX + k * 4; box(a + .55 if k % 4 == 2 else a + .04, a + 3.96, y - .10, y + .015, z1 - .27, z1 + .02, 'seat')
for s in (-1, 1):
    for r in range(ROWS): z1 = -9.72 - r * RD; quad(*[(s * BX, 0, z1), (s * BX, 0, z1 - RD), (s * BX, RH * (r + 1) - .02, z1 - RD), (s * BX, RH * (r + 1) - .02, z1)][::s], 'riser')
    for r in (0, 2, 4, 6): z = -9.72 - min(r, 5.6) * RD; bar((s * BX, RH * r, z), (s * BX, RH * r + 1.25, z), .022, 'rail')
    bar((s * BX, 1.25, -9.72), (s * BX, RH * 5.6 + 1.25, -9.72 - 5.6 * RD), .022, 'rail'); bar((s * BX, .75, -9.72), (s * BX, RH * 5.6 + .75, -9.72 - 5.6 * RD), .018, 'rail')
# --- hoop stanchions (board, ring and net are dynamic and built by the client)
for s in (-1, 1):
    def sb(x0, x1, *r, **k): box(*sorted((s * x0, s * x1)), *r, **k)
    sb(14.95, 16.6, .05, .55, -.42, .42, 'pad'); sb(15.0, 15.45, .55, 2.0, -.24, .24, 'pad'); bar((s * 15.3, 1.9, 0), (s * 13.05, 3.55, 0), .085, 'black'); bar((s * 15.9, .5, 0), (s * 13.05, 3.05, 0), .05, 'black'); sb(12.86, 13.1, 2.95, 3.65, -.32, .32, 'black')
# --- benches, ball racks, floor kit
for x in (-9.5, -6.2, 6.2, 9.5):
    for dz in (-.13, .13): box(x - 1.2, x + 1.2, .43, .47, 12.45 + dz - .11, 12.45 + dz + .11, 'bench')
    for dx in (-.95, .95): box(x + dx - .03, x + dx + .03, 0, .43, 12.25, 12.65, 'black')
for x in (-13.4, 13.4):
    for y in (.35, .75, 1.15): box(x - .75, x + .75, y, y + .025, 12.4, 12.44, 'black'); box(x - .75, x + .75, y, y + .025, 12.62, 12.66, 'black')
    for dx in (-.76, .76): box(x + dx - .02, x + dx + .02, 0, 1.4, 12.38, 12.68, 'black')
for x, z in ((17.8, 11.9), (18.2, 11.5), (17.5, 11.4)): bar((x, 0, z), (x, .32, z), .10, 'orange', 7)
bm.normal_update(); me = bpy.data.meshes.new('gym'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('gym', me); sc = bpy.context.scene; sc.collection.objects.link(ob)
for m in MATS:
    mt = bpy.data.materials.new(m); mt.use_nodes = True; b = mt.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*ALB[m], 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; em = {'lamp': (1, .97, .92, 34), 'glass': (.72, .86, 1, 6.5), 'exit': (.1, 1, .4, 1.5)}.get(m)
    if em: b.inputs['Emission Color'].default_value = (*em[:3], 1); b.inputs['Emission Strength'].default_value = em[3]
    me.materials.append(mt)
fm = bpy.data.meshes.new('floor'); fm.from_pydata([(-X, 0, Z1), (X, 0, Z1), (X, 0, Z0), (-X, 0, Z0)], [], [(0, 1, 2, 3)]); fl = bpy.data.objects.new('floor', fm); sc.collection.objects.link(fl); u = fm.uv_layers.new(name='bake'); u.data.foreach_set('uv', [0, 1, 1, 1, 1, 0, 0, 0]); mt = bpy.data.materials.new('floor'); mt.use_nodes = True; mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.52, .33, .17, 1); fm.materials.append(mt)
dm = bpy.data.meshes.new('sky'); dm.from_pydata([(DOOR, 0, Z1 + 1.5), (-DOOR, 0, Z1 + 1.5), (-DOOR, 3.1, Z1 + 1.5), (DOOR, 3.1, Z1 + 1.5)], [], [(0, 1, 2, 3)]); do = bpy.data.objects.new('sky', dm); sc.collection.objects.link(do); mt = bpy.data.materials.new('sky'); mt.use_nodes = True; b = mt.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (.85, .93, 1, 1); b.inputs['Emission Strength'].default_value = 9; dm.materials.append(mt)
tris = sum(len(p.vertices) - 2 for p in me.polygons); print('gym tris', tris, flush=True)
# --- unwrap + bake
bpy.context.view_layer.objects.active = ob; ob.select_set(True); me.uv_layers.new(name='bake'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0005); t0 = time.time(); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0015, area_weight=.3, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); print('unwrap', round(time.time() - t0, 1), flush=True)
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 5; sc.render.bake.margin = 4; sc.world = bpy.data.worlds.new('w'); sc.world.color = (0, 0, 0)
def bake(o, w, h, spp):
    im = bpy.data.images.new(o.name + '_l', w, h, float_buffer=True); sc.cycles.samples = spp
    for m in o.data.materials: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; t = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}); a = np.array(im.pixels[:]).reshape(h, w, 4)[::-1, :, :3]; print('bake', o.name, round(time.time() - t, 1), 's mean', a.mean((0, 1)).round(3), 'p99', np.percentile(a, 99).round(2), flush=True); return a
from PIL import Image, ImageFilter
def save(a, name, M=3.0, blur=0):
    v = np.clip(a / M, 0, 1); s = np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055); im = Image.fromarray((s * 255 + .5).astype('u1')); im = im.filter(ImageFilter.MedianFilter(3)) if blur else im; im = im.filter(ImageFilter.GaussianBlur(blur)) if blur else im; im.save(f'{out}/{name}.webp', quality=88, method=6)
os.makedirs(out, exist_ok=True); np.save(f'{out}/gym_l.npy', L := bake(ob, SIZE, SIZE, SPP)); save(L, 'gym_light', blur=.8); save(bake(fl, 640, 432, SPP), 'gym_floor_light', blur=1.6)
# --- export by material; uv0 is a box projection in metres so textures tile at real scale
uvl = np.zeros(len(me.loops) * 2); me.uv_layers['bake'].data.foreach_get('uv', uvl); uvl = uvl.reshape(-1, 2); groups = {m: [] for m in range(len(MATS))}
for p in me.polygons:
    L = list(p.loop_indices); 
    for i in range(1, len(L) - 1): groups[p.material_index].append((p.normal[:], [L[0], L[i], L[i + 1]]))
P, N, U0, U1, idx, G = [], [], [], [], [], []; seen = {}
for m, tr in groups.items():
    st = len(idx)
    for nrm, ls in tr:
        a = max(range(3), key=lambda k: abs(nrm[k]))
        for l in ls:
            v = me.vertices[me.loops[l].vertex_index].co; k = (round(v.x, 4), round(v.y, 4), round(v.z, 4), round(nrm[0], 2), round(nrm[1], 2), round(nrm[2], 2), round(uvl[l, 0], 5), round(uvl[l, 1], 5))
            if k not in seen: seen[k] = len(P); P.append(k[:3]); N.append(nrm); U0.append({0: (v.z, v.y), 1: (v.x, v.z), 2: (v.x, v.y)}[a]); U1.append((uvl[l, 0], 1 - uvl[l, 1]))
            idx.append(seen[k])
    if len(idx) > st: G.append(dict(mat=MATS[m], start=st, count=len(idx) - st))
b = np.array(P, '<f4').tobytes() + np.array(U0, '<f4').tobytes() + (np.clip(np.array(U1), 0, 1) * 65535).round().astype('<u2').tobytes() + np.pad((np.array(N) * 127).round().astype('i1'), ((0, 0), (0, 1))).tobytes() + np.array(idx, '<u2' if len(P) < 65536 else '<u4').tobytes()
open(f'{out}/gym.bin', 'wb').write(b); json.dump(dict(verts=len(P), indices=len(idx), wide=len(P) >= 65536, groups=G, lightScale=3.0, lamps=LAMPS), open(f'{out}/gym.json', 'w')); print('verts', len(P), 'bytes', len(b))
