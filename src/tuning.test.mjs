import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_OPTIONS, INITIAL_STATE, nextState, pitchToNote, zoneFor } from './tuning.ts';

const hzAt = (cents, base = 440) => base * Math.pow(2, cents / 1200);
const NO_SMOOTHING = { ...DEFAULT_OPTIONS, smoothing: 1, medianWindow: 1, stableReadings: 1 };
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
  const smoothed = { ...DEFAULT_OPTIONS, stableReadings: 1 };
  const e = run(Array(20).fill(hzAt(-8, 82.41)), smoothed);
  assert.equal(e[19].note, 'E');
  const a = nextState(e[19], hzAt(2, 110), 2000, smoothed);
  assert.equal(a.note, 'A');
  assert.ok(Math.abs(a.cents - 2) < 1e-6, `first A reading is mixed with E: ${a.cents}`);
  const steady = run(Array(30).fill(hzAt(-8)), smoothed);
  assert.ok(Math.abs(steady[29].cents + 8) < 0.01, 'smoothing converges to the real value');
});

test('smoothing damps a wobbling reading', () => {
  const wobble = Array.from({ length: 20 }, (_, i) => hzAt(i % 2 ? -4 : 4));
  const raw = run(wobble, NO_SMOOTHING).map((s) => Math.abs(s.cents));
  const smooth = run(wobble, { ...DEFAULT_OPTIONS, stableReadings: 1 }).map((s) => Math.abs(s.cents));
  assert.ok(Math.max(...smooth.slice(10)) < Math.max(...raw) / 2);
});

test('an octave jump must hold for several readings before it is shown', () => {
  const low = run(Array(5).fill(110), { ...NO_SMOOTHING, octaveConfirm: 3 });
  const after = run([220, 220], { ...NO_SMOOTHING, octaveConfirm: 3 }, low[4], 500);
  assert.equal(after[0].midi, low[4].midi, 'first octave reading is held back');
  assert.equal(after[1].midi, low[4].midi, 'second is too');
  const third = nextState(after[1], 220, 700, { ...NO_SMOOTHING, octaveConfirm: 3 });
  assert.equal(third.midi, low[4].midi + 12, 'third accepts the new octave');
  const noise = run([220, 110, 220, 110], { ...NO_SMOOTHING, octaveConfirm: 3 }, low[4], 500);
  assert.equal(noise[3].midi, low[4].midi, 'a jump that does not hold never shows');
});

// Readings 43 ms apart, as on the phone. Each is [cents or null, level].
const feed = (items, state = INITIAL_STATE, t0 = 0) => {
  const states = [];
  let now = t0;
  for (const [cents, level = 0.1] of items) {
    state = nextState(state, cents === null ? null : hzAt(cents), (now += 43), DEFAULT_OPTIONS, level);
    states.push(state);
  }
  return states;
};

test('a wobbly attack is not shown; the note appears once it holds still', () => {
  const states = feed([[35], [24], [15], [8], [3], [1], [1], [0]]);
  assert.ok(states.slice(0, 7).every((s) => s.cents === null && s.status === 'gray' && s.direction === null));
  assert.equal(states[0].note, 'A');
  assert.equal(states[7].status, 'green', 'four readings within 5 cents: 3, 1, 1, 0');
  assert.ok(Math.abs(states[7].cents) < 2, `${states[7].cents}`);
});

test('a clean note appears on the fourth reading', () => {
  const states = feed([[0], [0.5], [-0.5], [0]]);
  assert.equal(states[2].cents, null);
  assert.equal(states[3].status, 'green');
});

test('a note that never holds still is shown after half a second', () => {
  const states = feed(Array.from({ length: 14 }, (_, i) => [i % 2 ? 15 : -15]));
  assert.equal(states[10].cents, null);
  assert.ok(states[13].cents !== null);
});

test('missed readings do not restart the wait', () => {
  const items = Array.from({ length: 60 }, (_, i) => [(i + 1) % 5 === 0 ? null : 0]);
  const states = feed(items);
  const shown = states.slice(5).filter((s) => s.cents !== null).length;
  assert.equal(shown, items.slice(5).filter(([c]) => c !== null).length, 'every heard reading is drawn');
  assert.equal(states[9].cents, null, 'the miss itself draws nothing');
});

test('after a long silence the same note waits again', () => {
  const first = feed([[0], [0], [0], [0]]);
  const silence = feed(Array(20).fill([null]), first[3], 200);
  assert.equal(feed([[0]], silence[19], 2000)[0].cents, null);
});

test('a second pluck keeps the needle still until the pitch settles again', () => {
  const ringing = feed(Array(10).fill([0, 0.05]));
  const again = feed([[30, 0.2], [18, 0.2], [2, 0.18], [1, 0.16], [1, 0.14], [0, 0.12]], ringing[9], 500);
  assert.ok(again.slice(0, 4).every((s) => s.cents === ringing[9].cents && s.status === 'green'), `${again.map((s) => s.cents)}`);
  assert.equal(again[5].settled, true);
  assert.ok(Math.abs(again[5].cents) < 1, `attack was mixed in: ${again[5].cents}`);
});

test('a single stray reading does not move the needle', () => {
  const states = run([0, 0, 0, 0, 0, 35, 0, 0].map((c) => hzAt(c)), { ...DEFAULT_OPTIONS, stableReadings: 1 });
  assert.ok(states.every((s) => Math.abs(s.cents) < 0.01 && s.status === 'green'));
});

test('a jittery note stays steady, and a real change still arrives within a second', () => {
  const options = { ...DEFAULT_OPTIONS, stableReadings: 1 };
  const jitter = run([0, 6, -5, 4, -6, 5, -4, 6, -5, 3, -6, 5, -4, 6, -3].map((c) => hzAt(c)), options);
  assert.ok(jitter.slice(5).every((s) => Math.abs(s.cents) < 3), `${jitter.map((s) => s.cents.toFixed(1))}`);
  const turned = run(Array(23).fill(hzAt(20)), options, jitter[14], 1000);
  assert.ok(Math.abs(turned[22].cents - 20) < 1.5, `${turned[22].cents}`);
});
