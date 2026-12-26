"""Twelve pictures of the finished film for the names at the end -> build/film/credits/still_<n>.png"""
import json, os, subprocess
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
Q = [('hq1', 'hq12', 1.0), ('mall1', 'ma11', 1.5), ('clean', 'cl19', 1.2), ('blip', 'bl20', 3.4), ('mall2', 'mb4', 2.0), ('fight1', 'fa3', 1.2), ('robot', 'ch17', 5.0), ('fight1', 'fa4', 1.0), ('throne', 'th17', 1.4), ('free', 'fr5', 2.0), ('deliver', 'de6', 0.8), ('morning', 'mo9', 0.5)]
for i, (s, l, o) in enumerate(Q):
    j = json.load(open(f'{R}/build/film/cues/{s}.json')); L = j['lines']; q = (L.get(l) if isinstance(L, dict) else next(x for x in L if x.get('id') == l)); t = q if isinstance(q, (int, float)) else q.get('t', q.get('t0')) if isinstance(q, dict) else q[0]
    k = int(round((t + o) * 24)); f = f'{R}/build/film/out/{s}/{k // 240 * 240:06d}.mkv'
    if os.path.exists(f): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', f'{(k % 240) / 24:.4f}', '-i', f, '-frames:v', '1', f'{R}/build/film/credits/still_{i}.png'])
    else: print('not drawn yet', s, k)
