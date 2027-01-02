// How a living person bleeds: nobody just drops dead. The blood runs out bit by bit: first pale and dizzy, then sick and on the knees, then the eyes fall shut. Only when all of it is gone the heart stops. Small wounds close by themselves.
import { V3, clamp } from './util.js';
import { poseOf } from './ragdoll.js';
import { mouthAt } from './bite.js';
import { who } from './dark.js';
const R = Math.random, S = Math.sin, rr = (a, z) => a + (z - a) * R(), pick = a => a[R() * a.length | 0], st = (x, a, b) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, hump = (t, a, b, c, d) => st(t, a, b) * (1 - st(t, c, d)), M = V3(), F = V3();
const FREE = new Set(['walk', 'stand', 'talk', 'phone', 'flee', 'cower', 'fight', 'shoot', 'dance', 'follow', 'goto', 'mourn']), ONCE = new Set(['vomit', 'hurtdown']);
export class Loss {
  constructor(G) { this.G = G; }
  add(n, b, l) { n.bleed = Math.min(.14, (n.bleed || 0) + b); n.bp = Math.max(n.bp || 0, n.bleed); n.lost = (n.lost || 0) + l; }
  /** a hit on somebody alive. says how much of it counts at once: the rest is blood that runs out */
  hit(n, h, k, o) {
    if (n.hp <= 0 || n.immortal) return k; if (h.mode) { this.add(n, h.bleed || 0, h.lost || 0); return h.alive || h.mode === 'graze' ? Math.min(k, Math.max(0, n.hp - .15)) : Math.max(k, 1.3); } /* the hand goes where it hurts */ if (k > .12 || !n.wh) n.wh = h.part === 'arm' ? h.i < 10 ? 'holdL' : 'holdR' : h.part === 'head' ? 'hurtH' : 'hurtB'; if (!o.gun) return k; const q = Math.min(1.8, k), body = h.part === 'chest' || h.part === 'belly';
    /* the heart or the spine */ if (h.part === 'chest' && R() < .13 * q) return Math.max(k, 1.2); this.add(n, body ? .012 + .030 * q : .008 + .016 * q, body ? .08 * q : .03 * q); return Math.min(k * .25, Math.max(0, n.hp - .12));
  }
  stop(n) { n.bleed = 0; n.bp = 0; n.bk = undefined; }
  clear(n) { this.stop(n); n.lost = 0; if (n.wz) this.over(n); }
  over(n) { const b = n.body; n.wz = null; n.fc = null; b.stir = null; b.overlay(null); b.grip?.(0, 0); if (!b.bite) b.jaw?.(0); if (n.state === 'woozy') { n.state = 'walk'; n.path = null; } }
  update(dt) {
    const G = this.G; for (const n of G.crowd.list) {
      if (!(n.bleed > 0) && !(n.lost > 0)) continue; if (n.gone || n.t.cr || n.zombie || n.hp <= 0 || n.immortal) { if (n.zombie || n.immortal) n.lost = 0; this.stop(n); if (n.wz) { n.wz = null; n.fc = null; n.body.stir = null; } continue; }
      const s = n.bp || (n.bp = n.bleed), c = n.bk ?? (s < .024 ? .030 : s < .036 ? .012 : .0055); if (n.bleed > 0) { n.lost = (n.lost || 0) + n.bleed * .36 * dt; n.bleed *= Math.exp(-c * dt); if (n.bleed < .0014) this.stop(n); } else n.lost = Math.max(0, n.lost - dt / (n.lost > .5 ? 320 : 480)); const L = n.lost;
      if (L >= 1) { this.end(n); continue; } if ((n.lt = (n.lt || 0) - dt) < 0) { n.lt = n.d < 14 ? .2 : .9; if (!n.inf && (L > .1 || n.pl0)) { n.pl0 = L > .1; /* no fever, no veins: it just gets pale */ n.sk = [-clamp((L - .1) * 1.25, 0, .92), 0, 0, 0]; G.gore.look(n); } if (n.bleed > .010) { for (const w of G.gore.wet) if (w.n === n && w.pn) w.t = Math.min(w.t, w.T * (.35 + .4 * L)); if (n.rag && n.rag.speed < .5 && n.d < 45 && L > (n.po || 0) + .16) { n.po = L; const b = n.rag.b?.[1] || n.p; G.fx.pool(b.x ?? n.p.x, b.z ?? n.p.z, (.28 + .75 * L) * n.s, n.p.y); } } }
      if (n.rag) { if (L > .74) n.asleep = Math.max(n.asleep || 0, 1.2); else if (L > .52 && !(n.asleep > 0) && !n.zz) { n.zz = 1; n.asleep = rr(4, 8); n.rag.tone = Math.min(n.rag.tone, .15); } if (n.asleep > 0 && (n.d < 12) && (n.gs = (n.gs ?? 2) - dt) < 0) { n.gs = rr(2.2, 4); G.undead.sound(n, 'pant'); } continue; } n.zz = 0;
      if (n.state === 'woozy' || !FREE.has(n.state) || n.room || n.bus || n.driver || n.d > 75) continue; if (L < .16 || n.gun && L < .4 || G.undead.meals?.get(n)?.g) continue; if ((n.wt = (n.wt ?? rr(.6, 2.2)) - dt) > 0) continue; if (n.gun) G.guns.disarm(n, L > .55); n.cj = null; n.state = 'woozy'; n.path = null; n.mate = null; n.wz = { t: 0, next: -1, k: 0, v: n.wz?.v ?? 2 }; n.body.overlay(null); if (n.d < 24) G.audio?.voice(n, 'groan');
    }
  }
  /** nothing left */
  end(n) { const G = this.G; this.stop(n); n.hp = 0; n.asleep = 0; if (n.wz) { n.wz = null; n.fc = null; n.body.stir = null; n.body.overlay(null); } if (n.d < 14) G.undead.sound(n, 'rattle'); if (n.rag) n.rag.tone = .03; else if (G.undead.meals?.get(n)?.g) G.undead.fell(n, V3(0, 0, 0)); else G.gore.die(n, 'faint'); }
  /** too weak to stay on the feet */
  faint(n, T) { const G = this.G; this.over(n); n.state = 'walk'; n.wt = rr(.5, 1.4); n.zz = 1; G.crowd.sleep(n, T); if (n.d < 20) G.audio?.voice(n, 'groan'); }
  next(n) {
    const w = n.wz, L = n.lost || w.f || 0, h = n.wh || 'hurtB'; w.t = 0; w.c = 0; if (L < .15) return this.over(n); if (L < .34 && w.n > 0 && R() < .5) { this.over(n); n.wt = rr(3, 8); return; } w.n = (w.n || 0) + 1;
    if (L >= .70) return this.faint(n, rr(5, 9)); if (L >= .54) { if (!w.k) { w.k = 1; w.a = 'hurtdown'; } else if (w.k < 3) { w.k++; w.a = 'hurtsit'; } else return this.faint(n, rr(4, 8)); }
    else if (L >= .34) { w.k = 0; w.a = !w.v ? (w.v = 2, 'vomit') : pick(['walk', 'walk', 'walk', 'hurtlean', 'hurtlean', h]); } else { w.k = 0; w.a = pick([h, 'walk', 'walk', 'walk', 'hurtlean']); }
    const b = n.body; if (ONCE.has(w.a)) { b.overlay(null); b.play(w.a, .22, 1, true); w.next = b.anim.a.dur + (w.a === 'vomit' ? .3 : 1.2); if (w.a === 'vomit') this.G.undead.sound(n, 'vomit'); } else w.next = w.a === 'walk' ? rr(3.5, 7) : w.a === 'hurtsit' ? rr(4, 7) : rr(2.4, 4.4);
  }
  /** every frame of somebody who is dizzy */
  woozy(n, dt) {
    const w = n.wz; if (!w) { n.state = 'walk'; n.path = null; return; } const G = this.G, b = n.body; if ((w.next -= dt) < 0) { this.next(n); if (!n.wz || n.state !== 'woozy') return; } const L = Math.max(n.lost || 0, w.f || 0), a = w.a, t = w.t += dt, k = clamp(L * 1.5);
    /* it sways, breathes fast and shallow; the lids get heavy, fall shut and jump open again */ const q = b.stir ||= { t: R() * 9, s: R() * 6 }; q.t += dt; q.a = .006 + .014 * k; q.n = .012 * k; q.r = q.turn = q.kick = q.claw = 0; q.tilt = (a === 'walk' ? .07 : .03) * k * S(q.t * 1.15); w.br = (w.br || 0) + dt * (.7 + .5 * k); if (w.br > 1) { w.br -= 1; if (n.d < 10 && a !== 'vomit' && R() < .7) G.undead.sound(n, 'pant'); } q.arch = .06 * k * (w.br < .42 ? st(w.br, 0, .42) : 1 - st(w.br, .42, 1)); q.lift = 0;
    let j = .04 + .02 * S(t * 2.6), l = .16 + .42 * k * (.6 + .4 * S(q.t * .9)) + .5 * k * hump(q.t % 3.1, .2, .7, 1.1, 1.3), e = -.4 - .3 * k;
    if (a === 'walk') { b.overlay(n.wh || 'hurtB', .85); n.wd ??= n.ry; n.wd += S(q.t * 1.7 + n.seed) * dt * (.5 + 1.7 * k); G.crowd.move(n, n.p.x + S(n.wd) * 4, n.p.z + Math.cos(n.wd) * 4, (.95 - .6 * k) * Math.sqrt(n.s), dt, 2); if (n.stuck > .6) { n.wd = R() * 6.28; n.stuck = 0; } b.play('limp', .4, .85 - .35 * k); if (R() < dt * .22 * k && n.d < 40) G.crowd.stagger(n, S(n.wd + rr(-1, 1)), Math.cos(n.wd + rr(-1, 1)), .7); }
    else { b.overlay(null); n.sp = 0; G.crowd.land(n, dt); if (!ONCE.has(a)) b.play(a, a === 'fours' ? .35 : .5); if (a === 'vomit') { const c = hump(t, .5, .72, 1.95, 2.3); j = .06 + .38 * c; l = .5 + .4 * c; if (t > .75 && t < 2 && (w.pv = (w.pv || 0) - dt) < 0) { w.pv = .06; this.puke(n); } } else if (a === 'hurtsit') { l = .42 + .5 * hump(t % 3.1, .3, .9, 1.5, 1.9); j = .07; } else if (a === 'hurtdown' && (w.c === 0 && t > .80 || w.c === 1 && t > 1.75)) { w.c++; if (n.d < 25) G.audio?.thud(.3, n.p); } }
    n.fc = [j, e, Math.min(.97, l)]; if (n.d < 18 && R() < dt * .12) G.audio?.voice(n, 'groan');
  }
  /** the stomach turns: no blood, just what was in it */
  puke(n) { const G = this.G, b = n.body; if (n.d > 30 || !b.mo) return; b.body.updateWorldMatrix(true, false); const P = poseOf(b), q = P.q; mouthAt(b, P, M); F.set(2 * (q[20] * q[22] + q[23] * q[21]), 2 * (q[21] * q[22] - q[23] * q[20]), 1 - 2 * (q[20] * q[20] + q[21] * q[21])).transformDirection(b.body.matrixWorld); for (let i = 0; i < 3; i++) G.fx.soft.add({ x: M.x + F.x * .02, y: M.y - .01, z: M.z + F.z * .02, vx: F.x * rr(.4, 1.3) + rr(-.12, .12), vy: F.y * .4 + rr(-.6, .1), vz: F.z * rr(.4, 1.3) + rr(-.12, .12), life: 1.1, s0: rr(.010, .026), c: [.52 + rr(-.06, .06), .44, .22], a: .85, type: 3, grav: 9.8 }); }
}
const X = s => new RegExp('^(?:' + s + ')$'), W = '(.+?)', live = (T, w) => { const l = who(T, w || 'him', 0).filter(n => n.t && !n.t.cr && !n.zombie && n.hp > 0).slice(0, 60); T.last = l.length ? l : T.last; return l; };
const dizzy = (T, l, f, a) => { for (const n of l) { n.keep = true; if (n.rag) continue; n.lost = Math.max(n.lost || 0, f); n.state = 'woozy'; n.path = null; n.wt = 0; n.wz = { t: 0, next: a ? 0 : -1, k: 0, v: a === 'vomit' ? 0 : 2 }; } return l.length > 0; };
export const BLOOD = [
  [X(`(?:make |let |have )${W} (?:feel |get |be |look )?(?:very |so |really )*(?:dizzy|woozy|light ?headed|faint from (?:the )?blood loss|weak)`), function (m) { return dizzy(this, live(this, m[1]), .26); }],
  [X(`(?:make |let |have )${W} (?:feel |get |be |look )?(?:very |so |really )*(?:nauseous|nauseated|queasy|sick to (?:his|her|their) stomach)`), function (m) { return dizzy(this, live(this, m[1]), .40, 'vomit'); }],
  [X(`(?:make |let |have )${W} (?:almost |nearly |about to )(?:pass out|faint|collapse|black out)`), function (m) { return dizzy(this, live(this, m[1]), .56, 'knees'); }],
  [X(`(?:make |let |have )${W} lose (a little|a bit of|some|a lot of|lots of|half (?:of )?(?:his|her|their|the)|all (?:of )?(?:his|her|their|the)|too much|his|her|their)?(?: of)?(?: (?:his|her|their))? ?blood`), function (m, s, G) { const l = live(this, m[1]), q = m[2] || '', all = /all/.test(q); for (const n of l) { n.keep = true; if (all) { n.bk = 0; G.loss.add(n, .11, 0); } else n.lost = Math.min(.92, (n.lost || 0) + (/little|bit/.test(q) ? .15 : /half|lot|too/.test(q) ? .5 : .28)); } return l.length > 0; }],
  [X(`how much blood (?:has|did|does) ${W} (?:lost?|lose|have)(?: left)?|how (?:bad|badly) is ${W} (?:bleeding|hurt|wounded|injured)|is ${W} (?:bleeding|losing blood|going to bleed out|gonna bleed out|bleeding out)`), function (m, s, G) { const n = live(this, m[1] || m[2] || m[3])[0]; if (!n) return false; const L = Math.round(100 * (n.lost || 0)); G.say(!L && !(n.bleed > 0) ? 'Not bleeding.' : `${L} percent of the blood is gone. ${n.bleed > .03 ? 'It is running out fast.' : n.bleed > 0 ? 'Still bleeding.' : 'The bleeding has stopped.'}`); return true; }],
  [X(`(?:give |get )${W} (?:some |a |more )?(?:blood|blood transfusion|blood back|transfusion)`), function (m, s, G) { const l = live(this, m[1]); for (const n of l) { G.loss.clear(n); n.hp = Math.max(n.hp, .8); n.asleep = 0; n.sk = null; G.gore.look(n); } return l.length > 0; }],
];
