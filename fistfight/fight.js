'use strict';
/* The choreography. R = red headband (starts left), B = blue scarf (starts right). */
const { POSE, Fighter, Warp } = require('./engine');
const R = new Fighter('R', '#e5202b', -330, 1), B = new Fighter('B', '#1f6bff', 330, -1);
R.opp = B; B.opp = R;
const W = new Warp(), ev = [], shots = [];
const fx = (t, type, o = {}) => ev.push({ t, type, p: 1, ...o });
const shot = (t, o) => shots.push({ t, mode: 'both', z: 1, roll: 0, off: [0, 0], k: 7, ...o });
const STOP = p => p >= 4 ? .55 : p >= 3 ? .24 : p >= 2.5 ? .15 : p >= 2 ? .1 : p >= 1.5 ? .065 : .04;
const G = POSE.guard, other = h => h === 'hf' ? 'hb' : 'hf';
const impact = (t, p, o) => { fx(t, 'hit', { p, ...o }); W.stop(t, o.stop ?? STOP(p)); };

/* a punch: wind up, strike on the other fighter, follow through. kind: head | gut | upper | over */
function punch(t, A, D, o = {}) {
  const { hand = 'hb', kind = 'head', p = 1, wind = .15, gap, rec = .2, miss, dx } = o, d = A.cur.dir;
  const tb = D.body(t), cx = dx !== undefined ? dx : (kind === 'gut' ? tb.gut[0] : tb.head[0]) - d * (gap ?? { gut: 84, upper: 62, head: 96, over: 88 }[kind]), part = kind === 'gut' ? 'gut' : 'head', oh = other(hand);
  const back = { head: [-20, 4], gut: [-26, 26], upper: [-14, 44], over: [-22, -36] }[kind];
  const t0 = Math.max(A.tp, t - wind), x0 = A.cur.x + (cx - A.cur.x) * .35;
  A.k(t0 + (t - t0) * .6, { x: x0, h: kind === 'upper' || kind === 'gut' ? 60 : 74, lean: kind === 'upper' ? .5 : -.06, head: .1, rot: 0, [hand]: back, [oh]: [30, -8], ff: [24, 0], fb: [-30, 0] }, 'inOut');
  const tg = miss ? [70, miss === 'high' ? -14 : 0] : { m: 't', part, ox: kind === 'gut' ? -6 : -14, oy: kind === 'upper' ? 15 : 2 };
  A.k(t, { x: cx, h: kind === 'upper' ? 84 : 70, lean: kind === 'upper' ? .12 : .42, head: -.2, [hand]: tg, [oh]: [-8, 16], ff: [40, 0], fb: [-40, 0] }, 'in2');
  A.k(t + .06, { lean: kind === 'upper' ? -.12 : .5, h: kind === 'upper' ? 92 : 68, [hand]: kind === 'upper' ? [34, -62] : kind === 'gut' ? [66, 22] : [74, 2] }, 'out');
  if (rec) A.k(t + .06 + rec, { ...G, hf: G.hf, hb: G.hb }, 'inOut');
  fx(t - .05, 'whoosh', { p, who: A.name });
}
/* reactions */
function react(t, D, kind, p, o = {}) {
  const d = D.cur.dir, push = o.push ?? 16 * p, rec = o.rec ?? .22;
  D.k(t, {});
  if (kind === 'gut') D.k(t + .05, { lean: .75, curl: .55, head: .5, h: 72, x: D.cur.x - d * push * .6, hf: [18, 40], hb: [4, 40] }, 'out');
  else if (kind === 'upper') D.k(t + .05, { lean: -.45, head: -.95, curl: -.25, h: 90, x: D.cur.x - d * push * .5, hf: [-10, 30], hb: [-26, 26] }, 'out');
  else D.k(t + .05, { lean: -.34 - .05 * p, head: -.75, curl: -.12, x: D.cur.x - d * push * .6, hf: [10, 16], hb: [-14, 20] }, 'out');
  D.k(t + .15, { x: D.cur.x - d * push * .4, fb: [-34, 0], ff: [20, 0] }, 'out2');
  if (rec) D.k(t + .15 + rec, { ...G }, 'inOut');
}
function hit(t, A, D, o = {}) {
  const { kind = 'head', p = 1 } = o; punch(t, A, D, o);
  impact(t, p, { by: A.name, on: D.name, part: kind === 'gut' ? 'gut' : 'head', ang: kind === 'upper' ? -1.35 : kind === 'over' ? .5 : 0, dir: A.cur.dir, stop: o.stop });
  if (!o.noReact) react(t, D, o.react || (kind === 'over' ? 'head' : kind), p, { push: o.push, rec: o.drec });
}
const slip = (t, D, back) => { D.k(t - .1, {}).k(t, back ? { lean: -.5, head: -.2, h: 72 } : { h: 54, lean: .6, head: .1, hf: [24, -14], hb: [14, -6] }, 'out2'); };
const skid = (t0, t1, F, o = {}) => fx(t0, 'skid', { t1, who: F.name, ...o });
const dashTo = (t0, t1, F, x, o = {}) => {
  F.k(t0, {}); F.k(t0 + .05, { h: 58, ...POSE.dash, gh: 1 }, 'out'); F.k(t1, { x, h: o.h ?? 62, ...(o.end || {}) }, o.e || 'in2'); fx(t0 + .02, 'dash', { who: F.name });
  F.k(t1 + .001, { gh: 0 });
};

