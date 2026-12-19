import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze, detectPitch, noteName } from './pitch.ts';

const RATE = 48000;
const tone = (hz, harmonics = [1]) =>
  Float32Array.from({ length: 4096 }, (_, i) =>
    harmonics.reduce((s, amp, h) => s + 0.3 * amp * Math.sin((2 * Math.PI * hz * (h + 1) * i) / RATE), 0),
  );
const centsOff = (got, want) => Math.abs(1200 * Math.log2(got / want));

test('pure tones across the range are within 1 cent', () => {
  for (const hz of [55, 82.41, 110, 196, 329.63, 440, 880, 1318.5]) {
    const got = detectPitch(tone(hz), RATE);
    assert.ok(got && centsOff(got, hz) < 1, `${hz} Hz -> ${got}`);
  }
});

test('strong harmonics do not cause an octave error', () => {
  const got = detectPitch(tone(82.41, [0.4, 1, 0.6]), RATE);
  assert.ok(got && centsOff(got, 82.41) < 2, `${got}`);
});

test('silence and noise give no pitch', () => {
  assert.equal(detectPitch(new Float32Array(4096), RATE), null);
  let seed = 1;
  const noise = Float32Array.from({ length: 4096 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5);
  assert.equal(detectPitch(noise, RATE), null);
});

test('note names', () => {
  assert.equal(noteName(440), 'A');
  assert.equal(noteName(261.63), 'C');
  assert.equal(noteName(277.18), 'C♯');
  assert.equal(noteName(82.41), 'E');
  assert.equal(noteName(445), 'A');
  assert.equal(noteName(27.5), 'A');
});

test('a played note is named correctly', () => {
  for (const [hz, name] of [[82.41, 'E'], [110, 'A'], [146.83, 'D'], [196, 'G'], [246.94, 'B'], [329.63, 'E']]) {
    const got = detectPitch(tone(hz, [1, 0.5, 0.25]), RATE);
    assert.ok(got, `${hz} Hz not detected`);
    assert.equal(noteName(got), name);
  }
});

test('analyze explains why there is no note', () => {
  const quiet = analyze(new Float32Array(4096), RATE);
  assert.equal(quiet.reason, 'quiet');
  assert.equal(quiet.hz, null);

  let seed = 1;
  const noise = Float32Array.from({ length: 4096 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5);
  const unclear = analyze(noise, RATE);
  assert.equal(unclear.reason, 'unclear');
  assert.ok(unclear.level > 0.01 && unclear.clarity < 0.85, `${unclear.level} ${unclear.clarity}`);

  const good = analyze(tone(220), RATE);
  assert.equal(good.reason, 'ok');
  assert.ok(good.clarity > 0.95 && good.level > 0.1, `${good.level} ${good.clarity}`);
});

test('a quiet note (-50 dB) is still detected, but background hiss is not a note', () => {
  const quietNote = Float32Array.from(tone(196), (v) => v * 0.01);
  const result = analyze(quietNote, RATE);
  assert.equal(result.reason, 'ok');
  assert.ok(result.hz && centsOff(result.hz, 196) < 1, `${result.hz}`);

  let seed = 7;
  const hiss = Float32Array.from({ length: 4096 }, () => (((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5) * 0.004);
  assert.equal(detectPitch(hiss, RATE), null);
});
