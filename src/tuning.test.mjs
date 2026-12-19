import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_OPTIONS, INITIAL_STATE, nextState, pitchToNote, zoneFor } from './tuning.ts';

const hzAt = (cents, base = 440) => base * Math.pow(2, cents / 1200);
const NO_SMOOTHING = { ...DEFAULT_OPTIONS, smoothing: 1, medianWindow: 1, noteConfirm: 1 };
const run = (readings, options = NO_SMOOTHING, start = INITIAL_STATE, t0 = 0) => {
  let state = start;
  let now = t0;
  const states = [];
  for (const hz of readings) {
    state = nextState(state, hz, (now += 43), options);
    states.push(state);
  }
  return states;
};

test('pitchToNote: name, cents and target frequency', () => {
  const a = pitchToNote(440);
  assert.equal(a.name, 'A');
  assert.ok(Math.abs(a.cents) < 1e-9 && Math.abs(a.targetHz - 440) < 1e-9);
  const sharp = pitchToNote(hzAt(12));
  assert.equal(sharp.name, 'A');
  assert.ok(Math.abs(sharp.cents - 12) < 1e-6);
  const flat = pitchToNote(hzAt(-20, 110));
  assert.equal(flat.name, 'A');
  assert.ok(Math.abs(flat.cents + 20) < 1e-6 && Math.abs(flat.targetHz - 110) < 1e-9);
  assert.equal(pitchToNote(hzAt(60)).name, 'A♯');
  assert.ok(pitchToNote(hzAt(60)).cents < 0, 'past +50 cents is the next note, and flat of it');
});

test('zones: green within 2 cents, orange to 10, red beyond', () => {
  assert.equal(zoneFor(0, null), 'green');
  assert.equal(zoneFor(1.9, null), 'green');
  assert.equal(zoneFor(-2, null), 'green');
  assert.equal(zoneFor(2.1, null), 'yellow');
  assert.equal(zoneFor(-10, null), 'yellow');
  assert.equal(zoneFor(10.1, null), 'red');
  assert.equal(zoneFor(-40, null), 'red');
});

test('hysteresis: a note bouncing around 2 cents does not flash', () => {
  const zones = run([1.9, 2.1, 1.9, 2.2, 2.4, 2.6, 2.1, 1.9, 1.6, 1.4, 1.9].map((c) => hzAt(c))).map((s) => s.status);
  assert.deepEqual(zones, ['green', 'green', 'green', 'green', 'green', 'yellow', 'yellow', 'yellow', 'yellow', 'green', 'green']);
});

test('hysteresis: the same at 10 cents between yellow and red', () => {
  const zones = run([9.9, 10.2, 10.4, 10.6, 10.1, 9.8, 9.6, 9.4].map((c) => hzAt(c))).map((s) => s.status);
  assert.deepEqual(zones, ['yellow', 'yellow', 'yellow', 'red', 'red', 'red', 'red', 'yellow']);
});

test('direction is only shown when yellow or red', () => {
  const [green, flatYellow, sharpRed] = run([hzAt(1), hzAt(-6), hzAt(25)]);
  assert.equal(green.direction, null);
  assert.equal(flatYellow.status, 'yellow');
  assert.equal(flatYellow.direction, 'flat');
  assert.equal(sharpRed.status, 'red');
  assert.equal(sharpRed.direction, 'sharp');
});

test('quiet or unsure goes gray with no note and no direction', () => {
  const states = run([hzAt(-25), null, hzAt(0)]);
  assert.equal(states[0].status, 'red');
  assert.deepEqual([states[1].status, states[1].note, states[1].cents, states[1].direction], ['gray', null, null, null]);
  assert.equal(states[2].status, 'green');
});

test('smoothing restarts when the nearest note changes', () => {
  const e = run(Array(20).fill(hzAt(-8, 82.41)), DEFAULT_OPTIONS);
  const a = run(Array(3).fill(hzAt(2, 110)), DEFAULT_OPTIONS, e[19], 2000);
  assert.equal(a[2].note, 'A');
  assert.ok(Math.abs(a[2].cents - 2) < 1e-6, `mixed with E: ${a[2].cents}`);
});

test('the first reading of a note shows at once', () => {
  const [first] = run([hzAt(4)], DEFAULT_OPTIONS);
  assert.equal(first.note, 'A');
  assert.equal(first.status, 'yellow');
});

test('a sharp attack is gone after a few readings', () => {
  const states = run([30, 18, 1, 1, 1].map((c) => hzAt(c)), DEFAULT_OPTIONS);
  assert.ok(Math.abs(states[4].cents - 1) < 1e-6, `${states[4].cents}`);
});

test('stray readings do not move the needle: a few cents off, another note, or an octave up', () => {
  const steady = run(Array(10).fill(hzAt(0)), DEFAULT_OPTIONS);
  for (const stray of [hzAt(35), hzAt(0, 523.25), hzAt(0, 880)]) {
    const after = run([stray, stray, hzAt(0)], DEFAULT_OPTIONS, steady[9], 500);
    assert.ok(after.every((s) => s.note === 'A' && Math.abs(s.cents) < 0.01 && s.status === 'green'));
  }
});

test('after a short gap the same note carries on smoothly', () => {
  const steady = run(Array(10).fill(hzAt(0)), DEFAULT_OPTIONS);
  const [gap, back] = run([null, hzAt(30)], DEFAULT_OPTIONS, steady[9], 500);
  assert.deepEqual([gap.status, gap.note, gap.cents], ['gray', null, null]);
  assert.ok(Math.abs(back.cents) < 0.01, `${back.cents}`);
  const later = nextState(gap, hzAt(30), 5000);
  assert.ok(Math.abs(later.cents - 30) < 1e-6, 'after a long gap it starts fresh');
});

test('a jittery note stays steady, and a real change still arrives', () => {
  const jitter = run([0, 6, -5, 4, -6, 5, -4, 6, -5, 3, -6, 5, -4, 6, -3].map((c) => hzAt(c)), DEFAULT_OPTIONS);
  assert.ok(jitter.slice(7).every((s) => Math.abs(s.cents) < 3), `${jitter.map((s) => s.cents.toFixed(1))}`);
  const turned = run(Array(35).fill(hzAt(20)), DEFAULT_OPTIONS, jitter[14], 1000);
  assert.ok(Math.abs(turned[34].cents - 20) < 1.5, `${turned[34].cents}`);
});