// ================================================================== 1. the face-off
shot(0, { z: .8, push: .05, off: [0, -20] });
R.k(.9, { lean: .02 }); B.k(.9, { lean: .02 });
fx(.1, 'wind', { p: 1 });
shot(1.5, { mode: 'R', part: 'haF', zoom: 9, cut: 1, push: .12 });
R.k(1.5, { grip: 0, hf: [34, 30] }, 'inOut').k(1.85, {}).k(2.05, { grip: 1, hf: [30, 24] }, 'in'); fx(2.03, 'clench', { who: 'R' });
R.k(2.45, { trem: .5 }).k(2.6, {});
shot(2.6, { mode: 'B', part: 'haF', zoom: 5.5, cut: 1, push: .1, off: [4, -8] });
B.k(2.6, { hf: [34, 8], hb: [-26, 2], lean: .08, grip: 1 }, 'sine').k(2.86, { hb: [-34, -4] }, 'out').k(2.95, { hb: [30, 9] }, 'in'); fx(2.95, 'knock', { who: 'B' });
B.k(3.4, {});
shot(3.4, { z: .95, cut: 1, push: .25 });
R.k(3.41, { trem: 0 }).k(3.75, { ...POSE.low, x: -350 }, 'inOut'); B.k(3.41, {}).k(3.75, { ...POSE.low, x: 350 }, 'inOut');
fx(3.5, 'riser', { t1: 4.32 });
// first clash: fist on fist
const CL = { m: 'p', x: 0, y: -122 };
for (const F of [R, B]) {
  const d = F.cur.dir; F.k(3.85, {}).k(3.9, { ...POSE.dash, h: 58, gh: 1 }, 'out');
  F.k(4.2, { x: -d * 150, h: 66, hb: [-44, 6] }, 'in2'); F.k(4.3, { x: -d * 76, h: 70, lean: .46, head: -.25, hf: [-14, 20], hb: CL, ff: [30, 0], fb: [-54, 0], gh: 0 }, 'in2'); fx(3.87, 'dash', { who: F.name });
}
shot(3.86, { z: 1.05, k: 9 });
impact(4.3, 3.2, { pt: [0, -122], clash: 1, stop: .42 }); fx(4.3, 'crack', { x: 0, p: 1.2 }); fx(4.3, 'dust', { x: 0, p: 3 }); fx(4.3, 'debris', { x: 0, p: 2 });
shot(4.34, { z: 1.5, push: .28, roll: .07, k: 5 });
fx(4.34, 'bolt', { t1: 5.75, pt: [0, -122] });
for (const F of [R, B]) { const d = F.cur.dir; F.k(4.35, { trem: .9 }).k(4.9, { lean: .58, x: -d * (d > 0 ? 88 : 66), hb: { m: 'p', x: -14, y: -124 } }, 'sine').k(5.45, { x: -d * (d > 0 ? 66 : 88), hb: { m: 'p', x: 12, y: -120 } }, 'sine').k(5.75, { trem: 1.5 }); }
impact(5.75, 2.6, { pt: [6, -120], clash: 1 }); fx(5.75, 'dust', { x: 0, p: 3 });
shot(5.76, { z: .95, k: 8 });
for (const F of [R, B]) {
  const d = F.cur.dir; F.k(5.8, { trem: 0, lean: -.3, head: -.3, hf: [-20, -30], hb: [-20, 10], h: 84 }, 'out');
  F.k(5.95, { x: -d * 190, h: 52, lean: .5, head: -.3, hf: [34, 46], hb: [-40, -6], ff: [46, 0], fb: [-46, 0] }, 'out2').k(6.4, { x: -d * 275, ff: [46, 0], fb: [-46, 0], slide: 1 }, 'out'); skid(5.9, 6.35, F); F.k(6.75, {});
}

// ================================================================== 2. trading hands
shot(6.7, { z: 1.12, k: 6 });
R.k(6.9, { ...G, x: -240 }); B.k(6.9, { ...G });
dashTo(6.95, 7.15, R, 150, { end: G });
slip(7.35, B, 1); punch(7.35, R, B, { hand: 'hf', miss: 1, rec: 0, wind: .14 }); B.k(7.47, { lean: -.2 });
slip(7.62, B, 0); punch(7.62, R, B, { hand: 'hb', miss: 'high', rec: 0, wind: .2 }); B.k(7.72, {});
// block
B.k(7.84, { h: 74, lean: -.05, hf: [24, -24], hb: [17, -12], head: .25 }, 'out2');
punch(7.95, R, B, { hand: 'hf', rec: .16 }); fx(7.95, 'block', { on: 'B', p: 1.4 }); W.stop(7.95, .06); B.k(7.95, {}).k(8.08, { x: B.cur.x + 22, lean: -.2, ff: [22, 0], fb: [-32, 0], slide: 1 }, 'out');
// B answers
shot(8.0, { z: 1.3, k: 6, roll: -.04 });
hit(8.3, B, R, { kind: 'gut', p: 1.6, hand: 'hb', rec: 0, drec: 0 });
hit(8.56, B, R, { hand: 'hf', p: 1.6, rec: .12, drec: .1 });
R.k(8.9, { h: 48, lean: .7, head: .1, hf: [20, -10], hb: [-16, 30] }, 'out2'); punch(8.98, B, R, { hand: 'hb', miss: 'high', rec: 0, wind: .2 }); B.k(9.2, {});
R.k(9.04, {});
hit(9.24, R, B, { kind: 'upper', p: 2.2, hand: 'hb', rec: .1, push: 60, drec: .12 });
shot(9.3, { z: 1.25, k: 7, roll: .05 });
hit(9.68, R, B, { hand: 'hf', p: 1.3, rec: 0, drec: 0 });
hit(9.86, R, B, { hand: 'hb', p: 1.3, rec: 0, drec: 0, wind: .12 });
hit(10.02, R, B, { kind: 'gut', hand: 'hf', p: 1.3, rec: 0, drec: 0, wind: .11 });
hit(10.32, R, B, { kind: 'over', hand: 'hb', p: 2.6, rec: .3, noReact: 1, wind: .26 });
B.k(10.32, {}).k(10.38, { lean: -.5, head: -.8, h: 76, hf: [26, -20], hb: [10, -34], x: B.cur.x + 40 }, 'out').k(10.5, { x: B.cur.x + 70, h: 62, lean: .1, fb: [-50, 0], ff: [34, 0], slide: 1 }, 'lin')
  .k(10.95, { x: B.cur.x + 170, h: 52, lean: .52, head: -.3, hf: [30, 50], hb: [-36, -10], ff: [44, 0], fb: [-50, 0], slide: 1 }, 'out'); skid(10.4, 10.9, B);
