// Bus drivers are people: after ten to twelve stops the bus waits at the curb while the driver walks to a bathroom in a building close by, and comes back.
import { V3, clamp } from './util.js';
const R = Math.random, rr = (a, b) => a + (b - a) * R(), CALM = new Set(['walk', 'stand', 'talk', 'phone', 'greet', 'do', 'sit']), REST = 75;
export const LIMIT = () => 10 + (R() * 3 | 0);
export class Breaks {
  constructor(B) { this.B = B; this.G = B.G; this.L = new Set(); }
  due(v) { return v.n >= v.lim; }
  /** seconds a bus that is only a dot on the map stands at a stop */
  dot(v) { return this.due(v) ? REST : 9; }
  /** the closest door, best on this side of the street */
  door(S, c) {
    const G = this.G, a = this.B.world(c, 5.1, .2, 1.95, V3()), D = []; for (const b of G.bld.near(a.x, a.z, 75).filter(b => !b.gone && !b.free).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - p.r * .7 - Math.hypot(q.x - a.x, q.z - a.z) + q.r * .7).slice(0, 9)) {
      let l = []; try { l = G.bld.shell(b)?.doors || []; } catch { /* no door here */ } for (const d of l) if (d.w && d.s === undefined && !d.bay) { const x = d.w.p[0] + d.w.t[0] * d.x + d.w.n[0] * .8, z = d.w.p[1] + d.w.t[1] * d.x + d.w.n[1] * .8, far = (x - a.x) * S.nx + (z - a.z) * S.nz < -.5; D.push({ x, z, ry: Math.atan2(d.w.n[0], d.w.n[1]), b, w: Math.hypot(x - a.x, z - a.z) + (far ? 45 : 0) + Math.abs(G.world.height(x, z) - a.y) * 6 + (G.rooms?.I?.b === b ? 60 : 0) }); }
    } D.sort((p, q) => p.w - q.w); /* walls, fences and stairs in the way count */ const o = V3(); for (const d of D.slice(0, 10)) { const l = Math.hypot(d.x - a.x, d.z - a.z), k = Math.ceil(l / .7); let y = a.y; for (let i = 1; i < k; i++) { const x = a.x + (d.x - a.x) * i / k, z = a.z + (d.z - a.z) * i / k, g = G.phys.ground(x, z, y + .6, .7); if (Math.abs(g - y) > .75) d.w += 14; y = g; o.set(x, g, z); G.phys.push(o, .26, 1.7); const e = Math.hypot(o.x - x, o.z - z); if (e > .08) d.w += 5; } } return D.slice(0, 10).sort((p, q) => p.w - q.w);
  }
  start(c, S) {
    c.obj.updateMatrixWorld(); const v = c.bus, D = c.inn.r.find(n => n.bus?.drv && !n.gone && n.hp > 0), L = D ? this.door(S, c) : []; /* a long way from here? then the next stop, but never after more than twelve */ if (D && !v.must && v.n < 12 && !(L[0]?.w < 45)) { v.lim = v.n + 1; return null; } v.must = 0; const b = v.brk = { v, c, S, t: 0, T: rr(22, 34), ph: 'far', n: null, d: null }; this.L.add(b); this.B.signs(c); if (!D) { b.T = Math.max(8, REST - v.t); return b; } b.D = L; b.d = L.shift(); if (!b.d) return b;
    b.ph = 'out'; b.n = D; b.who = { t: D.t, seed: D.seed }; D.body.overlay(null); const u = D.bus; u.drv = 0; u.y = undefined; u.seat = undefined; u.mode = 'up'; u.path = [[4.3, -.1], [4.25, .1], [5.1, .55], [5.1, 1.95, 1]]; u.done = () => this.away(b); return b;
  }
  away(b) { b.ph = 'go'; b.t = 0; b.tr = [V3().copy(b.n.p)]; b.pr = null; this.walk(b); }
  walk(b) { this.send(b, b.d, () => { b.ph = 'door'; b.t = 0; b.n.state = 'stand'; b.n.time = 9; }); }
  /** no step closer for a while: something is in the way */
  stuck(b, dt) { const n = b.n, d = Math.hypot(n.to.x - n.p.x, n.to.z - n.p.z), q = b.pr ||= { d: 1e9, t: 0 }; if (d < q.d - .5) { q.d = d; q.t = 0; } else q.t += dt; return q.t > 3.5; }
  send(b, p, f) { const n = b.n; n.path = null; n.state = 'goto'; n.to = V3(p.x, 0, p.z); n.run = 1.75; n.gt_ = 1e6; n.then = f; n.keep = true; n.brk = 1; }
  /** out of the building again, or somebody new when the first one never made it */
  back(b) { const n = this.G.crowd.add({ ...b.who, x: b.d.x, z: b.d.z, keep: true, state: 'stand' }); if (!n) { this.end(b); return; } n.ry = b.d.ry; b.n = n; b.t = 0; b.tr ||= []; this.home(b); }
  /** back the same way */
  home(b) { b.ph = 'back'; b.pr = null; const p = b.tr?.pop(); p ? this.send(b, p, () => this.home(b)) : this.send(b, this.B.world(b.c, 5.1, .2, 1.95, V3()), () => this.board(b)); }
  board(b) { const { n, c } = b, l = this.B.local(c, n.p, V3()); n.then = null; n.body.overlay(null); n.state = 'bus'; n.keepOff = true; n.bus = { c, mode: 'in', wheel: 1, x: clamp(l.x, 3, 7), z: clamp(l.z, 1.4, 4), ry: 0, ride: 0, d: 0, path: [[5.1, 1.95, 1], [5.1, .5], [4.3, -.05], [4.62, -.42]] }; c.inn.r.push(n); b.ph = 'in it'; b.t = 0; }
  /** behind the wheel again */
  sat(n, c) { n.bus = { c, mode: 'sit', drv: 1, x: 4.93, y: .92, z: -.79, ry: 0, seat: -1, ride: 0 }; const b = c.bus?.brk; if (b) this.end(b); }
  end(b) { const { v, c } = b, B = this.B; this.L.delete(b); if (v.brk === b) v.brk = null; v.n = 0; v.lim = LIMIT(); if (c.bus !== v || c.gone) return; v.t = Math.max(v.t, c.inn.hold - 1.5); B.signs(c); if (c.inn.full && !c.inn.r.some(n => n.bus?.drv)) B.driver(c); }
  /** you come close while the driver is away: from now on you can see it */
  seen(c) { const b = c.bus?.brk; if (!b) return false; if (b.ph === 'far' && (b.d ||= this.door(b.S, c)[0])) { const q = this.B.face(c); b.who = { t: q.t, seed: q.s }; b.ph = 'busy'; b.T = clamp(b.T - b.t, 3, 30); b.t = 0; } return b.ph !== 'far'; }
  hurry(v) { const b = v?.brk; if (!b) return false; b.T = Math.min(b.T, b.t + .5); if (b.ph === 'go' && b.n) this.home(b); if (b.n) b.fast = 1; return true; }
  free(b) { this.L.delete(b); const { v, n } = b; if (v.brk === b) v.brk = null; v.n = 0; v.lim = LIMIT(); if (n && !n.gone && !n.bus) { n.then = null; n.run = 0; n.keep = false; n.brk = 0; if (n.state === 'goto') { n.state = 'walk'; n.path = null; } } }
  update(dt) {
    const G = this.G; for (const b of this.L) {
      const { v, c } = b, n = b.n; b.t += dt; if (v.brk !== b || c.gone || c.bus !== v || c.wreck) { /* you drove off with it: the driver comes out and runs after you */ if (b.ph === 'busy' && !c.gone && G.player.car === c && b.d) { this.back(b); const m = b.n; if (m) { m.then = null; m.run = 4.2; m.to = V3(c.x, 0, c.z); G.audio?.voice(m, 'yell'); this.L.delete(b); G.fx.task(6, null, () => { if (!m.gone) { m.keep = false; m.brk = 0; } }); } b.n = null; } this.free(b); continue; }
      if (n && (n.gone || n.hp <= 0 || n.zombie)) { b.n = null; b.ph = 'lost'; b.t = 0; continue; }
      if (b.ph === 'far') { if (b.t > b.T) this.end(b); }
      else if (b.ph === 'out') { if (b.t > 30 && !n.bus?.path?.length) this.end(b); }
      else if (b.ph === 'go' || b.ph === 'back') { if (b.fast && n.state === 'goto') n.run = 3.4; if (CALM.has(n.state) && b.t > 1) (b.w = (b.w || 0) + dt) > 1.5 && (b.w = 0, b.ph === 'go' ? this.walk(b) : this.home(b));
        if (n.state === 'goto') { if (b.ph === 'go') { const l = b.tr[b.tr.length - 1]; if (!l || Math.hypot(l.x - n.p.x, l.z - n.p.z) > 2.5) b.tr.push(V3().copy(n.p)); if (this.stuck(b, dt)) { b.pr = null; if (b.d = b.D?.shift()) this.walk(b); else { b.t = 0; this.home(b); } } else if (b.t > 90) { b.t = 0; this.home(b); } } else if (this.stuck(b, dt)) { b.tr.length ? this.home(b) : this.board(b); } } }
      else if (b.ph === 'door') { if (b.t > .3) { b.n = null; b.ph = 'busy'; b.t = 0; if (b.fast) b.T = 4; G.crowd.remove(n); } }
      else if (b.ph === 'busy') { if (!b.fl && b.t > b.T - 4) { b.fl = 1; const P = G.player.p, A = G.audio; if (A && Math.hypot(P.x - b.d.x, P.z - b.d.z) < 13) { const p = V3(b.d.x - Math.sin(b.d.ry) * 2.5, G.world.height(b.d.x, b.d.z) + 1, b.d.z - Math.cos(b.d.ry) * 2.5); A.noise(A.nb, 2.4, 1500, 260, .10, 'bandpass', .6, p); } } if (b.t > b.T) this.back(b); }
      else if (b.ph === 'in it') { if (b.t > 25 && !c.inn.r.includes(n)) this.end(b); }
      else if (b.ph === 'lost') { if (b.t > 30) { if (!b.d) { this.end(b); continue; } const s = R() * 1e5 | 0, q = this.B.face(c, s); b.who = { t: q.t, seed: s }; this.back(b); } }
    }
  }
}
const say = (T, t) => { T.G.say(t); return true; }, near = G => G.player.bus?.bus ? G.player.bus : G.buses.list.filter(c => c.bus).sort((a, b) => a.dp - b.dp)[0];
const GO = '(?:(?:take|have|go on|get) (?:a |an |his |her |their |the )?(?:quick |short )?(?:bathroom |potty |toilet |restroom |pee |lunch |coffee )?break|(?:go |run |walk )?(?:to )?(?:use )?(?:the |a )?(?:bathroom|restroom|toilet|washroom)|(?:go )?pee)(?: now| real quick)?';
export const BREAKS = [
  [new RegExp(`^(?:make |let |tell |have |send |get )?(?:the |my |this |a |all (?:the )?)?(?:bus )?drivers? (?:to )?(?:can )?${GO}$`), function (m, s, G) { const c = near(G), v = c?.bus; if (!v) return say(this, 'No bus is close.'); if (v.brk) return say(this, 'Already there.'); v.n = v.lim; v.must = 1; return say(this, v.go ? 'At the next stop.' : 'Okay.'); }],
  [/^where(?: is|s| did| has)? (?:the |my |our |this )?(?:bus )?driver(?: go| gone| going| at)?$/, function (m, s, G) { const v = near(G)?.bus; if (!v) return say(this, 'No bus is close.'); const b = v.brk; return say(this, !b ? 'Behind the wheel.' : b.ph === 'out' || b.ph === 'go' || b.ph === 'door' ? 'On the way to the bathroom.' : b.ph === 'back' || b.ph === 'in it' ? 'Coming back right now.' : b.ph === 'lost' ? 'Gone. Another driver is on the way.' : 'In the bathroom.'); }],
  [/^(?:make |tell |let )?(?:the |my )?(?:bus )?driver (?:to )?(?:hurry(?: up)?|come back(?: here| now)?|get back(?: (?:here|on the bus|in the bus|to work|to the bus))?|finish(?: up)?|(?:stop|end) (?:his|her|the|their) break)$/, function (m, s, G) { const v = near(G)?.bus; return v?.brk ? G.buses.brk.hurry(v) && say(this, 'Okay.') : false; }],
  [/^how many (?:more )?(?:bus )?stops (?:are )?(?:left )?(?:until|till|before|to|for) (?:the |a |his |her )?(?:(?:bus )?driver(?:s)? )?(?:(?:takes?|has|gets|goes to|goes|uses|needs) )?(?:to )?(?:a |the |his |her )?(?:next )?(?:(?:bathroom |potty )?break|bathroom|restroom|toilet)$|^when (?:is|does|will) (?:the )?(?:bus )?driver(?:s)? (?:take |have |go on )?(?:a |the |his |her )?(?:next )?(?:bathroom )?break$/, function (m, s, G) { const v = near(G)?.bus; if (!v) return say(this, 'No bus is close.'); const k = Math.max(0, v.lim - v.n); return say(this, v.brk ? 'Right now.' : k === 1 ? 'At the next stop.' : k ? `In ${k} stops.` : 'Right here.'); }],
  [/^how many (?:t ?10 line |city |line |public )?buses (?:are there|are (?:there )?in (?:the|this) (?:game|city|world|town)|are (?:out there|driving|running|on the (?:road|street))|do (?:we|you|i) have|drive around)$/, function (m, s, G) { return say(this, `${G.buses.routes.reduce((a, r) => a + r.bus.length, 0)} buses.`); }],
];
