// Renders intro.html frame by frame, then encodes an MP4 with ffmpeg.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const FPS = 30, DURATION = 5;
const dir = __dirname;
const frames = path.join(process.argv[2] || path.join(dir, 'frames'));
fs.mkdirSync(frames, { recursive: true });

(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(dir, 'intro.html'));
  await page.evaluate(() => document.fonts.ready);
  const total = FPS * DURATION;
  for (let i = 0; i < total; i++) {
    await page.evaluate(t => window.render(t), i / FPS);
    await page.screenshot({ path: path.join(frames, `f${String(i).padStart(4, '0')}.png`) });
  }
  await browser.close();

  // click sound at 2.25s, soft pop when the comment bubble appears at 2.9s
  const out = path.join(dir, 'track-and-field-intro.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error',
    '-framerate', String(FPS), '-i', path.join(frames, 'f%04d.png'),
    '-f', 'lavfi', '-i', `aevalsrc='if(between(t,2.25,2.29),0.6*sin(2*PI*2200*t)*exp(-90*(t-2.25)),0)+if(between(t,2.9,3.05),0.35*sin(2*PI*(500+3000*(t-2.9))*t)*exp(-25*(t-2.9)),0)':s=44100:d=${DURATION}`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow',
    '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', out]);
  console.log('wrote', out);
})();
