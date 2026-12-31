// What moves on a gun: the slide jumps back at every shot, bolts and pumps are worked by hand, and a reload is really done:
// the old magazine drops out, the hand gets a new one from the belt, pushes it in and pulls the slide.
import { THREE, V3, clamp } from './util.js';
import { GUNS, low } from './armory.js';
import { build, c, b } from './lib.js';
import { dup } from './mat.js';

const rr = (a, z) => a + (z - a) * Math.random(), H = Math.PI / 2, sm = x => x * x * (3 - 2 * x);
/** a value that goes from point to point: k = [t, v, t, v ...] */
export const K = (u, k) => { if (u <= k[0]) return k[1]; for (let i = 2; i < k.length; i += 2) if (u < k[i]) { const x = (u - k[i - 2]) / (k[i] - k[i - 2]); return k[i - 1] + (k[i + 1] - k[i - 1]) * sm(x); } return k[k.length - 1]; };
/** a path of the hand: [t, x, y, z, w] ... w: 0 at the gun, 1 at the belt */
const way = (o, u, k) => { let i = 1; while (i < k.length - 1 && u >= k[i][0]) i++; const a = k[i - 1], e = k[i], x = sm(clamp((u - a[0]) / (e[0] - a[0] || 1))); for (let j = 0; j < 4; j++) o[j] = a[j + 1] + (e[j + 1] - a[j + 1]) * x; return o; };

/** the gun in pieces: what stands still and what moves */
const split = g => {
  if (g.cut) return g.cut; const P = g.parts(), M = new Map(), S = []; for (const p of P) if (p.k) { let e = M.get(p.k); if (!e) M.set(p.k, e = { l: [], v: p.v }); e.l.push(p); } else S.push(p);
  const o = { st: build(S), mv: {} }; for (const [k, e] of M) o.mv[k] = { geo: build(e.l), v: e.v || [0, 0] }; const m = o.mv.mg?.geo; if (m && !g.mb) { m.computeBoundingBox(); const q = m.boundingBox; g.mb = [(q.min.x + q.max.x) / 2 + (g.st === 'pistol' ? -.010 : .012), q.min.y - .004]; } return g.cut = o;
};
const EX = {}, extra = k => EX[k] ||= build(k === 'shell' ? [c(.0100, .0100, .056, 0, 0, 0, '#c22a22', { r: .55, n: 10, rz: -H }), c(.0108, .0108, .016, -.036, 0, 0, '#d0a24a', { m: 1, r: .25, n: 10, rz: -H })] : k === 'round' ? [c(.0052, .0052, .044, 0, 0, 0, '#c9963e', { m: 1, r: .25, n: 9, rz: -H }), c(.0050, .0012, .020, .032, 0, 0, '#b0693a', { m: 1, r: .3, n: 9, rz: -H })] : k === 'loader' ? [c(.0170, .0170, .010, -.020, 0, 0, '#17181a', { r: .6, n: 16, rz: -H }), ...[0, 1, 2, 3, 4, 5].map(i => c(.0045, .0045, .028, 0, Math.sin(i * H * 2 / 3) * .0132, Math.cos(i * H * 2 / 3) * .0132, '#c9963e', { m: 1, r: .25, n: 8, rz: -H }))] : [c(.0070, .0070, .050, 0, 0, 0, '#6d5a3a', { r: .8, n: 9, rz: -H })]);

/** a gun with moving parts for one pair of hands */
export function parts(G, h, g, look, setLook) {
  const q = split(g), y = low(g), mat = dup(G.things.base), o = new THREE.Group(), add = geo => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; o.add(m); return m; }; if (look) setLook(mat, look); add(q.st); h.mv = {}; for (const k in q.mv) { const m = add(q.mv[k].geo); m.userData.v = q.mv[k].v; h.mv[k] = m; }
  h.grp = o; h.cyc = 9; h.cy = 0; h.mz_ = 0; h.y0 = y; return o;
}
/** turn a piece by a around the point it hangs on, and push it */
const put = (m, a, dx = 0, dy = 0, dz = 0) => { if (!m) return; const [x, y] = m.userData.v, C = Math.cos(a), S = Math.sin(a); m.rotation.z = a; m.position.set(x - (x * C - y * S) + dx, y - (x * S + y * C) + dy, dz); };

