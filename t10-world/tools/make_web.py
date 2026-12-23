"""Makes the folder for a web host that only serves text and pictures:
python3 tools/make_web.py OUT
The 3D data (.bin and .glb) becomes .json: one array of base64 lines holding the gzipped file."""
import base64, gzip, json, os, shutil, sys
from concurrent.futures import ProcessPoolExecutor
SRC = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); KEEP = ['index.html', 'CREDITS.md', 'js', 'vendor', 'assets']; STEP = 3 << 18

def pack(job):
    a, b = job; raw = open(a, 'rb').read(); z = gzip.compress(raw, 9, mtime=0)
    with open(b, 'w') as f: f.write('[\n' + ',\n'.join(json.dumps(base64.b64encode(z[i:i + STEP]).decode()) for i in range(0, len(z), STEP)) + '\n]\n')
    return len(raw), os.path.getsize(b)

if __name__ == '__main__':
    out = os.path.abspath(sys.argv[1]); assert not os.path.exists(out) or os.path.exists(out + '/.t10-web'), 'not a folder this script made: ' + out
    shutil.rmtree(out, ignore_errors=True); os.makedirs(out); open(out + '/.t10-web', 'w').close(); jobs = []
    for k in KEEP:
        for d, _, fs in os.walk(SRC + '/' + k) if os.path.isdir(SRC + '/' + k) else [(SRC, 0, [k])]:
            to = out + d[len(SRC):]; os.makedirs(to, exist_ok=True)
            for f in fs:
                if f.endswith(('.bin', '.glb')): jobs.append((d + '/' + f, to + '/' + f + '.json'))
                else: shutil.copyfile(d + '/' + f, to + '/' + f)
    with ProcessPoolExecutor() as p: r = list(p.map(pack, jobs))
    page = open(out + '/index.html').read(); assert page.count('<html') == 1; open(out + '/index.html', 'w').write(page.replace('<html', '<html data-pack', 1))
    print(len(jobs), 'data files', sum(a for a, _ in r), '->', sum(b for _, b in r), 'bytes, biggest', max(b for _, b in r), '| files', sum(len(f) for _, _, f in os.walk(out)) - 1, '| total', sum(os.path.getsize(d + '/' + f) for d, _, fs in os.walk(out) for f in fs))
