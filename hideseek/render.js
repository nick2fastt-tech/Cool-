// node render.js events <out.json>
// node render.js frames <outDir> <start> <end> [q=2] [sub=8]
// node render.js stills <outDir> <q> <sub> <frame...>
// node render.js eval '<js expression>'
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const LAYOUT = (process.argv.find(x => x.startsWith('--layout=')) || '--layout=horizontal').split('=')[1];
async function open(q, sub) {
  const V = LAYOUT === 'vertical';
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: Math.round((V ? 1080 : 1920) * q), height: Math.round((V ? 1920 : 1080) * q) }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('[pageerror]', e.message));
  page.on('console', m => { if (m.type() === 'error') console.error('[console]', m.text()); });
  await page.goto('file://' + path.join(__dirname, 'index.html') + `?q=${q}&sub=${sub}&layout=${LAYOUT}` + (process.env.EXTRA ? '&' + process.env.EXTRA : ''));
  await page.waitForFunction(() => window.READY === true || window.ERROR, null, { timeout: 120000 });
  const err = await page.evaluate(() => window.ERROR); if (err) throw new Error(err);
  return { browser, page };
}
(async () => {
  const [mode, ...a] = process.argv.slice(2).filter(x => !x.startsWith('--'));
  if (mode === 'events') {
    const { browser, page } = await open(0.25, 1);
    fs.writeFileSync(a[0], await page.evaluate(() => JSON.stringify(window.CUES, null, 1))); await browser.close();
  } else if (mode === 'eval') {
    const { browser, page } = await open(0.25, 1);
    console.log(await page.evaluate(e => JSON.stringify(eval(e)), a[0])); await browser.close();
  } else if (mode === 'frames') {
    const [out, start, end, q = '2', sub = '8'] = a; fs.mkdirSync(out, { recursive: true });
    const { browser, page } = await open(+q, +sub);
    for (let f = +start; f < +end; f++) { await page.evaluate(i => window.renderFrame(i), f); await page.screenshot({ path: path.join(out, `f${String(f).padStart(4, '0')}.png`) }); }
    await browser.close();
  } else if (mode === 'stills') {
    const [out, q, sub, ...frames] = a; fs.mkdirSync(out, { recursive: true });
    const { browser, page } = await open(+q, +sub);
    for (const f of frames) { await page.evaluate(i => window.renderFrame(i), +f); await page.screenshot({ path: path.join(out, `s${String(f).padStart(4, '0')}.png`) }); }
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
