// What the renderer sees. OfflineSession simulates locally; OnlineSession predicts the local player and interpolates everyone else.
import { ACT, BTN, DT, HOOPS, SOCCER, COURT, PH, venueOf, clamp, wrap } from '../../../shared/constants.js';
import { World } from '../../../shared/world.js'; import { stepMotion, carryPos } from '../../../shared/motion.js'; import { stepBall } from '../../../shared/ball.js'; import { snapshotBody, decodeSnapshot, encodeInputs, quantizeInput } from '../../../shared/codec.js'; import { randomLook } from '../../../shared/look.js'; import { ask } from '../../../shared/hang.js'; import { MAX, MIN, PEOPLE, line, person } from './ai.js';
const lerp = (a, b, k) => a + (b - a) * k, mixP = (a, b, k) => { if (Math.hypot(a.x - b.x, a.z - b.z) > 3) return { ...(k < .5 ? a : b) }; const same = a.act === b.act && b.at >= a.at; return { ...b, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), vx: lerp(a.vx, b.vx, k), vz: lerp(a.vz, b.vz, k), yaw: wrap(a.yaw + wrap(b.yaw - a.yaw) * k), act: same ? b.act : k < .5 ? a.act : b.act, at: same ? lerp(a.at, b.at, k) : k < .5 ? a.at + k * DT : Math.max(0, b.at - (1 - k) * DT), dph: (a.dph + ((b.dph - a.dph + 1.5) % 1 - .5) * k + 1) % 1, ball: k < .5 ? a.ball : b.ball }; };
const pos = { x: 0, y: 0, z: 0 };

/** state of one ball between two snapshots; a carried ball always follows its carrier's hand */
function mixBall(a, b, k, holder) { const s = k < .5 ? a : b; if (s.holder >= 0) { const h = holder(s.holder); if (h) { carryPos(h, pos); return { ...s, x: pos.x, y: pos.y, z: pos.z }; } } if (a.holder < 0 && b.holder < 0 && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 2.5) return { ...s, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) }; return { ...s }; }
class Base {
  constructor() { this.events = []; this.err = []; this.bv = []; this.view = null; this.names = new Map(); this.drill = null; }
  /** hide corrections: remember the visible jump and fade it out */
  settle(i, b, dt, rate = 11) { const p = this.bv[i], e = this.err[i] ??= { x: 0, y: 0, z: 0, h: b.holder }; if (p) { const jump = Math.hypot(b.x - p.tx, b.y - p.ty, b.z - p.tz), exp = Math.hypot(b.vx, b.vy, b.vz) * dt * 1.8 + .06; if ((e.h !== b.holder || jump > exp) && jump < 4) { e.x = p.x - b.x; e.y = p.y - b.y; e.z = p.z - b.z; } else if (jump >= 4) e.x = e.y = e.z = 0; } e.h = b.holder; const k = Math.exp(-rate * dt); e.x *= k; e.y *= k; e.z *= k; const o = { ...b, x: b.x + e.x, y: Math.max(.1, b.y + e.y), z: b.z + e.z }; this.bv[i] = { x: o.x, y: o.y, z: o.z, tx: b.x, ty: b.y, tz: b.z }; return o; }
  drain() { const e = this.events; this.events = []; return e; }
}

