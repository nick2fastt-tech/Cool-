// Computer players. Always flagged bot:true, and every screen that shows one says so, so they are never mistaken for people.
// They act only through the same inputs a person has.
import { DT, COURT, FIELD, HOOPS, BTN, ACT, PH, SHOT, clamp, wrap } from './constants.js';
import { hang } from './hang.js';
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function go(p, x, z, o = {}) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), i = p.ai.inp; const k = d < .25 ? 0 : Math.min(1, d / 1.1); i.mx = dx / (d || 1) * k; i.mz = dz / (d || 1) * k; i.btn = (o.sprint && d > 2 && p.stam > .25 ? BTN.SPRINT : 0) | (o.btn || 0); i.face = o.face ?? NaN; }

export function think(w, p) {
  const ai = p.ai ??= { inp: { mx: 0, mz: 0, btn: 0, face: NaN }, t: 0, hold: 0, seed: w.rand(), side: w.rand() < .5 ? 1 : -1 };
  if (ai.hold > 0) { ai.hold -= DT; ai.inp.btn = ai.hold > 0 ? ai.inp.btn : 0; return; }
  ai.t -= DT; ai.inp.btn &= BTN.SPRINT; if (ai.t > 0) return; ai.t = .09 + w.rand() * .06;
  const b = w.matchBall(); if (!w.inMatch(p) || !b) return hang(w, p, ai);
  if (w.phase === PH.COUNT || w.phase === PH.OVER) { ai.inp.mx = ai.inp.mz = 0; ai.inp.btn = 0; return; }
  (p.role === 'gk' ? keeper : w.sport === HOOPS ? hoops : soccer)(w, p, ai, b);
}
const tap = (p, btn, t = .07) => { p.ai.inp.btn |= btn; p.ai.hold = t; };
const loose = (w, p, b) => { const lead = Math.min(.8, d2(p, b) / 6), t = { x: b.x + b.vx * lead, z: b.z + b.vz * lead }; let r = 0; for (const q of w.team(p.team)) if (q !== p && d2(q, t) < d2(p, t)) r++; return [r === 0, t]; };

function hoops(w, p, ai, b) {
  const s = p.team ? -1 : 1, rim = { x: s * COURT.rimX, z: 0 }, own = { x: -rim.x, z: 0 }, mates = w.team(p.team), i = mates.indexOf(p), opps = w.team(1 - p.team), holder = w.players.get(b.holder);
  if (holder === p) {
    const d = d2(p, rim), pr = w.pressure(p), open = pr < .35, late = w.shotClock < 5;
    if (p.act === ACT.AIM) return;
    if (d < 4 && Math.hypot(p.vx, p.vz) > 1.6) { go(p, rim.x, rim.z, { sprint: d > 2 && w.rand() < .5 }); if (d < 3.4) tap(p, BTN.A); return; }
    if (d < 7.6 && (open && w.rand() < .16 || late && w.rand() < .5)) { ai.inp.mx = ai.inp.mz = 0; tap(p, BTN.A, SHOT.ideal + (w.rand() - .5) * .30); return; }
    if (d < 1.6) { ai.inp.mx = ai.inp.mz = 0; tap(p, BTN.A, SHOT.ideal + (w.rand() - .5) * .25); return; }
    const m = mates.filter(q => q !== p && w.pressure(q) < .3 && d2(q, rim) < d + 3); if (m.length && w.rand() < (pr > .6 ? .16 : .035)) { const q = m[Math.floor(w.rand() * m.length)], l = d2(p, q); ai.inp.mx = (q.x - p.x) / l; ai.inp.mz = (q.z - p.z) / l; tap(p, BTN.B); return; }
    if (pr > .5 && w.rand() < .10) { ai.side *= -1; tap(p, BTN.SKILL); }
    const lane = clamp(d - 2, 0, 5) * .35 * ai.side; go(p, rim.x - s * .5, rim.z + (d > 3.5 ? lane + (pr > .5 ? ai.side * 1.6 : 0) : 0), { sprint: d > 6 && w.rand() < .8 }); return;
  }
  if (!holder) { const [near, t] = loose(w, p, b); if (near || d2(p, b) < 2.5) { go(p, t.x, t.z, { sprint: true }); if (b.shot && b.y > 2.4 && d2(p, b) < 1 && w.rand() < .1) tap(p, BTN.A); return; } }
  if (holder && holder.team === p.team || !holder && w.lastTouch === p.team) { // spacing
    const S = [[6.2, 0], [9, 6], [9, -6], [11.4, 3], [5.2, 5]], q = S[(i + (ai.seed * 2 | 0)) % 5], sway = Math.sin(w.time * .5 + ai.seed * 9) * 1.2; go(p, s * q[0] + sway * .5, q[1] + sway, { sprint: s * p.x < 0, face: Math.atan2(b.x - p.x, b.z - p.z) }); return; }
  const man = holder && opps[i % opps.length] !== holder && d2(holder, own) < 4 && mates.length > 1 && d2(p, holder) < 3 ? holder : opps[i % opps.length]; if (!man) return;
  const on = man === holder, gap = on ? 1.0 : 2.0, dd = d2(man, own) || 1, tx = man.x + (own.x - man.x) / dd * gap + man.vx * .18, tz = man.z + (own.z - man.z) / dd * gap + man.vz * .18; go(p, tx, tz, { sprint: Math.hypot(tx - p.x, tz - p.z) > 2, face: Math.atan2(man.x - p.x, man.z - p.z) });
  if (on && d2(p, man) < 1.7) { if ([ACT.AIM, ACT.LAYUP, ACT.DUNK].includes(man.act) && man.at > .1 && w.rand() < .20) tap(p, BTN.A); else if (man.act < ACT.AIM && w.rand() < .035) tap(p, BTN.B); }
}

