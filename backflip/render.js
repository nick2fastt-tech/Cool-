// node render.js <outDir> [q=2] [start] [end]   (q=2 -> 2160x3840)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const [outDir, q = '2', start, end] = process.argv.slice(2);
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080 * +q, height: 1920 * +q }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error(e.message));
  await page.goto('file://' + path.join(__dirname, 'backflip.html') + `?q=${q}`);
  await page.waitForFunction(() => window.READY === true);
  const n = await page.evaluate(() => window.NFRAMES);
  for (let f = +(start || 0); f < +(end || n); f++) {
    await page.evaluate(i => window.renderFrame(i), f);
    await page.screenshot({ path: path.join(outDir, `f${String(f).padStart(4, '0')}.png`) });
  }
  await browser.close();
})();
