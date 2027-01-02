// The world stays the way you left it.
import { nap as breath } from './lite.js';
import { naming } from './t10.js';
import { fresh } from './humans.js';
/** one thing that cannot be written down must never stop the whole world from being saved */
const safely = f => { try { return [f()]; } catch (e) { console.warn('not saved', e); return []; } };
const f = v => +(+v).toFixed(2), look = l => l && Object.keys(l).length ? l : undefined;
/** how one thing, tree, house, person or car is written down ... */
export const REC = {
  t: (G, e) => ({ ...G.things.save(e), fz: e.frozen || undefined, hr: e.hero ? 1 : undefined }),
  i: (G, e) => ({ i: e.id, t: e.type, x: f(e.x), y: f(e.y), z: f(e.z), r: f(e.ry), s: f(e.s), h: e.sy && e.sy !== 1 ? f(e.sy) : undefined, c: e.color }),
  b: (G, b) => ({ i: b.id, f: b.face, sd: b.seed, fe: b.fe, g: b.g, P: b.P.map(q => q.map(f)), h: f(b.h), st: b.style, col: b.col, layer: b.layer, look: look(b.look), roof: b.roof, trim: b.trim, rcol: b.rcol, g0: f(b.g0), g1: f(b.g1), kit: b.kit || undefined, bw: b.bw || undefined, side: b.side || undefined, par: b.par, fh: b.fh, Q: b.Q ? b.Q.map(q => q.map(f)) : undefined, fe0: b.Q ? b.fe0 : undefined, o: b.obj ? [b.obj.position.x, b.obj.position.y, b.obj.position.z, b.obj.rotation.y].map(f) : undefined, k: b.k }),
  n: (G, n) => ({ x: f(n.p.x), z: f(n.p.z), y: f(n.p.y), r: f(n.ry), s: f(n.s), seed: n.seed, t: n.t, st: n.state === 'fall' && !(n.hp > 0) ? 'dead' : ['fight', 'goto', 'flee', 'fall', 'wake', 'getup'].includes(n.state) ? 'walk' : n.state, cl: n.clip, zo: n.zombie || undefined, zw: n.zw, sty: n.style || undefined, tw: n.tw0 ? n.tw || 1 : undefined, cu: n.cuts?.length ? n.cuts : undefined, ey: n.eyes || undefined, lo: n.lost > .02 || n.bleed > 0 ? [f(n.lost || 0), f(n.bleed || 0)] : undefined, inf: n.inf && !n.inf.act ? f(n.inf.t / n.inf.T) : undefined, ir: n.inf?.R ? [n.inf.f0, n.inf.r, n.inf.R].map(f) : undefined, bt: n.bitten || undefined, bf: n.inf && n.body?.from ? n.body.from.slice(0, 3).map(v => +v.toFixed(3)) : undefined, fh: n.flesh !== undefined ? f(n.flesh) : undefined, wo: n.body?.wo?.length ? n.body.wo.map(q => q.map(v => +v.toFixed(4))) : undefined, cw: n.crawl || undefined, vp: n.vamp || undefined, sk: n.sk && !n.inf ? n.sk.map(f) : undefined, look: look(n.look), im: n.immortal || undefined, me: n.clone || undefined, stt: n.statue || undefined, gn: n.gun?.id, gl: n.gun?.look, sh: n.sharp || undefined, nm: n.nm }),
  c: (G, c) => ({ i: c.id, t: c.type, x: f(c.x), y: f(c.y), z: f(c.z), r: f(c.ry), s: f(c.s), c: c.color, fly: c.fly || undefined, top: c.top, boost: c.boost, wr: c.wreck || undefined, fl: c.float || undefined, up: c.sup ? 1 : c.frozen ? 2 : undefined, sp: c.spin || undefined, look: look(c.look), acc: c.acc, fp: c.flipped || undefined, rx: f(c.rx), mine: c === G.player.car || c === G.player.lastCar || undefined })
};
/** ... and how it comes back */
export const MAKE = {
  t: (G, e) => { const t = G.things.load(e); if (e.fz) t.frozen = true; if (e.hr) { t.hero = true; t.awake = false; } return t; },
  i: (G, e) => { const I = G.items; if (!I.types[e.t]) return null; const q = { id: e.i, x: e.x, y: e.y, z: e.z, ry: e.r, s: e.s, sy: e.h, made: 1 }; return I.types[e.t].kind === 'car' ? I.place(e.i, e.t, e.x, e.z, e.r, e.c, { s: e.s, made: 1 }) : I.add(e.t, q); },
  b: (G, b) => { const E = G.edit, n = G.bld.load(b); if (b.o) { const o = G.bld.detach(n); o.position.set(b.o[0], b.o[1], b.o[2]); o.rotation.y = b.o[3]; if (b.k) { n.k = b.k; o.scale.set(...b.k); } G.bld.solid(n); } if (b.look) { const l = b.look; n.look = null; E.look(n, l); } return n; },
  n: (G, n) => { const E = G.edit; const e = G.crowd.add({ x: n.x, z: n.z, ry: n.r, s: n.s, seed: n.seed, t: n.t?.player ? fresh(n.t) : n.t, keep: true, state: n.st === 'dead' ? 'walk' : n.st }); e.p.y = n.y; e.time = 1e9; e.clip = n.cl; if (n.nm) { e.nm = n.nm; naming(n.nm, { k: 'person', f: { nm: n.nm } }); } if (n.sk) { e.sk = n.sk; e.vamp = n.vp; } if (n.zw !== undefined) e.zw = n.zw; if (n.sty) e.style = n.sty; if (n.tw) { e.tw0 = 1; e.tw = n.tw; } if (n.zo) e.zombify(); if (n.cu || n.ey) G.gore.restore(e, n.cu || [], n.ey || 0); else if (n.sk) G.gore.look(e); if (n.cw) e.crawl = true; if (n.inf !== undefined) G.undead.infect(e, { f: n.inf, at: n.bf }); if (n.bt) e.bitten = n.bt; if (n.lo) { [e.lost, e.bleed] = n.lo; e.bp = e.bleed; } if (n.fh !== undefined) e.flesh = n.fh; if (n.ir && e.inf) [e.inf.f0, e.inf.r, e.inf.R] = n.ir; if (n.wo) e.body.wounds(e.body.wo = n.wo); if (n.im) e.immortal = true; if (n.me) e.clone = true; if (n.stt) e.statue = true; if (n.gn) { G.guns.arm(e, n.gn, n.gl); e.sharp = n.sh; } if (n.look) E.look(e, n.look); if (n.st === 'dead') { e.hp = 0; e.state = 'dead'; e.body.setBlood(.6); e.body.play('fallback', 0); e.body.update(9); } return e; },
  c: (G, c) => { const E = G.edit; const e = G.traffic.make({ id: c.i, type: c.t, x: c.x, y: c.y, z: c.z, ry: c.r, color: c.c, s: c.s, extra: { keep: true, parked: true, fly: c.fly, top: c.top, boost: c.boost, acc: c.acc, float: c.fl, spin: c.sp, wreck: c.wr, flipped: c.fp } }); if (c.up) { Object.assign(e, { x: c.x, y: c.y, z: c.z, rx: 0, rz: 0 }); if (c.up === 2 || !G.traffic.prop(e)) e.frozen = true; } if (c.fp) e.rx = c.rx; if (c.acc) { const s = e.s; E.dress(e); e.s = s; } if (c.look) E.look(e, c.look); if (c.mine) G.player.lastCar = e; return e; }
};
const KEY = 't10-world-1', DEV = Math.random().toString(36).slice(2), nap = ms => new Promise(f => setTimeout(f, ms));
const pack = async s => { const b = new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(t); };
const unpack = t => new Response(new Blob([Uint8Array.from(atob(t), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
/** On claude.ai the world also belongs to the player's account: phone and computer open the same one. Elsewhere this does nothing. */
class Cloud {
  constructor() { this.first = this.open().catch(() => null); }
  async open() {
    if (!window.claude?.use) return null; const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]), id = db && await user?.id?.(); if (!id) return null; const ref = db.doc(`data/users/${id}/world`); this.old = db.doc(`data/users/${id}/world-before`);
    return new Promise(done => ref.onSnapshot(s => { if (s.metadata.fromCache || s.metadata.hasPendingWrites) return; const d = s.exists ? s.data() : null; if (!this.ref) { this.ref = ref; done(d); } else if (d && d.dev !== DEV) { this.other = d; this.news?.(); } }, () => { this.ref = null; done(null); }));
  }
  /** one write at a time, always the latest world */
  put(o) { this.want = o; return this.q ||= (async () => { let n = 0; while (this.want && this.ref) { const w = this.want; this.want = null; try { await this.ref.set(w); n = 0; } catch (e) { console.warn('account save', e?.code); if (e?.code === 'unavailable' && !n++) { await nap(1200 + Math.random() * 800); this.want ||= w; } } } this.q = null; })(); }
}
const cloud = new Cloud(), world = async d => { if (!d?.z && !d?.j) return null; try { return JSON.parse(d.j || await unpack(d.z)); } catch { return undefined; } };
/** what counts as a change of the world: not the clock, not people walking by */
const far = v => Math.round(v / 4), sign = d => { const p = d.p; return JSON.stringify([far(p.x), far(p.z), p.s, p.sp, p.j, p.fly, p.god, p.inv, p.gh, p.first, p.look, p.t, p.gun?.l.map(e => e[0]), p.hold?.d.n, d.c.real, d.c.rate, d.w, d.sk, d.g, d.sn, d.xm && [d.xm.m, d.xm.p, d.xm.s], d.se, d.wy, d.lk, d.lc, d.still, d.sp, d.cr, d.tr, d.b, d.bulk, d.bl, d.it, d.th.map(t => [t.id, t.n, far(t.p[0]), far(t.p[2]), t.s, t.l, t.t, t.h, t.fz]), d.n.map(n => [n.seed, n.s, n.zo, n.look, n.st === 'dead']), d.vh.map(c => [c.i, c.c, c.s, c.look]), d.pw]); };
export class Save {
  constructor(G) {
    this.G = G; this.off = false; this.at = 0; this.sent = -1e9; this.input = this.back = performance.now(); addEventListener('pagehide', () => this.now(true)); setInterval(() => { if (!document.hidden) this.now(); }, 20000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.now(true); else { this.back = performance.now(); this.newer(); } });
    for (const k of ['pointerdown', 'pointermove', 'keydown']) addEventListener(k, () => { const t = performance.now(); if (t - this.input > 60000) this.newer(); this.input = t; }, true); cloud.news = () => { if (performance.now() - this.back < 8000) this.newer(); };
  }
  /** somebody comes back here after playing on another device: go on with that world */
  newer() { if (this.off || !cloud.other || cloud.other.at <= this.at) return; this.off = true; this.G.fade(() => location.reload()); }
  /** the latest world, from this browser or from the account */
  async first() {
    const mine = Save.read(), t = window.claude?.use ? await Promise.race([cloud.first, nap(9000).then(() => 0)]) : null; let d = mine; if (t === 0) cloud.first.then(o => { if (!o || o.at <= this.at) return; if (!this.G.playing) { cloud.other = o; this.newer(); } else cloud.old.set({ ...o }).catch(() => { }); });
    this.dirty = !!mine; if (t && t.at > (mine?.at || 0)) { const w = await world(t); if (w !== undefined) { d = w; this.dirty = false; this.at = t.at; } } if (d) this.at = d.at; return d;
  }
  /** remembers how the world looks when it starts */
  base() { this.k = sign(this.data()); }
  static read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }
  soon() { clearTimeout(this.to); this.to = setTimeout(() => this.now(), 1500); }
  /** the player */
  me(P) { const G = this.G; return { in: G.rooms?.save(), x: f(P.p.x), y: f(P.p.y), z: f(P.p.z), cy: f(P.cy), f: f(P.face), s: f(P.scale), sp: P.speed, j: P.jump, fly: P.flyLock || undefined, god: P.god || undefined, inv: P.invisible || undefined, gh: P.ghost || undefined, d: f(P.dist), first: P.first || undefined, cash: P.cash || undefined, gun: G.guns.save(), hold: G.hands.save(), look: look(P.look2 || P.look?.mat || P.look?.color ? P.look : null), t: { ...P.t, ...(P.sh0 || {}), m: P.t.m } }; }
  data() {
    const G = this.G, P = G.player, E = G.edit, I = G.items, S = G.net?.share, V = S?.env.keep(); if (S?.home) return { ...S.home, at: this.at, p: this.me(P), pw: G.power?.save() }; const made = []; for (const e of I.all.values()) if (e.made && !e.net) made.push(REC.i(G, e)); const lent = k => S ? S.lentOf(k) : [];
    return { v: 1, tv: 1, at: this.at, p: this.me(P),
      ...(V || S?.env.now() || {}),
      b: E.base, bulk: E.bulk, hr: 2, ur: G.undead.rate !== 1 ? +G.undead.rate.toFixed(3) : undefined, po: G.police?.on === false ? 1 : undefined, th: [...G.things.list.filter(e => e.hero && !e.net), ...G.things.list.filter(e => !e.hero && !e.net && (!e.noSave || e.riding)).slice(-1200)].map(e => REC.t(G, e)).concat(lent('t')), it: made.slice(-2000).concat(lent('i')), bl: G.bld.list.filter(b => b.made && !b.gone && !b.net).map(b => REC.b(G, b)).concat(lent('b')),
      n: G.crowd.list.filter(n => n.keep && !n.net && !n.room && !n.bus && !n.brk && n.state !== 'bus').slice(-500).flatMap(n => safely(() => REC.n(G, n))).concat(lent('n')), pw: G.power?.save(), lv: G.live?.save(), vh: G.traffic.list.filter(c => !c.ai && !c.net && c.keep && !c.thing).slice(-300).flatMap(c => safely(() => REC.c(G, c))).concat(lent('c')) };
  }
  now(leaving) {
    if (this.off || !this.G.ready) return; const d = this.data(), k = sign(d), t = performance.now(); if (k !== this.k) { this.k = k; this.at = d.at = Date.now(); this.dirty = true; } const s = JSON.stringify(d); try { localStorage.setItem(KEY, s); } catch (e) { console.warn('save', e); }
    if (!cloud.ref || !this.dirty || !leaving && t - this.sent < 12000) return; this.dirty = false; this.sent = t; const o = { at: d.at, dev: DEV }; if (leaving && s.length < 2e5) cloud.put({ ...o, j: s }); else pack(s).then(z => { if (z.length < 25e4) cloud.put({ ...o, z }); }).catch(e => console.warn('save', e));
  }
  async reset() { this.off = true; try { localStorage.removeItem(KEY); } catch { } if (cloud.ref) await Promise.race([cloud.put({ at: Date.now(), dev: DEV, z: '' }), nap(3000)]); this.G.fade(() => location.reload()); }
  /** puts everything back */
  /** stay: the world comes back around the player, who keeps standing where they are */
  async load(d, stay) {
    const G = this.G, P = G.player, E = G.edit, I = G.items; if (!d || d.v !== 1) return false; const p = d.p; let back = null; if (!stay) try { P.t = p.t ? fresh({ ...p.t, player: true }) : P.t; P.scale = p.s || 1; P.speed = p.sp || 1; P.jump = p.j || 1; P.god = p.god; P.invisible = p.inv; P.ghost = p.gh; if (p.fly) P.fly = P.flyLock = true; P.first = !!p.first; const ok = [p.x, p.y, p.z, p.cy, p.f].every(v => typeof v === 'number' && Number.isFinite(v)); if (ok) { P.cy = p.cy; P.face = p.f; P.p.set(p.x, p.y, p.z); if (p.in) back = p.in; } else { P.p.set(G.spawn.x, 0, G.spawn.z); P.p.y = G.phys.ground(P.p.x, P.p.z); P.cy = P.face = G.spawn.cy; } P.cash = p.cash || 0; } catch (e) { console.warn(e); }
    Object.assign(G.clock, d.c); Object.assign(G.sky.target, d.w); Object.assign(G.sky.w, d.w); G.events.tint.setHex(d.sk ?? 0xffffff); G.gravity = d.g ?? 1; G.events.snowSet = d.sn; G.xmas?.load(d.xm); if (d.sn) G.events.snowc = d.sn; G.season = d.se || 0; [G.grassK, G.litterK, G.leafK] = d.cl || [1, 1, 1]; G.waterY = d.wy ?? .6; G.lampK = d.lk ?? 1; G.events.lit = G.lampK; G.lampCol = d.lc || G.lampCol; G.still = !!d.still; G.speed = d.sp || 1; if (d.cr) [G.crowd.on, G.crowd.empty, G.crowd.dens] = d.cr; if (d.tr) { G.traffic.on = d.tr[0]; G.traffic.max = Math.max(G.traffic.base || 0, Math.round(G.tier.cars * d.tr[1])); } if (!d.tv) { G.traffic.on = true; if (G.still) { G.still = false; G.clock.rate ||= 1; } }
    // the original city, changed
    const B = d.b || {}, dirty = []; E.base = B; for (const id in B) { const c = B[id], e = I.all.get(id); if (e) { if (c.gone) I.remove(e); else { Object.assign(e, { x: c.x ?? e.x, y: c.y ?? e.y, z: c.z ?? e.z, ry: c.ry ?? e.ry, rx: c.rx ?? e.rx, rz: c.rz ?? e.rz, s: c.s ?? e.s, sy: c.sy ?? e.sy }); if (c.c) e.color = c.c; I.moved(e); } continue; } const b = G.bld.byId?.(id) || G.bld.list.find(q => q.id === id); if (!b) continue; if (c.h) b.h = c.h; for (const k of ['col', 'layer', 'g', 'look', 'rcol']) if (c[k] !== undefined) b[k] = c[k]; if (c.gone) b.gone = true; if (c.look || c.p || c.k) { const o = G.bld.detach(b); if (c.p) o.position.set(...c.p); if (c.ry) o.rotation.y = c.ry; if (c.rx) o.rotation.x = c.rx; if (c.k) { b.k = c.k; o.scale.set(...c.k); } G.bld.solid(b); if (c.look) { const l = b.look; b.look = null; const u = E.cur; E.cur = null; E.look(b, l); E.cur = u; } } else dirty.push(b); } if (dirty.length) G.bld.later(dirty); I.dirty = true;
    if (back) try { G.rooms.restore(back); } catch (x) { console.warn('room', x); }
    // orders about everything, in the order they were given, before the things that were made
    E.bulk = []; E.ords = []; for (const s of d.bulk || []) await G.t10.run(s, { quiet: true });
    if (d.hr) G.undead.rate = d.ur || 1; if (G.police) G.police.on = !d.po;
    let t0 = performance.now(); const rest = async () => { if (performance.now() - t0 > 14) { await breath(); t0 = performance.now(); } }; // a big world comes back in small pieces
    for (const [k, l, w] of [['i', d.it, 'item'], ['t', d.th, 'thing'], ['b', d.bl, 'bld'], ['n', d.n, 'person'], ['c', d.vh, 'car']]) for (const e of l || []) { await rest(); try { MAKE[k](G, e); } catch (x) { console.warn(w, x); } }
    if (stay) { E.stack.length = 0; this.soon?.(); return true; } try { G.power.load(d.pw); G.live.load(d.lv); } catch (x) { console.warn('power', x); }
    if (p.look) G.after(() => E.look(P, p.look)); G.after(() => { try { G.guns.load_(p.gun); G.hands.load(p.hold); } catch (x) { console.warn('hands', x); } }); E.stack.length = 0; return true;
  }
}