function soccer(w, p, ai, b) {
  const s = p.team ? -1 : 1, goal = { x: s * FIELD.x, z: FIELD.cz }, own = { x: -goal.x, z: FIELD.cz }, mates = w.team(p.team), i = mates.indexOf(p), opps = w.team(1 - p.team), h = w.players.get(b.holder);
  if (h === p) {
    const d = d2(p, goal), pr = w.pressure(p); if (p.act === ACT.CHARGE) return;
    if (d < 15 && w.rand() < (d < 9 ? .4 : .14)) { const tz = FIELD.cz + ai.side * 1.8, l = Math.hypot(goal.x - p.x, tz - p.z); ai.inp.mx = (goal.x - p.x) / l; ai.inp.mz = (tz - p.z) / l; ai.side = w.rand() < .5 ? 1 : -1; tap(p, BTN.A, .2 + w.rand() * .45); return; }
    const m = mates.filter(q => q !== p && w.pressure(q) < .3 && s * (q.x - p.x) > -6); if (m.length && w.rand() < (pr > .4 ? .2 : .05)) { const q = m[Math.floor(w.rand() * m.length)], l = d2(p, q); ai.inp.mx = (q.x - p.x) / l; ai.inp.mz = (q.z - p.z) / l; tap(p, BTN.B); return; }
    if (pr > .5 && w.rand() < .12) { ai.side *= -1; tap(p, BTN.SKILL); }
    go(p, goal.x - s * 3, FIELD.cz + (pr > .4 ? ai.side * 5 : (p.z - FIELD.cz) * .4), { sprint: pr < .3 && w.rand() < .6 }); return;
  }
  const [near, t] = loose(w, p, b); if (!h && near) { go(p, t.x, t.z, { sprint: true }); return; }
  const S = [[-2, 0], [3, 8], [3, -8], [-9, 4], [-9, -4]][i % 5], att = h ? h.team === p.team : w.lastTouch === p.team;
  if (!att && near) { const lx = b.x + (own.x - b.x) * .06, lz = b.z + (own.z - b.z) * .06; go(p, lx, lz, { sprint: d2(p, b) > 2.5, face: Math.atan2(b.x - p.x, b.z - p.z) }); if (h && d2(p, b) < 1.5 && Math.abs(wrap(Math.atan2(b.x - p.x, b.z - p.z) - p.yaw)) < .5 && Math.abs(wrap(h.yaw - p.yaw)) > 1.1 && w.rand() < .12) tap(p, BTN.A); return; }
  const shift = clamp(b.x * .75 + s * (att ? 5 : -6), -21, 21), tz = FIELD.cz + S[1] + (b.z - FIELD.cz) * .35; let tx = clamp(shift + s * S[0], -23, 23), man = !att && opps[i % opps.length]; if (man) { go(p, (tx + man.x - s * 1.8) / 2, (tz + man.z) / 2, { sprint: w.rand() < .4 }); return; } go(p, tx, clamp(tz, 30, 58), { sprint: Math.abs(tx - p.x) > 7 });
}

function keeper(w, p, ai, b) {
  const s = p.team ? 1 : -1, gx = s * FIELD.x, dx = gx - b.x, face = Math.atan2(b.x - p.x, b.z - p.z); ai.t = .05;
  if (p.ball >= 0) { ai.wait = (ai.wait ?? 0) + .07; go(p, p.x, p.z, { face: -s * Math.PI / 2 }); if (ai.wait > .9) { ai.wait = 0; ai.inp.mx = -s; ai.inp.mz = 0; tap(p, BTN.B); } return; } ai.wait = 0;
  const vx = b.vx * s; if (b.holder < 0 && vx > 6) { const T = Math.abs(dx) / vx, z = b.z + b.vz * T, y = b.y + b.vy * T - 4.9 * T * T; if (T < .75 && T > .04 && Math.abs(z - FIELD.cz) < FIELD.goalW + .4 && y < FIELD.goalH + .3 && b.shot) { ai.react = (ai.react ?? 0) + .07; const off = z - p.z; if (ai.react > .16 && Math.abs(off) > .55 && p.act === ACT.NONE) { p.act = ACT.SAVE; p.at = 0; p.gx = 0; p.gz = clamp(off / Math.max(T, .22), -4.2, 4.2) * (.72 + w.rand() * .3); return; } go(p, gx - s * .5, clamp(z, FIELD.cz - 2.2, FIELD.cz + 2.2), { face }); return; } } else ai.react = 0;
  if (b.holder < 0 && d2(p, b) < 4 && Math.hypot(b.vx, b.vz) < 5 && Math.abs(b.z - FIELD.cz) < 6) { go(p, b.x, b.z, { sprint: true }); return; }
  const out = clamp(1.1 + (Math.abs(dx) < 9 ? 1.0 : 0), .6, 2.4), ang = Math.atan2(b.z - FIELD.cz, Math.max(1, Math.abs(dx))); go(p, gx - s * out, FIELD.cz + clamp(Math.sin(ang) * 2.4, -2, 2), { face });
}