shot(10.34, { z: 1, k: 6 });

// ================================================================== 3. the vanish, the launch, the slam
B.k(11.35, { lean: .6, h: 50 });
shot(11.0, { z: 1.05, k: 5 });
fx(11.35, 'dash', { who: 'B' });
B.k(11.4, { ...POSE.dash, h: 52, gh: 1 }, 'out').k(11.58, { x: R.cur.x + 90 }, 'in2');
punch(11.62, R, B, { hand: 'hb', miss: 1, dx: R.cur.x + 20, rec: 0, wind: .2 });
const bx = R.cur.x - 84; B.k(11.7, { x: bx, h: 48 }, 'out2').k(11.74, { dir: 1, gh: 0, ...POSE.low }, 'out'); skid(11.66, 11.86, B); fx(11.6, 'zip', {});
R.k(11.85, { lean: .2, h: 76, head: .1 });
W.slow(11.6, 11.84, .35);
B.cur.dir = 1;
hit(12.0, B, R, { hand: 'hb', p: 2.1, noReact: 1, rec: 0 });           // from behind
R.k(12.0, {}).k(12.05, { lean: -.35, head: .6, curl: -.4, x: R.cur.x + 26, hf: [-20, -14], hb: [-34, 6] }, 'out').k(12.2, { x: R.cur.x + 46, ff: [30, 0], fb: [-22, 0], lean: .5, curl: .1 }, 'out2').k(12.36, { ...G, dir: -1, lean: .1, head: 0 }, 'inOut');
shot(12.05, { z: 1.35, k: 8 });
hit(12.5, B, R, { kind: 'gut', hand: 'hf', p: 1.5, rec: 0, drec: 0 });
for (let i = 0; i < 6; i++) hit(12.7 + i * .125, B, R, { hand: i % 2 ? 'hf' : 'hb', kind: i % 3 === 2 ? 'gut' : 'head', p: 1.05, rec: 0, drec: 0, wind: .065, push: 9, stop: .02, react: i % 3 === 2 ? 'gut' : 'head', fast: 1 }), R.tp = 12.7 + i * .125 + .05;
R.tp = 13.48; for (const f in R.tr) { const a = R.tr[f]; while (a.length && a[a.length - 1].t > 13.48) a[a.length - 1].t = 13.48; }
shot(13.35, { z: 1.45, k: 8, roll: -.08 });
W.slow(13.62, 13.78, .3);
hit(13.8, B, R, { kind: 'upper', hand: 'hb', p: 3, rec: 0, noReact: 1, wind: .3 }); fx(13.8, 'dust', { x: R.cur.x, p: 1.5 });
R.k(13.8, {}).k(13.86, { lean: -.5, head: -1, curl: -.4, h: 130, hf: [-20, 30], hb: [-34, 20], ffb: [10, 88], fbb: [-8, 90], bob: 0 }, 'out');
const ax = R.cur.x + 90; R.k(14.45, { x: ax, h: 560, rot: -7.4, curl: -.2, ffb: [30, 74], fbb: [-20, 80] }, 'out2'); fx(13.9, 'flight', { t1: 14.4 });
shot(13.84, { z: 1, k: 7 });
B.k(14.0, { ...G }).k(14.14, { ...POSE.low, h: 42, bob: 0 }); fx(14.16, 'jump', { who: 'B' }); fx(14.16, 'dust', { x: B.cur.x, p: 1.4 });
B.k(14.2, { h: 90, lean: .2, hf: [20, -66], hb: [-10, -50], ffb: [-4, 92], fbb: [-18, 86], gh: 1 }, 'in2').k(14.55, { x: ax - 46, h: 640, lean: -.3, hf: [-16, -62], hb: [-24, -56], ffb: [-26, 64], fbb: [-46, 52] }, 'out2');
W.slow(14.5, 14.74, .22, .06); R.k(14.72, { h: 575, rot: -7.85 }, 'lin'); B.k(14.68, { hf: [-26, -60], hb: [-32, -52], h: 652 }, 'lin').k(14.76, { h: 640, lean: .8, hf: { m: 't', part: 'gut', ox: -4, oy: -14 }, hb: { m: 't', part: 'gut', ox: 2, oy: -14 }, gh: 0 }, 'in2');
impact(14.76, 3, { by: 'B', on: 'R', part: 'gut', ang: 1.5, dir: 1 }); fx(14.7, 'whoosh', { p: 2.5, who: 'B' });
R.k(14.76, {}).k(14.8, { curl: .7, rot: -7.6 }, 'out').k(15.0, { h: 12, x: ax + 30 }, 'lin'); R.jump(15.0, { rot: -1.57, curl: 0 });
impact(15.0, 3.1, { pt: [ax + 30, -8], ground: 1 }); fx(15.0, 'crack', { x: ax + 30, p: 2 }); fx(15.0, 'debris', { x: ax + 30, p: 4 }); fx(15.0, 'dust', { x: ax + 30, p: 4 }); fx(14.8, 'flight', { t1: 15 });
shot(14.78, { z: 1, k: 14 }); shot(15.01, { mode: 'R', part: 'hip', zoom: 2, k: 9, off: [0, -70], roll: .06 });
R.k(15.05, { ...POSE.lie, h: 20 }, 'lin').k(15.22, { h: 54, rot: -1.35, lean: -.3 }, 'out2').k(15.42, { h: 9, rot: -1.57, lean: 0 }, 'in2'); fx(15.42, 'thud', { x: ax + 30 }); fx(15.42, 'dust', { x: ax + 30, p: 1 });
// fist drop from the sky, R rolls out
B.k(15.25, { h: 660, lean: .1, curl: 0, hf: [20, 20], hb: [-20, -58], ffb: [20, 52], fbb: [-24, 60] }, 'sine');
shot(15.45, { z: 1, k: 8 });
fx(15.5, 'fall', { t1: 15.86 });
R.k(15.6, {}).k(15.72, { rot: -2.6, h: 26, curl: .6, hf: [20, 20], hb: [10, 30], ffb: [34, 40], fbb: [26, 48], x: ax + 90 }, 'in2').k(15.95, { rot: -6.283, h: 46, x: ax + 232, curl: .2 }, 'lin');
R.k(15.951, { ...POSE.low, rot: -6.283 }, 'hold'); R.jump(15.96, { rot: 0 });
B.k(15.5, { rot: .2 }).k(15.86, { x: ax - 6, h: 44, rot: 0, lean: .85, head: -.3, hb: { m: 'p', x: ax + 40, y: -4 }, hf: [-40, -20], ff: [30, 0], fb: [-52, 0], gh: 1 }, 'in2'); B.k(15.87, { gh: 0 });
impact(15.86, 3, { pt: [ax + 40, -6], ground: 1, stop: .18 }); fx(15.86, 'crack', { x: ax + 40, p: 2.4 }); fx(15.86, 'debris', { x: ax + 40, p: 5 }); fx(15.86, 'dust', { x: ax + 40, p: 4 });
R.k(16.3, { x: ax + 290, ff: [44, 0], fb: [-46, 0], slide: 1 }, 'out'); skid(15.97, 16.25, R);

