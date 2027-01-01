// Voices and flesh: every sound is worked out from a throat (vocal folds, breath, the shape of the mouth) or from wet, tearing tissue. Made in small slices while you play, so it never costs a frame.
const SR = 24000, TAU = Math.PI * 2, R = Math.random, rr = (a, b) => a + R() * (b - a), cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
/** a line through points [t, v, t, v ...] with soft corners */
const line = (...p) => t => { if (t <= p[0]) return p[1]; for (let i = 2; i < p.length; i += 2) if (t < p[i]) { const k = (t - p[i - 2]) / (p[i] - p[i - 2]), s = k * k * (3 - 2 * k); return p[i - 1] + (p[i + 1] - p[i - 1]) * s; } return p[p.length - 1]; };
/* mouth shapes: the first four resonances of a grown man */
const M = { a: [760, 1220, 2560, 3500], ae: [690, 1660, 2450, 3400], e: [530, 1840, 2480, 3500], i: [300, 2250, 2950, 3600], o: [500, 880, 2450, 3300], u: [330, 850, 2250, 3200], x: [500, 1500, 2480, 3500], g: [430, 1020, 2100, 3000], m: [260, 1100, 2150, 3000] };
const shape = (...p) => (t, o) => { let i = 2; while (i < p.length && t >= p[i]) i += 2; const A = M[p[i - 1]], B = M[p[Math.min(i + 1, p.length - 1)]], a = p[i - 2], b = p[i] ?? a + 1, k = cl((t - a) / (b - a)), s = k * k * (3 - 2 * k); for (let j = 0; j < 4; j++) o[j] = A[j] + (B[j] - A[j]) * s; };

