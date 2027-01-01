"""Soundtrack for the fist fight, all synthesized: layered punches (slap, knuckle crack, body, sub), air, skids, rubble,
energy, slow motion, and an original drum and bass score that follows the fight and drops out for the quiet parts.

usage: python3 audio.py cues.json out.wav
"""
import json, os, sys, wave
import numpy as np
from scipy.signal import fftconvolve
import importlib.util
_s = importlib.util.spec_from_file_location("boxing_audio", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "boxing", "audio.py"))
_b = importlib.util.module_from_spec(_s); _s.loader.exec_module(_b)
for _n in "SR, rng, tv, noise, bp, lp, hp, nrm, db, resonator, svf_bp, whoosh, cloth_snap, breath, rustle, sneaker_step, scuff, fist_tap, slow_pass, time_drop".split(", "): globals()[_n] = getattr(_b, _n)

C = json.load(open(sys.argv[1])); DUR, TOTAL, S = C['dur'], C['total'], C['sections']; N = int(TOTAL * SR)
sfx = np.zeros((N, 2)); send = np.zeros((N, 2)); mus = np.zeros((N, 2)); msend = np.zeros((N, 2)); duck = np.ones(N)
TAU = 2 * np.pi


def place(s, t, g_db, pan=0.0, rev=0.15, bus=None):
    d, r = (sfx, send) if bus is None else (mus, msend); i = int(round(t * SR))
    if i < 0: s = s[-i:]; i = 0
    if i >= N: return
    s = s[:N - i] * db(g_db); pan = float(np.clip(pan, -.8, .8)); st = s[:, None] * [np.sqrt(.5 * (1 - pan)), np.sqrt(.5 * (1 + pan))]
    d[i:i + len(s)] += st; r[i:i + len(s)] += st * rev


def sweep(f0, f1, tau, n): t = tv(n); return np.sin(TAU * np.cumsum(f1 + (f0 - f1) * np.exp(-t / tau)) / SR)
def drive(x, k): return np.tanh(x * k) / np.tanh(k)


# ------------------------------------------------------------------ impacts
def punch(p, body=False):
    n = int((.3 + .22 * p) * SR); t = tv(n); v = rng.uniform(.92, 1.08)
    slap = bp(noise(n), 900 * v, 5200) * np.exp(-t / .009) + .5 * bp(noise(n), 300, 1500) * np.exp(-t / .03)
    crack = sum(resonator(noise(n) * np.exp(-t / .0015), f * v, d) * g for f, d, g in ((1700, .006, 1), (2600, .004, .7), (850, .012, .8)))
    meat = sweep(190 * v, 62, .022, n) * np.exp(-t / (.05 + .018 * p)) + .55 * lp(noise(n), 420) * np.exp(-t / .03) / .12
    sub = sweep(95, 38, .07, n) * np.exp(-t / (.07 + .07 * p))
    for at, g in ((.011, .5), (.021, .25)): k = int(at * SR); slap[k:] += g * slap[:-k]
    x = nrm(slap) * (.35 if body else .75) + nrm(crack) * (.15 if body else .5) + nrm(meat) * (1.2 if body else .9) + nrm(sub) * (.2 + .28 * p)
    return nrm(drive(nrm(x), 2.2 + .4 * p) * np.minimum(1, (n / SR - t) / .03))


def boom(p):
    n = int((1 + .35 * p) * SR); t = tv(n)
    x = sweep(120, 30, .12, n) * np.exp(-t / (.25 + .08 * p)) + .5 * nrm(lp(noise(n), 190) * np.exp(-t / .35)) + .3 * nrm(bp(noise(n), 200, 2600) * np.exp(-t / .07))
    return nrm(drive(nrm(x), 2.4) * np.minimum(1, (n / SR - t) / .1))