// ================================================================== 4. come on then
shot(16.1, { z: 1.1, k: 2.5, push: .06 });
B.k(16.55, { bob: 1 }).k(17.05, { ...POSE.stand, lean: .05, hb: [-8, 60], hf: [10, 60] }, 'inOut');
R.k(16.6, { bob: 1, lean: .62 }).k(17.25, { ...G }, 'inOut');
shot(17.15, { mode: 'B', part: 'haF', zoom: 3.1, cut: 1, off: [-14, -6], push: .06 });
B.k(17.3, { hf: [58, 2], grip: 0, lean: -.02 }, 'inOut').k(17.5, { hf: [50, -12], grip: .9 }, 'out').k(17.64, { hf: [58, 2], grip: 0 }).k(17.82, { hf: [48, -14], grip: 1 }, 'out').k(18.0, {}); fx(17.48, 'flick', {}); fx(17.8, 'flick', {});
shot(18.0, { z: 1, cut: 1 });
R.k(18.05, {}); B.k(18.15, { ...G }, 'out');
// B rushes in and R catches it
fx(18.2, 'riser', { t1: 18.62 });
B.k(18.25, {}).k(18.3, { ...POSE.dash, h: 58, gh: 1 }, 'out').k(18.55, { x: R.cur.x - 190, hb: [-44, 0] }, 'in2');
R.k(18.5, { hf: [30, -6], grip: 0 }, 'out');
B.k(18.64, { x: R.cur.x - 128, h: 70, lean: .44, head: -.2, hb: { m: 'p', x: R.cur.x - 64, y: -130 }, hf: [-10, 18], ff: [34, 0], fb: [-46, 0], gh: 0 }, 'in2');
R.k(18.64, { hf: { m: 'p', x: R.cur.x - 54, y: -130 }, lean: .12, h: 74, grip: .5 }, 'in2'); const rx = R.cur.x;
impact(18.64, 2.5, { pt: [rx - 59, -130], clash: 1, stop: .26, palm: 1 }); fx(18.64, 'dust', { x: rx + 30, p: 3 }); fx(18.64, 'crack', { x: rx + 20, p: .8 });
shot(18.66, { z: 1.45, k: 6, push: .2, roll: -.06 });
B.k(18.7, { trem: .8 }); R.k(18.7, { x: rx + 10, slide: 1 }, 'out');
B.k(19.0, { hf: [-18, 2] }).k(19.14, { hf: { m: 'p', x: rx - 62, y: -112 } }, 'in2'); R.k(19.02, {}).k(19.14, { hb: { m: 'p', x: rx - 53, y: -112 } }, 'out'); impact(19.14, 1.8, { pt: [rx - 57, -112], clash: 1, palm: 1 });
B.k(19.6, { trem: 1.6 }); R.k(19.6, { trem: .4, lean: .3 });
// yank and punish
R.k(19.72, { trem: 0, hf: [4, 20], hb: [-24, 22], lean: -.15, grip: 1, h: 66 }, 'in2'); B.k(19.72, { trem: 0, x: rx - 104, lean: .6, head: .2, hb: [30, 30], hf: [30, 36], ff: [20, 0], fb: [-44, 0] }, 'in2');
shot(19.7, { z: 1.4, k: 9 });
R.cur.dir = -1;
for (let i = 0; i < 4; i++) { hit(19.9 + i * .16, R, B, { hand: i % 2 ? 'hf' : 'hb', kind: 'gut', p: 1.3 + i * .1, rec: 0, drec: 0, wind: .09, push: 14 }); }
W.slow(20.66, 20.9, .3);
// spinning back fist
R.k(20.62, { h: 62, lean: .2, hf: [10, 10], hb: [16, 6] }, 'inOut').k(20.76, { dir: 1, hf: [-30, 8], hb: [20, 20] }, 'inOut').k(20.9, { dir: -1, hb: { m: 't', part: 'head', ox: -12, oy: 2 }, lean: .25, h: 76, ff: [40, 0], fb: [-34, 0] }, 'in2');
R.k(20.97, { hb: [66, -24], lean: .4 }, 'out').k(21.3, { ...G }, 'inOut'); fx(20.84, 'whoosh', { p: 2.5, who: 'R' });
B.k(20.6, { lean: .3, head: .2, curl: .3, h: 70 });
impact(20.9, 2.8, { by: 'R', on: 'B', part: 'head', dir: -1, ang: -.25 });
B.k(20.9, {}).k(20.95, { lean: -.5, head: -1, h: 110, curl: -.3, hf: [-10, 20], hb: [-30, 0], ffb: [14, 86], fbb: [-10, 88], bob: 0 }, 'out');
B.k(21.25, { h: 190, x: B.cur.x - 200, rot: -3.6, curl: .4, ffb: [26, 50], fbb: [14, 56] }, 'out2').k(21.5, { h: 54, x: B.cur.x - 130, rot: -6.283 }, 'in2'); fx(20.95, 'flight', { t1: 21.45 });
B.k(21.501, { ...POSE.low, rot: -6.283, h: 46 }, 'hold'); B.jump(21.51, { rot: 0 }); fx(21.5, 'land', { who: 'B' }); fx(21.5, 'dust', { x: B.cur.x, p: 1.6 });
B.k(21.9, { x: B.cur.x - 90, bob: 1, h: 52, ff: [44, 0], fb: [-46, 0], slide: 1 }, 'out'); skid(21.52, 21.9, B);
shot(20.95, { z: 1.05, k: 6 });

