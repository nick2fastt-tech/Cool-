'use strict';
// ---------------------------------------------------------------- tablet + video app screen (drawn in tablet-local units)
const FONT = 'InterX, sans-serif';

function drawThumbnail(c, w, h) {
  const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, '#4fb0ff'); g.addColorStop(0.55, '#c4e8ff'); g.addColorStop(0.56, '#86d477'); g.addColorStop(1, '#3a9443');
  c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h);
  const sx = w * 0.3, sy = -h * 0.2, sg = c.createRadialGradient(sx, sy, 0, sx, sy, h * 0.32);
  sg.addColorStop(0, 'rgba(255,244,180,0.95)'); sg.addColorStop(1, 'rgba(255,244,180,0)'); c.fillStyle = sg; circ(c, sx, sy, h * 0.32); c.fill();
  c.fillStyle = '#ffe36b'; circ(c, sx, sy, h * 0.1); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.96)';
  for (const [x, y, s] of [[-0.3, -0.24, 1], [0.04, -0.3, 0.75]]) for (const [dx, dy, r] of [[0, 0, 0.07], [0.055, 0.012, 0.055], [-0.055, 0.016, 0.05], [0.02, -0.04, 0.05]]) { circ(c, (x + dx * s) * w, (y + dy * s) * h * 1.4, r * s * h); c.fill(); }
  c.fillStyle = '#4fae4f'; c.beginPath(); c.ellipse(-w * 0.22, h * 0.24, w * 0.42, h * 0.22, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#61c25c'; c.beginPath(); c.ellipse(w * 0.32, h * 0.33, w * 0.42, h * 0.19, 0, 0, Math.PI * 2); c.fill();
  // a tiny stickman mid-backflip on the hill
  c.save(); c.translate(-w * 0.2, -h * 0.06); c.rotate(-2.2); c.strokeStyle = '#111'; c.fillStyle = '#111'; c.lineCap = 'round'; c.lineWidth = h * 0.016;
  circ(c, 0, -h * 0.07, h * 0.026); c.fill(); line(c, [0, -h * 0.045], [0, h * 0.02]);
  line(c, [0, -h * 0.03], [h * 0.035, -h * 0.06]); line(c, [0, -h * 0.03], [-h * 0.035, -h * 0.055]);
  line(c, [0, h * 0.02], [h * 0.03, h * 0.035]); line(c, [h * 0.03, h * 0.035], [h * 0.02, h * 0.07]); line(c, [0, h * 0.02], [-h * 0.02, h * 0.06]);
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = h * 0.01; c.beginPath(); c.arc(-w * 0.2, -h * 0.04, h * 0.13, Math.PI * 0.9, Math.PI * 1.6); c.stroke();
  // title + duration
  c.font = `800 ${h * 0.088}px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillText('Funniest Moments 2026', -w / 2 + h * 0.07 + 1.2, -h / 2 + h * 0.15 + 1.2);
  c.fillStyle = '#fff'; c.fillText('Funniest Moments 2026', -w / 2 + h * 0.07, -h / 2 + h * 0.15);
  rr(c, w / 2 - h * 0.3, h / 2 - h * 0.2, h * 0.24, h * 0.1, h * 0.02); c.fillStyle = 'rgba(0,0,0,0.78)'; c.fill();
  c.fillStyle = '#fff'; c.font = `800 ${h * 0.06}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('12:47', w / 2 - h * 0.18, h / 2 - h * 0.148);
}

