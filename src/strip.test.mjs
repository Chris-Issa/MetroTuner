import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stripMarks } from './strip.ts';

const named = (pitch) => stripMarks(pitch, 300, 100).filter((m) => m.name);

test('an in-tune A has its name under the middle line, G♯ left and A♯ right', () => {
  const marks = named(69);
  assert.deepEqual(marks.map((m) => m.name), ['G♯', 'A', 'A♯']);
  assert.deepEqual(marks.map((m) => Math.round(m.x)), [50, 150, 250]);
});

test('a sharp note puts its name left of the middle line, a flat one right of it', () => {
  assert.ok(named(69.2).find((m) => m.name === 'A').x < 150);
  assert.ok(named(68.8).find((m) => m.name === 'A').x > 150);
});

test('there is a tick every 10 cents', () => {
  const marks = stripMarks(69, 100, 100);
  assert.equal(marks.length, 11);
  assert.deepEqual(marks.slice(0, 2).map((m) => Math.round(m.x)), [0, 10]);
});