// ================================================================== 5. too fast to see
const mx = (R.cur.x + B.cur.x) / 2; shot(21.95, { mode: 'pt', pt: [mx, -150], zoom: 1.15, k: 3 });
R.k(22.3, { ...POSE.low }); B.k(22.3, {}); fx(22.05, 'riser', { t1: 22.72 });
const pts = [[0, -230], [-250, -400], [230, -520], [-120, -660], [300, -360], [-300, -240], [140, -460], [-190, -560], [210, -260], [0, -450]], gaps = [.4, .3, .27, .25, .22, .2, .18, .17, .16, .26];
let tt = 22.38; for (const F of [R, B]) F.k(tt, { bob: 0 });
pts.forEach((q, i) => {
  const t0 = tt, t1 = (tt += gaps[i]), last = i === pts.length - 1, px = mx + q[0], py = q[1];
  [[R, i % 2 ? 1 : -1], [B, i % 2 ? -1 : 1]].forEach(([F, side]) => {
    const dir = -side, tilt = side * 0;
    F.k(t0 + (t1 - t0) * .3, { ...POSE.dash, x: F.cur.x + side * 60 + (px - F.cur.x) * .15, h: F.cur.h + (-py - 60 - F.cur.h) * .25 + 20, rot: .1, hb: [-44, 0], gh: 1, dir }, 'out2');
    F.k(t1, { x: px + side * 82, h: -py - 52, rot: 0, lean: .5, head: -.2, [i % 2 ? 'hf' : 'hb']: { m: 'p', x: px, y: py }, [i % 2 ? 'hb' : 'hf']: [-20, 20], ffb: [-20, 84], fbb: [-54, 66] }, 'in2');
  });
  fx(t0 + .03, 'zip', { i }); impact(t1, last ? 3.1 : 1.7, { pt: [px, py], clash: 1, air: 1, stop: last ? .45 : .05 });
  if (i > 0) shot(t0 + .02, { mode: 'pt', pt: [px * .9 + mx * .1, py * .95 - 5], zoom: 1.55 + .25 * (i % 3), roll: (i % 2 ? .09 : -.09), k: 16 });
});
shot(tt - .1, { mode: 'pt', pt: [mx, -445], zoom: 2.3, k: 12 }); shot(tt + .05, { z: .95, k: 6 });
// both dropped out of the air
[[R, 1], [B, -1]].forEach(([F, s]) => {
  const side = Math.sign(F.cur.x - mx); F.k(tt + .06, { lean: -.5, head: -.5, hf: [10, -40], hb: [-30, -30], curl: -.2, gh: 0, dir: -side }, 'out');
  F.k(tt + .3, { x: mx + side * 170, h: 420, rot: -2.6, ffb: [30, 60], fbb: [10, 66], curl: .4 }, 'out2').k(tt + .72, { x: mx + side * 260, h: 46, rot: -6.283 }, 'in2').k(tt + .721, { ...POSE.low, h: 44, rot: -6.283 }, 'hold'); F.jump(tt + .73, { rot: 0 });
  fx(tt + .72, 'land', { who: F.name }); fx(tt + .72, 'dust', { x: F.cur.x, p: 2 }); F.k(tt + 1.05, { x: mx + side * 310, bob: 1, ff: [44, 0], fb: [-46, 0], slide: 1 }, 'out'); skid(tt + .73, tt + 1.05, F);
});
fx(tt + .3, 'fall', { t1: tt + .72 });
let T = tt + 1.35;                                                                          // 26.1-ish

