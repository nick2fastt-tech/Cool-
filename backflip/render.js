// node render.js frames <outDir> [q=2] [start] [end]      render PNG frames
// node render.js cues <out.json>                          export sound cues + duration
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const [mode, out, q = '2', start, end] = process.argv.slice(2);
  const qq = mode === 'cues' ? 0.25 : +q;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: Math.round(1920 * qq), height: Math.round(1080 * qq) }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error(e.message));
  await page.goto('file://' + path.join(__dirname, 'backflip.html') + `?q=${qq}`);
  await page.waitForFunction(() => window.READY === true);
  if (mode === 'cues') {
    fs.writeFileSync(out, JSON.stringify(await page.evaluate(() => ({ dur: window.NFRAMES / 60, cues: window.CUES })), null, 1));
  } else {
    fs.mkdirSync(out, { recursive: true });
    const n = await page.evaluate(() => window.NFRAMES);
    for (let f = +(start || 0); f < Math.min(n, +(end || n)); f++) {
      await page.evaluate(i => window.renderFrame(i), f);
      await page.screenshot({ path: path.join(out, `f${String(f).padStart(4, '0')}.png`) });
    }
  }
  await browser.close();
})();
