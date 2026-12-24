// Houses like on real streets of the town: bay windows, mansard and hip roofs, dormers, chimneys, porches, balconies, stoops, cornices, fences and house numbers.
import { rng, hash, clamp, lerp, TAU } from './util.js';
import { b, c, s, t, ex, KIT } from './lib.js';
import { LOOKS, HOME, FACE, SG, sign, def, say } from './streets.js';
const { W } = KIT, A = n => [...Array(Math.max(0, n | 0)).keys()], S2 = [-1, 1], PI = Math.PI, WH = '#f1efe9', IR = '#17181b';
const len = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
// ------------------------------------------------------------------ the shape: what the outline gets before anything is built
/** push parts of the front wall out: l = [[from, to, how far, 'box' | 'ang' | 'rnd'], ...] along the wall, left to right */
function bump(o, l) {
  const n = o.P.length, p = o.P[o.fe], q = o.P[(o.fe + 1) % n], L = len(p, q), T = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], N = [-T[1], T[0]], at = (u, d) => [p[0] + T[0] * u + N[0] * d, p[1] + T[1] * u + N[1] * d], ins = [], mark = []; let last = 0, best = null; const straight = (a, e, k) => { if (e - a > (best?.w || 0)) best = { w: e - a, k }; };
  for (const [u0, u1, d, kind] of l) {
    if (u0 > .06) { straight(last, u0, ins.length); ins.push(at(u0, 0)); } const w = u1 - u0, k0 = ins.length, pts = kind === 'box' ? [[0, d], [w, d]] : kind === 'rnd' ? A(5).map(i => { const a = PI * (1 - (i + .5) / 5); return [w / 2 + Math.cos(a) * w / 2 / Math.cos(PI / 10), Math.sin(a) * d / Math.sin(PI / 2 - .01)]; }) : [[Math.min(d * .95, w * .28), d], [w - Math.min(d * .95, w * .28), d]];
    for (const [u, z] of pts) ins.push(at(u0 + clamp(u, 0, w), z)); const end = u1 < L - .06; if (end) ins.push(at(u1, 0)); for (let i = k0; i < ins.length + (end ? 0 : 1); i++) mark.push(i); last = u1;
  }
  if (L - last > .06) straight(last, L, ins.length); o.Q = o.P; o.fe0 = o.fe; o.P = [...o.P.slice(0, o.fe + 1), ...ins, ...o.P.slice(o.fe + 1)]; o.bw = mark.map(i => o.fe + i); if (best) o.fe += best.k; return o;
}
const ROOF = ['#6b645d', '#57504c', '#7b5146', '#4f5660', '#6b5d4e', '#7f7a73', '#8a4a38'];
/** decides once, from the seed, what a house gets. known houses bring their own list */
export function dress(o, w) {
  const known = !!o.face; if (known && !o.kit && !o.bump) return o; if (!known && (o.hero || !/^(house|apart|block)$/.test(o.style))) return o;
  const n = o.P.length, p = o.P[o.fe], q = o.P[(o.fe + 1) % n]; if (!p || !q) return o; const L = len(p, q); if (L < 1.7) { if (o.kit === true) o.kit = {}; return o; } const T = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], N = [-T[1], T[0]], ty = (u, d) => o.made ? 0 : w.type(p[0] + T[0] * u + N[0] * d, p[1] + T[1] * u + N[1] * d);
  let yd = 0; if (o.made) yd = 4; else for (; yd < 8; yd += .3) { const k = ty(L / 2, yd + .3); if (k === 1 || k === 2 || k === 3 || k === 7 || k === 4) break; }
  const r = rng(hash(o.seed * 1e6 | 0, 91) * 1e9 | 0), old = !o.made && +o.id.slice(1) < (w.w.old || 0), house = o.style === 'house', free = d => A(5).every(i => { const k = ty(lerp(.4, L - .4, i / 4), d + .35); return k !== 1 && k !== 4; });
  const K = typeof o.kit === 'object' && o.kit ? { ...o.kit } : {}; o.kit = K; if (known && o.door) o.door = { ...o.door }; K.yd = yd; if (known) { if (o.bump) bump(o, o.bump); return o; }
  const nf = Math.max(1, Math.floor(o.h / o.fh + .25)), brick = o.layer < 3 || o.layer === 10, k = r();
  if (house) {
    if (!old && nf > 2 && r() < .72) { o.roof = 'flat'; o.par = .45; }
    const gable = o.roof === 'pitch'; if (gable && r() < .22 && o.a < 170) { o.roof = 'man'; o.par = 0; o.rcol = r.pick(ROOF); K.dor = L > 8.6 ? 3 : L > 5.6 ? 2 : 1; if (nf > 2) o.h -= o.fh * .82; } else if (gable && L > 9 && r() < .4) { o.roof = 'hip'; o.par = 0; } else if (gable && L > 7.5 && r() < .5) K.dor = L > 10 ? 2 : 1;
    // bays: beside the door, or on both sides of it
    if (!o.made && n < 9 && L > 5.3 && r() < (nf > 2 ? .74 : .5) && yd > .6 && free(.75)) { const bw = clamp(L * .4, 2.35, 3.2), kd = r.pick(['ang', 'ang', 'box', 'rnd']), d = kd === 'rnd' ? .85 : r.range(.6, .8), two = L > 10.6; if (two) bump(o, [[.45, .45 + bw, d, kd], [L - .45 - bw, L - .45, d, kd]]); else bump(o, r() < .5 ? [[.35, .35 + bw, d, kd]] : [[L - .35 - bw, L - .35, d, kd]]); }
    const fw = len(o.P[o.fe], o.P[(o.fe + 1) % o.P.length]);
    if (yd > 1.9 && fw > 3 && r() < (gable ? .84 : .5)) { const d = clamp(yd - .5, 1.4, 2.3); K.por = { d, k: gable ? r.pick(['shed', 'shed', 'gab']) : r.pick(['shed', 'flat', 'flat']), post: r.pick(['sq', 'sq', 'rnd', 'iron']), col: r() < .82 ? WH : r.pick(['#5b3a2a', '#e6d9b8', '#3a3f45']), base: r.pick(['#9a978f', '#a5604a', '#8b8278', '#b9b2a4']) }; }
    else if (yd > 1.2 && nf > 2 && fw > 2.9 && r() < .55) K.bal = { d: clamp(yd - .3, .95, 1.5), col: r.pick([WH, '#4a2e22', '#5b3a2a', IR]), top: r() < .7 }; else K.sur = r() < .5 ? 1 : 3;
    if (brick) { K.lin = 1; if (r() < .75) o.side = r.pick([[4, '#d9d6cc'], [9, '#8f8b84'], [4, '#c9c2ae'], [9, '#a59c8e'], [9, '#7a6d60']]); } else if (r() < .3) K.shu = r.pick(['#24303a', '#2c4a38', '#5a2320', '#33507a', '#3a3a3e']); if (o.roof === 'flat') K.cor = r() < .6 ? 2 : 1;
    if (yd > 1.3 && r() < .72) K.fen = r.pick(['iron', 'iron', 'pick', 'chain', 'wall']); K.ch = r() < .62 ? 1 : 0; if (o.acs === undefined && r() < .5) o.acs = r.range(.08, .22);
  } else {
    if (brick) K.lin = r() < .8 ? 1 : 2; K.cor = r() < .55 ? 3 : 2; if (o.style === 'apart') { K.sur = r() < .6 ? 2 : 1; if (!o.g && r() < .5) o.g = [r.pick([11, 6, 3]), r.pick([1.1, 3.05]), r.pick(['#d9ccb0', '#c8bca4', '#a89c8c', '#8a4a40']), .1]; if (!o.made && n < 9 && L > 11 && r() < .42 && yd > .6 && free(.8)) { const bw = 2.7, kd = r.pick(['ang', 'box', 'ang']), m = L > 19 ? 3.4 : 1.1; bump(o, [[m, m + bw, .75, kd], [L - m - bw, L - m, .75, kd]]); } if (yd > 1.6 && r() < .5) K.fen = r.pick(['iron', 'iron', 'wall']); } if (o.acs === undefined) o.acs = r.range(.08, .26); if (r() < .5 && L < 16 && o.side === undefined) o.side = r.pick([[2, '#cdbfa8'], [0, '#c9b0a4'], [3, '#cfc8ba'], [5, '#c4beb0']]);
  }
  K.dish = r() < .3 ? r.pick([-1, 1]) : 0; if (K.por || K.bal) o.door = { canopy: false, awning: null, ...(o.door || {}) }; return o;
}
// ------------------------------------------------------------------ roofs and what stands on them. q: writes one flat piece into the shared shapes
export function tops(o, q) {
  const { top, pr } = q, K = o.kit || {}, r = rng(hash(o.seed * 1e6 | 0, 17) * 1e9 | 0), rc = q.C(o.rcol || '#5f5a58'), tr = q.C(o.trim), c0 = q.C(o.col), hi = tr.map(v => v * 1.6), QU = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  // a piece must be written so that its front looks along N
  const ok = (P, N) => { const [a, e] = P, d = P[P.length - 1], x1 = e[0] - a[0], y1 = e[1] - a[1], z1 = e[2] - a[2], x2 = d[0] - a[0], y2 = d[1] - a[1], z2 = d[2] - a[2]; return (y1 * z2 - z1 * y2) * N[0] + (z1 * x2 - x1 * z2) * N[1] + (x1 * y2 - y1 * x2) * N[2] >= 0; };
  const wall = (P, N, l, h, code, col, lay, x) => { if (!ok(P, N)) P = P.length > 3 ? [P[1], P[0], P[3], P[2]] : [P[1], P[0], P[2]]; q.wall(P, N, l, h, code, col, lay, x); }, roof = (P, N, u, c) => { if (!ok(P, N)) { P = [...P].reverse(); u = [...u].reverse(); } q.roof(P, N, u, c); }, FU = [[0, 0], [1, 0], [1, .1], [0, .1]];
  const box = (x, z, ax, sx, sz, y0, h, col, lay, cap) => { const ay = [-ax[1], ax[0]], P = QU.map(([u, v]) => [x + ax[0] * u * sx / 2 + ay[0] * v * sz / 2, z + ax[1] * u * sx / 2 + ay[1] * v * sz / 2]); for (let i = 0; i < 4; i++) { const a = P[i], e = P[(i + 1) % 4], l = len(a, e); wall([[a[0], y0, a[1]], [e[0], y0, e[1]], [e[0], y0 + h, e[1]], [a[0], y0 + h, a[1]]], [-(e[1] - a[1]) / l, 0, (e[0] - a[0]) / l], l, h, 9, col, lay); } q.flat(P.map(k => [k[0], y0 + h, k[1]]), cap || [.5, .47, .43]); };
  if (pr) {
    const { C: cc, ax, ay, L, D } = pr, pt = (u, v, y) => [cc[0] + ax[0] * u + ay[0] * v, y, cc[1] + ax[1] * u + ay[1] * v], slab = (P, u) => { const [a, e] = P, d = P[P.length - 1], x1 = e[0] - a[0], y1 = e[1] - a[1], z1 = e[2] - a[2], x2 = d[0] - a[0], y2 = d[1] - a[1], z2 = d[2] - a[2], n = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2], l = Math.hypot(...n) || 1, k = n[1] < 0 ? -1 : 1; roof(P, n.map(v => v / l * k), u, rc); };
    const fr = (() => { const p = o.P[o.fe], e = o.P[(o.fe + 1) % o.P.length], l = len(p, e), nx = -(e[1] - p[1]) / l, nz = (e[0] - p[0]) / l, a = nx * ax[0] + nz * ax[1], d = nx * ay[0] + nz * ay[1]; return Math.abs(a) > Math.abs(d) ? [0, Math.sign(a)] : [1, Math.sign(d)]; })();
    /** a little house on the roof with a window: middle u along, front at f */
    const dorm = (u, f, sg, side, y, h, dep) => {
      const wd = 1.36, X = side ? ax : ay, Z = side ? ay : ax, at = (a, z, yy) => [cc[0] + X[0] * a + Z[0] * z * sg, yy, cc[1] + X[1] * a + Z[1] * z * sg], N = [Z[0] * sg, 0, Z[1] * sg], a0 = u - wd / 2, a1 = u + wd / 2; wall([at(a0, f, y), at(a1, f, y), at(a1, f, y + h), at(a0, f, y + h)], N, wd, 2.5, 1, c0, o.layer === 9 ? 9 : 4, { bay: wd, fh: h, w: .76, wh: 1.0, uh: h });
      for (const k of S2) { const e = u + k * wd / 2; wall([at(e, f, y), at(e, f - dep, y), at(e, f - dep, y + h), at(e, f, y + h)], [X[0] * k, 0, X[1] * k], dep, h, 9, c0, 9); slab([at(u + k * (wd / 2 + .16), f + .16, y + h - .1), at(u, f + .16, y + h + .42), at(u, f - dep - .5, y + h + .42), at(u + k * (wd / 2 + .16), f - dep - .5, y + h - .1)], [[0, 0], [.9, 0], [.9, dep], [0, dep]]); }
      wall([at(a0 - .05, f + .02, y + h - .08), at(a1 + .05, f + .02, y + h - .08), at(u, f + .02, y + h + .4)], N, wd, .5, 9, tr, 4);
    };
    let y1 = top + pr.rise;
    if (o.roof === 'man') {
      const rise = o.rise || 2.45, ou = .22, inn = .62, a = L / 2, d = D / 2; y1 = top + rise;
      for (let i = 0; i < 4; i++) { const [u0, v0] = QU[i], [u1, v1] = QU[(i + 1) % 4], w = i % 2 ? D : L; slab([pt(u0 * (a + ou), v0 * (d + ou), top - .02), pt(u1 * (a + ou), v1 * (d + ou), top - .02), pt(u1 * (a - inn), v1 * (d - inn), y1), pt(u0 * (a - inn), v0 * (d - inn), y1)], [[0, 0], [w, 0], [w - .8, rise], [.8, rise]]); roof([pt(u0 * (a + ou), v0 * (d + ou), top - .3), pt(u1 * (a + ou), v1 * (d + ou), top - .3), pt(u1 * (a + ou), v1 * (d + ou), top), pt(u0 * (a + ou), v0 * (d + ou), top)], i % 2 ? [ax[0] * u0, 0, ax[1] * u0] : [ay[0] * v0, 0, ay[1] * v0], FU, hi); }
      q.flat(QU.map(([u, v]) => pt(u * (a - inn), v * (d - inn), y1)), [.36, .34, .32]); const nd = K.dor ?? 2, [side, sg] = fr, wl = side ? L : D, dp = side ? D : L; for (let i = 0; i < nd; i++) dorm(((i + .5) / nd - .5) * (wl - 1.4), dp / 2 + .1, sg, side, top + .3, 1.5, 1.05);
    } else if (o.roof === 'hip') {
      const rise = o.rise || clamp(D * .28, 1.3, 3.2), ov = .4, a = L / 2 + ov, d = D / 2 + ov, dr = rise * ov / (D / 2), rl = Math.max(0, L / 2 - D / 2), y0 = top - dr, yr = top + rise, sl = Math.hypot(d, rise + dr); y1 = yr;
      for (const k of S2) { slab([pt(-a, k * d, y0), pt(a, k * d, y0), pt(rl, 0, yr), pt(-rl, 0, yr)], [[0, 0], [2 * a, 0], [a + rl, sl], [a - rl, sl]]); slab([pt(k * a, -d, y0), pt(k * a, d, y0), pt(k * rl, 0, yr)], [[0, 0], [2 * d, 0], [d, sl]]); roof([pt(-a, k * d, y0 - .16), pt(a, k * d, y0 - .16), pt(a, k * d, y0), pt(-a, k * d, y0)], [ay[0] * k, 0, ay[1] * k], FU, hi); roof([pt(k * a, -d, y0 - .16), pt(k * a, d, y0 - .16), pt(k * a, d, y0), pt(k * a, -d, y0)], [ax[0] * k, 0, ax[1] * k], FU, hi); }
      if (K.dor) dorm(0, D * .34, fr[0] ? fr[1] : 1, 1, top + rise * .28, 1.3, 1.5);
    } else if (K.dor && fr[0]) for (let i = 0; i < K.dor; i++) dorm(((i + .5) / K.dor - .5) * (L - 1.6), D * .36, fr[1], 1, top + pr.rise * .2, 1.4, 1.9);
    if (K.ch) { const u = (r() - .5) * L * .5, v = D * (r() < .5 ? .3 : -.3), [x, , z] = pt(u, v, 0); box(x, z, ax, .72, .56, top - .2, y1 - top + 1.25, q.C('#c98a72'), 0); }
  } else if (K.ch) { const P = o.Q || o.P, i = r() * P.length | 0, a = P[i], e = P[(i + 1) % P.length], l = len(a, e); if (l > 3.5) { const ax = [(e[0] - a[0]) / l, (e[1] - a[1]) / l], x = lerp(a[0], e[0], .4) + ax[1] * .55, z = lerp(a[1], e[1], .4) - ax[0] * .55; for (const k of A(l > 9 ? 2 : 1)) box(x + ax[0] * k * 3.4, z + ax[1] * k * 3.4, ax, .95, .6, top - .1, 1.75, q.C('#c98a72'), 0); } }
}
// ------------------------------------------------------------------ pieces on the walls. x to the right, y up from floor 0, z towards the street
/** a window with glass, for parts that stand in front of the wall */
export const pane = (x, y, w, h, z, T = WH, o = {}) => [b(w, h, .03, x, y - h / 2, z + .005, '#1a2229', { r: .05, m: .35 }), b(w * .9, h * .4, .012, x, y + h * .06, z + .02, o.cur || '#a9a397', { r: .8 }), b(w + .2, .1, .08, x, y + h / 2, z + .03, T), b(w + .26, .08, .13, x, y - h / 2 - .08, z + .05, T), b(w, .05, .05, x, y - .02, z + .03, T), ...S2.map(k => b(.1, h + .1, .07, x + k * (w / 2 + .05), y - h / 2, z + .03, T))];
/** a bay that hangs on the wall from y0 to y1 */
export const ubay = (x, w, y0, y1, d, C, fh, o = {}) => { const n = Math.max(1, Math.round((y1 - y0) / fh)), T = o.trim || WH, p = [b(w, y1 - y0, d, x, y0, d / 2, C, o.w || {}), b(w + .16, .2, d + .12, x, y1 - .02, d / 2 + .02, o.cap || T), b(w + .1, .16, d + .06, x, y0 - .1, d / 2, o.cap || T)]; for (const f of A(n)) { const y = y0 + (f + .5) * fh + .06, m = w > 2.5 ? 2 : 1; for (const i of A(m)) p.push(...pane(x + (m > 1 ? (i - .5) * w * .46 : 0), y, m > 1 ? w * .32 : Math.min(1.05, w * .5), fh * .52, d, T)); p.push(b(.02, fh * .5, d * .5, x - w / 2 - .005, y - fh * .25, d * .5, '#1a2229', { r: .06, m: .3 }), b(.02, fh * .5, d * .5, x + w / 2 + .005, y - fh * .25, d * .5, '#1a2229', { r: .06, m: .3 }), b(w + .05, .1, d + .04, x, y0 + f * fh + .04, d / 2, o.band || C)); } return p; };
export const post = (k, x, y, h, z, C) => k === 'rnd' ? [c(.11, .09, h - .24, x, y + .12, z, C, { n: 12 }), b(.28, .12, .28, x, y, z, C), b(.3, .12, .3, x, y + h - .12, z, C)] : k === 'iron' ? [...S2.map(q => b(.03, h, .03, x + q * .1, y, z, C)), ...A(7).map(i => b(.2, .02, .02, x, y + .2 + i * h / 7.6, z, C, { rz: i % 2 ? .6 : -.6 }))] : [b(.15, h, .15, x, y, z, C), b(.23, .1, .23, x, y, z, C), b(.23, .1, .23, x, y + h - .1, z, C)];
/** a railing from x0 to x1 at depth z */
export const railX = (x0, x1, y, z, C, iron) => { const w = x1 - x0, n = Math.max(1, Math.round(w / (iron ? .12 : .15))), q = iron ? .016 : .036; return w < .25 ? [] : [b(w, .06, iron ? .04 : .08, (x0 + x1) / 2, y + .9, z, C), b(w, .04, .04, (x0 + x1) / 2, y + .1, z, C), ...A(n - 1).map(i => b(q, .8, q, x0 + w * (i + 1) / n, y + .12, z, C))]; };
const railZ = (z0, z1, y, x, C, iron) => { const w = z1 - z0, n = Math.max(1, Math.round(w / (iron ? .12 : .15))), q = iron ? .016 : .036; return w < .3 ? [] : [b(iron ? .04 : .08, .06, w, x, y + .9, (z0 + z1) / 2, C), b(.04, .04, w, x, y + .1, (z0 + z1) / 2, C), ...A(n - 1).map(i => b(q, .8, q, x, y + .12, z0 + w * (i + 1) / n, C))]; };
function porch(p, B, w, K, D, g, far) {
  const o = K.por, x0 = o.x0 ?? .12, x1 = o.x1 ?? w.w - .12, X = (x0 + x1) / 2, V = x1 - x0, y = D.y, d = o.d, C = o.col || WH, h = 2.52, gy = Math.min(g(x0, d), g(x1, d), g(X, d)), iron = o.post === 'iron', RC = o.rc || B.rcol || '#5f5a58', dx = D.x, dw = D.wd / 2 + .32; if (y - gy > 2.1) return; const by = y - gy;
  p.deep = d; p.push(b(V, by + .3, d, X, gy - .32, d / 2, o.base || '#9a978f', by > .7 ? W.br : W.st), b(V + .12, .07, d + .1, X, y - .07, d / 2 + .02, iron ? '#a8a49a' : '#8d8a84')); p.bx.push({ x: V / 2, z: d / 2, cx: X, cz: d / 2, h: y - .01 });
  const top = y + h; p.push(b(V + .1, .24, .14, X, top - .1, d - .1, C), b(V, .05, d, X, top, d / 2, '#e4e6e4'), ...S2.map(k => b(.12, .24, d, X + k * (V / 2 - .02), top - .1, d / 2, C)));
  if (o.k === 'flat') p.push(b(V + .4, .2, d + .24, X, top + .05, d / 2 + .06, C), b(V + .5, .07, d + .3, X, top + .25, d / 2 + .07, '#4d4a47'), ...(o.up ? [...railX(x0 + .1, x1 - .1, top + .32, d - .1, C, iron), ...S2.flatMap(k => railZ(.1, d - .1, top + .32, X + k * (V / 2 - .1), C, iron))] : []));
  else { const rs = Math.min(.72, d * .36), hy = Math.hypot(d + .3, rs), a = Math.atan2(rs, d + .3); p.push(b(V + .5, .09, hy, X, top + .1 + rs / 2, (d + .3) / 2, RC, { rx: a, ...W.br }), b(V + .5, .15, .1, X, top - .02, d + .27, C), ...S2.map(k => ex([[0, 0], [0, rs], [d + .26, 0]], .05, X + k * (V / 2 + .08), top + .06, .02, C, { ry: -PI / 2 })));
    if (o.k === 'gab') { const gw = Math.min(V, dw * 2 + 1.3), gx = clamp(dx, x0 + gw / 2, x1 - gw / 2), gh = gw * .27, gl = Math.hypot(gw / 2 + .2, gh), ga = Math.atan2(gh, gw / 2 + .2); p.push(ex([[-gw / 2, 0], [gw / 2, 0], [0, gh]], .08, gx, top + .16, d + .3, C), ...S2.map(k => b(gl + .08, .07, d * .8, gx + k * (gw / 4 + .05), top + .22 + gh / 2, d * .6 + .14, RC, { rz: -k * ga, ...W.br }))); } }
  // posts leave the way to the door open
  const ps = [x0 + .1, x1 - .1]; for (const k of S2) { const q = dx + k * dw; if (q > x0 + .5 && q < x1 - .5) ps.push(q); } const m = Math.floor(V / 2.6); for (let i = 1; i < m; i++) { const q = lerp(x0, x1, i / m); if (Math.abs(q - dx) > dw + .5 && ps.every(e => Math.abs(e - q) > .9)) ps.push(q); } ps.sort((a, e) => a - e); if (far) { for (const q of ps) { const e = b(.16, h, .16, q, y, d - .1, C); e.fa = 1; p.push(e); } return; } for (const q of ps) p.push(...post(o.post || 'sq', q, y, h - .1, d - .1, C));
  for (let i = 0; i + 1 < ps.length; i++) if (!(ps[i] <= dx && ps[i + 1] >= dx)) { p.push(...railX(ps[i] + .06, ps[i + 1] - .06, y, d - .1, C, iron)); p.bx.push({ x: (ps[i + 1] - ps[i]) / 2, z: .05, cx: (ps[i] + ps[i + 1]) / 2, cz: d - .1, h: y + .9 }); }
  for (const k of S2) { const q = k < 0 ? x0 + .1 : x1 - .1; p.push(...railZ(.06, d - .18, y, q, C, iron)); p.bx.push({ x: .05, z: d / 2, cx: q, cz: d / 2, h: y + .9 }); }
}
function balc(p, B, w, K, D, g, nf, far) {
  const o = K.bal, x0 = o.x0 ?? .15, x1 = o.x1 ?? Math.min(w.w - .15, 4.4), X = (x0 + x1) / 2, V = x1 - x0, d = o.d, C = o.col || WH, iron = C === IR, base = D ? D.y : 0, gy = Math.min(g(x0, d), g(x1, d)); if (V < 1.6 || base - gy > 2) return; if (D && D.x > x0 && D.x < x1 && base - gy > .12) p.deep = d; const top = nf * B.fh - .15;
  for (let f = 1; f < nf; f++) { const y = f * B.fh + .04; if (far) { p.push(b(V, .16, d, X, y - .14, d / 2, iron ? '#2a2b2e' : C)); if (!iron) p.push(b(V, .5, .04, X, y + .3, d - .06, C)); continue; } p.push(b(V, .14, d, X, y - .14, d / 2, iron ? '#2a2b2e' : C), b(V + .1, .06, d + .08, X, y, d / 2, '#7a746b'), ...railX(x0 + .05, x1 - .05, y + .05, d - .06, C, iron), ...S2.flatMap(k => railZ(.05, d - .1, y + .05, X + k * (V / 2 - .06), C, iron))); }
  for (const k of S2) { const e = b(.14, top - gy + .3, .14, X + k * (V / 2 - .07), gy - .3, d - .08, C); e.fa = 1; p.push(e); } if (o.top !== false) p.push(b(V + .4, .16, d + .3, X, top, d / 2 + .06, C), b(V + .5, .07, d + .36, X, top + .16, d / 2 + .06, '#4a4744')); if (base - gy > .12) { p.push(b(V, base - gy + .25, d, X, gy - .3, d / 2, '#9c988e', W.st)); p.bx.push({ x: V / 2, z: d / 2, cx: X, cz: d / 2, h: base - .03 }); }
}
/** what frames the front door */
function surround(p, k, x, y, w, h, C) {
  if (k === 2) p.push(...S2.flatMap(q => [b(.3, h + .5, .24, x + q * (w / 2 + .36), y, .12, C), b(.42, .16, .32, x + q * (w / 2 + .36), y + h + .36, .16, C), b(.4, .22, .3, x + q * (w / 2 + .36), y, .15, C)]), b(w + 1.3, .34, .34, x, y + h + .52, .17, C), b(w + 1.6, .12, .5, x, y + h + .86, .24, C), ex([[-(w + 1.5) / 2, 0], [(w + 1.5) / 2, 0], [0, .62]], .3, x, y + h + .98, .17, C), b(w, .3, .04, x, y + h + .12, .03, '#18202a', { r: .05, m: .3 }));
  else if (k === 1) p.push(b(w + .5, .24, .3, x, y + h + .22, .15, C), b(w + .8, .1, .46, x, y + h + .46, .22, C), ...S2.map(q => b(.14, .3, .24, x + q * (w / 2 + .2), y + h, .13, C)));
  else if (k === 3) { const a = .5, gl = (w / 2 + .42) / Math.cos(a), gh = Math.tan(a) * (w / 2 + .42), d = .95; p.push(...S2.map(q => b(gl, .07, d, x + q * (w / 4 + .2), y + h + .42 + gh / 2, d / 2, '#57504c', { rz: -q * a, ...W.br })), ex([[-w / 2 - .32, 0], [w / 2 + .32, 0], [0, gh * .82]], .06, x, y + h + .4, d - .04, C), ...S2.map(q => b(.08, .08, 1.05, x + q * (w / 2 + .24), y + h + .06, d * .46, C, { rx: .62 }))); }
}
export function cornice(p, w, k, y, C, far) {
  const X = w.w / 2; if (k === 1) p.push(b(w.w + .3, .18, .36, X, y - .02, .16, C), b(w.w + .1, .3, .12, X, y - .36, .06, C));
  else { const h = k === 3 ? .72 : .5, d = k === 3 ? .62 : .46, n = Math.max(2, Math.round(w.w / (k === 3 ? .62 : .5))); if (far) { p.push(b(w.w + d * .9, .2, d + .1, X, y, d / 2, C), b(w.w + .12, h, .14, X, y - h - .08, .07, C)); return; } p.push(b(w.w + d * .9, .2, d + .1, X, y, d / 2, C), b(w.w + d * .6, .1, d * .8, X, y - .1, d * .38, C), b(w.w + .12, h, .14, X, y - h - .08, .07, C), b(w.w + .2, .1, .22, X, y - h - .14, .1, C)); if (w.w < 34) for (const i of A(n + 1)) p.push(b(.13, h * .72, d * .7, clamp(i * w.w / n, .07, w.w - .07), y - h * .74 - .06, d * .35, C)); }
}
/** a fence along the sidewalk with a way through to the door */
function yard(p, B, w, K, g, D) {
  const z = K.yd - .12, k = K.fen, C = k === 'pick' ? '#eeece5' : k === 'chain' ? '#9da2a5' : IR, H = k === 'pick' ? .95 : k === 'wall' ? .62 : 1.12, gate = D ? [D.x - .75, D.x + .75] : null, n = Math.max(1, Math.round(w.w / 1.7)), run = (a, e) => { const L = e - a; if (L < .35) return; const m = Math.max(1, Math.round(L / 1.7)); for (let i = 0; i < m; i++) { const u0 = lerp(a, e, i / m), u1 = lerp(a, e, (i + 1) / m), y0 = g(u0, z), y1 = g(u1, z), q = u1 - u0, an = Math.atan2(y1 - y0, q), X = (u0 + u1) / 2, Y = (y0 + y1) / 2, l = Math.hypot(q, y1 - y0); if (i === 0) p.push(b(.08, H + .1, .08, u0, y0 - .05, z, k === 'wall' ? '#8d877c' : C)); p.push(b(.08, H + .1, .08, u1, y1 - .05, z, k === 'wall' ? '#8d877c' : C)); p.bx.push({ x: q / 2, z: .06, cx: X, cz: z, h: Y + H * .92, y0: -2 });
      if (k === 'wall') { p.push(b(l + .02, H, .24, X, Y - .16 + H / 2, z, '#a19a8d', { ...W.br, rz: an }), b(l + .02, .08, .32, X, Y + H - .1, z, '#c2bcb0', { ...W.st, rz: an }), b(l, .03, .03, X, Y + H + .5, z, IR, { rz: an }), ...A(Math.round(q / .2)).map(j => b(.016, .52, .016, u0 + (j + .5) * .2, lerp(y0, y1, (j + .5) * .2 / q) + H - .04, z, IR))); continue; }
      for (const v of k === 'chain' ? [H] : [.16, H - .12]) p.push(b(l, k === 'chain' ? .035 : .04, .035, X, Y + v, z, C, { rz: an }));
      if (k === 'chain') { for (let j = 0; j < 7; j++) for (const sg of S2) p.push(b(Math.hypot(q / 5, H), .006, .006, X + (j - 3) * q / 7, Y + H / 2, z, '#b1b5b7', { rz: sg * Math.atan2(H, q / 5) })); } else for (const j of A(Math.round(q / (k === 'pick' ? .135 : .12)))) { const u = (j + .5) * (k === 'pick' ? .135 : .12); p.push(b(k === 'pick' ? .085 : .016, H - .02, .018, u0 + u, lerp(y0, y1, u / q) + .04, z + (k === 'pick' ? .03 : 0), C)); } } };
  if (gate) { run(.05, Math.max(.05, gate[0])); run(Math.min(w.w - .05, gate[1]), w.w - .05); } else run(.05, w.w - .05);
}
/** the number on the wall beside the door: white on dark, only drawn close up */
for (const q of '0123456789') def('n' + q, 40, 64, (x, w, h) => { x.fillStyle = '#15171b'; x.fillRect(0, 0, w, h); say(x, q, w / 2, h * .54, w - 4, 60, { c: '#f2efe6' }); }, { bg: '#15171b' });
const plate = (p, no, x, y, z = .05) => { const q = String(no).replace(/\D/g, '').slice(0, 4), h = .17, k = .108; if (!q) return; p.push(b(q.length * k + .07, h + .08, .02, x, y - .04, z, '#15171b')); [...q].forEach((e, i) => { const d = sign('n' + e, x + (i - (q.length - 1) / 2) * k, y, k, z + .014, { d: .008, glow: 0, col: '#15171b', h }); d.nr = 1; p.push(d); }); };
/** everything the kit adds to one wall. far: only the big parts that show from a distance */
HOME.wall = (B, w, DS, g, far) => {
  const p = []; p.bx = []; const K = B.kit || {}, D = DS.find(d => d.kind !== 'shop') || DS[0], nf = Math.max(1, Math.floor(B.h / B.fh + .25)), fr = w.front, face = fr || w.bump, top = B.h + (/pitch|hip|man/.test(B.roof) ? 0 : B.par || 0), nb = w.w > w.bay * .8 ? Math.max(1, Math.floor(w.w / w.bay + .3)) : 0, bw = nb ? w.w / nb : 0, home = D && !/shop|garage|deck/.test(D.kind);
  if (fr && D && K.por && !B.free) porch(p, B, w, K, D, g, far); if (fr && K.bal) balc(p, B, w, K, D, g, nf, far); if (face && K.cor && B.roof === 'flat') cornice(p, w, K.cor, top, K.cc || B.trim, far);
  if (fr && home && B.no && !B.made) plate(p, B.no, Math.min(w.w - .32, D.x + D.wd / 2 + .55), D.y + 1.55, p.deep || !K.sur ? .05 : .13); if (far) return p;
  if (fr && home && !p.deep && K.sur) surround(p, K.sur, D.x, D.y, D.wd, D.hd, K.sc || (K.lin ? '#d9ccb0' : WH)); if (fr && K.fen && K.yd > 1.2 && !B.free && !B.made) yard(p, B, w, K, g, D);
  if (face && nb && w.code < 3.5 && (K.lin || K.shu)) for (let f = 0; f < Math.min(nf, 8); f++) for (let i = 0; i < nb; i++) {
    const x = (i + .5) * bw, y = (f + .5) * B.fh + .12, Q = K.lc || '#d6cab2'; if (f === 0 && w.code === 2 || y + B.wh / 2 > B.h - .3 || DS.some(d => Math.abs(x - d.x) < (d.wd + w.ww) / 2 + .3 && y - B.wh / 2 < d.y + d.hd + .5)) continue;
    if (K.lin) { p.push(b(w.ww + .42, .24, .09, x, y + B.wh / 2 + .1, .045, Q, W.st), b(w.ww + .34, .11, .15, x, y - B.wh / 2 - .22, .075, Q, W.st)); if (K.lin === 2) p.push(b(.16, .3, .13, x, y + B.wh / 2 + .1, .065, Q, W.st)); }
    if (K.shu && bw > w.ww + .95) p.push(...S2.flatMap(k => [b(.32, B.wh + .1, .04, x + k * (w.ww / 2 + .29), y - B.wh / 2 - .05, .03, K.shu), ...A(5).map(j => b(.24, .02, .02, x + k * (w.ww / 2 + .29), y - B.wh / 2 + .1 + j * B.wh / 5, .055, '#0f1215'))]));
  }
  if (face && K.band) for (let f = 1; f < nf; f++) p.push(b(w.w + .08, .16, .12, w.w / 2, f * B.fh - .02, .06, K.band, W.st));
  if (fr && K.dish) { const x = K.dish > 0 ? w.w - .7 : .7; p.push(b(.04, .5, .04, x, B.h - 1.3, .12, '#8d9195'), c(.32, .3, .05, x, B.h - .72, .3, '#c6cacc', { rx: 1.15, ry: K.dish * .5, n: 14 }), b(.02, .02, .3, x, B.h - .78, .46, '#6f7377', { rx: .3 })); }
  if (fr && !K.nomet && B.style === 'house' && B.h < 14) { const x = D && D.x < w.w / 2 ? w.w - .45 : .45, y = Math.max(g(x, .1), -2) + 1.2; p.push(...A(2).flatMap(i => [b(.2, .3, .12, x + (i - .5) * .3, y, .07, '#8f9499'), c(.085, .085, .06, x + (i - .5) * .3, y + .18, .15, '#cfd6da', { rx: PI / 2, n: 10 })]), b(.035, 1.4, .035, x - .15, y + .3, .05, '#8f9499'), b(.42, .26, .1, x, y - .5, .06, '#5d6266')); } return p;
};
