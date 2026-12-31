// The police: a duty belt with real tools, officers who draw and shoot the dead on their own, and a taser for people who fight.
import { THREE, V3, clamp } from './util.js';
import { build, b, c, t as ring } from './lib.js';
import { isCop } from './badge.js';
import { pose } from './undead.js';
import { who } from './dark.js';
const R = Math.random, rr = (a, z) => a + (z - a) * R(), pick = l => l[R() * l.length | 0], Q = new THREE.Quaternion(), T0 = V3(), dist = (a, z) => Math.hypot(a.x - z.x, a.z - z.z);
const BK = '#101115', LE = { rd: .004, r: .55 }, ME = { r: .28, m: 1 }, RU = { rd: .003, r: .8 };
/** the belt and the things on it, made to fit this waist. a: angle around the body, 0 is the front, + is the left hand side */
function kit(H, t) {
  const g = H.part('copants', t, t.m), u = H.part('cop', t, t.m); if (!g || !u) return null; const JO = new Float32Array(66); return { g, u, JO };
}
function beltOf(g, J0) {
  const P = g.p, U = g.uv, r = new Float32Array(24), y0 = J0[1]; let top = -9, cz = 0, k = 0; for (let i = 0; i < P.length / 3; i++) if (U[i * 2 + 1] / 32767 < .1) { top = Math.max(top, P[i * 3 + 1]); cz += P[i * 3 + 2]; k++; } cz /= k || 1; const hy = top - .030;
  for (let i = 0; i < P.length; i += 3) { if (Math.abs(P[i + 1] - hy) > .045) continue; const a = Math.atan2(P[i], P[i + 2] - cz), s = (Math.round(a / (Math.PI / 12)) + 24) % 24, d = Math.hypot(P[i], P[i + 2] - cz); if (d > r[s]) r[s] = d; } for (let i = 0; i < 24; i++) if (!r[i]) r[i] = Math.max(r[(i + 23) % 24], r[(i + 1) % 24]) || .15;
  const rad = a => { const f = ((a / (Math.PI / 12)) % 24 + 24) % 24, i = Math.floor(f), w = f - i; return r[i % 24] * (1 - w) + r[(i + 1) % 24] * w; }, L = [], Y = hy - y0, Z = cz - J0[2], X = -J0[0];
  const at = (deg, out, f) => { const a = deg * Math.PI / 180, d = rad(a) + out; return f(X + Math.sin(a) * d, Z + Math.cos(a) * d, a); };
  for (let i = 0; i < 24; i++) { const a0 = i * Math.PI / 12, a1 = a0 + Math.PI / 12, p = q => [X + Math.sin(q) * (rad(q) + .006), Z + Math.cos(q) * (rad(q) + .006)], A = p(a0), B = p(a1), dx = B[0] - A[0], dz = B[1] - A[1]; L.push(b(Math.hypot(dx, dz) + .004, .042, .008, (A[0] + B[0]) / 2, Y - .021, (A[1] + B[1]) / 2, BK, { ry: -Math.atan2(dz, dx), r: .5 })); }
  const box = (deg, out, w, h, d, y, col, o = LE) => at(deg, out + d / 2, (x, z, a) => L.push(b(w, h, d, x, Y + y, z, col, { ...o, ry: a })));
  box(0, .008, .058, .046, .007, -.023, '#c9a344', ME); box(0, .013, .040, .030, .004, -.015, '#15161a', LE);                               // buckle
  for (const q of [-28, 28, 72, -62, 118, -128, 160]) box(q, .008, .013, .050, .004, -.025, '#1b1c21');                                // keepers
  box(-96, .008, .046, .040, .020, -.022, '#17181c'); box(-96, .016, .044, .150, .036, -.150, '#17181c', { rd: .008, r: .5 }); box(-96, .050, .036, .060, .004, -.075, '#23252b'); box(-96, .020, .050, .012, .034, -.030, '#23252b');      // holster
  box(92, .008, .044, .038, .018, -.020, '#17181c'); box(92, .014, .040, .098, .034, -.108, '#1b1c21', { rd: .007, r: .6 });                                                                    // holder of the taser
  for (const q of [34, 50]) { box(q, .008, .030, .078, .026, -.052, '#17181c'); box(q, .032, .032, .024, .005, .002, '#26282f'); }                 // spare magazines
  box(-40, .008, .044, .058, .028, -.036, '#17181c'); box(-40, .034, .046, .026, .005, -.004, '#26282f'); at(-40, .034, (x, z, a) => { for (const s of [-1, 1]) L.push(ring(.0165, .0028, x + Math.cos(a) * s * .012, Y - .030, z - Math.sin(a) * s * .012, '#cfd3d9', { ...ME, ry: a, arc: Math.PI * 2 })); });   // cuffs look out of their pouch
  at(136, .022, (x, z) => { L.push(c(.0135, .0135, .230, x, Y - .200, z, '#141518', { r: .5, n: 10 }), c(.0165, .0165, .070, x, Y + .010, z, '#0c0d0f', { r: .9, n: 10 }), c(.020, .020, .008, x, Y + .002, z, '#26282f', { r: .5, n: 10 })); });          // baton
  at(-140, .020, (x, z) => { L.push(c(.0125, .0125, .115, x, Y - .110, z, '#1a1b1f', { r: .4, n: 10 }), c(.019, .0145, .036, x, Y + .000, z, '#26282f', { r: .35, m: .6, n: 12 }), c(.016, .016, .002, x, Y + .036, z, '#dfe9f2', { r: .1, n: 12 })); });     // flashlight
  box(114, .008, .054, .104, .030, -.066, '#1d1f24', { rd: .005, r: .6 }); box(114, .036, .036, .030, .003, -.006, '#0a0b0d'); at(114, .023, (x, z) => L.push(c(.0045, .0035, .100, x + .014, Y + .036, z, '#0c0d0f', { r: .8, n: 6 })));                 // radio
  return { geo: build(L), at, Y };
}
const near = (g, u, v) => { let k = 0, m = 9; const U = g.uv; for (let i = 0; i < U.length / 2; i++) { const d = Math.hypot(U[i * 2] / 32767 - u, U[i * 2 + 1] / 32767 - v); if (d < m) { m = d; k = i; } } return k; };
/** camera on the chest, microphone on the shoulder with its curly cord */
function chestOf(u, J0) {
  const L = [], P = u.p, N = u.n, put = (U, V, f) => { const i = near(u, U, V) * 3, nx = N[i], ny = N[i + 1], nz = N[i + 2], ry = Math.atan2(nx, nz), rx = -Math.asin(clamp(ny, -1, 1)), o = q => [P[i] - J0[9] + nx * q, P[i + 1] - J0[10] + ny * q, P[i + 2] - J0[11] + nz * q]; f(o, rx, ry); };
  const box = (U, V, w, h, d, out, col, o = LE) => put(U, V, (p, rx, ry) => { const q = p(out + d / 2); L.push(b(w, h, d, q[0], q[1] - h / 2, q[2], col, { ...o, rx, ry })); });
  box(.352, .205, .042, .058, .018, .003, '#14161a'); box(.352, .195, .017, .017, .006, .021, '#30343c', ME); box(.352, .195, .010, .010, .004, .026, '#0b1c33', { r: .1 }); box(.366, .222, .004, .004, .003, .021, '#ff2a1c', { r: .3, e: 1 });
  box(.470, .085, .036, .048, .020, .003, '#17181c'); box(.470, .085, .024, .026, .004, .023, '#2a2d33', RU); box(.462, .135, .010, .040, .010, .003, '#0c0d0f', RU); box(.456, .175, .010, .040, .010, .003, '#0c0d0f', RU);
  return build(L);
}
export class Police {
  constructor(G) { this.G = G; this.on = true; this.t = 0; this.gear = new Map(); this.n = 0; }
  /** puts the belt on, once, when somebody is close enough to see it */
  equip(n) {
    const b_ = n.body, H = b_.H || this.G.H, t = n.t, k = kit(H, t); if (!k || !b_.jp) return null; const G = this.G, J0 = b_.jp, B = beltOf(k.g, J0), M = (geo) => { const m = new THREE.Mesh(geo, G.things.base); m.castShadow = true; m.frustumCulled = false; b_.body.add(m); return m; };
    const o = { b: b_, belt: M(B.geo), chest: M(chestOf(k.u, J0)), gun: M(G.things.geom('pistol')), tas: M(G.things.geom('taser')), j: Float32Array.from(J0) }; o.own = [B.geo, o.chest.geometry]; const s = 1 / (b_.k || 1);
    /* the pistol sits in the holster with the grip up and back, the taser on the other side */ const lie = (m, deg, out, y, lean) => B.at(deg, out, (x, z, a) => { const f = new THREE.Matrix4().makeRotationY(a), g = new THREE.Matrix4().makeRotationZ(-Math.PI / 2 + lean), h = new THREE.Matrix4().makeRotationY(deg < 0 ? 0 : Math.PI); m.userData.at = [x, B.Y + y, z]; m.userData.q = new THREE.Quaternion().setFromRotationMatrix(f.multiply(h).multiply(g)); m.scale.setScalar(s); });
    lie(o.gun, -96, .034, .004, .10); lie(o.tas, 92, .031, .008, .10); o.gun.castShadow = o.tas.castShadow = false; return o;
  }
  strip(n) { const o = this.gear.get(n); if (!o) return; this.gear.delete(n); for (const m of [o.belt, o.chest, o.gun, o.tas]) m.removeFromParent(); for (const g of o.own) g.dispose(); }
  update(dt) {
    const G = this.G, L = G.crowd.list, P = G.player; this.t += dt; if ((this.sn = (this.sn || 0) - dt) < 0) { this.sn = .35; this.cops = L.filter(n => n.cop = isCop(n)); let made = 0; const far = n => n !== P && (n.gone || n.d > 26 || n.hidden); for (const [n, o] of this.gear) if (far(n) || (n === P ? !isCop(P) : !n.cop) || o.b !== n.body) this.strip(n); for (const n of isCop(P) ? [P, ...this.cops] : this.cops) if (!this.gear.has(n) && !far(n) && (n === P || n.d < 22) && !n.body.wait && made < 1 && this.gear.size < 14) { const o = this.equip(n); if (o) { this.gear.set(n, o); made++; } } }
    for (const [n, o] of this.gear) this.place(n, o); if (this.cops) for (const n of this.cops) if (!n.gone) this.brain(n, dt);
  }
  place(n, o) {
    const b_ = n.body; if (n.redrag !== b_ && b_.jp && Math.abs(b_.jp[1] - o.j[1]) > .0001) { this.strip(n); return; } const S = pose(b_, G_t(this.G)), q = S.q, p = S.p, set = (m, i, off) => { Q.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]); if (off) { T0.set(...off).applyQuaternion(Q); m.quaternion.copy(Q).multiply(m.userData.q); } else { T0.set(0, 0, 0); m.quaternion.copy(Q); } m.position.set(p[i * 3] + T0.x, p[i * 3 + 1] + T0.y, p[i * 3 + 2] + T0.z); };
    set(o.belt, 0); set(o.chest, 3); const id = n === this.G.player ? this.G.guns.cur?.id : n.gun?.id; o.gun.visible = !/pistol/.test(id || '') && n.gunlost !== 1; o.tas.visible = id !== 'taser'; if (o.gun.visible) set(o.gun, 0, o.gun.userData.at); if (o.tas.visible) set(o.tas, 0, o.tas.userData.at);
  }
  /** can this one work right now? */
  free(n) { return n.hp > 0 && !n.zombie && !n.rag && !n.room && !n.frozen && ['walk', 'stand', 'talk', 'phone', 'flee', 'cower', 'shoot', 'follow', 'goto'].includes(n.state); }
  brain(n, dt) {
    const G = this.G; n.brave = true; const j = n.cj; if (j) {
      if (!this.free(n) || !n.gun) { if (n.gun && n.hp > 0) G.guns.disarm(n); n.cj = null; return; } const f = n.foe;
      if (j.k === 'taser') { j.T -= dt; if (!f || f.gone || f.hp <= 0 || f.zombie || f.asleep > 0 || f.rag || j.T < 0) { if (f && !f.gone && f.state !== 'dead') { f.target = null; f.foe = null; f.calmed = this.t + 60; } this.holster(n); } return; }
      if (!f || f.gone || f.hp <= 0) { n.foe = null; j.idle = (j.idle || 0) + dt; if (j.idle > 2.2) this.holster(n); } else { j.idle = 0; if (n.time < 5) n.time = 60; } return;
    }
    if ((n.cq = (n.cq ?? R()) - dt) > 0 || !this.on || !this.free(n) || n.gun) return; n.cq = rr(.3, .55); const z = G.undead.calm ? null : G.crowd.near(n.p, 24, m => m.zombie && m.hp > 0 && !m.hidden && !m.gone && !m.room && !m.wk); if (z) { this.draw(n, z); return; }
    const f = G.crowd.near(n.p, 13, m => m !== n && !m.cop && !m.zombie && !m.t.cr && m.hp > 0 && m.state === 'fight' && m.target && !m.target.zombie && !m.target.t?.cr && !(m.calmed > this.t)); if (f) this.tase(n, f);
  }
  draw(n, z) { const G = this.G; n.mate && (n.mate = null); G.guns.arm(n, 'pistol'); n.gun.cool = .35; n.sharp = 0; n.foe = z; n.side = m => m.zombie && !m.hidden && !m.room; n.back2 = 'walk'; n.state = 'shoot'; n.time = 60; n.cj = { k: 'gun' }; if (n.d < 40) G.audio?.voice(n, 'grunt'); return true; }
  tase(n, f) { const G = this.G; G.guns.arm(n, 'taser'); n.gun.cool = .4; n.foe = f; n.side = null; n.back2 = 'walk'; n.state = 'shoot'; n.time = 30; n.cj = { k: 'taser', T: 12 }; return true; }
  holster(n) { if (n.gun) this.G.guns.disarm(n); n.cj = null; n.foe = null; n.side = null; n.cq = 1; if (n.state === 'shoot') { n.state = 'walk'; n.path = null; } }
  /** officers who are here, or new ones */
  some(T, k = 1) { const G = this.G, L = G.crowd.list.filter(n => isCop(n) && this.free(n) && dist(n.p, G.player.p) < 45); if (L.length < k) L.push(...(T.create({ spec: { k: 'person', f: { wear: 'police' } }, n: k - L.length, num: 1, adj: {} }, ' ') || [])); for (const n of L) { n.cop = true; n.keep = true; } return L; }
}
const G_t = G => G.undead.t;
const X = s => new RegExp('^(?:' + s + ')$'), COP = '(?:the |that |this |all the |all |some |a |an |my |more )*(?:cops?|police(?: ?(?:officers?|men|man|woman|women))?|officers?)';
export const POLICE = [
  [X(`(?:make |have |tell |let |get )?${COP} (?:to )?(?:shoot|kill|fight|attack|clear|take out|handle|deal with|go after|hunt)(?: down)? (?:at )?(?:the |all the |all |those |these |every )*(?:zombies?|walkers?|dead|undead|infected)`), function (m, s, G) { const K = G.police; K.on = true; const L = K.some(this, 3), Z = G.crowd.list.filter(n => n.zombie && n.hp > 0); if (!Z.length) this.last = this.create({ spec: { k: 'person', f: { act: 'zombie' } }, n: 6, num: 1, adj: {} }, ' far away') || []; const A = G.crowd.list.filter(n => n.zombie && n.hp > 0 && !n.room); for (const n of L) if (!n.cj && A.length) K.draw(n, A.sort((a, b_) => dist(a.p, n.p) - dist(b_.p, n.p))[0]); this.last = L; return L.length > 0; }],
  [X(`(?:make |have |tell |let )?${COP} (?:to )?(?:stop|do not|don't|dont|hold|cease)(?: (?:your|their))?(?: (?:shooting|shoot|fire|fighting|firing))?(?: (?:the |at the )?(?:zombies?|people|fire))?|hold your fire officers?`), function (m, s, G) { G.police.on = false; for (const n of G.crowd.list) if (n.cj) G.police.holster(n); return true; }],
  [X(`(?:make |have |tell |let )?${COP} (?:can |may |to )?(?:shoot again|fire again|protect (?:me|us|people|everyone|everybody|the city|the street)|do (?:their|your) jobs?|go back to work|help(?: me| us)?)`), function (m, s, G) { const K = G.police; K.on = true; const L = K.some(this, 2); if (/me|us|help/.test(s)) for (const n of L.slice(0, 4)) if (!n.cj) G.crowd.order(n, 'follow'); this.last = L; return true; }],
  [X(`(?:(?:make |have |tell |let |get )?${COP} (?:to )?)?(?:tase|taze|tazer|taser|use (?:the |a )?taser on) (.+?)(?: with (?:a |the )?tas?zer)?`), function (m, s, G) { if (/^me$/.test(m[1])) { const n = G.police.some(this, 1)[0]; if (!n) return false; G.police.tase(n, G.player); return true; } const F = who(this, m[1], 0).filter(n => n.t && n.hp > 0 && !isCop(n)).slice(0, 8); if (!F.length) return false; const L = G.police.some(this, Math.min(3, F.length)); F.forEach((f, i) => { const n = L[i % L.length]; if (!n) return; if (!n.cj) G.police.tase(n, f); else G.fx.task(4 * Math.floor(i / L.length), null, () => { if (!n.gone && !n.cj && f.hp > 0) G.police.tase(n, f); }); }); return L.length > 0; }],
  [X('(?:start |make |give me |send |call |spawn |put |have |i want )?(?:a |an |some |the |more |on )*(?:police|cops?) (?:patrol|officers? on (?:the )?patrol|on (?:the )?(?:streets?|patrol)|everywhere)(?: here| on (?:the |every )?(?:streets?|block|corner))?'), function (m, s, G) { const n = /everywhere|every/.test(s) ? 10 : 4, L = this.create({ spec: { k: 'person', f: { wear: 'police' } }, n, num: 1, adj: {} }, ' around me') || []; L.forEach(e => { e.state = 'walk'; e.path = null; e.keep = true; }); this.last = L; G.police.on = true; return L.length > 0; }],
];