/** one breath through a throat */
function* throat(s) {
  const n = s.d * SR | 0, o = new Float32Array(n), F = [0, 0, 0, 0], y1 = new Float64Array(5), y2 = new Float64Array(5), ca = new Float64Array(5), cb = new Float64Array(5), cc = new Float64Array(5), tr = s.tract || 1, bw = s.bw || 1;
  let ph = 0, cyc = 0, f0 = 100, am = 1, jit = 1, fl0 = 0, lp = 0, nz = 0, bub = 0, bf = 0, bp = 0, amp = 0, br = 0, ro = 0, w1 = R() * 9, dc = 0, dx = 0, px = 0; const pe = s.edge || 0, oq = s.oq || .62, wet = s.wet || 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR; if (!(i & 31)) {
      s.mouth(t, F); amp = s.amp(t); br = s.br(t); ro = s.rough ? s.rough(t) : 0; const wob = 1 + (s.wob || .012) * (Math.sin(t * 31 + w1) * .5 + Math.sin(t * 13.7 + w1 * 2) * .6 + Math.sin(t * 67 + w1) * .25); f0 = s.f0(t) * wob;
      for (let j = 0; j < 5; j++) { const f = Math.min(10500, (j < 4 ? F[j] : 4400) / tr * (1 + .012 * Math.sin(t * 9 + j * 2 + w1))), b = [80, 110, 170, 260, 420][j] * bw * (1 + br * .9), r = Math.exp(-Math.PI * b / SR); cc[j] = -r * r; cb[j] = 2 * r * Math.cos(TAU * f / SR); ca[j] = 1 - cb[j] - cc[j]; }
      if (wet && R() < wet * 32 / SR * 34) { bub = rr(.4, 1); bf = rr(180, 620) / tr; bp = 0; }
    }
    ph += f0 * jit / SR; if (ph >= 1) { ph -= 1; cyc++; jit = 1 + (R() - .5) * 2 * (s.jit || .01); am = 1 - R() * (s.shim || .06); if (ro > 0) am *= 1 - ro * (cyc & 1 ? .62 : 0) * (cyc % 3 === 2 ? .5 : 1); }
    const tp = oq * .66; let g = ph < tp ? .5 - .5 * Math.cos(Math.PI * ph / tp) : ph < oq ? Math.cos(Math.PI * .5 * (ph - tp) / (oq - tp)) : 0; const gd = (g - fl0) * SR / Math.max(60, f0) * .16 * am; fl0 = g; const w = R() * 2 - 1; nz += (w - nz) * .62; let x = gd * (s.voi === undefined ? 1 : s.voi) * (1 - br * .55) + (w * .55 + nz * .45) * br * (.35 + .65 * g) * .55;
    if (bub > .01) { bp += bf / SR; bf *= 1.00005; x *= 1 - bub * .55; x += Math.sin(TAU * bp) * bub * .34; bub *= .9972; }
    x *= amp; for (let j = 0; j < 5; j++) { const y = ca[j] * x + cb[j] * y1[j] + cc[j] * y2[j]; y2[j] = y1[j]; y1[j] = y; x = y; }
    if (pe) { const v = x - pe * px; px = x; x = v / (1.25 - pe); }
    if (s.drive) x = Math.tanh(x * s.drive); lp += (x - lp) * (s.dark || .8); const v = lp - dx; dx = lp; dc = v + .985 * dc; o[i] = dc; if ((i & 1023) === 1023) yield;
  }
  return o;
}
/** wet tissue: many small snaps of fibres, skin that slides, a soft body behind it */
function* flesh(s) {
  const n = s.d * SR | 0, o = new Float32Array(n), S = []; for (let i = 0; i < 6; i++) S.push({ y1: 0, y2: 0, a: 0, b: 0, c: 0, x: 0 }); const set = (q, f, b) => { const r = Math.exp(-Math.PI * b / SR); q.c = -r * r; q.b = 2 * r * Math.cos(TAU * f / SR); q.a = (1 - r) * Math.sqrt(1 + r * r - 2 * r * Math.cos(2 * TAU * f / SR)); }; let sq = 0, lo = 0, w1 = R() * 9;
  for (let i = 0; i < n; i++) {
    const t = i / SR; if (!(i & 31)) { const m = .5 + .5 * Math.sin(t * s.sl[0] + w1) * Math.sin(t * s.sl[1] + 2); set(S[0], 320 + 1050 * m, 240); set(S[1], 1500 + 1500 * m, 700); sq = s.slime(t) * (.35 + .65 * m * m); lo = s.body(t); if (R() < s.snap(t) * 32 / SR) { const q = S[2 + (R() * 4 | 0)]; set(q, rr(700, s.hi || 3600), rr(200, 700)); q.x = rr(.3, 1); } }
    const w = R() * 2 - 1; let v = 0; for (let j = 0; j < 6; j++) { const q = S[j], x = j < 2 ? w * sq * (j ? .5 : 1) : q.x * w; if (j > 1) q.x *= .985; const y = q.a * x + q.b * q.y1 + q.c * q.y2; q.y2 = q.y1; q.y1 = y; v += y * (j < 2 ? 1 : 1.7); } o[i] = v + (lo ? Math.sin(TAU * 62 * t * (1 - t * .1)) * lo * .16 : 0); if ((i & 1023) === 1023) yield;
  } return o;
}
/** several pieces one after another or on top of each other */
function* both(d, L) { const o = new Float32Array(d * SR | 0); for (const [at, k, g] of L) { const a = yield* g; let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i])); const e = k / (m || 1), j = at * SR | 0; for (let i = 0; i < a.length && i + j < o.length; i++) o[i + j] += a[i] * e; yield; } return o; }