// ================================================================== 5b. cross counter: both land at once, then toe to toe
const X0 = T; shot(T - .25, { z: 1.05, k: 5 }); fx(T - .1, 'riser', { t1: T + .62 });
for (const F of [R, B]) {
  const d = F.cur.dir; F.k(T, {}).k(T + .06, { ...POSE.dash, h: 58, gh: 1 }, 'out').k(T + .34, { x: mx - d * 150, h: 64, lean: .2, hb: [-46, -6], hf: [20, 6], ff: [40, 0], fb: [-44, 0] }, 'in2'); fx(T + .02, 'dash', { who: F.name });
  F.k(T + .6, { x: mx - d * 72, h: 70, lean: .36, head: -.1, hb: { m: 't', part: 'head', ox: -12, oy: F === R ? -5 : 7 }, hf: [-10, 20], gh: 0 }, 'in2');
}
W.slow(T + .36, T + .6, .2, .05); fx(T + .38, 'slowpass', {}); fx(T + .5, 'suck', {});
shot(T + .3, { z: 1.5, k: 8, roll: .05 });
T += .6; impact(T, 3, { by: 'R', on: 'B', part: 'head', dir: R.cur.dir, ang: -.1, stop: .42 }); impact(T, 2.2, { by: 'B', on: 'R', part: 'head', dir: B.cur.dir, ang: -.1, stop: 0 }); fx(T, 'dust', { x: mx, p: 3 });
shot(T + .03, { z: 1.2, k: 7 });
for (const F of [R, B]) { const d = F.cur.dir; F.k(T + .07, { lean: -.5, head: -.9, curl: -.2, x: F.cur.x - d * 26, hf: [10, 10], hb: [-20, 14] }, 'out').k(T + .3, { x: F.cur.x - d * 30, lean: -.3, ff: [30, 0], fb: [-36, 0] }, 'out2').k(T + .55, { ...G, lean: .2 }, 'inOut'); }
T += .95; shot(T - .2, { z: 1.4, k: 4, push: .1 });
[[R, B, 'hb', 'head', 1.7], [B, R, 'hb', 'head', 1.8], [R, B, 'hf', 'gut', 1.9], [B, R, 'hf', 'over', 2], [R, B, 'hb', 'upper', 2.1], [B, R, 'hb', 'head', 2.3]].forEach(([A, D, hand, kind, p], i) => {
  hit(T + i * .37, A, D, { hand, kind, p, rec: .1, drec: .1, wind: .2, push: 15 }); shot(T + i * .37 + .02, { z: 1.4 + i * .05, k: 7, roll: (i % 2 ? .07 : -.07) });
});
T += 6 * .37 + .12; W.slow(T - .02, T + .3, .3, .05); fx(T, 'suck', {});
const xm = (R.cur.x + B.cur.x) / 2;
for (const F of [R, B]) { const d = F.cur.dir; F.k(T, {}).k(T + .16, { ...G, hb: [-46, -4], h: 60, lean: -.05 }, 'out').k(T + .32, { x: xm - d * 78, h: 70, lean: .46, head: -.25, hf: [-14, 20], hb: { m: 'p', x: xm, y: -124 }, ff: [34, 0], fb: [-50, 0] }, 'in2'); }
T += .32; impact(T, 3, { pt: [xm, -124], clash: 1, stop: .3 }); fx(T, 'crack', { x: xm, p: 1.6 }); fx(T, 'debris', { x: xm, p: 3 }); fx(T, 'dust', { x: xm, p: 4 });
shot(T + .03, { z: .95, k: 7 });
for (const F of [R, B]) { const d = F.cur.dir; F.k(T + .05, { lean: -.3, head: -.3, hf: [-20, -30], hb: [-20, 10], h: 84 }, 'out').k(T + .2, { x: xm - d * 200, ...POSE.low, slide: 1 }, 'out2').k(T + .6, { x: xm - d * 300, ff: [46, 0], fb: [-46, 0], slide: 1 }, 'out'); skid(T + .15, T + .55, F); }
T += 1.0;

// ================================================================== 6. the storm of fists
shot(T - .25, { z: 1.1, k: 5 });
const lf = R.cur.x < B.cur.x ? R : B, rt = lf === R ? B : R;
for (const F of [lf, rt]) { const s = F === lf ? -1 : 1; F.k(T, {}); F.k(T + .05, { ...POSE.dash, h: 58, gh: 1 }, 'out').k(T + .3, { x: xm + s * 78, ...G, h: 72, lean: .3, gh: 0 }, 'in2'); fx(T, 'dash', { who: F.name }); }
T += .34; const F0 = T, F1 = T + 3.1; fx(F0, 'storm', { t1: F1 });
shot(T, { z: 1.25, k: 4, push: .22 }); shot(T + 1.5, { z: 1.7, k: 2.5, push: .2, roll: .05 });
let n = 0; for (let t = F0 + .07; t < F1 - .02; t += .078, n++) {
  const hy = [-20, 4, -34, 18, -8][n % 5];
  for (const F of [R, B]) F.k(t, { [n % 2 ? 'hf' : 'hb']: [70, hy], [n % 2 ? 'hb' : 'hf']: [6, 6], lean: .3 + .06 * (n % 2), flur: 1, trem: .4 }, 'in2');
  const big = n % 9 === 8; fx(t, 'tick', { pt: [xm + (n % 3 - 1) * 9, -128 + hy], p: big ? 1.5 : .8, i: n }); if (big) W.stop(t, .05);
}
// B breaks through
for (const F of [R, B]) F.k(F1, { flur: 0, trem: 0 });
const bd = B.cur.x < R.cur.x ? 1 : -1; W.slow(F1 + .1, F1 + .36, .22, .05);
B.k(F1 + .16, { hb: [-30, -6], hf: [34, -4], lean: -.12 }, 'out'); R.k(F1 + .16, { hb: [70, -26], hf: [-10, 10], lean: .42 }, 'out');
B.k(F1 + .24, { h: 58, lean: .35, head: .2 }, 'inOut');
T = F1 + .36; B.k(T, { hb: { m: 't', part: 'head', ox: -14, oy: 4 }, lean: .5, h: 72, x: B.cur.x + bd * 14, ff: [44, 0] }, 'in2').k(T + .07, { hb: [76, -14], lean: .58 }, 'out');
impact(T, 3.3, { by: 'B', on: 'R', part: 'head', dir: bd, ang: -.1, stop: .4 }); fx(T - .05, 'whoosh', { p: 3, who: 'B' });
shot(T + .02, { z: 1, k: 9 });
R.k(T, {}).k(T + .05, { lean: -.6, head: -1.1, curl: -.3, h: 96, hf: [26, -20], hb: [14, -34], ffb: [26, 82], fbb: [14, 86], bob: 0 }, 'out').k(T + .32, { x: R.cur.x + bd * 300, h: 84, rot: -.7 }, 'lin').k(T + .46, { x: R.cur.x + bd * 110, h: 16, rot: -1.5 }, 'in2');
fx(T + .46, 'thud', { x: R.cur.x }); fx(T + .46, 'dust', { x: R.cur.x, p: 2 });
R.k(T + .6, { x: R.cur.x + bd * 70, h: 40, rot: -3.1, curl: .5, ffb: [34, 42], fbb: [26, 50] }, 'lin').k(T + .8, { x: R.cur.x + bd * 80, h: 40, rot: -6.283 }, 'lin').k(T + .801, { ...POSE.low, h: 40, rot: -6.283 }, 'hold'); R.jump(T + .81, { rot: 0 });
R.k(T + 1.25, { x: R.cur.x + bd * 90, h: 34, lean: .75, head: .35, hf: [22, 56], hb: [-14, 36], ff: [38, 0], fb: [-40, 0], slide: 1 }, 'out'); skid(T + .8, T + 1.25, R);
B.k(T + .5, { ...G }, 'inOut').k(T + 1.1, { ...POSE.stand }, 'inOut');
T += 1.3;