function drawWifiError(c, w, h, s) {
  c.save(); c.translate(s.shake * h * 0.05, -h * 0.03); c.scale(s.pop, s.pop);
  const cy = h * 0.03;
  c.lineCap = 'round'; c.strokeStyle = '#fff'; c.lineWidth = h * 0.034;
  for (const r of [0.075, 0.14, 0.205]) { c.beginPath(); c.arc(0, cy, h * r, -Math.PI * 0.76, -Math.PI * 0.24); c.stroke(); }
  c.fillStyle = '#fff'; circ(c, 0, cy, h * 0.026); c.fill();
  c.strokeStyle = 'rgba(20,20,20,0.9)'; c.lineWidth = h * 0.07; line(c, [-h * 0.17, -h * 0.2], [h * 0.17, h * 0.07]);
  c.strokeStyle = '#ff4747'; c.lineWidth = h * 0.04; line(c, [-h * 0.17, -h * 0.2], [h * 0.17, h * 0.07]);
  c.fillStyle = '#fff'; c.font = `700 ${h * 0.08}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('No internet connection', 0, h * 0.18);
  const bw = w * 0.36, bh = h * 0.12, by = h * 0.34 - bh / 2;
  rr(c, -bw / 2, by, bw, bh, bh / 2); c.fillStyle = `rgba(255,255,255,${0.1 + 0.4 * s.btn})`; c.fill();
  c.lineWidth = h * 0.011; c.strokeStyle = 'rgba(255,255,255,0.9)'; c.stroke();
  c.fillStyle = '#fff'; c.font = `700 ${h * 0.062}px ${FONT}`; c.fillText('Tap to retry', 0, h * 0.34 + h * 0.004);
  c.restore();
}

function drawScreen(c, w, h, t) {
  c.save(); rr(c, -w / 2, -h / 2, w, h, 5); c.clip();
  drawThumbnail(c, w, h);
  const s = screenState(t);
  if (s.thumb) {
    const k = 1 - 0.14 * s.press;
    c.save(); c.scale(k, k); c.fillStyle = 'rgba(0,0,0,0.58)'; circ(c, 0, 0, h * 0.17); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-h * 0.055, -h * 0.095); c.lineTo(h * 0.105, 0); c.lineTo(-h * 0.055, h * 0.095); c.closePath(); c.fill(); c.restore();
  } else {
    c.fillStyle = `rgba(8,8,10,${s.dim})`; c.fillRect(-w / 2, -h / 2, w, h);
    if (s.spin) {
      c.lineCap = 'round'; c.lineWidth = h * 0.028; c.strokeStyle = 'rgba(255,255,255,0.18)'; circ(c, 0, 0, h * 0.11); c.stroke();
      c.strokeStyle = '#fff'; c.beginPath(); c.arc(0, 0, h * 0.11, t * 8, t * 8 + 1.5 + Math.sin(t * 5) * 0.8); c.stroke();
    }
    if (s.err) drawWifiError(c, w, h, s);
  }
  // progress bar
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(-w / 2, h / 2 - 5, w, 3); c.fillStyle = '#ff2b2b'; c.fillRect(-w / 2, h / 2 - 5, w * 0.025, 3);
  // touch ripples
  for (let i = 0; i < TAPS.length; i++) {
    const u = t - TAPS[i]; if (u < 0 || u > 0.4) continue;
    const [x, y] = tapUV(i).map((v, j) => v * (j ? h : w));
    c.fillStyle = `rgba(255,255,255,${0.35 * (1 - u / 0.12)})`; if (u < 0.12) { circ(c, x, y, h * 0.05); c.fill(); }
    c.strokeStyle = `rgba(255,255,255,${0.75 * (1 - u / 0.4)})`; c.lineWidth = h * 0.012; circ(c, x, y, h * (0.04 + 0.32 * u)); c.stroke();
  }
  c.restore();
}

function drawTabletBody(c, t) {
  const w = TAB_W, h = TAB_H, b = BEZ;
  rr(c, -w / 2 - b - 3, -h / 2 - b + 4, w + 2 * b, h + 2 * b, 22); c.fillStyle = '#44474d'; c.fill();   // side edge (thickness)
  const g = c.createLinearGradient(0, -h / 2 - b, 0, h / 2 + b); g.addColorStop(0, '#2a2c31'); g.addColorStop(1, '#131417');
  rr(c, -w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b, 20); c.fillStyle = g; c.fill(); c.lineWidth = 1.6; c.strokeStyle = '#5b5e66'; c.stroke();
  c.fillStyle = '#060607'; circ(c, -w / 2 - b / 2, 0, 2.4); c.fill(); c.fillStyle = 'rgba(90,130,210,0.55)'; circ(c, -w / 2 - b / 2 - 0.5, -0.5, 0.9); c.fill();
  drawScreen(c, w, h, t);
  c.save(); rr(c, -w / 2, -h / 2, w, h, 5); c.clip();
  c.fillStyle = 'rgba(255,255,255,0.07)'; c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(-w * 0.04, -h / 2); c.lineTo(-w * 0.3, h / 2); c.lineTo(-w / 2, h / 2); c.closePath(); c.fill();
  c.restore();
}
