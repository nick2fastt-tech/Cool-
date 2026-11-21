// Shared helpers for the browser tests (Playwright + SwiftShader).
const path = require('path');
const fs = require('fs');

function loadPlaywright() {
  try {
    return require('playwright');
  } catch (e) {
    return require(process.env.PW_PATH || '/opt/node-tools/node_modules/playwright');
  }
}

// The only console message we tolerate: a SwiftShader driver note that even an empty WebGL page logs.
const IGNORE = [/GPU stall due to ReadPixels/];

async function launch({ width = 844, height = 390, dpr = 1, mobile = true } = {}) {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => {
    const t = m.type();
    if ((t === 'error' || t === 'warning') && !IGNORE.some((r) => r.test(m.text()))) problems.push(`[console.${t}] ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}\n${(e.stack || '').split('\n').slice(0, 4).join('\n')}`));
  return { browser, ctx, page, problems };
}

function url(base, query) {
  return base + (base.includes('?') ? '&' : '?') + query;
}

/** Create a School Life account through the ID card (like a player), then wait for the 3D school. */
async function signUp(page, { gender = 'male', prefix = 'test' } = {}) {
  await page.waitForSelector('#screen-auth:not(.hidden) .idcard', { timeout: 30000 });
  await page.fill('#authEmail', `${prefix}.${Date.now()}@gmail.com`);
  await page.fill('#authPass', 'pass1234');
  await page.fill('#authConfirm', 'pass1234');
  await page.click(`[data-gender="${gender}"]`);
  await page.click('#authSubmit');
  await page.waitForSelector('#lockContinue', { timeout: 20000 });
  await page.click('#lockContinue');
  await page.waitForSelector('#letterOk, #screen-menu:not(.hidden)');
  if (await page.$('#letterOk')) await page.click('#letterOk');
  await page.waitForSelector('#screen-menu:not(.hidden)');
  await page.waitForFunction(() => window.__SL && window.__SL.ready === true, null, { timeout: 240000 });
}

/** Press Play and pick a grade. */
async function playGrade(page, grade) {
  await page.click('#btnPlay', { force: true });
  await page.waitForSelector('#screen-grade:not(.hidden)');
  await page.waitForTimeout(500);
  await page.click(`[data-grade="${grade}"]`, { force: true });
  await page.waitForSelector('#hud:not(.hidden)', { timeout: 30000 });
  await page.waitForTimeout(600);
}

function checker() {
  const fails = [];
  const check = (name, ok, info) => {
    console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined && info !== '' ? '  ' + info : ''));
    if (!ok) fails.push(name);
  };
  return { fails, check };
}

function outDir(arg) {
  const d = arg || path.resolve(__dirname, '../../screenshots/tmp');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

async function finish(browser, fails, problems) {
  console.log(`\n${fails.length} failed checks, ${problems.length} console problems`);
  for (const p of problems.slice(0, 12)) console.log('  ', p);
  await browser.close();
  process.exit(fails.length || problems.length ? 1 : 0);
}

module.exports = { loadPlaywright, launch, url, signUp, playGrade, checker, outDir, finish, IGNORE };