def rubble(p):
    dur = .5 + .22 * p; n = int((dur + .2) * SR); x = np.zeros(n)
    for _ in range(int(16 + 20 * p)):
        i = int(rng.beta(1, 2.4) * dur * SR) + int(.03 * SR); m = int(.05 * SR); tt = tv(m); f = rng.uniform(320, 2600)
        g = resonator(noise(m) * np.exp(-tt / .002), f, rng.uniform(.003, .012)); e = min(n, i + m); x[i:e] += nrm(g)[:e - i] * rng.uniform(.15, 1) * (600 / f) ** .3
    return nrm(nrm(x) + .35 * nrm(bp(noise(n), 250, 3000) * np.exp(-tv(n) / .22)))


def crackg(p):
    n = int((.3 + .1 * p) * SR); x = np.zeros(n)
    for _ in range(int(14 * p + 8)): i = int(rng.beta(1, 3) * (n - 900)); m = 900; x[i:i + m] += bp(noise(m), 700, 6000) * np.exp(-tv(m) / .002) * rng.uniform(.3, 1)
    return nrm(x)


def metal_ring(n, f, tau): t = tv(n); return sum(np.sin(TAU * f * r * t + r) * np.exp(-t / tau / (1 + k * .5)) / (1 + k) for k, r in enumerate((1, 1.52, 2.17, 2.94, 4.1)))
def clash(p): n = int((.5 + .2 * p) * SR); return nrm(metal_ring(n, 620 * rng.uniform(.94, 1.06), .08 + .05 * p))
def zap(dur):
    n = int(dur * SR); t = tv(n); gate = np.repeat(rng.random(n // 300 + 1) ** 2.5, 300)[:n]
    buzz = np.sign(np.sin(TAU * 60 * t)) * .5 + np.sign(np.sin(TAU * 121.3 * t)) * .4
    return nrm((hp(noise(n), 2500) * gate * 1.4 + bp(buzz * (.5 + gate), 200, 5000) * .7) * np.minimum(1, t / .03) * np.minimum(1, (dur - t) / .08))
def riser(dur):
    n = int(dur * SR); u = tv(n) / dur; f = 110 * 2 ** (u * 2.2); ph = TAU * np.cumsum(f) / SR
    return nrm((.5 * nrm(svf_bp(noise(n), 300 * 22 ** u, 2)) + .3 * (np.sin(ph) + np.sin(ph * 1.006) + .5 * np.sin(ph * 1.5))) * u ** 2.2 * np.minimum(1, (1 - u) / .015))
def zip_(up=True):
    n = int(.17 * SR); u = tv(n) / .17; f = 500 * (9 ** (u if up else 1 - u)); return nrm((svf_bp(noise(n), f, 2.2) + .25 * np.sin(TAU * np.cumsum(f) / SR)) * np.sin(np.pi * u) ** 1.4)
def wind(dur):
    n = int(dur * SR); u = tv(n) / dur; return nrm(svf_bp(noise(n), 420 + 260 * np.sin(u * 9) + 120 * np.sin(u * 23), 3.5) * np.sin(np.pi * u) ** 1.2)
def fire(dur):
    n = int(dur * SR); t = tv(n); r = 1 + .6 * lp(noise(n), 14) / .008; hum = np.sign(np.sin(TAU * 55 * t)) + np.sign(np.sin(TAU * 55.6 * t)) + .6 * np.sin(TAU * 165 * t)
    return nrm(nrm(bp(noise(n), 120, 1400) * r) + .5 * nrm(lp(hum, 700)) + .25 * nrm(bp(noise(n), 2500, 8000) * r))
def heart():
    n = int(.5 * SR); x = np.zeros(n)
    for at, g in ((0, 1), (.17, .7)): i = int(at * SR); m = n - i; x[i:] += g * sweep(85, 42, .03, m) * np.exp(-tv(m) / .06)
    return nrm(x)
def suck(d=.3): n = int(d * SR); u = tv(n) / d; return nrm(svf_bp(noise(n), 300 * 14 ** u, 1.4) * u ** 3)
def drag(dur):
    n = int(dur * SR); u = tv(n) / dur; r = np.abs(lp(noise(n), 90)); return nrm(bp(noise(n), 350, 4200) * (.4 + r / r.max()) * np.minimum(1, u / .05) * (1 - u) ** 1.2)


ev = C['ev']; last_step = {}; hitv = [e['v0'] for e in ev if e['type'] == 'hit']
pos = lambda e: (e.get('pt', [0])[0] if 'pt' in e else e.get('x', 0))
xs = [e['x'] for e in ev if e.get('x')]; mid = np.median(xs); PAN = lambda e: float(np.clip((e.get('x', mid) - mid) / 1400, -.35, .35))
for e in ev:
    k, v, p, pan = e['type'], e['v0'], e['p'], PAN(e); dur = max(.08, e.get('v1', v) - v)
    if k == 'hit':
        g = -9 + 1.9 * min(p, 4); body = e.get('part') == 'gut' or e.get('ground')
        place(punch(p, body), v, g, pan, .1 + .05 * p)
        if e.get('clash'): place(clash(p), v, -24 + 2 * p, pan, .35); place(fist_tap(), v, -12, pan, .2)
        if p >= 2: place(boom(p), v, -15 + 2.6 * p, 0, .22)
        if p >= 2.5:
            place(crackg(2), v, -15, pan, .3)
            if e['v'] - v > .1: place(hp(nrm(metal_ring(int(1.2 * SR), 2100, .25)), 1200), v + .02, -36, 0, .6)        # the ring while time holds
            n = int(1.1 * SR); place(nrm(lp(noise(n), 900) * np.exp(-tv(n) / .3) * np.minimum(1, tv(n) / .04)), e['v'], -20 + p, 0, .5)  # air rolling away
        i = int(v * SR); m = int((.18 + .1 * p) * SR); duck[i:i + m] = np.minimum(duck[i:i + m], 1 - min(.65, .17 * p) * np.linspace(1, 0, len(duck[i:i + m])))
    elif k == 'whoosh': place(whoosh(.2 + .03 * p, 380 / p ** .3, 2900, 1.4, .7), v - .1, -17 + 2 * min(p, 3), pan, .12); place(cloth_snap(), v + .03, -24, pan, .1)
    elif k == 'block': place(punch(1, True), v, -8, pan, .15); place(cloth_snap(.8), v, -10, pan, .15)
    elif k == 'tick': place(punch(.7 + .5 * p, e['i'] % 3 == 1), v, -14 + 3.5 * p, .25 * np.sin(e['i'] * 2.1), .12); place(whoosh(.09, 700, 3600, 1.6, .5), v - .06, -25, .3 * np.cos(e['i'] * 1.7), .08)
    elif k == 'dash': place(whoosh(.36, 180, 1900, 1, .35), v, -13 + 2 * p, pan, .2); place(scuff(.14), v, -19, pan, .1)
    elif k == 'zip': place(zip_(e['id'] % 2), v, -18, pan, .25)
    elif k == 'skid': place(drag(dur + .12), v, -19, pan, .12)
    elif k == 'dust' and p >= 2: n = int(.7 * SR); place(nrm(bp(noise(n), 150, 1600) * np.exp(-tv(n) / .2)), v, -25 + p, pan, .2)
    elif k == 'debris': place(rubble(p), e['v'] + .03, -18 + .9 * p, pan, .2); 
    elif k == 'crack': place(crackg(p), v, -17 + 2 * p, pan, .2)
    elif k == 'bolt': place(zap(dur), v, -19, 0, .2)
    elif k == 'wind': place(wind(3.4), v, -30, -.2, .3)
    elif k == 'clench': place(rustle(.22, 170, 250, 2600), v - .12, -17, pan, .1); place(crackg(.7), v, -22, pan, .15)
    elif k == 'knock': place(fist_tap(), v, -9, pan, .2)
    elif k == 'riser': place(riser(dur), v, -16, 0, .25)
    elif k == 'flight': place(whoosh(dur + .1, 220, 1100, 1.2, .25, 1.1), v, -18, pan, .25)
    elif k == 'fall': place(whoosh(dur + .03, 260, 2600, 1.4, .93, 1.8), v, -12, pan, .25)
    elif k == 'jump': place(whoosh(.35, 200, 1500, 1.1, .3), v, -14, pan, .2); place(sneaker_step(1), v, -14, pan, .1)
    elif k == 'land': place(sneaker_step(1), v, -10, pan, .15); place(punch(1, True), v, -17, pan, .15)
    elif k == 'thud': place(punch(1.6, True), v, -9, pan, .2)
    elif k == 'flick': place(cloth_snap(.9), v, -20, pan, .15); place(whoosh(.14, 500, 1800, 1.4, .5), v - .08, -24, pan, .1)
    elif k == 'beat': place(heart(), v, -6, 0, .1)
    elif k == 'charge': n = fire(C['sections']['final'] - v - .05); u = np.linspace(0, 1, len(n)); place(n * (.25 + .75 * np.clip(u * 3, 0, 1)) * np.clip((1 - u) * 20, 0, 1), v, -21, 0, .2)
    elif k == 'burst': place(boom(2.4), v, -9, pan, .3); place(whoosh(.7, 150, 2200, 1, .2, 1), v - .05, -12, pan, .35); place(zap(.35), v, -22, pan, .3)
    elif k == 'rise': place(rubble(4) * 1, v + .2, -27, pan, .2)
    elif k == 'slowpass': place(slow_pass(1.5), v - .1, -12, 0, .3)
    elif k == 'suck': d = .34; place(suck(d), e['v'] + .05 - d * .0, -17, 0, .1)
    elif k == 'bump': place(fist_tap(), v, -8, pan, .3)
    elif k == 'step' and p > .2 and v - last_step.get(round(e['x'], -2), -9) > .06 and min(abs(v - h) for h in hitv) > .05: last_step[round(e['x'], -2)] = v; place(sneaker_step(p), v, -21 + 5 * p, pan, .15)
for a, b, kk in C['slows']:
    if b - a > .5: place(time_drop(min(1.4, b - a + .4)), a - .05, -14, 0, .25)
for at in (S['hurt'] + 1.5, S['hurt'] + 2.35, S['respect'] + .5): place(breath(.5, 'out'), at, -26, 0, .2)

# ------------------------------------------------------------------ the score: D minor, 150 BPM drums
BPM = 150; Q = 60 / BPM
def kick(): n = int(.3 * SR); t = tv(n); return nrm(drive(sweep(170, 46, .028, n) * np.exp(-t / .1) + .15 * hp(noise(n), 2000) * np.exp(-t / .003), 2))
def snare(): n = int(.3 * SR); t = tv(n); return nrm(bp(noise(n), 900, 8500) * np.exp(-t / .07) * 1.2 + (np.sin(TAU * 190 * t) + .5 * np.sin(TAU * 330 * t)) * np.exp(-t / .05) * .35)
def hat(o=0): n = int((.05 + .12 * o) * SR); return nrm(hp(noise(n), 7500) * np.exp(-tv(n) / (.013 + .04 * o)))
def taiko(f=72): n = int(.9 * SR); t = tv(n); return nrm(drive(sweep(f * 2, f, .03, n) * np.exp(-t / .2) + .25 * lp(noise(n), 900) * np.exp(-t / .02) / .2, 1.8))
def saw(f, n): t = tv(n); return sum(np.sin(TAU * f * k * t + k) / k for k in range(1, min(28, int(9000 / f))))
def bass(f, d, bright=900): n = int(d * SR); t = tv(n); x = saw(f, n) + saw(f * 1.007, n) + 1.2 * np.sin(TAU * f * t) * 1.5; return nrm(drive(nrm(lp(x, bright)), 2.5) * np.minimum(1, t / .005) * np.minimum(1, (d - t) / .03) * np.exp(-t / (d * 1.3)))
def brass(fs, d): n = int(d * SR); t = tv(n); x = sum(saw(f * a, n) for f in fs for a in (.996, 1, 1.005)); u = np.minimum(1, t / .05); return nrm((lp(x, 500) * (1 - u) + lp(x, 1900) * u) * np.minimum(1, t / .03) * np.exp(-t / (d * .6)) * np.minimum(1, (d - t) / .08))
def strings(fs, d): n = int(d * SR); t = tv(n); x = sum(saw(f * a * 1, n) for f in fs for a in (.994, 1, 1.006)); return nrm(lp(x, 1300) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** .6 * (1 + .1 * np.sin(TAU * 5 * t)))
KICK, SNARE, HAT, OHAT, TK, TK2 = kick(), snare(), hat(), hat(1), taiko(), taiko(95)
D1, F1, G1, A1, Bb, C2 = 36.71, 43.65, 49, 55, 58.27, 65.41
ROOTS = [D1, D1, Bb / 1, C2 / 1]
CH = {D1: (146.8, 174.6, 220), Bb: (116.5, 146.8, 174.6), C2: (130.8, 164.8, 196), A1: (110, 138.6, 164.8)}
def groove(a, b, level=1.0, half=False):
    """drums, bass and stabs from a to b, always landing on the bar at a"""
    nq = int(np.ceil((b - a) / Q)); step = 0
    for q in range(nq * 4):
        t = a + q * Q / 4
        if t > b - .03: break
        bar, s = q // 16, q % 16; r = ROOTS[bar % 4]; g = 20 * np.log10(level)
        if s in ((0, 10) if half else (0, 3, 6, 10)): place(KICK, t, -11 + g, 0, .03, 1)
        if s in ((8,) if half else (4, 12)): place(SNARE, t, -14 + g, 0, .15, 1)
        if not half and s in (7, 15) and bar % 2: place(SNARE, t, -24 + g, .1, .1, 1)
        if s % 2 == 0 or not half: place(OHAT if s == 14 else HAT, t, (-27 if s % 4 else -24) + g, .2, .05, 1)
        if s in (0, 3, 6, 8, 11, 14): place(bass(r * (2 if s in (6, 14) else 1), Q * .7, 1100), t, -16 + g, 0, .03, 1)
        if s == 0: place(brass(CH[r], Q * 1.7), t, -21 + g, 0, .35, 1); place(TK, t, -14 + g, -.1, .25, 1)
        if s == 6: place(brass([f * 2 for f in CH[r]], Q * .6), t, -25 + g, 0, .35, 1)
def drone(a, b, fs, g): place(strings(fs, b - a), a, g, 0, .4, 1)
def build(a, b, g=-14):
    t, i = a, 0
    while t < b - .05: u = (t - a) / (b - a); place(TK if i % 2 else TK2, t, g - 9 + 9 * u, .15 * (-1) ** i, .25, 1); t += Q * (1 if u < .5 else .5 if u < .8 else .25); i += 1

clashes = [e['v0'] for e in ev if e['type'] == 'hit' and e.get('clash') and e['p'] >= 2.5]
c1, c2 = clashes[0], clashes[1]
drone(.1, c1, (D1 * 2, A1 * 2, 146.8), -25)
for t in (.2, 1.5, 2.6): place(TK, t, -15, 0, .4, 1)
build(3.4, c1); drone(c1, c2 + .2, (D1 * 2, 77.8, A1 * 2), -23); build(c1 + .5, c2, -15)
groove(S['trade'], S['launch'] - .1); drone(S['launch'] - .2, S['launch'] + .9, (146.8, 155.6), -27)
up = S['launch'] + .95; slam = [e['v0'] for e in ev if e['type'] == 'hit' and e.get('ground')]
air = next(e['v0'] for e in ev if e['type'] == 'jump'); groove(up, air); drone(air, slam[0], (146.8, 174.6, 220, 293.7), -23); build(slam[0] + .5, slam[1], -17)
drone(S['calm'], S['catch'], (D1 * 2, 110, 130.8), -26); build(S['catch'] - .1, S['catch'] + .6)
fists = [e['v0'] for e in ev if e['type'] == 'hit' and e['v0'] > S['catch'] and e.get('part') == 'gut'][0]
drone(S['catch'] + .7, fists, (D1 * 2, 77.8), -24); groove(fists, S['blitz'] - .5, .9); build(S['blitz'] - .4, S['blitz'] + .6)
groove(S['blitz'] + .7, S['cross'] - .2, 1.05)
xh = next(e['v0'] for e in ev if e['type'] == 'hit' and e['v0'] > S['cross']); drone(S['cross'] - .2, xh, (146.8, 155.6, 220), -24); groove(xh + .9, S['storm'], 1.05)
brk = max(e['v0'] for e in ev if e['type'] == 'hit' and e['v0'] < S['hurt'] + .5); groove(S['storm'], brk - .9, 1.15)
q0 = S['hurt'] + 1.9; drone(q0, S['charge'] + .6, (D1 * 2, 87.3, 110), -27); drone(S['charge'] + .2, S['run'], (73.4, 110, 146.8, 174.6), -20); build(S['charge'] + .3, S['run'])
groove(S['run'] - .02, S['run'] + .8, 1.1); drone(S['run'] + .9, S['final'] - .02, (293.7, 311.1, 440), -30)
drone(S['final'] + .5, S['respect'] + .6, (73.4, 110, 146.8, 185, 220), -20)
drone(S['respect'] + .3, S['bump'], (116.5, 146.8, 174.6, 233.1), -21); drone(S['bump'] - 2.6, S['bump'] - .2, (130.8, 164.8, 196, 261.6), -22)
drone(S['bump'] + .2, DUR + .3, (73.4, 110, 146.8, 185), -24)
# credits
place(boom(1.6), DUR - .02, -12, 0, .4); place(TK, DUR + .6, -12, 0, .5, 1)
place(riser(.85), DUR + .62, -23, 0, .3); hitc = DUR + 1.5
place(punch(3.4), hitc, -5, 0, .4); place(boom(3.4), hitc, -6, 0, .4); place(crackg(2), hitc, -16, 0, .3)
place(brass((73.4, 146.8, 185, 220, 293.7), 3.6), hitc, -15, 0, .6, 1); place(TK2, DUR + 2.3, -14, .1, .5, 1); place(TK, DUR + 2.3 + Q / 2, -15, -.1, .5, 1); drone(hitc, TOTAL - .15, (73.4, 110, 146.8, 185, 220), -22)

# ------------------------------------------------------------------ space, ducking, slow-motion muffle, master
def room(x, rt, dark):
    n = int(rt * 1.3 * SR); t = tv(n); out = []
    for c in range(2): ir = lp(noise(n), dark) * np.exp(-t * 6.9 / rt); ir[:int(.008 * SR)] = 0; out.append(fftconvolve(x[:, c], ir / np.sqrt(np.sum(ir ** 2)))[:N])
    return np.stack(out, 1)
fx = sfx + .75 * room(send, 1.1, 5500); m = mus + .8 * room(msend, 1.8, 4500)
t = tv(N); w = np.zeros(N)
for a, b, kk in C['slows']:
    if b - a > .3: w = np.maximum(w, np.clip(np.minimum((t - a) / .1, (b - t) / .05), 0, 1))
m = m * (1 - w)[:, None] + lp(m, 380, 2) * w[:, None] * 1.2; m *= duck[:, None]
rms = lambda x: 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12); print('sfx %.1f  music %.1f dB' % (rms(fx), rms(m)))
x = hp(fx + m * db(float(os.environ.get('MUS', 0))), 28); x *= np.clip((TOTAL - t) / .5, 0, 1)[:, None]
x = np.tanh(x * db(float(os.environ.get('GAIN', 4.6)))) * .89; print('peak %.2f rms %.1f' % (np.abs(x).max(), rms(x)))
with wave.open(sys.argv[2], 'wb') as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes((x * 32767).astype(np.int16).tobytes())
