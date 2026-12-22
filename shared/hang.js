// What computer players do when they are not in a match: shoot around, kick about, talk, watch the game, walk between venues, follow a friend.
import { DT, COURT, FIELD, HOOPS, SOCCER, BTN, ACT, PH, SHOT, clamp, venueOf } from './constants.js';
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), DOOR = 13.9;
const stop = i => { i.mx = i.mz = 0; i.btn = 0; i.face = NaN; };
const tap = (p, btn, t = .07) => { p.ai.inp.btn |= btn; p.ai.hold = t; };

/** Walk toward a point. Crossing between the gym and the field always goes through the doorway. True once there. */
function walk(p, x, z, { run = 0, near = .35, face } = {}) {
  const i = p.ai.inp; let tx = x, tz = z; const last = venueOf(p.z) === venueOf(z); if (!last) { const inGym = p.z < DOOR, ready = Math.abs(p.x) < 1.2; tx = 0; tz = inGym ? (ready ? 16.2 : 11.6) : (ready ? 11.6 : 16.4); if (!ready && (inGym ? p.z > 12.4 : p.z < 15.4)) tz = inGym ? 11.6 : 16.4; }
  const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), done = last && d < near, k = done ? 0 : run ? Math.min(1, d) : Math.min(.45, .2 + d * .3); i.mx = d > .01 ? dx / d * k : 0; i.mz = d > .01 ? dz / d * k : 0; i.btn = run > 1 && d > 4 && p.stam > .4 ? BTN.SPRINT : 0; i.face = done && face !== undefined ? face : NaN; return done;
}
const toward = (p, q) => Math.atan2(q.x - p.x, q.z - p.z);
const aim = (p, q) => { const l = d2(p, q) || 1; p.ai.inp.mx = (q.x - p.x) / l; p.ai.inp.mz = (q.z - p.z) / l; };
/** the person this player tags along with: friends stick with whoever they were invited by */
const pal = (w, p) => p.pal !== undefined ? w.players.get(p.pal) : null;
const guests = (w, z) => { const r = []; for (const q of w.players.values()) if (!w.inMatch(q) && venueOf(q.z) === venueOf(z)) r.push(q); return r; };
/** loose balls nobody else is already going for */
function freeBall(w, p) { let best = null, bd = 1e9; for (const b of w.balls) { if (b.holder >= 0 || b.owner !== -1 || w.isMatch(b) || b.sport !== venueOf(p.z) || b.shot && b.shot.t < .8 || b.target >= 0 && b.target !== p.id && b.age < .9) continue; let taken = false; for (const q of w.players.values()) if (q !== p && q.ai?.ball === b.i && q.ai.kind === 'ball' && d2(q, b) < d2(p, b)) taken = true; const d = d2(p, b); if (!taken && d < bd) { bd = d; best = b; } } return best; }

