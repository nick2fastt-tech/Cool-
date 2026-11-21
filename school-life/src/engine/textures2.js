// V1.01 textures: gym court, bathroom tiles, cafeteria floor, nets, signs, boards and posters.
// Everything is drawn with Canvas 2D at load time (no image downloads).
import * as THREE from 'three';
import { mulberry32 } from './textures.js';

const TAU = Math.PI * 2;
const HAND = '"Patrick Hand", "Comic Sans MS", cursive';
const TITLE = '"Luckiest Guy", Impact, sans-serif';
const UI = 'Fredoka, "Trebuchet MS", sans-serif';

function cvs(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d', { willReadFrequently: true });
  return c;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fit(ctx, text, maxW, size, font, weight = '') {
  let s = size;
  ctx.font = `${weight} ${s}px ${font}`;
  while (ctx.measureText(text).width > maxW && s > 8) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${font}`;
  }
  return s;
}

function heightToNormal(hc, strength = 2) {
  const w = hc.width, h = hc.height;
  const src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = cvs(w, h);
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = (-dx / len * 0.5 + 0.5) * 255;
      img.data[i + 1] = (dy / len * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

/** Light orange maple planks (strips along u). */
function planks(ctx, W, H, rand, { base = [27, 78, 74], strip = 22, contrast = 1 } = {}) {
  for (let y = 0; y < H; y += strip) {
    let x = -rand() * 300;
    while (x < W) {
      const len = 160 + rand() * 360;
      const [hh, ss, ll] = base;
      ctx.fillStyle = `hsl(${hh + (rand() - 0.5) * 5},${ss + (rand() - 0.5) * 10}%,${ll + (rand() - 0.5) * 6 * contrast}%)`;
      ctx.fillRect(x, y, len, strip);
      // grain
      ctx.strokeStyle = 'rgba(120,60,20,.07)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 3; g++) {
        const gy = y + 3 + rand() * (strip - 6);
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(x + len * 0.3, gy + (rand() - 0.5) * 4, x + len * 0.7, gy + (rand() - 0.5) * 4, x + len, gy);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(90,45,15,.25)';
      ctx.fillRect(x, y, 1.5, strip);
      x += len;
    }
    ctx.fillStyle = 'rgba(90,45,15,.22)';
    ctx.fillRect(0, y, W, 1.2);
  }
}

export function installV101Textures(T) {
  const tex = (c, o) => T.tex(c, o);

  // ------------------------------------------------------------ gym court
  // Full court image mapped 0..1 onto the court (22.6 m x 12.8 m).
  T.courtTex = (() => {
    const W = 2048, H = 1160;
    const c = cvs(W, H), ctx = c.getContext('2d');
    const rand = mulberry32(2101);
    planks(ctx, W, H, rand, { base: [25, 92, 67], strip: 18 });
    const sx = W / 22.6, sz = H / 12.8; // px per meter
    const X = (m) => m * sx, Z = (m) => m * sz;
    const cz = 6.4;
    // painted keys (navy) + center circle
    ctx.fillStyle = 'rgba(28,45,102,.9)';
    for (const bx of [0, 22.6 - 5.79]) ctx.fillRect(X(bx), Z(cz - 1.83), X(5.79), Z(3.66));
    ctx.beginPath();
    ctx.ellipse(X(11.3), Z(cz), X(1.83), Z(1.83), 0, 0, TAU);
    ctx.fill();
    // 3-point areas a touch darker
    ctx.fillStyle = 'rgba(200,90,20,.1)';
    for (const [rx, dir] of [[1.6, 1], [21.0, -1]]) {
      ctx.beginPath();
      ctx.moveTo(X(rx - dir * 1.6), Z(cz - 6.02));
      ctx.lineTo(X(rx), Z(cz - 6.02));
      ctx.ellipse(X(rx), Z(cz), X(6.02), Z(6.02), 0, -Math.PI / 2, Math.PI / 2, dir < 0);
      ctx.lineTo(X(rx - dir * 1.6), Z(cz + 6.02));
      ctx.closePath();
      ctx.fill();
    }
    // lines
    ctx.strokeStyle = '#fbfbf7';
    ctx.lineWidth = 0.05 * sx;
    ctx.strokeRect(X(0.03), Z(0.03), X(22.54), Z(12.74));
    ctx.beginPath(); ctx.moveTo(X(11.3), 0); ctx.lineTo(X(11.3), H); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(X(11.3), Z(cz), X(1.83), Z(1.83), 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(X(11.3), Z(cz), X(0.61), Z(0.61), 0, 0, TAU); ctx.stroke();
    for (const [bx, dir] of [[0, 1], [22.6, -1]]) {
      ctx.strokeRect(Math.min(X(bx), X(bx + dir * 5.79)), Z(cz - 1.83), X(5.79), Z(3.66));
      const ftx = bx + dir * 5.79;
      ctx.beginPath(); ctx.ellipse(X(ftx), Z(cz), X(1.83), Z(1.83), 0, -Math.PI / 2, Math.PI / 2, dir < 0); ctx.stroke();
      ctx.setLineDash([X(0.4), X(0.3)]);
      ctx.beginPath(); ctx.ellipse(X(ftx), Z(cz), X(1.83), Z(1.83), 0, Math.PI / 2, Math.PI * 1.5, dir < 0); ctx.stroke();
      ctx.setLineDash([]);
      // 3-point line
      const rx = bx + dir * 1.6;
      ctx.beginPath();
      ctx.moveTo(X(bx), Z(cz - 6.02));
      ctx.lineTo(X(rx), Z(cz - 6.02));
      ctx.ellipse(X(rx), Z(cz), X(6.02), Z(6.02), 0, -Math.PI / 2, Math.PI / 2, dir < 0);
      ctx.lineTo(X(bx), Z(cz + 6.02));
      ctx.stroke();
      // restricted arc + lane marks
      ctx.beginPath(); ctx.ellipse(X(rx), Z(cz), X(1.22), Z(1.22), 0, -Math.PI / 2, Math.PI / 2, dir < 0); ctx.stroke();
      for (const m of [2.13, 3.05, 3.96]) {
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(X(bx + dir * m), Z(cz + s * 1.83)); ctx.lineTo(X(bx + dir * m), Z(cz + s * 2.05)); ctx.stroke();
        }
      }
    }
    // center logo
    ctx.save();
    ctx.translate(X(11.3), Z(cz));
    ctx.fillStyle = '#ffc72c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(Z(0.62))}px ${TITLE}`;
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#1c2d66';
    ctx.strokeText('OWLS', 0, 0);
    ctx.fillText('OWLS', 0, 0);
    ctx.restore();
    // baseline lettering
    ctx.save();
    ctx.fillStyle = 'rgba(28,45,102,.85)';
    ctx.font = `${Math.round(Z(0.55))}px ${TITLE}`;
    ctx.textAlign = 'center';
    ctx.translate(X(11.3), Z(12.0));
    ctx.fillText('SCHOOL LIFE ACADEMY', 0, 0);
    ctx.restore();
    // gloss / wear
    const g = ctx.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, W * 0.6);
    g.addColorStop(0, 'rgba(255,255,255,.06)');
    g.addColorStop(1, 'rgba(0,0,0,.06)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const t = tex(c, { wrap: false });
    return t;
  })();

  // apron around the court (same wood, a bit deeper orange), world mapped
  {
    const S = 512;
    const c = cvs(S, S), ctx = c.getContext('2d');
    planks(ctx, S, S, mulberry32(2102), { base: [24, 82, 60], strip: 18 });
    T.set('apron', { map: tex(c) }, 3.2, 3.2);
  }

  // ------------------------------------------------------------ nets
  T.hoopNetTex = (() => {
    const W = 128, H = 128;
    const c = cvs(W, H), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.lineWidth = 3;
    const n = 6;
    for (let i = -n; i <= n * 2; i++) {
      ctx.beginPath(); ctx.moveTo((i / n) * W, 0); ctx.lineTo(((i + n) / n) * W, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo((i / n) * W, 0); ctx.lineTo(((i - n) / n) * W, H); ctx.stroke();
    }
    const t = tex(c, { wrap: true, aniso: false });
    return t;
  })();
  T.volleyNetTex = (() => {
    const W = 512, H = 64;
    const c = cvs(W, H), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(20,20,24,.95)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= W; x += 8) { ctx.beginPath(); ctx.moveTo(x, 6); ctx.lineTo(x, H - 4); ctx.stroke(); }
    for (let y = 6; y <= H - 4; y += 8) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.fillStyle = '#f4f4f0';
    ctx.fillRect(0, 0, W, 7);
    ctx.fillStyle = '#f4f4f0';
    ctx.fillRect(0, H - 5, W, 3);
    return tex(c, { wrap: false, aniso: false });
  })();

  // ------------------------------------------------------------ bathroom tiles
  {
    const S = 512, N = 8, P = S / N;
    const rand = mulberry32(2201);
    const c = cvs(S, S), ctx = c.getContext('2d');
    const h = cvs(S, S), hx = h.getContext('2d');
    hx.fillStyle = '#fff'; hx.fillRect(0, 0, S, S);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const l = 93 + rand() * 3;
      ctx.fillStyle = `hsl(200,${8 + rand() * 6}%,${l}%)`;
      ctx.fillRect(i * P, j * P, P, P);
      const g = ctx.createLinearGradient(i * P, j * P, i * P + P, j * P + P);
      g.addColorStop(0, 'rgba(255,255,255,.35)');
      g.addColorStop(1, 'rgba(0,0,0,.04)');
      ctx.fillStyle = g;
      ctx.fillRect(i * P + 2, j * P + 2, P - 4, P - 4);
    }
    ctx.strokeStyle = 'rgba(150,160,168,.9)'; ctx.lineWidth = 3;
    hx.strokeStyle = '#000'; hx.lineWidth = 5;
    for (let i = 0; i <= N; i++) {
      for (const g of [ctx, hx]) {
        g.beginPath(); g.moveTo(i * P, 0); g.lineTo(i * P, S); g.stroke();
        g.beginPath(); g.moveTo(0, i * P); g.lineTo(S, i * P); g.stroke();
      }
    }
    T.set('tileWall', { map: tex(c), normalMap: tex(heightToNormal(h, 2.2), { srgb: false }) }, 1.2, 1.2);
  }
  {
    // small hexagon mosaic floor
    const S = 512;
    const rand = mulberry32(2202);
    const c = cvs(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#7d8893'; ctx.fillRect(0, 0, S, S);
    const r = 16, w = r * Math.sqrt(3);
    for (let row = -1; row < S / (r * 1.5) + 1; row++) {
      for (let col = -1; col < S / w + 1; col++) {
        const x = col * w + (row % 2 ? w / 2 : 0), y = row * r * 1.5;
        const p = rand();
        ctx.fillStyle = p < 0.08 ? '#2f6fb0' : p < 0.16 ? '#56606b' : `hsl(210,8%,${86 + rand() * 7}%)`;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU + Math.PI / 6;
          ctx.lineTo(x + Math.cos(a) * (r - 1.6), y + Math.sin(a) * (r - 1.6));
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    T.set('mosaic', { map: tex(c) }, 0.9, 0.9);
  }

  // ------------------------------------------------------------ cafeteria floor (vinyl checker)
  {
    const S = 512, N = 4, P = S / N;
    const rand = mulberry32(2301);
    const c = cvs(S, S), ctx = c.getContext('2d');
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const dark = (i + j) % 2 === 1;
      ctx.fillStyle = dark ? `hsl(152,${26 + rand() * 6}%,${44 + rand() * 4}%)` : `hsl(45,${30 + rand() * 6}%,${90 + rand() * 3}%)`;
      ctx.fillRect(i * P, j * P, P, P);
    }
    for (let k = 0; k < 9000; k++) {
      ctx.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.08)';
      ctx.fillRect(rand() * S, rand() * S, 1 + rand() * 2, 1 + rand() * 2);
    }
    ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 1.5;
    for (let i = 0; i <= N; i++) {
      ctx.beginPath(); ctx.moveTo(i * P, 0); ctx.lineTo(i * P, S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * P); ctx.lineTo(S, i * P); ctx.stroke();
    }
    T.set('cafFloor', { map: tex(c) }, 1.2, 1.2);
  }

  // ------------------------------------------------------------ signs
  const sign = (draw, W = 512, H = 256) => {
    const c = cvs(W, H), ctx = c.getContext('2d');
    draw(ctx, W, H);
    return tex(c, { wrap: false });
  };
  const person = (ctx, x, y, s, girl) => {
    ctx.beginPath(); ctx.arc(x, y - s * 0.78, s * 0.17, 0, TAU); ctx.fill();
    if (girl) {
      ctx.beginPath();
      ctx.moveTo(x - s * 0.13, y - s * 0.56);
      ctx.lineTo(x + s * 0.13, y - s * 0.56);
      ctx.lineTo(x + s * 0.32, y + s * 0.08);
      ctx.lineTo(x - s * 0.32, y + s * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(x - s * 0.12, y + s * 0.08, s * 0.08, s * 0.4);
      ctx.fillRect(x + s * 0.04, y + s * 0.08, s * 0.08, s * 0.4);
    } else {
      rr(ctx, x - s * 0.2, y - s * 0.56, s * 0.4, s * 0.6, s * 0.06);
      ctx.fill();
      ctx.fillRect(x - s * 0.19, y + s * 0.02, s * 0.15, s * 0.46);
      ctx.fillRect(x + s * 0.04, y + s * 0.02, s * 0.15, s * 0.46);
    }
  };
  T.boysSignTex = sign((ctx, W, H) => {
    ctx.fillStyle = '#1d4f91'; rr(ctx, 4, 4, W - 8, H - 8, 26); ctx.fill();
    ctx.fillStyle = '#fff'; person(ctx, 110, 150, 150, false);
    ctx.font = `86px ${TITLE}`; ctx.textAlign = 'left'; ctx.fillText('BOYS', 196, 160);
  });
  T.girlsSignTex = sign((ctx, W, H) => {
    ctx.fillStyle = '#b8336a'; rr(ctx, 4, 4, W - 8, H - 8, 26); ctx.fill();
    ctx.fillStyle = '#fff'; person(ctx, 110, 150, 150, true);
    ctx.font = `86px ${TITLE}`; ctx.textAlign = 'left'; ctx.fillText('GIRLS', 190, 160);
  });
  T.restroomFlagTex = sign((ctx, W, H) => {
    ctx.fillStyle = '#1b1f3b'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; person(ctx, 90, 150, 120, false); person(ctx, 170, 150, 120, true);
    ctx.font = `64px ${TITLE}`; ctx.textAlign = 'left'; fit(ctx, 'RESTROOMS', 290, 64, TITLE); ctx.fillText('RESTROOMS', 220, 150);
  }, 512, 160);
  T.elevatorSignTex = sign((ctx, W, H) => {
    ctx.fillStyle = '#1b1f3b'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffc72c';
    ctx.beginPath(); ctx.moveTo(70, 50); ctx.lineTo(100, 90); ctx.lineTo(40, 90); ctx.fill();
    ctx.beginPath(); ctx.moveTo(70, 140); ctx.lineTo(100, 100); ctx.lineTo(40, 100); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `64px ${TITLE}`; ctx.textAlign = 'left'; ctx.fillText('ELEVATOR', 130, 120);
  }, 512, 160);
  T.musicSoonTex = sign((ctx, W, H) => {
    ctx.fillStyle = '#fff4d6'; rr(ctx, 4, 4, W - 8, H - 8, 18); ctx.fill();
    ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 10; rr(ctx, 12, 12, W - 24, H - 24, 14); ctx.stroke();
    ctx.fillStyle = '#1b1f3b'; ctx.textAlign = 'center';
    ctx.font = `64px ${TITLE}`; ctx.fillText('MUSIC ROOM', W / 2, 110);
    ctx.fillStyle = '#e4572e'; ctx.font = `600 48px ${UI}`; ctx.fillText('Coming soon!', W / 2, 185);
  });
  T.gymWordTex = T.letters('GYMNASIUM', { w: 1024, h: 150, fg: '#ffc72c', stroke: '#1c2d66' });
  T.cafeWordTex = T.letters('CAFETERIA', { w: 1024, h: 150, fg: '#27ae60', stroke: '#fffdf5' });
  T.owlsWallTex = T.letters('GO OWLS!', { w: 1024, h: 180, fg: '#1c2d66', stroke: '#ffc72c' });
  T.upstairsBannerTex = T.banner('2ND FLOOR', 'Gym • Cafeteria • Art • Spanish', { w: 1536, h: 200 });

  // championship banners (hang from the gym ceiling)
  T.champBannerTex = (title, year, color) => sign((ctx, W, H) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H - 60); ctx.lineTo(W / 2, H); ctx.lineTo(0, H - 60); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffc72c'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(14, 14); ctx.lineTo(W - 14, 14); ctx.lineTo(W - 14, H - 66); ctx.lineTo(W / 2, H - 14); ctx.lineTo(14, H - 66); ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#ffc72c'; ctx.textAlign = 'center';
    ctx.font = `76px ${TITLE}`; ctx.fillText(year, W / 2, 120);
    ctx.fillStyle = '#fff';
    fit(ctx, title, W - 60, 40, UI, '700'); ctx.fillText(title, W / 2, 190);
    ctx.font = `600 30px ${UI}`; ctx.fillText('OWLS', W / 2, 240);
  }, 256, 384);

  T.scoreboardTex = sign((ctx, W, H) => {
    ctx.fillStyle = '#101216'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ffc72c'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, W - 12, H - 12);
    ctx.fillStyle = '#ffc72c'; ctx.font = `44px ${TITLE}`; ctx.textAlign = 'center';
    ctx.fillText('HOME', 150, 70); ctx.fillText('GUEST', W - 150, 70);
    ctx.fillStyle = '#ff3b30'; ctx.font = `700 120px ${UI}`;
    ctx.fillText('00', 150, 190); ctx.fillText('00', W - 150, 190);
    ctx.fillStyle = '#ffd60a'; ctx.font = `700 64px ${UI}`; ctx.fillText('12:00', W / 2, 150);
    ctx.fillStyle = '#fff'; ctx.font = `600 28px ${UI}`; ctx.fillText('PERIOD 1', W / 2, 200);
    ctx.fillText('OWLS', W / 2, 60);
  }, 640, 240);

  T.elevPanelTex = sign((ctx, W, H) => {
    ctx.fillStyle = '#c6cacf'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#20232a'; rr(ctx, 30, 20, W - 60, 60, 10); ctx.fill();
    ctx.fillStyle = '#ff9f1a'; ctx.font = `700 40px ${UI}`; ctx.textAlign = 'center'; ctx.fillText('1 ⇅ 2', W / 2, 64);
    for (const [y, t] of [[150, '2'], [250, '1']]) {
      ctx.fillStyle = '#e9ebee'; ctx.beginPath(); ctx.arc(W / 2, y, 34, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#8b9097'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#20232a'; ctx.font = `700 38px ${UI}`; ctx.fillText(t, W / 2, y + 13);
    }
  }, 160, 320);
  T.callButtonTex = sign((ctx, W, H) => {
    ctx.fillStyle = '#c6cacf'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#e9ebee'; ctx.beginPath(); ctx.arc(W / 2, H / 2, 40, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#8b9097'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#20232a';
    ctx.beginPath(); ctx.moveTo(W / 2, H / 2 - 22); ctx.lineTo(W / 2 + 18, H / 2 + 2); ctx.lineTo(W / 2 - 18, H / 2 + 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W / 2, H / 2 + 26); ctx.lineTo(W / 2 + 14, H / 2 + 8); ctx.lineTo(W / 2 - 14, H / 2 + 8); ctx.fill();
  }, 128, 160);

  T.washHandsTex = sign((ctx, W, H) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#2d7dd2'; ctx.fillRect(0, 0, W, 90);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = `56px ${TITLE}`; ctx.fillText('WASH', W / 2, 66);
    ctx.fillStyle = '#1b1f3b'; ctx.font = `600 40px ${UI}`; ctx.fillText('your hands!', W / 2, 150);
    ctx.font = `30px ${HAND}`; ctx.fillText('20 seconds of soap', W / 2, 210);
    ctx.fillStyle = '#7ec8ff';
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(80 + i * 45, 280 + Math.sin(i) * 14, 10 + (i % 3) * 4, 0, TAU); ctx.fill(); }
  }, 512, 340);

  // ------------------------------------------------------------ cafeteria menu board
  T.menuBoardTex = (menus) => sign((ctx, W, H) => {
    ctx.fillStyle = '#26332c'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#8a5a35'; ctx.lineWidth = 22; ctx.strokeRect(0, 0, W, H);
    ctx.fillStyle = '#ffd56a'; ctx.textAlign = 'center'; ctx.font = `72px ${TITLE}`; ctx.fillText("THIS WEEK'S LUNCH", W / 2, 96);
    ctx.textAlign = 'left';
    const days = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
    menus.slice(0, 5).forEach((m, i) => {
      const y = 170 + i * 74;
      ctx.fillStyle = ['#ff9f9f', '#9fe0ff', '#b8f5a0', '#ffd98a', '#e3b5ff'][i];
      ctx.font = `48px ${HAND}`;
      ctx.fillText(days[i], 50, y);
      ctx.fillStyle = 'rgba(245,245,238,.93)';
      fit(ctx, m.short, W - 220, 44, HAND);
      ctx.fillText(m.short, 170, y);
    });
  }, 1024, 560);

  // ------------------------------------------------------------ boards for the new rooms
  const board = (kind, title, draw) => {
    const W = 1536, H = 512;
    const c = cvs(W, H), ctx = c.getContext('2d');
    if (kind === 'chalk') {
      ctx.fillStyle = '#2c3e33'; ctx.fillRect(0, 0, W, H);
      for (let k = 0; k < 400; k++) { ctx.fillStyle = 'rgba(255,255,255,.025)'; ctx.fillRect(Math.random() * W, Math.random() * H, 60, 2); }
    } else {
      ctx.fillStyle = '#f7f9fb'; ctx.fillRect(0, 0, W, H);
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(0,0,0,.04)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    const ink = kind === 'chalk' ? ['rgba(245,245,238,.92)', '#ffe066', '#9fe0ff', '#ffb3c6'] : ['#1d2b5c', '#d62828', '#1d4ed8', '#15803d'];
    ctx.fillStyle = ink[0];
    ctx.font = `76px ${HAND}`;
    ctx.textAlign = 'left';
    ctx.fillText(title, 70, 100);
    ctx.strokeStyle = ink[0]; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(70, 118); ctx.lineTo(70 + ctx.measureText(title).width, 118); ctx.stroke();
    draw(ctx, W, H, ink);
    return tex(c, { wrap: false });
  };
  const lines = (ctx, list, x, y, size, ink, gap = 1.25) => {
    list.forEach((t, i) => {
      ctx.fillStyle = typeof t === 'string' ? ink[0] : ink[t[1]];
      ctx.font = `${size}px ${HAND}`;
      ctx.fillText(typeof t === 'string' ? t : t[0], x, y + i * size * gap);
    });
  };
  T.board107 = board('white', 'Social Studies · World Map', (ctx, W, H, ink) => {
    lines(ctx, ['7 continents, 5 oceans', ['Timeline: 3000 BC → today', 2], ['Map key: N ↑  S ↓  E →  W ←', 1]], 70, 200, 56, ink);
    // simple world map
    ctx.fillStyle = 'rgba(21,128,61,.75)';
    const blob = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); };
    const ox = 900, oy = 150;
    blob([[ox + 20, oy + 20], [ox + 150, oy + 10], [ox + 170, oy + 80], [ox + 110, oy + 150], [ox + 60, oy + 120], [ox + 10, oy + 70]]);
    blob([[ox + 110, oy + 170], [ox + 160, oy + 180], [ox + 150, oy + 290], [ox + 120, oy + 300], [ox + 100, oy + 230]]);
    blob([[ox + 250, oy + 20], [ox + 330, oy + 15], [ox + 330, oy + 70], [ox + 280, oy + 90], [ox + 240, oy + 60]]);
    blob([[ox + 260, oy + 110], [ox + 340, oy + 100], [ox + 360, oy + 200], [ox + 310, oy + 280], [ox + 270, oy + 200]]);
    blob([[ox + 340, oy + 10], [ox + 560, oy + 20], [ox + 580, oy + 120], [ox + 480, oy + 170], [ox + 380, oy + 120]]);
    blob([[ox + 480, oy + 230], [ox + 560, oy + 225], [ox + 570, oy + 280], [ox + 490, oy + 290]]);
    ctx.strokeStyle = ink[2]; ctx.lineWidth = 3; ctx.strokeRect(ox - 10, oy - 10, 610, 320);
  });
  T.board201 = board('white', 'Art · The Color Wheel', (ctx, W, H, ink) => {
    lines(ctx, ['Primary: red, yellow, blue', ['Secondary: orange, green, purple', 2], ['Warm vs. cool colors', 1]], 70, 200, 56, ink);
    const cx = 1150, cy = 300, R = 170;
    const cols = ['#e63946', '#f77f00', '#fcbf49', '#90be6d', '#2a9d8f', '#277da1', '#5a189a', '#b5179e'];
    cols.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, (i / cols.length) * TAU, ((i + 1) / cols.length) * TAU);
      ctx.closePath(); ctx.fill();
    });
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, 50, 0, TAU); ctx.fill();
  });
  T.board202 = board('white', 'Español · ¡Hola!', (ctx, W, H, ink) => {
    lines(ctx, ['Hola = Hello   ·   Adiós = Goodbye', ['¿Cómo estás? = How are you?', 2], ['Estoy bien, gracias.', 3], ['uno, dos, tres, cuatro, cinco', 1]], 70, 200, 54, ink);
    ctx.fillStyle = '#d62828'; ctx.fillRect(1120, 170, 300, 60);
    ctx.fillStyle = '#fcbf49'; ctx.fillRect(1120, 230, 300, 90);
    ctx.fillStyle = '#d62828'; ctx.fillRect(1120, 320, 300, 60);
  });

  // ------------------------------------------------------------ posters for the new rooms
  const poster = (bg, draw) => {
    const W = 512, H = 704;
    const c = cvs(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    draw(ctx, W, H);
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 10; ctx.strokeRect(0, 0, W, H);
    return tex(c, { wrap: false });
  };
  const ptitle = (ctx, W, t, size, col) => {
    ctx.fillStyle = col; ctx.textAlign = 'center';
    fit(ctx, t, W - 50, size, TITLE); ctx.fillText(t, W / 2, 110);
  };
  T.extraPosters = {
    worldmap: poster('#e8f4fb', (ctx, W) => {
      ptitle(ctx, W, 'OUR WORLD', 86, '#1d4f91');
      ctx.fillStyle = '#3d9970';
      for (const [x, y, rx, ry] of [[150, 260, 90, 60], [190, 420, 45, 80], [300, 250, 55, 50], [320, 410, 60, 90], [410, 280, 70, 60]]) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0.3, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#1b1f3b'; ctx.font = `600 34px ${UI}`; ctx.fillText('7 continents', W / 2, 600); ctx.fillText('5 oceans', W / 2, 650);
    }),
    timeline: poster('#fff6e5', (ctx, W) => {
      ptitle(ctx, W, 'HISTORY', 92, '#b5651d');
      ctx.strokeStyle = '#1b1f3b'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(W / 2, 160); ctx.lineTo(W / 2, 660); ctx.stroke();
      const ev = [['3000 BC', 'Egypt'], ['500 BC', 'Greece'], ['27 BC', 'Rome'], ['1215', 'Magna Carta'], ['1776', 'USA'], ['1969', 'Moon landing']];
      ev.forEach(([y, t], i) => {
        const yy = 190 + i * 82;
        ctx.fillStyle = '#e4572e'; ctx.beginPath(); ctx.arc(W / 2, yy, 13, 0, TAU); ctx.fill();
        ctx.fillStyle = '#1b1f3b'; ctx.font = `600 30px ${UI}`;
        ctx.textAlign = i % 2 ? 'left' : 'right';
        ctx.fillText(y, W / 2 + (i % 2 ? 30 : -30), yy - 4);
        ctx.font = `28px ${HAND}`; ctx.fillText(t, W / 2 + (i % 2 ? 30 : -30), yy + 28);
      });
    }),
    colorwheel: poster('#ffffff', (ctx, W) => {
      ptitle(ctx, W, 'COLOR!', 100, '#e84393');
      const cols = ['#e63946', '#f77f00', '#fcbf49', '#90be6d', '#2a9d8f', '#277da1', '#5a189a', '#b5179e', '#ff6b6b', '#ffd166', '#06d6a0', '#118ab2'];
      cols.forEach((col, i) => {
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(W / 2, 390);
        ctx.arc(W / 2, 390, 190, (i / cols.length) * TAU, ((i + 1) / cols.length) * TAU); ctx.closePath(); ctx.fill();
      });
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(W / 2, 390, 60, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1b1f3b'; ctx.font = `30px ${HAND}`; ctx.fillText('Mix it up!', W / 2, 650);
    }),
    artists: poster('#1b1f3b', (ctx, W) => {
      ptitle(ctx, W, 'GREAT ARTISTS', 70, '#ffc72c');
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ['Leonardo da Vinci', 'Frida Kahlo', 'Vincent van Gogh', 'Jean-Michel Basquiat', 'Georgia O\'Keeffe', 'Pablo Picasso'].forEach((n, i) => { ctx.font = `600 32px ${UI}`; ctx.fillText(n, W / 2, 200 + i * 78); });
    }),
    spanish: poster('#fff3e0', (ctx, W) => {
      ptitle(ctx, W, '¡HOLA!', 110, '#d35400');
      ctx.fillStyle = '#1b1f3b'; ctx.textAlign = 'center';
      [['Buenos días', 'Good morning'], ['Gracias', 'Thank you'], ['Por favor', 'Please'], ['¿Qué tal?', "What's up?"], ['Hasta luego', 'See you later']].forEach(([a, b], i) => {
        ctx.font = `600 36px ${UI}`; ctx.fillText(a, W / 2, 210 + i * 92);
        ctx.font = `30px ${HAND}`; ctx.fillStyle = '#d35400'; ctx.fillText(b, W / 2, 246 + i * 92); ctx.fillStyle = '#1b1f3b';
      });
    }),
    numeros: poster('#e8f6ef', (ctx, W) => {
      ptitle(ctx, W, 'LOS NÚMEROS', 72, '#16a085');
      ctx.fillStyle = '#1b1f3b'; ctx.textAlign = 'left';
      ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'].forEach((n, i) => {
        ctx.font = `600 34px ${UI}`; ctx.fillText(`${i + 1}  ${n}`, i < 5 ? 60 : 280, 220 + (i % 5) * 92);
      });
    }),
    myplate: poster('#fffbea', (ctx, W) => {
      ptitle(ctx, W, 'EAT SMART', 90, '#27ae60');
      const parts = [['Fruits', '#e63946'], ['Veggies', '#2a9d8f'], ['Grains', '#f4a261'], ['Protein', '#8e44ad']];
      parts.forEach(([n, col], i) => {
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(W / 2, 380);
        ctx.arc(W / 2, 380, 180, (i / 4) * TAU - Math.PI / 2, ((i + 1) / 4) * TAU - Math.PI / 2); ctx.closePath(); ctx.fill();
        const a = ((i + 0.5) / 4) * TAU - Math.PI / 2;
        ctx.fillStyle = '#fff'; ctx.font = `600 30px ${UI}`; ctx.textAlign = 'center';
        ctx.fillText(n, W / 2 + Math.cos(a) * 100, 390 + Math.sin(a) * 100);
      });
      ctx.fillStyle = '#2d7dd2'; ctx.beginPath(); ctx.arc(W - 90, 610, 44, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `600 24px ${UI}`; ctx.fillText('Milk', W - 90, 618);
    }),
    teamwork: poster('#1c2d66', (ctx, W) => {
      ptitle(ctx, W, 'TEAMWORK', 92, '#ffc72c');
      ctx.fillStyle = '#f08a24'; ctx.beginPath(); ctx.arc(W / 2, 360, 130, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#1b1f3b'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(W / 2, 360, 130, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W / 2 - 130, 360); ctx.lineTo(W / 2 + 130, 360); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W / 2, 230); ctx.lineTo(W / 2, 490); ctx.stroke();
      ctx.beginPath(); ctx.arc(W / 2 - 190, 360, 130, -0.6, 0.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(W / 2 + 190, 360, 130, Math.PI - 0.6, Math.PI + 0.6); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = `600 34px ${UI}`; ctx.fillText('makes the dream work', W / 2, 610);
    }),
  };
}

/** A canvas texture used for 3D text on a mesh that is drawn every frame (e.g. scoreboards). */
export function makeCanvasTexture(w, h) {
  const c = cvs(w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { canvas: c, ctx: c.getContext('2d'), texture: t };
}
