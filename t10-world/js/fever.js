// How a sick person becomes one of the dead: a chill, a fever, veins that crawl out of the bite, blood, cramps that bend the bones, the last breath. And after a while the fingers move.
import { V3, clamp } from './util.js';
import { poseOf } from './ragdoll.js';
import { mouthAt } from './bite.js';
import { joints } from './guns.js';
const R = Math.random, S = Math.sin, rr = (a, z) => a + (z - a) * R(), pick = a => a[R() * a.length | 0], st = (x, a, b) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, hump = (t, a, b, c, d) => st(t, a, b) * (1 - st(t, c, d)), M = V3(), F = V3(), JL = new Float32Array(66);
const BUSY = new Set(['woozy', 'fall', 'dead', 'getup', 'zombie', 'dying', 'held', 'sick', 'frozen', 'wake']);
/** what it does on its knees before it dies, one after the other */
const CHANGE = ['knees', 'fours', 'arch', 'fours', 'arch'], ONCE = new Set(['cough', 'sneeze', 'vomit', 'knees', 'arch']), LOOP = new Set(['hurtlean', 'sickbelly', 'sickhead', 'fever', 'chill', 'holdL', 'holdR', 'cramp', 'fours']);

/** the skin follows the illness. red and wet first; then the veins and the pale skin, from the bite (or from the heart) through the whole body; the eyes get bloodshot, and cloudy when it is dead */
export function skin(G, n) {
  const f = n.inf ? n.inf.t / n.inf.T : 1, z = n.sk ||= [0, 0, 0, 0], b = n.body; z[0] = st(f, .18, .74) * .9 + .1 * st(f, .88, 1); z[1] = st(f, .09, .36); z[2] = st(f, .05, .22) * (1 - st(f, .88, .98)); z[3] = (.5 * st(f, .24, .56) + .5 * st(f, .78, 1)) * .97;
  if (b.jp) { const o = b.from ||= [0, b.jp[10] - b.floor * 0, b.jp[11] + .05, 0]; o[3] = .03 + .42 * clamp((f - .07) / .35) + .56 * clamp((f - .42) / .24) + 1.7 * clamp((f - .66) / .24); } G.gore.look(n);
}
/** after ten to twelve minutes the strength is gone: from then on it drags itself along. 0 for fresh, 1 for hardly any strength left */
export function tired(n) { const i = n.inf; if (n.tw0) return .6; if (!i || n.zombie || n.hp <= 0) return 0; const a = Math.min(600 + 120 * ((n.seed * 7.31 % 1 + 1) % 1), i.T * .42), t = i.fake ? 0 : i.t; return t < a ? 0 : .25 + .75 * clamp((t - a) / Math.max(1, i.T * .8 - a)); }
/** which of the three ways it walks, and how fast */
export const tiredWalk = n => 'wtired' + (n.tw ??= 1 + (Math.abs(n.nr ?? n.seed * 997) | 0) % 3);
/** healthy again, or something else now: no more shaking */
export function over(n) { const b = n.body; n.fc = null; n.sa = null; if (b.stir && !n.wk) b.stir = null; b.from = null; b.grip?.(0, 0); if (!b.bite) b.jaw?.(0); }
/** where the mouth is, and which way it looks */
function lips(n, p, d) { const b = n.body; if (!b.mo) { joints(b, JL); d.set(S(n.ry), -.1, Math.cos(n.ry)); return p.set(JL[15], JL[16], JL[17]).addScaledVector(d, .13 * n.s); } const q = poseOf(b).q; b.body.updateWorldMatrix(true, false); mouthAt(b, poseOf(b), p); d.set(2 * (q[20] * q[22] + q[23] * q[21]), 2 * (q[21] * q[22] - q[23] * q[20]), 1 - 2 * (q[20] * q[20] + q[21] * q[21])).transformDirection(b.body.matrixWorld); return p; }

