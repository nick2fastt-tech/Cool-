// Draws the flags that hang round the stadium and beside each runner's name.
const W = 96, H = 64;
const bands = (dir, ...c) => (g) => {
  let at = 0;
  const parts = c.map((x) => (Array.isArray(x) ? x : [x, 1]));
  const total = parts.reduce((n, p) => n + p[1], 0);
  for (const [color, n] of parts) {
    const len = ((dir === 'h' ? H : W) * n) / total;
    g.fillStyle = color;
    if (dir === 'h') g.fillRect(0, at, W, len + 1); else g.fillRect(at, 0, len + 1, H);
    at += len;
  }
};
const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const star = (g, c, x, y, r) => poly(g, c, ...Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * 0.4 : r; return [x + q * Math.cos(a), y + q * Math.sin(a)]; }));
const nordic = (bg, outer, inner) => (g) => {
  rect(g, bg, 0, 0, W, H);
  rect(g, outer, 27, 0, 16, H); rect(g, outer, 0, 24, W, 16);
  if (inner) { rect(g, inner, 31, 0, 8, H); rect(g, inner, 0, 28, W, 8); }
};
const all = (...f) => (g) => f.forEach((x) => x(g));
const crescent = (g, c, bg, x, y, r) => { disc(g, c, x, y, r); disc(g, bg, x + r * 0.32, y, r * 0.8); };

