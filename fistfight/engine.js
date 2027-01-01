'use strict';
/* FIST FIGHT - pure 2D stickman engine: key poses, two-bone limbs, time warp (hit stop + slow motion), scarf physics.
   World units: y points down, ground at y = 0, a standing fighter is about 195 tall.
   Choreography is written on "action time" A. Hit stops and slow motion stretch it into video time V. */
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
const E = {
  lin: x => x, hold: x => x < 1 ? 0 : 1, in: x => x * x * x, in2: x => x * x, out: x => 1 - (1 - x) ** 3, out2: x => 1 - (1 - x) ** 2, out5: x => 1 - (1 - x) ** 5,
  inOut: x => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2, sine: x => (1 - Math.cos(Math.PI * x)) / 2,
  back: x => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2,
};
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const noise1 = (t, s = 0) => Math.sin(t * 1.7 + s * 13.1) * .5 + Math.sin(t * 3.1 + s * 7.7 + 1.3) * .3 + Math.sin(t * 5.9 + s * 3.3 + 2.1) * .2;

const UL = 47, LL = 47, TOR = 60, NECK = 9, HR = 18, UA = 33, FA = 35;
const POSE = {
  stand: { h: 91, rot: 0, lean: .02, curl: 0, head: .05, hf: [9, 60], hb: [-7, 61], ff: [11, 0], fb: [-11, 0] },
  guard: { h: 78, rot: 0, lean: .16, curl: .1, head: .06, hf: [35, -12], hb: [19, -3], ff: [27, 0], fb: [-29, 0] },
  low:   { h: 56, rot: 0, lean: .55, curl: .2, head: -.25, hf: [26, 18], hb: [-22, 30], ff: [40, 0], fb: [-44, 0] },
  dash:  { lean: .95, curl: .1, head: -.55, hf: [-46, 14], hb: [-54, 2], ffb: [-46, 66], fbb: [-72, 46] },
  lie:   { h: 9, rot: -1.57, lean: 0, curl: 0, head: 0, hf: [34, -38], hb: [26, 44], ffb: [4, 90], fbb: [20, 74] },
};