const no = () => 0, one = () => 1, k = v => () => v;
const breath = (d, inn, l = 1, tr = 1, wet = 0) => throat({ d, tract: tr, wet, f0: k(90), voi: .0, br: k(1), bw: 1.7, amp: line(0, 0, d * (inn ? .62 : .22), l, d * .8, l * .55, d, 0), mouth: inn ? shape(0, 'i', d * .5, 'e', d, 'e') : shape(0, 'a', d * .5, 'x', d, 'u') });
const cough = (f, tr, wet) => throat({ d: .36, tract: tr, wet, f0: line(0, f * 1.5, .06, f * 1.25, .3, f * .75), voi: .8, jit: .05, shim: .3, rough: k(.5), br: line(0, 1, .03, .95, .10, .6, .3, .9), bw: 1.5, drive: 1.6, amp: line(0, .2, .008, 1, .05, .8, .11, .5, .20, .32, .36, 0), mouth: shape(0, 'ae', .08, 'a', .36, 'x') });
const squelch = (d, l = 1) => flesh({ d, sl: [rr(16, 26), rr(7, 12)], slime: line(0, 0, d * .15, l, d * .5, l * .5, d, 0), snap: k(26), hi: 2400, body: line(0, 0, .02, 1, d * .5, 0) });
const teeth = d => flesh({ d, sl: [5, 9], slime: no, snap: line(0, 260, d * .5, 90, d, 0), hi: 4600, body: line(0, 0, .01, .7, d, 0) });
const rip = (d, l) => flesh({ d, sl: [rr(12, 20), rr(5, 9)], slime: line(0, 0, .06, .7, d * .55, .9 * l, d * .8, .5, d, 0), snap: line(0, 30, d * .25, 150, d * .62, 520, d * .7, 160, d, 6), hi: 4200, body: line(0, 0, d * .55, 0, d * .62, 1.4, d, 0) });

