"""The lining of a skirt gets the fabric of the skirt itself, so nothing dark can flash through while somebody walks.
Run after tools/wear.py:  python3 tools/lining.py assets/humans"""
import json, os, sys
import numpy as np
from PIL import Image

D = sys.argv[1]; M = json.load(open(f'{D}/humans.json')); b = bytearray(open(f'{D}/humans.bin', 'rb').read())
for name in ('maxi', 'midi', 'pencil', 'skirtsuit'):
    e = M['parts'][name + '_f']; nv = e['nv']; uv = np.frombuffer(b, np.uint16, nv * 2, e['uv']).reshape(-1, 2); wd = np.frombuffer(b, np.uint16, nv, e['weld']); li = wd >= e['lin']
    P = np.frombuffer(b, np.int16, e['np'] * 3, e['p']).reshape(-1, 3)[wd] * 1e-4; im = np.asarray(Image.open(f'{D}/tex/{name}.webp').convert('RGB').resize((512, 512), Image.BOX)).astype(float)
    x = np.clip(uv[:, 0] / 32767 * 512, 0, 511).astype(int); y = np.clip(uv[:, 1] / 32767 * 512, 0, 511).astype(int); c = im[y, x]
    ok = ~li & (P[:, 1] < -.05) & (x > 8) & (x < 504) & (y > 8) & (y < 504); m = np.median(c[ok], 0); i = np.flatnonzero(ok)[np.abs(c[ok] - m).sum(1).argmin()]
    old = uv[li][0].copy(); uv[li] = uv[i]; print(name, 'lining', int(li.sum()), 'from', (old / 32767).round(3).tolist(), 'to', (uv[i] / 32767).round(3).tolist(), 'colour', c[i].round().tolist(), 'fabric', m.round().tolist())
open(f'{D}/humans.bin', 'wb').write(b)
