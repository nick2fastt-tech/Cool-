// Gameplay mechanics with real touch input: joystick, look, walls, stairs, slopes, doors,
// sitting, the upstairs hallway and the elevator.
const { launch, url, signUp, playGrade, checker, finish } = require('./helpers.cjs');
const base = process.argv[2] || 'http://localhost:5173/';

(async () => {
  const { browser, ctx, page, problems } = await launch({ dpr: 1 });
  const cdp = await ctx.newCDPSession(page);
  const { fails, check } = checker();
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const state = () => page.evaluate(() => { const p = window.__SL.play.player; return { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, seat: !!p.seat, zone: window.__SL.play.zone }; });
  const ff = (s) => page.evaluate((s) => window.__SL.play.fastForward(s), s);
  const tp = (...a) => page.evaluate((a) => window.__SL.play.teleport(...a), a);

  try {
    await page.goto(url(base, 'debug&fixedres&noannounce&time=10:05:00'), { waitUntil: 'domcontentloaded' });
    await signUp(page, { gender: 'male', prefix: 'mech' });
    await playGrade(page, 7);

    const joy = await page.$eval('#joystick', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; });
    const pushJoy = async (dx, dy) => { await touch('touchStart', [{ x: joy.x, y: joy.y, id: 1 }]); await touch('touchMove', [{ x: joy.x + dx * joy.r, y: joy.y + dy * joy.r, id: 1 }]); };
    const releaseJoy = () => touch('touchEnd', []);

    // 1. eye height for a 5'9" student
    await tp(26, 16.5, 0);
    const eye = await page.evaluate(() => window.__SL.game.camera.position.y);
    check('eye height (male 5\'9")', Math.abs(eye - 1.753 * 0.936) < 0.05, eye.toFixed(2) + ' m');

    // 2. joystick walks forward (yaw 0 = north / -Z)
    let a = await state();
    await pushJoy(0, -1);
    await ff(1.5);
    let b = await state();
    await releaseJoy();
    await ff(0.3);
    check('joystick moves forward', a.z - b.z > 3, `dz=${(a.z - b.z).toFixed(2)}`);
    const knobBack = await page.$eval('.joy-knob', (e) => e.style.transform);
    check('joystick knob springs back', /translate\(0px, 0px\)/.test(knobBack), knobBack);

    // 3. drag on the screen to look around
    a = await state();
    await touch('touchStart', [{ x: 600, y: 200, id: 2 }]);
    for (let i = 1; i <= 5; i++) await touch('touchMove', [{ x: 600 - i * 30, y: 200, id: 2 }]);
    await touch('touchEnd', []);
    await ff(0.1);
    b = await state();
    check('drag to look turns the camera', Math.abs(b.yaw - a.yaw) > 0.3, `dyaw=${(b.yaw - a.yaw).toFixed(2)}`);

    // 4. joystick + look at the same time (multi-touch)
    a = await state();
    await touch('touchStart', [{ x: joy.x, y: joy.y, id: 1 }]);
    await touch('touchMove', [{ x: joy.x, y: joy.y - joy.r, id: 1 }]);
    await touch('touchStart', [{ x: joy.x, y: joy.y - joy.r, id: 1 }, { x: 600, y: 200, id: 2 }]);
    await touch('touchMove', [{ x: joy.x, y: joy.y - joy.r, id: 1 }, { x: 520, y: 200, id: 2 }]);
    await ff(1);
    await touch('touchEnd', []);
    b = await state();
    check('walk and look at the same time', Math.hypot(b.x - a.x, b.z - a.z) > 1.5 && Math.abs(b.yaw - a.yaw) > 0.1);

    // 5. walls stop you (corridor north wall / lockers)
    await tp(5, 0, 0);
    await pushJoy(0, -1);
    await ff(3);
    await releaseJoy();
    b = await state();
    check('lockers/walls block walking', b.z > -1.5, `z=${b.z.toFixed(2)}`);

    // 6. closed classroom door blocks, open door lets you in
    await tp(10.6, -0.6, 0);
    await pushJoy(0, -1);
    await ff(2);
    await releaseJoy();
    b = await state();
    check('closed door blocks', b.z > -2.0, `z=${b.z.toFixed(2)}`);
    await page.tap('#btnUse');
    await ff(1);
    await pushJoy(0, -1);
    await ff(2);
    await releaseJoy();
    b = await state();
    check('open door lets you in (Room 101)', b.zone === 'r101', b.zone);

    // 7. sit down with the Use button, stand back up
    await tp(8.7, -6.0, Math.PI / 2, -0.1);
    await ff(0.2);
    await page.evaluate(() => { const p = window.__SL.play; const s = p.freeSeatNear(4); p.lookAt(s.x, s.y, s.z); });
    await ff(0.2);
    const label = await page.$eval('#useLabel', (e) => e.textContent);
    await page.tap('#btnUse');
    await ff(1);
    b = await state();
    check('Use = sit down', b.seat, `label="${label}"`);
    const status = await page.$eval('#chipStatus', (e) => e.textContent);
    await page.tap('#btnUse');
    await ff(1);
    b = await state();
    check('Use again = stand up', !b.seat);
    console.log('       status while seated:', status);

    // 8. grand staircase to the 2nd floor
    await tp(21.2, 13.8, 0);
    await pushJoy(0, -1);
    await ff(4);
    await releaseJoy();
    b = await state();
    check('stairs lead to the 2nd floor', b.y > 3.9 && b.zone === 'floor2', `y=${b.y.toFixed(2)} zone=${b.zone}`);
    // the upstairs hallway goes all the way to the gym doors
    await tp(26, 0.6, -Math.PI / 2, 0, 4.0);
    await pushJoy(0, -1);
    await ff(4);
    await releaseJoy();
    b = await state();
    check('walk down the upstairs hallway', b.x > 36 && b.y > 3.9 && b.zone === 'floor2', `x=${b.x.toFixed(2)} y=${b.y.toFixed(2)}`);
    // elevator: call it, step in, ride down
    await tp(57.4, -0.8, 0, -0.05, 4.0);
    await page.evaluate(() => { const P = window.__SL.play; const it = P.inter.items.find((i) => i.type === 'elevatorCall' && i.floor === 2); P.use(it); });
    await ff(7);
    await tp(58.0, -3.4, Math.PI, 0, 4.0);
    await page.evaluate(() => { const P = window.__SL.play; P.use(P.elevator.panelItem); });
    await ff(7);
    b = await state();
    check('the elevator rides to the 1st floor', b.y < 0.2 && b.zone === 'elev', `y=${b.y.toFixed(2)} zone=${b.zone}`);
    await pushJoy(0, -1);
    await ff(2);
    await releaseJoy();
    b = await state();
    check('walk out of the elevator', b.zone === 'corridor' && b.z > -1.9, `z=${b.z.toFixed(2)} zone=${b.zone}`);

    // 9. auditorium aisle slopes down toward the stage
    await tp(9.0, 3.2, Math.PI);
    await pushJoy(0, -1);
    await ff(3.2);
    await releaseJoy();
    b = await state();
    check('auditorium floor slopes down', b.y < -0.5 && b.zone === 'r102', `y=${b.y.toFixed(2)} z=${b.z.toFixed(2)}`);

    // 10. exits are locked
    await tp(1.2, 0, Math.PI / 2);
    await ff(0.2);
    const exitLabel = await page.$eval('#useLabel', (e) => e.textContent);
    await page.tap('#btnUse');
    await ff(0.3);
    const toast = await page.$$eval('.toast span', (els) => els.map((e) => e.textContent).join(' | '));
    check('exit doors are locked', /Locked/.test(exitLabel) && /can't leave school/.test(toast), exitLabel);
  } catch (e) {
    problems.push('[test] ' + e.message);
  }
  await finish(browser, fails, problems);
})();
