"""Shared map helpers: OpenStreetMap parsing, local metres and elevation."""
import glob, math, os, xml.etree.ElementTree as ET
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter
LAT0, LON0 = 40.93215, -73.8935            # world origin (0,0)
MX = math.cos(math.radians(LAT0)) * 111319.49
MY = 111132.9
def P(lat, lon): return ((lon - LON0) * MX, (lat - LAT0) * MY)

def load(folder):
    N, W, R, NT = {}, {}, {}, {}
    for f in sorted(glob.glob(os.path.join(folder, '*.osm'))):
        try: t = ET.parse(f).getroot()
        except ET.ParseError: continue
        for n in t.iter('node'):
            i = n.get('id'); N[i] = P(float(n.get('lat')), float(n.get('lon')))
            tg = {x.get('k'): x.get('v') for x in n.iter('tag')}
            if tg: NT[i] = tg
        for w in t.iter('way'):
            W[w.get('id')] = ([x.get('ref') for x in w.iter('nd')], {x.get('k'): x.get('v') for x in w.iter('tag')})
        for r in t.iter('relation'):
            R[r.get('id')] = ([(m.get('type'), m.get('ref'), m.get('role')) for m in r.iter('member')], {x.get('k'): x.get('v') for x in r.iter('tag')})
    return N, W, R, NT

class DEM:
    """Terrarium elevation tiles -> metres above sea level at local x (east), y (north)."""
    def __init__(s, folder, z, blur=0.0):
        fs = [os.path.basename(f)[:-4].split('_') for f in glob.glob(f'{folder}/{z}_*.png')]
        xs = sorted({int(a[1]) for a in fs}); ys = sorted({int(a[2]) for a in fs})
        s.z, s.x0, s.y0 = z, xs[0], ys[0]
        A = np.zeros((len(ys) * 256, len(xs) * 256), np.float32)
        for x in xs:
            for y in ys:
                im = np.asarray(Image.open(f'{folder}/{z}_{x}_{y}.png').convert('RGB')).astype(np.float32)
                A[(y - ys[0]) * 256:(y - ys[0] + 1) * 256, (x - xs[0]) * 256:(x - xs[0] + 1) * 256] = im[..., 0] * 256 + im[..., 1] + im[..., 2] / 256 - 32768
        s.A = gaussian_filter(A, blur) if blur else A
    def __call__(s, x, y):
        lon = LON0 + np.asarray(x, float) / MX; lat = LAT0 + np.asarray(y, float) / MY
        n = 2 ** s.z
        px = ((lon + 180) / 360 * n - s.x0) * 256 - .5
        py = ((1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - s.y0) * 256 - .5
        py, px = np.broadcast_arrays(py, px); sh = px.shape
        r = map_coordinates(s.A, [py.ravel(), px.ravel()], order=1, mode='nearest')
        return r.reshape(sh) if sh else float(r[0])
