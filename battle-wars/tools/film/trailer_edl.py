"""The cut of the trailer. Times in seconds. B is where the trailer sound bed starts, so that its hits land on the big moments."""
B = 50.48; HIT = [round(B + q, 3) for q in (1.52, 4.89, 8.27, 11.65, 30.07, 35.98, 38.00, 41.31)]; PULSE = [round(B + q, 3) for q in (15.01, 16.01, 17.01, 18.01, 19.01, 20.00, 21.00, 22.00, 23.00, 24.00, 24.98, 26.38, 26.80)]
END = 105.0
# start, scene, second in the scene, options: v voices, f effects, z zoom from/to, fi/fo fades, fl flash, sh shake
SHOTS = [
    (0.0, None, 0, {}), (0.70, 'sky', 0.55, dict(f=.9, fi=.7)), (3.90, 'sky', 4.90, dict(f=.9)), (5.05, 'sky', 26.85, dict(v=1, f=.7)),
    (11.30, 'hq1', 7.72, dict(v=1, f=.8, fl=.25)), (13.90, 'hq1', 13.80, dict(v=1, f=.8)), (16.50, 'hq1', 31.02, dict(v=1, f=.9)), (17.95, 'hq1', 33.44, dict(v=1, f=.9)), (19.30, 'hq1', 34.90, dict(v=1, f=.8)), (20.95, 'hq1', 36.82, dict(v=1, f=.8)),
    (22.40, 'hq1', 95.60, dict(f=.9)), (23.00, 'hq1', 97.30, dict(f=.9)), (23.60, 'hq1', 100.50, dict(f=.9)), (24.30, 'hq1', 104.38, dict(v=1, f=.9)),
    (25.70, 'mall1', 35.42, dict(f=1, fl=.2)), (28.00, 'mall1', 37.80, dict(f=.9, z=(1.0, 1.05))), (30.15, 'mall1', 60.10, dict(v=1, f=.6)), (32.95, 'mall1', 112.02, dict(v=1, f=.6)),
    (35.80, 'clean', 17.95, dict(v=1, f=.9, fl=.2)), (38.75, 'clean', 104.40, dict(f=.5)), (40.55, 'sky', 57.75, dict(f=.45)), (42.40, 'sky', 60.05, dict(f=.45)), (44.20, 'sky', 85.72, dict(v=1, f=.5)), (46.45, 'sky', 90.42, dict(v=1, f=.8)),
    (47.50, 'clean', 114.22, dict(v=1, f=.5)), (48.92, 'blip', 51.02, dict(v=1, f=.5)), (50.18, 'clean', 133.96, dict(v=1, f=.5)), (51.45, None, 0, {}),
    # the Baron: one picture for every boom
    (HIT[0], 'flight', 33.76, dict(f=.4, fl=.35, z=(1.06, 1.0))), (53.10, 'lair', 1.90, dict(f=.35, fo=.45)), (HIT[1], 'fight1', 87.51, dict(v=1, f=.35, fl=.3, z=(1.05, 1.0))), (58.60, None, 0, {}), (HIT[2], 'lair', 6.60, dict(f=.35, fl=.3, z=(1.05, 1.0))), (60.45, 'throne', 37.21, dict(f=.35, fo=.25)),
    (HIT[3], 'throne', 1.22, dict(f=.8, fl=.6, sh=14, z=(1.05, 1.02))), (62.88, 'throne', 2.75, dict(f=.5)), (63.50, 'low', 37.45, dict(v=1, f=.5)),
    # one picture for every beat
    (PULSE[0], 'low', 60.95, dict(f=.7, fl=.2)), (PULSE[1], 'low', 75.45, dict(v=1, f=.7)), (PULSE[3], 'flight', 0.35, dict(f=.7, fl=.12)), (PULSE[4], 'chase', 2.56, dict(v=1, f=.7)), (PULSE[5], 'chase', 4.90, dict(f=.7)), (PULSE[6], 'chase', 10.85, dict(f=.7, fl=.18)), (PULSE[7], 'chase', 13.60, dict(f=.7, fl=.15)), (PULSE[8], 'chase', 16.75, dict(f=.7, fl=.15)),
    (PULSE[9], 'robot', 13.50, dict(f=.6)), (PULSE[10], 'robot', 18.35, dict(f=.8, sh=6)), (PULSE[11], 'robot', 32.45, dict(f=.7, fl=.3, sh=10)), (PULSE[12], 'robot', 26.45, dict(f=.5, fl=.3)),
    (77.62, 'chase', 40.02, dict(v=1, f=.5)), (79.08, 'chase', 41.60, dict(v=1, f=.6)),
    # everything at once
    (HIT[4], 'chase', 45.30, dict(f=.8, fl=.8, sh=22, z=(1.06, 1.02))), (81.20, 'chase', 46.95, dict(f=.7)), (81.85, 'throne', 72.85, dict(f=.7)), (82.35, 'fight1', 32.40, dict(f=.7)), (82.85, 'throne', 18.50, dict(f=.7, fl=.1)), (83.35, 'fight1', 16.80, dict(f=.7)), (83.85, 'robot', 36.45, dict(f=.7)), (84.35, 'robot', 20.85, dict(f=.7, fl=.12)), (84.85, 'throne', 84.72, dict(v=1, f=.7)),
    (HIT[5], 'sky', 99.90, dict(f=.8, fl=1.0)), (94.20, None, 0, {}), (94.50, 'mall2', 4.35, dict(v=1, f=.9)), (102.45, 'card', 0, {})]
# voices that speak over other pictures: start, scene, from, to
OVER = [(38.75, 'clean', 104.40, 109.60), (52.72, 'fight1', 86.03, 88.13), (59.22, 'fight1', 90.90, 93.85), (74.42, 'robot', 13.22, 14.90)]
POP = {HIT[6]: (0.55, 26), HIT[7]: (0.22, 10)}  # extra flash and shake inside a shot
def spans(): return [(a, (SHOTS[i + 1][0] if i + 1 < len(SHOTS) else END), s, q, o) for i, (a, s, q, o) in enumerate(SHOTS)]
