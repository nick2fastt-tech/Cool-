// The elevator at the east end of the hall: call it, step in, pick a floor, ride.
import * as THREE from 'three';
import * as L from './layout.js';

const E = L.ELEV;
const FLOORS = [0, L.FLOOR2_Y];
const SPEED = 1.15;

export class Elevator {
  constructor(world, audio) {
    this.world = world;
    this.audio = audio;
    const M = world.M;
    const P = world.physics;
    this.floor = 0; // 0 = 1st floor, 1 = 2nd floor
    this.y = FLOORS[0];
    this.moving = null; // { from, to, t }
    this.doors = [0, 0]; // landing door open amount per floor (0..1)
    this.target = [0, 0];
    this.idle = 0;
    this.queue = null;
    // cab
    const cab = new THREE.Group();
    cab.name = 'elevator:cab';
    const add = (mat, x0, y0, z0, x1, y1, z1) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      m.receiveShadow = true;
      cab.add(m);
      return m;
    };
    const cx0 = E.inX0 + 0.05, cx1 = E.inX1 - 0.05, cz0 = E.inZ0 + 0.05, cz1 = E.inZ1 - 0.04;
    add(M.terrazzo, cx0, -0.1, cz0, cx1, 0, cz1);
    add(M.steel, cx0, 0, cz0, cx0 + 0.04, 2.5, cz1);
    add(M.steel, cx1 - 0.04, 0, cz0, cx1, 2.5, cz1);
    add(M.steel, cx0, 0, cz0, cx1, 2.5, cz0 + 0.04);
    add(M.plasticWhite, cx0, 2.5, cz0, cx1, 2.56, cz1);
    add(M.lightPanel, cx0 + 0.6, 2.48, cz0 + 0.5, cx1 - 0.6, 2.5, cz1 - 0.6);
    add(M.chrome, cx0 + 0.06, 0.9, cz0 + 0.05, cx1 - 0.06, 0.94, cz0 + 0.09);
    add(M.woodDark, cx0 + 0.04, 0.95, cz0 + 0.04, cx1 - 0.04, 1.6, cz0 + 0.05);
    // front frame (above the opening) + control panel
    add(M.steel, cx0, 2.15, cz1 - 0.04, cx1, 2.5, cz1);
    add(M.steel, cx0, 0, cz1 - 0.04, E.doorX - E.doorW / 2, 2.15, cz1);
    add(M.steel, E.doorX + E.doorW / 2, 0, cz1 - 0.04, cx1, 2.15, cz1);
    const panelMat = M.picture(world.T.elevPanelTex, { rough: 0.35, emissive: 0.1 });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.36), panelMat);
    panel.position.set(cx1 - 0.045, 1.25, cz1 - 0.42);
    panel.rotation.y = -Math.PI / 2;
    cab.add(panel);
    this.panelLocal = new THREE.Vector3(cx1 - 0.1, 1.25, cz1 - 0.42);
    world.scene.add(cab);
    this.cab = cab;
    // landing doors (two panels per floor that slide apart)
    this.leaves = FLOORS.map((fy) => {
      const g = new THREE.Group();
      const w = E.doorW / 2;
      const mk = (sx) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, L.DOOR_H, 0.04), M.steel);
        m.position.set(E.doorX + sx * w / 2, fy + L.DOOR_H / 2, -2.03);
        g.add(m);
        return m;
      };
      const pair = [mk(-1), mk(1)];
      world.scene.add(g);
      return pair;
    });
    // colliders: closed landing doors, and a "ceiling" so nobody walks into an empty shaft
    this.doorCol = FLOORS.map((fy) => P.addCollider(E.doorX - E.doorW / 2, -2.08, E.doorX + E.doorW / 2, -1.98, fy, fy + L.DOOR_H, 'elevator'));
    this.ground = P.addGroundFlat(E.inX0, E.inZ0, E.inX1, E.inZ1 + 0.05, this.y, 'elevator');
    // the panel inside the cab (dynamic Use target)
    this.panelItem = { type: 'elevatorRide', x: 0, y: 0, z: 0, radius: 0.5, reach: 2.2, label: 'Ride to the 2nd floor', zones: ['elev'] };
    this.update(0, null);
  }

  /** Someone pressed the call button on floor f (1 or 2). */
  call(f) {
    const fi = f - 1;
    if (this.moving) {
      this.queue = fi;
      return 'coming';
    }
    if (this.floor === fi) {
      this.open(fi);
      return 'open';
    }
    this.go(fi);
    return 'coming';
  }

  open(fi) {
    if (this.target[fi] !== 1) {
      this.target[fi] = 1;
      this.audio && this.audio.ding();
    }
    this.idle = 0;
  }

  go(fi) {
    if (this.floor === fi && !this.moving) {
      this.open(fi);
      return;
    }
    this.target[0] = 0;
    this.target[1] = 0;
    this.moving = { from: this.floor, to: fi, t: 0, wait: 0.9 };
  }

  /** The panel inside the cab was used. */
  ride() {
    if (this.moving) return null;
    const to = this.floor === 0 ? 1 : 0;
    this.go(to);
    return to + 1;
  }

  inside(pos) {
    return pos.x > E.inX0 && pos.x < E.inX1 && pos.z > E.inZ0 && pos.z < E.inZ1 + 0.02;
  }

  update(dt, player) {
    // doors
    for (let fi = 0; fi < 2; fi++) {
      const d = this.doors[fi], t = this.target[fi];
      if (d !== t) this.doors[fi] = t > d ? Math.min(t, d + dt * 1.3) : Math.max(t, d - dt * 1.3);
      const e = this.doors[fi];
      const [a, b] = this.leaves[fi];
      a.position.x = E.doorX - E.doorW / 4 - e * (E.doorW / 2 - 0.02);
      b.position.x = E.doorX + E.doorW / 4 + e * (E.doorW / 2 - 0.02);
      this.doorCol[fi].enabled = e < 0.8;
    }
    // ride
    if (this.moving) {
      const m = this.moving;
      if (m.wait > 0) {
        m.wait -= dt;
        if (m.wait <= 0 && this.audio) this.audio.hum(true);
      } else {
        const from = FLOORS[m.from], to = FLOORS[m.to];
        m.t += (dt * SPEED) / Math.abs(to - from);
        const k = Math.min(1, m.t);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        this.y = from + (to - from) * e;
        if (k >= 1) {
          this.y = to;
          this.floor = m.to;
          this.moving = null;
          if (this.audio) this.audio.hum(false);
          this.open(this.floor);
          if (this.queue !== null && this.queue !== this.floor) {
            const q = this.queue;
            this.queue = null;
            setTimeout(() => this.go(q), 4000);
          } else this.queue = null;
        }
      }
    } else if (this.target[this.floor] === 1) {
      const busy = player && (this.inside(player.pos) || Math.hypot(player.pos.x - E.doorX, player.pos.z + 1.5) < 1.2);
      this.idle = busy ? 0 : this.idle + dt;
      if (this.idle > 6) this.target[this.floor] = 0;
    }
    this.cab.position.y = this.y;
    this.ground.y = this.y;
    // carry the player
    if (player && this.inside(player.pos) && Math.abs(player.pos.y - this.y) < 1.2) {
      if (this.moving) {
        player.pos.y = this.y;
        player.vy = 0;
      }
    }
    this.panelItem.x = this.panelLocal.x;
    this.panelItem.y = this.y + this.panelLocal.y;
    this.panelItem.z = this.panelLocal.z;
    this.panelItem.label = this.moving ? 'Going up...' : this.floor === 0 ? 'Ride to the 2nd floor' : 'Ride to the 1st floor';
    if (this.moving) this.panelItem.label = this.moving.to === 1 ? 'Going up...' : 'Going down...';
  }
}
