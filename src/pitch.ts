// Pitch detection with the YIN algorithm (de Cheveigné & Kawahara, 2002).

const MIN_HZ = 50;
const MAX_HZ = 1500;
/** How clearly periodic a sound must be to count as a note (YIN threshold = 1 - clarity). */
export const MIN_CLARITY = 0.85;
const THRESHOLD = 1 - MIN_CLARITY;
// -60 dB. A phone microphone hears a fading note well below -40 dB; noise is rejected by the clarity check, not by this gate.
const SILENCE_RMS = 0.001;
/** The frequency of A4 that the notes are measured against. */
export const REFERENCE_HZ = 440;
const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export type Analysis = {
  /** Fundamental frequency in Hz, or null when no note was found. */
  hz: number | null;
  /** Root mean square level of the samples, 0 to 1. */
  level: number;
  /** How clearly periodic the sound is, 0 to 1. A clean note is close to 1. */
  clarity: number;
  /** Why there is no note: too quiet, or no clear pitch. */
  reason: 'ok' | 'quiet' | 'unclear';
};

/** Looks for a pitch and reports what it measured, so a missing note can be explained. */
export function analyze(samples: Float32Array, sampleRate: number): Analysis {
  const half = Math.floor(samples.length / 2);

  let energy = 0;
  for (let i = 0; i < samples.length; i++) energy += samples[i] * samples[i];
  const level = Math.sqrt(energy / samples.length);
  if (level < SILENCE_RMS) return { hz: null, level, clarity: 0, reason: 'quiet' };

  const minLag = Math.max(2, Math.floor(sampleRate / MAX_HZ));
  const maxLag = Math.min(half - 1, Math.ceil(sampleRate / MIN_HZ));

  // Cumulative mean normalised difference: 0 means a perfect repeat at that lag.
  const diff = new Float32Array(maxLag + 1);
  diff[0] = 1;
  let sum = 0;
  let best = 1;
  for (let lag = 1; lag <= maxLag; lag++) {
    let d = 0;
    for (let i = 0; i < half; i++) {
      const delta = samples[i] - samples[i + lag];
      d += delta * delta;
    }
    sum += d;
    diff[lag] = sum > 0 ? (d * lag) / sum : 1;
    if (lag >= minLag && diff[lag] < best) best = diff[lag];
  }
  const clarity = Math.max(0, 1 - best);

  // The first dip below the threshold avoids picking an octave too low.
  let lag = minLag;
  while (lag <= maxLag && diff[lag] >= THRESHOLD) lag++;
  if (lag > maxLag) return { hz: null, level, clarity, reason: 'unclear' };
  while (lag < maxLag && diff[lag + 1] < diff[lag]) lag++;

  // Fit a parabola around the dip for sub-sample precision.
  let period = lag;
  if (lag < maxLag) {
    const a = diff[lag - 1];
    const b = diff[lag];
    const c = diff[lag + 1];
    const curve = a - 2 * b + c;
    if (curve > 0) period += (a - c) / (2 * curve);
  }
  return { hz: sampleRate / period, level, clarity, reason: 'ok' };
}

/** Returns the fundamental frequency in Hz, or null for silence and noise. */
export function detectPitch(samples: Float32Array, sampleRate: number): number | null {
  return analyze(samples, sampleRate).hz;
}

/** Name of the nearest note, without the octave: "A", "C♯", ... */
export function noteName(hz: number, a4 = REFERENCE_HZ): string {
  const midi = Math.round(69 + 12 * Math.log2(hz / a4));
  return NOTE_NAMES[((midi % 12) + 12) % 12];
}
