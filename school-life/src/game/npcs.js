// Your classmates and the school staff. Classmates follow YOUR grade's schedule as one
// class: they walk to each room (stairs included), sit, write, raise hands, line up for
// lunch, huddle up in gym... Teachers stay in their rooms. Everyone is a detailed human
// from humans.js (instanced: one draw call per body part type).
import * as THREE from 'three';
import * as L from '../world/layout.js';
import { NavGraph } from '../world/nav.js';
import { HumanRenderer, randomLook, poseHuman } from './humans.js';
import { mulberry32 } from '../engine/textures.js';

const PI = Math.PI;
const CAPACITY = 56;

export const STUDENT_NAMES = {
  male: ['Jayden', 'Marcus', 'Ethan', 'Malik', 'Carlos', 'Liam', 'Darius', 'Noah', 'Andre', 'Kevin', 'Mateo', 'Isaiah', 'Tyler', 'Jamal', 'Aiden', 'Omar', 'Lucas', 'DeShawn', 'Elijah', 'Ryan'],
  female: ['Aaliyah', 'Sofia', 'Emma', 'Jasmine', 'Mia', 'Zoe', 'Imani', 'Chloe', 'Maya', 'Destiny', 'Ava', 'Nia', 'Isabella', 'Kayla', 'Layla', 'Grace', 'Amara', 'Lily', 'Brianna', 'Hannah'],
};

export const STAFF = {
  101: { name: 'Mr. Rivera', gender: 'male', subject: 'Math' },
  102: { name: 'Ms. Brooks', gender: 'female', subject: 'Drama' },
  103: { name: 'Mrs. Chen', gender: 'female', subject: 'Algebra I' },
  104: { name: 'Dr. Patel', gender: 'male', subject: 'Science' },
  105: { name: 'Ms. Johnson', gender: 'female', subject: 'English' },
  106: { name: 'Mrs. Lee', gender: 'female', subject: 'Library' },
  107: { name: 'Mr. Carter', gender: 'male', subject: 'Social Studies' },
  201: { name: 'Ms. Okafor', gender: 'female', subject: 'Art' },
  202: { name: 'Señora Morales', gender: 'female', subject: 'Spanish' },
  210: { name: 'Coach Davis', gender: 'male', subject: 'Gym', staff: 'coach' },
  220: { name: 'Ms. Rosa', gender: 'female', subject: 'Lunch', staff: 'lunch' },
  office: { name: 'Principal Harris', gender: 'male', subject: 'Principal' },
};

