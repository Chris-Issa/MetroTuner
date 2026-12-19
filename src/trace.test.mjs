import assert from 'node:assert/strict';
import { test } from 'node:test';
import { centsToX, gridLines, pushReading, traceSegments } from './trace.ts';

const G = { width: 300, height: 100, maxCents: 50, inset: 50, pixelsPerSecond: 20 };
const p = (time, cents, status = 'green') => ({ time, cents, status });

test('0 cents is in the middle, flat left, sharp right, and far off stays at the end', () => {
  assert.equal(centsToX(0, G), 150);
  assert.equal(centsToX(-50, G), 50);
  assert.equal(centsToX(25, G), 200);
  assert.equal(centsToX(900, G), 250);
});

test('pushReading drops old readings and does not change the old list', () => {
  const old = [p(0, 1), p(1000, 2)];
  const next = pushReading(old, p(2500, 3), 2000);
  assert.deepEqual(next.map((x) => x.cents), [2, 3]);
  assert.equal(old.length, 2);
});

test('a reading moves down at a fixed speed as time passes', () => {
  assert.equal(traceSegments([p(1000, 0)], 1000, G)[0].d, 'M 150.0 0.0 L 150.0 0.0');
  assert.equal(traceSegments([p(1000, 0)], 3000, G)[0].d, 'M 150.0 40.0 L 150.0 40.0');
});

test('each colour is its own joined piece', () => {
  const pieces = traceSegments([p(0, 0), p(1000, 2), p(2000, 6, 'yellow'), p(3000, 30, 'red')], 3000, G);
  assert.deepEqual(pieces.map((s) => s.status), ['green', 'yellow', 'red']);
  assert.ok(pieces[1].d.startsWith('M 154.0 40.0 L 162.0 20.0'), pieces[1].d);
  assert.ok(pieces[2].d.startsWith('M 162.0 20.0 L 210.0 0.0'), pieces[2].d);
});

test('a reading with no note leaves a gap', () => {
  const pieces = traceSegments([p(0, 0), p(1000, null, 'gray'), p(2000, 0)], 2000, G);
  assert.equal(pieces.length, 2);
  assert.ok(pieces[1].d.startsWith('M 150.0 0.0'));
});

test('the grid moves down with time', () => {
  assert.deepEqual(gridLines(5000, G), [0, 20, 40, 60, 80, 100]);
  assert.deepEqual(gridLines(5500, G), [10, 30, 50, 70, 90]);
});