/** it does something for a while */
export function act(U, n, k) {
  const G = U.G, b = n.body, i = n.inf; if (k === 'first') { if (n.room) G.rooms.free(n); if (R() < .26 && !n.bitten) { i.next = 9; G.crowd.sleep(n, rr(7, 12)); return; } if (!BUSY.has(n.state)) { n.state = 'sick'; n.path = null; } i.next = rr(3, 6); n.sa = i.at ? i.at > 0 ? 'holdL' : 'holdR' : pick(['sickbelly', 'sickhead']); n.st = 0; b.overlay(null); G.audio?.voice(n, 'groan'); return; }
  n.sa = k; n.st = 0; i.v = 0; i.c = 0; if (ONCE.has(k)) { b.play(k, k === 'arch' ? .3 : .2, 1, true); i.next = b.anim.a.dur + (k === 'vomit' ? .3 : 0); if (k === 'cough' || k === 'sneeze') { U.sound(n, k); spread(U, n, k); } else if (k === 'vomit') U.sound(n, k); } else i.next = k === 'walk' ? tired(n) ? rr(9, 18) : rr(4, 9) : k === 'fours' ? rr(3.4, 5) : rr(2.6, 5); if (k === 'chill') U.sound(n, 'chatter'); if (R() < .3 && LOOP.has(k)) G.audio?.voice(n, 'groan');
}
/** what comes next */
function next(U, n, f) {
  const i = n.inf, h = i.at ? i.at > 0 ? 'holdL' : 'holdR' : null; if (f > .72) { const k = CHANGE[i.k = Math.min(CHANGE.length - 1, (i.k ?? -1) + 1)]; if (i.k === 4 && n.sa === 'arch') { i.k = 1; return act(U, n, 'fours'); } return act(U, n, k); }
  if (f > .42 && !(i.vom >= 1) || f > .55 && i.vom < 2 || f > .65 && i.vom < 3) { i.vom = (i.vom || 0) + 1; n.wd = undefined; return act(U, n, 'vomit'); }
  if (tired(n) && f < .72 && n.sa !== 'walk' && R() < .8) return act(U, n, 'walk'); act(U, n, pick(f < .13 ? [h || 'sickbelly', 'sickhead', 'sickbelly', 'walk', 'chill'] : f < .34 ? ['chill', 'chill', 'cough', 'cough', 'sneeze', 'walk', h || 'fever'] : f < .56 ? ['cough', 'walk', 'walk', 'fever', 'chill', h || 'sickhead'] : ['walk', 'cramp', 'cramp', 'cough', 'fever']));
}
/** somebody close breathes it in: 4 times out of 10 */
function spread(U, n, k) {
  const G = U.G; G.fx.task(k === 'sneeze' ? .68 : .4, null, () => {
    if (n.gone || !n.inf) return; lips(n, M, F); const f = n.inf.t / n.inf.T; for (let i = 0; i < (k === 'sneeze' ? 16 : 7); i++) G.fx.soft.add({ x: M.x + F.x * .03, y: M.y, z: M.z + F.z * .03, vx: F.x * rr(1, 3.4) + rr(-.5, .5), vy: F.y + rr(-.4, .5), vz: F.z * rr(1, 3.4) + rr(-.5, .5), life: rr(.4, .9), s0: rr(.008, .02), s1: rr(.03, .08), c: f > .4 && i % 2 ? [.4, .03, .03] : [.8, .85, .85], a: .4, type: 0, drag: 3 }); if (f > .4 && n.d < 30) { n.body.gory?.(Math.max(n.body.mb || 0, .16 + f * .4)); for (let i = 0; i < 4; i++) G.fx.drop(M.x + F.x * .03, M.y, M.z + F.z * .03, F.x * rr(.5, 2) + rr(-.3, .3), F.y + rr(-.3, .4), F.z * rr(.5, 2) + rr(-.3, .3), rr(.006, .013), .6); }
    for (const m of G.crowd.list) { const d = Math.hypot(m.p.x - n.p.x, m.p.z - n.p.z); if (m !== n && d < 2.5 && Math.abs(m.p.y - n.p.y) < 1.5 && R() < U.odds) U.infect(m); }
  });
}
/** blood pours out of the mouth */
export function puke(U, n, k = 1) {
  const G = U.G, X = G.fx, b = n.body; lips(n, M, F); const s = n.s, dn = F.y < -.4 ? .35 : 1; for (let i = 0, c = (G.tier.hi ? 6 : 4) * k; i < c; i++) X.drop(M.x + F.x * .015 + rr(-.012, .012) * s, M.y - .012, M.z + F.z * .015 + rr(-.012, .012) * s, F.x * rr(.4, 1.5) * dn + rr(-.14, .14), F.y * .5 + rr(-.7, .15), F.z * rr(.4, 1.5) * dn + rr(-.14, .14), rr(.010, .026) * s, .5);
  b.gory?.(Math.min(.85, Math.max(b.mb || 0, .42) + .012)); const i = n.inf; if (i && !i.pl && i.v2 > 6) { i.pl = 1; X.pool(M.x + F.x * .22 * dn, M.z + F.z * .22 * dn, rr(.42, .7) * s, n.p.y + .02); } if (i) i.v2 = (i.v2 || 0) + 1; if (R() < .15) b.setBlood(clamp(b.blood + .05, 0, .3));
}
/** sick, but still alive */
export function sick(U, n, dt) {
  const G = U.G, b = n.body, i = n.inf; if (!i) { n.state = 'walk'; n.path = null; b.overlay(null); over(n); return; } const f = i.fake || i.t / i.T; let a = n.sa || 'sickbelly'; n.st = (n.st || 0) + dt; const t = n.st; i.next -= dt; if (i.ep && i.next < 0) { i.ep = 0; n.fc = null; b.stir = null; b.grip?.(0, 0); b.overlay(null); n.state = 'walk'; n.path = null; return; } if (i.fake && i.next < 0) { n.inf = null; if (n.sk && n.sk[0] === 0 && !n.zombie) n.sk = null; return; }
  /* it shivers, more and more */ const w = b.stir ||= { t: R() * 9, s: R() * 6 }; w.t += dt; const sh = (.35 + .65 * st(f, .05, .3)) * (a === 'chill' ? 1 : a === 'cramp' || a === 'arch' ? 1.5 : a === 'fours' ? .9 : .45); w.a = .055 * sh; w.n = .032 * sh; w.r = w.turn = w.tilt = w.kick = w.claw = 0; /* short, heavy breath: the chest and the shoulders go up and down */ i.br = (i.br || 0) + dt * (.50 + .38 * f); if (i.br > 1) { i.br -= 1; if (n.d < 11 && a !== 'cough' && a !== 'sneeze' && a !== 'vomit' && a !== 'arch') U.sound(n, 'pant'); } const hv = (.35 + .65 * st(f, .08, .4)) * (i.br < .42 ? st(i.br, 0, .42) : 1 - st(i.br, .42, 1)); w.arch = .085 * hv; w.lift = .05 * hv - .03;
  let j = .03 + .015 * S(t * 2.6), e = -.35 - .25 * st(f, .3, .6), l = .22 + .16 * S(t * .9), gr = 0;
  const tr = tired(n); if (a === 'walk') { /* like somebody who is drunk: it sways, gets slower, holds its stomach. later it can hardly lift its feet */ b.overlay(f > .25 && !tr ? 'sickbelly' : null, .85); if (tr) { w.a *= .5; w.n *= .5; } n.wd ??= R() * 6.28; n.wd += S(t * (tr ? .6 : 1.7) + n.seed) * dt * (tr ? .30 : .4 + f * 1.6); G.crowd.move(n, n.p.x + S(n.wd) * 4, n.p.z + Math.cos(n.wd) * 4, tr ? G.crowd.weak(n, tr) : (.72 - .34 * f) * Math.sqrt(n.s), dt, 2); if (n.stuck > .6) { n.wd = R() * 6.28; n.stuck = 0; } if (tr) G.crowd.gait(n, n.sp); else b.play('limp', .4, .74 - .3 * f); }
  else {
    b.overlay(null); n.sp = 0; G.crowd.land(n, dt); if (LOOP.has(a)) b.play(a, a === 'fours' ? .35 : .5);
    if (a === 'chill') { j = .02 + .035 * Math.abs(S(t * 43)) * hump(t % 2.4, .1, .2, 1.3, 1.5); l = .3; gr = .5; } else if (a === 'cough' || a === 'sneeze') { const c = a === 'cough' ? Math.max(0, S((t - .3) * 14)) * hump(t, .3, .4, 1.2, 1.35) : hump(t, .3, .6, .7, .9); j = .05 + .20 * c; l = .25 + .75 * hump(t, .25, .35, 1, 1.3); }
    else if (a === 'vomit') { const c = hump(t, .5, .72, 1.95, 2.3); j = .06 + .38 * c; l = .5 + .4 * c; if (t > .75 && t < 2 && (i.v -= dt) < 0) { i.v = .07; puke(U, n); } }
    else if (a === 'fours') { const q = t % 2.2, c = hump(q, .5, .75, 1.15, 1.4); j = .08 + .34 * c; l = .35 + .4 * c; e = -.8; gr = .75; if (q > .75 && q < 1.2 && t < 4.4 && (i.v -= dt) < 0) { i.v = .075; puke(U, n, .8); } if (i.c === 0 && t > .45) { i.c = 1; U.sound(n, 'vomit'); } }
    else if (a === 'arch') { /* the back bends until it cracks, a scream turns into a growl */ const c = hump(t, .5, .85, 2.0, 2.3), d = hump(t, 2.45, 2.7, 3, 3.3); j = .06 + .44 * Math.max(c, d * .7) * (.92 + .08 * S(t * 41)); e = -1 + 1.9 * st(t, 1.5, 2.6); l = .3 - .62 * Math.max(c, d); gr = .35 + .6 * Math.max(c, d); if (i.c === 0 && t > .62) { i.c = 1; G.audio?.voice(n, 'scream'); U.sound(n, 'crack'); } else if (i.c === 1 && t > 1.62) { i.c = 2; U.sound(n, 'crack'); b.flinch?.(V3(S(n.ry + 1.6), 0, Math.cos(n.ry + 1.6)), .6); } else if (i.c === 2 && t > 2.5) { i.c = 3; U.sound(n, 'growl'); U.sound(n, 'bones'); } }
    else if (a === 'cramp') { const c = t % 2.8; j = .05 + .18 * hump(c, .3, .5, .9, 1.2); e = -.9; l = .75 * hump(c, .2, .4, 1.4, 1.8); gr = .8; if (i.c === 0 && t > .4) { i.c = 1; U.sound(n, 'bones'); G.audio?.voice(n, 'ow'); } } else if (a === 'knees') { e = -.8; l = .5; j = .1; gr = .4; if (i.c === 0 && t > .75) { i.c = 1; if (n.d < 25) G.audio?.thud(.3, n.p); } }
  }
  n.fc = [j, e, l]; b.grip?.(gr, gr); /* the nose bleeds */ if (f > .5 && n.d < 14 && a !== 'vomit' && (i.nb = (i.nb ?? 1) - dt) < 0) { i.nb = rr(.5, 1.6); if ((b.mb || 0) < .3) b.gory?.(Math.max(.2, b.mb || 0)); lips(n, M, F); G.gore.drip(M.addScaledVector(F, .012)); }
  if (i.next > 0 && !(f > .72 && i.k === undefined && !ONCE.has(a) && t > .8)) return; next(U, n, f);
}
/** every frame, for everybody who has it */
export function fever(U, n, i, dt) {
  const G = U.G; if (n.hp <= 0) dead(U, n, i, dt); else i.t += dt * (i.t > i.T * .7 ? Math.max(U.rate, i.T / 280) : U.rate); const f = i.t / i.T, long = i.T / U.rate > 900; if ((i.s = (i.s || 0) - dt) < 0) { i.s = n.d < 9 ? .08 : n.d < 24 ? .16 : .7; skin(G, n); } if (n.state !== 'sick' && n.state !== 'woozy' && n.fc) { n.fc = null; if (!n.wk) n.body.stir = null; n.body.grip?.(0, 0); } if (n.hp <= 0 || !n.inf) return;
  const tr = tired(n); if (i.ep && (f > .6 || !long)) i.ep = 0; if (tr && n.state === 'walk') n.fc = [.05, -.5, .34 + .14 * S(i.t * .7) + .2 * tr]; if (long && f > .03 && f <= .6) { /* the first ten minutes it goes on with its day, but it coughs, shivers and has to stop now and then. after that it can hardly walk any more */ if (!BUSY.has(n.state) && (i.q = (i.q ?? rr(6, 20)) - dt) < 0) { i.q = rr(16, 45) * (tr ? .8 : 1.3 - f); if (!n.room && !n.seat && !n.bus && !n.driver && !n.foe_) { i.ep = 1; n.state = 'sick'; act(U, n, pick(tr ? ['cough', 'cough', 'chill', 'fever', 'hurtlean', 'hurtlean'] : f < .12 ? ['sickhead', 'chill', i.at ? i.at > 0 ? 'holdL' : 'holdR' : 'sickbelly', 'cough'] : ['cough', 'cough', 'sneeze', 'chill', 'fever', 'walk'])); } } } else if (f > .1 && !BUSY.has(n.state) && f < .86) { if (n.room) G.rooms.free(n); n.bus = null; n.state = 'sick'; n.sa = 'chill'; n.st = 0; i.next = 1.5; n.time = 1e9; }
  if (f > .12 && f < .85 && n.d < 12 && R() < dt * 5) { lips(n, M, F); G.fx.soft.add({ x: M.x + rr(-.06, .06), y: M.y + rr(.03, .14), z: M.z + rr(-.05, .05) - F.z * .03, vx: 0, vy: 0, vz: 0, life: 1.2, s0: .006, c: [.75, .82, .85], a: .7, type: 3, grav: 6, hit: () => { } }); }
  if (f >= .86) { /* the heart stops: it falls over, every muscle cramps, then the last breath */ G.gore.mouth(n, 10, .6); n.hp = 0; n.asleep = 0; n.fc = null; n.body.stir = null; if (n.rag) n.rag.tone = .1; else G.crowd.throwP(n, V3(0, 0, 0), { quiet: 1 }); n.twitch = 4.6; n.tk = 1; i.e = 0; U.sound(n, 'gasp'); }
}
/** a dead body with the sickness in it. it starts the moment it dies, even while they eat, and takes 15 to 25 minutes; after a fever it is quick: the skin turns, fingers move, a jerk goes through it, and it gets up */
function dead(U, n, i, dt) {
  const G = U.G, b = n.body; if (i.e !== undefined && i.e < 9) { const o = i.e; i.e += dt; if (o < 4.7 && i.e >= 4.7) U.sound(n, 'rattle'); if (i.e > 4.4) { n.mj = .05 + .16 * hump(i.e, 4.6, 5.3, 6.4, 7.4) + .05 * st(i.e, 7, 9); if (!b.bite) b.jaw(n.mj); } }
  if (i.f0 === undefined) { i.f0 = clamp(i.t / i.T, .04, .86); i.R = i.all ? i.all * .14 : i.e !== undefined ? rr(60, 120) : Math.min(rr(900, 1500), Math.max(90, (.7 - Math.min(.7, i.f0)) * i.T + 135)); n.keep = true; } i.r += dt * U.rate; if (i.r > i.R * .97 && U.busy(n)) i.r = i.R * .97; /* nobody gets up under the teeth of the others */ const k = i.r / i.R; i.t = i.T * (i.f0 + (1 - i.f0) * Math.min(1, k)); const left = (i.R - i.r) / U.rate;
  if (n.rag && n.d < 40 && !(n.twitch > 0)) {
    if (k > .28 && (i.g = (i.g ?? rr(1, 4)) - dt) < 0) { i.g = rr(2.2, 7) * (1.25 - k); i.h = { t: 0, r: R() < .6 ? rr(.3, .8) : 0, l: R() < .6 ? rr(.3, .8) : 0 }; if (k > .55 && left > 1.5 && R() < .5) { n.twitch = rr(.12, .34); n.tk = .3 + .25 * k; if (n.d < 14) U.sound(n, 'bones'); } }
    const h = i.h; if (h) { h.t += dt; const v = hump(h.t, 0, .10, .22, .6) + .5 * hump(h.t, .7, .78, .84, 1.1); b.grip?.(h.r * v, h.l * v); if (h.t > 1.2) i.h = null; }
  }
  if (k >= 1 && (n.state === 'dead' || n.state === 'fall' && n.time > 2)) U.turn(n);
}
