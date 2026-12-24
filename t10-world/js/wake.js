// How the dead wake up. Three ways: arms and neck shake, the eyes open, a growl, then slowly up on the feet. Also the eyelids of everybody.
import { V3, clamp, lerp } from './util.js';
import { Rag, poseOf } from './ragdoll.js';
const R = Math.random, S = Math.sin, abs = Math.abs, st = (x, a, b) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, hump = (t, a, b, c, d) => st(t, a, b) * (1 - st(t, c, d)), hit = (t, a) => t < a ? 0 : Math.min(1, (t - a) * 16) * Math.exp((a - t) * 3.4);

/** eyes: closed for whoever is dead or sleeps, everybody else blinks now and then. shut: 0 .. 1, near: close enough to see a blink */
export function eyelids(n, b, dt, shut, near) {
  if (b.t.cr) return; let w = shut; if (!shut && near) { n.bl = (n.bl ?? R() * 4) - dt; if (n.bl < .13) { w = 1; if (n.bl < 0) n.bl = R() < .15 ? .4 : 2 + R() * 4.5; } } const v = b.lda || 0, s = dt * (shut ? 1.6 : 11), x = v < w ? Math.min(w, v + s) : Math.max(w, v - s); if (x !== v) b.lid(x);
}

/** every way: up (second it starts to get up), run(t, s, w): fills in the shaking body s, gives back [eyelids, mouth], speed(k, t): how fast it gets up, k 0 .. 1, cry: [second, sound] */
export const WAYS = [
  /* 1: arms and neck jitter a bit, then the eyes open, it growls and gets up slowly */
  { up: 6, cry: [[1.35, 'bones'], [3.95, 'growl'], [6.3, 'groan'], [10.5, 'growl']], speed: k => lerp(.34, .56, st(k, .05, .5)),
    run(t, s, w) { s.r = .12 * hump(t, .15, .35, .95, 1.2); s.a = .24 * hump(t, 1.3, 1.6, 2.9, 3.5) + .07 * st(t, 3.4, 4); s.n = .05 * hump(t, .4, .6, .95, 1.2) + .17 * hump(t, 1.4, 1.7, 3, 3.7) + .035 * st(t, 3.4, 4); s.lift = .55 * st(t, 3.9, 5.3); s.turn = w.look * .8 * st(t, 4.2, 5.6); s.tilt = .12 * S(t * 1.4) * st(t, 4, 5);
      return [1 - st(t, 3.1, 3.95) + .4 * abs(S(t * 17)) * hump(t, 2.7, 2.9, 3.4, 3.9), .36 * hump(t, 3.9, 4.35, 5.7, 6.8) * (.85 + .15 * S(t * 37)) + .07 * st(t, 6, 7)]; } },
  /* 2: the whole body jolts, the back arches, legs kick. the eyes snap wide open, teeth chatter, the neck cracks to the side and stays there while it gets up */
  { up: 6.2, cry: [[.9, 'jolt'], [1.95, 'jolt'], [2.6, 'jolt'], [3.35, 'gasp'], [3.75, 'growl'], [4.9, 'crack'], [6.4, 'growl'], [12.2, 'crack']], speed: k => k < .24 ? .62 : lerp(.16, .6, st(k, .27, .55)),
    run(t, s, w) { const j = hit(t, .9) * .75 + hit(t, 1.95) + hit(t, 2.6) * .7, c = hump(t, 2.8, 3, 4.6, 5.4); s.arch = .95 * j; s.kick = .42 * j; s.a = .05 * st(t, 0, .4) + .42 * j + .13 * c; s.n = .05 + .12 * j + .17 * hump(t, 2.9, 3.05, 3.4, 3.6) + .05 * c; s.turn = w.look * 1.05 * st(t, 3.55, 3.72); s.lift = .34 * st(t, 3.55, 3.75); s.tilt = w.side * .55 * st(t, 4.9, 4.98) * (1 - st(t, 12.2, 12.3));
      return [t < 3.35 ? 1 - .3 * j : 1 - 1.3 * st(t, 3.35, 3.43) + .3 * st(t, 6, 8), .20 * hit(t, 3.35) + .06 + c * (t > 3.4 ? 1 : 0) * .24 * abs(S(t * 22)) + .34 * hump(t, 5.6, 5.9, 7, 8)]; } },
  /* 3: one hand claws at the ground, the head rolls from side to side, a long rattle, heavy eyelids. the head comes up first and it gets up in jerks */
  { up: 7, cry: [[.7, 'scratch'], [1.5, 'rattle'], [2, 'scratch'], [3.3, 'scratch'], [4.65, 'growl'], [7.2, 'growl'], [8.6, 'bones'], [11, 'groan']], speed: (k, t) => (k < .85 ? .1 + 1.0 * st(S(t * 2.7), .1, .75) : .55),
    run(t, s, w) { const c = hump(t, .4, .9, 4.2, 4.9); s.claw = .42 * S((t - .7) * 4.83) * c; w.fist = c * (.5 - .5 * Math.cos((t - .7) * 4.83)); s.a = .06 * st(t, .3, 1) + .19 * hump(t, 2.1, 2.3, 3.4, 3.8) + .10 * hump(t, 7, 8, 13, 15); s.n = .03 + .10 * hump(t, 1.9, 2.2, 3.5, 4); s.turn = .6 * S(t * 1.35) * hump(t, .8, 1.7, 4, 5) + w.look * .8 * st(t, 4.6, 5.8); s.lift = .66 * st(t, 4.5, 6.2); s.tilt = -w.side * .3 * st(t, 4.4, 5.4);
      return [1 - .5 * hump(t, 2.2, 3, 3.3, 3.7) - st(t, 4.1, 4.6), .20 * st(t, 1.4, 3) * (1 - st(t, 6.6, 8)) + .24 * hump(t, 4.6, 4.9, 6, 7) + .02 * S(t * 41) * hump(t, 1.5, 2, 6, 7) + .06 * st(t, 7, 8)]; } },
];