const TOP = [-.030, .070, -.006], L0 = [.02, -.03, -.03];
/** the sounds of the metal */
export function clank(G, k, p) {
  const A = G.audio; if (!A?.on) return; const n = (f, q, d, g, t = 0) => A.noise(A.nb, d, f, f * .7, g, 'bandpass', q, p, t, .001), t = (f, d, g, s = 0) => A.tone(f, f * .96, d, g, 'triangle', p, s, .001);
  if (k === 'out') { n(2600, 3, .035, .30); n(900, 1.2, .10, .16, .03); } else if (k === 'in') { n(1500, 2, .05, .42); n(3400, 4, .03, .30, .025); t(410, .05, .08); } else if (k === 'back') { n(2400, 2, .07, .30); n(5200, 5, .05, .14, .02); t(1650, .06, .035, .01); } else if (k === 'shut') { n(1900, 2.2, .045, .50); n(4600, 4, .035, .26, .008); t(720, .06, .08); } else if (k === 'shell') { n(1900, 3, .04, .26); n(3800, 5, .03, .16, .035); } else if (k === 'pump') { n(1500, 1.6, .08, .40); n(3600, 4, .03, .22, .06); t(300, .05, .06); } else if (k === 'spin') { for (let i = 0; i < 5; i++) n(4200, 8, .018, .16, i * .045); } else if (k === 'grab') { A.noise(A.nb, .11, 1300, 500, .10, 'lowpass', .7, p); } else if (k === 'tick') n(4300, 6, .02, .2);
}

