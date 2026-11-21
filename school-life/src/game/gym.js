// Gym class: Coach Davis has everyone huddle up, takes attendance, then free play.
// His blue duffel bag has 3 basketballs (shoot hoops by yourself) and a volleyball
// (play a real game with your classmates). Fitness equipment is coming soon.
import * as THREE from 'three';
import * as L from '../world/layout.js';

const G = L.GYM;
const Y = L.FLOOR2_Y;
const R = 0.12; // ball radius
const RIM_R = 0.2286;
const GRAV = 9.8;

function ballTexture(kind) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (kind === 'basket') {
    ctx.fillStyle = '#d8661f';
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,200,150,.08)';
      ctx.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
    }
    ctx.strokeStyle = '#1b1310';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 128); ctx.lineTo(512, 128); ctx.stroke();
    for (const x of [128, 384]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
    for (const x of [0, 256, 512]) {
      ctx.beginPath();
      ctx.moveTo(x - 70, 0);
      ctx.bezierCurveTo(x - 10, 70, x - 10, 186, x - 70, 256);
      ctx.moveTo(x + 70, 0);
      ctx.bezierCurveTo(x + 10, 70, x + 10, 186, x + 70, 256);
      ctx.stroke();
    }
  } else {
    const cols = ['#f7f7f2', '#2d6cdf', '#ffd23f'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = cols[i % 3];
      ctx.fillRect((i * 512) / 6, 0, 512 / 6 + 1, 256);
    }
    ctx.strokeStyle = 'rgba(0,0,0,.25)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 6; i++) { ctx.beginPath(); ctx.moveTo((i * 512) / 6, 0); ctx.lineTo((i * 512) / 6, 256); ctx.stroke(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

class Ball {
  constructor(mesh, kind) {
    this.mesh = mesh;
    this.kind = kind;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.held = false;
    this.atBag = true;
    this.sleep = true;
    this.spin = new THREE.Vector3();
  }
}

export class Gym {
  constructor(play) {
    this.play = play;
    const world = play.world;
    const zone = world.zones.get('r210');
    this.group = new THREE.Group();
    this.group.name = 'gym:dynamic';
    (zone || world.scene).add(this.group);
    const geo = new THREE.SphereGeometry(R, 28, 18);
    const bmat = new THREE.MeshStandardMaterial({ map: ballTexture('basket'), roughness: 0.7 });
    const vmat = new THREE.MeshStandardMaterial({ map: ballTexture('volley'), roughness: 0.55 });
    this.balls = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(geo, bmat);
      m.castShadow = false;
      this.group.add(m);
      this.balls.push(new Ball(m, 'basket'));
    }
    const vm = new THREE.Mesh(new THREE.SphereGeometry(0.105, 28, 18), vmat);
    this.group.add(vm);
    this.vball = new Ball(vm, 'volley');
    // hoop nets (they swish)
    this.nets = G.rims.map((rim) => {
      const g = new THREE.CylinderGeometry(RIM_R, 0.14, 0.42, 18, 5, true);
      const m = new THREE.Mesh(g, world.M.hoopNet);
      m.position.set(rim.x, G.rimY - 0.21, rim.z);
      this.group.add(m);
      return { mesh: m, base: g.attributes.position.array.slice(), t: 0 };
    });
    // held ball (drawn in front of the camera)
    this.heldMesh = new THREE.Mesh(geo, bmat);
    this.heldMesh.visible = false;
    world.scene.add(this.heldMesh);
    this.holding = null;
    this.charge = 0;
    this.charging = false;
    this.dribble = 0;
    this.phase = null;
    this.volley = null;
    this.stats = { shots: 0, makes: 0, streak: 0 };
    this.resetBalls();
  }

  resetBalls() {
    const bag = G.bag;
    this.balls.forEach((b, i) => {
      b.held = false;
      b.atBag = true;
      b.sleep = true;
      b.vel.set(0, 0, 0);
      b.pos.set(bag.x - 0.22 + i * 0.22, Y + 0.48 + (i === 1 ? 0.06 : 0), bag.z + (i - 1) * 0.04);
      b.mesh.position.copy(b.pos);
      b.mesh.visible = true;
    });
    const v = this.vball;
    v.held = false;
    v.atBag = true;
    v.sleep = true;
    v.pos.set(G.bag.x + 0.42, Y + 0.42, G.bag.z + 0.1);
    v.mesh.position.copy(v.pos);
    this.holding = null;
    this.heldMesh.visible = false;
  }

  get ballsLeft() {
    return this.balls.filter((b) => b.atBag).length;
  }

  // ---------------------------------------------------------------- class flow
  startClass(s, resume) {
    const P = this.play;
    const coach = P.npcs.teacherOf(210);
    this.coach = coach;
    const elapsed = P.game.clock.minutes - s.startMin;
    this.resetBalls();
    if (resume && elapsed > 3) {
      this.phase = 'free';
      return;
    }
    this.phase = 'huddle';
    this.t = 0;
    this.attendT = null;
    if (coach) P.npcs.staffTo(coach, { ...P.world.spots.coach }, { x: P.world.spots.huddle.x, z: P.world.spots.huddle.z });
    this.say('Everybody, huddle up! Come over here so I can take attendance.', true);
  }

  stopClass() {
    if (this.volley) this.endVolleyball(true);
    this.drop(true);
    this.phase = null;
    this.resetBalls();
  }

  say(text, whistle = false) {
    const P = this.play;
    if (whistle) P.audio.whistle(0.6);
    if (P.hereRoom() !== 210) return;
    P.hud.setSubtitle({ who: 'Coach Davis', text });
    P.subUntil = performance.now() + Math.max(4000, text.length * 70);
    P.chat.add('Coach Davis', text, 'teacher');
    if (this.coach) this.coach.gesture = 1.6;
  }

  classUpdate(dt) {
    const P = this.play;
    if (!this.phase || this.phase === 'free') return;
    this.t += dt;
    if (this.phase === 'huddle') {
      const arrived = P.npcs.students.filter((n) => n.state === 'idle' && n.spot && n.spot.room === 210).length;
      if (this.t > 50 || (this.t > 12 && arrived >= P.npcs.students.length * 0.8)) {
        this.phase = 'attendance';
        this.t = 0;
        this.roll = P.npcs.students.slice(0, 14).map((n) => n);
        this.rollI = 0;
        this.rollT = 1.2;
        this.say('Alright, attendance! Say "here" when I call your name.');
      }
    } else if (this.phase === 'attendance') {
      this.rollT -= dt;
      if (this.rollT <= 0) {
        if (this.rollI < this.roll.length) {
          const n = this.roll[this.rollI++];
          if (P.hereRoom() === 210) {
            P.chat.add('Coach Davis', n.name.split(' ')[0] + '?', 'teacher');
            setTimeout(() => {
              n.raiseTarget = 1;
              setTimeout(() => { n.raiseTarget = 0; }, 900);
              if (P.hereRoom() === 210) P.chat.add(n.name, ['Here!', 'Here, Coach!', 'Present!', 'Here!'][this.rollI % 4], 'student');
            }, 550);
          }
          this.rollT = 1.25;
        } else if (!this.askedPlayer) {
          this.askedPlayer = true;
          this.say(P.playerName() + '?');
          this.waitHere = 8;
          this.rollT = 99;
        }
      }
      if (this.askedPlayer && this.waitHere !== null) {
        this.waitHere -= dt;
        if (this.waitHere <= 0) {
          this.waitHere = null;
          if (P.hereRoom() === 210) P.chat.add(P.playerName(), 'Here!', 'me');
          this.letsPlay();
        }
      }
    }
  }

  playerSaidHere() {
    if (this.phase !== 'attendance' || !this.askedPlayer || this.waitHere === null) return false;
    this.waitHere = null;
    setTimeout(() => this.letsPlay(), 900);
    return true;
  }

  letsPlay() {
    const P = this.play;
    this.askedPlayer = false;
    this.phase = 'free';
    this.say('Everyone\'s here! Alright, everyone can play now! Basketballs and the volleyball are in my blue bag. Fitness equipment is coming soon!', true);
    P.npcs.gymFree(false);
    if (this.coach) {
      P.npcs.staffTo(this.coach, { x: 45.2, z: 4.6, y: Y });
      setTimeout(() => { if (this.coach) this.coach.override = null; }, 4000);
    }
    P.progress.addStat('gymClasses', 1);
  }

  // ---------------------------------------------------------------- duffel bag
  async openBag() {
    const P = this.play;
    if (this.holding) {
      this.drop(true);
      P.ui.toast('You put the ball back in the bag.', 'ball', { ms: 1800 });
      return;
    }
    const left = this.ballsLeft;
    const choice = await P.ui.choose("Coach Davis's Bag", [
      { id: 'basket', label: `Basketball (${left} left)`, icon: 'ball', disabled: left === 0, note: left ? 'Shoot hoops by yourself' : 'All 3 are being used' },
      { id: 'volley', label: 'Volleyball', icon: 'volley', disabled: !!this.volley, note: 'Play a game with your classmates' },
      { id: 'fitness', label: 'Fitness equipment', icon: 'lock', disabled: true, note: 'Coming soon!' },
    ]);
    if (choice === 'basket') this.takeBall();
    else if (choice === 'volley') this.startVolleyball();
  }

  takeBall() {
    const b = this.balls.find((x) => x.atBag);
    if (!b) return;
    this.grab(b);
    this.play.ui.toast('You grabbed a basketball! Hold <b>SHOOT</b> and let go when the meter is in the green.', 'ball', { ms: 3600 });
  }

  grab(b) {
    b.atBag = false;
    b.held = true;
    b.sleep = true;
    b.mesh.visible = false;
    this.holding = b;
    this.heldMesh.visible = true;
    this.play.audio.bounce(0.6);
    this.play.refreshActions();
  }

  drop(toBag = false) {
    const b = this.holding;
    if (!b) return;
    const P = this.play;
    this.holding = null;
    this.heldMesh.visible = false;
    b.held = false;
    b.mesh.visible = true;
    this.charging = false;
    if (toBag) {
      b.atBag = true;
      this.resetBalls();
    } else {
      const p = P.player.pos;
      const f = { x: -Math.sin(P.player.yaw), z: -Math.cos(P.player.yaw) };
      b.pos.set(p.x + f.x * 0.5, p.y + 1.0, p.z + f.z * 0.5);
      b.vel.set(f.x * 1.2, 0.5, f.z * 1.2);
      b.sleep = false;
    }
    P.refreshActions();
  }

  // ---------------------------------------------------------------- shooting
  shootStart() {
    if (!this.holding) return;
    this.charging = true;
    this.charge = 0;
    this.chargeT = 0;
  }

  shootRelease() {
    if (!this.holding || !this.charging) return;
    const P = this.play;
    this.charging = false;
    const m = this.charge;
    const b = this.holding;
    this.holding = null;
    this.heldMesh.visible = false;
    b.held = false;
    b.mesh.visible = true;
    const cam = P.game.camera;
    const fwd = new THREE.Vector3();
    cam.getWorldDirection(fwd);
    const start = cam.position.clone().addScaledVector(fwd, 0.35);
    start.y -= 0.05;
    // which hoop are we facing?
    let best = null, bestA = Infinity;
    for (const rim of G.rims) {
      const a = Math.abs(Math.atan2(rim.z - start.z, rim.x - start.x) - Math.atan2(fwd.z, fwd.x));
      const ang = Math.min(a, Math.PI * 2 - a);
      if (ang < bestA) { bestA = ang; best = rim; }
    }
    const err = (m - 0.5) * 0.36;
    if (best && bestA < 0.9) {
      const T = new THREE.Vector3(best.x - best.dir * 0.02, G.rimY, best.z);
      const dx = T.x - start.x, dz = T.z - start.z;
      const d = Math.hypot(dx, dz);
      const h = T.y - start.y;
      let th = Math.max(0.85, Math.min(1.25, 0.82 + 3.0 / Math.max(d, 1)));
      let k = d * Math.tan(th) - h;
      while (k <= 0.05 && th < 1.45) { th += 0.05; k = d * Math.tan(th) - h; }
      const v = Math.sqrt((GRAV * d * d) / (2 * Math.cos(th) ** 2 * k)) * (1 + err);
      const aimErr = Math.max(0, bestA - 0.12) * 0.25 * (Math.random() - 0.5);
      const yaw = Math.atan2(dz, dx) + aimErr;
      b.vel.set(Math.cos(yaw) * v * Math.cos(th), v * Math.sin(th), Math.sin(yaw) * v * Math.cos(th));
      b.target = best;
    } else {
      const v = 6.5 + m * 3;
      b.vel.copy(fwd).multiplyScalar(v);
      b.vel.y += 2.5;
      b.target = null;
    }
    b.pos.copy(start);
    b.sleep = false;
    b.shot = { touched: false, scored: false, prevY: b.pos.y, rim: b.target, t: 0, dist: b.target ? Math.hypot(b.target.x - start.x, b.target.z - start.z) : 0 };
    this.stats.shots++;
    P.player.shootAnim = 0.6;
    P.audio.whoosh();
    P.refreshActions();
  }

  // ---------------------------------------------------------------- physics
  stepBall(b, dt) {
    const P = this.play;
    const p = b.pos, v = b.vel;
    v.y -= GRAV * dt;
    p.addScaledVector(v, dt);
    const r = b.kind === 'volley' ? 0.105 : R;
    // floor + bleachers
    let floorY = Y + r;
    const BL = G.bleachers;
    if (p.z > BL.z0 && p.x > BL.x0 && p.x < BL.x1) {
      const k = Math.min(BL.tiers, Math.floor((p.z - BL.z0) / ((BL.z1 - BL.z0) / BL.tiers)) + 1);
      floorY = Y + 0.4 * k + r;
    }
    if (p.y < floorY) {
      p.y = floorY;
      if (v.y < -0.6) {
        P.audio.bounce(Math.min(1, -v.y / 6));
        if (b.shot && !b.shot.scored && b.shot.rim && !b.shot.reported) {
          b.shot.reported = true;
          this.stats.streak = 0;
          if (!b.shot.touched && P.hereRoom() === 210) P.ui.toast('Airball! 😅 Try again.', 'ball', { ms: 1600 });
          else if (P.hereRoom() === 210) P.ui.toast('So close!', 'ball', { ms: 1400 });
        }
      }
      v.y = -v.y * (b.kind === 'volley' ? 0.55 : 0.72);
      v.x *= 0.9;
      v.z *= 0.9;
      if (Math.abs(v.y) < 0.4) v.y = 0;
    }
    // walls + ceiling
    const x0 = 34.15 + r, x1 = 59.85 - r, z0 = 2.15 + r, z1 = 19.85 - r;
    if (p.x < x0) { p.x = x0; v.x = Math.abs(v.x) * 0.55; }
    if (p.x > x1) { p.x = x1; v.x = -Math.abs(v.x) * 0.55; }
    if (p.z < z0) { p.z = z0; v.z = Math.abs(v.z) * 0.55; }
    if (p.z > z1) { p.z = z1; v.z = -Math.abs(v.z) * 0.55; }
    if (p.y > G.ceil - r) { p.y = G.ceil - r; v.y = -Math.abs(v.y) * 0.4; }
    if (b.kind !== 'basket') return;
    // backboards + rims
    for (const rim of G.rims) {
      const face = rim.x - rim.dir * 0.381;
      const side = (p.x - face) * rim.dir;
      if (side < r && side > -0.08 && Math.abs(p.z - rim.z) < 0.915 + r * 0.5 && p.y > Y + 2.9 - r && p.y < Y + 3.97 + r) {
        p.x = face + rim.dir * r;
        v.x = Math.abs(v.x) * rim.dir * 0.55;
        if (b.shot) b.shot.touched = true;
        P.audio.backboard();
      }
      const dx = p.x - rim.x, dz = p.z - rim.z;
      const dh = Math.hypot(dx, dz) || 1e-6;
      const cx = rim.x + (dx / dh) * RIM_R, cz = rim.z + (dz / dh) * RIM_R;
      const ox = p.x - cx, oy = p.y - G.rimY, oz = p.z - cz;
      const od = Math.hypot(ox, oy, oz);
      if (od < r + 0.011) {
        const nx = ox / od, ny = oy / od, nz = oz / od;
        const push = r + 0.011 - od;
        p.x += nx * push; p.y += ny * push; p.z += nz * push;
        const vn = v.x * nx + v.y * ny + v.z * nz;
        if (vn < 0) {
          v.x -= 1.55 * vn * nx; v.y -= 1.55 * vn * ny; v.z -= 1.55 * vn * nz;
          if (b.shot) b.shot.touched = true;
          if (-vn > 0.8) P.audio.rim();
        }
      }
      // made it? (the ball's centre drops through the hoop)
      if (b.shot && !b.shot.scored && b.shot.prevY > G.rimY && p.y <= G.rimY && dh < RIM_R - r * 0.35) {
        b.shot.scored = true;
        this.scored(b, rim);
      }
    }
    if (b.shot) b.shot.prevY = p.y;
    // volleyball net
    if (Math.abs(p.x - G.netX) < r && p.z > 4.6 && p.z < 15.4 && p.y > Y + 1.24 && p.y < Y + 2.24) {
      v.x *= -0.2;
      p.x = G.netX + Math.sign(p.x - G.netX || 1) * r;
    }
  }

  scored(b, rim) {
    const P = this.play;
    const ni = G.rims.indexOf(rim);
    if (this.nets[ni]) this.nets[ni].t = 1;
    b.vel.multiplyScalar(0.45);
    this.stats.makes++;
    this.stats.streak++;
    const three = b.shot.dist > 6.02;
    P.audio.swish();
    if (!b.shot.touched) setTimeout(() => P.audio.cheer(), 150);
    P.progress.addStat('baskets', 1);
    P.progress.max('bestStreak', this.stats.streak);
    if (P.hereRoom() === 210) {
      const msg = !b.shot.touched ? 'SWISH! 🏀' : three ? 'Three pointer! 🔥' : 'Bucket! 🏀';
      P.ui.toast(`${msg} <small>${this.stats.makes}/${this.stats.shots}${this.stats.streak > 1 ? ' &middot; ' + this.stats.streak + ' in a row' : ''}</small>`, 'ball', { ms: 1800 });
    }
  }

  // ---------------------------------------------------------------- volleyball
  startVolleyball() {
    const P = this.play;
    const N = P.npcs;
    const players = N.students.slice();
    const teamA = players.slice(0, Math.min(5, Math.floor(players.length / 2)));
    const teamB = players.slice(teamA.length, teamA.length + Math.min(6, players.length - teamA.length));
    const slots = (team) => (team === 'A'
      ? [[44.9, 7.2], [44.9, 12.8], [41.0, 10.0], [40.4, 6.8], [40.4, 13.2]]
      : [[49.1, 7.2], [49.1, 10.0], [49.1, 12.8], [53.6, 6.8], [53.6, 10.0], [53.6, 13.2]]);
    const assign = (list, team) => list.forEach((n, i) => {
      const [x, z] = slots(team)[i % slots(team).length];
      if (n.seat && n.seat.occupant === n) n.seat.occupant = null;
      n.seat = null;
      n.spot = null;
      n.path = [];
      n.pending = null;
      n.volley = { team, home: { x, z }, target: { x, z } };
      n.state = n.sit > 0.5 ? 'volleyStand' : 'volley';
      n.sitT = 0;
      n.faceTo = null;
      n.chatty = false;
    });
    assign(teamA, 'A');
    assign(teamB, 'B');
    this.volley = { teamA, teamB, score: { A: 0, B: 0 }, state: 'toCourt', t: 0, server: 'A', touches: 0, side: null, last: null, ball: this.vball, flight: null, playerTurn: false, prompt: null };
    const v = this.vball;
    v.atBag = false;
    v.mesh.visible = true;
    P.player.volleyHome = { x: 45.4, z: 10.0 };
    this.say('Volleyball! Get on the court. First team to 11 wins!', true);
    P.ui.toast('Volleyball! Stand on the left side of the net. Tap the big button when the ball comes to you!', 'volley', { big: true, ms: 4600 });
    this.updateScoreboard();
    P.refreshActions();
  }

  endVolleyball(silent = false) {
    const P = this.play;
    const V = this.volley;
    if (!V) return;
    for (const n of V.teamA.concat(V.teamB)) { n.volley = null; n.state = 'idle'; n.shoot = 0; }
    this.volley = null;
    this.vball.atBag = true;
    this.resetBalls();
    if (!silent) {
      P.npcs.gymFree(false);
      this.say('Good game, everybody!');
    }
    this.updateScoreboard();
    P.refreshActions();
  }

  /** Launch the volleyball from p0 so it lands at (x, z) after `time` seconds. */
  launch(p0, x, z, time, peakFrom = null) {
    const b = this.vball;
    b.pos.copy(p0);
    const tgt = new THREE.Vector3(x, Y + 0.105, z);
    b.vel.set((tgt.x - p0.x) / time, (tgt.y - p0.y + 0.5 * GRAV * time * time) / time, (tgt.z - p0.z) / time);
    b.sleep = false;
    this.volley.flight = { land: { x, z }, t: 0, time };
    void peakFrom;
  }

  sideOf(x) {
    return x < G.netX ? 'A' : 'B';
  }

  volleyUpdate(dt) {
    const V = this.volley;
    if (!V) return;
    const P = this.play;
    const b = this.vball;
    V.t += dt;
    // move NPC players toward their targets
    for (const n of V.teamA.concat(V.teamB)) {
      if (n.state === 'volleyStand') {
        n.sitT += dt / 0.6;
        n.sit = Math.max(0, 1 - n.sitT);
        if (n.sitT >= 1) { n.sit = 0; n.state = 'volley'; }
        continue;
      }
      const t = n.volley.target;
      const dx = t.x - n.x, dz = t.z - n.z;
      const d = Math.hypot(dx, dz);
      const sp = V.state === 'toCourt' ? 1.6 : 3.2;
      if (d > 0.05) {
        const step = Math.min(d, sp * dt);
        n.x += (dx / d) * step;
        n.z += (dz / d) * step;
        n.walkPhase += (step / 0.62) * Math.PI;
        n.walk += (1 - n.walk) * Math.min(1, dt * 6);
      } else n.walk = Math.max(0, n.walk - dt * 4);
      n.y = Y;
      const look = b.mesh.visible ? b.pos : { x: G.netX, z: n.z };
      n.yaw += (((Math.atan2(look.x - n.x, look.z - n.z) - n.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 6);
      n.shoot = Math.max(0, (n.shoot || 0) - dt * 2.5);
    }
    if (V.state === 'toCourt') {
      if (V.t > 4) { V.state = 'serve'; V.t = 0; }
      b.pos.set(45.0, Y + 1.1, 10);
      b.mesh.position.copy(b.pos);
      return;
    }
    if (V.state === 'point') {
      if (V.t > 2.2) {
        if (V.score.A >= 11 || V.score.B >= 11) {
          const won = V.score.A > V.score.B;
          this.say(won ? `Game over! Your team wins ${V.score.A} to ${V.score.B}! 🏆` : `Game over! The other team wins ${V.score.B} to ${V.score.A}. Good game!`, true);
          if (won) { P.progress.addStat('volleyWins', 1); P.audio.cheer(); }
          V.state = 'over';
          V.t = 0;
          return;
        }
        V.state = 'serve';
        V.t = 0;
        V.touches = 0;
      }
      return;
    }
    if (V.state === 'over') {
      if (V.t > 4) this.endVolleyball();
      return;
    }
    if (V.state === 'serve') {
      V.touches = 0;
      V.last = V.server;
      if (V.server === 'A') {
        // the player serves for team A from the back line
        b.sleep = true;
        const p = P.player.pos;
        const f = { x: -Math.sin(P.player.yaw), z: -Math.cos(P.player.yaw) };
        b.pos.set(p.x + f.x * 0.45, p.y + 1.25 + Math.sin(V.t * 4) * 0.05, p.z + f.z * 0.45);
        b.mesh.position.copy(b.pos);
        V.prompt = 'SERVE';
      } else {
        const server = V.teamB[V.teamB.length - 1] || V.teamB[0];
        if (server) server.volley.target = { x: 55.6, z: 7.4 };
        b.sleep = true;
        if (server) b.pos.set(server.x - 0.4, Y + 1.5 + Math.min(1, V.t) * 0.8, server.z);
        b.mesh.position.copy(b.pos);
        V.prompt = null;
        if (V.t > 2.4 && server) {
          server.shoot = 1;
          P.audio.hit();
          this.launch(b.pos.clone(), 39.5 + Math.random() * 6.5, 6.4 + Math.random() * 7.2, 1.55);
          V.side = 'A';
          V.touches = 0;
          V.last = 'B';
          V.state = 'rally';
          V.t = 0;
          this.assignReceiver();
        }
      }
      this.updateActionLabel();
      return;
    }
    if (V.state === 'rally') {
      // physics for the volleyball
      const sub = 3;
      for (let i = 0; i < sub; i++) this.stepBall(b, dt / sub);
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.x += dt * 6;
      b.mesh.rotation.z += dt * 4;
      const fl = V.flight;
      if (fl) fl.t += dt;
      // the receiving NPC hits it when it comes down to them
      const recv = V.receiver;
      if (recv && recv !== 'player' && b.vel.y < 0 && b.pos.y < Y + 2.4) {
        const d = Math.hypot(b.pos.x - recv.x, b.pos.z - recv.z);
        if (d < 1.1) this.npcHit(recv);
      }
      // the player's turn: show the button while the ball is reachable
      if (recv === 'player') {
        const p = P.player.pos;
        const d = Math.hypot(b.pos.x - p.x, b.pos.z - p.z);
        V.prompt = d < 2.2 && b.pos.y < Y + 3.4 && b.vel.y < 1 ? (V.touches === 0 ? 'BUMP' : V.touches === 1 ? 'SET' : 'SPIKE') : null;
      } else V.prompt = null;
      this.updateActionLabel();
      // landed?
      if (b.pos.y <= Y + 0.11 && b.vel.y <= 0.01) {
        const inA = b.pos.x >= 38 && b.pos.x < G.netX && b.pos.z >= 5.5 && b.pos.z <= 14.5;
        const inB = b.pos.x > G.netX && b.pos.x <= 56 && b.pos.z >= 5.5 && b.pos.z <= 14.5;
        let winner;
        if (inA) winner = 'B';
        else if (inB) winner = 'A';
        else winner = V.last === 'A' ? 'B' : 'A';
        this.point(winner, inA || inB ? null : 'Out!');
      }
    }
  }

  assignReceiver() {
    const V = this.volley;
    const P = this.play;
    const L2 = V.flight ? V.flight.land : { x: this.vball.pos.x, z: this.vball.pos.z };
    const team = V.side === 'A' ? V.teamA : V.teamB;
    let best = null, bd = Infinity;
    for (const n of team) {
      const d = Math.hypot(n.x - L2.x, n.z - L2.z);
      if (d < bd) { bd = d; best = n; }
    }
    if (V.side === 'A') {
      const p = P.player.pos;
      const dp = Math.hypot(p.x - L2.x, p.z - L2.z);
      if (dp < 3.2 || dp < bd || !best) {
        V.receiver = 'player';
        for (const n of V.teamA) n.volley.target = { ...n.volley.home };
        return;
      }
    }
    V.receiver = best;
    for (const n of team) n.volley.target = n === best ? { x: L2.x - (V.side === 'A' ? 0.3 : -0.3), z: L2.z } : { ...n.volley.home };
  }

  npcHit(n) {
    const V = this.volley;
    const P = this.play;
    const b = this.vball;
    const team = n.volley.team;
    n.shoot = 1;
    P.audio.hit();
    V.touches++;
    V.last = team;
    const skill = team === 'A' ? 0.86 : 0.82;
    if (Math.random() > skill) {
      // shanked it
      this.launch(b.pos.clone(), b.pos.x + (Math.random() - 0.5) * 6, b.pos.z + (Math.random() < 0.5 ? -6 : 6), 1.0);
      V.receiver = null;
      return;
    }
    const mine = team === 'A' ? { x0: 38.6, x1: 46.2 } : { x0: 47.8, x1: 55.4 };
    if (V.touches < 3 && Math.random() < 0.85) {
      // pass to a teammate near the net
      const tx = team === 'A' ? 45.2 : 48.8;
      this.launch(b.pos.clone(), tx, 8 + Math.random() * 4, 1.15);
      V.side = team;
    } else {
      // over the net
      const ox = team === 'A' ? 48.5 + Math.random() * 7 : 39 + Math.random() * 7;
      this.launch(b.pos.clone(), ox, 6.2 + Math.random() * 7.6, V.touches >= 3 ? 0.95 : 1.35);
      V.side = team === 'A' ? 'B' : 'A';
      V.touches = 0;
    }
    void mine;
    this.assignReceiver();
  }

  /** The player tapped the volleyball button. */
  volleyAction() {
    const V = this.volley;
    const P = this.play;
    if (!V) return;
    const b = this.vball;
    if (V.state === 'serve' && V.server === 'A') {
      P.player.shootAnim = 0.5;
      P.audio.hit();
      this.launch(b.pos.clone(), 48.6 + Math.random() * 6.5, 6.4 + Math.random() * 7.2, 1.45);
      V.side = 'B';
      V.touches = 0;
      V.last = 'A';
      V.state = 'rally';
      V.t = 0;
      this.assignReceiver();
      return;
    }
    if (V.state !== 'rally' || V.receiver !== 'player' || !V.prompt) return;
    P.player.shootAnim = 0.5;
    P.audio.hit();
    V.touches++;
    V.last = 'A';
    if (V.prompt === 'SPIKE' || V.touches >= 3) {
      this.launch(b.pos.clone(), 49 + Math.random() * 6, 6.4 + Math.random() * 7.2, 0.8);
      V.side = 'B';
      V.touches = 0;
      if (P.hereRoom() === 210) P.ui.toast('SPIKE! 💥', 'volley', { ms: 1200 });
    } else if (V.touches === 1 && Math.random() < 0.4) {
      this.launch(b.pos.clone(), 49 + Math.random() * 6, 6.4 + Math.random() * 7.2, 1.4);
      V.side = 'B';
      V.touches = 0;
    } else {
      this.launch(b.pos.clone(), 45.0, 8 + Math.random() * 4, 1.1);
      V.side = 'A';
    }
    this.assignReceiver();
  }

  point(winner, why = null) {
    const V = this.volley;
    const P = this.play;
    V.score[winner]++;
    V.server = winner;
    V.state = 'point';
    V.t = 0;
    V.prompt = null;
    V.receiver = null;
    this.updateActionLabel();
    this.updateScoreboard();
    if (P.hereRoom() === 210) {
      P.ui.toast(`${why ? why + ' ' : ''}${winner === 'A' ? 'Point for your team!' : 'Point for the other team.'} <b>${V.score.A} - ${V.score.B}</b>`, 'volley', { ms: 2000 });
      if (winner === 'A') P.audio.cheer();
    }
    for (const n of V.teamA.concat(V.teamB)) n.volley.target = { ...n.volley.home };
  }

  updateActionLabel() {
    const V = this.volley;
    const label = V ? V.prompt : null;
    if (this._label !== label) {
      this._label = label;
      this.play.refreshActions();
    }
  }

  updateScoreboard() {
    const tex = this.play.world.T.scoreboardTex;
    if (!tex || !tex.image) return;
    const c = tex.image;
    const ctx = c.getContext('2d');
    const W = c.width, H = c.height;
    ctx.fillStyle = '#101216';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ffc72c';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, W - 12, H - 12);
    ctx.fillStyle = '#ffc72c';
    ctx.font = '44px "Luckiest Guy", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HOME', 150, 70);
    ctx.fillText('GUEST', W - 150, 70);
    ctx.fillStyle = '#ff3b30';
    ctx.font = '700 120px Fredoka, sans-serif';
    const V = this.volley;
    const a = V ? V.score.A : 0, b = V ? V.score.B : 0;
    ctx.fillText(String(a).padStart(2, '0'), 150, 190);
    ctx.fillText(String(b).padStart(2, '0'), W - 150, 190);
    ctx.fillStyle = '#ffd60a';
    ctx.font = '700 46px Fredoka, sans-serif';
    ctx.fillText(V ? 'VOLLEYBALL' : 'OWLS', W / 2, 150);
    tex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const P = this.play;
    this.classUpdate(dt);
    // basketballs
    for (const b of this.balls) {
      if (b.held || b.sleep) continue;
      const sub = 4;
      for (let i = 0; i < sub; i++) this.stepBall(b, dt / sub);
      b.mesh.position.copy(b.pos);
      const sp = Math.hypot(b.vel.x, b.vel.z);
      b.mesh.rotation.x += b.vel.z * dt / R;
      b.mesh.rotation.z -= b.vel.x * dt / R;
      if (sp < 0.04 && Math.abs(b.vel.y) < 0.05 && b.pos.y < Y + 0.2) {
        b.sleep = true;
        b.shot = null;
      }
      // pick up a loose ball by walking into it
      if (!this.holding && !this.volley && b.pos.y < Y + 1.2) {
        const p = P.player.pos;
        if ((b.pos.x - p.x) ** 2 + (b.pos.z - p.z) ** 2 < 0.5 && Math.abs(p.y - Y) < 0.5 && (!b.shot || b.shot.t > 0.6)) this.grab(b);
      }
      if (b.shot) b.shot.t += dt;
    }
    for (const b of this.balls) {
      if (!b.held && b.sleep && !b.atBag && !this.holding && !this.volley) {
        const p = P.player.pos;
        if ((b.pos.x - p.x) ** 2 + (b.pos.z - p.z) ** 2 < 0.45 && Math.abs(p.y - Y) < 0.5) this.grab(b);
      }
    }
    // nets
    for (const n of this.nets) {
      if (n.t <= 0) continue;
      n.t = Math.max(0, n.t - dt * 1.6);
      const pos = n.mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const by = n.base[i * 3 + 1];
        const k = (0.21 - by) / 0.42;
        const wob = Math.sin((1 - n.t) * 14) * n.t * 0.05 * k;
        pos.setX(i, n.base[i * 3] * (1 + wob * 2));
        pos.setZ(i, n.base[i * 3 + 2] * (1 + wob * 2));
        pos.setY(i, by - n.t * 0.06 * k);
      }
      pos.needsUpdate = true;
    }
    // charge meter
    if (this.charging) {
      this.chargeT += dt;
      this.charge = 0.5 - 0.5 * Math.cos(this.chargeT * Math.PI * 1.25);
      P.hud.setMeter(this.charge);
    } else P.hud.setMeter(null);
    // the ball you're holding (dribble while you walk)
    if (this.holding) {
      const cam = P.game.camera;
      const pl = P.player;
      const fwd = new THREE.Vector3(-Math.sin(pl.yaw), 0, -Math.cos(pl.yaw));
      const right = new THREE.Vector3(Math.cos(pl.yaw), 0, -Math.sin(pl.yaw));
      const moving = pl.speed > 0.6 && !this.charging;
      let y;
      if (moving) {
        const prev = this.dribble;
        this.dribble += dt * (3.2 + pl.speed * 0.6);
        y = pl.pos.y + R + (pl.eye - 0.62 - R) * Math.abs(Math.cos(this.dribble));
        if (Math.floor(prev / Math.PI + 0.5) !== Math.floor(this.dribble / Math.PI + 0.5)) P.audio.bounce(0.55);
      } else {
        y = cam.position.y - (this.charging ? 0.08 - this.charge * 0.12 : 0.42);
        this.dribble = 0;
      }
      const dist = this.charging ? 0.38 : 0.48;
      this.heldMesh.position.set(pl.pos.x + fwd.x * dist + right.x * (this.charging ? 0.0 : 0.16), y, pl.pos.z + fwd.z * dist + right.z * (this.charging ? 0.0 : 0.16));
      this.heldMesh.rotation.x += dt * (moving ? 6 : 0.5);
    }
    this.volleyUpdate(dt);
  }

  /** Buttons to show on the HUD. */
  actions() {
    const V = this.volley;
    if (V) {
      const list = [];
      if (V.prompt) list.push({ id: 'volley', label: V.prompt, icon: 'volley', big: true });
      list.push({ id: 'quitVolley', label: 'QUIT', icon: 'close' });
      return list;
    }
    if (this.holding) return [{ id: 'shoot', label: 'SHOOT', icon: 'ball', big: true, hold: true }, { id: 'dropBall', label: 'DROP', icon: 'back' }];
    return [];
  }
}
