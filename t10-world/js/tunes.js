// Music made on the spot: drums, bass, chords and a melody in many styles, and a few old songs.
import { V3, clamp, rng } from './util.js';
const M = [0, 4, 7], m = [0, 3, 7], M7 = [0, 4, 7, 11], m7 = [0, 3, 7, 10], D7 = [0, 4, 7, 10], x = 'x', R = s => [...s].map(c => c === 'x' ? 1 : c === 'o' ? .6 : 0);
// b beats a minute, k kick, s snare, c clap, h hat, o open hat, p roots of the four bars, q kind of chord, B bass (steps above the root, . = silent), H when the chords play, l how busy the melody is, w sounds: bass chord lead
const ST = {
  party: { b: 122, k: 'x...x...x...x...', c: '....x.......x...', h: '..x...x...x...x.', p: [0, 0, 3, 5], q: m, B: '0.0.0.7.0.0.3.5.', H: '..x...x...x...x.', l: .3, w: ['sawtooth', 'sawtooth', 'square'] },
  'hip hop': { b: 92, k: 'x.....x..xx.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', p: [0, 0, -4, -2], q: m7, B: '0.....0..3..5...', H: 'x.........x.....', l: .3, w: ['triangle', 'triangle', 'sine'] },
  drill: { b: 142, k: 'x.....x...x...x.', s: '......x.......x.', h: 'x..x..x.x..x.xxx', p: [0, 0, -4, 1], q: m, B: '0.....0.....7.5.', H: 'x...............', l: .45, w: ['sine', 'triangle', 'triangle'], sl: 1 },
  trap: { b: 140, k: 'x......x..x.....', s: '........x.......', h: 'xxx.x.xxx.x.xxxx', p: [0, 0, 3, -2], q: m, B: '0.......0..0....', H: 'x...............', l: .4, w: ['sine', 'triangle', 'sine'], sl: 1 },
  jazz: { b: 128, k: 'x.......x.......', s: '......o.......o.', h: 'x..xx..xx..xx..x', p: [2, 7, 0, -3], q: M7, B: '0...4...7...9...', H: '...x......x.....', l: .55, w: ['triangle', 'sine', 'triangle'], sw: .22 },
  blues: { b: 96, k: 'x.......x.......', s: '....x.......x...', h: 'x..xx..xx..xx..x', p: [0, 5, 0, 7], q: D7, B: '0...4...7...10...', H: 'x.......x.......', l: .5, w: ['triangle', 'sawtooth', 'sawtooth'], sw: .22, bl: 1 },
  salsa: { b: 190, k: 'x...x...x...x...', c: 'x..x..x...x.x...', h: 'x.xxx.xxx.xxx.xx', p: [0, 5, 7, 5], q: m, B: '...0..7....0..7.', H: 'x..x..x.x..x..x.', l: .5, w: ['triangle', 'square', 'sawtooth'] },
  reggaeton: { b: 95, k: 'x...x...x...x...', s: '...x..x....x..x.', h: 'x.x.x.x.x.x.x.x.', p: [0, -4, 3, -2], q: m, B: '0..0..0.0..0..0.', H: 'x.......x.......', l: .4, w: ['triangle', 'triangle', 'square'] },
  bachata: { b: 126, k: 'x.......x.......', c: '....x.......x...', h: 'x.xxx.x.x.xxx.x.', p: [0, 5, 7, 0], q: m, B: '0...7...0...7.5.', H: '..x...x...x...x.', l: .6, w: ['triangle', 'sine', 'triangle'] },
  techno: { b: 132, k: 'x...x...x...x...', h: '..x...x...x...x.', o: '....x.......x...', p: [0, 0, 0, 3], q: m, B: '..0..0.0..0..3.0', H: '...x..x....x..x.', l: .2, w: ['sawtooth', 'square', 'sawtooth'] },
  house: { b: 124, k: 'x...x...x...x...', c: '....x.......x...', o: '..x...x...x...x.', p: [0, 3, -2, 5], q: m7, B: '0..0..3...0..7..', H: '...x..x..x..x...', l: .25, w: ['triangle', 'triangle', 'sine'] },
  lofi: { b: 78, k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', p: [0, 5, -2, 3], q: m7, B: '0.......0...7...', H: 'x.....x.........', l: .35, w: ['sine', 'sine', 'sine'], soft: 1, sw: .14 },
  rock: { b: 128, k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', p: [0, 5, 7, 5], q: [0, 7, 12], B: '0.0.0.0.0.0.0.0.', H: 'x.x.x.x.x.x.x.x.', l: .3, w: ['sawtooth', 'sawtooth', 'sawtooth'], big: 1 },
  metal: { b: 168, k: 'xxxxxxxxxxxxxxxx', s: '....x.......x...', h: 'x...x...x...x...', p: [0, 1, 0, 3], q: [0, 7, 12], B: '0000000000000000', H: 'x..x..x.x..x.xx.', l: .35, w: ['sawtooth', 'sawtooth', 'square'], big: 1 },
  pop: { b: 112, k: 'x...x...x...x...', c: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', p: [0, 7, 9, 5], q: M, B: '0..0..0.0..0..0.', H: 'x..x..x.........', l: .45, w: ['triangle', 'triangle', 'square'], maj: 1 },
  funk: { b: 108, k: 'x..x......x..x..', s: '....x..o.o..x...', h: 'xxxxxxxxxxxxxxxx', p: [0, 0, 5, 0], q: D7, B: '0.0..x0.10.0.7.5', H: '..x..x.x..x..x..', l: .3, w: ['sawtooth', 'square', 'square'] },
  disco: { b: 118, k: 'x...x...x...x...', c: '....x.......x...', o: '..x...x...x...x.', p: [0, -2, -4, -5], q: m, B: '0.0.12.0.0.0.12.', H: '..x...x...x...x.', l: .4, w: ['sawtooth', 'sawtooth', 'triangle'] },
  reggae: { b: 76, k: '........x.......', s: '........x.......', h: 'x.x.x.x.x.x.x.x.', p: [0, 5, 0, 7], q: M, B: '0..0..4...7...4.', H: '....x.......x...', l: .3, w: ['sine', 'square', 'triangle'], maj: 1 },
  country: { b: 116, k: 'x...x...x...x...', s: '..x...x...x...x.', p: [0, 5, 7, 0], q: M, B: '0...7...0...7...', H: '..x...x...x...x.', l: .5, w: ['triangle', 'triangle', 'triangle'], maj: 1 },
  classical: { b: 92, p: [0, 5, 7, 0], q: M, B: '0.......7.......', H: 'x.x.x.x.x.x.x.x.', l: .7, w: ['triangle', 'triangle', 'sine'], maj: 1, arp: 1, soft: 1 },
  piano: { b: 72, p: [0, -3, 5, 7], q: M7, B: '0.......7.......', H: 'x..x..x.x..x..x.', l: .45, w: ['sine', 'sine', 'sine'], maj: 1, arp: 1, soft: 1 },
  gospel: { b: 88, k: 'x.....x.x.......', c: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', p: [0, 5, 9, 7], q: M7, B: '0...4...5...7...', H: 'x...x...x...x...', l: .5, w: ['triangle', 'triangle', 'sine'], maj: 1 },
  '8 bit': { b: 150, k: 'x...x...x...x...', s: '....x.......x...', p: [0, 5, -3, 7], q: M, B: '0.0.7.7.0.0.7.7.', H: 'xxxxxxxxxxxxxxxx', l: .7, w: ['square', 'square', 'square'], maj: 1, arp: 1 },
  epic: { b: 84, k: 'x.....x.x.x.....', s: '........x.......', p: [0, -4, 3, -2], q: m, B: '0...0...0...0...', H: 'x...............', l: .35, w: ['sawtooth', 'sawtooth', 'triangle'], big: 1 },
  sad: { b: 64, p: [0, -4, 3, -2], q: m, B: '0.......7.......', H: 'x..x..x.x..x..x.', l: .4, w: ['sine', 'sine', 'triangle'], arp: 1, soft: 1 },
  scary: { b: 66, k: 'x...............', p: [0, 1, 0, 6], q: [0, 3, 6], B: '0.......1.......', H: 'x.......x.......', l: .3, w: ['sawtooth', 'triangle', 'sine'], chr: 1 },
  chill: { b: 84, k: 'x.......x.......', c: '....x.......x...', h: '..x...x...x...x.', p: [0, 9, 5, 7], q: M7, B: '0.....0...7.....', H: 'x.......x.......', l: .3, w: ['sine', 'triangle', 'sine'], maj: 1, soft: 1 },
};
// old songs everybody knows. note:beats, note names are half steps above C
const SONG = {
  'happy birthday': [120, '7:.75 7:.25 9:1 7:1 12:1 11:2 7:.75 7:.25 9:1 7:1 14:1 12:2 7:.75 7:.25 19:1 16:1 12:1 11:1 9:2 17:.75 17:.25 16:1 12:1 14:1 12:3'],
  'wedding march': [100, '7:1 12:.75 12:.25 12:2 7:1 14:.75 11:.25 12:2 7:1 12:.75 17:.25 17:1 16:.75 14:.25 12:1 11:.75 12:.25 14:3'], 'ode to joy': [120, '16:1 16:1 17:1 19:1 19:1 17:1 16:1 14:1 12:1 12:1 14:1 16:1 16:1.5 14:.5 14:2 16:1 16:1 17:1 19:1 19:1 17:1 16:1 14:1 12:1 12:1 14:1 16:1 14:1.5 12:.5 12:2'],
  'twinkle twinkle': [110, '12:1 12:1 19:1 19:1 21:1 21:1 19:2 17:1 17:1 16:1 16:1 14:1 14:1 12:2 19:1 19:1 17:1 17:1 16:1 16:1 14:2 19:1 19:1 17:1 17:1 16:1 16:1 14:2'], 'auld lang syne': [100, '7:1 12:1.5 12:.5 12:1 16:1 14:1.5 12:.5 14:1 16:1 12:1.5 12:.5 16:1 19:1 21:3 21:1 19:1.5 16:.5 16:1 12:1 14:1.5 12:.5 14:1 16:1 12:1.5 9:.5 9:1 7:1 12:3'],
  'star spangled banner': [96, '7:.75 4:.25 0:1 4:1 7:1 12:2 16:.75 14:.25 12:1 4:1 6:1 7:2 7:.5 7:.5 16:1.5 14:.5 12:1 11:2 9:.75 11:.25 12:1 12:1 7:1 4:1 0:1'], 'fur elise': [150, '28:.5 27:.5 28:.5 27:.5 28:.5 23:.5 26:.5 24:.5 21:1.5 12:.5 16:.5 21:.5 23:1.5 16:.5 20:.5 23:.5 24:1.5 16:.5 28:.5 27:.5 28:.5 27:.5 28:.5 23:.5 26:.5 24:.5 21:2'],
};
// three Christmas songs so old that they belong to everybody: Jingle Bells (James Pierpont, 1857), Deck the Halls (an old Welsh tune) and We Wish You a Merry Christmas (an old English carol), arranged here for bells, strings and sleigh bells.
// b beats a minute, m beats in a bar, u beats before the first bar, n the tune (half steps above C : beats), c the chords, one per bar (or two with a -)
const J1 = '16:1 16:1 16:2 16:1 16:1 16:2 16:1 19:1 12:1.5 14:.5 16:4 17:1 17:1 17:1.5 17:.5 17:1 16:1 16:1 16:.5 16:.5', D1 = '19:1.5 17:.5 16:1 14:1 12:1 14:1 16:1 12:1 14:.5 16:.5 17:.5 14:.5 16:1.5 14:.5 12:1 11:1 12:2', W1 = '7:1 12:1 12:.5 14:.5 12:.5 11:.5 9:1 9:1 9:1 14:1 14:.5 16:.5 14:.5 12:.5 11:1 7:1 7:1 16:1 16:.5 17:.5 16:.5 14:.5 12:1 9:1 7:.5 7:.5 9:1 14:1 11:1 12:2';
const XM = {
  'jingle bells': { b: 196, m: 4, u: 0, n: `7:1 16:1 14:1 12:1 7:3 7:.5 7:.5 7:1 16:1 14:1 12:1 9:4 9:1 17:1 16:1 14:1 11:4 19:1 19:1 17:1 14:1 16:4 7:1 16:1 14:1 12:1 7:4 7:1 16:1 14:1 12:1 9:3 9:1 9:1 17:1 16:1 14:1 19:1 19:1 19:1 19:1 21:1 19:1 17:1 14:1 12:2 19:2 ${J1} 16:1 14:1 14:1 16:1 14:2 19:2 ${J1} 19:1 19:1 17:1 14:1 12:4`, c: 'C C C F F G G C C C C F F G G C-G C C C C F C D G C C C C F C G C' },
  'deck the halls': { b: 168, m: 4, u: 0, n: `${D1} ${D1} 14:1.5 16:.5 17:1 14:1 16:1.5 17:.5 19:1 14:1 16:.5 18:.5 19:1 21:.5 23:.5 24:1 23:1 21:1 19:2 19:1.5 17:.5 16:1 14:1 12:1 14:1 16:1 12:1 21:.5 21:.5 21:.5 21:.5 19:1.5 17:.5 16:1 14:1 12:2`, c: 'C C G-C G-C C C G-C G-C G C-G C-G D-G C C F-C G-C' },
  'we wish you a merry christmas': { b: 158, m: 3, u: 1, n: `${W1} 7:1 12:1 12:1 12:1 11:2 11:1 12:1 11:1 9:1 7:2 14:1 16:1 14:1 12:1 19:1 7:1 7:.5 7:.5 9:1 14:1 11:1 12:2 ${W1}`, c: 'C F D G E A F-G C C G D G C G F-G C C F D G E A F-G C' },
};
const CH = { C: [0, 4, 7], F: [-7, -3, 0], G: [-5, -1, 2], D: [-10, -6, -3], A: [-3, 0, 4], E: [-8, -4, -1] }, XMAS = Object.keys(XM);
/** the whole song as a list of single sounds [beat, instrument, half steps above C4, beats, strength]. twice through: bells first, then strings with bells on top */
function score(S) {
  if (S.l) return S.l; const o = [], n = S.n.split(' ').map(q => q.split(':').map(Number)), c = S.c.split(' ').map(q => q.split('-')), L = c.length * S.m, chord = t => { const b = clamp(Math.floor(t / S.m), 0, c.length - 1), q = c[b]; return CH[q[q.length > 1 && t - b * S.m >= S.m / 2 ? 1 : 0]]; }, IN = S.m * 2;
  for (let i = 0; i < IN; i++) { const q = CH[i < S.m ? 'C' : 'G']; o.push([i, 'j', 0, 1, i % S.m ? .7 : 1], [i, 'b', q[i % 3] + 12, 1, .45]); if (!(i % S.m)) o.push([i, 'B', q[0] - 12, 1.6, .8]); }
  for (const r of [0, 1]) { const T = IN + r * (L + (r ? S.m : 0)); let t = -S.u; for (const [p, d] of n) { const a = T + t; o.push([a, r ? 's' : 'b', p, d, 1]); if (r) o.push([a, 'b', p + 12, d, .38]); if (d >= 1 && t >= 0) { let h = -99; for (const e of chord(t)) for (const k of [0, 12, 24]) if (e + k < p - 2 && e + k > h) h = e + k; if (h > -9) o.push([a, r ? 's' : 'b', h, d, r ? .55 : .36]); } t += d; }
    for (let i = 0; i < L; i++) { const q = chord(i), k = i % S.m; o.push([T + i, 'j', 0, 1, k ? .62 : 1], [T + i + .5, 'j', 0, 1, .34]); if (S.m === 4 ? !(k % 2) : !k) o.push([T + i, 'B', (k ? q[2] - 12 : q[0]) - 12, S.m === 4 ? 1.5 : 2.4, .9]); else for (const e of q) o.push([T + i, 'c', e + 12, .7, 1]); } if (!r) for (let i = 0; i < S.m; i++) o.push([T + L + i, 'j', 0, 1, .8]); }
  const E = IN + 2 * L + S.m; for (const [i, e] of [0, 4, 7, 12, 16].entries()) o.push([E + i * .12, 'b', e + 12, 5, .6]); o.push([E, 'B', -12, 4, 1], [E, 'j', 0, 1, 1], [E + 4, '', 0, 0, 0]); S.gap = S.m; return S.l = o.sort((a, b) => a[0] - b[0]);
}
/** one sound of a Christmas song. t: seconds from now, d: seconds long */
function ring(A, k, p, d, v, t) {
  const q = 261.63 * 2 ** (p / 12); if (k === 'b') { A.tone(q, q, Math.max(.9, d * 1.6), .20 * v, 'sine', null, t, .003); A.tone(q * 2, q * 2, .7, .085 * v, 'sine', null, t, .002); A.tone(q * 5.4, q * 5.4, .11, .030 * v, 'sine', null, t, .001); }
  else if (k === 's') { A.tone(q, q, d * 1.25 + .15, .105 * v, 'triangle', null, t, .05); A.tone(q * 1.004, q * 1.004, d * 1.25 + .15, .070 * v, 'triangle', null, t, .07); } else if (k === 'B') A.tone(q, q, d * 1.1, .24 * v, 'triangle', null, t, .012); else if (k === 'c') A.tone(q, q, d * .9 + .06, .042 * v, 'triangle', null, t, .012);
  else if (k === 'j') { A.noise(A.nb, .075, 8200, 7600, .075 * v, 'bandpass', 3.2, null, t, .002); A.noise(A.nb, .05, 11000, 10400, .05 * v, 'bandpass', 4, null, t + .012, .002); }
}
const f = n => 65.41 * 2 ** (n / 12), bass = s => (s.match(/1[0-2]|./g) || []).map(c => c === '.' || c === 'x' ? null : +c); for (const k in ST) { const s = ST[k]; for (const q of ['k', 's', 'c', 'h', 'o', 'H']) s[q + '_'] = R(s[q] || ''); s.B_ = bass(s.B || ''); }
export const STYLES = Object.keys(ST), SONGS = [...Object.keys(SONG), ...XMAS], CAROLS = XMAS;
/** one sixteenth note of a style. t: seconds from now */
function step(A, S, n, bar, p, v, t) {
  const g = v * (S.soft ? .7 : 1), r = S.p[bar % 4], d = 60 / S.b / 4; if (n % 2 && S.sw) t += d * S.sw * 2; if (S.k_[n]) A.tone(S.big ? 150 : 128, 40, .2, .85 * g * S.k_[n], 'sine', p, t); if (S.s_[n]) { A.noise(A.nb, .15, 2700, 900, .34 * g * S.s_[n], 'bandpass', .8, p, t); A.tone(210, 140, .09, .2 * g * S.s_[n], 'triangle', p, t); } if (S.c_[n]) A.noise(A.nb, .11, 1700, 1300, .36 * g, 'bandpass', 1.3, p, t); if (S.h_[n]) A.noise(A.nb, .035, 9000, 8000, .10 * g, 'highpass', .8, p, t); if (S.o_[n]) A.noise(A.nb, .14, 8500, 7000, .09 * g, 'highpass', .8, p, t);
  const b = S.B_[n]; if (b !== null && b !== undefined) { const q = f(r + b); A.tone(q, S.sl && n > 10 ? q * .75 : q, S.sl ? .55 : .2, (S.w[0] === 'sawtooth' ? .16 : .36) * g, S.w[0], p, t); }
  if (S.H_[n]) { const c = S.q; if (S.arp) { const i = S.H_.slice(0, n).filter(Boolean).length % (c.length + 1); const a = f(24 + r + (i < c.length ? c[i] : 12)); A.tone(a, a, .34, .16 * g, S.w[1], p, t); } else for (const e of c) { const a = f((S.big ? 12 : 24) + r + e); A.tone(a, a, S.big ? .22 : .26, (S.w[1] === 'sawtooth' ? .045 : S.w[1] === 'square' ? .035 : .075) * g, S.w[1], p, t, .01); } }
  const L = S.mel ||= (() => { const q = rng(S.b * 77 + S.p[2] * 13), sc = S.chr ? [0, 1, 3, 6, 7, 8] : S.bl ? [0, 3, 5, 6, 7, 10] : S.maj ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10]; let k = 3; return [...Array(64)].map((_, i) => { if (q() > S.l * (i % 4 === 0 ? 1.5 : i % 2 === 0 ? 1.1 : .5) || i >> 4 === 3 && i % 16 > 9) return null; k = clamp(k + Math.round((q() - .5) * 4), 0, 9); return sc[k % sc.length] + 12 * (k / sc.length | 0); }); })(), e = L[n + (bar % 4) * 16]; if (e !== null && (bar >> 2) % 3 !== 2) { const a = f(36 + e); A.tone(a, a, .24, (S.w[2] === 'sine' ? .13 : S.w[2] === 'triangle' ? .11 : .04) * g, S.w[2], p, t, .008); }
}
export class Tunes {
  constructor(G) { this.G = G; this.now = 'party'; this.on = null; this.k = 1; this.vol = 1; this.st = { n: 0, bar: 0 }; }
  /** music that is everywhere */
  play(k) {
    this.song = null; this.list = null; if (k === 'christmas') k = XMAS[this.xi || 0], this.list = XMAS; if (XM[k]) { if (this.G.xmas?.on) this.list = XMAS; this.xi = XMAS.indexOf(k); this.song = { k, b: XM[k].b, x: score(XM[k]), i: 0, nx: 0 }; this.on = null; return true; } if (SONG[k]) { const [b, s] = SONG[k]; this.song = { k, b, i: 0, l: s.split(' ').map(q => q.split(':').map(Number)), nx: 0 }; this.on = null; return true; } if (!ST[k]) return false; this.on = this.now = k; this.st = { n: 0, bar: 0, nx: 0 }; return true;
  }
  /** the next one of the Christmas songs */
  skip(n = 1) { this.xi = ((this.xi || 0) + n + XMAS.length) % XMAS.length; return this.play('christmas'); }
  stop() { this.on = this.song = this.list = null; }
  get style() { return this.song?.k || this.on; }
  run(q, S, p, v) { const A = this.G.audio, c = A.c.currentTime, d = 60 / (S.b * this.k) / 4; if (!(q.nx > c - .3)) q.nx = c + .04; while (q.nx < c + .14) { step(A, S, q.n, q.bar, p, v, Math.max(0, q.nx - c)); q.nx += d; if (++q.n > 15) { q.n = 0; q.bar++; } } }
  update() {
    const A = this.G.audio; if (!A?.on || !this.on && !this.song) return; if (this.on) this.run(this.st, ST[this.on], null, .8 * this.vol); const s = this.song; if (!s) return; const c = A.c.currentTime; if (!s.nx) s.nx = c + .1;
    if (s.x) { if (s.nx < c - .6) s.nx = c + .05; const q = 60 / (s.b * this.k); this.beat = 0; while (s.nx < c + .16) { const e = s.x[s.i], n = s.x[s.i + 1]; if (e[1]) ring(A, e[1], e[2], e[3] * q, e[4] * .82 * this.vol, Math.max(0, s.nx - c)); s.at = e[0]; if (!n) { if (!this.list) this.song = null; else if ((s.i = 0, s.end = (s.end || 0) + 1)) { this.xi = (this.xi + 1) % XMAS.length; const k = XMAS[this.xi]; this.song = { k, b: XM[k].b, x: score(XM[k]), i: 0, nx: s.nx + 2.2 }; } return; } s.nx += (n[0] - e[0]) * q; s.i++; } return; }
    while (s.nx < c + .15) { const e = s.l[s.i++]; if (!e) { this.song = null; return; } const d = 60 / (s.b * this.k) * e[1], q = f(24 + e[0]), t = Math.max(0, s.nx - c); A.tone(q, q, d * 1.1 + .1, .26 * this.vol, 'triangle', null, t, .01); A.tone(q * 2, q * 2, d * .7 + .1, .07 * this.vol, 'sine', null, t, .01); if (e[1] >= 1) for (const k of [-12, -5]) A.tone(q * 2 ** (k / 12), q * 2 ** (k / 12), d, .06 * this.vol, 'triangle', null, t, .01); s.nx += d; }
  }
  /** a speaker, a radio, a stage: music that comes from one place */
  thing(e) { const G = this.G, d = Math.hypot(e.x - G.player.p.x, e.z - G.player.p.z); if (d > 60 || this.on || this.song || e.off || e.mute) return; const t = G.time | 0; if (t !== this.ct) { this.ct = t; this.cn = 0; } if (e.mt !== t) { if (this.cn >= 3 && !(e.mo === t - 1 && this.cn < 4)) return; e.mt = e.mo = t; this.cn++; } this.run(e.mu ||= { n: 0, bar: 0 }, ST[e.style || this.now] || ST.party, V3(e.x, e.y + .6, e.z), .9 * this.vol); }
}