/** one reload. u 0..1; gives where the hands are and how every part stands */
const KIND = {
  // a magazine: out, a new one from the belt, in, a slap, and the slide if the gun was empty
  mag(h, g, u, e) {
    const B = g.mb || [0, -.07], d = g.md || (g.st === 'pistol' ? [-.27, -1] : [.10, -1]), z = -.008, L = h.L0, D = (k, y = 0) => [B[0] + d[0] * k, B[1] + d[1] * k + y, z], rk = g.st === 'pistol' && !h.mv.ch ? [-.046, .060, 0] : h.mv.ch ? [h.chx, h.chy, h.chz] : [.03, .06, .03], T = [[0, ...L, 0], [.12, ...D(0), 0], [.21, ...D(.13), 0], [.38, ...D(.16), 1], [.46, ...D(.16), 1], [.59, ...D(.11), 0], [.665, ...D(.004), 0], [.70, ...D(.045), 0], [.735, ...D(0), 0]];
    if (e.empty) T.push([.82, ...rk, 0], [.835, ...rk, 0], [.89, rk[0] - .036, rk[1], rk[2], 0], [.915, rk[0] - .046, rk[1] + .006, rk[2], 0]); T.push([1, ...L, 0]); way(h.lp, u, T); const hold = u > .12 && u < .665; h.lk = e.empty && u > .80 && u < .92 ? 1 : 0; h.tl = K(u, [0, 0, .11, 1, .74, 1, .84, .35, 1, 0]); h.up = K(u, [0, 0, .12, .8, .20, .5, .56, .9, .67, 1.15, .72, .6, 1, 0]) * (g.st === 'pistol' ? .30 : .16);
    if (e.at(.20)) { e.fall('mg'); clank(e.G, 'out', e.p); } if (e.at(.42)) clank(e.G, 'grab', e.p); if (e.at(.655)) { clank(e.G, 'in', e.p); e.jolt(.10); } if (e.at(.73)) e.jolt(.06); if (e.empty && e.at(.87)) clank(e.G, 'back', e.p); if (e.empty && e.at(.90)) { clank(e.G, 'shut', e.p); e.jolt(.12); }
    h.see.mg = !(u > .20 && u < .42); h.carry = hold && h.see.mg ? 'mg' : null; h.base = [B[0], B[1], z]; if (e.empty) { h.pull = K(u, [0, 1, .835, 1, .89, 1.12, .90, 1.12, .915, 0]); if (h.mv.ch && !g.hm) { h.chp = K(u, [.835, 0, .89, 1, .905, 1, .925, 0]); h.pull = u < .835 ? .0 : h.chp; } } else h.pull = 0;
  },
  // a revolver: the cylinder swings out, the empties fall, a loader pushes six in
  cyl(h, g, u, e) {
    const C = h.mv.cy.userData.v, L = h.L0; way(h.lp, u, [[0, ...L, 0], [.10, C[0], C[1] - .02, -.030, 0], [.20, C[0] - .004, C[1] - .034, -.052, 0], [.27, C[0] + .05, C[1] - .030, -.050, 0], [.33, C[0] + .02, C[1] - .030, -.050, 0], [.46, C[0] - .06, C[1], -.06, 1], [.52, C[0] - .06, C[1], -.06, 1], [.64, C[0] - .072, C[1] - .028, -.044, 0], [.70, C[0] - .040, C[1] - .028, -.044, 0], [.76, C[0] - .050, C[1] - .034, -.050, 0], [.82, C[0], C[1] - .030, -.054, 0], [.88, C[0], C[1] - .008, -.024, 0], [1, ...L, 0]]);
    h.swing = K(u, [.10, 0, .20, 1, .82, 1, .88, 0]); h.tl = K(u, [0, 0, .1, .7, .85, .7, 1, 0]); h.up = K(u, [.08, 0, .20, .5, .27, 1.05, .36, 1.05, .50, -.35, .72, -.35, .88, .2, 1, 0]); h.push = K(u, [.22, 0, .27, 1, .31, 1, .35, 0]); h.lk = 0; h.ex = u > .50 && u < .72 ? 'loader' : null; h.see.cy = 1;
    if (e.at(.16)) clank(e.G, 'out', e.p); if (e.at(.27)) { clank(e.G, 'shell', e.p); e.shells(g.m); } if (e.at(.68)) clank(e.G, 'in', e.p); if (e.at(.75)) { clank(e.G, 'spin', e.p); h.sv = 26; } if (e.at(.87)) { clank(e.G, 'shut', e.p); e.jolt(.12); }
  },
  // shells one by one through the gate
  shell(h, g, u, e) {
    const n = e.n = Math.min(5, Math.max(2, g.m - e.had)), L = h.L0, a = .08, z = .86, k = (u - a) / (z - a) * n, i = clamp(Math.floor(k), 0, n - 1), f = clamp(k - i), P = g.m === 1 ? [-.02, .062, 0] : g.rn ? [.055, .030, -.012] : [.050, .004, -.004]; if (u < a) way(h.lp, u, [[0, ...L, 0], [a, P[0], P[1] - .05, P[2], 1]]); else if (u > z) way(h.lp, u, [[z, P[0] + .02, P[1], P[2], 0], [.93, ...L, 0], [1, ...L, 0]]); else way(h.lp, f, [[0, P[0] + .02, P[1], P[2], i ? 0 : 1], [.36, P[0] - .05, P[1] - .05, P[2], 1], [.44, P[0] - .05, P[1] - .05, P[2], 1], [.74, P[0] - .024, P[1] - .010, P[2], 0], [.92, P[0] + .02, P[1], P[2], 0], [1, P[0] + .02, P[1], P[2], 0]]);
    h.tl = K(u, [0, 0, .08, 1, .86, 1, .94, .2, 1, 0]); h.up = K(u, [0, 0, .08, .20, .86, .20, 1, 0]); h.ex = u > a && u < z && f > .38 && f < .88 ? g.rn ? 'round' : 'shell' : null; for (let j = 0; j < n; j++) if (e.at(a + (z - a) * (j + .82) / n)) { clank(e.G, 'shell', e.p); e.fill(Math.round((g.m - e.had) * (j + 1) / n) + e.had); }
    if (h.mv.pu) { const p = K(u, [.90, 0, .935, 1, .945, 1, .98, 0]); if (e.empty) { h.pump = p; if (e.at(.91)) clank(e.G, 'back', e.p); if (e.at(.965)) clank(e.G, 'shut', e.p); } } else if (h.mv.le && e.empty) { h.lev = K(u, [.88, 0, .93, 1, .94, 1, .98, 0]); if (e.at(.92)) clank(e.G, 'back', e.p); if (e.at(.97)) clank(e.G, 'shut', e.p); }
  },
  // a bolt gun without a magazine: bolt open, rounds in from the top, bolt shut
  bsh(h, g, u, e) {
    const n = 3, L = h.L0, a = .20, z = .80, k = (u - a) / (z - a) * n, i = clamp(Math.floor(k), 0, n - 1), f = clamp(k - i), P = [.026, .082, -.004]; h.rw = K(u, [0, 0, .07, 1, .16, 1, .22, 0, .78, 0, .84, 1, .95, 1, 1, 0]); h.bolt = K(u, [.07, 0, .10, .25, .16, 1, .84, 1, .91, .25, .95, 0]); if (u < a) way(h.lp, u, [[0, ...L, 0], [.10, ...L, 0], [a, P[0], P[1], P[2], 1]]); else if (u > z) way(h.lp, u, [[z, ...P, 0], [.86, ...L, 0], [1, ...L, 0]]); else way(h.lp, f, [[0, ...P, i ? 0 : 1], [.36, P[0], P[1] + .04, P[2], 1], [.44, P[0], P[1] + .04, P[2], 1], [.74, P[0], P[1] + .03, P[2], 0], [.92, ...P, 0], [1, ...P, 0]]);
    h.tl = K(u, [0, 0, .16, -.35, .82, -.35, 1, 0]); h.up = K(u, [0, 0, .1, .15, .9, .15, 1, 0]); h.ex = u > a && u < z && f > .38 && f < .9 ? 'round' : null; h.see.mg = u > .42; for (let j = 0; j < n; j++) if (e.at(a + (z - a) * (j + .85) / n)) clank(e.G, 'shell', e.p); if (e.at(.12)) { clank(e.G, 'back', e.p); if (e.empty) e.shells(1); } if (e.at(.92)) { clank(e.G, 'shut', e.p); e.jolt(.10); }
  },
  // barrels that break open
  brk(h, g, u, e) {
    const v = h.mv.br.userData.v, L = h.L0, d = g.st === 'pistol' && g.m < 2 ? .75 : .62; h.brk = K(u, [.06, 0, .20, 1, .72, 1, .80, -.02, .84, 0]); const A = -h.brk * d, C = Math.cos(A), S = Math.sin(A), at = (x, y) => [v[0] + (x - v[0]) * C - (y - v[1]) * S, v[1] + (x - v[0]) * S + (y - v[1]) * C], br = at(v[0] - .004, .056), out = at(v[0] - .10, .060), fg = at(L[0] || .08, L[1] || .02); h.brA = A;
    way(h.lp, u, [[0, ...L, 0], [.05, ...L, 0], [.20, fg[0], fg[1], L[2] || 0, 0], [.30, fg[0], fg[1], 0, 0], [.42, out[0], out[1], 0, 1], [.48, out[0], out[1], 0, 1], [.58, out[0], out[1], 0, 0], [.67, br[0], br[1], 0, 0], [.73, fg[0], fg[1], L[2] || 0, 0], [.82, ...L, 0], [1, ...L, 0]]); h.tl = K(u, [0, 0, .15, .35, .72, .35, .9, 0]); h.up = K(u, [0, 0, .2, .30, .72, .30, .80, -.10, .9, 0]); h.ex = u > .46 && u < .665 ? 'shell' : null; h.exa = A; if (e.at(.10)) clank(e.G, 'out', e.p); if (e.at(.20)) e.shells(g.dbl ? 2 : 1); if (e.at(.66)) clank(e.G, 'shell', e.p); if (e.at(.79)) { clank(e.G, 'shut', e.p); e.jolt(.18); }
  },
  // a belt gun: cover up, old box off, new one on, belt across, cover down, handle back
  belt(h, g, u, e) {
    const B = g.mb, L = h.L0, cv = [-.03, .100, -.01], z = -.02; h.cov = K(u, [.08, 0, .17, 1, .70, 1, .78, 0]); way(h.lp, u, [[0, ...L, 0], [.08, ...cv, 0], [.17, .02, .18, z, 0], [.27, ...B, z, 0], [.33, B[0], B[1] - .10, z, 0], [.43, B[0], B[1] - .12, z, 1], [.47, B[0], B[1] - .12, z, 1], [.57, B[0], B[1] - .08, z, 0], [.61, ...B, z, 0], [.66, .06, .105, z, 0], [.70, .02, .18, z, 0], [.78, ...cv, 0], [.85, .01, .050, .03, 0], [.90, -.05, .050, .03, 0], [.93, -.05, .056, .03, 0], [1, ...L, 0]]);
    h.see.mg = !(u > .33 && u < .45); h.carry = u > .27 && u < .61 && h.see.mg ? 'mg' : null; h.base = [B[0], B[1], z]; h.tl = K(u, [0, 0, .1, .35, .8, .35, 1, 0]); h.up = K(u, [0, 0, .1, .2, .8, .2, 1, 0]); h.chp = K(u, [.85, 0, .90, 1, .915, 1, .93, 0]); if (e.at(.12)) clank(e.G, 'out', e.p); if (e.at(.32)) { e.fall('mg'); clank(e.G, 'out', e.p); } if (e.at(.60)) { clank(e.G, 'in', e.p); e.jolt(.08); } if (e.at(.655)) clank(e.G, 'spin', e.p); if (e.at(.77)) { clank(e.G, 'shut', e.p); e.jolt(.12); } if (e.at(.88)) clank(e.G, 'back', e.p); if (e.at(.92)) clank(e.G, 'shut', e.p);
  },
  // a rocket goes in from the front
  rkt(h, g, u, e) { const L = h.L0, m = [g.mz[0] - .16, g.mz[1] - .02, -.03]; way(h.lp, u, [[0, ...L, 0], [.22, m[0], m[1], m[2], 1], [.30, m[0], m[1], m[2], 1], [.55, m[0] + .24, m[1], m[2], 0], [.78, ...m, 0], [.84, m[0] + .02, m[1], m[2], 0], [1, ...L, 0]]); h.see.ro = u > .30; h.carry = h.see.ro && u < .78 ? 'ro' : null; h.base = m; h.tl = K(u, [0, 0, .2, .2, .8, .2, 1, 0]); h.up = K(u, [0, 0, .25, -.35, .78, -.35, 1, 0]); if (e.at(.28)) clank(e.G, 'grab', e.p); if (e.at(.60)) clank(e.G, 'back', e.p); if (e.at(.775)) { clank(e.G, 'in', e.p); e.jolt(.12); } },
  // powder, ball, ramrod, hammer
  ram(h, g, u, e) {
    const L = h.L0, x = g.mz[0], y = g.mz[1], q = Math.min(.24, x * .6), r = K(u, [.34, 0, .44, 1, .50, 1, .58, .25, .64, 1, .70, .25, .75, 1, .80, 1, .90, 0]); way(h.lp, u, [[0, ...L, 0], [.14, x - .10, y, -.05, 1], [.22, x + .02, y + .01, -.01, 0], [.30, x + .02, y + .005, -.01, 0], [.36, x - .03, y - .025, -.02, 0], [.44, x + q, y, -.01, 0], [.50, x + q, y, -.01, 0], [.58, x + .02, y, -.01, 0], [.64, x + q * .9, y, -.01, 0], [.70, x + .02, y, -.01, 0], [.75, x + q * .9, y, -.01, 0], [.88, x - .04, y - .02, -.02, 0], [1, ...L, 0]]);
    h.tl = K(u, [0, 0, .15, .15, .9, .15, 1, 0]); h.up = K(u, [0, 0, .15, .85, .84, .85, 1, 0]); h.rr = r; h.ex = u > .16 && u < .33 ? 'horn' : null; if (e.at(.18)) clank(e.G, 'grab', e.p); if (e.at(.38)) clank(e.G, 'back', e.p); if (e.at(.57) || e.at(.69)) clank(e.G, 'shell', e.p); if (e.at(.96)) clank(e.G, 'tick', e.p);
  },
  // everything else: a slap on the side and it is full again
  slap(h, g, u, e) { const L = h.L0, m = g.mg || [0, -.06]; way(h.lp, u, [[0, ...L, 0], [.20, m[0], m[1] - .02, -.03, 0], [.36, m[0], m[1] - .08, -.03, 1], [.44, m[0], m[1] - .08, -.03, 1], [.60, m[0], m[1] - .05, -.03, 0], [.66, m[0], m[1] - .012, -.03, 0], [.72, m[0], m[1] - .03, -.03, 0], [1, ...L, 0]]); h.tl = K(u, [0, 0, .15, .8, .75, .8, 1, 0]); h.up = K(u, [0, 0, .2, .4, .66, .6, 1, 0]) * .4; if (e.at(.20)) clank(e.G, 'out', e.p); if (e.at(.65)) { clank(e.G, 'in', e.p); e.jolt(.1); } if (e.at(.85)) clank(e.G, 'tick', e.p); }
};
export const kindOf = g => g.rk || (g.fn === 'rocket' || g.fn === 'nuke' || g.fn === 'bolt' ? 'rkt' : 'slap');

