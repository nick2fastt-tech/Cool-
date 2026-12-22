// Third-person camera: behind the play, never through a wall, and happy to walk through the gym door.
import { COURT, FIELD, HOOPS, PH, clamp, wrap, venueOf } from '../../../shared/constants.js';
export class Follow {
  constructor() { this.yaw = Math.PI; this.off = 0; this.pitch = 0; this.p = null; this.t = { x: 0, y: 1.2, z: 0 }; this.idle = 9; this.fov = 52; this.shake = 0; }
  drag(dx, dy) { this.off -= dx; this.pitch = clamp(this.pitch + dy, -.5, .55); this.idle = 0; }
  reset() { this.p = null; this.off = 0; this.pitch = 0; }
  update(dt, me, v, ball, s, cam) {
    const k = r => 1 - Math.exp(-r * dt), hoops = venueOf(me.z) === HOOPS, match = v.phase >= PH.COUNT && me.team >= 0 && venueOf(me.z) === s.sport; this.idle += dt; let want = this.yaw, rate = 3.2;
    if (match) { const g = me.team ? -1 : 1, gx = g * (hoops ? COURT.rimX : FIELD.x), gz = hoops ? 0 : FIELD.cz, a = Math.atan2(gx - me.x, (gz - me.z) * .55), base = g * Math.PI / 2; want = base + clamp(wrap(a - base), -.55, .55); if (Math.abs(gx - me.x) < 3) want = base; rate = 2; if (ball && me.ball < 0) { const d = Math.hypot(ball.x - me.x, ball.z - me.z), w = clamp((d - 3) / 4, 0, 1) * .8; want += wrap(Math.atan2(ball.x - me.x, ball.z - me.z) - want) * w; rate = 1.9; } }
    else if (v.aimRim) { const g = me.x > 0 ? 1 : -1; want = Math.atan2(g * COURT.rimX - me.x, -me.z); rate = 2.4; }
    else { const sp = Math.hypot(me.vx, me.vz), d = Math.abs(wrap(Math.atan2(me.vx, me.vz) - this.yaw - this.off)); if (sp > 1 && this.idle > .8 && d < 2.5) { want = this.yaw + wrap(Math.atan2(me.vx, me.vz) - this.yaw); rate = .9; } }
    if (match || v.aimRim) { if (this.idle > 1.6) this.off *= 1 - k(2.4); } else { this.yaw = wrap(this.yaw + this.off); this.off = 0; want = wrap(want); } if (this.idle > 4) this.pitch *= 1 - k(1.2); this.yaw = wrap(this.yaw + wrap(want - this.yaw) * k(rate)); const yaw = this.yaw + this.off, pitch = clamp((hoops ? .30 : .27) + this.pitch, .03, 1.0), D = (hoops ? 5.6 : 7.2) * s.dist * (match ? 1.22 : 1);
    // look a little ahead of the player, toward the ball in a match
    let lx = me.x + Math.sin(yaw) * 1.2, lz = me.z + Math.cos(yaw) * 1.2; if (match && ball) { const w = clamp(9 / (6 + Math.hypot(ball.x - me.x, ball.z - me.z)), .2, .8) * .38; lx += clamp(ball.x - me.x, -7, 7) * w; lz += clamp(ball.z - me.z, -7, 7) * w; } const T = this.t, first = !this.p, q = first ? 1 : k(9); T.x += (lx - T.x) * q; T.z += (lz - T.z) * q; T.y += (1.18 + me.y * .35 - T.y) * q;
    let x = T.x - Math.sin(yaw) * Math.cos(pitch) * D, z = T.z - Math.cos(yaw) * Math.cos(pitch) * D, y = T.y + Math.sin(pitch) * D; const inside = me.z < 13.6;
    if (inside) { x = clamp(x, -19.3, 19.3); if (me.z > 11.5 && Math.abs(x) < 2.1) z = Math.min(z, 16); else z = Math.min(z, 12.9); z = Math.max(z, -9.2); if (z < -8.9) y = Math.max(y, 1.6); y = Math.min(y, 7.2); } else { x = clamp(x, -30.3, 30.3); z = Math.min(z, 64.4); if (z < 14.6) { if (me.z < 17 && Math.abs(x) < 2.1) y = Math.min(y, 2.7); else z = 14.6; } } 
    const P = this.p ??= { x, y, z }, r = first ? 1 : k(10); P.x += (x - P.x) * r; P.y += (y - P.y) * r; P.z += (z - P.z) * r; if (P.z > 12.4 && P.z < 14.6) P.x = clamp(P.x, -1.9, 1.9); if (P.z > 11.8 && P.z < 17 && Math.abs(P.x) < 4) P.y = Math.min(P.y, 2.65); this.shake *= 1 - k(7); const j = this.shake; cam.position.set(P.x + (Math.random() - .5) * j, P.y + (Math.random() - .5) * j, P.z); cam.lookAt(T.x, T.y - Math.max(0, .9 - Math.hypot(P.x - T.x, P.z - T.z) * .2) * .0, T.z); this.world = yaw;
    const f = 50 + clamp(Math.hypot(me.vx, me.vz) - 4.5, 0, 3) * 1.6; this.fov += (f - this.fov) * k(4); if (Math.abs(cam.fov - this.fov) > .02) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
}
