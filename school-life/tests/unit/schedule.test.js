import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getScheduleState, dayPeriods, formatTime, formatCountdown, ordinal, minutesToDate, SCHOOL_START, SCHOOL_END, ANNOUNCEMENTS_MIN } from '../../src/core/schedule.js';
import { GameClock } from '../../src/core/clock.js';
import { GRADE_SCHEDULES, ROOMS, roomLabel } from '../../src/config.js';

const t = (h, m, s = 0) => h * 60 + m + s / 60;
const fmt = (min) => formatTime(minutesToDate(min));

test('school starts at 8:00 AM and the demo day ends at 12:52 PM', () => {
  assert.equal(fmt(SCHOOL_START), '8:00 AM');
  assert.equal(fmt(SCHOOL_END), '12:52 PM');
});

test('30-minute classes, a 60-minute lunch in 5th period and a 45-minute 8th period', () => {
  const rows = dayPeriods(7);
  assert.equal(rows.length, 8);
  const times = rows.map((r) => `${fmt(r.startMin)}-${fmt(r.endMin)}`);
  assert.deepEqual(times, [
    '8:00 AM-8:30 AM', '8:31 AM-9:01 AM', '9:02 AM-9:32 AM', '9:33 AM-10:03 AM',
    '10:04 AM-11:04 AM', '11:05 AM-11:35 AM', '11:36 AM-12:06 PM', '12:07 PM-12:52 PM',
  ]);
  const lens = rows.map((r) => r.endMin - r.startMin);
  assert.deepEqual(lens, [30, 30, 30, 30, 60, 30, 30, 45]);
  assert.equal(rows[4].cls, 'Lunch');
  assert.equal(rows[4].lunch, true);
});

test('late 15 minutes after each class starts (but never late for lunch)', () => {
  const rows = dayPeriods(9);
  assert.equal(fmt(rows[0].lateMin), '8:15 AM');
  assert.equal(fmt(rows[1].lateMin), '8:46 AM');
  assert.equal(getScheduleState(t(8, 14, 59), 9).late, false);
  assert.equal(getScheduleState(t(8, 15), 9).late, true);
  assert.equal(getScheduleState(t(10, 40), 9).late, false, 'lunch');
  assert.equal(getScheduleState(t(11, 25), 9).late, true, '6th period after 11:20');
});

test('phases through the day', () => {
  let s = getScheduleState(t(8, 0), 6);
  assert.equal(s.phase, 'class');
  assert.equal(s.period, 1);
  assert.equal(s.cls, 'Homeroom');
  assert.equal(s.msLeft, 30 * 60000);
  s = getScheduleState(t(8, 30, 20), 6);
  assert.equal(s.phase, 'passing');
  assert.equal(s.period, 2, 'during the break it points at the next class');
  assert.equal(s.cls, 'English');
  assert.equal(Math.round(s.msToBell / 1000), 40, 'bell at 8:31');
  s = getScheduleState(t(8, 31), 6);
  assert.equal(s.phase, 'class');
  assert.equal(s.period, 2);
  s = getScheduleState(t(10, 30), 6);
  assert.equal(s.cls, 'Lunch');
  assert.equal(s.where, 'Cafeteria');
  s = getScheduleState(t(12, 30), 6);
  assert.equal(s.phase, 'class');
  assert.equal(s.period, 8);
  assert.equal(s.cls, 'Library');
  assert.equal(getScheduleState(t(12, 52), 6).phase, 'after');
  assert.equal(getScheduleState(t(7, 59), 6).phase, 'before');
});

test('the clock goes up 1 minute every 60 seconds, starting at 8:00', () => {
  const c = new GameClock();
  c.reset();
  assert.equal(formatTime(c.date()), '8:00 AM');
  c.advance(59);
  assert.equal(formatTime(c.date()), '8:00 AM');
  c.advance(1);
  assert.equal(formatTime(c.date()), '8:01 AM');
  c.advance(30 * 60);
  assert.equal(formatTime(c.date()), '8:31 AM');
  assert.equal(getScheduleState(c.minutes, 7).period, 2);
});

test('announcements are at 8:45, during 2nd period', () => {
  assert.equal(fmt(ANNOUNCEMENTS_MIN), '8:45 AM');
  assert.equal(getScheduleState(ANNOUNCEMENTS_MIN, 8).period, 2);
});

test('every grade has 8 distinct classes with lunch 5th and one gym class', () => {
  for (const g of [6, 7, 8, 9]) {
    const names = GRADE_SCHEDULES[g].map((r) => r[0]);
    assert.equal(names.length, 8);
    assert.equal(new Set(names).size, 8, 'grade ' + g);
    assert.equal(names[4], 'Lunch');
    assert.ok(names.includes('Gym'));
    for (const [, room] of GRADE_SCHEDULES[g]) assert.ok(ROOMS[room], 'room ' + room);
  }
  assert.equal(roomLabel(107), 'Room 107');
  assert.equal(roomLabel(210), 'Gym');
});

test('formatting helpers', () => {
  assert.equal(fmt(t(0, 5)), '12:05 AM');
  assert.equal(fmt(t(12, 0)), '12:00 PM');
  assert.equal(formatCountdown(61000), '1:01');
  assert.equal(formatCountdown(0), '0:00');
  assert.deepEqual([1, 2, 3, 4, 6, 11, 12, 13, 21, 22].map(ordinal), ['1st', '2nd', '3rd', '4th', '6th', '11th', '12th', '13th', '21st', '22nd']);
});
