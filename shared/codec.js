// Compact binary messages for the two hot paths: client inputs and server snapshots.
import { clamp, SHOT_CLOCK } from './constants.js';
export const PROTOCOL = 1, MSG_INPUT = 1, MSG_SNAP = 2;
const TAU = Math.PI * 2, ang = a => Math.round(((a % TAU + TAU) % TAU) / TAU * 255) & 255, i8 = (v, k) => clamp(Math.round(v * k), -127, 127);

/** inputs: [{seq,mx,mz,btn,face}], consecutive seq, newest last */
export function encodeInputs(list) {
  const b = new ArrayBuffer(6 + list.length * 5), d = new DataView(b); d.setUint8(0, MSG_INPUT); d.setUint8(1, list.length); d.setUint32(2, list[list.length - 1].seq);
  list.forEach((i, k) => { const o = 6 + k * 5, f = Number.isFinite(i.face); d.setInt8(o, i8(i.mx, 100)); d.setInt8(o + 1, i8(i.mz, 100)); d.setUint8(o + 2, i.btn & 15 | (f ? 16 : 0)); d.setInt16(o + 3, f ? Math.round(i.face * 10000) : 0); }); return b;
}
export function decodeInputs(d) {
  if (d.byteLength < 6) return null; const n = d.getUint8(1), last = d.getUint32(2); if (n < 1 || n > 8 || d.byteLength !== 6 + n * 5) return null; const out = [];
  for (let k = 0; k < n; k++) { const o = 6 + k * 5, b = d.getUint8(o + 2); out.push({ seq: last - (n - 1 - k), mx: clamp(d.getInt8(o) / 100, -1, 1), mz: clamp(d.getInt8(o + 1) / 100, -1, 1), btn: b & 15, face: b & 16 ? clamp(d.getInt16(o + 3) / 10000, -3.15, 3.15) : NaN }); } return out;
}
/** What the server will see after the round trip; the client predicts with this so both sides agree. */
export const quantizeInput = i => ({ seq: i.seq, mx: i8(i.mx, 100) / 100, mz: i8(i.mz, 100) / 100, btn: i.btn & 15, face: Number.isFinite(i.face) ? Math.round(i.face * 10000) / 10000 : NaN });

