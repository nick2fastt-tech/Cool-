// Street Sports Online server: serves the built client and runs every online room.
//   PORT (8080)  DATA_DIR (./data)  ALLOWED_ORIGINS (comma separated, empty = same host + the mobile app)
//   TRUST_PROXY (1 when a hosting proxy sits in front, so connection limits count real visitors)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { WebSocketServer } from 'ws';
import { MODES } from '../shared/constants.js'; import { MSG_INPUT, PROTOCOL, decodeInputs } from '../shared/codec.js'; import { cleanLook } from '../shared/look.js'; import { Store } from './store.js'; import { Hub } from './rooms.js'; import { cleanName, filterChat, QUICK } from './safety.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist'), MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2', '.woff': 'font/woff' };

class Client {
  constructor(ws) { this.ws = ws; this.p = null; this.room = null; this.slot = 0; this.rtt = 0; this.alive = true; this.tok = { input: 20, msg: 20, chat: 4 }; this.at = performance.now(); this.lastChat = []; }
  raw(s) { if (this.ws.readyState === 1) this.ws.send(s); } send(o) { this.raw(JSON.stringify(o)); }
  spend(k, rate, max) { const t = performance.now(), key = k + 'At'; this.tok[k] = Math.min(max, this.tok[k] + (t - (this.tok[key] ?? t)) / 1000 * rate); this.tok[key] = t; if (this.tok[k] < 1) return false; this.tok[k]--; return true; }
}