const SPOTS = [[8.2, 5.4], [6, 0], [8.2, -5.4], [11.6, 6.2], [11.6, -6.2], [9.6, 2.6], [9.6, -2.6], [5, 3.4], [5, -3.4]];
function plan(w, p) {
  const ai = p.ai, R = () => w.rand(), here = venueOf(p.z), match = w.size > 0, busy = match && w.sport === here, me = pal(w, p); ai.ball = -1; let k;
  if (me && !w.inMatch(me) && venueOf(me.z) !== here && R() < .85) k = 'follow';
  else if (busy) k = R() < .62 ? 'watch' : R() < .5 ? 'talk' : 'travel';
  else k = R() < .56 && freeBall(w, p) ? 'ball' : R() < .34 ? 'talk' : R() < .5 ? 'roam' : R() < (me ? .05 : .22) ? 'travel' : 'watch';
  if (me && k === 'travel' && !w.inMatch(me)) k = 'talk'; ai.kind = k; ai.until = w.time + 5 + R() * 9; ai.at = null;
  if (k === 'travel') { ai.until = w.time + 40; const to = here === HOOPS; ai.at = to ? [(R() - .5) * 20, 20 + R() * 8] : [(R() - .5) * 12, 9.8 + R() * 2]; }
  else if (k === 'follow') { ai.until = w.time + 40; ai.at = [me.x + (R() - .5) * 4, me.z + (R() < .5 ? -2 : 2)]; }
  else if (k === 'roam') ai.at = here === HOOPS ? [(R() - .5) * 24, (R() - .5) * 13] : [(R() - .5) * 40, FIELD.cz + (R() - .5) * 24];
  else if (k === 'watch') { const s = R() < .5 ? -1 : 1; ai.until += 6; ai.at = here === HOOPS ? [s * (2 + R() * 10), 8.9 + R() * 1.6] : [(R() - .5) * 34, FIELD.cz - FIELD.z - 1.2 - R() * 2.2]; }
  else if (k === 'talk') { const o = guests(w, p.z).filter(q => q !== p && q.ball < 0), q = me && o.includes(me) && R() < .5 ? me : o[Math.floor(R() * o.length)]; if (!q) { ai.kind = 'roam'; ai.at = [p.x + (R() - .5) * 6, clamp(p.z + (R() - .5) * 6, here ? 17 : -7, here ? 60 : 11)]; } else { ai.mate = q.id; ai.a = R() * 6.28; ai.until += 4; } }
}

function withBall(w, p, ai) {
  const i = ai.inp, hoops = venueOf(p.z) === HOOPS, R = () => w.rand(), me = pal(w, p), near = guests(w, p.z).filter(q => q !== p && q.ball < 0 && q.act < ACT.EMOTE), human = near.find(q => !q.bot && d2(p, q) < 12);
  if (p.act === ACT.AIM || p.act === ACT.CHARGE) return; ai.kind = 'play'; if (!ai.spot || ai.had !== p.ball) { ai.had = p.ball; ai.pass = human && R() < (me === human ? .5 : .28) || !human && R() < .18; ai.fly = R() < .3; ai.moves = R() * 3 | 0; const s = hoops ? (p.x >= 0 ? 1 : -1) : (p.x >= 0 ? 1 : -1); if (hoops) { const q = SPOTS[Math.floor(R() * SPOTS.length)]; ai.spot = [s * (q[0] + R() - .5), q[1] + R() - .5]; } else ai.spot = [s * (FIELD.x - 8 - R() * 7), FIELD.cz + (R() - .5) * 12]; ai.until = w.time + 9; }
  if (ai.want) { const q = w.players.get(ai.want); ai.want = 0; if (q && venueOf(q.z) === venueOf(p.z)) { ai.to = q.id; ai.pass = true; } }
  if (ai.pass) { const q = near.find(q => q.id === ai.to) ?? human ?? near.filter(q => d2(p, q) < 11 && d2(p, q) > 2.5)[0]; ai.to = undefined; ai.pass = false; if (q) { aim(p, q); tap(p, BTN.B); ai.kind = 'watch'; ai.until = w.time + 1.5 + R() * 2; ai.at = [p.x, p.z]; ai.spot = null; return; } }
  const s = p.x >= 0 ? 1 : -1, goal = hoops ? { x: s * COURT.rimX, z: 0 } : { x: s * FIELD.x, z: FIELD.cz };
  if (ai.moves && Math.hypot(p.vx, p.vz) > 1.2 && R() < .06) { ai.moves--; tap(p, BTN.SKILL); return; }
  if (hoops && ai.fly && d2(p, goal) < 8.5) { walk(p, goal.x, goal.z, { run: 2, near: .2 }); if (d2(p, goal) < 3.5) { i.btn |= BTN.A; ai.hold = .07; ai.spot = null; } return; }
  if (!walk(p, ai.spot[0], ai.spot[1], { run: d2(p, { x: ai.spot[0], z: ai.spot[1] }) > 5 ? 1 : 0, near: .6 }) && w.time < ai.until) return;
  if (hoops) { i.mx = i.mz = 0; i.btn = 0; i.face = toward(p, goal); if (Math.abs(((i.face - p.yaw + 9.4248) % 6.2832) - 3.1416) < .4) { tap(p, BTN.A, SHOT.ideal + (R() - .5) * .30); ai.spot = null; } }
  else { aim(p, { x: goal.x, z: FIELD.cz + (R() < .5 ? 1.7 : -1.7) }); tap(p, BTN.A, .2 + R() * .45); ai.spot = null; }
}

