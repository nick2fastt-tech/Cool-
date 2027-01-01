// The avatar editor: a grey studio where you pick what you wear, how tall you are, your skin color and your name.
import { THREE, clamp, damp } from './util.js';
import { U } from './mat.js';
import { LITE, jobs } from './lite.js';
import { wearOf } from './humans.js';
import { DYE, HALF, pic } from './cloth.js';
const $ = s => document.querySelector(s), pick = a => a[Math.random() * a.length | 0], N = THREE, UP = 600;
/** [garment, what it is called, kind: t top, b pants, s shoes]. a shirt never brings its own pants */
const TOPS = [['boxy', 'T-shirt', 't'], ['tee', 'Slim tee', 't'], ['hoodie', 'Hoodie', 't'], ['sweater', 'Sweater', 't'], ['polo', 'Polo', 't'], ['jersey', 'Jersey', 't'], ['tuck', 'Dress shirt', 't'], ['stripesT', 'Striped shirt', 't'], ['denimT', 'Denim shirt', 't'], ['jacketT', 'Jacket', 't'], ['suitT', 'Suit jacket', 't'], ['tuxedoT', 'Tux jacket', 't']], ONE = [...HALF, 'overalls'];
const PANTS = [['baggy', 'Baggy jeans', 'b'], ['jeans', 'Jeans', 'b'], ['joggers', 'Joggers', 'b'], ['slacks', 'Slacks', 'b'], ['kneeshorts', 'Shorts', 'b']];
const SHOES = [['asics', 'ASICS', 's'], ['court', 'Zoops', 's'], ['wobl', 'Wobls', 's'], ['blorp', 'Blorps', 's'], ['bonk', 'Bonks', 's'], ['sneakers', 'Sneakers', 's'], ['runners', 'Runners', 's'], ['hightops', 'High tops', 's'], ['dress', 'Dress shoes', 's']];
const COLS = [['#ffffff', 'white'], ['#a9adb3', 'gray'], ['#5b6068', 'dark gray'], ['#232326', 'black'], ['#22304c', 'navy'], ['#1f4e8c', 'blue'], ['#7fb9e6', 'sky blue'], ['#1f8a86', 'teal'], ['#2f7a4a', 'green'], ['#6c7240', 'olive'], ['#f0c93a', 'yellow'], ['#e07a24', 'orange'], ['#b3262b', 'red'], ['#6d2230', 'burgundy'], ['#e58fb0', 'pink'], ['#6d3f9a', 'purple'], ['#7a5638', 'brown'], ['#d9c7a4', 'tan']];
/** from light to dark: where it is on the scale, and how the button looks */
const SKIN = [[0, '#f0c9ae'], [.12, '#e6b896'], [.25, '#d6a17c'], [.38, '#c08a66'], [.5, '#a5704e'], [.62, '#8a5a3e'], [.74, '#704833'], [.87, '#593828'], [1, '#452b1f']];
const LO = 1.47, HI = 2.13, INCH = .0254;
const ICON = {
  t: '<path d="M8 3.500 3 6.500l2 4.500 2-.8V20.500h10V10.200l2 .8 2-4.500-5-3c-.8 1.500-2.200 2.300-4 2.300S8.800 5 8 3.500Z"/>', b: '<path d="M7 3.500h10l1.500 17h-5L12 9.500l-1.500 11h-5L7 3.500ZM6.800 7h10.400"/>',
  s: '<path d="M3.500 8.500v8.300c0 .9.600 1.700 1.500 1.700h14.500c.8 0 1.500-.7 1.500-1.500 0-2.400-1.800-3.400-4-4l-3-1-3.500-4.500-2.500 2c-1.500.8-3 .3-4.500-1ZM3.500 15.500H21M11.500 11.500l1.700-1.200M13.400 13l1.500-1.300"/>',
  h: '<path d="M12 3.500v17M8 7.500l4-4 4 4M8 16.500l4 4 4-4"/>', c: '<path d="M12 3.500c3.500 4.200 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.800 5.500-10Z"/>'
}, LABEL = { t: 'Shirt', b: 'Pants', s: 'Shoes', h: 'Height', c: 'Skin color' };
const CSS = `
#av{position:fixed;inset:0;z-index:4;display:none;font-family:"Avenir Next","Segoe UI",Roboto,system-ui,sans-serif;color:#eef5ff;touch-action:none;cursor:grab}
#av.on{display:block}#av:active{cursor:grabbing}
.studio #hud .pad,.studio #stick,.studio #dot,.studio #scope,.studio #pad{display:none!important}
#avp{position:absolute;cursor:default;top:max(12px,env(safe-area-inset-top));bottom:max(12px,env(safe-area-inset-bottom));right:max(12px,env(safe-area-inset-right));width:clamp(296px,42vw,420px);display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:22px;background:#0b1533f0;box-shadow:0 10px 34px #0006}
#avp button{font-family:inherit;font-weight:600;font-size:15px;line-height:1.15;color:inherit;cursor:pointer;touch-action:manipulation;border:0;margin:0}
.avh{display:flex;gap:8px;flex:none}
#avn{flex:1;min-width:0;height:44px;border-radius:13px;border:2px solid #2c3f7d;background:#050c22;color:#fff;font-family:inherit;font-weight:600;font-size:17px;padding:0 13px;outline:none;user-select:text;-webkit-user-select:text}
#avn:focus{border-color:#87ceeb}#avn::placeholder{color:#8ea0cf}
#avx{flex:none;width:58px;height:44px;border-radius:13px;background:#87ceeb;color:#0a1430!important}
#avp svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;display:block;margin:auto}
.avt{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;flex:none}
.avt button{height:44px;border-radius:13px;background:#1a2a5c;padding:0}
.avt button[aria-selected=true]{background:#87ceeb;color:#0a1430!important}
#avb{flex:1;min-height:0;overflow-y:auto;touch-action:pan-y;overscroll-behavior:contain;scrollbar-width:none;display:flex;flex-direction:column;gap:12px}
#avb::-webkit-scrollbar{display:none}
.avc{display:grid;grid-template-columns:repeat(auto-fill,minmax(94px,1fr));gap:7px}
#avp .avc button{font-size:14px}.avc button{min-height:42px;padding:6px 4px;border-radius:12px;background:#1a2a5c;outline:2.5px solid #0000;outline-offset:-2.5px;text-align:center}
.avc button[aria-pressed=true]{outline-color:#87ceeb;background:#24407e}
#avq{flex:none;display:grid;grid-auto-flow:column;grid-template-rows:38px 38px;grid-auto-columns:38px;gap:8px;padding:5px;margin:0 -5px -3px;overflow-x:auto;touch-action:pan-x;overscroll-behavior:contain;scrollbar-width:none}#avq::-webkit-scrollbar{display:none}#avq:empty{display:none}
.avk{display:grid;gap:10px;padding:5px}
.avk>*,#avq>*{position:relative;aspect-ratio:1;min-height:0;border-radius:50%;padding:0;box-shadow:inset 0 0 0 1.5px #ffffff3d;overflow:hidden}
.avk [aria-pressed=true],#avq [aria-pressed=true]{box-shadow:0 0 0 2px #0b1533,0 0 0 4.5px #87ceeb}
#avq label{display:block;background:conic-gradient(#f33,#fc3,#3c5,#3cf,#55f,#e4c,#f33);cursor:pointer}#avq input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.avs .avk{grid-template-columns:repeat(auto-fill,minmax(54px,1fr))}
.avv{font-weight:700;font-size:44px;line-height:1;text-align:center;padding-top:14px;font-variant-numeric:tabular-nums}
.avr{display:flex;align-items:center;gap:10px;padding:0 4px}.avr button{flex:none;width:46px;height:46px;border-radius:50%;background:#1a2a5c;font-size:24px!important}
#avr{flex:1;min-width:0;height:46px;margin:0;appearance:none;-webkit-appearance:none;background:none;touch-action:none;cursor:pointer}
#avr::-webkit-slider-runnable-track{height:8px;border-radius:4px;background:#2c3f7d}#avr::-moz-range-track{height:8px;border-radius:4px;background:#2c3f7d}
#avr::-webkit-slider-thumb{-webkit-appearance:none;width:30px;height:30px;margin-top:-11px;border-radius:50%;background:#87ceeb}#avr::-moz-range-thumb{width:30px;height:30px;border:0;border-radius:50%;background:#87ceeb}
#avp button:focus-visible,#avr:focus-visible,#avq label:focus-within{outline:2.5px solid #fff;outline-offset:2px}
#avw{--g:calc(clamp(296px,42vw,420px) + 12px + max(12px,env(safe-area-inset-right)));position:absolute;right:var(--g);top:calc(max(10px,env(safe-area-inset-top)) + 56px);width:clamp(132px,18vw,250px);pointer-events:none;opacity:0;transform:scale(.92);transform-origin:80% 0;transition:opacity .2s,transform .2s cubic-bezier(.2,1.5,.4,1)}
#avw.on{opacity:1;transform:none}#avw span{display:block;padding:10px 13px;border-radius:15px;background:#0b1533f0;font-size:clamp(14px,1.9vw,18px);font-weight:600;line-height:1.32}
#avw:before{content:"";position:absolute;top:-7px;right:clamp(16px,calc(50vw - var(--g) - 9px),calc(100% - 34px));width:18px;height:18px;border-radius:4px;background:#0b1533f0;transform:rotate(45deg) scale(.8)}
@media (max-aspect-ratio:1/1){#avp{left:max(10px,env(safe-area-inset-left));right:max(10px,env(safe-area-inset-right));width:auto;top:54%}#avw{right:max(10px,env(safe-area-inset-right));left:auto;width:min(40vw,210px)}#avw:before{right:calc(100% - 34px)}}
`;
const feet = m => { const i = Math.round(m / INCH); return `${i / 12 | 0}'${i % 12}"`; };
const hsl = c => new N.Color(c || '#ffffff').getHSL({ h: 0, s: 0, l: 0 }, N.SRGBColorSpace);
/** the real color of cloth that is not white to begin with */
const OWN = { baggy: '#2a2a2c', jeans: '#39464c', hoodie: '#656565', sweater: '#5b5b5b', joggers: '#7a7a7a', sneakers: '#67605e', runners: '#323232', blorp: '#a86e3c', stripes: '#3a3b46', denim: '#4a5a78', jacket: '#1e2326', suit: '#203047', tuxedo: '#e4e5e8', overalls: '#435775', asics: '#242425', dress: '#1c1c1c' };
for (const n of HALF) OWN[n + 'T'] = OWN[n];
const seen = (n, c, d) => OWN[n] && !d && /^#fff/i.test(c || '#fff') ? OWN[n] : c || '#ffffff';
/** what T10 thinks about it. only ever about the clothes */
export function rate(t, night) {
  const w = wearOf(t), F = w.find(q => ONE.includes(q.n)), T0 = F || w.find(q => !PANTS.some(x => x[0] === q.n)) || w[0], T = { ...T0, n: pic(T0.n) }, B = F || w.find(q => PANTS.some(x => x[0] === q.n)) || w[1] || w[0], s = t.shoes, c = [seen(T.n, T.c, T.d), seen(B.n, B.c, B.d), seen(s, t.shoeCol, t.shoeD)].map(hsl);
  const calm = q => q.s < .22 || q.l < .17 || q.l > .9, dark = q => q.l < .24, light = q => q.l > .78 && q.s < .5, near = (a, b) => { if (calm(a) && calm(b)) return Math.abs(a.l - b.l) < .2; if (calm(a) !== calm(b)) return false; const d = Math.abs(a.h - b.h); return Math.min(d, 1 - d) < .06; }, loud = c.filter(q => !calm(q)), A = [], put = (k, n, ...l) => A.push([k, n, l]);
  const sneak = s && s !== 'dress', cool = /^(asics|court|wobl|blorp|bonk|hightops)$/.test(s), nm = (SHOES.find(x => x[0] === s) || [])[1], hot = B.n === 'kneeshorts', cozy = /^(hoodie|sweater)$/.test(T.n) && B.n === 'joggers', fancy = /^(suit|tuxedo)$/.test(T.n) && (F || B.n === 'slacks'), mo = new Date().getMonth();
  if (!s) put(4, 7, 'No shoes? Bold choice. The rest is clean.', 'Nice fit. Now go find some shoes.');
  if (fancy && !sneak) put(9, 10, 'Okay, you look like a million dollars.', 'Sharp from head to toe. Red carpet ready.', 'That is a clean ' + (T.n === 'suit' ? 'suit' : 'tuxedo') + '. Somebody call a limo.'); if (fancy && sneak) put(9, 9, 'A ' + (T.n === 'suit' ? 'suit' : 'tuxedo') + ' with sneakers. Bold, and it works.', 'Fancy on top, fast on the bottom. I like it.');
  if (!fancy && s === 'dress') put(5, 8, 'Dress shoes with that? You make it look easy.', 'Those shoes dress up the whole fit.');
  if (c.every(dark)) put(7, 10, 'All black. Clean. That never misses.', 'All black everything. Smooth.', 'Black on black on black. Too cool.'); else if (c.every(light)) put(7, 9, 'All white. Fresh. Do not go near any mud.', 'White from head to toe. That is crisp.');
  else if (loud.length === 3 && near(c[0], c[1]) && near(c[1], c[2])) put(8, 10, 'One color from head to toe. That is a whole look.', 'Everything matches. You planned this, I can tell.');
  if (s && near(c[0], c[2]) && !near(c[0], c[1])) put(6, 10, 'The shoes match the shirt. That is how you do it.', `Your ${nm ? nm : 'shoes'} match your top. Perfect.`);
  if (loud.length === 1) put(5, 9, 'One bright color and the rest stays calm. You know what you are doing.', c[2] === loud[0] ? 'Those shoes pop. Great pick.' : c[0] === loud[0] ? 'That color looks great on you.' : 'The pants do all the talking. I like that.'); if (loud.length === 3 && !near(c[0], c[1]) && !near(c[1], c[2])) put(8, 8, 'That is loud. Nobody is going to miss you, and I love the confidence.', 'Every color at the party. You are pulling it off.');
  if (loud.length === 2 && !near(loud[0], loud[1])) put(5, 8, 'Two strong colors. Brave, and it works on you.', 'Those colors should fight, but you make them get along.');
  if (light(c[0]) && dark(c[1])) put(5, 9, 'White on top, dark on the bottom. Classic.', 'You cannot go wrong with that. Clean.'); if (T.n === 'boxy' && B.n === 'baggy') put(6, 10, 'Big tee, baggy jeans. That fit is fire.', 'Loose and easy. That is the style right there.'); if (cozy) put(7, 9, 'That looks so comfortable. And you still look good.', 'Cozy and fresh at the same time.');
  if (T.n === 'hoodie' && !cozy) put(4, 9, 'A good hoodie fixes everything. Looking good.'); if (T.n === 'jersey') put(5, 9, hot ? 'You look ready to win a game.' : 'Nice jersey. Who are we playing?'); if (T.n === 'overalls') put(6, 8, 'Overalls! You look ready to build a whole world.'); if (T.n === 'jacket') put(5, 9, 'That jacket is tough. Great pick.'); if (T.n === 'polo' || T.n === 'tuck') put(4, 9, 'Neat and smart. I would hire you.'); if (/^(suit|tuxedo)$/.test(T.n) && !fancy) put(6, 9, B.n === 'kneeshorts' ? 'Business on top, vacation on the bottom. I love it.' : 'A suit jacket with ' + (/jeans|baggy/.test(B.n) ? 'jeans' : 'joggers') + '. Smart and easy at the same time.'); if (T.n === 'denim' || T.n === 'stripes') put(4, 9, 'Nice shirt. That has character.');
  if (hot && (mo < 2 || mo > 10)) put(6, 8, 'Shorts in the winter? Tough. I respect it.'); if (cool) put(3, 9, `And those ${nm}? Fresh.`, `Nice ${nm}. Great shoes for that.`);
  put(1, 9, 'You look good.', 'That suits you.', 'Nice. Really nice.', night ? 'That looks great, even at night.' : 'That looks great in the daylight.');
  A.sort((a, b) => b[0] - a[0]); const L = A.slice(0, 3), n = L[0][1]; return { n, l: L.flatMap(x => x[2].map(q => [q, x[1]])) };
}
export class Avatar {
  constructor(G) { this.G = G; this.on = false; this.tab = 't'; this.yaw = .35; this.spin = 0; this.zoom = 1; this.hid = []; this.said = ''; this.ptr = new Map(); }
  /** the buttons are only made when somebody wants to see them */
  make() {
    const G = this.G, st = document.createElement('style'); st.textContent = CSS; document.head.append(st); const el = this.el = document.createElement('div'); el.id = 'av';
    el.innerHTML = `<div id="avw" aria-live="polite"><span></span></div><div id="avp"><div class="avh"><input id="avn" type="text" aria-label="Name" placeholder="Name" maxlength="16" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"><button id="avx" type="button" aria-label="Done"><svg viewBox="0 0 24 24"><path d="M5 12.500 10 17.500 19.500 7" stroke-width="2.800"/></svg></button></div><div class="avt" role="tablist">${Object.keys(ICON).map(k => `<button type="button" role="tab" data-t="${k}" aria-label="${LABEL[k]}"><svg viewBox="0 0 24 24">${ICON[k]}</svg></button>`).join('')}</div><div id="avb"></div><div id="avq"></div></div>`; document.body.append(el);
    this.body = el.querySelector('#avb'); this.cq = el.querySelector('#avq'); this.word = el.querySelector('#avw'); const nm = this.nm = el.querySelector('#avn'), P = el.querySelector('#avp');
    el.querySelector('#avx').addEventListener('click', () => this.close()); for (const b of el.querySelectorAll('.avt button')) b.addEventListener('click', () => { this.tab = b.dataset.t; this.draw(); });
    for (const k of ['keydown', 'keyup', 'keypress']) nm.addEventListener(k, e => { e.stopPropagation(); if (k === 'keydown' && (e.key === 'Enter' || e.key === 'Escape')) nm.blur(); }); nm.addEventListener('input', () => this.name(nm.value)); nm.addEventListener('change', () => { const n = this.name(nm.value); nm.value = n; this.hi = n || this.hi; });
    for (const k of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchstart', 'mousedown']) P.addEventListener(k, e => e.stopPropagation(), { passive: true }); addEventListener('keydown', e => { if (this.on && e.key === 'Escape' && !G.ui.open) this.close(); });
    el.addEventListener('pointerdown', e => { e.stopPropagation(); G.audio.start(); nm.blur(); this.ptr.set(e.pointerId, [e.clientX, e.clientY]); try { el.setPointerCapture(e.pointerId); } catch { } this.pd = 0; }); for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, e => { this.ptr.delete(e.pointerId); this.pd = 0; });
    el.addEventListener('pointermove', e => { const q = this.ptr.get(e.pointerId); if (!q) return; const dx = e.clientX - q[0]; q[0] = e.clientX; q[1] = e.clientY; if (this.ptr.size === 2) { const [a, b] = [...this.ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (this.pd) this.near(d / this.pd); this.pd = d; return; } this.yaw += dx * .011; this.spin = dx * .011; }); el.addEventListener('wheel', e => { e.stopPropagation(); this.near(Math.exp(-Math.sign(e.deltaY) * .1)); }, { passive: true });
  }
  near(k) { this.zoom = clamp(this.zoom * k, 1, 2.1); }
  // ------------------------------------------------------------------ in and out
  open() {
    const G = this.G, P = G.player; if (this.on || this.going) return true; if (G.xr) return false; this.going = true; const D = $('#dim'); D.classList.add('on'); if (!this.el) this.make();
    setTimeout(() => { this.going = false; try { this.start(); } catch (e) { console.error(e); this.stop(); } setTimeout(() => D.classList.remove('on'), 120); }, 470); return true;
  }
  start() {
    const G = this.G, P = G.player; if (P.dead || P.rag) { P.revive(); } P.mend(); P.body.setBlood(0); G.ui.type(false); G.ui.keys = {}; P.move.x = P.move.y = 0; P.move.up = P.move.down = false; G.hands.press?.(false); document.activeElement?.blur?.(); this.look0 = P.look && Object.keys(P.look).length ? P.look : null;
    this.on = true; this.unit = P.t.height / P.body.k; this.yaw = .35; this.spin = 0; this.zoom = 1; this.hi = G.power.name || ''; this.nm.value = this.hi; this.keep = {}; for (const k of ['uShw', 'uLn', 'uFogDen', 'uNight', 'uWet', 'uSnow', 'uSunK']) if (U[k]) this.keep[k] = U[k].value; for (const k of ['uSunDir', 'uSunCol', 'uAm0', 'uAmX', 'uAmY', 'uAmZ', 'uGrd', 'uTint']) if (U[k]) this.keep[k] = U[k].value.clone(); const r = G.renderer; this.exp = r.toneMappingExposure; this.env = G.scene.environment; this.envI = G.scene.environmentIntensity; const c = G.camera; this.cam = [c.fov, c.near, c.position.clone(), c.quaternion.clone()];
    const b = P.body, s = this.was = { hold: b.hold, vis: b.root.visible, lod: b.lod }; b.hold = null; b.overlay(null); b.gaze = null; b.play('stand', 0); this.things = b.body.children.filter(o => o.visible && !b.meshes.includes(o) && !o.isBone && !o.isSkinnedMesh && (o === s.hold?.obj || o.userData.held)); for (const o of this.things) o.visible = false; if (s.hold?.obj && s.hold.obj.visible) { this.things.push(s.hold.obj); s.hold.obj.visible = false; }
    this.build(); document.body.classList.add('studio'); this.el.classList.add('on'); this.tab = 't'; this.draw(); this.sig = this.sign(); this.was0 = this.sig; G.audio.hush?.(true); this.tell(pick(['What are we changing?', 'Try anything on. Tell me when you like it.'])); this.frame(.016);
  }
  close(quiet) {
    if (!this.on || this.going) return true; this.going = true; clearTimeout(this.wd); const D = $('#dim'), out = () => { D.classList.add('on'); setTimeout(() => { this.going = false; this.stop(); setTimeout(() => D.classList.remove('on'), 90); }, 620); };
    /* you agreed with the outfit: now T10 says what it thinks. nothing changed: nothing to say */ if (!quiet && this.sign() !== this.was0) { this.judge(true); setTimeout(out, 1500); } else out(); return true;
  }
  stop() {
    const G = this.G, P = G.player, b = P.body; if (!this.on) return; this.on = false; clearTimeout(this.dt); if (this.due) { this.due = 0; P.redress(); } for (const o of this.hid) o.visible = true; this.hid.length = 0; for (const o of this.things || []) o.visible = true; this.set.removeFromParent(); for (const k in this.keep) { const v = this.keep[k]; if (typeof v === 'object') U[k].value.copy(v); else U[k].value = v; } const c = G.camera, q = this.cam; c.clearViewOffset(); c.fov = q[0]; c.near = q[1]; c.position.copy(q[2]); c.quaternion.copy(q[3]); c.updateProjectionMatrix(); G.renderer.toneMappingExposure = this.exp; G.scene.environment = this.env; G.scene.environmentIntensity = this.envI;
    if (this.was.hold && !b.hold) b.hold = this.was.hold; b.root.visible = this.was.vis; b.root.scale.setScalar(P.scale); b.root.position.copy(P.p); b.root.rotation.set(0, P.face, 0); this.el.classList.remove('on'); document.body.classList.remove('studio'); this.word.classList.remove('on'); P.head = null; P.cd = undefined; G.items.dirty = true; G.audio.hush?.(false); G.save?.now?.(true); if (G.shade) G.shade.dirty = true;
  }
  // ------------------------------------------------------------------ the grey room
  build() {
    if (this.set) { this.G.scene.add(this.set); return; } const g = this.set = new N.Group(), hi = LITE.on ? 0 : 1, M = (f, o) => new N.ShaderMaterial({ depthWrite: false, toneMapped: false, ...o, fragmentShader: f });
    const B = new N.Mesh(new N.PlaneGeometry(2, 2), M(`varying vec2 v; uniform vec2 m; void main(){ vec2 p=(v-m)*vec2(1.,.8); float d=length(p),f=smoothstep(.55,0.,v.y); vec3 c=mix(vec3(.79),vec3(.50),smoothstep(.0,1.15,d)); c*=1.-.10*f*(1.-f)*4.*.4; float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); c+=(n-.5)/200.; ${hi ? 'c=pow(c,vec3(2.2))*1.25;' : ''} gl_FragColor=vec4(c,1.); }`, { depthTest: false, uniforms: { m: this.mid = { value: new N.Vector2(.5, .55) } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,1.,1.); }' })); B.frustumCulled = false; B.renderOrder = -1000;
    const S = this.sh = new N.Mesh(new N.PlaneGeometry(2.6, 2.6), M('varying vec2 v; void main(){ vec2 p=(v-.5)*2.6; float a=exp(-dot(p,p)*3.4)*.34+exp(-dot(p*vec2(1.,1.5),p*vec2(1.,1.5))*15.)*.34; gl_FragColor=vec4(0.,0.,0.,a*smoothstep(1.3,.9,length(p))); }', { transparent: true, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }' })); S.rotation.x = -Math.PI / 2; S.renderOrder = -999; g.add(B, S); this.G.scene.add(g);
    if (hi) { const q = new N.Scene(), box = (x, y, z, w, h, k) => { const m = new N.Mesh(new N.PlaneGeometry(w, h), new N.MeshBasicMaterial({ color: new N.Color(k, k, k), side: N.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); q.add(m); }; q.background = new N.Color(.42, .42, .44); box(0, 6, 0, 9, 9, 2.6); box(-6, 2, 4, 4, 6, 3); box(6, 1, 5, 4, 6, 1.4); box(0, -4, 0, 20, 20, .3); this.pic = this.G.sky.pm.fromScene(q, .04, .1, 60).texture; }
  }
  frame(dt) {
    const G = this.G, P = G.player, b = P.body, s = G.scene, c = G.camera, r = G.renderer, w = innerWidth, h = innerHeight; G.time += dt; U.uTime.value = G.time; for (const o of s.children) if (o.visible && o !== b.root && o !== this.set && !o.isLight && !o.isCamera) { o.visible = false; this.hid.push(o); }
    if (!this.ptr.size) { this.yaw += this.spin * Math.min(1, dt * 60); this.spin *= Math.exp(-dt * 5); } const H = P.t.height, k = H / (b.k * this.unit); if (b.root.parent !== s) s.add(b.root);
    b.root.visible = true; b.setLod(0); b.root.position.set(0, UP, 0); b.root.rotation.set(0, this.yaw, 0); b.root.scale.setScalar(k); b.root.hx = b.root.hz = 0; b.play('stand', .3); b.update(dt); this.set.position.set(0, UP + .004, 0);
    // you stand in the middle of the room the buttons leave free
    const tall = w < h, pw = tall ? 0 : Math.min(420, Math.max(296, w * .42)) + 24, ph = tall ? h * .46 : 0, fw = w - pw, fh = h - ph, fov = 24, full = 2.34, z0 = full / 2 / Math.tan(fov * Math.PI / 360) * (h / fh), zw = 1.25 / 2 / Math.tan(fov * Math.PI / 360) * (h / fw), Z = Math.max(z0, zw); this.zz = damp(this.zz ?? this.zoom, this.zoom, 9, dt); const zk = (this.zz - 1) / 1.1, ty = UP + (1 - zk) * 1.02 + zk * (H * .80); c.fov = fov; c.near = .1; c.position.set(0, ty + .12 * (1 - zk), Z / this.zz); c.lookAt(0, ty, 0); const sx = tall ? w * .1 : Math.min(fw * .1, 60); c.setViewOffset(w, h, pw / 2 + sx, ph / 2, w, h); this.mid.value.set((fw / 2 - sx) / w, 1 - fh / 2 / h + .04);
    const L = G.sky.sun, D = U.uSunDir.value.set(-.42, .62, .66).normalize(); U.uFogDen.value = 0; U.uNight.value = 0; U.uWet.value = 0; U.uSnow.value = 0; if (U.uLn) U.uLn.value = 0; U.uTint?.value.set?.(1, 1, 1); r.toneMappingExposure = 1;
    if (LITE.on) { U.uShw.value = 0; U.uSunK.value = 1; U.uSunCol.value.setRGB(1.55, 1.52, 1.48); U.uAm0.value.set(.40, .405, .42); U.uAmX.value.set(.03, .035, .05); U.uAmY.value.set(.16, .165, .17); U.uAmZ.value.set(.08, .08, .085); U.uGrd.value.setRGB?.(.3, .3, .3) ?? U.uGrd.value.set(.3, .3, .3); U.uVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); } else { L.color.setRGB(1, .97, .93); L.intensity = 2.5; L.target.position.set(0, UP + 1, 0); L.position.set(0, UP + 1, 0).addScaledVector(D, 200); L.target.updateMatrixWorld(); s.environment = this.pic; s.environmentIntensity = .95; }
    jobs.run(8); if (G.H.folks) G.H.folks.send(); this.watch(dt); G.audio.update?.(dt); r.info.reset(); G.draw(s, c, 0, true);
  }
  // ------------------------------------------------------------------ what you change
  sign() { const t = this.G.player.t; return JSON.stringify([wearOf(t).map(w => [w.n, w.c, w.fx, w.d]), t.shoes, t.shoeCol, t.shoeD, +t.height.toFixed(3), t.tone, this.G.power.name || '']); }
  /** also sees what you change by talking to T10 */
  watch(dt) { this.wt = (this.wt || 0) - dt; if (this.wt > 0) return; this.wt = .25; const s = this.sign(); if (s === this.sig) return; this.sig = s; if (document.activeElement !== this.nm) this.nm.value = this.G.power.name || ''; this.draw(true); this.G.save?.soon(); }
  /** only when you agree with the outfit, or ask for it */
  judge(end) { const r = rate(this.G.player.t, this.G.night > .5), L = r.l.filter(x => !(this.old ||= []).includes(x[0])), q = (L.length ? L : r.l)[0], all = (L.length ? L : r.l).filter(x => x[1] === q[1]), l = pick(all.slice(0, 3)); this.old = [l[0], ...this.old].slice(0, 9); const S = ['', '', '', '', '', '', '', 'Seven out of ten.', 'Eight out of ten.', 'Nine out of ten.', 'Ten out of ten.'][l[1]]; const n = end && this.G.power.name; this.tell((n ? n + '. ' : '') + l[0] + (S && (end || Math.random() < .6) ? ' ' + S : '')); return true; }
  tell(t) { const G = this.G; try { G.say(t); } catch { } if (!this.word) return; this.word.firstChild.textContent = t; this.word.classList.add('on'); clearTimeout(this.wd); this.wd = setTimeout(() => this.word.classList.remove('on'), 2400 + t.length * 55); }
  name(v) { const n = String(v || '').replace(/[^\p{L}\p{N} .'_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16); this.G.power.name = n || undefined; this.G.save?.soon(); return n; }
  plain() { const P = this.G.player; if (this.look0 && P.look) { this.G.edit.look(P, null); this.look0 = null; } }
  dress(o, soon) { const G = this.G, P = G.player; this.plain(); if (o) G.t10.clothe(P.t, o); clearTimeout(this.dt); if (soon) { this.due = 1; this.dt = setTimeout(() => { this.due = 0; P.redress(); }, soon); } else { this.due = 0; P.redress(); } this.wt = 0; }
  get cur() { const t = this.G.player.t, w = wearOf(t), full = w.find(q => ONE.includes(q.n)); return { full, t: full || w.find(q => TOPS.some(x => x[0] === q.n)) || w.find(q => !PANTS.some(x => x[0] === q.n)), b: full ? null : w.find(q => PANTS.some(x => x[0] === q.n)) || w[w.length - 1], s: { n: t.shoes, c: t.shoeCol } }; }
  wear(k, n, c, soon) { const q = { n, f: n, c: c || undefined }; this.dress({ [k]: q }, soon); }
  /** white has to be told apart from the color the cloth has by itself */
  hue(n, c) { return DYE[n] && /^#fff(fff)?$/i.test(c) ? '#fefefe' : c; }
  tall(m, done) { const P = this.G.player, t = P.t; t.height = clamp(Math.round(m / INCH) * INCH, LO, HI); if (done) P.redress(); }
  /** the part under the tabs */
  draw(again) {
    const k = this.tab, B = this.body, C = this.cur, t = this.G.player.t, top = again ? B.scrollTop : 0; for (const b of this.el.querySelectorAll('.avt button')) b.setAttribute('aria-selected', b.dataset.t === k); if (again && document.activeElement?.type === 'color') return; if (again && k === 'h' && this.sl) { this.sl.value = Math.round(t.height / INCH); this.hv.textContent = feet(t.height); return; } const qx = again ? this.cq.scrollLeft : 0; B.replaceChildren(); this.cq.replaceChildren(); this.sl = null; const add = (c, p = B) => { const d = document.createElement('div'); d.className = c; p.append(d); return d; }, btn = (p, txt, on, f, label) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; if (on !== null) b.setAttribute('aria-pressed', !!on); if (label) b.setAttribute('aria-label', label); b.addEventListener('click', f); p.append(b); return b; };
    if (k === 'h') {
      this.hv = add('avv'); this.hv.textContent = feet(t.height); const r = add('avr'), go = i => { this.tall(clamp(Math.round(t.height / INCH) + i, 58, 84) * INCH, true); this.sl.value = Math.round(t.height / INCH); this.hv.textContent = feet(t.height); this.wt = 0; }; btn(r, '−', null, () => go(-1), 'Shorter'); const s = this.sl = document.createElement('input'); s.type = 'range'; s.id = 'avr'; s.min = 58; s.max = 84; s.step = 1; s.value = Math.round(t.height / INCH); s.setAttribute('aria-label', 'Height'); r.append(s); btn(r, '+', null, () => go(1), 'Taller'); s.addEventListener('input', () => { this.tall(s.value * INCH); this.hv.textContent = feet(t.height); }); s.addEventListener('change', () => { this.tall(s.value * INCH, true); this.wt = 0; }); s.addEventListener('keydown', e => e.stopPropagation()); return;
    }
    if (k === 'c') { const g = add('avk', add('avs')); SKIN.forEach(([v, c], i) => { const on = Math.abs((t.tone ?? .5) - v) < .05, b = btn(g, '', on, () => { this.plain(); t.tone = v; this.G.player.redress(); this.wt = 0; this.draw(true); }, 'Skin color ' + (i + 1)); b.style.background = c; }); return; }
    const L = k === 't' ? TOPS : k === 'b' ? PANTS : SHOES, now = C[k], g = add('avc'), has = n => !!this.G.H.meta.parts[n + '_' + t.sex], own = (k === 's' ? !t.shoeD : !now?.d) && !!DYE[now?.n], is = c => !own && (now?.c || '#ffffff').toLowerCase() === this.hue(now?.n, c);
    /* a new piece keeps the color you picked. the same piece again: back to the color it has by itself */
    for (const [n, name, kind] of L) if (has(n)) btn(g, name, now?.n === n, () => { this.wear(kind, n, now?.n === n || own && DYE[n] || !now?.c ? '#ffffff' : own ? OWN[now.n] || '#ffffff' : this.hue(n, now.c === '#fefefe' ? '#ffffff' : now.c)); this.draw(true); });
    if (now?.n) { const q = this.cq, paint = (c, soon) => { const n = this.cur[k] || now; c = this.hue(n.n, c); this.plain(); if (k === 's') { t.shoeCol = c; t.shoeD = 1; } else { if (!t.wear) t.wear = wearOf(t); n.c = c; n.fx = undefined; n.d = 1; } this.dress(null, soon); }; for (const [c, name] of COLS) { const b = btn(q, '', is(c), () => { paint(c); this.draw(true); }, name); b.style.background = c; } const l = document.createElement('label'), i = document.createElement('input'); i.type = 'color'; i.value = /^#[0-9a-f]{6}$/i.test(now.c || '') ? now.c : '#ffffff'; i.setAttribute('aria-label', 'Any color'); if (!own && !COLS.some(x => is(x[0]))) l.setAttribute('aria-pressed', true); i.addEventListener('input', () => paint(i.value, 160)); i.addEventListener('change', () => { i.blur(); this.draw(true); }); l.append(i); q.append(l); q.scrollLeft = qx; } B.scrollTop = top;
  }
}
const OPEN = /^(?:(?:open|start|launch|show|load|use|enter|go (?:to|in|into)|take me to|bring me to|bring up|pull up|i want|i wanna|i need|let me|let me see|give me)(?: me)?(?: (?:to )?(?:use|open|see|go to|edit))? )?(?:the |my |an |a )?(?:avatar|character|player|skin|outfit|look) ?(?:editor|creator|maker|builder|customi[sz]er|customi[sz]ation|screen|menu|studio|shop)$|^(?:i want to |i wanna |let me |can i |i would like to )?(?:edit|customi[sz]e|change|make|design|create|redo) (?:my |the |a new )?(?:avatar|character|own look|look|looks|appearance|myself)$|^(?:edit|customi[sz]e) (?:me|my (?:clothes|outfit|fit|style))$|^avatar$/;
export const AVATAR = [
  [OPEN, function (m, s, G) { return G.avatar.open(); }],
  [/^(?:close|exit|leave|quit|done|finish|finished|i am done|im done|save|save it|ok(?:ay)?|yes|yeah|yep|perfect|agree|i agree|ready|i am ready|i am good|that is it|this is it|this one|that one|(?:yes |yeah |okay |ok )?(?:i (?:really )?(?:like|love) (?:it|this|that|this one|this outfit|this fit|this look|the outfit|my outfit|how i look)|i will (?:take|keep|wear) (?:it|this|this one)|i am (?:wearing|keeping|taking) (?:this|it|this one)|keep (?:it|this|this one))|looks good|go back|back|back to the (?:game|world)|(?:close|exit|leave|quit|save) (?:the |my )?(?:avatar|avatar editor|editor|studio|character|look|outfit))$/, function (m, s, G) { return G.avatar.on ? G.avatar.close() : false; }],
  [/^(?:how do i look|how am i looking|do i look (?:good|nice|fresh|okay|ok|fly|cool)|how is my (?:fit|outfit|drip|style|look)|how does my (?:fit|outfit|drip|style) look|(?:rate|judge|check|check out) (?:my |the )?(?:fit|outfit|drip|clothes|style|look)|what do you think (?:of|about) (?:my (?:fit|outfit|drip|clothes|style|look|shoes)|this (?:fit|outfit|look)))$/, function (m, s, G) { if (!wearOf(G.player.t)) return false; if (G.avatar.on) return G.avatar.judge(); const r = rate(G.player.t, G.night > .5), l = r.l[Math.random() * Math.min(3, r.l.length) | 0]; G.say(l[0]); return true; }],
  [/^(?:make me |i want to be |i wanna be |set my height to |change my height to |my height is |be )?(?:a (?:bit|little) |much |way )?(taller|shorter|smaller|bigger|(\d)(?: ?(?:foot|feet|ft|'))(?: ?(?:and )?(\d{1,2})(?: ?(?:inches|inch|in|"|''))?)?(?: tall)?)$/, function (m, s, G, E, V, P) { const A = G.avatar; if (!A.on) return false; const i = Math.round(P.t.height / INCH), h = m[2] ? +m[2] * 12 + +(m[3] || 0) : i + (/taller|bigger/.test(m[1]) ? 2 : -2); A.tall(clamp(h, 58, 84) * INCH, true); A.tab = 'h'; A.draw(); A.wt = 0; return true; }]
];
