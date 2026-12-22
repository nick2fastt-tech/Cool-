// Authoritative game rules. Runs on the server for online rooms and in the client for offline practice.
import { TICK, DT, COURT, FIELD, HOOPS, SOCCER, MODES, PERIODS, SHOT_CLOCK, BTN, ACT, DUR, SHOT, PH, EV, BALL_R, venueOf, clamp, wrap } from './constants.js';
import { stepMotion, carryPos, inWalk } from './motion.js';
import { stepBall, ballistic } from './ball.js';
import { think } from './bots.js'; import { react } from './hang.js';

const IDLE = { mx: 0, mz: 0, btn: 0, face: NaN }, dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const pos = { x: 0, y: 0, z: 0 };

export class World {
  constructor({ sport = HOOPS, mode = 'free', fill = false, seed = 1 } = {}) {
    this.sport = sport; this.mode = MODES[mode] ? mode : 'free'; if (this.mode === 'practice') this.sport = HOOPS;
    this.size = MODES[this.mode].size; this.fill = fill; this.rs = seed >>> 0 || 1; this.time = 0; this.tickNo = 0;
    this.players = new Map(); this.balls = []; this.events = []; this.nextBot = 200;
    this.phase = this.size ? PH.WAIT : PH.FREE; this.pt = 0; this.score = [0, 0]; this.period = 1; this.clock = this.size ? PERIODS[this.sport].len : 0; this.shotClock = SHOT_CLOCK; this.ot = false; this.winner = -1; this.offence = -1; this.lastTouch = -1; this.pending = null;
    const free = s => !(this.size && s === this.sport);
    if (free(HOOPS)) for (const [x, z] of this.mode === 'practice' ? [] : [[5, 1.5], [-5, -1.5], [9, -3], [-9, 3]]) this.addBall(HOOPS, x, z); else this.addBall(HOOPS, 0, 0);
    if (free(SOCCER)) for (const [x, z] of [[4, 40], [-6, 47], [14, 44]]) this.addBall(SOCCER, x, z); else this.addBall(SOCCER, 0, FIELD.cz);
  }
  rand() { let t = this.rs += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.rand())) * Math.cos(2 * Math.PI * this.rand()); }
  emit = (t, a, x, z, v = 0) => { if (this.events.length < 48) this.events.push({ t, a, x, z, v }); };

  addBall(sport, x, z) { const b = { i: this.balls.length, sport, x, y: BALL_R[sport] + .6, z, vx: 0, vy: 0, vz: 0, spin: 0, holder: -1, last: -1, shot: null, target: -1, scored: 0, inNet: 0, rim: false, touched: false, age: 0, home: [x, z], owner: -1 }; this.balls.push(b); return b; }
  matchBall() { return this.balls.find(b => b.sport === this.sport); }

  // ------------------------------------------------------------------ roster
  add(id, { name = 'Player', bot = false, role = '' } = {}) {
    const p = { id, name, bot, role, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, act: 0, at: 0, stam: 1, ball: -1, hand: 0, dph: 0, team: -1, gx: 0, gz: 0, charge: 0, cd: 0, noTouch: 0, inp: IDLE, prev: 0, queue: [], ack: 0, stats: { pts: 0, made: 0, att: 0, streak: 0, best: 0 }, ai: null, quality: 0, idle: 0 };
    const n = this.players.size; if (this.sport === HOOPS) { p.x = ((n % 5) - 2) * 1.6; p.z = 5.5 + (n % 2); p.yaw = Math.PI; } else { p.x = ((n % 5) - 2) * 2; p.z = 33 + (n % 2) * 1.5; }
    this.players.set(id, p); if (this.size) this.joinTeam(p);
    if (this.mode === 'practice' && !bot) { const b = this.addBall(HOOPS, 0, 0); b.owner = id; p.x = 7.5; p.z = 0; p.yaw = Math.PI / 2; this.give(b, p); p.drill = { t: 60, on: false, score: 0, best: 0 }; }
    return p;
  }
  remove(id) {
    const p = this.players.get(id); if (!p) return; const b = this.balls[p.ball]; if (b) this.release(b, p, p.vx, 1, p.vz);
    this.players.delete(id); const own = this.balls.find(q => q.owner === id); if (own) { own.owner = -2; own.x = 18; own.z = -12; own.y = .12; own.vx = own.vy = own.vz = 0; own.holder = -1; }
    if (this.size && p.team >= 0 && !p.bot && this.phase >= PH.COUNT && this.fill) this.fillBots();
  }
  team(t, keepers = false) { const r = []; for (const p of this.players.values()) if (p.team === t && (keepers || p.role !== 'gk')) r.push(p); return r; }
  joinTeam(p) {
    if (p.role === 'gk') return; const c = [this.team(0), this.team(1)], h = c.map(a => a.filter(q => !q.bot).length); let t = h[0] <= h[1] ? 0 : 1; if (h[t] >= this.size) t = 1 - t;
    if (h[t] >= this.size) { p.team = -1; return; }           // both teams are full of people: spectate
    if (!p.bot && c[t].length >= this.size) { const b = c[t].find(q => q.bot); if (b) { const { x, z } = b; this.remove(b.id); p.x = x; p.z = z; } }
    p.team = t;
  }
  /** Computer players who are only hanging out, until `total` people are here. More people, more balls. */
  populate(total) {
    const c = this.players.size, free = this.balls.filter(b => !this.isMatch(b) && b.owner === -1), n = s => free.filter(b => b.sport === s).length; while (this.players.size < Math.min(total, 24)) { const p = this.addBot(-1), away = this.size ? this.sport === HOOPS : this.rand() < .32; if (away) { p.x = (this.rand() - .5) * 36; p.z = 20 + this.rand() * 34; } else { p.x = (this.rand() - .5) * 26; p.z = -7 + this.rand() * 17; } p.yaw = this.rand() * 6.28 - 3.14; }
    if (total > 9) { if (n(HOOPS)) for (const [x, z] of [[7, 4], [-7, -4], [11, 5]].slice(0, Math.max(0, 7 - n(HOOPS)))) this.addBall(HOOPS, x, z); if (n(SOCCER)) for (const [x, z] of [[-14, 38], [8, 50]].slice(0, Math.max(0, 5 - n(SOCCER)))) this.addBall(SOCCER, x, z); } return this.players.size - c;
  }
  /** one more person walks in through the main doors */
  arrive() { const p = this.addBot(-1), gym = this.size ? this.sport !== HOOPS : this.rand() < .6; Object.assign(p, gym ? { x: (this.rand() - .5) * 2, z: 12.2, yaw: Math.PI } : { x: (this.rand() - .5) * 2, z: 16.5, yaw: 0 }); return p; }
  addBot(team, role = '') { const id = this.nextBot++; if (this.nextBot > 249) this.nextBot = 200; if (this.players.has(id)) return this.addBot(team, role); const p = this.add(id, { name: this.cast?.(id) ?? (role === 'gk' ? 'KEEPER' : BOT_NAMES[id % BOT_NAMES.length]), bot: true, role }); p.team = team; return p; }
  fillBots() { for (const t of [0, 1]) while (this.team(t).length < this.size) this.addBot(t); }
  humans() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; }
  ready() { return this.size && this.team(0).filter(p => !p.bot).length >= this.size && this.team(1).filter(p => !p.bot).length >= this.size; }
  /** Fill the empty places with (labelled) bots and tip off. */
  start(fill) { if (!this.size || ![PH.WAIT, PH.OVER].includes(this.phase)) return false; if (fill) { this.fill = true; this.fillBots(); } if (!this.team(0).length || !this.team(1).length) return false; this.newMatch(); return true; }

  newMatch() { this.score = [0, 0]; this.period = 1; this.clock = PERIODS[this.sport].len; this.ot = false; this.winner = -1; for (const p of this.players.values()) p.stats = { pts: 0, made: 0, att: 0, streak: 0, best: 0 }; if (this.sport === SOCCER) for (const t of [0, 1]) if (!this.team(t, true).some(p => p.role === 'gk')) this.addBot(t, 'gk'); this.offence = this.rand() < .5 ? 0 : 1; this.kickoff(); }
  kickoff() {
    this.setPhase(PH.COUNT); const b = this.matchBall(); this.free(b);
    for (const t of [0, 1]) this.team(t).forEach((p, i) => { const [x, z] = this.spot(t, i, t === this.offence); this.free(this.balls[p.ball]); Object.assign(p, { x, z, y: 0, vx: 0, vy: 0, vz: 0, act: 0, at: 0, stam: 1, noTouch: 0, cd: 0, yaw: t ? -Math.PI / 2 : Math.PI / 2 }); });
    for (const p of this.players.values()) if (p.role === 'gk') Object.assign(p, { x: (p.team ? 1 : -1) * (FIELD.x - .7), z: FIELD.cz, y: 0, vx: 0, vz: 0, vy: 0, act: 0, yaw: p.team ? -Math.PI / 2 : Math.PI / 2 });
    const a = this.team(this.offence)[0]; if (a) this.give(b, a); this.shotClock = SHOT_CLOCK;
  }
  spot(t, i, off) { // starting formation, mirrored for team 1
    const H = [[-1.2, 0], [-3.5, 4], [-3.5, -4], [-6.5, 2.2], [-6.5, -2.2]], S = [[-.8, 0], [-6, 5.5], [-6, -5.5], [-13, 3.5], [-13, -3.5]], q = (this.sport === HOOPS ? H : S)[i % 5], s = t ? -1 : 1, back = off ? 0 : this.sport === HOOPS ? -2.2 : -3;
    return [s * (q[0] + back), s * q[1] + (this.sport === SOCCER ? FIELD.cz : 0)];
  }
  setPhase(ph) { this.phase = ph; this.pt = 0; }

  // ------------------------------------------------------------------ ball ownership
  give(b, p) { if (!b || !p) return; if (this.balls[p.ball] && p.ball !== b.i) this.free(this.balls[p.ball]); const h = this.players.get(b.holder); if (h) h.ball = -1; b.holder = p.id; b.last = p.id; b.shot = null; b.target = -1; b.scored = 0; b.inNet = 0; b.rim = false; b.spin = 0; p.ball = b.i; p.dph = 0; if (this.isMatch(b)) { if (this.lastTouch !== p.team) this.shotClock = SHOT_CLOCK; this.lastTouch = p.team; } this.emit(EV.CATCH, p.id, p.x, p.z, 1); }
  free(b) { if (!b) return; const h = this.players.get(b.holder); if (h) h.ball = -1; b.holder = -1; b.age = 0; b.touched = false; b.rim = false; b.scored = 0; b.shot = null; b.target = -1; }
  release(b, p, vx, vy, vz) { carryPos(p, pos); this.free(b); b.x = pos.x; b.y = pos.y; b.z = pos.z; b.vx = vx; b.vy = vy; b.vz = vz; b.last = p.id; p.noTouch = .35; if (this.isMatch(b)) this.lastTouch = p.team; }
  isMatch(b) { return this.size > 0 && b.sport === this.sport; }
  inMatch(p) { return this.size > 0 && p.team >= 0 && venueOf(p.z) === this.sport; }
  opp(a, b) { return a !== b && venueOf(a.z) === venueOf(b.z) && (this.inMatch(a) ? this.inMatch(b) && a.team !== b.team : !this.inMatch(b)); }
  mates(p) { const r = []; for (const q of this.players.values()) if (q !== p && venueOf(q.z) === venueOf(p.z) && (this.inMatch(p) ? q.team === p.team && this.inMatch(q) : !this.inMatch(q))) r.push(q); return r; }
  /** Which end a player attacks: fixed in a match, otherwise wherever they are or are looking. */
  dir(p) { if (this.inMatch(p)) return p.team ? -1 : 1; const far = venueOf(p.z) === HOOPS ? 6 : 12; return p.x > far ? 1 : p.x < -far ? -1 : Math.sin(p.yaw) >= 0 ? 1 : -1; }
  pressure(p) { let c = 0; for (const q of this.players.values()) if (this.opp(p, q)) { const d = dist(p.x, p.z, q.x, q.z); if (d < 1.9) { const front = Math.cos(wrap(Math.atan2(q.x - p.x, q.z - p.z) - p.yaw)); c = Math.max(c, (1.9 - d) / 1.3 * (front > -.2 ? 1 : .35) * (q.act === ACT.BLOCK ? 1.5 : 1)); } } return clamp(c, 0, 1.4); }

  // ------------------------------------------------------------------ main loop
  input(id, inp) { const p = this.players.get(id); if (!p || p.bot) return; if (p.queue.length < 6) p.queue.push(inp); }
  tick() {
    this.tickNo++; this.time += DT; this.events.length = 0; this.flow();
    const live = !this.size || this.phase !== PH.COUNT && this.phase !== PH.OVER;
    for (const p of this.players.values()) {
      if (p.bot) { think(this, p); p.inp = p.ai.inp; } else { while (p.queue.length > 3) this.accept(p, p.queue.shift()); if (p.queue.length) this.accept(p, p.queue.shift()); else p.inp = { ...p.inp, btn: p.inp.btn }; }
      const inp = !live && this.inMatch(p) ? IDLE : p.inp; this.actions(p, inp); stepMotion(p, inp, DT); this.timeline(p, inp);
      p.cd = Math.max(0, p.cd - DT); p.noTouch = Math.max(0, p.noTouch - DT); p.prev = p.inp.btn;
      if (p.ball >= 0) p.dph = (p.dph + DT * (venueOf(p.z) === HOOPS ? 1.75 + .12 * Math.hypot(p.vx, p.vz) : 1.2 + .28 * Math.hypot(p.vx, p.vz))) % 1;
      if (p.drill?.on) { p.drill.t -= DT; if (p.drill.t <= 0) { p.drill.on = false; p.drill.best = Math.max(p.drill.best, p.drill.score); this.emit(EV.BUZZER, p.id, p.x, p.z, 1); } }
    }
    this.collide(); for (const b of this.balls) this.ballStep(b);
  }
  accept(p, i) { p.inp = i; p.ack = i.seq; }
  collide() {
    const a = [...this.players.values()]; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
      const p = a[i], q = a[j], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), r = .58; if (d >= r || Math.abs(p.y - q.y) > 1.2) continue; const k = (r - d) / 2, nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
      if (inWalk(p.x - nx * k, p.z - nz * k)) { p.x -= nx * k; p.z -= nz * k; } if (inWalk(q.x + nx * k, q.z + nz * k)) { q.x += nx * k; q.z += nz * k; }
    }
  }

  // ------------------------------------------------------------------ button presses -> actions
  begin(p, act) { p.act = act; p.at = 0; }
  actions(p, inp) {
    const down = inp.btn & ~p.prev, held = inp.btn, b = this.balls[p.ball], busy = p.act !== ACT.NONE && p.act < ACT.EMOTE;
    if (p.act >= ACT.EMOTE && down) p.act = ACT.NONE;
    if (venueOf(p.z) === HOOPS) {
      if (p.act === ACT.AIM) { if (!b) { this.begin(p, ACT.NONE); return; } if (!(held & BTN.A)) { if (p.at < .15) { this.begin(p, ACT.NONE); p.cd = .2; } else if (p.at >= .30) this.shoot(p, b); } else if (p.at >= SHOT.max) this.shoot(p, b); return; }
      if (busy) return;
      if (b) {
        if (down & BTN.A && p.cd <= .15) this.startShot(p, b, inp); else if (down & BTN.B) { p.gx = inp.mx; p.gz = inp.mz; this.begin(p, ACT.PASS); } else if (down & BTN.SKILL && p.stam > .08) { p.stam -= .08; this.begin(p, ACT.CROSS); }
      } else if (down & BTN.A) { if (!p.cd) { p.cd = 1.0; this.begin(p, ACT.BLOCK); } } else if (down & (BTN.B | BTN.SKILL)) { if (!p.cd) { p.cd = .95; this.begin(p, ACT.STEAL); } }
    } else {
      if (p.act === ACT.CHARGE) { if (!b) { this.begin(p, ACT.NONE); return; } p.charge = Math.min(1, p.at / .85); if (!(held & BTN.A) || p.at > 1.25) { p.gx = inp.mx; p.gz = inp.mz; this.begin(p, ACT.KICK); } return; }
      if (busy) return;
      if (b) { if (down & BTN.A) this.begin(p, ACT.CHARGE); else if (down & BTN.B) { p.gx = inp.mx; p.gz = inp.mz; this.begin(p, ACT.SPASS); } else if (down & BTN.SKILL && p.stam > .1) { p.stam -= .1; p.hand ^= 1; this.begin(p, ACT.SKILL); } }
      else if (down & (BTN.A | BTN.B | BTN.SKILL) && !p.cd) { p.cd = 1.3; this.begin(p, ACT.TACKLE); }
    }
  }
  emote(id, n) { const p = this.players.get(id); if (p && p.act === ACT.NONE && n >= 0 && n < 3 && p.ball < 0) this.begin(p, ACT.EMOTE + n); }
  startShot(p, b, inp) {
    const s = this.dir(p), rx = s * COURT.rimX, d = dist(p.x, p.z, rx, 0), toward = ((rx - p.x) * p.vx - p.z * p.vz) / Math.max(d, .1), sp = Math.hypot(p.vx, p.vz);
    if (d < 4.2 && toward > 1.4 && Math.abs(p.x) < COURT.rimX + .6) { const dunk = (inp.btn & BTN.SPRINT) && d < 3.6 && toward > 3.2 && p.stam > .15 && this.pressure(p) < .9, r = dunk ? .52 : .85, ux = (p.x - rx) / d, uz = p.z / d; p.gx = rx + ux * r; p.gz = uz * r; p.stam = Math.max(0, p.stam - (dunk ? .15 : .04)); this.begin(p, dunk ? ACT.DUNK : ACT.LAYUP); }
    else if (d < 1.35 && !(Math.abs(p.x) > COURT.boardX + .75)) { // under the rim a jumper would hit iron from below, so step out and lay it back in
      const side = Math.abs(p.z) > .15 ? Math.sign(p.z) : p.hand ? 1 : -1, front = s * (rx - p.x), a = Math.atan2(Math.max(front, .55), Math.max(Math.abs(p.z), .35)); p.gx = rx - s * Math.sin(a) * 1.05; p.gz = side * Math.cos(a) * 1.05; this.begin(p, ACT.LAYUP);
    } else this.begin(p, ACT.AIM);
  }
  tagShot(p, b, rx) { const d = dist(p.x, p.z, rx, 0), pts = d > COURT.three ? 3 : 2; b.shot = { by: p.id, team: p.team, pts, t: 0, d }; p.stats.att++; p.noTouch = .55; this.emit(EV.RELEASE, p.id, p.x, p.z, p.quality * 10); if (p.drill && !p.drill.on && p.drill.t > 0) p.drill.on = true; }
  shoot(p, b) {
    const s = this.dir(p), rx = s * COURT.rimX, d = dist(p.x, p.z, rx, 0), off = Math.abs(p.at - SHOT.ideal), c = this.pressure(p); const q = off <= SHOT.perfect ? 1 : clamp(1 - (off - SHOT.perfect) / .30, 0, .92); p.quality = q;
    let sig = q === 1 ? .022 + Math.max(0, d - 8) * .02 : .05 + (1 - q) * .26 + d * .009; sig += c * (.05 + d * .007) * (q === 1 ? .7 : 1); if (d > 11) sig += (d - 11) * .09; if (p.bot) sig += .035;
    p.yaw = Math.atan2(rx - p.x, -p.z); this.release(b, p, 0, 0, 0); b.y = Math.max(b.y, 2.25 + p.y); const T = .80 + d * .066, [vx, vy, vz] = ballistic(b, rx + this.gauss() * sig, COURT.rimY + .02, this.gauss() * sig * .8, T); b.vx = vx; b.vy = vy; b.vz = vz; this.tagShot(p, b, rx); this.begin(p, ACT.SHOT);
  }
  /** Things that happen part-way through an action. */
  timeline(p, inp) {
    const b = this.balls[p.ball], hit = t => p.at >= t && p.pat < t; if (p.act === ACT.NONE || p.at <= 0) return;
    if (p.act === ACT.LAYUP && b && hit(.5)) { const s = this.dir(p), rx = s * COURT.rimX, c = this.pressure(p); p.quality = c < .5 ? 1 : .6; this.release(b, p, 0, 0, 0); const sg = .045 + c * .075; [b.vx, b.vy, b.vz] = ballistic(b, rx + this.gauss() * sg, COURT.rimY + .03, this.gauss() * sg, .52 + clamp(.75 - dist(b.x, b.z, rx, 0), 0, .4) * .45); this.tagShot(p, b, rx); b.shot.pts = 2; }
    else if (p.act === ACT.DUNK && b && hit(.62)) { const s = this.dir(p), rx = s * COURT.rimX; p.quality = 1; this.release(b, p, 0, 0, 0); b.x = rx; b.z = 0; b.y = COURT.rimY + .10; b.vx = b.vz = 0; b.vy = -5; this.tagShot(p, b, rx); b.shot.pts = 2; this.emit(EV.DUNK, p.id, rx, 0, 8); }
    else if (p.act === ACT.PASS && b && hit(.10)) this.pass(p, b);
    else if (p.act === ACT.CROSS && hit(.34)) p.hand ^= 1;
    else if (p.act === ACT.STEAL && hit(.14)) this.steal(p);
    else if (p.act === ACT.BLOCK && p.at < .55) this.block(p);
    else if (p.act === ACT.KICK && b && hit(.14)) this.kick(p, b);
    else if (p.act === ACT.SPASS && b && hit(.10)) this.pass(p, b);
    else if (p.act === ACT.TACKLE && p.at > .06 && p.at < .45) this.tackle(p);
  }
  pass(p, b) {
    const soccer = b.sport === SOCCER, l = Math.hypot(p.gx, p.gz), a = l > .25 ? Math.atan2(p.gx, p.gz) : p.yaw; let best = null, bs = -9;
    for (const q of this.mates(p)) { const d = dist(p.x, p.z, q.x, q.z); if (d < 1 || d > (soccer ? 34 : 18)) continue; const s = Math.cos(wrap(Math.atan2(q.x - p.x, q.z - p.z) - a)) * 2 - d / (soccer ? 30 : 16) - (q.role === 'gk' ? .8 : 0); if (s > bs) { bs = s; best = q; } }
    if (best && bs > (this.inMatch(p) ? -.6 : .9)) {
      const d = dist(p.x, p.z, best.x, best.z), T = soccer ? clamp(d / 13, .25, 1.7) : clamp(d / 11.5, .16, 1.2), tx = best.x + best.vx * T * .85, tz = best.z + best.vz * T * .85; p.yaw = Math.atan2(tx - p.x, tz - p.z);
      this.release(b, p, 0, 0, 0); if (soccer) { const D = dist(b.x, b.z, tx, tz), v = Math.min(6 + D * .72, 21), lob = D > 17; b.vx = (tx - b.x) / D * v; b.vz = (tz - b.z) / D * v; b.vy = lob ? 4.2 : .5; } else [b.vx, b.vy, b.vz] = ballistic(b, tx, 1.35, tz, T); b.target = best.id;
    } else { p.yaw = a; const s = Math.sin(a), c = Math.cos(a); this.release(b, p, s * (soccer ? 13 : 7), soccer ? .6 : 2.2, c * (soccer ? 13 : 7)); }
    this.emit(soccer ? EV.KICK : EV.PASS, p.id, p.x, p.z, soccer ? 4 : 3);
  }
  steal(p) {
    let v = null, bd = 1.5; for (const q of this.players.values()) if (q.ball >= 0 && this.opp(p, q) && !this.balls[q.ball].safe) { const d = dist(p.x, p.z, q.x, q.z), a = Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - p.yaw)); if (d < bd && a < 1.35) { bd = d; v = q; } }
    if (!v) return; const b = this.balls[v.ball]; carryPos(v, pos); const reach = dist(p.x, p.z, pos.x, pos.z), back = Math.cos(wrap(Math.atan2(p.x - v.x, p.z - v.z) - v.yaw)) < -.2;
    let ch = .20 + clamp(1.25 - reach, 0, .9) * .55 - (back ? .15 : 0); if (v.act === ACT.CROSS) ch += v.at > .12 && v.at < .28 ? .25 : -.2; if (v.act === ACT.AIM) ch *= v.at < .25 ? 1 : .2; if (v.act >= ACT.LAYUP && v.act <= ACT.DUNK) ch = 0; if (p.bot) ch *= .55;
    if (this.rand() < ch) { this.emit(EV.STEAL, p.id, pos.x, pos.z, 3); if (this.rand() < .6) this.give(b, p); else this.release(b, v, Math.sin(p.yaw) * 2 + this.gauss(), 1.5, Math.cos(p.yaw) * 2 + this.gauss()); v.noTouch = .5; if (v.act === ACT.AIM) this.begin(v, ACT.NONE); } else if (this.rand() < .22) this.begin(p, ACT.STUMBLE);
  }
  block(p) {
    const hx = p.x + Math.sin(p.yaw) * .32, hz = p.z + Math.cos(p.yaw) * .32, hy = p.y + 2.42;
    for (const b of this.balls) { if (b.sport !== HOOPS) continue; const by = this.players.get(b.last); if (!by || !this.opp(p, by)) continue; let ok = false;
      if (b.holder < 0 && b.shot && b.shot.t < .4 && b.vy > -1) ok = Math.hypot(b.x - hx, (b.y - hy) * .8, b.z - hz) < .40;
      else if (b.holder === by.id && [ACT.LAYUP, ACT.DUNK, ACT.AIM].includes(by.act) && by.y > .12 && p.y > .22) { carryPos(by, pos); ok = Math.hypot(pos.x - hx, (pos.y - hy) * .7, pos.z - hz) < .5 && this.rand() < .2; if (!ok) continue; b.shot = null; this.release(b, by, 0, 0, 0); if (by.act === ACT.AIM) this.begin(by, ACT.SHOT); }
      if (ok) { b.shot = null; b.vx = Math.sin(p.yaw) * 3.6 + this.gauss() * .8; b.vz = Math.cos(p.yaw) * 3.6 + this.gauss() * .8; b.vy = 1.2; b.last = p.id; if (this.isMatch(b)) this.lastTouch = p.team; p.stats.pts += 0; this.emit(EV.BLOCK, p.id, b.x, b.z, 6); p.at = .55; return; } }
  }
  kick(p, b) {
    const s = this.dir(p), gx = s * FIELD.x, dx = gx - p.x, d = Math.max(1, dist(p.x, p.z, gx, FIELD.cz)), l = Math.hypot(p.gx, p.gz), a = l > .3 ? Math.atan2(p.gx, p.gz) : p.yaw, ga = Math.atan2(dx, FIELD.cz - p.z), near = Math.abs(wrap(a - ga)), pw = p.charge; let tx, tz, ty;
    if (near < 1.0) { // goal in view: the stick picks the side, power picks the height
      const zAt = p.z + Math.cos(a) / Math.max(.2, Math.abs(Math.sin(a))) * Math.abs(dx), aim = l > .3 ? clamp(zAt - FIELD.cz, -FIELD.goalW - .7, FIELD.goalW + .7) : clamp(zAt - FIELD.cz, -1.6, 1.6); tx = gx; tz = FIELD.cz + aim * .82; ty = .15 + pw * 1.9 + Math.max(0, pw - .88) * 6;
      const sg = .16 + d * .013 + this.pressure(p) * .28 + (Math.hypot(p.vx, p.vz) > 6 ? .15 : 0); tz += this.gauss() * sg; ty = Math.max(.1, ty + this.gauss() * sg * .55); this.shotTag = 1;
    } else { tx = p.x + Math.sin(a) * 30; tz = p.z + Math.cos(a) * 30; ty = .3 + pw; }
    p.yaw = Math.atan2(tx - p.x, tz - p.z); const v = 13 + 15 * pw; this.release(b, p, 0, 0, 0); b.y = .12; const D = dist(b.x, b.z, tx, tz), T = D / (v * Math.exp(-.0065 * D)); b.vx = (tx - b.x) / D * v; b.vz = (tz - b.z) / D * v; b.vy = Math.max(.2, (ty - .12) / T + 4.905 * T * .94); b.spin = clamp(wrap(a - p.yaw), -.4, .4) * 1.2; b.shot = { by: p.id, team: p.team, pts: 1, t: 0, d }; p.stats.att++; p.noTouch = .5; this.emit(EV.KICK, p.id, p.x, p.z, 5 + pw * 10);
  }
  tackle(p) {
    const fx = p.x + Math.sin(p.yaw) * .75, fz = p.z + Math.cos(p.yaw) * .75;
    for (const b of this.balls) { if (b.sport !== SOCCER || b.safe) continue; const h = this.players.get(b.holder); if (h && !this.opp(p, h)) continue; if (b.y > .6 || dist(fx, fz, b.x, b.z) > .72) continue; if (h && (h.act === ACT.SKILL && h.at < .5 || Math.abs(wrap(h.yaw - p.yaw)) < 1.1 && dist(p.x, p.z, h.x, h.z) < dist(p.x, p.z, b.x, b.z))) continue;   // no reaching through the carrier
      if (h && this.rand() < .12) continue;
      if (h) { this.release(b, h, 0, 0, 0); h.noTouch = .7; if (h.act === ACT.CHARGE) this.begin(h, ACT.NONE); } b.vx = Math.sin(p.yaw) * 4.5 + this.gauss(); b.vz = Math.cos(p.yaw) * 4.5 + this.gauss(); b.vy = .4; b.last = p.id; b.shot = null; if (this.isMatch(b)) this.lastTouch = p.team; this.emit(EV.STEAL, p.id, b.x, b.z, 4); p.at = Math.max(p.at, .45); return; }
    for (const q of this.players.values()) if (this.opp(p, q) && q.act !== ACT.STUMBLE && q.role !== 'gk' && dist(p.x, p.z, q.x, q.z) < .66 && Math.abs(wrap(q.yaw - p.yaw)) < 1.1) { // through the back: a foul
      this.begin(q, ACT.STUMBLE); this.begin(p, ACT.STUMBLE); p.cd = 2.5; this.emit(EV.FOUL, p.id, q.x, q.z, 5); if (q.ball >= 0) this.balls[q.ball].safe = 1.6; return; }
  }

  // ------------------------------------------------------------------ ball: carried, caught or flying
  ballStep(b) {
    b.safe = Math.max(0, (b.safe || 0) - DT); b.age += DT; const h = this.players.get(b.holder);
    if (h) { if (venueOf(h.z) !== b.sport) { this.release(b, h, 0, 0, 0); b.z = b.sport === HOOPS ? 12.9 : 14.7; return; } carryPos(h, pos); b.vx = h.vx; b.vz = h.vz; b.vy = (pos.y - b.y) / DT; const f0 = (h.dph + 1 - DT * 1.9) % 1; if (b.sport === HOOPS && (h.act === ACT.NONE || h.act === ACT.CROSS) && f0 < .5 && h.dph >= .5) this.emit(EV.BOUNCE, h.id, pos.x, pos.z, 3); b.x = pos.x; b.y = pos.y; b.z = pos.z; return; }
    b.holder = -1; if (b.shot) b.shot.t += DT; stepBall(b, DT, this.emit); if (b.scored) this.goal(b); this.contacts(b);
    if (b.owner >= 0) { const o = this.players.get(b.owner); if (o && b.age > .9 && (b.touched || b.age > 3) && o.ball < 0 && venueOf(o.z) === HOOPS) { if (b.shot && !b.made) { o.stats.streak = 0; } b.made = false; const d = dist(b.x, b.z, o.x, o.z); if (d < 1) this.give(b, o); else { [b.vx, b.vy, b.vz] = ballistic(b, o.x, 1.3, o.z, clamp(d / 10, .3, .9)); b.age = .55; b.touched = false; b.shot = null; b.target = o.id; o.noTouch = 0; } } }
    if (b.age > 25 && !this.isMatch(b) && b.owner === -1 && Math.hypot(b.vx, b.vz) < .1 && ![...this.players.values()].some(p => dist(p.x, p.z, b.x, b.z) < 6)) { [b.x, b.z] = b.home; b.y = 1; b.age = 0; }
  }
  contacts(b) {
    if (b.owner >= 0 && b.shot && !b.touched) return; let best = null, bd = 9; const hoops = b.sport === HOOPS;
    for (const p of this.players.values()) {
      if (p.ball >= 0 || p.noTouch > 0 || p.act === ACT.STUMBLE || venueOf(p.z) !== b.sport || this.isMatch(b) && p.team < 0) continue; if (b.owner >= 0 && b.owner !== p.id) continue; const d = dist(p.x, p.z, b.x, b.z);
      if (hoops) { const up = p.act === ACT.BLOCK ? 2.75 : 2.45, tgt = b.target === p.id, r = tgt ? 1.0 : b.target >= 0 && b.age < .6 ? .5 : .78; if (b.shot && !b.rim && !b.touched && b.shot.t < 1.6) continue; if (d < r && b.y < up + p.y && d < bd && (p.act === ACT.NONE || p.act >= ACT.EMOTE || p.act === ACT.STEAL || p.act === ACT.BLOCK)) { bd = d; best = p; } }
      else { const gk = p.role === 'gk', sp = Math.hypot(b.vx, b.vy, b.vz), r = gk ? (p.act === ACT.SAVE ? 1.25 : .85) : b.target === p.id ? .95 : .7, top = gk ? 2.35 : .7; if (d < r && b.y < top && d < bd) { if (gk ? sp < 19 || this.rand() < .35 : sp < 17 || b.target === p.id) { bd = d; best = p; } else if (d < (gk ? .8 : .38)) { this.emit(gk ? EV.SAVE : EV.KICK, p.id, b.x, b.z, 4); const n = Math.atan2(b.x - p.x, b.z - p.z); b.vx = Math.sin(n) * sp * .35 + this.gauss(); b.vz = Math.cos(n) * sp * .35 + this.gauss() * 2; b.vy = Math.abs(b.vy) * .4 + 1.5; b.last = p.id; b.shot = null; p.noTouch = .3; if (this.isMatch(b)) this.lastTouch = p.team; return; } }
        else if (!gk && d < .34 && b.y < 1.75 + p.y && sp > 2 && b.last !== p.id) { const nx = (b.x - p.x) / (d || 1), nz = (b.z - p.z) / (d || 1), vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= 1.35 * vn * nx; b.vz -= 1.35 * vn * nz; b.last = p.id; b.shot = null; if (this.isMatch(b)) this.lastTouch = p.team; } } }
    }
    if (best) { if (best.role === 'gk' && b.shot) this.emit(EV.SAVE, best.id, b.x, b.z, 5); if (best.act === ACT.STEAL || best.act === ACT.BLOCK && best.y <= 0) this.begin(best, ACT.NONE); this.give(b, best); }
  }
  goal(b) {
    const side = b.scored, by = this.players.get(b.shot?.by ?? b.last); b.scored = 0; const pts = b.sport === HOOPS ? b.shot?.pts ?? 2 : 1; b.made = true;
    if (by) { by.stats.made++; by.stats.streak++; by.stats.best = Math.max(by.stats.best, by.stats.streak); }
    if (by?.drill?.on) by.drill.score += pts;
    if (!this.isMatch(b)) { if (by) by.stats.pts += pts; this.emit(EV.SCORE, by?.id ?? 255, b.x, b.z, pts); react(this, b, by); if (b.sport === SOCCER) b.age = 0; return; }
    if (this.phase !== PH.LIVE) return; const t = side > 0 ? 0 : 1; this.score[t] += pts; if (by && by.team === t) by.stats.pts += pts; this.emit(EV.SCORE, by?.id ?? 255, b.x, b.z, pts); react(this, b, by); this.offence = 1 - t; this.setPhase(PH.DEAD); this.pending = { side, goal: true }; if (this.ot) this.finish();
  }

  // ------------------------------------------------------------------ match flow
  flow() {
    if (!this.size) return; this.pt += DT; const P = PERIODS[this.sport], b = this.matchBall();
    if (this.fill && this.phase >= PH.COUNT && this.phase <= PH.DEAD) this.fillBots();
    if (this.phase === PH.WAIT) { if (this.ready()) this.newMatch(); return; }
    if (this.phase === PH.COUNT) { if (this.pt >= 3) { this.setPhase(PH.LIVE); this.emit(EV.WHISTLE, 255, 0, b.z, 1); } return; }
    if (this.phase === PH.OVER) { if (this.pt >= 12) { if (this.fill && this.humans() || this.ready()) this.newMatch(); else { this.setPhase(PH.WAIT); this.score = [0, 0]; this.dropBots(); } } return; }
    if (!this.team(0).length || !this.team(1).length) { this.winner = this.team(0).length ? 0 : this.team(1).length ? 1 : -1; this.setPhase(PH.OVER); return; }
    if (this.phase === PH.DEAD) { if (this.pt >= (this.pending?.goal ? this.sport === SOCCER ? 3.2 : 1.5 : .9)) this.restart(); return; }
    if (!this.ot) { this.clock = Math.max(0, this.clock - DT); if (this.clock <= 0 && !(b.shot && b.holder < 0 && !b.touched && b.shot.t < 2)) { this.emit(EV.BUZZER, 255, 0, b.z, 1); if (this.period < P.n) { this.period++; this.clock = P.len; this.offence = 1 - this.offence; this.kickoff(); } else if (this.score[0] === this.score[1]) { this.ot = true; this.kickoff(); } else this.finish(); return; } }
    if (this.sport === HOOPS) {
      if (b.holder >= 0) { this.shotClock -= DT; if (this.shotClock <= 0) this.dead(1 - this.lastTouch, b); } else if (b.rim) this.shotClock = SHOT_CLOCK;
      const h = this.players.get(b.holder), m = h ? .7 : .2; if (Math.abs(b.x) > COURT.x + m && (h || b.y < .4) || Math.abs(b.z) > COURT.z + m && (h || b.y < .4)) this.dead(1 - Math.max(0, this.lastTouch), b);
    } else if (!b.inNet && (Math.abs(b.x) > FIELD.x + .25 || Math.abs(b.z - FIELD.cz) > FIELD.z + .3)) this.dead(1 - Math.max(0, this.lastTouch), b);
  }
  dead(team, b) { this.offence = team; this.pending = { x: b.x, z: b.z }; this.setPhase(PH.DEAD); this.emit(EV.WHISTLE, 255, b.x, b.z, 1); }
  restart() {
    const b = this.matchBall(), q = this.pending, t = this.offence; this.pending = null; if (this.sport === SOCCER && q?.goal) { this.kickoff(); this.pt = 1.6; return; }
    this.free(b); let x, z; if (this.sport === HOOPS) { if (q?.goal) { x = q.side * 13; z = 1.5; } else { x = clamp(q?.x ?? 0, -13.3, 13.3); z = clamp(q?.z ?? 0, -6.9, 6.9); } } else { x = clamp(q.x, -FIELD.x + 1, FIELD.x - 1); z = clamp(q.z, FIELD.cz - FIELD.z + .3, FIELD.cz + FIELD.z - .3); }
    const end = this.sport === SOCCER && Math.abs(q.x) > FIELD.x && Math.sign(q.x) === (t ? 1 : -1); let p = end ? this.team(t, true).find(p => p.role === 'gk') : null, bd = 1e9; if (!p) for (const c of this.team(t)) { const d = dist(c.x, c.z, x, z); if (d < bd) { bd = d; p = c; } }
    if (p) { if (p.role !== 'gk') { p.x = x; p.z = z; p.vx = p.vz = p.y = p.vy = 0; } p.act = 0; p.noTouch = 0; for (const o of this.players.values()) if (this.opp(p, o)) { const d = dist(o.x, o.z, p.x, p.z); if (d < 1.8) { const a = Math.atan2(-p.x || .1, (this.sport ? FIELD.cz : 0) - p.z); o.x = p.x + Math.sin(a) * 2; o.z = p.z + Math.cos(a) * 2; } } this.give(b, p); b.safe = 1.1; } this.shotClock = SHOT_CLOCK; this.setPhase(PH.LIVE);
  }
  finish() { this.winner = this.score[0] > this.score[1] ? 0 : 1; this.setPhase(PH.OVER); this.emit(EV.BUZZER, 255, 0, this.matchBall().z, 2); }
  dropBots() { for (const p of [...this.players.values()]) if (p.bot) this.remove(p.id); this.fill = false; }
}
const BOT_NAMES = ['BOT Ace', 'BOT Blaze', 'BOT Cruz', 'BOT Dash', 'BOT Echo', 'BOT Flint', 'BOT Gale', 'BOT Hawk', 'BOT Indy', 'BOT Jett'];
