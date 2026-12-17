import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pushReading, tracePaths, tracePoint } from './trace.ts';

const G = { width: 200, height: 100, maxCents: 50, maxPoints: 11 };
const p = (cents) => ({ cents, status: 'green' });

test('pushReading keeps the newest readings and does not change the old list', () => {
  const first = [p(1), p(2)];
  const next = pushReading(first, p(3), 3);
  assert.equal(next.length, 3);
  assert.equal(first.length, 2);
  const capped = pushReading(next, p(4), 3);
  assert.deepEqual(capped.map((x) => x.cents), [2, 3, 4]);
});

test('0 cents is in the middle, flat is left and sharp is right', () => {
  assert.equal(tracePoint(0, 0, 1, G).x, 100);
  assert.equal(tracePoint(-50, 0, 1, G).x, 0);
  assert.equal(tracePoint(50, 0, 1, G).x, 200);
  assert.equal(tracePoint(-25, 0, 1, G).x, 50);
});

test('readings beyond the edge stay at the edge', () => {
  assert.equal(tracePoint(-400, 0, 1, G).x, 0);
  assert.equal(tracePoint(400, 0, 1, G).x, 200);
});

test('the newest reading is at the top and older ones are lower', () => {
  assert.equal(tracePoint(0, 4, 5, G).y, 0);
  assert.equal(tracePoint(0, 3, 5, G).y, 10);
  assert.equal(tracePoint(0, 0, 5, G).y, 40);
});

test('a reading with no note breaks the line', () => {
  const paths = tracePaths([p(0), p(10), { cents: null, status: 'gray' }, p(-10), p(0)], G);
  assert.equal(paths.length, 2);
  assert.ok(paths[0].startsWith('M 100.0 40.0 L 120.0 30.0'));
  assert.ok(paths[1].startsWith('M 80.0 10.0 L 100.0 0.0'));
});

test('a single reading is drawn as a dot and an empty history draws nothing', () => {
  assert.deepEqual(tracePaths([p(0)], G), ['M 100.0 0.0 L 100.0 0.0']);
  assert.deepEqual(tracePaths([], G), []);
  assert.deepEqual(tracePaths([{ cents: null, status: 'gray' }], G), []);
});
