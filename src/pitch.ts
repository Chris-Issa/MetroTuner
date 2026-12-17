// Pitch detection with the YIN algorithm (de Cheveigné & Kawahara, 2002).

const MIN_HZ = 50;
const MAX_HZ = 1500;
const THRESHOLD = 0.15;
const SILENCE_RMS = 0.01;
const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/** Returns the fundamental frequency in Hz, or null for silence and noise. */
export function detectPitch(samples: Float32Array, sampleRate: number): number | null {
  const half = Math.floor(samples.length / 2);

  let energy = 0;
  for (let i = 0; i < samples.length; i++) energy += samples[i] * samples[i];
  if (Math.sqrt(energy / samples.length) < SILENCE_RMS) return null;

  const minLag = Math.max(2, Math.floor(sampleRate / MAX_HZ));
  const maxLag = Math.min(half - 1, Math.ceil(sampleRate / MIN_HZ));

  // Cumulative mean normalised difference: 0 means a perfect repeat at that lag.
  const diff = new Float32Array(maxLag + 1);
  diff[0] = 1;
  let sum = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let d = 0;
    for (let i = 0; i < half; i++) {
      const delta = samples[i] - samples[i + lag];
      d += delta * delta;
    }
    sum += d;
    diff[lag] = sum > 0 ? (d * lag) / sum : 1;
  }

  // The first dip below the threshold avoids picking an octave too low.
  let lag = minLag;
  while (lag <= maxLag && diff[lag] >= THRESHOLD) lag++;
  if (lag > maxLag) return null;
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
  return sampleRate / period;
}

/** Name of the nearest note, without the octave: "A", "C♯", ... */
export function noteName(hz: number, a4 = 440): string {
  const midi = Math.round(69 + 12 * Math.log2(hz / a4));
  return NOTE_NAMES[((midi % 12) + 12) % 12];
}