const FLAGS = {
  PR: all(bands('h', '#e4002b', '#fff', '#e4002b', '#fff', '#e4002b'), (g) => { poly(g, '#0a56a8', [0, 0], [52, 32], [0, 64]); star(g, '#fff', 17, 32, 12); }),
  US: all(bands('h', '#c8243a', '#fff', '#c8243a', '#fff', '#c8243a', '#fff', '#c8243a'), (g) => { rect(g, '#26326b', 0, 0, 42, 37); for (let i = 0; i < 12; i++) disc(g, '#fff', 6 + (i % 4) * 10, 7 + Math.floor(i / 4) * 11, 2.2); }),
  JM: (g) => { rect(g, '#111', 0, 0, W, H); poly(g, '#0a8f3c', [0, 0], [W, 0], [48, 32]); poly(g, '#0a8f3c', [0, H], [W, H], [48, 32]); g.strokeStyle = '#ffd21f'; g.lineWidth = 11; g.beginPath(); g.moveTo(0, 0); g.lineTo(W, H); g.moveTo(W, 0); g.lineTo(0, H); g.stroke(); },
  GB: (g) => {
    rect(g, '#1f2f72', 0, 0, W, H);
    for (const [c, w] of [['#fff', 14], ['#d0203a', 5]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); g.lineTo(W, H); g.moveTo(W, 0); g.lineTo(0, H); g.stroke(); }
    rect(g, '#fff', 38, 0, 20, H); rect(g, '#fff', 0, 22, W, 20); rect(g, '#d0203a', 42, 0, 12, H); rect(g, '#d0203a', 0, 26, W, 12);
  },
  FR: bands('v', '#23408f', '#fff', '#e0263c'), IT: bands('v', '#0a8f4b', '#fff', '#d22f3a'), IE: bands('v', '#159b62', '#fff', '#ff8a3c'),
  BE: bands('v', '#111', '#ffd93b', '#e8303f'), CI: bands('v', '#ff8a1c', '#fff', '#0a9e60'), NG: bands('v', '#0a8751', '#fff', '#0a8751'),
  RO: bands('v', '#1c3f94', '#ffd21f', '#cf1f33'), PE: bands('v', '#d91f2e', '#fff', '#d91f2e'), ML: bands('v', '#16b04a', '#ffd21f', '#cf1f33'),
  DE: bands('h', '#111', '#dd2020', '#ffce1f'), NL: bands('h', '#b3243a', '#fff', '#28478f'), PL: bands('h', '#fff', '#dc2442'), UA: bands('h', '#1f5fbf', '#ffd93b'),
  AT: bands('h', '#e8303f', '#fff', '#e8303f'), HU: bands('h', '#cd3044', '#fff', '#3f7050'), EE: bands('h', '#1c76bf', '#111', '#fff'), CO: bands('h', ['#ffd21f', 2], '#1c3f94', '#cf1f33'),
  BW: bands('h', ['#79b4dc', 9], ['#fff', 1], ['#111', 4], ['#fff', 1], ['#79b4dc', 9]), TH: bands('h', '#a81c31', '#fff', ['#2c2a52', 2], '#fff', '#a81c31'),
  SE: nordic('#1b6aa8', '#ffcd1f'), FI: nordic('#fff', '#1d3f86'), DK: nordic('#cc1430', '#fff'), NO: nordic('#ba1f33', '#fff', '#1d2b66'), IS: nordic('#14539c', '#fff', '#dc2442'),
  JP: (g) => { rect(g, '#fff', 0, 0, W, H); disc(g, '#c4103a', 48, 32, 18); },
  CH: (g) => { rect(g, '#dc2020', 0, 0, W, H); rect(g, '#fff', 42, 14, 12, 36); rect(g, '#fff', 30, 26, 36, 12); },
  CU: all(bands('h', '#1c4aa0', '#fff', '#1c4aa0', '#fff', '#1c4aa0'), (g) => { poly(g, '#d0203a', [0, 0], [52, 32], [0, 64]); star(g, '#fff', 17, 32, 11); }),
  BS: all(bands('h', '#1b9cae', '#ffc93b', '#1b9cae'), (g) => poly(g, '#111', [0, 0], [44, 32], [0, 64])),
  GH: all(bands('h', '#cf1f33', '#ffd21f', '#0a7a4a'), (g) => star(g, '#111', 48, 32, 11)),
  TR: (g) => { rect(g, '#e01f2b', 0, 0, W, H); crescent(g, '#fff', '#e01f2b', 38, 32, 16); star(g, '#fff', 62, 32, 8); },
  KE: all(bands('h', ['#111', 6], ['#fff', 1], ['#b8202c', 6], ['#fff', 1], ['#0a7a3c', 6]), (g) => { g.fillStyle = '#b8202c'; g.beginPath(); g.ellipse(48, 32, 11, 22, 0, 0, 7); g.fill(); rect(g, '#fff', 46, 14, 4, 36); }),
  ZA: (g) => { bands('h', '#e03a2f', '#1c3a8f')(g); poly(g, '#fff', [0, 0], [16, 0], [54, 22], [W, 22], [W, 42], [54, 42], [16, 64], [0, 64]); poly(g, '#0a8a57', [0, 0], [8, 0], [51, 26], [W, 26], [W, 38], [51, 38], [8, 64], [0, 64]); poly(g, '#ffb81c', [0, 9], [32, 32], [0, 55]); poly(g, '#111', [0, 16], [24, 32], [0, 48]); },
};
export const FLAG_CODES = Object.keys(FLAGS);
export const FLAG_COLUMNS = 6;

/** One picture holding every flag, six across. */
export function flagSheet() {
  const c = document.createElement('canvas');
  c.width = W * FLAG_COLUMNS;
  c.height = H * Math.ceil(FLAG_CODES.length / FLAG_COLUMNS);
  const g = c.getContext('2d');
  FLAG_CODES.forEach((code, i) => {
    g.save();
    g.translate((i % FLAG_COLUMNS) * W, Math.floor(i / FLAG_COLUMNS) * H);
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    FLAGS[code](g);
    g.restore();
  });
  return c;
}

const icons = {};
/** Small picture of one flag, for name tags and results. */
export function flagIcon(code) {
  if (!FLAGS[code]) return '';
  if (!icons[code]) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    FLAGS[code](c.getContext('2d'));
    icons[code] = c.toDataURL();
  }
  return icons[code];
}