// ================================================================== 7. one last punch
fx(T, 'quiet', { t1: T + 1.5 });
shot(T - .1, { mode: 'R', part: 'chest', zoom: 2.6, k: 3, push: .1, off: [bd * -10, 0] });
R.k(T + .3, { bob: 2 }).k(T + 1.0, { lean: .85, head: .5 }, 'sine');
fx(T + .35, 'beat', {}); fx(T + .85, 'beat', {});
shot(T + 1.15, { mode: 'R', part: 'haB', zoom: 8, cut: 1, push: .1 });
R.k(T + 1.15, { grip: 0, hb: [-6, 34] }).k(T + 1.3, {}).k(T + 1.5, { grip: 1, trem: .8, aura: .35 }, 'in2'); fx(T + 1.47, 'clench', { who: 'R' }); fx(T + 1.5, 'charge', { t1: T + 4.05, who: 'R' });
shot(T + 1.95, { mode: 'R', part: 'hip', zoom: 2.1, cut: 1, push: .12, off: [0, -46] });
R.k(T + 1.96, {}).k(T + 2.3, { aura: 1, head: -.3 }, 'in2').k(T + 2.75, { ...G, hb: [-28, 22], hf: [30, 6], h: 66, lean: .25, trem: .6 }, 'inOut'); fx(T + 2.3, 'burst', { who: 'R' }); fx(T + 2.3, 'rise', { who: 'R', t1: T + 4.2 });
shot(T + 3.0, { mode: 'B', part: 'hip', zoom: 2.1, cut: 1, push: .12, off: [0, -46] });
B.k(T + 2.9, {}).k(T + 3.25, { ...G, hb: [-28, 10], h: 64, lean: .28, trem: .6, aura: 1 }, 'in2'); fx(T + 3.2, 'burst', { who: 'B' }); fx(T + 3.2, 'rise', { who: 'B', t1: T + 4.2 });
shot(T + 3.75, { z: .92, cut: 1, push: .1 });
fx(T + 3.7, 'riser', { t1: T + 4.72 });
T += 4.15; const mid = (R.cur.x + B.cur.x) / 2;
for (const F of [R, B]) F.k(T, { trem: 0 }).k(T + .06, { ...POSE.dash, hb: [-50, 6], h: 56, gh: 1 }, 'out'); fx(T, 'dash', { who: 'R', p: 2 }); fx(T, 'dash', { who: 'B', p: 2 }); fx(T, 'dust', { x: R.cur.x, p: 3 }); fx(T, 'dust', { x: B.cur.x, p: 3 });
const rd = -bd;
B.k(T + .46, { x: mid - bd * 70, h: 66 }, 'in2'); R.k(T + .46, { x: mid - rd * 70, h: 60 }, 'in2');
shot(T + .3, { z: 1.45, k: 7, push: .1, roll: .08 * rd });
// B swings, R goes under it, in slow motion
W.slow(T + .46, T + .98, .15, .05); fx(T + .46, 'slowin', {});
B.k(T + .6, { x: mid - bd * 44, lean: .5, h: 74, hb: [72, -6], hf: [-16, 18], ff: [42, 0], fb: [-44, 0], gh: 0 }, 'inOut'); fx(T + .5, 'slowpass', {});
R.k(T + .6, { x: mid - rd * 34, h: 40, lean: .78, head: .2, hf: [26, 10], hb: [-30, 30], ff: [34, 0], fb: [-50, 0], gh: 0 }, 'out2').k(T + .8, { h: 42, hb: [-26, 40], lean: .66 }, 'sine');
B.k(T + .84, { lean: .62, hb: [70, 4] }, 'sine');
const HT = T + .98; fx(HT - .1, 'suck', {});
R.k(HT, { h: 88, lean: .1, head: -.3, x: mid - rd * 30, hb: { m: 't', part: 'head', ox: -8, oy: 17 }, hf: [-20, 26], ff: [26, 0], fb: [-34, 0] }, 'in2'); B.k(HT, { lean: .4 });
shot(HT - .06, { z: 1.9, k: 14, roll: -.1 * rd });
impact(HT, 4, { by: 'R', on: 'B', part: 'head', dir: rd, ang: -1.1, stop: .75 }); fx(HT, 'crack', { x: mid, p: 2.6 }); fx(HT, 'debris', { x: mid, p: 6 }); fx(HT, 'dust', { x: mid, p: 5 });
W.slow(HT + .005, HT + .2, .3, .03);
shot(HT + .05, { z: 1, k: 6 });
R.k(HT + .06, { hb: [26, -70], lean: -.2, h: 100, ffb: [6, 92], fbb: [-16, 86] }, 'out').k(HT + .3, { h: 128 }, 'out2').k(HT + .55, { h: 84, ff: [26, 0], fb: [-34, 0] }, 'in2');
B.k(HT + .05, { lean: -.5, head: -1.2, curl: -.5, h: 130, hf: [-24, 20], hb: [-34, 10], ffb: [12, 90], fbb: [-8, 92], bob: 0, trem: 0 }, 'out').k(HT + .2, { aura: 0 });
B.k(HT + .75, { x: B.cur.x + rd * 420, h: 400, rot: -8, curl: -.2 }, 'out2').k(HT + 1.35, { x: B.cur.x + rd * 300, h: 14, rot: -14.137, ffb: [4, 90], fbb: [20, 74] }, 'in2'); fx(HT + .2, 'flight', { t1: HT + 1.3 });
const lx = B.cur.x; impact(HT + 1.35, 2.5, { pt: [lx, -6], ground: 1, stop: .08 }); fx(HT + 1.35, 'dust', { x: lx, p: 3 }); fx(HT + 1.35, 'debris', { x: lx, p: 2 }); fx(HT + 1.35, 'crack', { x: lx, p: 1.3 });
B.jump(HT + 1.35, { rot: -1.57 }); B.k(HT + 1.55, { x: lx + rd * 90, h: 60, rot: -1.3, lean: -.3 }, 'out2').k(HT + 1.78, { ...POSE.lie, x: lx + rd * 160 }, 'in2'); fx(HT + 1.78, 'thud', { x: B.cur.x }); fx(HT + 1.78, 'dust', { x: B.cur.x, p: 1.4 });
B.k(HT + 2.15, { x: B.cur.x + rd * 70 }, 'out'); skid(HT + 1.78, HT + 2.1, B, { lying: 1 });

