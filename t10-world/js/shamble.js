// How the dead walk: ten ways (recorded, made by tools/build_walks.py), everybody has their own. And where they look.
import { V3, clamp } from './util.js';
const R = Math.random, rr = (a, z) => a + (z - a) * R();
/** v: how fast it likes to go [m/s], reach: how far both arms come up when somebody is close, tw: seconds between two twitches, eye: how well the head follows somebody */
export const GAITS = [
  { v: .73, reach: .6, tw: 6, eye: .7 },     // its whole back rolls with every step
  { v: .47, reach: .45, tw: 7, eye: .75 },   // drags a leg behind
  { v: .73, reach: 0, tw: 8, eye: .8 },      // both arms out in front
  { v: .70, reach: 0, tw: 5, eye: .65 },     // one arm reaches, the other hangs dead
  { v: .46, reach: .5, tw: 7, eye: .7 },     // falls onto its good leg, the head hangs
  { v: .88, reach: .4, tw: 6, eye: .85 },    // bent double, the arms swing below
  { v: .80, reach: 0, tw: 4, eye: .95 },     // low on the ground, claws in front
  { v: .78, reach: .35, tw: 6, eye: .6 },    // hangs to one side
  { v: .44, reach: .5, tw: 6, eye: .5 },     // staggers, nearly falls over
  { v: .68, reach: 0, tw: 1.7, eye: .75 },   // stiff and in jerks, bent wrists
];
/** its own walk: one that nobody close to it has */
export function gaitOf(n) {
  if (n.zw === undefined) { const u = new Float32Array(10); for (const m of n.C.list) if (m !== n && m.zombie && m.zw !== undefined) { const d = Math.hypot(m.p.x - n.p.x, m.p.z - n.p.z); u[m.zw] += d < 15 ? 3 : d < 50 ? 1 : .2; } let b = 0, bs = 1e9; for (let i = 0; i < 10; i++) { const s = u[i] + R() * .9; if (s < bs) { bs = s; b = i; } } n.zw = b; } return GAITS[n.zw];
}
/** the living person who is closest, you too */
export function nearest(U, n, far = 30) {
  const P = U.G.player; let q = null, d = far; const see = (m, k) => { if (Math.abs(m.p.y - n.p.y) > 4) return; const e = Math.hypot(m.p.x - n.p.x, m.p.z - n.p.z) - (m === n.sees ? .5 : 0); if (e < d) { d = e; q = m; } };
  for (const m of U.G.crowd.list) if (m !== n && m.hp > 0 && !m.zombie && !m.hidden && !m.gone && !m.wk) see(m); if (!P.dead && !P.invisible) see(P); return q;
}
/** the head turns to somebody. w: how much, q: who (or nobody) */
export function watch(n, q, w, dt, idle = 0) {
  const b = n.body, g = b.gaze ||= { w: 0, cw: 0, p: null, c: null, tw: rr(1, 5), h: 9, a: 0, y: 0, t: R() * 50, i: 0, ci: 0, ev: 6 }; g.w = q ? w : 0; g.i = idle; if (!q) return; const k = 1 / (n.s * b.k), x = q.p.x - n.p.x, z = q.p.z - n.p.z, c = Math.cos(n.ry), s = Math.sin(n.ry), low = q.hp <= 0 || q.dead || q.state === 'fall' || q.rag; const h = low ? .15 : (q.t?.height || q.h || 1.75) * .93 * (q.s || 1);
  (g.p ||= [0, 0, 0])[0] = (x * c - z * s) * k; g.p[1] = (q.p.y + h - n.p.y) * k; g.p[2] = (x * s + z * c) * k;
}
/** just stood up: it stares at the closest person and turns to them with small steps, then it goes. true: still busy with that */
export function stare(U, n, dt) {
  if (!(n.stare > 0)) return false; n.stare -= dt; n.sp = 0; if (n.crawl) { n.stare = 0; return false; } U.G.crowd.land(n, dt); if (!n.sees || n.sees.hp <= 0 || n.sees.gone || n.sees.zombie || (n.st_ = (n.st_ || 0) - dt) < 0) { n.sees = nearest(U, n); n.st_ = .4; } const q = n.sees, b = n.body; watch(n, q, 1, dt, 1); b.overlay(null); if (!q) { b.play('stand', .7); return true; }
  let a = Math.atan2(q.p.x - n.p.x, q.p.z - n.p.z) - n.ry; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > (n.tn ? .15 : .55)) { n.tn = 1; n.stare = Math.max(n.stare, .5); const v = clamp(Math.abs(a) * 1.5, .5, 1.25); n.ry += Math.sign(a) * Math.min(Math.abs(a), v * dt); b.play('zw' + n.zw, .6, .75); } else { n.tn = 0; b.play('stand', .8); } return true;
}