export function hang(w, p, ai) {
  const i = ai.inp; if (p.ball >= 0) { if (p.ai.kind !== 'play') ai.spot = null; return withBall(w, p, ai); }
  if (p.act >= ACT.EMOTE) return stop(i); if (p.act !== ACT.NONE) return; if (!ai.kind || ai.kind === 'play' || w.time > ai.until) plan(w, p);
  if (ai.kind === 'ball') { const b = w.balls[ai.ball] && w.balls[ai.ball].holder < 0 && w.balls[ai.ball].sport === venueOf(p.z) ? w.balls[ai.ball] : freeBall(w, p); if (!b) { ai.until = 0; return stop(i); } ai.ball = b.i; const t = Math.min(.7, d2(p, b) / 6); walk(p, b.x + b.vx * t, b.z + b.vz * t, { run: 1, near: .1 }); return; }
  if (ai.kind === 'talk') { const q = w.players.get(ai.mate); if (!q || venueOf(q.z) !== venueOf(p.z)) { ai.until = 0; return stop(i); } const x = q.x + Math.sin(ai.a) * 1.35, z = q.z + Math.cos(ai.a) * 1.35, still = Math.hypot(q.vx, q.vz) < .6; if (walk(p, x, z, { run: d2(p, q) > 7 ? 1 : 0, near: still ? .5 : .3, face: toward(p, q) }) && w.rand() < .006) w.emote(p.id, w.rand() < .75 ? 0 : 1); return; }
  const b = w.balls.find(b => b.sport === venueOf(p.z) && b.holder >= 0) ?? w.balls.find(b => b.sport === venueOf(p.z)), there = walk(p, ai.at[0], ai.at[1], { run: ai.kind === 'follow' ? 2 : 0, near: .6, face: b ? toward(p, b) : undefined }); if (there && (ai.kind === 'travel' || ai.kind === 'follow' || ai.kind === 'roam' && w.rand() < .02)) ai.until = 0; if (there && ai.kind === 'watch' && w.rand() < .0015) w.emote(p.id, 2);
}
/** People near a good play react to it. */
export function react(w, e, by) { for (const p of w.players.values()) if (p.bot && p !== by && !w.inMatch(p) && p.ball < 0 && p.act === ACT.NONE && venueOf(p.z) === venueOf(e.z) && Math.hypot(p.x - e.x, p.z - e.z) < 16 && w.rand() < (by && !by.bot ? .45 : .06)) w.emote(p.id, 1); }
/** Ask everyone who follows `id` to do something: 'pass', 'field' or 'gym'. Returns who answered. */
export function ask(w, id, what) {
  const me = w.players.get(id), r = []; if (!me) return r; for (const p of w.players.values()) { if (!p.bot || p.role === 'gk' || w.inMatch(p) && what !== 'pass') continue; const ai = p.ai; if (!ai) continue;
    if (what === 'pass') { if (p.ball >= 0 && venueOf(p.z) === venueOf(me.z) && (!w.inMatch(p) || p.team === me.team)) { if (w.inMatch(p)) { if (p.act === ACT.NONE) { aim(p, me); tap(p, BTN.B); } } else ai.want = id; r.push(p); } }
    else if ((p.pal === id || w.rand() < .35) && venueOf(p.z) !== (what === 'field' ? SOCCER : HOOPS) && p.ball < 0) { ai.kind = 'travel'; ai.until = w.time + 40; ai.at = what === 'field' ? [(w.rand() - .5) * 10, 20 + w.rand() * 6] : [(w.rand() - .5) * 8, 8 + w.rand() * 3]; r.push(p); } } return r;
}