/** a dead body begins to move. k: 0, 1, 2 or nothing: another way than the last one */
export function wake(U, n, k, z0, b0 = 0) {
  const G = U.G, b = n.body; if (!n.rag) n.rag = b.rag = new Rag(G, b, n.s, { v: V3(), tone: .05, ent: n }); const l = n.rag.lie(); G.crowd.getup(n, true); if (!(k >= 0 && k < 3)) k = U.way = ((U.way ?? (R() * 3 | 0)) + 1 + (R() * 2 | 0)) % 3; else U.way = k;
  const w = n.wk = { k, t: 0, c: 0, name: l.side ? l.side > 0 ? 'getupb' : 'getupf' : 'stand', look: .5, side: R() < .5 ? -1 : 1, hx: S(l.head), hz: Math.cos(l.head), fist: 0, z0, z1: [...n.sk], b0, b1: b.blood, sf: 0 }; if (z0) { n.sk = [...z0]; b.setBlood(b0); G.gore.look(n); } b.stir = { t: 0, s: R() * 6 }; b.bite = null; if (b.lda === undefined || b.lda < .5) b.lid(.96);
  /* it will look at somebody who is alive */
  let q = null, d = 14; for (const m of G.crowd.list) if (m !== n && m.hp > 0 && !m.zombie && !m.hidden && Math.abs(m.p.y - n.p.y) < 3) { const e = Math.hypot(m.p.x - n.p.x, m.p.z - n.p.z); if (e < d) { d = e; q = m; } } if (!q && Math.hypot(G.player.p.x - n.p.x, G.player.p.z - n.p.z) < 14) q = G.player;
  if (q) { const Q = poseOf(b).q, x = q.p.x - n.p.x, z = q.p.z - n.p.z, c = Math.cos(n.ry), s = S(n.ry), v = V3(x * c - z * s, .6, x * s + z * c), r = { x: Q[20], y: Q[21], z: Q[22], w: Q[23] }, h = V3(0, 1, 0).applyQuaternion(r), f = V3(0, 0, 1).applyQuaternion(r); w.look = clamp(Math.atan2(V3().crossVectors(f, v).dot(h), f.dot(v)), -.95, .95); if (abs(w.look) > .2) w.side = Math.sign(w.look); }
}
/** nothing left of it: shot, cured, picked up... */
export function calm(n) { const b = n.body, w = n.wk; n.wk = null; if (w?.z0 && n.zombie) { n.sk = w.z1; n.C.G.gore.look(n); } b.stir = null; if (!b.bite) b.jaw(0); b.grip(0, 0); if (n.hp > 0) b.lid(0); }

/** it lies there and moves */
export function waking(U, n, dt) {
  const w = n.wk, b = n.body, W = WAYS[w.k]; frame(U, n, dt, 1); if (w.t < W.up) return; n.time = 40;
  if (n.crawl) { calm(n); b.jaw(.1); n.state = 'zombie'; b.play('crawl', 1.3, .7); return; } b.play(w.name, w.name === 'stand' ? 1.2 : 1, .3, true); n.state = 'getup'; if (w.name === 'stand') n.time = -2;
}
/** and gets on its feet */
export function rising(U, n, dt) { const w = n.wk, a = n.body.anim, D = a.a.dur; if (w.name !== 'stand') a.sp = WAYS[w.k].speed(clamp(a.at / D), w.t); frame(U, n, dt, w.name === 'stand' ? 1 - st(-n.time, 2, 3.8) : 1 - st(a.at, D - 1.5, D - .45)); }
function frame(U, n, dt, k) {
  const w = n.wk, b = n.body, s = b.stir, W = WAYS[w.k]; if (!s) return; w.t += dt; s.t += dt; const [lid, jaw] = W.run(w.t, s, w), g = n.crawl ? 1 - st(w.t, W.up - .7, W.up) : 1; k *= g; s.lift *= (w.name === 'getupf' ? 1.5 : 1) * (1 - .8 * st(w.t, W.up + 1.5, W.up + 5)); for (const q of ['a', 'r', 'n', 'lift', 'turn', 'tilt', 'arch', 'kick', 'claw']) if (s[q]) s[q] *= k; b.lid(clamp(lid, -.35, 1)); b.jaw(Math.max(0, jaw)); if (w.k === 2) { b.grip(w.fist * .9, w.fist * .3); }
  /* the skin turns pale while it shakes */
  if (w.z0 && w.t < 3.2 && (w.sf -= dt) < 0) { const x = st(w.t, .2, 2.9); w.sf = .08; n.sk = w.z1.map((v, i) => lerp(w.z0[i], v, x)); b.setBlood(lerp(w.b0, w.b1, x)); U.G.gore.look(n); }
  while (w.c < W.cry.length && w.t >= W.cry[w.c][0]) { const c = W.cry[w.c++][1]; if (c === 'groan') U.G.audio?.voice(n, 'groan'); else U.sound(n, c); if (c === 'jolt' && n.d < 25) U.G.audio?.thud(.35, n.p); }
}