const TMP = [0, 0, 0, 0];
/** every frame, before the body moves: hands and pieces. e: { G, load, was, p, empty, had, fill, fall, shells, jolt } */
export function work(h, g, dt, e) {
  h.lp ||= [0, 0, 0, 0]; h.see ||= {}; h.L0 ||= g.L ? [g.L[0], g.L[1], g.L[2] || 0] : L0; const M = h.mv; if (M?.ch && h.chx === undefined) { const q = M.ch.geometry; q.computeBoundingBox(); const x = q.boundingBox; h.chx = (x.min.x + x.max.x) / 2; h.chy = (x.min.y + x.max.y) / 2 + .004; h.chz = x.min.z < -.02 ? x.min.z - .006 : 0; }
  h.cyc = (h.cyc ?? 9) + dt; const u = e.load, cyc = h.cyc; h.ex = h.carry = null; h.see.mg = h.see.ro = true; h.pull = h.pump = h.lev = h.bolt = h.brk = h.cov = h.swing = h.push = h.rr = h.chp = h.brA = 0; h.tl = h.up = h.rw = 0; h.lk = 0;
  if (u > 0) { h.lw = Math.min(1, u * 14, (1 - u) * 14); KIND[M ? kindOf(g) : 'slap'](h, g, u, e); } else {
    h.lw = 0; const L = h.L0; for (let i = 0; i < 3; i++) h.lp[i] = L[i]; h.lp[3] = 0; if (kindOf(g) === 'rkt' && e.n <= 0) h.see.ro = false; const T = Math.min(.95, 60 / g.r * .92);
    /* after a shot: by itself, or worked by hand */
    if (g.bt && cyc < T + .02) { const x = cyc / T; if (M?.pu) { h.pump = K(x, [.18, 0, .42, 1, .50, 1, .80, 0]); h.tl = K(x, [.1, 0, .35, .3, .8, 0]); if (e.on(.24 * T)) clank(e.G, 'back', e.p); if (e.on(.66 * T)) clank(e.G, 'shut', e.p); if (e.on(.40 * T)) e.shells(1); } else if (M?.le) { h.lev = K(x, [.15, 0, .42, 1, .50, 1, .80, 0]); if (e.on(.25 * T)) clank(e.G, 'back', e.p); if (e.on(.68 * T)) clank(e.G, 'shut', e.p); if (e.on(.38 * T)) e.shells(1); } else if (M?.bo) { h.rw = K(x, [.12, 0, .24, 1, .80, 1, .94, 0]); h.bolt = K(x, [.24, 0, .32, .25, .48, 1, .54, 1, .70, .25, .78, 0]); h.tl = K(x, [.15, 0, .35, -.3, .75, -.3, .95, 0]); if (e.on(.36 * T)) clank(e.G, 'back', e.p); if (e.on(.72 * T)) clank(e.G, 'shut', e.p); if (e.on(.46 * T)) e.shells(1); } h.lw = h.pump ? 1 : 0; }
    else if (M?.sl && !g.bt) { const t = Math.min(.085, 60 / g.r * .8); h.pull = cyc < t ? K(cyc / t, [0, 0, .28, 1, .42, 1, 1, 0]) : e.n <= 0 && !M.ch ? 1 : 0; }
  }
  if (h.pump) { h.lp[0] = h.L0[0] - .085 * h.pump; h.lp[1] = h.L0[1]; h.lp[2] = h.L0[2]; h.lp[3] = 0; }
  /* the hand that shoots leaves the grip for the bolt */
  const rp = h.rp ||= [0, 0, 0]; if (h.rw > 0) { const o = .07 * clamp((h.bolt - .25) / .75), l = clamp(h.bolt * 4) * H * .8; rp[0] = (-.052 - o) * h.rw; rp[1] = (.058 + Math.sin(l - .9) * .040 + .01) * h.rw; rp[2] = (.030 + Math.cos(l - .9) * .018) * h.rw; } else { rp[0] = rp[1] = rp[2] = 0; if (h.lev) { rp[0] = .030 * h.lev; rp[1] = -.050 * h.lev; } }
  if (!M) return; const tr = g.st === 'pistol' ? .030 : .042; put(M.sl, 0, -tr * h.pull); if (M.ch) put(M.ch, 0, -(h.chp || (h.pull > 0 && !u && !g.ch0 ? 0 : 0)) * .055); if (M.pu) { put(M.pu, 0, -.085 * h.pump); if (M.sl) put(M.sl, 0, -.052 * h.pump); } if (M.le) { put(M.le, -h.lev * .95); if (M.sl) put(M.sl, 0, -.040 * h.lev); }
  if (M.bo) { const v = M.bo.userData.v, a = clamp(h.bolt * 4) * H * .8, o = .075 * clamp((h.bolt - .25) / .75); M.bo.rotation.x = -a; M.bo.position.set(-o, v[1] - v[1] * Math.cos(a), v[1] * Math.sin(a)); }
  if (M.tr) put(M.tr, cyc < .10 ? .30 * (1 - cyc / .10) : 0); if (M.ha) put(M.ha, u > 0 && kindOf(g) !== 'ram' ? 0 : cyc < .05 ? -.75 : cyc < .16 ? -.75 * (1 - (cyc - .05) / .11) : 0); if (M.br) put(M.br, h.brA || 0); if (M.co) put(M.co, -h.cov * 1.15);
  if (M.cy) { const v = M.cy.userData.v; h.sv = (h.sv || 0) * Math.exp(-dt * 6); h.cy += h.sv * dt; const n = h.cyn || 0; h.cya = (h.cya || 0) + ((n * Math.PI / 3) - (h.cya || 0)) * (1 - Math.exp(-dt * 30)); const a = h.cya + h.cy, s = h.swing * 1.45, ox = v[1] - .026, C = Math.cos(a), S = Math.sin(a); /* spins on its own axis, swings out to the left on the crane */ M.cy.rotation.x = a; const py = v[1] - v[1] * C, pz = -v[1] * S; const ry = v[1] - ox, sy = ox + ry * Math.cos(s) - v[1], sz = -ry * Math.sin(s); M.cy.position.set(0, py + sy, pz + sz); }
  if (M.rr) { const x = h.rr; put(M.rr, 0, x > 0 ? x * Math.min(.24, g.mz[0] * .6) + .03 : 0, x > 0 ? Math.min(1, x * 5) * (g.mz[1] - (g.st === 'pistol' ? .0385 : .0290)) : 0); }
  for (const k of ['mg', 'ro']) if (M[k]) { M[k].visible = h.see[k] !== false; if (h.carry !== k) { M[k].position.set(0, 0, 0); } }
}
/** after the arms are solved: what the left hand carries goes along with it */
export function follow(h) {
  const p = h.lg, M = h.mv; if (!M || !p) return; if (h.carry && M[h.carry]) M[h.carry].position.set(p[0] - h.base[0], p[1] - h.base[1], p[2] - h.base[2]);
  const k = h.ex, x = h.xm; if (x && x.userData.k !== k) { x.removeFromParent(); h.xm = null; } if (k) { if (!h.xm) { const m = h.xm = new THREE.Mesh(extra(k), h.grp.children[0].material); m.userData.k = k; h.grp.add(m); } const o = h.xm; o.position.set(p[0] + .022, p[1] + .014, p[2] + .006); o.rotation.set(0, 0, k === 'horn' ? -.6 : h.brA || 0); }
}

