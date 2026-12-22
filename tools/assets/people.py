"""The eight athlete presets. Every one is an original mix of anatomy targets, not a likeness of anybody."""
M = 'macrodetails/'

def _body(g, muscle, weight, height, race, face):
    mix = {}
    lo, hi, k = ('minmuscle', 'averagemuscle', muscle * 2) if muscle < .5 else ('averagemuscle', 'maxmuscle', muscle * 2 - 1)
    wl, wh, q = ('minweight', 'averageweight', weight * 2) if weight < .5 else ('averageweight', 'maxweight', weight * 2 - 1)
    for a, x in ((lo, 1 - k), (hi, k)):
        for b, y in ((wl, 1 - q), (wh, q)):
            if x * y > 1e-3:
                mix[f'{M}universal-{g}-young-{a}-{b}'] = x * y
                mix[f'{M}height/{g}-young-{a}-{b}-maxheight'] = x * y * height
                mix[f'{M}proportions/{g}-young-{a}-{b}-idealproportions'] = x * y * .45
    for r, x in race.items(): mix[f'{M}{r}-{g}-young'] = x
    mix.update(face)
    return mix

PRESETS = [
    dict(id='marcus', height=1.95, sex='m', skin='african_male', brow='eyebrow012', mix=_body('male', .74, .47, .26, dict(african=1),
         {'chin/chin-width-incr': .25, 'head/head-oval': .3})),
    dict(id='dre', height=1.9, sex='m', skin='african_male', brow='eyebrow001', mix=_body('male', .66, .40, .12, dict(african=.75, caucasian=.25),
         {'head/head-rectangular': .5, 'nose/nose-scale-horiz-decr': .35, 'chin/chin-prominent-incr': .3})),
    dict(id='leo', height=1.91, sex='m', skin='caucasian_male', brow='eyebrow009', mix=_body('male', .68, .45, .18, dict(caucasian=1),
         {'head/head-square': .35, 'nose/nose-hump-incr': .25})),
    dict(id='kenji', height=1.8, sex='m', skin='asian_male', brow='eyebrow001', mix=_body('male', .64, .42, .08, dict(asian=1),
         {'head/head-diamond': .3, 'chin/chin-height-incr': .2})),
    dict(id='rafa', height=1.85, sex='m', skin='caucasian_male', brow='eyebrow009', mix=_body('male', .72, .52, .10, dict(caucasian=.5, african=.3, asian=.2),
         {'head/head-round': .3, 'nose/nose-scale-horiz-incr': .25})),
    dict(id='maya', height=1.8, sex='f', skin='african_female', brow='eyebrow002', mix=_body('female', .62, .42, .18, dict(african=1),
         {'head/head-oval': .3})),
    dict(id='sofia', height=1.75, sex='f', skin='caucasian_female', brow='eyebrow010', mix=_body('female', .60, .43, .10, dict(caucasian=.85, african=.15),
         {'head/head-oval': .4, 'nose/nose-point-up': .15})),
    dict(id='yuna', height=1.71, sex='f', skin='asian_female', brow='eyebrow010', mix=_body('female', .58, .41, .06, dict(asian=1),
         {'head/head-diamond': .2})),
]