function angDiff(a, b) {
  return ((b - a + PI * 3) % (PI * 2)) - PI;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

let uid = 0;
class Person {
  constructor({ name, gender, look, teacher = false, room = null, rand }) {
    this.id = uid++;
    this.name = name;
    this.gender = gender;
    this.look = look;
    this.teacher = teacher;
    this.room = room;
    this.rand = rand;
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0;
    this.speed = 1.2 + rand() * 0.3;
    this.lane = 0.35 + rand() * 0.55;
    this.state = 'idle';
    this.path = [];
    this.pi = 0;
    this.seat = null;
    this.spot = null;
    this.walkPhase = rand() * PI * 2;
    this.walk = 0;
    this.sit = 0;
    this.t = rand() * 100;
    this.blockT = 0;
    this.ghost = 0;
    this.lookYaw = 0;
    this.lookTarget = 0;
    this.lookTimer = rand() * 4;
    this.gesture = 0;
    this.raise = 0;
    this.raiseTarget = 0;
    this.wave = 0;
    this.eat = 0;
    this.carry = 0;
    this.carryTarget = 0;
    this.write = false;
    this.visible = true;
    this.zone = 'corridor';
    this.pending = null;
    this.arrive = null;
    this.tray = false;
    this.paper = false;
  }
}

export class NPCs {
  constructor(world, scene, T) {
    this.world = world;
    this.scene = scene;
    this.physics = world.physics;
    this.doors = world.doors;
    this.nav = new NavGraph(world.doors);
    this.renderer = new HumanRenderer(scene, T, CAPACITY, { name: 'npc' });
    this.students = [];
    this.staff = [];
    this.all = [];
    this.seatsByRoom = {};
    for (const s of world.seats) (this.seatsByRoom[s.room] = this.seatsByRoom[s.room] || []).push(s);
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._one = new THREE.Vector3(1, 1, 1);
    this._e = new THREE.Euler();
    this._pos = [];
    this.trayColor = new THREE.Color(0x3a8f5f);
    this.foodColor = new THREE.Color(0xe39b3b);
    const blobGeo = new THREE.PlaneGeometry(0.75, 0.75).rotateX(-PI / 2);
    this.blobs = new THREE.InstancedMesh(blobGeo, world.M.shadowBlob, CAPACITY);
    this.blobs.frustumCulled = false;
    this.blobs.renderOrder = 1;
    this.blobs.name = 'npc:blobs';
    this.blobs.count = 0;
    scene.add(this.blobs);
    this.lineQueue = [];
    this.lineTimer = 0;
    this.mode = null;
    this.makeStaff();
    this.all = this.staff.slice();
    this.hideAll();
  }

  makeStaff() {
    const rand = mulberry32(4242);
    for (const t of this.world.teachers) {
      const info = STAFF[t.room];
      if (!info) continue;
      const look = randomLook(rand, info.gender, { staff: info.staff || 'teacher' });
      if (info.staff === 'lunch') look.hair = 'bun';
      const p = new Person({ name: info.name, gender: info.gender, look, teacher: true, room: t.room, rand });
      p.spotDef = t;
      p.speed = 0.85;
      this.renderer.prepare(p);
      this.staff.push(p);
    }
    const look = { ...randomLook(rand, 'male', { staff: 'teacher' }), hair: 'buzz', hairColor: 0, body: 'broad', height: 2 };
    const pr = new Person({ name: STAFF.office.name, gender: 'male', look, teacher: true, room: 'office', rand });
    pr.principal = true;
    pr.officeSeat = { x: 58.62, z: 17.6, y: 0, seatH: 0.47, yaw: PI / 2, type: 'chair' };
    this.renderer.prepare(pr);
    this.staff.push(pr);
    this.principal = pr;
  }

  /** Create your class: `count` classmates (the same faces every time for the same seed). */
  setup(count, seed) {
    const key = count + ':' + seed;
    if (this.classKey === key) return;
    this.classKey = key;
    for (const s of this.world.seats) if (s.occupant && s.occupant !== 'player') s.occupant = null;
    const rand = mulberry32(seed >>> 0);
    const names = { male: STUDENT_NAMES.male.slice(), female: STUDENT_NAMES.female.slice() };
    for (const g of ['male', 'female']) {
      for (let i = names[g].length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [names[g][i], names[g][j]] = [names[g][j], names[g][i]];
      }
    }
    const used = { male: 0, female: 0 };
    this.students = [];
    for (let i = 0; i < count; i++) {
      let gender = rand() < 0.5 ? 'male' : 'female';
      if (used[gender] >= names[gender].length) gender = gender === 'male' ? 'female' : 'male';
      const name = names[gender][used[gender]++ % names[gender].length];
      const look = randomLook(rand, gender);
      const p = new Person({ name, gender, look, rand });
      p.persona = Math.floor(rand() * 6);
      this.renderer.prepare(p);
      this.students.push(p);
    }
    this.all = this.students.concat(this.staff);
  }

  hideAll() {
    for (const n of this.all) n.visible = false;
    this.renderer.begin();
    this.renderer.end();
    this.blobs.count = 0;
  }

  actorPositions() {
    const a = this._pos;
    a.length = 0;
    for (const n of this.all) if (n.state === 'walk' || n.state === 'pace') a.push(n);
    return a;
  }

  teacherOf(room) {
    return this.staff.find((t) => t.room === room);
  }

  byName(name) {
    const n = name.toLowerCase();
    return this.all.find((p) => {
      const pn = p.name.toLowerCase();
      return pn === n || pn.split(' ').pop() === n || pn.split(' ')[0] === n;
    });
  }

  studentsIn(room) {
    return this.students.filter((s) => (s.seat && s.seat.room === room) || (s.spot && s.spot.room === room));
  }

  // ---------------------------------------------------------------- seats + routes
  pickSeat(room, n, type = null) {
    const free = (this.seatsByRoom[room] || []).filter((s) => !s.occupant && (!type || s.type === type));
    if (!free.length) return null;
    free.sort((a, b) => (a.priority || 0) - (b.priority || 0));
    const idx = Math.floor(Math.pow(n.rand(), 1.6) * Math.min(free.length, 14));
    return free[Math.min(idx, free.length - 1)];
  }

  place(n, x, z, yaw, y = null) {
    n.x = x;
    n.z = z;
    n.y = y !== null ? y : this.physics.groundAt(x, z, 0.5) ?? 0;
    n.yaw = yaw;
  }

  seatNow(n, seat) {
    if (n.seat && n.seat.occupant === n) n.seat.occupant = null;
    seat.occupant = n;
    n.seat = seat;
    n.spot = null;
    this.place(n, seat.x, seat.z, seat.yaw + PI, seat.y);
    n.state = 'seated';
    n.sit = 1;
    n.walk = 0;
    n.path = [];
  }

  /** Where n starts from: walk points back to a graph node. */
  exitFrom(n) {
    if (n.seat) {
      const s = n.seat;
      const pts = [{ x: s.ax, z: s.az, y: s.y }];
      for (let i = s.path.length - 2; i >= 0; i--) pts.push({ x: s.path[i].x, z: s.path[i].z, y: s.y });
      return { pts, node: this.nav.doorIn[s.room], room: s.room };
    }
    if (n.spot && n.spot.room) {
      return { pts: [], node: this.nav.doorIn[n.spot.room], room: n.spot.room };
    }
    return { pts: [], node: this.nav.nearest(n.x, n.z, n.y), room: null };
  }

  /** Path to {seat} | {room, spot:{x,z,y,face?,path?}} | {hall:{x,z,y}}. */
  pathTo(n, dest) {
    const ex = this.exitFrom(n);
    const targetRoom = dest.seat ? dest.seat.room : dest.room !== undefined ? dest.room : null;
    if (targetRoom !== null && ex.room === targetRoom) {
      const pts = n.seat ? [{ x: n.seat.ax, z: n.seat.az, y: n.seat.y }] : [];
      if (dest.seat) {
        const sp = dest.seat.path;
        for (let i = 1; i < sp.length; i++) pts.push({ x: sp[i].x, z: sp[i].z, y: dest.seat.y });
      } else {
        if (dest.spot.path) pts.push(...dest.spot.path);
        pts.push({ x: dest.spot.x, z: dest.spot.z, y: dest.spot.y });
      }
      return pts;
    }
    const goal = targetRoom !== null ? this.nav.doorIn[targetRoom] : this.nav.nearest(dest.hall.x, dest.hall.z, dest.hall.y);
    const ids = this.nav.route(ex.node, goal);
    const gpts = this.nav.points(ids, n.lane);
    if (!ex.pts.length && gpts.length > 1) {
      const g0 = gpts[0];
      if ((g0.x - n.x) ** 2 + (g0.z - n.z) ** 2 < 0.25) gpts.shift();
    }
    const pts = ex.pts.concat(gpts);
    if (dest.seat) {
      const sp = dest.seat.path;
      for (let i = 1; i < sp.length; i++) pts.push({ x: sp[i].x, z: sp[i].z, y: dest.seat.y });
    } else if (dest.spot) {
      if (dest.spot.path) pts.push(...dest.spot.path);
      pts.push({ x: dest.spot.x, z: dest.spot.z, y: dest.spot.y });
    } else {
      pts.push({ x: dest.hall.x, z: dest.hall.z, y: dest.hall.y });
    }
    return pts;
  }

  /** Send n somewhere. onArrive(n) runs when they get there (after sitting down for seats). */
  send(n, dest, onArrive = null, delay = 0) {
    if (delay > 0) {
      if (dest.seat) dest.seat.occupant = n;
      n.pending = { dest, onArrive, delay };
      return;
    }
    const path = this.pathTo(n, dest);
    if (n.seat && n.seat.occupant === n) n.seat.occupant = null;
    n.arrive = onArrive;
    n.path = path;
    n.pi = 0;
    if (dest.seat) dest.seat.occupant = n;
    n.seatGoal = dest.seat || null;
    n.spotGoal = dest.spot ? { ...dest.spot, room: dest.room } : dest.hall ? { ...dest.hall, room: null } : null;
    n.faceTo = null;
    n.chatty = false;
    if (n.sit > 0.01) {
      n.state = 'standing';
      n.sitT = 0;
      n.sitFrom = { x: n.x, z: n.z, y: n.y };
    } else n.state = 'walk';
    n.seat = null;
    n.spot = null;
  }

  /** The player sat in a seat a classmate was heading to: pick another one. */
  seatTaken(seat) {
    for (const n of this.students) {
      if (n.pending && n.pending.dest.seat === seat) {
        const s2 = this.pickSeat(seat.room, n, seat.type);
        if (s2) { s2.occupant = n; n.pending.dest = { seat: s2 }; }
      }
      if (n.seatGoal === seat && n.state !== 'seated') {
        const s2 = this.pickSeat(seat.room, n, seat.type);
        if (s2) {
          s2.occupant = n;
          n.seatGoal = s2;
          const pts = [];
          for (let i = 1; i < s2.path.length; i++) pts.push({ x: s2.path[i].x, z: s2.path[i].z, y: s2.y });
          n.path = n.path.slice(0, n.pi).concat(pts);
        } else n.seatGoal = null;
      }
    }
  }

  // ---------------------------------------------------------------- class-wide moves
  /** Put everyone where they'd be right now (start of play / continue). */
  reset(state) {
    for (const s of this.world.seats) if (s.occupant && s.occupant !== 'player') s.occupant = null;
    this.lineQueue = [];
    for (const n of this.students) {
      n.seat = null; n.spot = null; n.path = []; n.sit = 0; n.walk = 0; n.pending = null; n.arrive = null;
      n.tray = false; n.paper = false; n.carryTarget = 0; n.carry = 0; n.eat = 0; n.raiseTarget = 0; n.raise = 0;
      n.curSpeed = 0; n.write = false; n.volley = null; n.faceTo = null; n.chatty = false; n.lookAt = null;
      n.seatGoal = null; n.spotGoal = null;
    }
    for (const t of this.staff) this.resetStaff(t);
    this.mode = null;
    if (state.phase === 'after') {
      this.students.forEach((n, i) => this.idleInHall(n, i));
    } else if (state.phase === 'class') {
      this.settleIn(state.room, state);
    } else {
      const dp = L.doorPoints(state.room);
      this.students.forEach((n, i) => {
        const ox = dp.out.x + ((i % 6) - 2.5) * 0.7, oz = dp.out.z * 0.3;
        this.place(n, ox, oz, n.rand() * PI * 2, dp.out.y);
        n.state = 'idle';
      });
      this.goToRoom(state.room, state, 0.2);
    }
  }

  resetStaff(t) {
    t.gesture = 0; t.raise = 0; t.wave = 0; t.override = null; t.path = []; t.pending = null; t.arrive = null;
    if (t.principal) {
      const s = t.officeSeat;
      t.seat = s;
      this.place(t, s.x, s.z, s.yaw + PI, s.y);
      t.state = 'seated';
      t.sit = 1;
      return;
    }
    const sp = t.spotDef;
    this.place(t, sp.x, sp.z, sp.yaw + PI, sp.y || 0);
    t.state = 'pace';
    t.paceIdx = 0;
    t.wait = 1 + t.rand() * 3;
  }

  idleInHall(n, i) {
    this.place(n, 6 + ((i * 7.3) % 48), i % 2 ? -1.0 : 1.0, i % 2 ? 0 : PI, 0);
    n.state = 'idle';
  }

  /** Everyone is already in this room (class in progress). */
  settleIn(room, state) {
    if (state.lunch) {
      for (const n of this.students) {
        const seat = this.pickSeat(220, n);
        if (!seat) continue;
        this.seatNow(n, seat);
        n.tray = true;
        n.eat = 0.6 + n.rand() * 0.4;
      }
      this.mode = 'lunch';
      return;
    }
    if (room === 210) {
      this.gymFree(true);
      return;
    }
    for (const n of this.students) {
      const seat = this.pickSeat(room, n);
      if (seat) this.seatNow(n, seat);
      else this.spotInRoom(n, room);
    }
    this.mode = 'class';
  }

  spotInRoom(n, room) {
    const node = this.nav.nodes[this.nav.doorIn[room]];
    const x = node.x + (n.rand() - 0.5) * 1.2, z = node.z + (node.z < 0 ? -0.8 : 0.8);
    this.place(n, x, z, n.rand() * PI * 2, node.y);
    n.state = 'idle';
    n.spot = { x, z, y: node.y, room };
  }

  /** The bell: everyone heads to the next room (staggered). */
  goToRoom(room, state, baseDelay = 0.4) {
    const kind = state.lunch ? 'lunch' : room === 210 ? 'gym' : 'class';
    this.mode = kind === 'gym' ? 'gymArrive' : kind;
    this.lineQueue = [];
    let k = 0;
    for (const n of this.students) {
      n.tray = false; n.paper = false; n.carryTarget = 0; n.eat = 0; n.raiseTarget = 0; n.write = false; n.volley = null; n.lookAt = null;
      const delay = baseDelay + (k % 9) * 0.35 + n.rand() * 1.4;
      if (kind === 'lunch') {
        this.send(n, { room: 220, spot: this.lineEntry(k) }, (p) => this.joinLine(p), delay);
      } else if (kind === 'gym') {
        this.send(n, { room: 210, spot: this.huddleSpot(k) }, (p) => { p.faceTo = this.world.spots.coach; }, delay);
      } else {
        const seat = this.pickSeat(room, n);
        if (seat) this.send(n, { seat }, null, delay);
        else {
          const node = this.nav.nodes[this.nav.doorIn[room]];
          this.send(n, { room, spot: { x: node.x + (n.rand() - 0.5), z: node.z + (node.z < 0 ? -0.8 : 0.8), y: node.y } }, null, delay);
        }
      }
      k++;
    }
  }

  // ---------------------------------------------------------------- lunch
  lineEntry(k) {
    const S = this.world.spots.lunchLine;
    return { x: S.x + 1.2 + (k % 4) * 0.5, z: -3.3 - Math.floor(k / 4) * 0.5, y: S.y };
  }

  lineSpotFor(i) {
    const S = this.world.spots.lunchLine;
    const z = -9.35 + i * 0.6;
    if (z < -3.3) return { x: S.x, z, y: S.y, face: PI };
    return { x: S.x + 0.7 + (i - 10) * 0.6, z: -3.0, y: S.y, face: -PI / 2 };
  }

  joinLine(n) {
    if (this.lineQueue.length >= 16) {
      const seat = this.pickSeat(220, n);
      if (seat) this.send(n, { seat }, (p) => { p.tray = true; p.eat = 0.7; });
      return;
    }
    this.lineQueue.push(n);
    this.updateLine();
  }

  updateLine() {
    this.lineQueue.forEach((n, i) => {
      const sp = this.lineSpotFor(i);
      if ((n.x - sp.x) ** 2 + (n.z - sp.z) ** 2 < 0.01) return;
      if (n.state === 'idle' || n.state === 'walk') {
        n.path = [{ x: sp.x, z: sp.z, y: sp.y }];
        n.pi = 0;
        n.state = 'walk';
        n.seatGoal = null;
        n.spotGoal = { ...sp, room: 220 };
        n.arrive = null;
      }
    });
  }

  serveLine(dt) {
    if (!this.lineQueue.length) return;
    this.lineTimer += dt;
    const front = this.lineQueue[0];
    const sp = this.lineSpotFor(0);
    const at = (front.x - sp.x) ** 2 + (front.z - sp.z) ** 2 < 0.2;
    if (at && this.lineTimer > 2.4) {
      this.lineTimer = 0;
      this.lineQueue.shift();
      front.tray = true;
      front.carryTarget = 1;
      const seat = this.pickSeat(220, front);
      if (seat) {
        seat.occupant = front;
        front.path = [{ x: front.x + 0.7, z: -10.3, y: seat.y }, { x: seat.ax, z: -10.3, y: seat.y }, { x: seat.ax, z: seat.az, y: seat.y }];
        front.pi = 0;
        front.state = 'walk';
        front.seatGoal = seat;
        front.spotGoal = null;
        front.arrive = (p) => { p.carryTarget = 0; p.eat = 0.6 + p.rand() * 0.4; };
      } else front.state = 'idle';
      this.updateLine();
      const lady = this.teacherOf(220);
      if (lady) lady.gesture = 1.2;
    }
  }

  // ---------------------------------------------------------------- gym
  huddleSpot(i) {
    const c = this.world.spots.coach;
    const row = i < 12 ? 0 : i < 26 ? 1 : 2;
    const inRow = row === 0 ? i : row === 1 ? i - 12 : i - 26;
    const count = row === 0 ? 12 : row === 1 ? 14 : 12;
    const r = 1.9 + row * 0.75;
    const a = PI * 0.12 + (PI * 0.76 * (inRow + 0.5)) / count;
    return { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r, y: c.y };
  }

  /** Free play: bleachers, groups chatting on the sidelines. */
  gymFree(instant = false) {
    this.mode = 'gym';
    const rand = mulberry32(99);
    const groups = [{ x: 40.5, z: 14.6 }, { x: 53.5, z: 14.6 }, { x: 41.0, z: 4.6 }, { x: 52.5, z: 4.6 }, { x: 36.4, z: 15.6 }, { x: 57.6, z: 15.6 }];
    this.students.forEach((n, i) => {
      if (n.volley) return;
      if ((i * 37 + 11) % 10 < 4) {
        const seat = this.pickSeat(210, n, 'bleacher');
        if (seat) {
          if (instant) this.seatNow(n, seat);
          else this.send(n, { seat }, null, 0.2 + rand() * 2);
          return;
        }
      }
      const g = groups[i % groups.length];
      const a = (i * 2.4) % (PI * 2);
      const spot = { x: g.x + Math.cos(a) * 0.8, z: g.z + Math.sin(a) * 0.8, y: L.FLOOR2_Y };
      if (instant) {
        this.place(n, spot.x, spot.z, Math.atan2(g.x - spot.x, g.z - spot.z), spot.y);
        n.state = 'idle';
        n.spot = { ...spot, room: 210 };
        n.faceTo = g;
        n.chatty = true;
      } else this.send(n, { room: 210, spot }, (p) => { p.faceTo = g; p.chatty = true; }, 0.2 + rand() * 2);
    });
  }

  // ---------------------------------------------------------------- per frame
  update(dt, now, player, vis) {
    for (const n of this.students) this.think(n, dt, player);
    for (const t of this.staff) this.thinkStaff(t, dt, player);
    if (this.mode === 'lunch') this.serveLine(dt);
    const R = this.renderer;
    R.begin();
    let j = 0;
    for (const n of this.all) {
      n.zone = L.zoneAt(n.x, n.y + 0.5, n.z);
      const zn = n.zone === 'office' ? 'r106' : n.zone === 'elev' ? (n.y > 2 ? 'floor2' : 'corridor') : n.zone;
      n.visible = vis ? !!vis[zn] || !!(this.forceVisible && this.forceVisible.has(n)) : true;
      if (!n.visible) continue;
      this.animateExtras(n, dt, player);
      poseHuman(n, dt);
      R.animate(n, dt);
      R.draw(n);
      this.drawProps(n);
      const m = this._m;
      const sc = (n.rig.scale || 1) * (1 - n.sit * 0.2);
      m.makeScale(sc, 1, sc);
      m.setPosition(n.x, n.y + 0.012, n.z);
      if (j < CAPACITY) this.blobs.setMatrixAt(j++, m);
    }
    const pt = this.playerTray;
    if (pt) {
      this._m.compose(this._v.set(pt.x, pt.y, pt.z), this._q.setFromAxisAngle(this._v2.set(0, 1, 0), pt.yaw), this._one);
      R.drawProp('tray', this._m, this.trayColor, pt.empty ? this.trayColor : this.foodColor);
    }
    R.end();
    this.blobs.count = j;
    this.blobs.instanceMatrix.needsUpdate = true;
    if (player) this.pushOut(player.pos, player.radius);
  }

  animateExtras(n, dt, player) {
    n.raise += ((n.raiseTarget || 0) - n.raise) * Math.min(1, dt * 6);
    n.carry += ((n.carryTarget || 0) - n.carry) * Math.min(1, dt * 5);
    n.wave = Math.max(0, n.wave - dt);
    n.gesture = Math.max(0, n.gesture - dt);
    n.lookTimer -= dt;
    if (n.lookTimer <= 0) {
      n.lookTimer = 2 + n.rand() * 5;
      n.lookTarget = (n.rand() - 0.5) * (n.state === 'seated' ? 0.9 : 0.6);
    }
    let target = n.lookTarget;
    if (player && n.state !== 'walk') {
      const dx = player.pos.x - n.x, dz = player.pos.z - n.z;
      if (dx * dx + dz * dz < 6.25 && Math.abs(player.pos.y - n.y) < 1.5) {
        const a = angDiff(n.yaw, Math.atan2(dx, dz));
        if (Math.abs(a) < 1.6) target = Math.max(-1.0, Math.min(1.0, a));
      }
    }
    if (n.lookAt) {
      const a = angDiff(n.yaw, Math.atan2(n.lookAt.x - n.x, n.lookAt.z - n.z));
      if (Math.abs(a) < 1.8) target = Math.max(-1.0, Math.min(1.0, a));
    }
    n.lookYaw += (target - n.lookYaw) * Math.min(1, dt * 3);
    n.headDown = n.state === 'seated' && n.write ? 0.22 + Math.sin(n.t * 0.6) * 0.08 : n.eat > 0 ? 0.12 : 0;
  }

  drawProps(n) {
    const R = this.renderer;
    const m = this._m;
    if (n.tray) {
      if (n.state === 'seated' && n.seat && n.seat.table) {
        const s = n.seat;
        const tx = s.x + (s.table.x - s.x) * 0.55;
        m.compose(this._v.set(tx, s.table.y + 0.012, s.z), this._q.setFromAxisAngle(this._v2.set(0, 1, 0), s.yaw + PI / 2), this._one);
        R.drawProp('tray', m, this.trayColor, this.foodColor);
      } else if (n.carry > 0.5) {
        const a = n.rig.wrL.getWorldPosition(this._v);
        const b = n.rig.wrR.getWorldPosition(this._v2);
        a.add(b).multiplyScalar(0.5);
        a.x += Math.sin(n.yaw) * 0.12;
        a.z += Math.cos(n.yaw) * 0.12;
        a.y -= 0.04;
        m.compose(a, this._q.setFromAxisAngle(this._v2.set(0, 1, 0), n.yaw), this._one);
        R.drawProp('tray', m, this.trayColor, this.foodColor);
      }
    }
    if (n.paper && n.carry > 0.5) {
      const a = n.rig.wrR.getWorldPosition(this._v);
      a.x += Math.sin(n.yaw) * 0.1;
      a.z += Math.cos(n.yaw) * 0.1;
      m.compose(a, this._q.setFromEuler(this._e.set(-1.1, n.yaw, 0, 'YXZ')), this._one);
      R.drawProp('paper', m);
    }
  }

  think(n, dt, player) {
    n.t += dt;
    if (n.pending) {
      n.pending.delay -= dt;
      if (n.pending.delay <= 0) {
        const pd = n.pending;
        n.pending = null;
        this.send(n, pd.dest, pd.onArrive);
      }
    }
    switch (n.state) {
      case 'seated':
        n.sit = 1;
        n.walk = Math.max(0, n.walk - dt * 4);
        break;
      case 'standing': {
        n.sitT += dt / 0.7;
        n.sit = 1 - smooth(Math.min(1, n.sitT));
        const s = n.sitFrom;
        const tx = n.path[0] ? n.path[0].x : n.x;
        const tz = n.path[0] ? n.path[0].z : n.z;
        const k = smooth(Math.min(1, n.sitT));
        if (s) {
          n.x = s.x + (tx - s.x) * k;
          n.z = s.z + (tz - s.z) * k;
        }
        if (n.sitT >= 1) {
          n.sitFrom = null;
          n.sit = 0;
          n.state = 'walk';
          n.pi = Math.min(1, Math.max(0, n.path.length - 1));
        }
        n.y = this.physics.groundAt(n.x, n.z, n.y + 0.3) ?? n.y;
        break;
      }
      case 'walk':
        this.walkAlong(n, dt, player);
        break;
      case 'sitting': {
        n.sitT += dt / 0.8;
        const k = smooth(Math.min(1, n.sitT));
        n.sit = k;
        n.walk = Math.max(0, n.walk - dt * 5);
        const s = n.seat;
        n.x = n.sitFrom.x + (s.x - n.sitFrom.x) * k;
        n.z = n.sitFrom.z + (s.z - n.sitFrom.z) * k;
        n.y = n.sitFrom.y + (s.y - n.sitFrom.y) * k;
        const want = s.yaw + PI;
        n.yaw += angDiff(n.yaw, want) * Math.min(1, dt * 8);
        if (n.sitT >= 1) {
          n.state = 'seated';
          n.sitFrom = null;
          n.yaw = want;
          if (n.arriveAfterSit) {
            const f = n.arriveAfterSit;
            n.arriveAfterSit = null;
            f(n);
          }
        }
        break;
      }
      case 'idle':
        n.walk = Math.max(0, n.walk - dt * 4);
        if (n.faceTo) n.yaw += angDiff(n.yaw, Math.atan2(n.faceTo.x - n.x, n.faceTo.z - n.z)) * Math.min(1, dt * 3);
        if (n.chatty && n.rand() < dt * 0.15) n.gesture = 1.6;
        break;
      default:
        break;
    }
  }

  walkAlong(n, dt, player) {
    const pt = n.path[n.pi];
    if (!pt) {
      this.arrived(n);
      return;
    }
    const nx = n.path[n.pi + 1];
    const doorPt = pt.door ? pt : nx && nx.door ? nx : null;
    if (doorPt && !doorPt.door.locked && !this.doors.isOpen(doorPt.door)) {
      const ddx = doorPt.x - n.x, ddz = doorPt.z - n.z;
      if (ddx * ddx + ddz * ddz < 6) this.doors.open(doorPt.door, 'npc');
    }
    let dx = pt.x - n.x, dz = pt.z - n.z;
    const dist = Math.hypot(dx, dz);
    const last = n.pi === n.path.length - 1;
    if (dist < (last ? 0.06 : 0.35)) {
      n.pi++;
      if (n.pi >= n.path.length) this.arrived(n);
      return;
    }
    dx /= dist;
    dz /= dist;
    let blocked = false;
    if (pt.door && pt.door.t < 0.85 && dist < 1.4) blocked = true;
    if (player && n.ghost <= 0) {
      const px = player.pos.x - n.x, pz = player.pos.z - n.z;
      const pd = Math.hypot(px, pz);
      if (pd < 0.85 && (px * dx + pz * dz) / Math.max(pd, 1e-3) > 0.3 && Math.abs(player.pos.y - n.y) < 1.2) blocked = true;
    }
    if (!blocked && n.ghost <= 0) {
      for (const o of this.students) {
        if (o === n || (o.state !== 'walk' && o.state !== 'idle')) continue;
        const ox = o.x - n.x, oz = o.z - n.z;
        const od2 = ox * ox + oz * oz;
        if (od2 > 0.42 || od2 < 1e-6 || Math.abs(o.y - n.y) > 1) continue;
        if ((ox * dx + oz * dz) / Math.sqrt(od2) > 0.55) {
          blocked = true;
          break;
        }
      }
    }
    if (blocked) {
      n.blockT += dt;
      if (n.blockT > 1.2) {
        n.ghost = 1.2;
        n.blockT = 0;
      }
    } else n.blockT = 0;
    if (n.ghost > 0) n.ghost -= dt;
    const target = blocked ? 0 : n.speed * (last && dist < 0.8 ? 0.6 : 1);
    n.curSpeed = (n.curSpeed || 0) + (target - (n.curSpeed || 0)) * Math.min(1, dt * 6);
    const step = Math.min(dist, n.curSpeed * dt);
    n.x += dx * step;
    n.z += dz * step;
    const gy = this.physics.groundAt(n.x, n.z, n.y + 0.3);
    if (gy !== null) n.y += (gy - n.y) * Math.min(1, dt * 14);
    n.walkPhase += (step / (0.62 * (n.rig.scale || 1))) * PI;
    n.walk += ((n.curSpeed > 0.15 ? 1 : 0) - n.walk) * Math.min(1, dt * 6);
    n.yaw += angDiff(n.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 7);
  }

  arrived(n) {
    const cb = n.arrive;
    n.arrive = null;
    if (n.seatGoal) {
      const seat = n.seatGoal;
      n.seatGoal = null;
      if (seat.occupant && seat.occupant !== n) {
        const s2 = this.pickSeat(seat.room, n, seat.type);
        if (s2) {
          s2.occupant = n;
          n.seatGoal = s2;
          n.arrive = cb;
          n.path = [{ x: s2.ax, z: s2.az, y: s2.y }];
          n.pi = 0;
          return;
        }
      } else {
        seat.occupant = n;
        n.seat = seat;
        n.state = 'sitting';
        n.sitT = 0;
        n.sitFrom = { x: n.x, z: n.z, y: n.y };
        n.arriveAfterSit = cb;
        return;
      }
    }
    n.state = 'idle';
    if (n.spotGoal) {
      n.spot = n.spotGoal;
      n.spotGoal = null;
      if (n.spot.face !== undefined && n.spot.face !== null) n.faceTo = { x: n.x + Math.sin(n.spot.face), z: n.z + Math.cos(n.spot.face) };
    }
    if (cb) cb(n);
  }

  // ---------------------------------------------------------------- staff
  thinkStaff(t, dt, player) {
    t.t += dt;
    if (t.state === 'seated') {
      t.sit = 1;
      return;
    }
    if (t.state === 'walk' || t.state === 'sitting' || t.state === 'standing') {
      this.think(t, dt, player);
      if (t.state === 'idle') t.state = 'pace';
      return;
    }
    if (t.override) {
      const o = t.override;
      t.walk = Math.max(0, t.walk - dt * 4);
      if (o.face) t.yaw += angDiff(t.yaw, Math.atan2(o.face.x - t.x, o.face.z - t.z)) * Math.min(1, dt * 5);
      if (o.until && performance.now() > o.until) t.override = null;
      return;
    }
    const sp = t.spotDef;
    if (!sp) return;
    if (t.wait > 0) {
      t.wait -= dt;
      t.walk = Math.max(0, t.walk - dt * 4);
      t.yaw += angDiff(t.yaw, sp.yaw + PI) * Math.min(1, dt * 4);
      if (t.wait <= 0) t.paceIdx = (t.paceIdx + 1) % sp.pace.length;
      return;
    }
    const p = sp.pace[t.paceIdx];
    const dx = p.x - t.x, dz = p.z - t.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) {
      t.wait = 2.5 + t.rand() * 4;
      return;
    }
    const step = Math.min(d, t.speed * dt);
    t.x += (dx / d) * step;
    t.z += (dz / d) * step;
    t.walkPhase += (step / (0.6 * (t.rig.scale || 1))) * PI;
    t.walk += (1 - t.walk) * Math.min(1, dt * 5);
    t.yaw += angDiff(t.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 6);
    const gy = this.physics.groundAt(t.x, t.z, t.y + 0.3);
    if (gy !== null) t.y = gy;
  }

  /** Make a teacher stop and face someone (e.g. checking your paper). */
  teacherFace(room, who, secs = 6) {
    const t = this.teacherOf(room);
    if (!t) return null;
    t.override = { face: { x: who.x, z: who.z }, until: performance.now() + secs * 1000 };
    t.gesture = 1.6;
    return t;
  }

  teacherTalk(room) {
    const t = this.teacherOf(room);
    if (t) t.gesture = 1.6;
  }

  /** Move a staff member to a spot (the coach to the huddle, ...). */
  staffTo(t, spot, face = null) {
    t.override = null;
    t.path = [{ x: spot.x, z: spot.z, y: spot.y }];
    t.pi = 0;
    t.seatGoal = null;
    t.spotGoal = null;
    t.state = 'walk';
    t.arrive = (p) => {
      p.state = 'pace';
      if (face) p.override = { face };
    };
  }

  /** Push a circle (the player) out of standing/walking people. */
  pushOut(pos, radius) {
    for (const n of this.all) {
      if (n.state === 'seated' || !n.visible) continue;
      const dx = pos.x - n.x, dz = pos.z - n.z;
      const r = radius + 0.22 * (n.rig.scale || 1);
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-6 && Math.abs(pos.y - n.y) < 1.2) {
        const d = Math.sqrt(d2);
        pos.x = n.x + (dx / d) * r;
        pos.z = n.z + (dz / d) * r;
      }
    }
  }

  /** Nearest visible person to a point (for talking / chat). */
  nearest(pos, maxDist = 4, filter = null) {
    let best = null, bd = maxDist * maxDist;
    for (const n of this.all) {
      if (!n.visible || (filter && !filter(n))) continue;
      if (Math.abs(n.y - pos.y) > 1.6) continue;
      const d = (n.x - pos.x) ** 2 + (n.z - pos.z) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
}
