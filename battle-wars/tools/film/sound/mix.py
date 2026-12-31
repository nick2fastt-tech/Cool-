"""Puts the sound of the film together.
  mix.py scene <id> [id…]   voices, effects and room sound of single scenes  -> build/film/mix/<id>_v.wav, <id>_f.wav
  mix.py music [a|b]        every piece of music, cut to the length of its place
  mix.py film a|b           the finished sound track (a: with Nick's three songs, b: only music made for this film)"""
import glob, re, sys, os, json, hashlib, warnings, time
warnings.filterwarnings('ignore')
import soundfile as sf
from dsp import *
import sfx
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')); B = os.path.join(ROOT, 'build/film'); OUT = os.path.join(B, 'mix'); os.makedirs(OUT + '/music', exist_ok=True)
ORDER = 'op1 op2 op3 op4 sky hq1 mall1 dusk clean blip mall2 fight1 low flight lair chase robot throne free deliver morning credits post base city home signal'.split()
M2 = os.environ.get('MOVIE') == '2'; N_ = '2' if M2 else ''  # MOVIE=2: the second movie
if M2: ORDER = 'ruin took title2 bye mars ring brief suits fort zerog cage prisma frame bridge plot boo split start voyage planet behemoth call grab bombs dog alone rescue last1 last2 last3 newyear wash mars2 party credits wish mask'.split()
FR = SR // 24; TAIL = 5.0
db = lambda x: 10 ** (np.asarray(x, float) / 20)

# ---- rooms: how a place answers, and how much of it is heard
ROOMS = {'hq': (0.45, 0.006, 8200, 21, 0.4, 16, -14), 'mall': (1.9, 0.03, 7200, 22, 1.3, 14, -13), 'castle': (3.0, 0.035, 6200, 23, 1.6, 12, -11.5), 'street': (0.5, 0.02, 5200, 24, 1.4, 8, -20), 'open': (0.3, 0.012, 5200, 25, 0.6, 5, -25), 'yard': (1.1, 0.045, 5200, 26, 1.8, 8, -16)}
WHERE = dict(sky='open', hq1='hq', mall1='mall', dusk='street', clean='hq', blip='hq', mall2='mall', fight1='mall', low='mall', flight='open', lair='castle', chase='open', robot='yard', throne='castle', free='castle', deliver='open', morning='hq', post='castle', base='street', city='open', home='yard', signal='hq', op1='open', op2='street', op3='hq', op4='open')
WHERE.update(ruin='street', took='hq', title2='open', bye='street', mars='open', ring='hq', brief='hq', suits='hq', fort='open', zerog='castle', cage='castle', prisma='castle', frame='street', bridge='yard', plot='castle', boo='street', split='hq', start='street', voyage='open', planet='open', behemoth='open', call='yard', grab='castle', bombs='street', dog='open', alone='street', rescue='castle', last1='street', last2='street', last3='street', newyear='street', wash='hq', mars2='open', party='hq', mask='open')
_R = {}
def answer(k): rt, pre, br, seed, size, early, _ = ROOMS[k]; return _R.setdefault(k, None) if _R.get(k) is not None else _R.__setitem__(k, room(rt, pre, br, seed, size, early)) or _R[k]
def put(buf, x, t, g=1.0):
    i = int(round(t * SR)); a = max(0, -i); i = max(0, i); x = x[a:]; n = min(len(x), len(buf) - i)
    if n > 0: buf[i:i + n] += (x[:n] * g).astype(np.float32)
def panned(m, p): a = (np.clip(p, -1, 1) + 1) * np.pi / 4; return np.stack([m * np.cos(a), m * np.sin(a)], 1) * np.sqrt(2) * 0.96
def turn(x, p):  # a stereo effect moved to one side
    p = float(np.clip(p, -1, 1)); l, r = x[:, 0], x[:, 1]; return np.stack([l * min(1, 1 - p) + r * max(0, -p) * 0.6, r * min(1, 1 + p) + l * max(0, p) * 0.6], 1)