export function createServer({ port = 8080, dataDir = null, origins = [], trustProxy = false } = {}) {
  const store = new Store(dataDir), hub = new Hub(store), perIp = new Map();
  const web = http.createServer((q, r) => {
    let url; try { url = decodeURIComponent(q.url.split('?')[0]); } catch { r.writeHead(400); return r.end(); } if (url.includes('\0')) { r.writeHead(400); return r.end(); } if (url === '/healthz') { r.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); return r.end(JSON.stringify({ ok: true, protocol: PROTOCOL, ...hub.totals() })); }
    let f = path.normalize(path.join(ROOT, url)); if (f !== ROOT && !f.startsWith(ROOT + path.sep)) { r.writeHead(403); return r.end(); } if (url === '/' || !path.extname(f)) f = path.join(ROOT, 'index.html');
    fs.stat(f, (e, s) => { if (e || !s.isFile()) { r.writeHead(404); return r.end('Not found'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream', 'content-length': s.size, 'x-content-type-options': 'nosniff', 'cache-control': /\/assets\/.*-[\w-]{8}\./.test(url) ? 'public,max-age=31536000,immutable' : 'no-cache' }); if (q.method === 'HEAD') return r.end(); fs.createReadStream(f).on('error', () => r.destroy()).pipe(r); });
  });
  const okOrigin = q => { const o = q.headers.origin; if (!o) return true; try { const h = new URL(o); return h.host === q.headers.host || ['localhost', '127.0.0.1'].includes(h.hostname) || origins.includes(o); } catch { return o === 'capacitor://localhost' || origins.includes(o); } };
  const wss = new WebSocketServer({ server: web, path: '/ws', maxPayload: 4096, perMessageDeflate: false, verifyClient: ({ req }) => okOrigin(req) });
  wss.on('connection', (ws, q) => {
    const ip = trustProxy && String(q.headers['x-forwarded-for'] ?? '').split(',').pop().trim() || q.socket.remoteAddress, n = (perIp.get(ip) ?? 0) + 1; perIp.set(ip, n); const c = new Client(ws); ws.on('close', () => { perIp.set(ip, perIp.get(ip) - 1); if (perIp.get(ip) <= 0) perIp.delete(ip); }); if (n > 64) return ws.close(1013, 'busy');
    const late = setTimeout(() => !c.p && ws.close(4001, 'no hello'), 8000); ws.on('error', () => {});
    ws.on('pong', () => { c.alive = true; c.rtt = c.rtt ? c.rtt * .7 + (performance.now() - c.pingAt) * .3 : performance.now() - c.pingAt; });
    ws.on('message', (data, bin) => {
      if (bin) { if (!c.room || data[0] !== MSG_INPUT) return; const l = decodeInputs(new DataView(data.buffer, data.byteOffset, data.byteLength)); if (!l) return ws.close(4002, 'bad input'); for (const i of l) if (c.spend('input', 33, 24)) c.room.world.input(c.slot, i); return; } // more than real time is simply dropped
      if (!c.spend('msg', 8, 30)) return; let m; try { m = JSON.parse(data); } catch { return; } if (!m || typeof m !== 'object') return; if (m.t === 'hello') return hello(c, m); if (c.p) try { handle(c, m); } catch (e) { console.error('msg', m.t, e); }
    });
    ws.on('close', () => { clearTimeout(late); if (!c.p || hub.online.get(c.p.id) !== c) return; hub.online.delete(c.p.id); c.p.seen = Date.now(); if (c.room) { const m = c.room.members.get(c.slot); if (m) { m.away = .001; const p = c.room.world.players.get(c.slot); if (p) { p.queue.length = 0; p.inp = { mx: 0, mz: 0, btn: 0, face: NaN }; } c.room.roster(true); } } hub.presence(c.p); });
  });
  function hello(c, m) {
    if (c.p) return; if (m.v !== PROTOCOL) { c.send({ t: 'error', m: 'Please update the game to play online.' }); return c.ws.close(4003, 'version'); }
    let p = store.login(m.id, m.secret), secret; if (!p) ({ p, secret } = store.create(cleanName(m.name, 'Player' + Math.floor(Math.random() * 900 + 100)), m.look)); else { if (m.name) p.name = cleanName(m.name, p.name); if (m.look) p.look = cleanLook(m.look); store.save(); }
    const old = hub.online.get(p.id); c.p = p; hub.online.set(p.id, c); if (old) { old.send({ t: 'error', m: 'Signed in on another device.' }); old.ws.close(4004, 'replaced'); }
    c.send({ t: 'me', id: p.id, secret, code: p.code, name: p.name, look: p.look, stats: p.stats, quick: QUICK }); c.send(hub.friendList(p)); c.send(hub.totals()); hub.presence(p);
    if (old?.room) return old.room.resume(c, old.slot); for (const r of hub.rooms.values()) for (const [s, mm] of r.members) if (mm.c.p.id === p.id) return r.resume(c, s);
  }
  const leave = c => c.room?.drop(c.slot), pick = m => { const sport = m.sport === 1 ? 1 : 0, mode = Object.hasOwn(MODES, m.mode) ? m.mode : 'free'; return { sport: mode === 'practice' ? 0 : sport, mode }; };
  const tell = (c, m) => c.send({ t: 'error', m });
  function handle(c, m) {
    const p = c.p, r = c.room;
    switch (m.t) {
      case 'quick': { const o = pick(m); leave(c); return hub.quick(o.sport, o.mode).add(c); }
      case 'create': leave(c); return hub.room({ ...pick(m), priv: true }).add(c);
      case 'join': { const q = hub.rooms.get(String(m.code ?? '').toUpperCase().trim()); if (!q) return tell(c, 'No room with that code.'); if (q === r) return; if (q.members.size >= q.cap) return tell(c, 'That room is full.'); leave(c); return q.add(c); }
      case 'leave': leave(c); return c.send({ t: 'left' });
      case 'start': if (r && r.world.players.get(c.slot)?.team >= 0 && r.world.start(!!m.fill)) r.roster(true); return;
      case 'emote': return r?.world.emote(c.slot, m.i | 0);
      case 'profile': if (m.name !== undefined) p.name = cleanName(m.name, p.name); if (m.look) p.look = cleanLook(m.look); store.save(); r?.roster(true); return c.send({ t: 'profile', name: p.name, look: p.look });
      case 'chat': case 'quickchat': {
        if (!r) return; if (!c.spend('chat', .8, 4)) return tell(c, 'Slow down a little.'); let text; if (m.t === 'quickchat') { text = QUICK[m.i | 0]; if (!text) return; } else { const f = filterChat(m.m); if (!f.ok) return f.why && tell(c, f.why); text = f.text; }
        r.chat.push({ pid: p.id, name: p.name, text }); if (r.chat.length > 30) r.chat.shift(); const s = JSON.stringify({ t: 'chat', s: c.slot, name: p.name, m: text, quick: m.t === 'quickchat' }); for (const o of r.members.values()) if (!o.away && !o.c.p.blocked.includes(p.id)) o.c.raw(s); return; }
      case 'report': { const q = r && [...r.members.values()].find(o => o.c.p.id === m.id); if (!q || q.c === c) return; store.report({ by: p.id, against: q.c.p.id, name: q.c.p.name, room: r.code, chat: r.chat.filter(l => l.pid === q.c.p.id) }); if (!p.blocked.includes(m.id)) p.blocked.push(m.id); store.save(); return c.send({ t: 'info', m: 'Report sent. You will not see messages from this player.' }); }
      case 'block': if (typeof m.id === 'string' && store.p.has(m.id) && m.id !== p.id) { const i = p.blocked.indexOf(m.id); if (i < 0) { if (p.blocked.length < 200) p.blocked.push(m.id); } else p.blocked.splice(i, 1); store.save(); } return;
      case 'friend.add': { const q = m.id ? store.p.get(m.id) : store.byCode.get(String(m.code ?? '').toUpperCase().trim()); if (!q || q === p || q.blocked.includes(p.id)) return tell(c, 'No player with that friend code.'); if (p.friends.includes(q.id)) return tell(c, 'You are already friends.'); if (p.requests.includes(q.id)) return accept(c, q); if (!q.requests.includes(p.id) && q.requests.length < 50) q.requests.push(p.id); store.save(); const o = hub.online.get(q.id); if (o) { o.send(hub.friendList(q)); o.send({ t: 'info', m: `${p.name} sent you a friend request.` }); } return c.send({ t: 'info', m: `Request sent to ${q.name}.` }); }
      case 'friend.accept': { const q = store.p.get(m.id); if (q && p.requests.includes(q.id)) accept(c, q); return; }
      case 'friend.remove': { const q = store.p.get(m.id); p.requests = p.requests.filter(i => i !== m.id); p.friends = p.friends.filter(i => i !== m.id); if (q) { q.friends = q.friends.filter(i => i !== p.id); const o = hub.online.get(q.id); if (o) o.send(hub.friendList(q)); } store.save(); return c.send(hub.friendList(p)); }
      case 'invite': { const o = hub.online.get(m.id); if (!r || !p.friends.includes(m.id)) return; if (!o) return tell(c, 'That friend is offline.'); if (!c.spend('chat', .8, 4)) return; o.send({ t: 'invite', from: p.name, code: r.code, sport: r.sport, mode: r.mode }); return c.send({ t: 'info', m: `Invited ${o.p.name}.` }); }
      case 'ping': return c.send({ t: 'pong', c: m.c });
    }
  }
  function accept(c, q) { const p = c.p; p.requests = p.requests.filter(i => i !== q.id); q.requests = q.requests.filter(i => i !== p.id); if (!p.friends.includes(q.id)) p.friends.push(q.id); if (!q.friends.includes(p.id)) q.friends.push(p.id); store.save(); c.send(hub.friendList(p)); const o = hub.online.get(q.id); if (o) { o.send(hub.friendList(q)); o.send({ t: 'info', m: `${p.name} accepted your friend request.` }); } }
  const beat = setInterval(() => { const t = hub.totals(); for (const c of hub.online.values()) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.pingAt = performance.now(); c.ws.ping(); if (!c.room) c.send(t); } }, 5000);
  hub.start();
  return new Promise(res => web.listen(port, () => res({ port: web.address().port, hub, store, close: () => { clearInterval(beat); hub.stop(); store.flush(); for (const w of wss.clients) w.terminate(); return new Promise(r => web.close(r)); } })));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await createServer({ port: +(process.env.PORT ?? 8080), dataDir: process.env.DATA_DIR ?? 'data', trustProxy: process.env.TRUST_PROXY === '1', origins: (process.env.ALLOWED_ORIGINS ?? '').split(',').filter(Boolean) }); console.log(`Street Sports Online on http://localhost:${s.port}`); for (const k of ['SIGINT', 'SIGTERM']) process.on(k, () => s.close().then(() => process.exit(0)));
}
