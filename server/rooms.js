// A room is one facility (gym + field) with one authoritative World.
import { World } from '../shared/world.js'; import { snapshotBody, setAck } from '../shared/codec.js'; import { MODES, ROOM_CAP, PH, DT } from '../shared/constants.js'; import { randomLook } from '../shared/look.js'; import { code } from './store.js';

export class Room {
  constructor(hub, { sport, mode, priv }) { this.hub = hub; this.code = hub.freshCode(); this.priv = !!priv; this.sport = sport; this.mode = mode; this.cap = ROOM_CAP[mode]; this.world = new World({ sport, mode, seed: (Math.random() * 2 ** 32) >>> 0 }); this.members = new Map(); this.empty = 0; this.rosterKey = ''; this.chat = []; this.lastPhase = 0; }
  slot() { for (let i = 1; i < 200; i++) if (!this.members.has(i)) return i; return 0; }
  humans() { return this.members.size; }
  open() { if (this.members.size >= this.cap) return false; const s = MODES[this.mode].size; return !s || this.world.team(0).concat(this.world.team(1)).filter(p => !p.bot).length < s * 2; }
  add(c) { const slot = this.slot(); this.members.set(slot, { c, away: 0 }); c.room = this; c.slot = slot; this.world.add(slot, { name: c.p.name }); c.send({ t: 'room', code: this.code, priv: this.priv, sport: this.sport, mode: this.mode, cap: this.cap, slot }); this.roster(true); this.hub.presence(c.p); }
  resume(c, slot) { const m = this.members.get(slot); m.c = c; m.away = 0; c.room = this; c.slot = slot; const p = this.world.players.get(slot); if (p) p.queue.length = 0; c.send({ t: 'room', code: this.code, priv: this.priv, sport: this.sport, mode: this.mode, cap: this.cap, slot, resumed: true }); this.roster(true); }
  drop(slot) { const m = this.members.get(slot); if (!m) return; const p = this.world.players.get(slot); this.hub.credit(m.c.p, p, null, this); this.members.delete(slot); this.world.remove(slot); if (m.c.room === this) { m.c.room = null; m.c.slot = 0; } this.roster(true); this.hub.presence(m.c.p); }
  roster(force) {
    const list = []; for (const p of this.world.players.values()) { const m = this.members.get(p.id); if (m) list.push({ s: p.id, name: m.c.p.name, look: m.c.p.look, pid: m.c.p.id, team: p.team, ping: Math.round(m.c.rtt), away: m.away > 0, pts: p.stats.pts }); else list.push({ s: p.id, name: p.name, look: randomLook(p.id), bot: true, role: p.role, team: p.team, pts: p.stats.pts }); }
    const key = JSON.stringify(list.map(p => [p.s, p.name, p.team, p.away, p.look])); if (force || key !== this.rosterKey || this.world.tickNo % 60 === 0) { this.rosterKey = key; this.cast({ t: 'roster', players: list, count: this.members.size, cap: this.cap }); }
  }
  cast(o) { const s = JSON.stringify(o); for (const m of this.members.values()) if (!m.away) m.c.raw(s); }
  tick() {
    const w = this.world; w.tick(); if (w.phase !== this.lastPhase) { if (w.phase === PH.OVER && this.lastPhase) for (const [s, m] of this.members) this.hub.credit(m.c.p, w.players.get(s), w.winner, this); this.lastPhase = w.phase; this.roster(true); }
    if (w.tickNo % 15 === 0) this.roster(false);
    for (const [s, m] of this.members) if (m.away && (m.away += DT) > 20) this.drop(s);
    if (w.mode === 'practice' && w.tickNo % 6 === 0) for (const [k, m] of this.members) { const p = w.players.get(k), d = p?.drill; if (d && !m.away) m.c.send({ t: 'drill', left: d.t, on: d.on, score: d.score, best: d.best, streak: p.stats.streak }); }
    const body = snapshotBody(w), acks = Buffer.from(body); for (const [s, m] of this.members) { if (m.away || m.c.ws.bufferedAmount > 64e3) continue; const b = Buffer.from(acks); b.writeUInt32BE((w.players.get(s)?.ack ?? 0) >>> 0, 5); m.c.ws.send(b); } // a slow phone skips frames instead of falling behind
    this.empty = this.members.size ? 0 : this.empty + DT;
  }
}

export class Hub {
  constructor(store) { this.store = store; this.rooms = new Map(); this.online = new Map(); this.next = performance.now(); }
  freshCode() { let c; do c = code(5); while (this.rooms.has(c)); return c; }
  room(o) { const r = new Room(this, o); this.rooms.set(r.code, r); return r; }
  quick(sport, mode) { let best = null; for (const r of this.rooms.values()) if (!r.priv && r.sport === sport && r.mode === mode && r.open() && (!best || r.humans() > best.humans())) best = r; return best ?? this.room({ sport, mode }); }
  tick() { for (const r of this.rooms.values()) { try { r.tick(); } catch (e) { console.error('room', r.code, e); for (const s of [...r.members.keys()]) r.drop(s); this.rooms.delete(r.code); continue; } if (r.empty > 5) this.rooms.delete(r.code); } }
  start() { const step = () => { let n = 0, now = performance.now(); if (now - this.next > 500) this.next = now; while (this.next <= now && n++ < 4) { this.tick(); this.next += DT * 1000; } this.loop = setTimeout(step, Math.max(1, this.next - performance.now())); }; step(); }
  stop() { clearTimeout(this.loop); }
  credit(prof, p, winner, room) { if (!p) return; const s = prof.stats, d = p.stats.pts - (p.credited ?? 0); if (d > 0) { if (room.sport) s.goals += d; else s.points += d; } p.credited = p.stats.pts; if (winner !== null && p.team >= 0) { s.games++; if (winner === p.team) s.wins++; p.credited = 0; } this.store.save(); }
  status(id) { const c = this.online.get(id); return c ? { on: true, room: c.room && !c.room.priv ? { sport: c.room.sport, mode: c.room.mode } : null, busy: !!c.room } : { on: false }; }
  friendList(p) { const f = id => { const q = this.store.p.get(id); return q && { id, name: q.name, code: q.code, look: q.look, stats: q.stats }; }; return { t: 'friends', friends: p.friends.map(f).filter(Boolean).map(q => ({ ...q, ...this.status(q.id) })), requests: p.requests.map(f).filter(Boolean) }; }
  presence(p) { for (const id of p.friends) { const c = this.online.get(id); if (c) c.send(this.friendList(c.p)); } }
  totals() { let n = 0; const by = {}; for (const r of this.rooms.values()) { n += r.humans(); const k = `${r.sport}:${r.mode}`; by[k] = (by[k] ?? 0) + r.humans(); } return { t: 'online', online: this.online.size, playing: n, rooms: this.rooms.size, by }; }
}