# ---- voices
def level(x): return np.sqrt((x ** 2).mean() + 1e-12)
def crowd(L):  # a line that everybody shouts together: all the single voices, spread out, plus a second, softer row behind them
    for v in L:
        g = [] if os.path.exists(f"{B}/voice/{v['id']}.wav") else sorted(glob.glob(f"{B}/voice/{v['id']}-*.wav"))
        if not g: yield v; continue
        for r in range(2):
            for i, p in enumerate(g): h = (sfx.hash_(f"{v['id']}{i}{r}") % 1000) / 1000; yield {**v, 'id': os.path.basename(p)[:-4], 't': v['t'] + (0.05 * h if r == 0 else 0.05 + 0.1 * h), 'pan': -0.75 + 1.5 * ((i * 5 + r * 3) % len(g)) / max(1, len(g) - 1), 'dist': 2.6 if r == 0 else 6, 'gain': (0.4 if r == 0 else 0.25) * (v.get('gain') or 1), 'tune': 0 if r == 0 else (h - 0.5) * 0.14}
def talk(v, sc):
    p = os.path.join(B, 'voice', v['id'] + '.wav'); goon = None if os.path.exists(p) else re.match(r'ex_g(\d+)_(\d)$', v['id'])  # every goon shouts with the goon voice, each a little higher or lower
    if goon: p = os.path.join(B, 'voice', f'ex_goon_{goon[2]}.wav')
    if not os.path.exists(p): print('   no voice', v['id']); return None
    x, sr = sf.read(p, dtype='float64'); x = x if x.ndim == 1 else x.mean(1); assert sr == SR
    if v.get('tune'): x = np.interp(np.arange(0, len(x) - 1, 1 + v['tune']), np.arange(len(x)), x)
    if goon: x = np.interp(np.arange(0, len(x) - 1, 1 + 0.045 * ((int(goon[1]) * 3) % 5 - 2)), np.arange(len(x)), x)
    r0 = level(x); fx = v.get('fx'); x = hp(x, 85); extra = 0.0; R = Rand(abs(sfx.hash_(v['id'])) % 99991)
    if fx in ('pa', 'phone', 'radio', 'horn'):
        lo, hi, dr = {'pa': (330, 4000, 5), 'phone': (380, 3300, 5), 'radio': (300, 4200, 6), 'horn': (430, 3700, 9)}[fx]; x = bp(x, lo, hi, 2); x = np.tanh(x * dr) / dr
        if fx == 'horn': x = peak(peak(x, 950, 5, 1.4), 2100, 5, 1.6); y = np.zeros(int(len(x) + 0.5 * SR)); y[:len(x)] = x; [y.__setitem__(slice(int(d * SR), int(d * SR) + len(x)), y[int(d * SR):int(d * SR) + len(x)] + lp(x, 2600) * g) for d, g in ((0.11, 0.3), (0.23, 0.17), (0.37, 0.09))]; x = y; extra = 5
        if fx == 'pa': extra = 7
        if fx in ('phone', 'radio'): e = spread(follow(x, 0.004, 0.2), len(x)); x = x + bp(R.nz(len(x)), 500, 3800) * (0.05 * r0 + 0.06 * e); cr = (R(0, 1, len(x)) > 1 - 9 / SR) * R(-1, 1, len(x)); x += bp(cr, 700, 3500) * r0 * 4
        x = x * r0 / level(x) * (0.9 if fx != 'horn' else 1.05)
    else: x = shelf(peak(x, 3000, 1.2, 0.7), 9500, 1.5)
    g = db(-1.6 * max(0, np.log2(max(1e-3, (v.get('dist') or 2.5) / 2.6)))); g = max(g, db(-5)) * (v.get('gain') or 1)
    if v.get('off') and fx not in ('pa', 'phone'): x = lp(x, 5600, 1); g *= db(-2.0); extra += 4
    elif v.get('back'): x = shelf(x, 3500, -4); extra += 2
    return x * g, float(v.get('pan') or 0) * 0.42, db(extra)