/** A server full of AI players, simulated on this device. Without `server` it is a plain solo session. */
export class OfflineSession extends Base {
  constructor({ sport, mode, name, look, fill = true, server = null, friends = [] }) {
    super(); this.online = false; this.mode = mode; const w = this.w = new World({ sport, mode, seed: Math.random() * 2 ** 32 >>> 0 }); this.sport = w.sport; this.id = 1; this.look = look; this.name = name; this.server = server; this.friends = new Set(friends); this.ppl = new Map(); this.said = []; this.next = 25 + Math.random() * 20;
    if (server) { this.pool = [...server.who]; w.cast = id => { const q = this.pool.shift(); if (q === undefined) return null; const p = person(q); this.ppl.set(id, p); return p.name; }; } w.add(1, { name }); if (fill && w.size) w.start(true); if (server) { w.populate(server.who.length + 1); for (const p of w.players.values()) this.tie(p); }
    this.acc = 0; this.seq = 0; this.a = this.b = this.snap(); this.cap = server ? MAX : 1; if (server) this.reply('hello', 1.6);
  }
  tie(p) { const q = this.ppl.get(p.id); if (q && this.friends.has(q.id)) p.pal = 1; }
  get count() { return this.w.players.size; }
  get roster() { const l = []; for (const p of this.w.players.values()) { const q = this.ppl.get(p.id); l.push(p.id === 1 ? { s: 1, name: this.name, look: this.look, team: p.team, pts: p.stats.pts, me: true } : { s: p.id, name: p.name, look: q?.look ?? (this.looks ??= {})[p.id] ?? (this.looks[p.id] = randomLook(p.id)), ai: q?.id, friend: q ? this.friends.has(q.id) : false, bot: true, role: p.role, team: p.team, pts: p.stats.pts }); } return l; }
  snap() { return decodeSnapshot(snapshotBody(this.w)); }
  start(fill) { return this.w.start(fill); } emote(i) { this.w.emote(1, i); }
  /** an AI friend walks in; null when they cannot */
  invite(id) { if (!this.server || this.w.players.size >= MAX || [...this.ppl.values()].some(p => p.id === id)) return null; this.pool.unshift(id); this.friends.add(id); const p = this.w.arrive(); this.tie(p); this.say(p, 'hello', .8); return p; }
  setFriend(id, on) { on ? this.friends.add(id) : this.friends.delete(id); for (const p of this.w.players.values()) { const q = this.ppl.get(p.id); if (q?.id === id) p.pal = on ? 1 : undefined; } }
  say(p, k, delay = 0) { this.said.push({ at: this.w.time + delay, id: p.id, name: p.name, m: line(k, this.name) }); }
  /** the friend (or else anybody) closest to you answers */
  reply(k, delay = .9, from) { const me = this.w.players.get(1), l = (from ?? [...this.w.players.values()]).filter(p => p.bot && p.role !== 'gk'); if (!l.length || !me) return; const d = p => Math.hypot(p.x - me.x, p.z - me.z) - (p.pal ? 40 : 0); this.say(l.sort((a, b) => d(a) - d(b))[0], k, delay); }
  /** one of the ready-made lines from SAY */
  talk(o) { if (!this.server) return; if (o.ask) { const l = ask(this.w, 1, o.ask); l.length ? this.reply(o.ask, .7, l) : this.reply(o.ask === 'pass' ? 'none' : 'gg', .8); } else this.reply(o.re); }
  /** strangers drift in and out, always leaving four to twenty people */
  drift() {
    this.next -= DT; if (this.next > 0) return; this.next = 22 + Math.random() * 30; const w = this.w, me = w.players.get(1), n = w.players.size, out = [...w.players.values()].filter(p => p.bot && !p.pal && !w.inMatch(p) && p.team < 0 && p.ball < 0 && Math.hypot(p.x - me.x, p.z - me.z) > 13);
    if (n > MIN && out.length && (Math.random() < .5 || n >= MAX)) { const p = out[0]; this.said.push({ at: w.time, id: p.id, name: p.name, m: 'left', sys: true }); w.remove(p.id); this.ppl.delete(p.id); } else if (n < MAX) { const here = new Set([...this.ppl.values()].map(p => p.id)); let id; do id = Math.random() * PEOPLE | 0; while (here.has(id) || this.friends.has(id)); this.pool.unshift(id); const p = w.arrive(); this.said.push({ at: w.time, id: p.id, name: p.name, m: 'joined', sys: true }); }
  }
  /** chat lines that are due */
  heard() { const t = this.w.time, r = this.said.filter(q => q.at <= t); if (r.length) this.said = this.said.filter(q => q.at > t); return r; }
  update(dt, input) {
    this.acc = Math.min(this.acc + dt, .25); while (this.acc >= DT) { this.acc -= DT; this.w.input(1, quantizeInput({ seq: ++this.seq, ...input() })); this.w.tick(); if (this.server) this.drift(); this.a = this.b; this.b = this.snap(); this.events.push(...this.b.events); }
    const k = this.acc / DT, { a, b } = this, am = new Map(a.players.map(p => [p.id, p])), players = b.players.map(p => am.has(p.id) ? mixP(am.get(p.id), p, k) : { ...p }), by = id => players.find(p => p.id === id); const balls = b.balls.map((q, i) => this.settle(i, a.balls[i] ? mixBall(a.balls[i], q, k, by) : q, dt)); const me = this.w.players.get(1); this.drill = me?.drill ?? null; return this.view = { ...b, players, balls, me: by(1), quality: me?.quality ?? 0 };
  }
  close() {}
}

