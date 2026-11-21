// Your worksheet: notebook paper you can draw on (circle the answer!). The teacher reads
// what you circled when you show them your paper, and marks it with a red pen.
import { icon } from './icons.js';
import { LETTERS } from '../game/curriculum.js';

const W = 1000, H = 620;
const UI = 'Fredoka, "Trebuchet MS", sans-serif';
const HAND = '"Patrick Hand", "Comic Sans MS", cursive';
const TITLE = '"Luckiest Guy", Impact, sans-serif';

function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

export class Paper {
  constructor(root, audio) {
    this.audio = audio;
    const el = document.createElement('div');
    el.id = 'paperModal';
    el.className = 'hidden';
    el.innerHTML = `
      <div class="paper-wrap">
        <canvas class="paper-canvas" width="${W}" height="${H}" aria-label="Your paper"></canvas>
        <div class="paper-tools">
          <button class="ptool active" data-tool="pen" aria-label="Pencil">${icon('pencil')}<span>Pencil</span></button>
          <button class="ptool" data-tool="eraser" aria-label="Eraser">${icon('eraser')}<span>Eraser</span></button>
          <button class="ptool" data-tool="clear" aria-label="Clear">${icon('trash')}<span>Clear</span></button>
          <button class="ptool done" data-tool="done" aria-label="Done">${icon('check')}<span>Done</span></button>
        </div>
        <div class="paper-hint"></div>
      </div>`;
    root.appendChild(el);
    this.el = el;
    this.canvas = el.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.hint = el.querySelector('.paper-hint');
    this.tool = 'pen';
    this.sheet = null;
    this.drawing = null;
    this.onClose = null;
    this.bg = document.createElement('canvas');
    this.boxes = [];
    el.querySelectorAll('.ptool').forEach((b) => b.addEventListener('click', () => this.onTool(b.dataset.tool)));
    const pos = (e) => {
      const r = this.canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.sheet) return;
      e.preventDefault();
      this.canvas.setPointerCapture(e.pointerId);
      const p = pos(e);
      if (this.tool === 'eraser') {
        this.erase(p);
        this.drawing = { eraser: true, id: e.pointerId };
        return;
      }
      const stroke = [[Math.round(p.x), Math.round(p.y)]];
      this.sheet.strokes.push(stroke);
      this.drawing = { stroke, id: e.pointerId, last: p, n: 0 };
      this.render();
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.drawing || e.pointerId !== this.drawing.id) return;
      e.preventDefault();
      const p = pos(e);
      if (this.drawing.eraser) {
        this.erase(p);
        return;
      }
      const l = this.drawing.last;
      if ((p.x - l.x) ** 2 + (p.y - l.y) ** 2 < 4) return;
      this.drawing.stroke.push([Math.round(p.x), Math.round(p.y)]);
      this.drawing.last = p;
      if (++this.drawing.n % 6 === 0 && this.audio) this.audio.scribble();
      this.render();
    });
    const end = (e) => {
      if (!this.drawing || e.pointerId !== this.drawing.id) return;
      this.drawing = null;
      if (this.onChange) this.onChange();
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  get isOpen() {
    return !this.el.classList.contains('hidden');
  }

  /** sheet: { key, title, sub, kind: 'mc'|'free', questions, strokes, marks, reveal } */
  open(sheet, hint = '') {
    this.sheet = sheet;
    sheet.strokes = sheet.strokes || [];
    sheet.marks = sheet.marks || {};
    this.layout();
    this.hint.textContent = hint || (sheet.kind === 'mc' ? 'Circle your answers, then walk up to the teacher and tap USE to get them checked.' : 'Write your answer. When the teacher picks you, type it in the chat!');
    this.el.classList.remove('hidden');
    this.render();
  }

  close() {
    this.el.classList.add('hidden');
    const cb = this.onClose;
    this.onClose = null;
    if (cb) cb();
  }

  onTool(t) {
    if (this.audio) this.audio.click();
    if (t === 'done') return this.close();
    if (t === 'clear') {
      if (this.sheet) this.sheet.strokes.length = 0;
      this.render();
      if (this.onChange) this.onChange();
      return;
    }
    this.tool = t;
    this.el.querySelectorAll('.ptool').forEach((b) => b.classList.toggle('active', b.dataset.tool === t));
  }

  erase(p) {
    const s = this.sheet.strokes;
    for (let i = s.length - 1; i >= 0; i--) {
      if (s[i].some(([x, y]) => (x - p.x) ** 2 + (y - p.y) ** 2 < 400)) s.splice(i, 1);
    }
    this.render();
  }

  // ---------------------------------------------------------------- drawing the sheet
  layout() {
    const s = this.sheet;
    const c = this.bg;
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    // paper
    ctx.fillStyle = '#fffdf6';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(80,140,220,.25)';
    ctx.lineWidth = 1.5;
    for (let y = 92; y < H; y += 30) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(230,80,80,.45)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(62, 0); ctx.lineTo(62, H); ctx.stroke();
    ctx.fillStyle = '#e9e4d6';
    for (const y of [110, 310, 510]) { ctx.beginPath(); ctx.arc(28, y, 12, 0, Math.PI * 2); ctx.fill(); }
    // header
    ctx.fillStyle = '#1d2b5c';
    ctx.font = `24px ${HAND}`;
    ctx.textAlign = 'left';
    ctx.fillText('Name: ' + (s.name || ''), 80, 40);
    ctx.fillText('Class: ' + (s.cls || ''), 420, 40);
    ctx.fillText(s.date || '', 760, 40);
    ctx.fillStyle = '#e4572e';
    ctx.font = `30px ${TITLE}`;
    ctx.fillText(s.title || 'Worksheet', 80, 80);
    if (s.sub) {
      ctx.fillStyle = '#5b6170';
      ctx.font = `500 18px ${UI}`;
      ctx.fillText(s.sub, 80 + ctx.measureText(s.title || '').width * 0 + 330, 78);
    }
    this.boxes = [];
    if (s.kind === 'mc') {
      const n = s.questions.length;
      const cols = 2;
      const colW = 440;
      const rowH = n > 4 ? 172 : 250;
      s.questions.forEach((q, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const x0 = 80 + col * (colW + 20), y0 = 100 + row * rowH;
        ctx.fillStyle = '#1b1f3b';
        ctx.font = `600 21px ${UI}`;
        const lines = wrap(ctx, (i + 1) + '. ' + q.q, colW - 10);
        lines.slice(0, 3).forEach((ln, k) => ctx.fillText(ln, x0, y0 + 24 + k * 25));
        const cy0 = y0 + 30 + Math.min(lines.length, 3) * 25;
        const choices = [];
        q.c.forEach((ch, k) => {
          const bx = x0 + (k % 2) * 215, by = cy0 + Math.floor(k / 2) * 46;
          ctx.font = `500 20px ${UI}`;
          ctx.fillStyle = '#2b3144';
          const label = LETTERS[k] + ')  ' + ch;
          let size = 20;
          while (ctx.measureText(label).width > 200 && size > 12) { size -= 1; ctx.font = `500 ${size}px ${UI}`; }
          ctx.fillText(label, bx + 6, by + 27);
          choices.push({ x: bx, y: by, w: 208, h: 40 });
        });
        this.boxes.push({ x: x0 - 6, y: y0, w: colW, h: rowH - 8, choices });
      });
    } else {
      const q = s.questions[0];
      ctx.fillStyle = '#1b1f3b';
      ctx.font = `600 28px ${UI}`;
      wrap(ctx, q.q, 860).forEach((ln, k) => ctx.fillText(ln, 80, 136 + k * 34));
      ctx.fillStyle = '#8a8fa0';
      ctx.font = `20px ${HAND}`;
      ctx.fillText('My answer:', 80, 236);
      this.boxes.push({ x: 70, y: 100, w: 900, h: 500, choices: [] });
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(this.bg, 0, 0);
    const s = this.sheet;
    if (!s) return;
    // pencil strokes
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2a2f45';
    ctx.lineWidth = 3.2;
    for (const st of s.strokes) {
      ctx.beginPath();
      st.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (st.length === 1) ctx.lineTo(st[0][0] + 0.1, st[0][1]);
      ctx.stroke();
    }
    // teacher's red pen
    ctx.strokeStyle = '#d62828';
    ctx.fillStyle = '#d62828';
    ctx.lineWidth = 4;
    this.boxes.forEach((b, i) => {
      const mk = s.marks[i];
      if (mk === true || mk === false) {
        const x = b.x - 4, y = b.y + 20;
        ctx.beginPath();
        if (mk) { ctx.moveTo(x - 14, y); ctx.lineTo(x - 6, y + 10); ctx.lineTo(x + 10, y - 14); } else { ctx.moveTo(x - 12, y - 10); ctx.lineTo(x + 8, y + 10); ctx.moveTo(x + 8, y - 10); ctx.lineTo(x - 12, y + 10); }
        ctx.stroke();
      }
      if (s.reveal && s.kind === 'mc') {
        const q = s.questions[i];
        const c = b.choices[q.a];
        if (c) {
          ctx.beginPath();
          ctx.ellipse(c.x + c.w / 2 - 6, c.y + c.h / 2 + 2, c.w / 2 + 2, c.h / 2 + 4, -0.03, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    });
    if (s.score) {
      ctx.save();
      ctx.translate(890, 70);
      ctx.rotate(-0.12);
      ctx.font = `34px ${HAND}`;
      ctx.textAlign = 'center';
      ctx.fillText(s.score, 0, 0);
      ctx.beginPath();
      ctx.ellipse(0, -10, 58, 30, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- reading the answers
  /** For each question: choice index, null (blank) or 'ambiguous'. */
  detect(sheet = this.sheet) {
    if (!sheet) return [];
    if (sheet !== this.sheet) {
      const keep = this.sheet;
      this.sheet = sheet;
      this.layout();
      this.sheet = keep;
    }
    const strokes = sheet.strokes || [];
    return this.boxes.map((b) => {
      if (!b.choices.length) return null;
      const scores = b.choices.map((c) => {
        let sc = 0;
        const pad = 8;
        for (const st of strokes) {
          let inside = 0;
          let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
          for (const [x, y] of st) {
            if (x >= c.x - pad && x <= c.x + c.w + pad && y >= c.y - pad && y <= c.y + c.h + pad) inside++;
            minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y);
          }
          sc += inside;
          // a loop drawn around the choice (circle) counts a lot
          const cx = c.x + c.w * 0.3, cy = c.y + c.h / 2;
          const bw = maxx - minx, bh = maxy - miny;
          if (cx > minx && cx < maxx && cy > miny && cy < maxy && bw < c.w * 1.6 && bh < c.h * 2.2 && st.length > 6) sc += 25;
        }
        return sc;
      });
      let best = -1, bi = -1, second = 0;
      scores.forEach((v, i) => {
        if (v > best) { second = Math.max(second, best); best = v; bi = i; } else second = Math.max(second, v);
      });
      if (best < 4) return null;
      if (second > 0 && best < second * 1.6) return 'ambiguous';
      return bi;
    });
  }
}