/* what there is: name, how many, how to make one ('m' man, 'f' woman) */
const zed = (d, lo, hi, V, o = {}) => throat({ d, f0: line(0, lo * rr(.95, 1.1), d * rr(.25, .45), hi, d * rr(.6, .8), rr(lo, hi), d, lo * .82), jit: .085, shim: .45, wob: .05, rough: line(0, .5, d * .4, 1, d, .7), br: line(0, .75, d * .3, .42, d, .9), wet: .55, bw: 1.35, drive: 1.5, dark: .55, amp: line(0, 0, d * .16, .75, d * .4, 1, d * .7, .7, d, 0), mouth: V, ...o });
const MAKE = {
  ow: [3, w => { const f = w ? rr(290, 340) : rr(165, 200), d = rr(.34, .5); return throat({ d, tract: w ? .87 : 1, f0: line(0, f * 1.05, .07, f * 1.35, d, f * .78), jit: .02, shim: .15, rough: line(0, .1, .1, .35, d, .1), br: line(0, .5, .05, .15, d, .5), drive: .42, edge: .55, oq: .5, dark: 1, amp: line(0, 0, .025, 1, d * .5, .75, d, 0), mouth: shape(0, 'a', d * .45, 'a', d, 'u') }); }],
  scream: [4, w => { const f = w ? rr(620, 820) : rr(360, 470), d = rr(1.05, 1.6); return throat({ d, tract: w ? .86 : .98, f0: line(0, f * .55, .10, f * .95, d * .45, f * rr(1.05, 1.18), d * .8, f, d, f * .6), jit: .03, shim: .22, wob: .022, rough: line(0, .1, .15, rr(.3, .8), d * .7, rr(.4, .95), d, .5), br: line(0, .5, .08, .2, d * .8, .28, d, .8), drive: .8, edge: .86, oq: .42, dark: 1, bw: 1.1, amp: line(0, 0, .05, .85, d * .4, 1, d * .85, .8, d, 0), mouth: shape(0, 'x', .12, 'ae', d * .5, 'a', d, 'x') }); }],
  growl: [6, () => { const d = rr(1.1, 1.9); return zed(d, rr(52, 70), rr(78, 112), shape(0, 'g', d * .4, 'o', d * .75, 'x', d, 'g')); }],
  tear: [5, () => rip(rr(.42, .7), 1)],
  groan: [3, w => { const f = w ? rr(170, 205) : rr(92, 118), d = rr(.9, 1.3); return throat({ d, tract: w ? .87 : 1, f0: line(0, f, d * .2, f * 1.14, d, f * .74), jit: .022, shim: .2, rough: k(.35), br: line(0, .6, d * .2, .3, d, .8), dark: .6, amp: line(0, 0, .12, .9, d * .5, .7, d, 0), mouth: shape(0, 'm', d * .25, 'x', d * .7, 'o', d, 'm') }); }],
  moan: [5, () => { const d = rr(1.9, 2.9); return zed(d, rr(66, 82), rr(98, 138), shape(0, 'm', d * .2, 'o', d * .5, 'a', d * .8, 'o', d, 'm'), { br: line(0, .85, d * .3, .5, d, .95), wet: .35, wob: .035 }); }],
  snarl: [4, () => { const d = rr(.5, .8); return zed(d, rr(80, 105), rr(140, 190), shape(0, 'g', d * .3, 'ae', d, 'e'), { drive: 1.4, dark: .9, edge: .45, oq: .5, amp: line(0, 0, .04, 1, d * .5, .9, d, 0), wet: .8 }); }],
  bite: [4, () => both(.62, [[0, .7, teeth(.09)], [.05, .8, squelch(.30)], [.2, 1, rip(.4, .8)]])],
  chew: [4, () => both(1.5, [0, .47, .95].flatMap(t => [[t + rr(0, .05), .55, squelch(rr(.22, .34))], [t + .16, .35, teeth(.05)]]))],
  cough: [4, w => both(1.35, [[0, .22, breath(.2, 1)], [.19, 1, cough(w ? 230 : 140, w ? .87 : 1, .1)], [.52, .85, cough(w ? 215 : 130, w ? .87 : 1, .3)], [.85, .7, cough(w ? 200 : 120, w ? .87 : 1, .5)], [1.12, .16, breath(.2, 1)]])],
  sneeze: [2, w => both(1.3, [[0, .3, breath(.56, 1, 1, w ? .87 : 1)], [.6, 1, throat({ d: .42, tract: w ? .87 : 1, f0: line(0, w ? 340 : 210, .4, w ? 190 : 110), br: line(0, 1, .06, .85, .4, 1), bw: 1.6, drive: 1.8, amp: line(0, .1, .01, 1, .12, .7, .42, 0), mouth: shape(0, 'i', .08, 'i', .42, 'u') })]])],
  vomit: [3, w => both(1.9, [[.38, .7, zed(.55, w ? 130 : 80, w ? 190 : 125, shape(0, 'a', .55, 'o'), { wet: 1.3, tract: w ? .88 : 1 })], [.95, 1, zed(.62, w ? 140 : 88, w ? 210 : 140, shape(0, 'a', .3, 'ae', .62, 'o'), { wet: 1.6, tract: w ? .88 : 1 })], [.92, .6, squelch(.55)], [1.25, .3, squelch(.5)]])],
  pant: [3, w => { const L = []; let t = 0; for (let i = 0; i < 4; i++) { const a = rr(.26, .34), b = rr(.3, .4); L.push([t, .55, breath(a, 1, 1, w ? .87 : 1, .1)], [t + a, .8, breath(b, 0, 1, w ? .87 : 1, .25)]); t += a + b; } return both(t + .1, L); }],
  breath: [2, w => both(1.5, [[0, .5, breath(.5, 1, 1, w ? .87 : 1)], [.62, .7, breath(.8, 0, 1, w ? .87 : 1)]])],
  gasp: [2, w => both(.95, [[0, 1, throat({ d: .75, tract: w ? .87 : 1, f0: line(0, w ? 260 : 170, .6, w ? 420 : 290), voi: .3, br: line(0, .9, .4, .8, .75, 1), jit: .05, bw: 1.5, amp: line(0, 0, .35, 1, .6, .6, .75, 0), mouth: shape(0, 'x', .4, 'e', .75, 'i') })]])],
  rattle: [3, w => zed(2.4, 34, 46, shape(0, 'x', 1.2, 'g', 2.4, 'u'), { tract: w ? .9 : 1, br: line(0, 1, 1, .8, 2.4, 1), wet: 1.7, drive: 0, amp: line(0, 0, .5, .8, 1.4, .6, 2.4, 0) })],
  gurgle: [3, w => throat({ d: 1.1, tract: w ? .88 : 1, f0: line(0, w ? 200 : 115, 1.1, w ? 150 : 80), jit: .06, shim: .5, br: k(.8), wet: 3.2, bw: 1.6, dark: .4, amp: line(0, 0, .1, 1, .7, .7, 1.1, 0), mouth: shape(0, 'o', .5, 'x', 1.1, 'u') })],
  laugh: [3, w => { const f = w ? rr(250, 310) : rr(135, 175), L = [], n = 4 + (R() * 3 | 0); for (let i = 0; i < n; i++) { const p = f * (1.25 - i * .07) * rr(.96, 1.05); L.push([i * .185, 1 - i * .11, throat({ d: .17, tract: w ? .87 : 1, f0: line(0, p * .92, .05, p, .17, p * .84), br: line(0, 1, .035, .35, .11, .3, .17, 1), amp: line(0, .15, .05, 1, .10, .7, .17, 0), mouth: shape(0, 'x', .05, 'a', .17, 'x') })]); } return both(n * .185 + .1, L); }],
  talk: [6, w => { /* words nobody can make out, with the ups and downs of a real sentence */ const f = w ? rr(185, 220) : rr(100, 128), V = ['a', 'ae', 'e', 'i', 'o', 'u', 'x'], n = 3 + (R() * 5 | 0), up = R() < .3, m = [], A = [0, 0], B = [0, .7], P = [0, f * rr(1.1, 1.3)]; let t = .02; for (let i = 0; i < n; i++) { const d = rr(.10, .2) * (i === n - 1 ? 1.5 : 1), c = R(), e = rr(.6, 1); m.push(t, c < .35 ? 'm' : 'x', t + d * .35, V[R() * 7 | 0], t + d * .85, V[R() * 7 | 0]); A.push(t, c < .5 ? .28 : .05, t + d * .3, e, t + d * .8, e * .8); B.push(t, c > .5 ? .95 : .2, t + d * .22, .1, t + d * .9, .14); P.push(t + d * .4, f * (1.22 - .4 * i / n) * rr(.92, 1.12) * (up && i === n - 1 ? 1.35 : 1)); t += d + (R() < .12 ? .12 : .015); } A.push(t + .08, 0); B.push(t + .08, .8); return throat({ d: t + .12, tract: w ? .87 : 1, f0: line(...P), jit: .012, shim: .08, br: line(...B), amp: line(...A), mouth: shape(...m, t + .1, 'm') }); }],
  roar: [4, () => { const d = rr(1.5, 2.1); return zed(d, rr(46, 58), rr(88, 120), shape(0, 'g', d * .25, 'a', d * .65, 'a', d, 'o'), { tract: 1.5, drive: 1.1, dark: .85, edge: .4, oq: .48, wet: .3, amp: line(0, 0, .10, .85, d * .35, 1, d * .75, .8, d, 0) }); }],
  alien: [3, () => { const d = rr(.7, 1.2), f = rr(420, 640); return throat({ d, tract: .55, f0: t => f * (1 + .35 * Math.sin(t * 24) + .2 * Math.sin(t * 57)), jit: .02, rough: line(0, .2, d * .5, .9, d, .2), br: k(.3), drive: .45, edge: .7, dark: 1, amp: line(0, 0, .05, 1, d * .7, .7, d, 0), mouth: shape(0, 'u', d * .3, 'i', d * .6, 'e', d, 'u') }); }],
};
const SEX = /^(ow|scream|groan|cough|sneeze|vomit|pant|breath|gasp|rattle|gurgle|laugh|talk)$/;
/** how loud each one is, and how much of a street gives it back */
/** which volume each sound belongs to */
const CH = { ow: 'p', scream: 's', growl: 'z', tear: 'e', groan: 'p', moan: 'z', snarl: 'z', bite: 'e', chew: 'e', cough: 'p', sneeze: 'p', vomit: 'p', pant: 'b', breath: 'b', gasp: 'p', rattle: 'z', gurgle: 'e', laugh: 'p', talk: 'p', roar: 'c', alien: 'c' };
const LOUD = { ow: .5, scream: .85, growl: .62, tear: .6, groan: .42, moan: .5, snarl: .75, bite: .7, chew: .34, cough: .55, sneeze: .6, vomit: .6, pant: .24, breath: .16, gasp: .42, rattle: .38, gurgle: .5, laugh: .42, talk: .34, roar: 1, alien: .5 }, ECHO = { scream: .5, roar: .6, snarl: .2, moan: .25, growl: .12, laugh: .15, ow: .2 };

