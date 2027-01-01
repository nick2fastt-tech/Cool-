// Keeps every frame on time. Watches how long frames really take and trades sharpness, distance and crowd size before anything can stutter.
import { clamp } from './util.js';
export const LEVELS = [ // sharpness, detail distance, people, cars, how far the town reaches
  { res: .66, out: .66, lod: .50, people: 5, cars: 7, far: .5 }, { res: .8, out: .8, lod: .62, people: 7, cars: 8, far: .62 }, { res: .95, out: 1.3, lod: .74, people: 9, cars: 9, far: .75 }, { res: 1.1, out: 1.7, lod: .86, people: 11, cars: 9, far: .88 },
  { res: 1.28, out: 2.1, lod: 1, people: 13, cars: 10, far: 1 }, { res: 1.5, out: 2.5, lod: 1, people: 14, cars: 10, far: 1 }, { res: 1.75, out: 2.9, lod: 1.1, people: 15, cars: 11, far: 1 }, { res: 2, out: 2.9, lod: 1.2, people: 16, cars: 12, far: 1 }, { res: 2.4, out: 2.9, lod: 1.2, people: 16, cars: 12, far: 1 }, { res: 2.9, out: 2.9, lod: 1.25, people: 16, cars: 12, far: 1 }];
const mem = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { } } };
/** a first guess from the name of the graphics chip */
export function guess(gl) {
  let n = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); n = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { } let m; const hw = navigator.hardwareConcurrency || 8, ram = navigator.deviceMemory || 4; let l = ram >= 8 ? 4 : ram >= 4 ? 3 : 2;
  if ((m = n.match(/Adreno\D*(\d{3})/i))) { const v = +m[1]; l = v >= 740 && v < 900 ? 6 : v >= 725 ? 6 : v >= 650 ? 5 : v >= 640 ? 4 : v >= 616 ? 3 : v >= 610 ? 2 : v >= 540 ? 3 : v >= 510 ? 2 : 1; } else if (/Immortalis|Mali-G7[12]\d/i.test(n)) l = 6; else if (/Mali-G(6[12]\d|7[678])/i.test(n)) l = 5; else if (/Mali-G(68|72|5[789]\d?|71)/i.test(n)) l = 3; else if (/Mali-G5\d/i.test(n)) l = 2; else if (/Mali-(G31|T)/i.test(n)) l = 1; else if (/PowerVR.*(GE|Rogue)/i.test(n)) l = 1; else if (/PowerVR|BXM/i.test(n)) l = 2; else if (/Xclipse|Apple/i.test(n)) l = 6; else if (/SwiftShader|llvmpipe|Software/i.test(n)) l = 0; if (hw <= 4) l = Math.min(l, 2); return { l, n };
}
/** what the last time on this chip was like, before there is a picture at all: the first decision about the lens */
export function early() { try { const s = JSON.parse(mem.get('t10pace4')); if (s?.n && Number.isFinite(s.l)) return s.l; } catch { } try { const g = document.createElement('canvas').getContext('webgl2'), l = guess(g).l; g.getExtension('WEBGL_lose_context')?.loseContext(); return l; } catch { return 0; } }
export class Pace {
  /** apply(level settings, index) changes the world */
  constructor(gl, apply, top) {
    this.apply = apply; this.top = top; const g = guess(gl), k = 't10pace4'; let s = null; try { s = JSON.parse(mem.get(k)); } catch { } this.name = g.n; this.key = k; this.lv = clamp(s && s.n === g.n ? s.l : g.l, 0, top); this.cap = s && s.n === g.n ? s.c ?? 99 : 99; this.capN = this.cap < 99 ? 1 : 0; this.capT = performance.now() + 12e4;
    this.good = 0; this.hold = 1200; this.disp = 16.7; this.gaps = []; this.skip = 1; this.c = 0; this.upT = 0; this.reset();
  }
  reset() { this.n = this.sum = this.bad = 0; }
  save() { mem.set(this.key, JSON.stringify({ n: this.name, l: this.lv, c: this.cap })); }
  /** forgets what was too much once: the picture may get sharper again */
  free() { this.cap = 99; this.capN = 0; this.capT = 0; }
  set(l, quiet) { l = clamp(l, 0, this.top); if (l === this.lv && !quiet) return; this.lv = l; this.apply(LEVELS[l], l); this.hold = 350; this.good = 0; this.reset(); if (!quiet) this.save(); }
  /** screens that refresh 120 times a second get every second picture. idle: nothing is being drawn, so this is the screen itself. true: draw now */
  due(gap, idle) { const g = this.gaps; if (idle !== this.idle) { this.idle = idle; g.length = 0; } else if (gap > 3 && gap < 60) g.push(gap); if (g.length >= 40) { const s = [...g].sort((a, b) => a - b); this.disp = idle ? s[12] : Math.min(this.disp, s[10]); g.length = 0; this.skip = Math.max(1, Math.floor(16.9 / this.disp + .15)); } this.c = (this.c + 1) % this.skip; return this.c === 0; }
  /** ms since the last picture */
  tick(ms) {
    if (ms > 400) { this.reset(); this.hold = 600; return; } if (this.hold > 0) { this.hold -= ms; return; } const step = this.disp * this.skip, lim = Math.max(19.5, step * 1.16), t = performance.now(), trial = this.upT && t - this.upT < 9000; this.n++; this.sum += ms; if (ms > lim) this.bad += ms > lim * 1.9 ? 1.6 : 1; this.fps = 1000 * this.n / this.sum; if (this.sum < (trial ? 450 : 1000)) return;
    let q = this.bad / this.n; const avg = this.sum / this.n; if (step < 14) q = clamp((avg - 16.6) / 7); this.reset(); this.q = q; // 90 Hz screens: 60 on average is what counts
    if (q > (trial ? .2 : .13)) { if (trial) { this.cap = this.lv - 1; this.capN++; this.capT = t + 45e3 * 2 ** Math.min(this.capN, 5); this.upT = 0; } this.set(this.lv - (q > .55 && this.lv > 2 && !trial ? 2 : 1)); } else if (q < .035 && (step >= 14 || avg < step * 1.17)) { this.good++; if (this.good >= 7 && this.lv < this.top && (this.lv < this.cap || t > this.capT)) { if (this.lv >= this.cap) this.cap = 99; this.upT = t; this.set(this.lv + 1); } } else this.good = Math.max(0, this.good - 2);
  }
}