/** Runs the same button logic as the server for one player, with every authoritative side effect removed. */
class Predictor extends World {
  constructor() { super({ mode: 'free' }); this.balls = []; this.players.clear(); this.emit = () => {}; }
  shoot(p) { p.yaw = Math.atan2(this.dir(p) * COURT.rimX - p.x, -p.z); p.ball = -1; this.begin(p, ACT.SHOT); }
  step(p, i) {
    p.inp = i; const live = !this.size || this.phase !== PH.COUNT && this.phase !== PH.OVER, inp = !live && this.inMatch(p) ? { mx: 0, mz: 0, btn: 0, face: NaN } : i; this.actions(p, inp); stepMotion(p, inp, DT); const hit = t => p.at >= t && p.pat < t;
    if (p.ball >= 0 && (p.act === ACT.PASS && hit(.1) || p.act === ACT.SPASS && hit(.1) || p.act === ACT.KICK && hit(.14) || p.act === ACT.LAYUP && hit(.5) || p.act === ACT.DUNK && hit(.62))) p.ball = -1; if (p.act === ACT.CROSS && hit(.34)) p.hand ^= 1;
    p.cd = Math.max(0, p.cd - DT); p.prev = i.btn; if (p.ball >= 0) p.dph = (p.dph + DT * (venueOf(p.z) === HOOPS ? 1.75 + .12 * Math.hypot(p.vx, p.vz) : 1.2 + .28 * Math.hypot(p.vx, p.vz))) % 1;
  }
}
const KEEP = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'act', 'at', 'pat', 'stam', 'ball', 'hand', 'dph', 'gx', 'gz', 'cd', 'prev', 'charge'], grab = p => { const o = {}; for (const k of KEEP) o[k] = p[k]; return o; };

