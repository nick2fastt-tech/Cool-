// Playing together. Everybody who has the game open can be visited. Only the look, the place in the game and the game name are sent: no chat, no account, no real place.
import { THREE, clamp } from './util.js';
import { wearOf, PLAYER } from './humans.js';
import { LITE } from './lite.js';
const V = THREE.Vector3, $ = s => document.querySelector(s), fin = Number.isFinite, now = () => performance.now() / 1000, MAX = 8, RATE = 1 / 6, KEY = 't10net', HEX = /^#[0-9a-f]{6}$/i, ID = /^[a-z0-9]{10,24}$/;
const rid = n => { const b = crypto.getRandomValues(new Uint8Array(n)); return Array.from(b, x => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join(''); }, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, num = (v, lo, hi, d = 0) => fin(v) ? clamp(v, lo, hi) : d;
const RUDE = /f+u+c*k|sh[i1]t|b[i1]tch|n[i1]gg|f[a4]gg?|c[u]nt|d[i1]ck|p[e]nis|vag[i]n|p[o0]rn|s[e3]x|r[a4]pe|wh[o0]re|sl[u]t|ret[a4]rd|h[i1]tler|naz[i1]|k[i1]ll|cock|puss/i;
/** a name that somebody else sent: short, letters and digits only, nothing rude, no phone number */
export const nick = v => { const n = String(v ?? '').slice(0, 40).replace(/[^\p{L}\p{N} .'_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16), q = n.replace(/[^\p{L}\p{N}]/gu, ''); return !n || RUDE.test(q) || (n.match(/\d/g) || []).length > 5 || /\.(com|net|org|gg|io|tv)\b/i.test(n) ? '' : n; };

// ------------------------------------------------------------ the two ways to find each other
/** a tiny message client: the phone app and the page outside claude.ai meet through public relays */
const enc = new TextEncoder(), dec = new TextDecoder(), str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }, pack = (h, body) => { let n = body.length; const l = []; do { let b = n % 128; n = n / 128 | 0; if (n) b |= 128; l.push(b); } while (n); return new Uint8Array([h, ...l, ...body]); };
class Line {
  constructor(url, on) { this.url = url; this.on = on; this.subs = new Set(); this.up = false; this.fail = 0; this.pid = 0; this.open(); }
  open() {
    if (this.ws || this.end) return; let ws; try { ws = new WebSocket(this.url, 'mqtt'); } catch { this.lost(); return; } this.ws = ws; ws.binaryType = 'arraybuffer'; this.buf = new Uint8Array(0); clearTimeout(this.wt); this.wt = setTimeout(() => { if (!this.up) this.lost(ws); }, 9000);
    ws.onopen = () => ws.send(pack(0x10, [...str('MQTT'), 4, 2, 0, 50, ...str('t' + rid(18))])); ws.onclose = ws.onerror = () => this.lost(ws); ws.onmessage = e => { try { this.take(new Uint8Array(e.data)); } catch { this.lost(ws); } };
  }
  lost(ws) { if (ws && ws !== this.ws) return; this.up = false; clearTimeout(this.wt); clearInterval(this.pt); const o = this.ws; this.ws = null; if (o) { o.onclose = o.onerror = o.onmessage = o.onopen = null; try { o.close(); } catch { } } if (this.end) return; clearTimeout(this.rt); this.rt = setTimeout(() => this.open(), Math.min(60, 2 * 2 ** this.fail++) * 1000 * (.8 + Math.random() * .4)); }
  take(d) {
    if (d.length > 65536) return; const b = new Uint8Array(this.buf.length + d.length); b.set(this.buf); b.set(d, this.buf.length); let i = 0;
    while (b.length - i >= 2) { let n = 0, k = 1, j = i + 1, x; do { if (j >= b.length) { this.buf = b.slice(i); return; } x = b[j++]; n += (x & 127) * k; k *= 128; } while (x & 128 && k < 2 ** 28); if (n > 65536) throw 0; if (b.length < j + n) break; this.packet(b[i], b.subarray(j, j + n)); i = j + n; } this.buf = b.slice(i);
  }
  packet(h, p) {
    const t = h >> 4; if (t === 2) { if (p[1]) return this.lost(this.ws); this.up = true; this.fail = 0; clearTimeout(this.wt); this.pt = setInterval(() => this.raw(pack(0xc0, [])), 30000); for (const s of this.subs) this.sub(s); this.on(this, null); }
    else if (t === 3) { const l = p[0] << 8 | p[1], q = h >> 1 & 3; if (p.length > 6000) return; let m; try { m = JSON.parse(dec.decode(p.subarray(2 + l + (q ? 2 : 0)))); } catch { return; } if (m && typeof m === 'object' && !Array.isArray(m)) this.on(this, dec.decode(p.subarray(2, 2 + l)), m); }
  }
  raw(b) { if (this.ws?.readyState === 1 && this.ws.bufferedAmount < 60000) this.ws.send(b); }
  sub(t) { this.subs.add(t); if (this.up) { this.pid = this.pid % 65000 + 1; this.raw(pack(0x82, [this.pid >> 8, this.pid & 255, ...str(t), 0])); } }
  unsub(t) { if (this.subs.delete(t) && this.up) { this.pid = this.pid % 65000 + 1; this.raw(pack(0xa2, [this.pid >> 8, this.pid & 255, ...str(t)])); } }
  pub(t, m) { if (this.up) this.raw(pack(0x30, [...str(t), ...enc.encode(JSON.stringify(m))])); }
  close() { this.end = true; clearTimeout(this.rt); this.lost(this.ws); }
}
const ROOT = 't10-world-play/1/', RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
/** lobby: "who is playing?" and the answers. every world has its own channel */
class Relay {
  constructor(N, urls) { this.N = N; this.urls = urls || RELAYS; this.lines = []; }
  open() { if (this.lines.length) { for (const l of this.lines) if (!l.ws) { l.fail = 0; l.open(); } return; } const add = u => this.lines.push(new Line(u, (l, t, m) => this.got(l, t, m))); this.urls.slice(0, 2).forEach(add); if (this.urls[2]) this.more = setTimeout(() => { if (this.lines.filter(l => l.up).length < 2) add(this.urls[2]); }, 7000); for (const l of this.lines) { l.sub(ROOT + 'hi'); l.sub(ROOT + 'w/' + this.N.room); } }
  get up() { return this.lines.some(l => l.up); }
  got(l, t, m) {
    const N = this.N; if (t === null) { if (this.asked) this.ask(l); return; } if (!ID.test(m.i) || m.i === N.id) return; if (t === ROOT + 'hi') { if (m.q === 1) { const k = now(); if (k - (this.ha || 0) > 1) { this.ha = k; this.hn = 0; } if (++this.hn > 12) return; if (N.free()) setTimeout(() => l.pub(ROOT + 'hi', { i: N.id, a: 1, r: N.room, n: N.all.size + 1 }), Math.random() * 350); } else if (m.a === 1 && this.asked && ID.test(m.r) && this.found.size < 40) this.found.set(m.r, { r: m.r, n: num(m.n, 1, MAX, 1), id: m.i }); return; }
    if (t === ROOT + 'w/' + N.room) { const e = N.all.get(m.i), k = now(); if (e) { if (k - (e.ra || 0) > 1) { e.ra = k; e.rn = 0; } if (++e.rn > 40) return; } N.got(m.i, m); }
  }
  ask(l) { l.pub(ROOT + 'hi', { i: this.N.id, q: 1 }); }
  async find(ms) { this.found = new Map(); this.asked = true; this.open(); for (const l of this.lines) this.ask(l); const t0 = now(); let hit = 0, again = 0; while (now() - t0 < ms / 1000) { await nap(120); if (this.found.size && !hit) hit = now(); if (hit && now() - hit > .7) break; if (!hit && !again && now() - t0 > 1.800) { again = 1; for (const l of this.lines) this.ask(l); } } this.asked = false; return [...this.found.values()]; }
  enter(r, old) { for (const l of this.lines) { l.unsub(ROOT + 'w/' + old); l.sub(ROOT + 'w/' + r); } }
  send(m) { const t = ROOT + 'w/' + this.N.room; for (const l of this.lines) l.pub(t, { i: this.N.id, ...m }); }
  close() { clearTimeout(this.more); for (const l of this.lines) l.close(); this.lines = []; }
}
/** on claude.ai: everybody who has the page open */
class Page {
  constructor(N) { this.N = N; }
  open() { return this.op ||= window.claude.use('room').then(r => { if (!r) { this.no = true; return; } this.r = r; r.onPeers(c => this.peers(c)); this.show(); }).catch(() => { this.no = true; }); }
  get up() { return !!this.r && this.r.connected?.() !== false; }
  put(p) { try { const q = this.r?.presence(p); q?.catch?.(() => { }); } catch { } }
  show() { this.put({ g: this.N.room, o: this.N.free() ? 1 : 0, n: this.N.all.size + 1 }); }
  key(p) { return ('p' + String(p.peer).toLowerCase().replace(/[^a-z0-9]/g, '') + 'xxxxxxxxxx').slice(0, 24); }
  list() { const P = this.r?.peers?.() || []; return (Array.isArray(P) ? P : P.peers || []).filter(p => !p.sameTab && p.presence && typeof p.presence === 'object'); }
  peers() { const N = this.N, seen = new Set(); if (N.off) return; for (const p of this.list()) { const q = p.presence; if (q.g !== N.room) continue; const k = this.key(p), e = N.all.get(k); seen.add(k); if (q.l && q.l.v !== e?.lv) N.got(k, { l: q.l }); if (q.s && q.s.q !== N.all.get(k)?.sq) N.got(k, { s: q.s }); else if (!q.s && !N.all.has(k)) N.got(k, { h: 1 }); } for (const k of [...N.all.keys()]) if (!seen.has(k)) N.gone(k); }
  async find(ms) { const t0 = now(); await Promise.race([this.open(), nap(ms)]); const L = [], t1 = now() + 3.4; while (now() - t0 < ms / 1000 && now() < t1 && !this.no) { for (const p of this.list()) { const q = p.presence; if (q.o === 1 && ID.test(q.g) && q.g !== this.N.room && num(q.n, 1, MAX, 1) < MAX) L.push({ r: q.g, n: num(q.n, 1, MAX, 1), id: this.key(p) }); } if (L.length) break; await nap(150); } return L; }
  enter() { this.show(); this.peers(); }
  send(m) { this.put(m.b ? { g: this.N.room, o: 0, s: null, l: null } : m.l ? { ...m, n: this.N.all.size + 1, o: this.N.free() ? 1 : 0 } : m.h ? { g: this.N.room } : m); }
  close() { this.put({ o: 0, s: null, l: null }); }
}
const nap = ms => new Promise(f => setTimeout(f, ms));

// ------------------------------------------------------------ what another player wears
const LOOK = ['sex', 'eth', 'race', 'age', 'height', 'dark', 'tone', 'hair', 'hairCol', 'eye', 'brow', 'outfit', 'shoes', 'shoeCol', 'shoeD', 'sock', 'cr', 'col', 'gait'], LEGS = /^(baggy|jeans|joggers|slacks|kneeshorts|wideleg|leggings|shorts|pants|maxi|midi|pencil|skirt|chinos|cargos?)/;
const lookOf = t => { const o = { m: {}, w: wearOf(t).map(w => ({ n: w.n, c: w.c, ...(w.fx ? { f: w.fx } : {}), ...(w.d ? { d: 1 } : {}) })), c: t.cols }; for (const k of LOOK) if (t[k] !== undefined) o[k] = t[k]; for (const k in t.m) if (t.m[k]) o.m[k] = r3(t.m[k]); return o; };
/** nothing that arrives is trusted: every value has to be one this game knows */
function dressed(H, o) {
  const P = H.meta.parts, t = { ...PLAYER, m: { ...PLAYER.m }, wear: PLAYER.wear.map(w => ({ ...w })) }; if (!o || typeof o !== 'object') return t; const hex = (v, d) => typeof v === 'string' && HEX.test(v) ? v : d, own = (q, k) => typeof k === 'string' && Object.hasOwn(q, k); t.sex = o.sex === 'f' ? 'f' : 'm'; for (const k of ['eth', 'race']) if (typeof o[k] === 'string' && /^(afr|eur|asi|lat|cau|ind|mid)$/.test(o[k])) t[k] = o[k]; if (!own(P, `skin_${t.sex}`)) t.sex = 'm'; if (!H.meta.avg[`skin_${t.sex}_${t.race}_y`]) t.race = t.eth = 'afr';
  t.height = num(o.height, 1.2, 2.4, 1.78); t.age = num(o.age, 19, 90, 25); t.dark = num(o.dark, -1, 1, 0); if (o.tone !== undefined) t.tone = num(o.tone, 0, 1, .5); t.eye = num(o.eye, 0, 15) | 0; t.brow = num(o.brow, 0, 9, 9) | 0; if (!own(P, `brow${t.brow}_${t.sex}`)) t.brow = [...Array(10).keys()].find(i => own(P, `brow${i}_${t.sex}`)) ?? 0; t.hair = !o.hair ? '' : own(P, o.hair + '_' + t.sex) && /^(afro|fade|braid|corn|dread|loc|buzz|curl|pony|bob|wave|taper|long|short|hair|bun|straight|side|crop)/i.test(o.hair) ? o.hair : own(P, 'afroS_' + t.sex) ? 'afroS' : ''; t.hairCol = hex(o.hairCol, '#2b221d'); t.sock = hex(o.sock, undefined);
  if (o.m && typeof o.m === 'object') { t.m = {}; for (const k of H.meta.morphs) if (fin(o.m[k])) t.m[k] = clamp(o.m[k], -1, 1); } t.player = t.sex === 'm' && t.m.player > .5; t.m.player = t.player ? 1 : 0;
  const w = (Array.isArray(o.w) ? o.w : []).slice(0, 5).filter(q => q && own(P, q.n + '_' + t.sex) && !/^(skin|foot|eyes|brow|lash|socks|hair)/.test(q.n) && P[q.n + '_' + t.sex].hide !== undefined).map(q => { const r = { n: q.n, c: hex(q.c, '#ffffff') }; if (Array.isArray(q.f) && q.f.length <= 4 && q.f.every(fin)) r.fx = [0, 1, 2, 3].map(i => clamp(q.f[i] || 0, -50, 50)); if (q.d) r.d = 1; return r; }); if (w.length && !(w.length === 1 && LEGS.test(w[0].n))) t.wear = w.some(q => LEGS.test(q.n)) || !w.every(q => /^(boxy|tee|hoodie|sweater|polo|jersey|tuck|knit|cardigan|nordic|lace|flannel|boho|ruffle|tunic|fisher|blouse)/.test(q.n)) ? w : [...w, { n: 'jeans', c: '#ffffff' }];
  if (!t.wear.every(q => own(P, q.n + '_' + t.sex))) { delete t.wear; t.outfit = num(o.outfit, 0, 14) | 0; t.cols = [0, 1].map(i => hex(o.c?.[i], '#3a4a66')); } t.shoes = own(P, o.shoes + '_' + t.sex) && /^(asics|court|wobl|blorp|bonk|sneakers|runners|hightops|dress|boots|flats|heels|sandals|loafers)/.test(o.shoes) ? o.shoes : own(P, 'asics_' + t.sex) ? 'asics' : 'sneakers'; t.shoeCol = hex(o.shoeCol, '#ffffff'); if (o.shoeD) t.shoeD = 1; if (H.cr && own(H.cr, o.cr)) { t.cr = o.cr; if (hex(o.col)) t.col = o.col; } return t;
}

// ------------------------------------------------------------ the others
export class Net {
  constructor(G) { this.G = G; this.id = rid(14); this.room = this.id; this.all = new Map(); this.cars = []; this.sq = 0; this.t = 0; this.wake = 7; this.lv = 1; let k; try { k = localStorage.getItem(KEY); } catch { } this.shut = k === 'shut'; const q = new URLSearchParams(location.search); this.way = window.claude?.use ? new Page(this) : new Relay(this, q.get('relay')?.split(',')); this.dry = q.has('shot') && !q.has('relay') && !window.claude?.use; document.addEventListener('visibilitychange', () => { if (!document.hidden && this.live) this.way.open(); }); addEventListener('pagehide', () => { if (this.live && this.all.size) this.way.send({ b: 1 }); }); this.head = new V(); }
  /** may somebody come in? */
  free() { return !this.shut && !this.busy && this.G.playing && this.all.size < MAX - 1; }
  start() { if (this.live || this.dry) return; this.live = true; this.way.open(); }
  say(t) { this.G.say(t); this.said = t; }
  // -------------------------------------------------- sending
  look() { const P = this.G.player, o = lookOf(P.t); o.nm = nick(this.G.power.name) || undefined; const s = JSON.stringify(o); if (s !== this.ls) { this.ls = s; this.lo = o; this.lv = this.lv % 9999 + 1; this.fresh = true; } return { ...this.lo, v: this.lv }; }
  state() {
    const G = this.G, P = G.player, b = P.body, r = b.root, a = b.anim, c = P.car && !P.car.thing && G.items.cm[P.car.type] ? P.car : null, ed = G.avatar?.on, s = { q: ++this.sq, t: Math.round(performance.now()) };
    s.p = ed || P.rag || P.bus || c ? [r2(P.p.x), r2(P.p.y), r2(P.p.z)] : [r2(r.position.x), r2(r.position.y), r2(r.position.z)]; s.r = ed ? [0, r3(P.face), 0] : [r3(r.rotation.x), r3(r.rotation.y), r3(r.rotation.z)]; if (P.scale !== 1) s.k = r3(P.scale); s.a = ed ? 'stand' : P.rag || P.dead ? 'laydown' : a.a?.name || 'stand'; s.s = P.rag ? 1 : r2(a.sp || 1); if (!a.a?.loop) s.i = r2(a.at || 0); if (a.up && a.uw_ > .1) s.u = a.up.name; if (P.invisible) s.h = 1; if (P.inside) s.n = 1; if (P.fly) s.f = 1;
    if (c) s.c = [c.type, r2(c.x), r2(c.y), r2(c.z), r3(c.rx), r3(c.ry), r3(c.rz), r2(c.speed || 0), r2(c.steer || 0), c.color, r2(c.s || 1), c.brake ? 1 : 0]; return s;
  }
  // -------------------------------------------------- receiving
  got(id, m) {
    if (this.off || !m) return; let e = this.all.get(id); if (m.b) { this.gone(id); return; } if (!e) { if (this.all.size >= MAX - 1) return; e = { id, q: [], t0: now(), at: now(), off: null }; this.all.set(id, e); this.fresh = true; this.hey = 1; }
    e.at = now(); if (m.l && typeof m.l === 'object' && m.l.v !== e.lv) { e.lv = m.l.v; e.nm = nick(m.l.nm); e.look = dressed(this.G.H, m.l); this.body(e); this.tag(e); this.greet(e); } if (m.s && typeof m.s === 'object') this.put(e, m.s);
  }
  put(e, s) {
    const H = this.G.H, v = a => Array.isArray(a) && a.length === 3 && a.every(fin); if (!fin(s.q) || !fin(s.t) || !v(s.p) || !v(s.r) || s.q <= (e.sq ?? -1) && s.q > e.sq - 500) return; e.sq = s.q; if (Math.abs(s.p[0]) > 3e4 || Math.abs(s.p[2]) > 3e4 || Math.abs(s.p[1]) > 2e4) return; const C = Object.hasOwn(H.clips, s.a) ? s.a : 'stand', o = { t: s.t / 1000, p: s.p, r: s.r.map(x => x % (Math.PI * 2)), k: num(s.k ?? 1, .05, 30, 1), a: C, s: num(s.s, -4, 6, 1), i: fin(s.i) ? clamp(s.i, 0, 20) : null, u: Object.hasOwn(H.clips, s.u ?? '') ? s.u : null, h: !!s.h, n: !!s.n, f: !!s.f }, c = s.c;
    if (Array.isArray(c) && Object.hasOwn(this.G.items.cm, c[0]) && c.slice(1, 9).every(fin) && Math.hypot(c[1] - s.p[0], c[3] - s.p[2]) < 30 && HEX.test(c[9])) o.c = { type: c[0], x: c[1], y: c[2], z: c[3], rx: c[4], ry: c[5], rz: c[6], speed: clamp(c[7], -90, 90), steer: clamp(c[8], -1, 1), color: c[9], s: num(c[10], .1, 20, 1), brake: !!c[11] };
    /* the clocks of two phones differ: the fastest message shows by how much */
    const d = now() - o.t; if (e.off === null || Math.abs(d - e.off) > 5) { e.off = d; e.q.length = 0; } else e.off = Math.min(e.off + .002, d); const L = e.q.at(-1); if (L && o.t <= L.t) return; e.q.push(o); if (e.q.length > 12) e.q.shift(); this.greet(e);
  }
  greet(e) { if (e.hi || !e.look || !e.q.length) return; e.hi = true; if (e.wait) e.wait(e); else if (!this.busy && this.G.playing && now() - (this.ent || -99) > 4) this.say(`${e.nm || 'Another player'} joined you.`); }
  gone(id) { const e = this.all.get(id); if (!e) return; this.all.delete(id); this.drop(e); if (e.hi && !this.busy && !this.quiet) this.say(`${e.nm || 'The other player'} left.`); this.fresh = true; }
  drop(e) { for (const b of [e.b, e.nb]) b?.dispose(); e.b = e.nb = null; e.el?.remove(); e.el = null; this.car(e, null); }
  body(e) { const G = this.G; e.nb?.dispose(); const b = e.nb = G.H.body(e.look, 0); if (b.F) { /* drawn by itself, like you */ b.solo = 1; if (b.geos) b.alone(); } b.setLod(0); b.root.visible = false; b.net = true; G.scene.add(b.root); b.play('stand', 0); }
  tag(e) { if (!e.el) { const d = e.el = document.createElement('div'); d.className = 'who'; $('#hud')?.before(d); d.style.display = 'none'; } e.el.textContent = e.nm || ''; }
  /** the car somebody else drives: it can be seen, but it hits nobody */
  car(e, c) { const T = this.G.traffic; if (e.c && (!c || e.c.type !== c.type)) { const i = this.cars.indexOf(e.c); if (i >= 0) this.cars.splice(i, 1); T.remove(e.c); e.c = null; } if (!c) return; if (!e.c) { e.c = T.make({ id: 'net' + e.id, type: c.type, x: c.x, y: c.y, z: c.z, ry: c.ry, color: c.color, s: c.s, ghost: 1, extra: { frozen: true, on: true, net: 1 } }); this.cars.push(e.c); } const k = e.c; if (k.color !== c.color) T.paint(k, c.color); Object.assign(k, { x: c.x, y: c.y, z: c.z, rx: c.rx, ry: c.ry, rz: c.rz, speed: c.speed, steer: c.steer, s: c.s, brake: c.brake }); }
  // -------------------------------------------------- every frame
  update(dt) {
    const G = this.G; if (!G.playing && !this.live) return; if (!this.live && (this.wake -= dt) < 0 && !this.shut) this.start(); if (!this.live) return; const T = now(); this.t += dt;
    if (this.way.r && T - (this.sh || 0) > 3) { this.sh = T; const f = `${this.room}${this.free()}${this.all.size}`; if (f !== this.shs) { this.shs = f; this.way.show(); } }
    if (this.all.size || this.busy) { if (T - (this.st || 0) >= RATE && !this.busy) { this.st = T; this.way.send({ s: this.state() }); } if (T - (this.lt || 0) > (this.fresh ? .35 : 1)) { this.lt = T; const l = this.look(); if (this.fresh || T - (this.lst || 0) > 9) { this.fresh = false; this.lst = T; this.way.send({ l }); } } }
    for (const e of [...this.all.values()]) { if (T - e.at > 12) { this.gone(e.id); continue; } try { this.move(e, dt, T); } catch (x) { if (!this.bad) { this.bad = 1; console.error('other player', x); } } }
  }
  move(e, dt, T) {
    const G = this.G, q = e.q; if (e.nb && (!e.nb.F || e.nb.geos)) { e.b?.dispose(); e.b = e.nb; e.nb = null; e.an = null; } const b = e.b; if (!q.length || !b) { if (e.el) e.el.style.display = 'none'; return; }
    const t = T - e.off - .2; while (q.length > 2 && q[1].t <= t) q.shift(); const A = q[0], B = q[1] || A, far = Math.hypot(B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]) > 25 && !B.c, k = B === A ? 0 : far ? (t >= B.t ? 1 : 0) : clamp((t - A.t) / (B.t - A.t), 0, 1.6), S = k > .5 ? B : A, mx = (a, c) => a + (c - a) * k, an = (a, c) => { let d = (c - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
    const r = b.root, c = S.c && { ...S.c }; if (c && A.c && B.c) { for (const n of ['x', 'y', 'z', 'speed', 'steer']) c[n] = mx(A.c[n], B.c[n]); for (const n of ['rx', 'ry', 'rz']) c[n] = an(A.c[n], B.c[n]); } this.car(e, c); r.position.set(mx(A.p[0], B.p[0]), mx(A.p[1], B.p[1]), mx(A.p[2], B.p[2])); r.rotation.set(an(A.r[0], B.r[0]), an(A.r[1], B.r[1]), an(A.r[2], B.r[2])); r.scale.setScalar(S.k); e.p = r.position; e.S = S;
    const P = G.player.p, cp = G.camera.position, d = cp.distanceTo(r.position), ed = G.avatar?.on, see = !S.h && !ed && d < 420; r.visible = see && !c; if (r.visible) {
      const key = S.a; if (e.an !== key) { b.play(key, .2, S.s, !b.H.clips[key].loop); if (S.i !== null) b.anim.at = S.i; e.an = key; } else { b.anim.sp = S.s; if (S.i !== null && S.i < b.anim.at - .6) b.play(key, .1, S.s, true); } b.overlay(S.u, 1); b.setLod(d < 9 * S.k ? 0 : d < 22 * S.k ? 1 : d < 60 * S.k ? 2 : 3); if (!S.f) r.hill?.(G.world, r.position, dt); else r.hx = r.hz = 0; if (d < 90 || (this.fr = (this.fr || 0) + 1) % 3 === 0) b.update(dt);
    }
    const el = e.el; if (el) { let on = see && !!e.nm && d < 120 && !G.xr; if (on) { const h = this.head; h.set(r.position.x, r.position.y + (c ? 2.1 * (c.s || 1) : S.a === 'laydown' ? .7 : e.look.height * S.k + .24), r.position.z).project(G.camera); on = h.z < 1 && Math.abs(h.x) < 1.1 && Math.abs(h.y) < 1.1; if (on) { const z = clamp(1.15 - d / 90, .55, 1.1); el.style.transform = `translate3d(${((h.x * .5 + .5) * innerWidth).toFixed(1)}px,${((.5 - h.y * .5) * innerHeight).toFixed(1)}px,0) translate(-50%,-100%) scale(${z.toFixed(2)})`; } } if (el.v !== on) { el.v = on; el.style.display = on ? '' : 'none'; } }
  }
  // -------------------------------------------------- joining and leaving
  async join() {
    const G = this.G; if (this.busy) return; this.busy = true; const D = $('#dim'); D.classList.add('on'); this.live = true; this.off = false; let w = '', e = null; try {
      await nap(520); const had = this.room, L = await this.way.find(this.way.up ? 4200 : 8500), N = L.filter(x => x.n < MAX && x.r !== had), pick = N[Math.random() * N.length | 0];
      if (!pick) { const near = [...this.all.values()].find(x => x.hi && x.q.length); if (near) { this.land(near); w = `You're with ${near.nm || 'the other player'}.`; } else w = this.way.no || !this.way.up ? "I can't get online right now. Check your internet and say it again." : 'Nobody else is playing right now. Ask a friend to open the game, then say it again.'; }
      else { this.quiet = true; if (this.all.size) this.way.send({ b: 1 }); for (const x of [...this.all.keys()]) this.gone(x); this.quiet = false; this.room = pick.r; this.way.enter(pick.r, had); this.ent = now(); const t0 = now(); while (now() - t0 < 6) { this.way.send({ l: this.look() }); this.way.send({ s: this.state() }); for (const x of this.all.values()) if (x.hi && x.q.length) { e = x; break; } if (e) break; await nap(260); } if (e) { for (let i = 0; i < 20 && !e.b && !e.nb?.geos && e.nb?.F; i++) await nap(100); this.land(e); w = `You're in. You joined ${e.nm || 'another player'}.`; } else { this.way.enter(this.room = rid(14), pick.r); w = 'They just left. Say it again and I look for somebody else.'; } }
    } catch (x) { console.error('join', x); w = "I can't get online right now."; } this.ent = now(); this.fresh = true; this.busy = false; await nap(350); D.classList.remove('on'); this.say(w);
  }
  /** right next to somebody, never inside a wall */
  land(e) {
    const G = this.G, P = G.player, S = e.q.at(-1), W = G.phys; if (P.seat) P.stand(); if (P.car || P.rail) P.leave(); if (P.rag) P.rise?.(); const [x, y, z] = S.p, a0 = S.r[1]; let best = null; for (let i = 0; i < 12 && !best; i++) { const a = a0 + [0, .6, -.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, 3.1, .3, -.3][i], d = S.c ? 3.2 : i < 9 ? 1.7 : 1.1, q = new V(x + Math.sin(a) * d, 0, z + Math.cos(a) * d); q.y = W.ground(q.x, q.z, y + .3, .6); const g = q.y, c = q.clone(); if (S.n || Math.abs(g - y) > 1.3) continue; W.push(c, .3, P.h); if (Math.hypot(c.x - q.x, c.z - q.z) < .05) best = q; }
    const g = W.ground(x, z, y + .3, .6); if (!best) best = new V(x, S.n || Math.abs(g - y) < 3 ? Math.max(y, g) : S.f && P.fly ? y : g, z); P.p.copy(best); P.p.y += .03; P.v.set(0, 0, 0); P.air = 0; P.head = null; P.cd = undefined; const fx = x - best.x, fz = z - best.z; if (Math.hypot(fx, fz) > .3) { P.face = Math.atan2(fx, fz); P.cy = Math.PI - P.face; } else { P.face = a0; P.cy = Math.PI - a0; } P.cp = .06; G.rooms?.update?.(.016); G.save?.soon?.();
  }
  /** alone again. others need a new search to find this world */
  part(shut) { const n = this.all.size; if (n) this.way.send({ b: 1 }); this.quiet = true; for (const x of [...this.all.keys()]) this.gone(x); this.quiet = false; const o = this.room; this.room = rid(14); if (this.live) this.way.enter(this.room, o); if (shut !== undefined) { this.shut = shut; try { shut ? localStorage.setItem(KEY, 'shut') : localStorage.removeItem(KEY); } catch { } if (!shut) this.start(); if (this.way.r) this.way.show(); } return n; }
  friend() { return [...this.all.values()].find(e => e.hi && e.q.length); }
}
const WHO = '(?:(?:my |a |the )?(?:friends?|buddy|homie|bro|player|other player|people)|some(?:one|body)|any(?:one|body)|others?|other (?:people|players)|them|him|her)', SRV = '(?:a|an|the|any|some|another|my friend\'?s?|his|her|their|somebody\'?s?|someone\'?s?)? ?(?:random |public |online |new |other |different )?(?:server|servers|lobby|multiplayer|online game|game|world|match|session)';
export const NET = [
  [new RegExp(`^(?:i )?(?:just )?(?:wanna |want to |wan na |would like to |let me |let's |can i |can you |please |to )*(?:join|enter|get (?:in|on|into)|go (?:in|on|into|to)|hop (?:in|on|into)|find|connect to|put me (?:in|on|into)) ${SRV}$`), function (m, s, G) { if (/^(?:go|get|put|find)/.test(s) && !/server|lobby|multiplayer|online|match/.test(s)) return false; G.net.join(); return true; }],
  [new RegExp(`^(?:i )?(?:wanna |want to |let me |let's |can i |please )*(?:play|be|go|get) (?:online|multiplayer|together|with ${WHO}|online with ${WHO})$|^(?:multiplayer|online|online mode|multiplayer mode|join|server|join server)$`), function (m, s, G) { if (/^be with/.test(s)) return false; G.net.join(); return true; }],
  [new RegExp(`^(?:i )?(?:wanna |want to |let me |can i |please )*join ${WHO}(?: online)?$`), function (m, s, G) { G.net.join(); return true; }],
  [new RegExp(`^(?:teleport|take|bring|go|get|warp)(?: me)?(?: back)? to (?:my friend|my buddy|the other player|another player|the player|my homie|them again)$`), function (m, s, G) { const e = G.net.friend(); if (!e) { G.net.join(); return true; } G.fade(() => { G.net.land(e); setTimeout(() => $('#dim').classList.remove('on'), 200); }); return true; }],
  [/^(?:i (?:wanna|want to) |let me |please )?(?:leave|exit|quit|disconnect from|get out of|log out of|log off)(?: (?:the|this|my|that))? ?(?:server|lobby|multiplayer|online game|match|session|online)$|^(?:go offline|play alone|play by myself|disconnect|offline|offline mode|leave my friend)$/, function (m, s, G) { const n = G.net.part(); G.net.say(n ? 'You left. You are on your own again.' : 'You are on your own already.'); return true; }],
  [/^(?:kick|kick out|throw out|remove) (?:everyone|everybody|them|him|her|all|the other players?|the players?|my friends?)(?: out)?(?: (?:of|from) (?:the|my) (?:server|world|game))$|^kick (?:everyone|everybody|them|him|her|the other players?|my friends?) out$|^kick (?:everyone|everybody|the other players?)$|^(?:nobody|no one|no-one) (?:can|may|is allowed to|should) (?:join|visit|find)(?: me| us| my (?:world|game|server))?$|^(?:do not|don't|dont|never) let (?:anyone|anybody|people|players|them|others|strangers) (?:join|in|visit)(?: me| my (?:world|game|server))?$|^(?:lock|close) (?:the|my) (?:server|world|lobby)$|^(?:turn off|stop|disable) (?:multiplayer|online|online mode|people from joining(?: me)?)$/, function (m, s, G) { G.net.part(true); G.net.say('Okay. Nobody can join you until you say, let people join me.'); return true; }],
  [/^(?:let|allow) (?:anyone|anybody|people|players|them|others|everyone|my friends?|friends) (?:to )?(?:join|in|visit)(?: me| my (?:world|game|server))?$|^(?:anyone|anybody|everyone|people|my friends?|friends) (?:can|may) (?:join|visit)(?: me| my (?:world|game|server))?$|^(?:open|unlock|make|create|start|host) (?:the|my|a) (?:server|lobby)$|^(?:turn on|enable) (?:multiplayer|online|online mode)$/, function (m, s, G) { if (G.net.shut) G.net.part(false); else G.net.start(); G.net.say('Done. Anybody who is playing can join you now.'); return true; }],
  [/^(?:who|how many people|how many players|how many|anybody|anyone|is anyone|is anybody|is somebody|is someone) (?:is |are |else is )?(?:online|playing|with me|here with me|on (?:the|my|this) server|in (?:the|my|this) server|connected)(?: with me)?(?: right now| now)?$|^am i (?:online|on a server|in a server|alone)$/, function (m, s, G) { const L = [...G.net.all.values()].filter(e => e.hi), n = L.map(e => e.nm || 'another player'); G.net.say(L.length ? `You're playing with ${n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n.at(-1) : n[0]}.` : 'Just you right now. Say, I wanna join a server, and I look for somebody.'); return true; }]
];
