// Walking routes for everyone: a small graph over both floors (hallway spines, the lobby,
// the grand staircase, the balcony and every door). Paths come back as lists of points.
import * as L from './layout.js';

const Y2 = L.FLOOR2_Y;

export class NavGraph {
  constructor(doors) {
    this.nodes = [];
    this.adj = [];
    this.cache = new Map();
    this.doorIn = {}; // room -> node index (inside the main door)
    this.doorInAlt = {}; // room -> [node indices] for every door
    this.build(doors);
  }

  add(x, z, y, tag = null, door = null) {
    this.nodes.push({ i: this.nodes.length, x, z, y, tag, door });
    this.adj.push([]);
    return this.nodes.length - 1;
  }

  link(a, b) {
    const A = this.nodes[a], B = this.nodes[b];
    const w = Math.hypot(A.x - B.x, A.z - B.z) + Math.abs(A.y - B.y) * 1.5;
    this.adj[a].push([b, w]);
    this.adj[b].push([a, w]);
  }

  build(doors) {
    const spine = (y, xs) => {
      const ids = [...new Set(xs)].sort((a, b) => a - b).map((x) => this.add(x, 0, y, 'spine'));
      for (let i = 1; i < ids.length; i++) this.link(ids[i - 1], ids[i]);
      return ids;
    };
    const d1 = doors.list.filter((d) => !d.y && d.spec.axis === 'x' && L.doorZone(d));
    const d2 = doors.list.filter((d) => d.y && d.spec.axis === 'x' && L.doorZone(d));
    this.spine1 = spine(0, [1.0, 26.0, 33.2, 59.0, ...d1.map((d) => d.spec.x)]);
    this.spine2 = spine(Y2, [1.0, 26.0, 59.0, ...d2.map((d) => d.spec.x)]);
    const spineAt = (ids, x) => ids.reduce((best, i) => (Math.abs(this.nodes[i].x - x) < Math.abs(this.nodes[best].x - x) ? i : best), ids[0]);
    for (const d of [...d1, ...d2]) {
      const p = L.doorPoints(d.room, d.spec);
      const y = d.y || 0;
      const out = this.add(p.out.x, p.out.z, y, 'out', d);
      const inn = this.add(p.in.x, p.in.z, y, 'in', d);
      this.link(spineAt(y ? this.spine2 : this.spine1, d.spec.x), out);
      this.link(out, inn);
      const zone = L.doorZone(d);
      const room = zone[0] === 'r' ? Number(zone.slice(1)) : zone;
      if (!d.spec.alt) this.doorIn[room] = inn;
      (this.doorInAlt[room] = this.doorInAlt[room] || []).push(inn);
    }
    // lobby + stairs + balcony
    const s26 = spineAt(this.spine1, 26.0);
    const mouth = this.add(26.0, 2.8, 0, 'lobby');
    const mid = this.add(24.4, 9.5, 0, 'lobby');
    const appr = this.add(23.2, 14.3, 0, 'lobby');
    const foot = this.add(21.2, 14.3, 0, 'stairs');
    const low = this.add(21.2, 12.5, 0.07, 'stairs');
    const top = this.add(21.2, 5.5, Y2, 'stairs');
    const bal = this.add(24.2, 3.8, Y2, 'balcony');
    const s2 = spineAt(this.spine2, 26.0);
    this.link(s26, mouth);
    this.link(mouth, mid);
    this.link(mid, appr);
    this.link(appr, foot);
    this.link(foot, low);
    this.link(low, top);
    this.link(top, bal);
    this.link(bal, s2);
    this.lobby = { mouth, mid, appr };
  }

  /** Nearest node on the same floor (optionally only hallway/lobby nodes). */
  nearest(x, z, y, hallOnly = true) {
    let best = -1, bd = Infinity;
    for (const n of this.nodes) {
      if (Math.abs(n.y - y) > 1.6) continue;
      if (hallOnly && (n.tag === 'in' || n.tag === 'stairs')) continue;
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bd) { bd = d; best = n.i; }
    }
    return best;
  }

  /** Shortest node path a -> b (Dijkstra, cached). */
  route(a, b) {
    if (a === b) return [a];
    const key = a + ':' + b;
    if (this.cache.has(key)) return this.cache.get(key);
    const N = this.nodes.length;
    const dist = new Float64Array(N).fill(Infinity);
    const prev = new Int32Array(N).fill(-1);
    const done = new Uint8Array(N);
    dist[a] = 0;
    for (;;) {
      let u = -1, du = Infinity;
      for (let i = 0; i < N; i++) if (!done[i] && dist[i] < du) { du = dist[i]; u = i; }
      if (u < 0 || u === b) break;
      done[u] = 1;
      for (const [v, w] of this.adj[u]) {
        if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
      }
    }
    const path = [];
    for (let u = b; u >= 0; u = prev[u]) path.unshift(u);
    const res = path[0] === a ? path : [a, b];
    this.cache.set(key, res);
    return res;
  }

  /** Node path -> walk points (hallway walkers keep to their right using `lane`). */
  points(ids, lane = 0.6) {
    const pts = [];
    for (let k = 0; k < ids.length; k++) {
      const n = this.nodes[ids[k]];
      let z = n.z;
      if (n.tag === 'spine') {
        const prev = k > 0 ? this.nodes[ids[k - 1]] : null;
        const next = k + 1 < ids.length ? this.nodes[ids[k + 1]] : null;
        let dir = 0;
        if (next && next.tag === 'spine') dir = Math.sign(next.x - n.x);
        else if (prev && prev.tag === 'spine') dir = Math.sign(n.x - prev.x);
        z = n.z + dir * lane;
      }
      pts.push({ x: n.x, z, y: n.y, door: n.door || null, tag: n.tag });
    }
    return pts;
  }
}