/** old magazines that fall to the ground */
export class Drops {
  constructor(G) { this.G = G; this.l = []; }
  add(h, k) { const G = this.G, s = h.mv?.[k]; if (!s) return; s.updateWorldMatrix(true, false); const m = new THREE.Mesh(s.geometry, s.material); s.matrixWorld.decompose(m.position, m.quaternion, m.scale); const q = s.geometry; q.computeBoundingBox(); const c0 = q.boundingBox.getCenter(V3()), off = c0.clone(); m.castShadow = true; const g = new THREE.Group(); g.position.copy(c0.applyMatrix4(s.matrixWorld)); g.quaternion.copy(m.quaternion); g.scale.copy(m.scale); m.position.copy(off).negate(); m.quaternion.identity(); m.scale.set(1, 1, 1); g.add(m); G.scene.add(g); if (this.l.length > 5) this.l.shift().g.removeFromParent(); this.l.push({ g, v: V3(rr(-.3, .3), -.4, rr(-.3, .3)), w: V3(rr(-3, 3), rr(-2, 2), rr(-5, 5)), t: 0, r: Math.max(.008, (q.boundingBox.max.z - q.boundingBox.min.z) / 2 * m.scale.x * (h.big || 1)) }); }
  step(dt) {
    const G = this.G; for (let i = this.l.length - 1; i >= 0; i--) { const q = this.l[i]; q.t += dt; if (q.t > 25) { q.g.removeFromParent(); this.l.splice(i, 1); continue; } if (q.rest) continue; const p = q.g.position; q.v.y -= 9.8 * (G.gravity ?? 1) * dt; p.addScaledVector(q.v, dt); q.g.rotation.x += q.w.x * dt; q.g.rotation.y += q.w.y * dt; q.g.rotation.z += q.w.z * dt; const y = q.y ??= G.phys.ground(p.x, p.z, p.y, .2); if (p.y < y + q.r) { p.y = y + q.r; if (!q.hit) { q.hit = 1; clankDrop(G, p); q.v.y *= -.22; q.v.x *= .5; q.v.z *= .5; q.w.multiplyScalar(.4); } else { q.lay = 1; q.v.set(0, 0, 0); } } if (q.lay) { /* tips over onto its flat side */ const e = q.g.rotation, a = 1 - Math.exp(-dt * 14); const X = Math.round((e.x - H) / Math.PI) * Math.PI + H; e.x += (X - e.x) * a; e.z += (0 - e.z) * a * (Math.abs(e.z) < 3 ? 1 : 0); if (Math.abs(X - e.x) < .01) q.rest = 1; } }
  }
}
const clankDrop = (G, p) => { const A = G.audio; if (A?.on) { A.noise(A.nb, .06, 1900, 900, .22, 'bandpass', 1.6, p, 0, .001); A.tone(560, 520, .07, .05, 'triangle', p); A.noise(A.nb, .04, 2300, 1100, .10, 'bandpass', 1.6, p, .11, .001); } };