const PB = 21, BB = 15, EB = 7, HB = 19;
export function snapshotBody(w) {
  const ps = [...w.players.values()], n = ps.length, m = w.balls.length, e = w.events, b = new ArrayBuffer(HB + 2 + n * PB + m * BB + 1 + e.length * EB), d = new DataView(b); let o = 0;
  d.setUint8(o, MSG_SNAP); d.setUint32(1, w.tickNo); /* 5..8: per-client ack */ d.setUint8(9, w.phase); d.setUint8(10, w.score[0]); d.setUint8(11, w.score[1]); d.setUint8(12, w.period | (w.ot ? 128 : 0)); d.setUint16(13, Math.round(w.clock * 100)); d.setUint8(15, clamp(Math.ceil(w.shotClock), 0, SHOT_CLOCK)); d.setUint8(16, Math.min(255, Math.round(w.pt * 20))); d.setInt8(17, w.winner); d.setUint8(18, w.offence + 1); o = HB;
  d.setUint8(o++, n);
  for (const p of ps) {
    d.setUint8(o, p.id); d.setUint8(o + 1, p.team + 1 | (p.bot ? 4 : 0) | (p.hand ? 8 : 0) | (p.role === 'gk' ? 16 : 0)); d.setInt16(o + 2, Math.round(p.x * 500)); d.setInt16(o + 4, Math.round(p.z * 500)); d.setUint8(o + 6, clamp(Math.round(p.y * 100), 0, 255)); d.setUint8(o + 7, ang(p.yaw));
    d.setInt8(o + 8, i8(p.vx, 12)); d.setInt8(o + 9, i8(p.vz, 12)); d.setInt8(o + 10, i8(p.vy, 20)); d.setUint8(o + 11, p.act); d.setUint16(o + 12, clamp(Math.round(p.at * 1000), 0, 65535)); d.setUint8(o + 14, Math.round(p.stam * 255)); d.setUint8(o + 15, Math.round(p.dph * 255)); d.setUint8(o + 16, p.ball + 1); d.setInt16(o + 17, Math.round(p.gx * 500)); d.setInt16(o + 19, Math.round(p.gz * 500)); o += PB;
  }
  d.setUint8(o++, m);
  for (const q of w.balls) { d.setUint8(o, q.holder < 0 ? 255 : q.holder); d.setUint8(o + 1, q.sport | (q.owner === -2 ? 2 : 0) | (q.inNet ? 4 : 0) | (q.shot ? 8 : 0)); d.setInt16(o + 2, Math.round(q.x * 500)); d.setInt16(o + 4, Math.round(clamp(q.y, 0, 60) * 500)); d.setInt16(o + 6, Math.round(q.z * 500)); d.setInt16(o + 8, clamp(Math.round(q.vx * 500), -32767, 32767)); d.setInt16(o + 10, clamp(Math.round(q.vy * 500), -32767, 32767)); d.setInt16(o + 12, clamp(Math.round(q.vz * 500), -32767, 32767)); d.setUint8(o + 14, clamp(Math.round(q.age * 20), 0, 255)); o += BB; }
  d.setUint8(o++, e.length); for (const v of e) { d.setUint8(o, v.t); d.setUint8(o + 1, v.a); d.setInt16(o + 2, Math.round(v.x * 500)); d.setInt16(o + 4, Math.round(v.z * 500)); d.setUint8(o + 6, clamp(Math.round(v.v * 10), 0, 255)); o += EB; }
  return b;
}
export const setAck = (buf, ack) => new DataView(buf).setUint32(5, ack >>> 0);
export function decodeSnapshot(buf) {
  const d = new DataView(buf); if (d.getUint8(0) !== MSG_SNAP) return null; let o = HB; const s = { tick: d.getUint32(1), ack: d.getUint32(5), phase: d.getUint8(9), score: [d.getUint8(10), d.getUint8(11)], period: d.getUint8(12) & 127, ot: !!(d.getUint8(12) & 128), clock: d.getUint16(13) / 100, shotClock: d.getUint8(15), pt: d.getUint8(16) / 20, winner: d.getInt8(17), offence: d.getUint8(18) - 1, players: [], balls: [], events: [] };
  for (let n = d.getUint8(o++); n--; o += PB) { const f = d.getUint8(o + 1); let yaw = d.getUint8(o + 7) / 255 * TAU; if (yaw > Math.PI) yaw -= TAU; s.players.push({ id: d.getUint8(o), team: (f & 3) - 1, bot: !!(f & 4), hand: f & 8 ? 1 : 0, gk: !!(f & 16), x: d.getInt16(o + 2) / 500, z: d.getInt16(o + 4) / 500, y: d.getUint8(o + 6) / 100, yaw, vx: d.getInt8(o + 8) / 12, vz: d.getInt8(o + 9) / 12, vy: d.getInt8(o + 10) / 20, act: d.getUint8(o + 11), at: d.getUint16(o + 12) / 1000, stam: d.getUint8(o + 14) / 255, dph: d.getUint8(o + 15) / 255, ball: d.getUint8(o + 16) - 1, gx: d.getInt16(o + 17) / 500, gz: d.getInt16(o + 19) / 500 }); }
  for (let n = d.getUint8(o++); n--; o += BB) { const h = d.getUint8(o), f = d.getUint8(o + 1); s.balls.push({ holder: h === 255 ? -1 : h, sport: f & 1, hidden: !!(f & 2), inNet: !!(f & 4), shot: !!(f & 8), x: d.getInt16(o + 2) / 500, y: d.getInt16(o + 4) / 500, z: d.getInt16(o + 6) / 500, vx: d.getInt16(o + 8) / 500, vy: d.getInt16(o + 10) / 500, vz: d.getInt16(o + 12) / 500, age: d.getUint8(o + 14) / 20 }); }
  for (let n = d.getUint8(o++); n--; o += EB) s.events.push({ t: d.getUint8(o), a: d.getUint8(o + 1), x: d.getInt16(o + 2) / 500, z: d.getInt16(o + 4) / 500, v: d.getUint8(o + 6) / 10 });
  return s;
}
