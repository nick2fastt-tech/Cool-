// One WebSocket to the authoritative server: sign-in, messages, reconnects and latency.
import { PROTOCOL } from '../../../shared/codec.js';
export class Net {
  constructor({ url, profile, on, WS = globalThis.WebSocket }) { Object.assign(this, { url, profile, on, WS }); this.state = 'off'; this.rtt = 60; this.tries = 0; this.want = false; }
  set(s, why = '') { if (this.state === s && !why) return; this.state = s; this.on.state?.(s, why); }
  connect() { if (!this.url) { this.set('none'); return; } this.want = true; if (this.ws && this.ws.readyState < 2) return; clearTimeout(this.timer); this.set(this.tries ? 'retry' : 'connecting'); let ws; try { ws = new this.WS(this.url); } catch { return this.lost(); } this.ws = ws; ws.binaryType = 'arraybuffer'; const dead = setTimeout(() => ws.readyState !== 1 && ws.close(), 8000);
    ws.onopen = () => { clearTimeout(dead); const p = this.profile(); this.send({ t: 'hello', v: PROTOCOL, id: p.id, secret: p.secret, name: p.name, look: p.look }); }; ws.onmessage = e => { if (typeof e.data !== 'string') return this.on.snapshot?.(e.data); let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'me') { this.tries = 0; this.set('on'); clearInterval(this.beat); this.beat = setInterval(() => this.send({ t: 'ping', c: Math.round(performance.now()) }), 2000); this.send({ t: 'ping', c: Math.round(performance.now()) }); } if (m.t === 'pong') { const r = performance.now() - m.c; this.rtt = this.seen ? this.rtt * .7 + r * .3 : r; this.seen = true; return; } this.on.message?.(m); };
    ws.onclose = e => { clearTimeout(dead); if (this.ws !== ws) return; this.ws = null; clearInterval(this.beat); if (e.code === 4003 || e.code === 4004) { this.want = false; return this.set('off', e.code === 4003 ? 'Please update the game to play online.' : 'You signed in on another device.'); } this.lost(); }; ws.onerror = () => {}; }
  lost() { if (!this.want) return this.set('off'); this.tries++; this.set('retry'); clearTimeout(this.timer); this.timer = setTimeout(() => this.connect(), Math.min(8000, 400 * 1.7 ** Math.min(this.tries, 8))); }
  close() { this.want = false; clearTimeout(this.timer); clearInterval(this.beat); this.ws?.close(); this.ws = null; this.set('off'); }
  send(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); } sendBin(b) { if (this.ws?.readyState === 1) this.ws.send(b); }
}
