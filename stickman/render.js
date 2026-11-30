// Drives stickman.js in headless Chromium.
//   node render.js events <out.json>
//   node render.js frames <outDir> <start> <end> [q=2] [sub=5]
//   node render.js stills <outDir> <q> <sub> <frame> [frame...]
// add --layout=vertical to any command for the 9:16 Shorts version
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const LAYOUT = (process.argv.find(x => x.startsWith('--layout=')) || '--layout=wide').split('=')[1];
async function open(q, sub) {
  const vert = LAYOUT === 'vertical';
  const W = Math.round((vert ? 1080 : 1920) * q), H = Math.round((vert ? 1920 : 1080) * q);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('[pageerror]', e.message));
  page.on('console', m => { if (m.type() === 'error') console.error('[console]', m.text()); });
  await page.goto('file://' + path.join(__dirname, 'index.html') + `?q=${q}&sub=${sub}&layout=${LAYOUT}`);
  await page.waitForFunction(() => window.READY === true || window.ERROR, null, { timeout: 120000 });
  const err = await page.evaluate(() => window.ERROR);
  if (err) throw new Error(err);
  return { browser, page };
}

(async () => {
  const [mode, ...a] = process.argv.slice(2).filter(x => !x.startsWith('--'));
  if (mode === 'events') {
    const { browser, page } = await open(0.25, 1);
    fs.writeFileSync(a[0], await page.evaluate(() => JSON.stringify(window.EVENTS, null, 1)));
    await browser.close();
  } else if (mode === 'frames') {
    const [outDir, start, end, q = '2', sub = '5'] = a;
    fs.mkdirSync(outDir, { recursive: true });
    const { browser, page } = await open(parseFloat(q), parseInt(sub, 10));
    const t0 = Date.now();
    for (let f = +start; f < +end; f++) {
      await page.evaluate(fr => window.renderFrame(fr), f);
      await page.screenshot({ path: path.join(outDir, `f${String(f).padStart(4, '0')}.png`) });
      if ((f - start) % 30 === 0) console.log(`frame ${f} (${((Date.now() - t0) / (f - start + 1) / 1000).toFixed(2)} s/frame)`);
    }
    await browser.close();
  } else if (mode === 'stills') {
    const [outDir, q, sub, ...frames] = a;
    fs.mkdirSync(outDir, { recursive: true });
    const { browser, page } = await open(parseFloat(q), parseInt(sub, 10));
    for (const f of frames) {
      await page.evaluate(fr => window.renderFrame(fr), +f);
      await page.screenshot({ path: path.join(outDir, `still_${String(f).padStart(4, '0')}.png`) });
    }
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