class Fighter {
  constructor(name, color, x, dir) {
    this.name = name; this.color = color; this.tr = {}; this.cur = {}; this.tp = 0; this.steps = []; this.memo = new Map();
    this.k(0, { x, dir, bob: 1, trem: 0, aura: 0, grip: 1, flur: 0, gh: 0, ...POSE.stand }, 'lin');
  }
  /* key at time t: only the named fields move, and they move during [previous key, t] */
  k(t, o, e = 'inOut') {
    if (t < this.tp - 1e-9) throw new Error(`${this.name}: key at ${t.toFixed(3)} is before ${this.tp.toFixed(3)}`);
    this.memo.clear(); const prev = { ...this.cur };
    if ('x' in o) this.cur.x = o.x; if ('dir' in o) this.cur.dir = o.dir;
    const put = (f, v) => {
      const a = this.tr[f] = this.tr[f] || [];
      if (a.length && a[a.length - 1].t < this.tp) a.push({ t: this.tp, v: a[a.length - 1].v, e: 'lin' });
      a.push({ t, v, e, slide: o.slide }); this.cur[f] = v;
    };
    for (const f in o) {
      const v = o[f];
      if (f === 'slide') continue;
      if (f === 'ff' || f === 'fb') {
        const wx = this.cur.x + this.cur.dir * v[0], old = prev[f];
        put(f, { m: 'g', x: wx, y: -v[1] });
        if (old && old.m === 'g' && v[1] === 0 && Math.abs(old.x - wx) > 14 && !o.slide) this.steps.push({ t, x: wx, d: Math.abs(old.x - wx) });
      } else if (f === 'ffb' || f === 'fbb') put(f.slice(0, 2), { m: 'b', x: v[0], y: v[1] });
      else if (f === 'hf' || f === 'hb') put(f, Array.isArray(v) ? { m: 'l', x: v[0], y: v[1] } : v);
      else put(f, v);
    }
    this.tp = t; return this;
  }
  jump(t, o) { return this.k(t, {}).k(t + 1e-5, o, 'hold'); }
  seg(f, t) {
    const a = this.tr[f]; if (t <= a[0].t) return [a[0], a[0], 1];
    let lo = 0, hi = a.length - 1; if (t >= a[hi].t) return [a[hi], a[hi], 1];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m].t < t) lo = m; else hi = m; }
    const p = clamp((t - a[lo].t) / Math.max(1e-9, a[hi].t - a[lo].t));
    return [a[lo], a[hi], E[a[hi].e](p), p];
  }
  num(f, t) { const [a, b, p] = this.seg(f, t); return a.v + (b.v - a.v) * p; }
  body(t) {
    const key = Math.round(t * 1e5); let b = this.memo.get(key); if (b) return b;
    const n = f => this.num(f, t), d0 = n('dir'), dir = Math.abs(d0) < .12 ? .12 * (d0 < 0 ? -1 : 1) : d0, rot = n('rot'), lean = n('lean'), curl = n('curl'), bob = n('bob');
    const hip = [n('x'), -(n('h') + bob * 1.6 * Math.sin(t * 6.3 + (dir > 0 ? 0 : 1.9)))], c = Math.cos(rot), s = Math.sin(rot);
    const L = (x, y) => [hip[0] + dir * (c * x - s * y), hip[1] + s * x + c * y];
    const ch = [TOR * Math.sin(lean), -TOR * Math.cos(lean)], ha = lean + n('head') + curl * .6;
    const hd = [ch[0] + (NECK + HR) * Math.sin(ha), ch[1] - (NECK + HR) * Math.cos(ha)];
    b = { t, dir, rot, L, hip, ch, chest: L(...ch), mid: L(ch[0] * .5 - curl * 26 * Math.cos(lean), ch[1] * .5 - curl * 26 * Math.sin(lean)), head: L(...hd), ha: ha + rot, c, s };
    b.gut = L(ch[0] * .45 + 4, ch[1] * .45);
    if (this.memo.size > 400) this.memo.clear(); this.memo.set(key, b); return b;
  }
  skel(t, V = 0) {
    const b = { ...this.body(t) }, sg = b.dir < 0 ? -1 : 1, tr = this.num('trem', t);
    const J = (i) => tr ? tr * 2.6 * Math.sin(V * (71 + i * 13) + i * 2.1) : 0;
    const wp = (v, hand) => {
      if (v.m === 'l') return b.L(b.ch[0] + v.x, b.ch[1] + v.y);
      if (v.m === 'b') return b.L(v.x, v.y);
      if (v.m === 'g') return [v.x, v.y];
      if (v.m === 'p') return [v.x, v.y];
      const o = this.opp.body(t)[v.part]; return [o[0] + (v.ox || 0) * sg, o[1] + (v.oy || 0)];     // on the other fighter
    };
    const get = f => {
      const [a, e, p, q] = this.seg(f, t), A = wp(a.v), B = wp(e.v), r = [lerp(A[0], B[0], p), lerp(A[1], B[1], p)];
      if (a.v.m === 'g' && e.v.m === 'g' && !e.slide && a !== e) { const d = Math.abs(a.v.x - e.v.x); if (d > 8) r[1] -= Math.min(24, d * .22) * Math.sin(Math.PI * p); }
      return r;
    };
    const ik = (a, tg, l1, l2, bend, st) => {
      let dx = tg[0] - a[0], dy = tg[1] - a[1], d = Math.hypot(dx, dy) || 1e-6; const mx = (l1 + l2) * st;
      if (d > mx) { dx *= mx / d; dy *= mx / d; d = mx; }
      const k = Math.max(1, d / (l1 + l2 - .01)); l1 *= k; l2 *= k;
      const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), an = Math.atan2(dy, dx) + bend * Math.acos(ca);
      return [[a[0] + Math.cos(an) * l1, a[1] + Math.sin(an) * l1], [a[0] + dx, a[1] + dy]];
    };
    for (const p of ['hip', 'chest', 'mid', 'head']) b[p] = [b[p][0] + J(0), b[p][1] + J(1)];
    b.sh = [b.chest[0], b.chest[1] + 5];
    [b.elF, b.haF] = ik(b.sh, get('hf'), UA, FA, sg, 1.14); [b.elB, b.haB] = ik(b.sh, get('hb'), UA, FA, sg, 1.14);
    [b.knF, b.ftF] = ik(b.hip, get('ff'), UL, LL, -sg, 1); [b.knB, b.ftB] = ik(b.hip, get('fb'), UL, LL, -sg, 1);
    b.sg = sg; return b;
  }
}

/* time warp */
class Warp {
  constructor() { this.slows = []; this.stops = []; }
  slow(a, b, k, r = .05) { this.slows.push({ a, b, k, r }); }
  stop(a, d) { this.stops.push({ a, d }); }
  build(end) {
    const dA = 1 / 2000, n = Math.ceil((end + .1) / dA), V = new Float64Array(n + 1); let v = 0;
    const st = [...this.stops].sort((x, y) => x.a - y.a); let si = 0;
    for (let i = 0; i < n; i++) {
      const A = i * dA; let sp = 1;
      for (const s of this.slows) { const w = clamp(Math.min((A - s.a) / s.r, (s.b - A) / s.r)); sp = Math.min(sp, lerp(1, s.k, E.sine(w))); }
      v += dA / sp; while (si < st.length && st[si].a <= A) v += st[si++].d;
      V[i + 1] = v;
    }
    this.V = V; this.dA = dA; this.dur = this.vOf(end);
  }
  vOf(a) { const f = clamp(a / this.dA, 0, this.V.length - 1.001), i = Math.floor(f); return lerp(this.V[i], this.V[i + 1], f - i); }
  aOf(v) { let lo = 0, hi = this.V.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.V[m] <= v) lo = m; else hi = m; } return (lo + clamp((v - this.V[lo]) / (this.V[hi] - this.V[lo]))) * this.dA; }
}
module.exports = { clamp, lerp, E, hash, noise1, POSE, Fighter, Warp, HR };
