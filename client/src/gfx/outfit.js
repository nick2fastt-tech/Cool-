// Paints a character's outfit into one texture atlas. Every design, wordmark and shoe here is original.
import { COLORS } from '../../../shared/look.js';
const shade = (h, k) => { const n = parseInt(h.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k))); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };
export const lum = h => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) / 255; };
let noiseTile;
function weave() { if (noiseTile) return noiseTile; const c = noiseTile = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), d = g.createImageData(64, 64); for (let i = 0; i < 4096; i++) { const x = i & 63, y = i >> 6, v = 128 + ((x + y) % 4 < 2 ? 10 : -10) + (Math.random() - .5) * 26; d.data.set([v, v, v, 255], i * 4); } g.putImageData(d, 0, 0); return c; }

export function paintAtlas(cv, size, look, skin, rects, opts = {}) {
  cv.width = cv.height = size; const g = cv.getContext('2d'), K = size / 2048; g.imageSmoothingQuality = 'high'; g.setTransform(K, 0, 0, K, 0, 0); g.fillStyle = '#777'; g.fillRect(0, 0, 2048, 2048); if (skin) g.drawImage(skin, 0, 0, 1782, 1413); if (opts.scalp) { const [x, y, w, h] = rects.face, t = document.createElement('canvas'), W = t.width = Math.ceil(w * K), H = t.height = Math.ceil(h * K), q = t.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(opts.scalp.mask, 0, 0, W, H); q.globalCompositeOperation = 'source-in'; q.fillStyle = opts.scalp.color; q.fillRect(0, 0, W, H); g.globalAlpha = .93; g.drawImage(t, x, y, w, h); g.globalAlpha = 1; }
  const col = i => COLORS[i], cell = (n, f) => { const [x, y, w, h] = rects[n]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  const fabric = (w, h, a = .16) => { g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = a * 2; g.scale(1.5, 1.5); g.fillStyle = g.createPattern(weave(), 'repeat'); g.fillRect(0, 0, w, h); g.restore(); };
  const A = col(look.topA), B = col(look.topB), num = opts.number ?? look.number, top = look.top, ink = Math.abs(lum(A) - lum(B)) > .25 ? B : lum(A) > .5 ? '#15161a' : '#f4f4f1';
  const text = (s, x, y, px, fill, stroke, w) => { g.font = `700 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (stroke) { g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = stroke; g.strokeText(s, x, y); } g.fillStyle = fill; g.fillText(s, x, y); };
  // ---- top: u runs round the torso with the chest at .5 and the spine at 0/1
  cell('top', (w, h) => {
    g.fillStyle = A; g.fillRect(0, 0, w, h); const F = w / 2, back = f => { f(0); f(w); };
    if (top === 1) { g.fillStyle = B; g.fillRect(0, h * .30, w, h * .17); g.fillStyle = shade(A, lum(A) > .5 ? -.25 : .18); g.fillRect(0, h * .47, w, h * .015); }
    if (top === 2) { for (const x of [w * .25, w * .75]) { g.fillStyle = B; g.fillRect(x - w * .035, 0, w * .07, h); g.fillStyle = A; g.fillRect(x - w * .012, 0, w * .024, h); } }
    if (top === 3) { g.fillStyle = B; for (const x of [0, w / 2, w]) { g.beginPath(); g.moveTo(x - w * .25, h * .72); g.lineTo(x + w * .25, h * .40); g.lineTo(x + w * .25, h * .50); g.lineTo(x - w * .25, h * .82); g.fill(); } }
    if (top === 4) { g.fillStyle = B; for (let i = 0; i < 5; i++) g.fillRect(0, h * (.12 + i * .2), w, h * .085); }
    if (top === 5) { g.fillStyle = B; g.beginPath(); g.moveTo(w * .32, 0); g.lineTo(w * .43, 0); g.lineTo(w * .72, h); g.lineTo(w * .60, h); g.fill(); }
    if (top === 6) { const q = g.createLinearGradient(0, h * .35, 0, h); q.addColorStop(0, A); q.addColorStop(1, B); g.fillStyle = q; g.fillRect(0, h * .35, w, h); }
    if (top <= 1) { g.strokeStyle = shade(A, lum(A) > .5 ? -.12 : .10); g.lineWidth = 3; g.beginPath(); g.moveTo(0, h * .965); g.lineTo(w, h * .965); g.stroke(); text('STREAK', F + w * .085, h * .27, 21, ink); }
    else { const o = top >= 4 ? A : null; if (top <= 3) text('STREAK', F, h * .33, 84, ink, o, 10); text(num, top <= 3 ? F : F - w * .07, h * (top <= 3 ? .47 : .33), top <= 3 ? 150 : 86, ink, o, 12); back(x => text(num, x, h * .42, 300, ink, o, 18)); g.fillStyle = ink; g.fillRect(0, h * .985, w, h * .015); }
    fabric(w, h);
  });
  cell('sleeve', (w, h) => { g.fillStyle = A; g.fillRect(0, 0, w, h); if (top === 1 || top >= 4) { g.fillStyle = B; g.fillRect(0, h * .84, w, h); } if (top === 4) { for (let i = 0; i < 3; i++) g.fillRect(0, h * (.1 + i * .27), w, h * .11); } g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, h * .95, w, 3); fabric(w, h); });
  const SA = col(look.shortsA), SB = col(look.shortsB);
  cell('shorts', (w, h) => { g.fillStyle = SA; g.fillRect(0, 0, w, h); const x = w * .75; if (look.shorts === 1) { g.fillStyle = SB; g.fillRect(x - 46, 0, 30, h); g.fillRect(x + 4, 0, 10, h); } if (look.shorts === 2) { g.fillStyle = SB; g.beginPath(); g.moveTo(x - 90, h); g.lineTo(x, h * .55); g.lineTo(x + 90, h); g.fill(); g.fillRect(0, h * .965, w, h); } g.fillStyle = shade(SA, lum(SA) > .5 ? -.18 : .12); g.fillRect(0, 0, w, h * .055); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, h * .97, w, 3); fabric(w, h); });
  const KA = col(look.sockA), KB = col(look.sockB), knee = look.socks & 1, stripe = look.socks > 1;
  cell('sock', (w, h) => { g.fillStyle = KA; g.fillRect(0, 0, w, h); if (stripe || opts.kit) { g.fillStyle = KB; const y = knee ? .05 : .62; g.fillRect(0, h * y, w, h * .035); g.fillRect(0, h * (y + .06), w, h * .035); } g.fillStyle = 'rgba(0,0,0,.10)'; for (let i = 0; i < w; i += 8) g.fillRect(i, 0, 3, h); fabric(w, h, .1); });
  const AC = col(look.accA); for (const n of ['headband', 'band', 'knee', 'armsleeve']) cell(n, (w, h) => { g.fillStyle = n === 'knee' ? shade(AC, -.1) : AC; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.10)'; for (let i = 0; i < h; i += 7) g.fillRect(0, i, w, 2); fabric(w, h, .12); });
  // ---- shoe: panels follow the fan-shaped upper of the shoe layout
  const P = col(look.shoeA), Q = col(look.shoeB), sole = look.shoes === 1 ? '#f1f1ee' : look.shoes === 2 ? Q : '#e9e9e4';
  cell('shoe', (w, h) => {
    const s = w / 500, poly = (c, p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s)); g.closePath(); g.fill(); }; g.fillStyle = P; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b1c1f'; g.fillRect(0, 0, w, 140 * s); g.fillStyle = shade(sole, -.12); g.fillRect(125 * s, 0, w, 142 * s); g.strokeStyle = shade(sole, -.35); g.lineWidth = 3 * s; for (let i = 0; i < 26; i++) { g.beginPath(); g.moveTo((130 + i * 15) * s, 0); g.lineTo((122 + i * 15 + 10 * Math.sin(i)) * s, 142 * s); g.stroke(); }
    // midsole band along the outline of the upper
    const L = [[14, 150], [40, 235], [78, 320], [125, 400], [180, 460], [250, 497]], R = L.map(([x, y]) => [500 - x, y]).reverse(), rim = [...L, ...R]; g.strokeStyle = sole; g.lineWidth = 46 * s; g.lineJoin = 'round'; g.beginPath(); rim.forEach(([x, y], i) => i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s)); g.stroke(); g.strokeStyle = shade(sole, -.3); g.lineWidth = 2 * s; g.stroke();
    if (look.shoes === 2) { const q = g.createLinearGradient(0, 200 * s, 0, 480 * s); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, Q); g.fillStyle = q; g.globalAlpha = .8; g.fillRect(60 * s, 200 * s, 380 * s, 270 * s); g.globalAlpha = 1; }
    poly(look.shoes === 1 ? Q : shade(P, lum(P) > .5 ? -.14 : .14), [[20, 145], [110, 145], [118, 235], [70, 262]]); poly(look.shoes === 1 ? Q : shade(P, lum(P) > .5 ? -.14 : .14), [[480, 145], [385, 145], [378, 235], [430, 262]]);
    poly(shade(P, -.08), [[185, 385], [250, 372], [315, 385], [300, 440], [250, 462], [200, 440]]); g.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < 5; y++) for (let x = 0; x < 9; x++) { g.beginPath(); g.arc((198 + x * 13) * s, (392 + y * 12) * s, 2.4 * s, 0, 7); g.fill(); }
    for (const m of [1, -1]) { const X = x => m > 0 ? x : 500 - x; poly(look.shoes ? Q : B, [[X(98), 262], [X(168), 300], [X(156), 318], [X(108), 292], [X(140), 352], [X(124), 356]].map(([a, b]) => [a, b])); }   // our own bolt mark
    poly(shade(P, -.25), [[192, 238], [308, 238], [288, 372], [212, 372]]); g.lineCap = 'round'; g.lineWidth = 9 * s; g.strokeStyle = lum(P) > .5 ? '#fbfbf9' : shade(P, .75); for (let i = 0; i < 6; i++) { const y = 256 + i * 20, d = 62 - i * 5; g.beginPath(); g.moveTo((250 - d) * s, y * s); g.lineTo((250 + d) * s, (y + 12) * s); g.moveTo((250 + d) * s, y * s); g.lineTo((250 - d) * s, (y + 12) * s); g.stroke(); }
    g.fillStyle = '#26272b'; g.fillRect(105 * s, 140 * s, 290 * s, 92 * s); g.fillStyle = shade(P, -.3); g.fillRect(190 * s, 200 * s, 120 * s, 45 * s); g.fillStyle = KA; g.fillRect(380 * s, 424 * s, 120 * s, 76 * s); fabric(w, h, .08);
  });
  return cv;
}