// ================================================================== 8. respect
T = HT + 2.3; shot(T - .3, { mode: 'R', part: 'hip', zoom: 2, k: 3, off: [0, -46], push: .05 });
R.k(T - .2, { aura: 0, trem: 0 }).k(T + .5, { ...POSE.stand, lean: .14, head: .3, bob: 3 }, 'inOut'); fx(T + .3, 'wind', { p: 1 });
shot(T + 1.0, { z: 1, k: 3 });
const wx = B.cur.x - rd * 142, wn = 8, w0 = R.cur.x; R.k(T + .95, { bob: 1 });
for (let i = 1; i <= wn; i++) { const a = T + .95 + i * .27, x = w0 + (wx - w0) * i / wn, st = (wx - w0) / wn; const f = i % 2 ? 'ff' : 'fb'; R.k(a, { x, h: 90, lean: .1, head: .1, [f]: [Math.abs(st) * .42, 0], hf: i % 2 ? [-20, 56] : [24, 54], hb: i % 2 ? [20, 54] : [-22, 56] }, 'sine'); }
T += .95 + wn * .27; R.k(T + .25, { ...POSE.stand }, 'inOut');
B.k(T - .9, { bob: .6 }).k(T - .2, { h: 11, rot: -.75, lean: .25, head: .2, hb: [-26, 52], hf: [30, 30], ffb: [66, 44], fbb: [46, 50] }, 'inOut');
shot(T - .1, { z: 1.25, k: 2.5, push: .05 });
R.k(T + .8, { hf: [44, 34], lean: .42, h: 84 }, 'inOut');
const bp = { m: 'p', x: R.cur.x + rd * 70, y: -92 }; R.k(T + .95, { hf: bp }); B.k(T + 1.1, {}).k(T + 1.45, { hf: [20, -2], rot: -.55 }, 'inOut').k(T + 1.6, { hf: { m: 'p', x: bp.x + rd * 9, y: -91 } }, 'in2');
shot(T + 1.0, { mode: 'pt', pt: [bp.x, -92], zoom: 3.4, k: 4, push: .04 });
fx(T + 1.6, 'bump', { pt: [bp.x + rd * 5, -92] });
// ... and even the fist bump hits hard
const BT = T + 2.15; impact(BT, 3, { pt: [bp.x + rd * 5, -92], clash: 1, stop: .1 }); fx(BT, 'dust', { x: bp.x, p: 5 }); fx(BT, 'crack', { x: bp.x, p: 2 }); fx(BT, 'debris', { x: bp.x, p: 4 });
shot(BT + .03, { z: .85, k: 7 });
B.k(BT, {}).k(BT + .3, { h: 9, rot: -1.3, lean: 0, head: 0, hf: [34, -20], x: B.cur.x + rd * 60 }, 'out'); R.k(BT, {}).k(BT + .12, { lean: -.3, h: 88, hf: [40, 0], x: R.cur.x - rd * 30, fb: [-34, 0] }, 'out').k(BT + .6, { ...POSE.stand }, 'inOut');
const END = BT + 1.7; fx(BT + .5, 'ending', {});
R.k(END, {}); B.k(END, {});
W.build(END);
for (const F of [R, B]) for (const s of F.steps) fx(s.t, 'step', { x: s.x, p: clampStep(s.d) });
function clampStep(d) { return Math.min(1, d / 120); }
ev.sort((a, b) => a.t - b.t);
for (let i = 0; i < ev.length; i++) { const e = ev[i], f = { R, B }; e.id = i; e.v = W.vOf(e.t); e.v0 = W.vOf(e.t - 6e-4); if (e.t1) e.v1 = W.vOf(e.t1); if (!e.pt && e.on) e.pt = f[e.on].body(e.t)[e.part || 'head']; if (e.type === 'hit' && e.by && e.pt) e.pt = [e.pt[0] - e.dir * 12, e.pt[1]]; if (!e.pt && e.who) e.pt = f[e.who].body(e.t).hip; if (!e.pt && e.x !== undefined) e.pt = [e.x, 0]; if (e.type === 'hit') e.stop = e.v - e.v0; }
shots.sort((a, b) => a.t - b.t); shots.forEach(s => s.v = W.vOf(s.t));
const sections = { face: 0, trade: 6.7, launch: 11, calm: 16.1, catch: 18.2, blitz: 22.0, cross: X0, storm: F0, hurt: F1 + .36, charge: HT - 5.13 + 1.5, run: HT - .98, final: HT, respect: HT + 2.3, bump: BT };
for (const k in sections) sections[k] = W.vOf(sections[k]);
module.exports = { R, B, W, ev, shots, END, DUR: W.dur, sections };
if (require.main === module) { console.log('action', END.toFixed(2), 'video', W.dur.toFixed(2), sections, 'events', ev.length); }