# ---- the sound of a place
def bed(name, dur, seed, scene):
    n = int(dur * SR); R = Rand(seed); t = np.arange(n) / SR; w = lambda a, b, s=0: np.stack([bp(R.nz(n), a, b), bp(R.nz(n), a, b)], 1); slow = lambda f, lo, hi: (lo + (hi - lo) * (0.5 + 0.5 * np.clip(lp(R.nz(n // 480 + 9), f, 1) / 0.02 * 0.5 if False else np.interp(np.arange(n // 480 + 9), np.arange(0, n // 480 + 9 + int(100 / f), int(100 / f)), R(-1, 1, len(np.arange(0, n // 480 + 9 + int(100 / f), int(100 / f))))), -1, 1)))
    S = lambda k: np.interp(np.arange(n), np.arange(len(k)) * 480, k)[:, None]
    if name == 'room': x = w(40, 220) * 0.7 + w(220, 1400) * 0.10; x += (np.sin(2 * np.pi * 100 * t) * 0.05 + np.sin(2 * np.pi * 50 * t) * 0.05)[:, None] * 0.4; lv = -47
    elif name == 'mall':
        x = np.zeros((n, 2)); m = np.asarray(sfx.murmur(R, 14.0, 34)); L = len(m); f = int(2 * SR); m = m.copy(); m[:f] = m[:f] * np.linspace(0, 1, f)[:, None] ** 0.5 + m[-f:] * np.linspace(1, 0, f)[:, None] ** 0.5; m = m[:-f]
        for i in range(0, n, len(m)): q = m[:n - i]; x[i:i + len(q)] += q
        x = x / (level(x) + 1e-9); x = x * 0.75 + conv(x, answer('mall')) * 0.75; x = x + w(60, 260) / level(w(60, 260)) * 0.22; x = lp(x, 5200); lv = -33
    elif name == 'mall_night': x = w(50, 240) + w(240, 900) * 0.12; x += (np.sin(2 * np.pi * 120 * t) + 0.4 * np.sin(2 * np.pi * 240.4 * t) + 0.2 * np.sin(2 * np.pi * 359.6 * t))[:, None] * 0.012 * S(slow(0.4, 0.3, 1)); lv = -43
    elif name == 'street': x = w(40, 200) * S(slow(0.25, 0.5, 1)) + w(300, 1600) * 0.22 * S(slow(0.35, 0.2, 1)); lv = -41
    elif name == 'wind': x = w(35, 130) * 1.1 * S(slow(1.6, 0.5, 1)) + w(180, 700) * 0.65 * S(slow(0.7, 0.35, 1)) + w(700, 3200) * 0.22 * S(slow(1.1, 0.2, 1)); lv = -31
    elif name == 'beam': a = 1 + 0.35 * np.sin(2 * np.pi * 6.5 * t); x = np.stack([sum(np.sin(2 * np.pi * f * d * t + i) / (i + 1) ** 0.6 for i, f in enumerate((49, 98, 147, 196, 294, 392))) * a for d in (1.0, 1.004)], 1) * 0.3 + w(2000, 7000) * 0.10 * (1 + np.sin(2 * np.pi * 13 * t))[:, None] * 0.5; lv = -27
    elif name == 'hall':
        f = 330 + 150 * (slow(0.3, -1, 1)); f = np.interp(np.arange(n), np.arange(len(f)) * 480, f); ph = 2 * np.pi * np.cumsum(f) / SR; c = lp(R.nz(n), 22) * 9; s = lp(R.nz(n), 22) * 9; howl = c * np.cos(ph) + s * np.sin(ph); x = w(32, 110) * 1.2 + np.stack([howl, np.roll(howl, int(0.013 * SR))], 1) * 0.45 * S(slow(0.3, 0.0, 1)) + w(500, 2200) * 0.06; x = x / level(x)
        if scene in ('lair', 'throne'):
            tk = np.zeros((n, 2)); k = [np.asarray(sfx.make('clock_tick', i, None, {})[0]) for i in range(4)]
            for i in range(int(dur)): q = k[i % 2 * 2 + (i // 2) % 2]; put(tk, turn(q, -0.15 if i % 2 else 0.15), i + 0.02, 1.0)
            x = x + (tk * 0.5 + conv(tk, answer('castle')) * 0.7) / max(1e-6, np.abs(tk).max()) * 3.4
        lv = -37
    else: return np.zeros((n, 2), np.float32)
    return (x * db(lv - lufs(x))).astype(np.float32)


def load(id): return json.load(open(f'{B}/cues/{id}.json'))
_F = {}
def effect(name, seed, d, floor):
    k = (name, seed, round(d, 2) if d else None, floor)
    if k not in _F: _F[k] = tuple(np.asarray(a, np.float32) if i == 0 else a for i, a in enumerate(sfx.make(name, seed, d, {'floor': floor or 'wood'})))
    return _F[k]
def scene(id):
    t0 = time.time(); j = load(id); dur = j['frames'] / 24; n = int((dur + TAIL) * SR); rm = WHERE.get(id, 'open'); send = db(ROOMS[rm][6]); V, VS, F, FS = (np.zeros((n, 2), np.float32) for _ in range(4)); miss = set(); song = id.startswith('op')
    for v in crowd(j['voice']):
        q = talk(v, id)
        if q is None: miss.add(v['id']); continue
        x, p, ex = q; s = panned(x, p); put(V, s, v['t']); put(VS, s, v['t'], ex)
    cnt = {}
    for c in j['cues']:
        nm = c.get('sfx')
        if not nm: continue
        if nm not in sfx.FX: miss.add(nm); continue
        i = cnt[nm] = cnt.get(nm, -1) + 1; steps = nm in ('step', 'runstep'); x, sd = effect(nm, i % (9 if steps else 5), c.get('d') if not steps else None, c.get('floor') or ('snow' if id in ('op1', 'op2', 'op4') else None)); g = c.get('g', 1.0); p = c.get('pan')
        if c.get('who'): D = c.get('dist'); g *= max(db(-15), db(-3.2 * max(0, np.log2((D or 5) / 3.0)))); p = (p or 0) * 0.6; g *= 1.15 if steps else 1
        elif p is None: p = 0.16 * ((sfx.hash_(nm + str(i)) % 1000) / 500 - 1) if len(x) < 2.2 * SR else 0
        y = turn(x, p); put(F, y, c['t'], g); put(FS, y, c['t'], g * (0.45 + 1.1 * sd))
    V += conv(VS, answer(rm)) * send; F += conv(FS, answer(rm)) * send * 1.15
    beds = [c for c in j['cues'] if c.get('amb')]
    for i, c in enumerate(beds):
        a = c['t']; b = min(c.get('t1', 1e9), beds[i + 1]['t'] if i + 1 < len(beds) else 1e9, dur)
        if c['amb'] == 'none' or b - a < 0.2: continue
        x = bed(c['amb'], b - a + 0.8, 77 + i, id) * c.get('g', 1.0); m = len(x); e = np.ones(m, np.float32); k = int((0.05 if a < 0.05 else 0.5) * SR); e[:k] = np.linspace(0, 1, k); k = int(0.8 * SR); e[-k:] *= np.linspace(1, 0, k) ** 1.3
        for f in j.get('fades') or []:
            ft, fd, fdir = f.get('t', 0), f.get('d', 0.5), f.get('dir', 1); q = (np.arange(m) / SR + a - ft) / max(0.05, fd)
            if ft + fd > dur - 0.4 and (fdir or 1) > 0: e *= (1 - 0.85 * np.clip(q, 0, 1)).astype(np.float32)
            if ft < 0.05 and (fdir or 1) < 0: e *= np.clip(0.15 + 0.85 * q, 0, 1).astype(np.float32)
        put(F, x * e[:, None], a)
    if song: F *= 0.6
    sf.write(f'{OUT}/{id}_v.wav', V, SR, subtype='FLOAT'); sf.write(f'{OUT}/{id}_f.wav', F, SR, subtype='FLOAT'); print(f"{id}: {dur:.1f} s, voices {len(j['voice'])} at {lufs(V):.1f} LUFS (peak {20 * np.log10(np.abs(V).max() + 1e-9):.1f}), effects {sum(cnt.values())} at {lufs(F):.1f} (peak {20 * np.log10(np.abs(F).max() + 1e-9):.1f}), {time.time() - t0:.0f} s of work{'  MISSING ' + ' '.join(sorted(miss)) if miss else ''}", flush=True)


# ---- music
def offsets():
    o, t = {}, 0
    for id in ORDER:
        if id == 'credits': o[id] = t; t += int(round(CREDITS() * 24)); continue
        p = f'{B}/cues/{id}.json'
        if not os.path.exists(p): print('no cue list yet:', id); continue
        o[id] = t; t += load(id)['frames']
    return o, t
def CREDITS():
    p = f'{B}/credits{N_}.json'; return json.load(open(p))['dur'] if os.path.exists(p) else 388.0
SONGIN = 15.0  # the opening song becomes the sleigh's radio in the first scene and ends here (seconds into 'sky')
def sheet():
    o, end = offsets(); q = []
    for id in ORDER:
        if id == 'credits': q.append((o[id] * FR, 'none', id)); continue
        if id not in o or id.startswith('op'): continue
        for c in sorted((c for c in load(id)['cues'] if c.get('music')), key=lambda c: c['t']): q.append((o[id] * FR + int((max(c['t'], SONGIN - 1.5) if id == 'sky' and c['t'] < SONGIN else c['t']) * SR), c['music'], id))
    q.append((end * FR, 'none', 'end')); s = []
    for (a, nm, id), (b, nx, _) in zip(q, q[1:]):
        if nm != 'none' and b - a > 0.6 * SR: s.append({'a': a, 'D': (b - a) / SR, 'name': nm, 'scene': id, 'next': nx})
    return s
def piece(nm, D, seed):
    import score
    src = open(os.path.join(os.path.dirname(__file__), 'score.py')).read() + open(os.path.join(os.path.dirname(__file__), 'orch.py')).read(); body = src[src.index('def ' + nm + '('):]; body = body[:body.index('\ndef ', 5)] if '\ndef ' in body[5:] else body; key = hashlib.md5(f"{nm}|{D:.4f}|{seed}|{body}|{score.TAB[nm]}|{src[src.index('class Cue'):]}".encode()).hexdigest()[:12]; p = f'{OUT}/music/{nm}_{D:.1f}_{key}.wav'
    if not os.path.exists(p): x, c = score.render(nm, D, seed); sf.write(p + '.part.wav', x, SR, subtype='FLOAT'); os.replace(p + '.part.wav', p); print(f'  {nm} {D:.1f} s, {c.n} beats at {c.bpm:.0f}, {len(c.ev)} notes, {lufs(x):.1f} LUFS', flush=True)
    return p


if __name__ == '__main__':
    k = sys.argv[1]
    if k == 'scene': [scene(i) for i in sys.argv[2:]]
    if k == 'sheet': [print(f"{s['a'] / SR:8.2f} {s['scene']:8s} {s['name']:14s} {s['D']:6.1f} s -> {s['next']}") for s in sheet()]
    if k == 'music':
        S = sheet(); cnt = {}; part, of = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, 1)
        for i, s in enumerate(S): cnt[s['name']] = cnt.get(s['name'], -1) + 1; (piece(s['name'], s['D'], cnt[s['name']]) if i % of == part else None)
    if k == 'film': import film; film.build(sys.argv[2])
