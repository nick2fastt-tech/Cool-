// The school clock: 8:00 start, +1 minute per 60 s, late at +15 min, bell at 8:31, a 60-minute
// lunch (no "late"), 8th period 12:07-12:52, then "Thanks for playing the Demo" and the menu.
const path = require('path');
const { launch, url, signUp, playGrade, checker, outDir, finish } = require('./helpers.cjs');
const base = process.argv[2] || 'http://localhost:5173/';
const out = outDir(process.argv[3]);

(async () => {
  const { browser, page, problems } = await launch({ dpr: 2 });
  const { fails, check } = checker();
  const chip = () => page.evaluate(() => ({
    time: document.getElementById('chipTime').textContent,
    left: document.getElementById('chipLeft').textContent,
    cls: document.getElementById('chipClass').textContent,
    status: document.getElementById('chipStatus').textContent,
    toasts: [...document.querySelectorAll('.toast span')].map((e) => e.textContent).join(' | '),
  }));
  const ff = (s) => page.evaluate((s) => window.__SL.play.fastForward(s), s);
  const setTime = (h, m, s = 0) => page.evaluate((v) => { window.__SL.game.clock.minutes = v; }, h * 60 + m + s / 60);
  const shot = (name) => page.screenshot({ path: path.join(out, name + '.png') });
  try {
    await page.goto(url(base, 'debug&fixedres&noannounce'), { waitUntil: 'domcontentloaded' });
    await signUp(page, { gender: 'female', prefix: 'clock' });
    await playGrade(page, 7);
    await ff(0.3);
    let c = await chip();
    check('school starts at 8:00 AM', c.time === '8:00 AM', c.time);
    check('1st period is Homeroom (7th grade, Room 103)', c.cls === 'P1 · Homeroom · Rm 103', c.cls);
    check('status says when you are late', /Go to Room 103 by 8:15 AM/.test(c.status), c.status);
    check('welcome message mentions 8:15', /Be there by 8:15 AM/.test(c.toasts), c.toasts.slice(0, 120));
    await shot('clock-1-start');
    await ff(60);
    c = await chip();
    check('60 seconds later it is 8:01 AM', c.time === '8:01 AM', c.time);

    await setTime(8, 14, 55);
    await ff(6);
    c = await chip();
    check('late at 8:15', /^LATE! Go to Room 103/.test(c.status) && /late for/.test(c.toasts), c.status);
    await page.evaluate(() => window.__SL.play.teleport(22.9, -3.4, Math.PI / 2 + 0.15, -0.12));
    await ff(0.5);
    c = await chip();
    check('arriving after 8:15 counts as late', /made it to/.test(c.toasts) && /[Ll]ate/.test(c.status), c.status);

    await setTime(8, 29, 57);
    await ff(4);
    c = await chip();
    check('class ends at 8:30, break until the bell', c.cls === 'Next: P2 · Math · Rm 101' && /^Bell in (0:5\d|1:00)$/.test(c.left), `${c.cls} / ${c.left}`);
    check('"class is over" message', /Class is over!/.test(c.toasts), c.toasts.slice(0, 100));
    await ff(60);
    c = await chip();
    check('the bell at 8:31 starts 2nd period', c.time === '8:31 AM' && c.cls === 'P2 · Math · Rm 101' && /Period 2/.test(c.toasts), `${c.time} ${c.cls}`);
    await shot('clock-2-bell-831');

    await setTime(10, 4, 0);
    await ff(0.5);
    c = await chip();
    check('5th period is a 60-minute lunch in the Cafeteria', c.cls === 'P5 · Lunch · Cafeteria' && /^(59|60):\d\d left$/.test(c.left), `${c.cls} / ${c.left}`);
    await setTime(10, 40, 0);
    await page.evaluate(() => window.__SL.play.teleport(26, 16.5, 0, 0, 0));
    await ff(1);
    c = await chip();
    check('nobody is "late" for lunch', !/LATE/.test(c.status), c.status);
    await setTime(11, 3, 57);
    await ff(4);
    c = await chip();
    check('lunch ends at 11:04, 6th period at 11:05', c.cls === 'Next: P6 · Photosynthesis · Rm 104', c.cls);

    await setTime(12, 7, 0);
    await ff(0.3);
    c = await chip();
    check('8th period starts at 12:07 and lasts 45 minutes', c.cls === 'P8 · Auditorium · Rm 102' && /^4[45]:\d\d left$/.test(c.left), `${c.cls} / ${c.left}`);
    await page.tap('#scheduleChip');
    await page.waitForTimeout(600);
    const rows = await page.$$eval('.prow .ptime', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
    check('schedule panel shows the day', rows[1].startsWith('8:31 AM – 9:01 AM') && rows[4].startsWith('10:04 AM – 11:04 AM') && rows[7].startsWith('12:07 PM – 12:52 PM'), rows[4] + ' | ' + rows[7]);
    await shot('clock-3-schedule');
    await page.tap('#schResume');

    await setTime(12, 51, 57);
    await ff(4);
    await page.waitForSelector('#modal-thanks:not(.hidden)', { timeout: 20000 });
    const thanks = await page.$eval('#modal-thanks h2', (e) => e.textContent);
    check('when 8th period ends: "Thanks for playing the Demo!"', /Thanks for playing the Demo/.test(thanks), thanks);
    await page.waitForTimeout(800);
    await shot('clock-4-thanks');
    await page.click('#thanksOk');
    await page.waitForTimeout(800);
    const menu = await page.evaluate(() => !document.getElementById('screen-menu').classList.contains('hidden') && document.getElementById('hud').classList.contains('hidden'));
    check('then back to the main menu', menu);
  } catch (e) {
    problems.push('[test] ' + e.message);
  }
  await finish(browser, fails, problems);
})();
