"""The cut of the second trailer (Soul Stealer's Annihilation), 1:35, on the beat of the music that Nick picked: 120 beats a minute, breath at 46, drop at 48, breath at 81, last hit at 84.
Places inside a scene are read from its sound list: C(scene, cut, +s) = that camera cut, L(line, +s) = the start of a spoken line, W(line, word, +s) = a word of it."""
import os, json
_B = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../build/film/cues/'); _T = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../episodes/film2/timing.json'))); _Q = {}
def _q(s):
    if s not in _Q: _Q[s] = json.load(open(_B + s + '.json'))
    return _Q[s]
def C(s, i, d=0.0): return round(_q(s)['cuts'][i] + d, 3)
def _v(s, l): return next(v for v in _q(s)['voice'] if v['id'] == l)
def L(s, l, d=0.0): return round(_v(s, l)['t'] + d, 3)
def W(s, l, k, d=0.0): return round(_v(s, l)['t'] + _T[l]['w'][k][1] + d, 3)
def E(s, l, k, d=0.0): return round(_v(s, l)['t'] + _T[l]['w'][k][2] + d, 3)
END = 95.0; TITLE = 84.0; CARD_AT = 93.0
# start, scene, second in the scene, options: v voices, f effects, z zoom from/to, fi/fo fades, fl flash, sh shake
SHOTS = [
    # it already happened
    (0.0, 'ruin', 1.3, dict(f=.7, fl=.7, z=(1.06, 1.0))), (1.75, 'ruin', C('ruin', 3, .5), dict(f=.6)), (2.72, 'ruin', L('ruin', 'ru1', -.1), dict(v=1, f=.4)),
    # Christmas morning
    (4.0, 'took', 1.55, dict(f=.8, fl=.45, z=(1.05, 1.0))), (5.9, 'took', C('took', 1, .3), dict(f=.7)), (7.0, 'took', C('took', 2, 3.05), dict(f=.6)), (8.23, 'took', C('took', 8, .02), dict(v=1, f=.4)),
    (12.0, 'took', C('took', 9, .1), dict(f=.8, fl=.4, sh=8)), (12.92, 'took', C('took', 12, .02), dict(v=1, f=.7)), (14.0, 'took', C('took', 14, .35), dict(f=.8, fo=.4)),
    # what he takes
    (16.0, 'brief', W('brief', 'br6', 8, -.12), dict(v=1, f=.4, fl=.3)), (17.75, 'cage', C('cage', 13, .1), dict(f=.45)), (18.7, 'cage', C('cage', 14, .05), dict(f=.4)), (19.3, 'cage', C('cage', 17, .9), dict(f=.4)),
    (20.0, 'cage', C('cage', 21, .1), dict(f=.5, fl=.5, sh=8)),
    (24.0, 'prisma', C('prisma', 2, .3), dict(f=.6, fl=.35, z=(1.05, 1.0))), (25.35, 'prisma', C('prisma', 6, .05), dict(v=1, f=.6)), (26.75, 'prisma', C('prisma', 12, .02), dict(f=.8)),
    # the face everybody loves
    (27.7, 'prisma', C('prisma', 30, .5), dict(f=.5, fl=.2)), (30.0, 'frame', C('frame', 5, .24), dict(f=.8, fl=.2)), (31.0, 'frame', C('frame', 6, .3), dict(f=1)), (32.0, 'boo', C('boo', 9, .2), dict(f=.9)), (33.0, 'boo', C('boo', 17, .05), dict(f=1)),
    (33.7, 'split', W('split', 'sp7', 7, -.1), dict(v=1, f=.4)),
    # here we go
    (36.0, 'suits', .5, dict(f=.8, fl=.6)), (37.1, 'suits', C('suits', 1, .04), dict(f=.8, z=(1.0, 1.05))), (38.0, 'start', C('start', 4, .3), dict(f=.9)), (38.6, 'start', C('start', 6, .1), dict(f=1)), (39.3, 'voyage', C('voyage', 2, .2), dict(f=.8)),
    (40.0, 'planet', C('planet', 17, .1), dict(f=1, fl=.5, sh=14)), (41.3, 'behemoth', C('behemoth', 7, .1), dict(v=1, f=.8)), (43.05, 'behemoth', C('behemoth', 9, .3), dict(f=.8)),
    (43.65, 'bombs', C('bombs', 5, .28), dict(v=1, f=.5)),
    # the drop: midnight is close
    (48.0, 'bombs', 24.55, dict(f=.9, fl=.8, sh=22)), (49.6, 'bombs', C('bombs', 8, .2), dict(f=.8)), (50.5, 'bombs', C('bombs', 11, .02), dict(f=.5)),
    (52.0, 'bombs', L('bombs', 'bb8', -.04), dict(v=1, f=.9, fl=.5, sh=12)),
    (54.0, 'dog', C('dog', 3, 1.5), dict(f=.8)), (55.5, 'dog', C('dog', 7, .4), dict(f=.8, fl=.2)), (56.5, 'dog', C('dog', 10, -1.18), dict(f=.9)), (57.67, 'dog', 26.5, dict(f=.9, fl=.2)), (59.5, 'dog', 29.95, dict(f=1, fl=.25)),
    (61.0, 'behemoth', C('behemoth', 3, .05), dict(f=.9)), (62.0, 'behemoth', C('behemoth', 10, .5), dict(f=.9, fl=.25, sh=10)), (63.04, 'behemoth', C('behemoth', 30, .0), dict(f=.9)),
    (64.0, 'zerog', L('zerog', 'zg7', -.12), dict(v=1, f=.9, fl=.2)), (65.0, 'zerog', L('zerog', 'zg8', -.12), dict(v=1, f=.9)), (66.0, 'zerog', L('zerog', 'zg9', -.01), dict(v=1, f=.9)),
    (67.5, 'rescue', C('rescue', 14, 1.0), dict(f=.9, fl=.4, sh=8)), (68.5, 'rescue', C('rescue', 16, .2), dict(f=.9)), (69.5, 'rescue', 50.0, dict(f=.9, sh=6)), (71.5, 'rescue', 75.1, dict(f=1, fl=.6)),
    (73.0, 'alone', C('alone', 11, .05), dict(f=.7)), (74.0, 'alone', C('alone', 12, .08), dict(v=1, f=.5)), (75.35, 'alone', C('alone', 5, .3), dict(f=.9, fl=.15)), (76.0, 'last1', L('last1', 'xa10', -.1), dict(v=1, f=.8, fl=.4)), (77.85, 'last1', C('last1', 2, .15), dict(f=.9)),
    (78.5, 'ruin', C('ruin', 8, .55), dict(f=.8, fl=.4, z=(1.0, 1.1), fo=.25)),
    # one boy and one glove
    (80.0, 'alone', W('alone', 'al20', 7, -.1), dict(v=1, f=.4)), (82.5, 'alone', C('alone', 28, .06), dict(v=1, f=.5)),
    (TITLE, 'title2', 9.12, dict(f=.9, fl=1.0, sh=26, z=(1.12, 1.0))),
    # who is on the phone?
    (88.2, 'call', C('call', 3, .1), dict(f=.9, fi=.2)), (89.5, 'call', C('call', 7, .15), dict(v=1, f=.8)), (91.0, 'call', C('call', 8, .3), dict(f=.9, fo=.5)), (CARD_AT, 'card', 0, {})]
# voices that speak over other pictures: start, scene, from, to
OVER = [(17.75, 'brief', W('brief', 'br6', 8, -.12) + 1.75, E('brief', 'br6', 17, .25)), (20.12, 'cage', W('cage', 'cg13', 0, -.05), E('cage', 'cg13', 10, .3)), (28.0, 'prisma', W('prisma', 'pr18', 2, -.06), E('prisma', 'pr18', 6, .2)), (36.0, 'split', W('split', 'sp7', 7, -.1) + 2.3, E('split', 'sp7', 17, .2)), (50.35, 'bombs', W('bombs', 'bb7', 7, -.06), E('bombs', 'bb7', 13, .15))]
POP = {}  # extra flash and shake inside a shot
def spans(): return [(a, (SHOTS[i + 1][0] if i + 1 < len(SHOTS) else END), s, q, o) for i, (a, s, q, o) in enumerate(SHOTS)]