export class OnlineSession extends Base {
  /** net: { sendBin(buffer), send(object), rtt } */
  constructor(net, room, now = () => performance.now() / 1000) { super(); this.online = true; this.net = net; this.now = now; Object.assign(this, { id: room.slot, code: room.code, priv: room.priv, sport: room.sport, mode: room.mode, cap: room.cap }); this.roster = []; this.count = 1; this.snaps = []; this.seq = 0; this.pend = []; this.acc = 0; this.offset = null; this.jit = .01; this.delay = .1; this.pred = new Predictor(); this.pred.sport = room.sport; this.me = null; this.ex = this.ez = this.ey = 0; this.lead = []; this.corr = 0; this.last = now(); }
  onRoster(m) { this.roster = m.players.map(p => ({ ...p, me: p.s === this.id })); this.count = m.count; this.cap = m.cap; }
  start(fill) { this.net.send({ t: 'start', fill }); } emote(i) { this.net.send({ t: 'emote', i }); if (this.me && this.me.ball < 0) this.pred.begin(this.me, ACT.EMOTE + i); }
  onSnapshot(buf) {
    const s = decodeSnapshot(buf); if (!s || this.snaps.length && s.tick <= this.snaps.at(-1).tick) return; const t = this.now(); this.last = t; const o = t - s.tick * DT; if (this.offset === null) this.offset = o; const late = o - this.offset; this.offset = late < 0 ? o : this.offset + late * .004; this.jit += (Math.min(Math.abs(late), .3) - this.jit) * .05; const want = clamp(2.2 * DT + this.jit * 2.5, .075, .28); this.delay += (want - this.delay) * .02; this.snaps.push(s); if (this.snaps.length > 40) this.snaps.shift(); this.events.push(...s.events.map(e => ({ ...e, tick: s.tick }))); this.reconcile(s);
  }
  reconcile(s) {
    const w = this.pred, q = s.players.find(p => p.id === this.id); w.phase = s.phase; w.size = this.mode === 'free' || this.mode === 'practice' ? 0 : +this.mode[0]; w.balls = s.balls.map((b, i) => ({ ...b, i })); w.players.clear(); for (const p of s.players) if (p.id !== this.id) w.players.set(p.id, p); if (!q) return; if (!this.me) this.me = { ...q, cd: 0, prev: 0, pat: 0, charge: 0, noTouch: 0, stats: {}, role: '' }; w.players.set(this.id, this.me); const me = this.me; me.team = q.team;
    let h = null; while (this.pend.length && this.pend[0].i.seq <= s.ack) h = this.pend.shift();
    if (h) { const e = h.s; if (Math.hypot(e.x - q.x, e.z - q.z) < .035 && Math.abs(wrap(e.yaw - q.yaw)) < .05 && e.act === q.act && Math.abs(e.at - q.at) < .05 && (e.ball >= 0) === (q.ball >= 0) && Math.abs(e.y - q.y) < .04) { me.stam += (q.stam - e.stam) * .1; return; } } else if (this.pend.length || s.ack !== this.seq) { if (this.pend.length) return; }
    const ox = me.x, oy = me.y, oz = me.z; Object.assign(me, { x: q.x, y: q.y, z: q.z, vx: q.vx, vy: q.vy, vz: q.vz, yaw: q.yaw, act: q.act, at: q.at, pat: q.at, stam: q.stam, ball: q.ball, hand: q.hand, dph: q.dph, gx: q.gx, gz: q.gz, cd: h?.s.cd ?? me.cd, prev: h?.s.prev ?? me.prev, charge: Math.min(1, q.at / .85) }); for (const p of this.pend) { w.step(me, p.i); p.s = grab(me); }
    const d = Math.hypot(ox - me.x, oz - me.z); this.corr++; if (d < 2.5) { this.ex += ox - me.x; this.ey += oy - me.y; this.ez += oz - me.z; } else this.ex = this.ey = this.ez = 0;
  }
  frame(t) { const S = this.snaps, x = t / DT; let i = S.length - 1; while (i > 0 && S[i - 1].tick > x) i--; const b = S[i], a = S[Math.max(0, i - 1)], k = b === a ? 1 : clamp((x - a.tick) / (b.tick - a.tick), 0, 1); return { a, b, k }; }
  update(dt, input) {
    const n = this.snaps.length; if (!n || !this.me) return null; this.acc = Math.min(this.acc + dt, .2); const me = this.me;
    while (this.acc >= DT) { this.acc -= DT; const i = quantizeInput({ seq: ++this.seq, ...input() }); this.pm = grab(me); this.pred.step(me, i); this.pend.push({ i, s: grab(me) }); if (this.pend.length > 90) this.pend.shift(); this.net.sendBin(encodeInputs([i])); }
    const f = Math.exp(-10 * dt); this.ex *= f; this.ey *= f; this.ez *= f; const now = this.now(), st = now - this.offset, rt = st - this.delay, { a, b, k } = this.frame(rt), am = new Map(a.players.map(p => [p.id, p])), mine = this.pm ? mixP({ ...me, ...this.pm }, me, this.acc / DT) : { ...me }; mine.x += this.ex; mine.y = Math.max(0, mine.y + this.ey); mine.z += this.ez; const players = b.players.map(p => p.id === this.id ? { ...p, ...mine, id: p.id, team: p.team } : am.has(p.id) ? mixP(am.get(p.id), p, k) : { ...p });
    const by = id => players.find(p => p.id === id), L = this.snaps.at(-1); const balls = L.balls.map((q, i) => {
      // my own ball lives in the present, everybody else's in the interpolated past, and the hand-over is eased
      const mineNow = q.holder === this.id || me.ball === i, near = q.holder < 0 && Math.hypot(q.x - me.x, q.z - me.z) < 3.2, own = q.holder < 0 && this.lastMine === i; if (mineNow) this.lastMine = i; else if (q.holder >= 0 && this.lastMine === i) this.lastMine = -1; const w = mineNow || own || near && q.sport === venueOf(me.z) ? 1 : 0; this.lead[i] = clamp((this.lead[i] ?? w) + clamp(w - (this.lead[i] ?? w), -dt * 3, dt * 5), 0, 1);
      if (me.ball === i) { carryPos(mine, pos); return this.settle(i, { ...q, holder: this.id, x: pos.x, y: pos.y, z: pos.z }, dt, 16); }
      const t = rt + this.lead[i] * (this.delay + Math.min(.12, this.net.rtt / 2000)), lt = L.tick * DT; let o; if (t <= lt || q.holder >= 0) { const F = this.frame(Math.min(t, lt)), A = F.a.balls[i] ?? q, B = F.b.balls[i] ?? q; o = mixBall(A, B, F.k, by); } else { o = { ...q, spin: 0, shot: null, rim: false }; for (let r = Math.min(t - lt, .35); r > 1e-4; r -= DT) stepBall(o, Math.min(r, DT), () => {}); o.holder = -1; } return this.settle(i, o, dt); });
    return this.view = { ...b, clock: L.clock, phase: L.phase, pt: L.pt + (now - this.last), score: L.score, players, balls, me: by(this.id), quality: 0 };
  }
  close() { this.net.send({ t: 'leave' }); }
}