export class Throat {
  constructor(A) { this.A = A; this.B = {}; this.q = []; this.live = 0; const L = Object.entries(MAKE), few = (navigator.deviceMemory || 4) < 4 ? .6 : 1; for (let i = 0; i < 6; i++) for (const [n, [c]] of L) if (i < Math.max(1, c * few)) for (const x of SEX.test(n) ? 'mf' : 'm') this.q.push([n, x]); }
  /** a little more is ready every frame */
  step(ms) {
    if (!this.q.length || !this.A.c) return false; const t = performance.now(); this.g ||= this.make(...this.q[0]); do { if (this.g.next().done) { this.g = null; this.q.shift(); return true; } } while (performance.now() - t < ms); return true;
  }
  *make(n, x) {
    const g = MAKE[n][1](x === 'f'); let r; while (!(r = g.next()).done) yield; const a = r.value; let m = 0, e = 0; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > m) m = v; e += v * v; if (!(i + 1 & 4095)) yield; } const s = Math.min(.95 / (m || 1), .2 / (Math.sqrt(e / a.length) || 1)), z = a.length - 1; for (let i = 0; i < a.length; i++) { a[i] = Math.tanh(a[i] * s) * Math.min(1, (z - i) / 400, i / 60); if (!(i + 1 & 2047)) yield; } yield; const b = this.A.c.createBuffer(1, a.length, SR); b.copyToChannel(a, 0); (this.B[n + x] ||= []).push(b);
  }
  /** false: not ready yet, or too far away to be worth it */
  play(n, sex, p, g = 1, rate = 1, delay = 0) {
    const L = this.B[n + (SEX.test(n) && sex === 'f' ? 'f' : 'm')], A = this.A; if (!L) return false; const M = A.mix; if (M) g *= M[CH[n]] ?? 1; const [k, pan] = A.at(p), v = g * k * (LOUD[n] || .5); if (v < .006 || this.live > 24 || this.live > 14 && v < .12) return true; const c = A.c, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = L[R() * L.length | 0]; s.playbackRate.value = rate * rr(.94, 1.06); f.type = 'lowpass'; f.Q.value = .3; f.frequency.value = Math.min(11000, 1400 + 11000 * k); a.gain.value = v; s.connect(f); f.connect(a); let o = a; if (c.createStereoPanner) { o = c.createStereoPanner(); o.pan.value = pan; a.connect(o); } o.connect(A.out);
    if (ECHO[n] && v > .04) { const e = c.createGain(); e.gain.value = ECHO[n] * (A.G.rooms?.I ? .5 : 1) * (M?.o ?? 1); a.connect(e); e.connect(this.echo()); } this.live++; s.onended = () => this.live--; s.start(t); return true;
  }
  /** houses give a loud voice back twice, softer and duller */
  echo() { if (this.e) return this.e; const c = this.A.c, i = this.e = c.createGain(), l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 1500; i.connect(l); for (const [d, g] of [[.13, .30], [.24, .20], [.41, .11]]) { const y = c.createDelay(1), a = c.createGain(); y.delayTime.value = d; a.gain.value = g; l.connect(y); y.connect(a); a.connect(this.A.out); } return i; }
}
export { MAKE, SEX, SR };
