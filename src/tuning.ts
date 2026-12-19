import { REFERENCE_HZ } from './pitch.ts';

// Turns a stream of pitch readings into what the tuner screen shows:
// the note, how many cents off it is, a colour and a direction.

export type Zone = 'green' | 'yellow' | 'red';
export type Status = Zone | 'gray';
export type Direction = 'flat' | 'sharp';

export type TuningOptions = {
  a4: number;
  /** Within this many cents the note is in tune (green). */
  tolerance: number;
  /** Up to this many cents off is yellow; beyond it is red. */
  yellowLimit: number;
  /** A colour only changes once the note is this far past a limit, so it does not flash. */
  hysteresis: number;
  /** The middle value of this many readings is used, so a single stray reading changes nothing. */
  medianWindow: number;
  /** Weight of the newest reading in the smoothed cents, 0 to 1 (1 = no smoothing). */
  smoothing: number;
  /** Readings are ignored for this long after a note starts (a pluck goes sharp first). */
  settleMs: number;
  /** A jump of exactly one octave must hold for this many readings before it is shown. */
  octaveConfirm: number;
};

export const DEFAULT_OPTIONS: TuningOptions = {
  a4: REFERENCE_HZ,
  tolerance: 2,
  yellowLimit: 10,
  hysteresis: 0.5,
  medianWindow: 5,
  smoothing: 0.15,
  settleMs: 200,
  octaveConfirm: 3,
};

const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export type NoteReading = { midi: number; name: string; cents: number; targetHz: number };

/** The nearest note to a frequency, and how many cents the frequency is above (+) or below (-) it. */
export function pitchToNote(hz: number, a4 = REFERENCE_HZ): NoteReading {
  const exact = 69 + 12 * Math.log2(hz / a4);
  const midi = Math.round(exact);
  return {
    midi,
    name: NOTE_NAMES[((midi % 12) + 12) % 12],
    cents: (exact - midi) * 100,
    targetHz: a4 * Math.pow(2, (midi - 69) / 12),
  };
}

export type TunerState = {
  status: Status;
  /** Name of the note, or null when nothing is heard. Shown in gray while the note settles. */
  note: string | null;
  midi: number | null;
  /** Smoothed cents off the note, or null when nothing is heard. */
  cents: number | null;
  targetHz: number | null;
  /** Which way to tune; only set in the yellow and red states. */
  direction: Direction | null;
  noteStartedAt: number | null;
  /** The last raw cents of the current note, for the median. */
  recent: number[];
  octaveCandidate: { midi: number; count: number } | null;
};

export const INITIAL_STATE: TunerState = {
  status: 'gray',
  note: null,
  midi: null,
  cents: null,
  targetHz: null,
  direction: null,
  noteStartedAt: null,
  recent: [],
  octaveCandidate: null,
};

/** The colour for a number of cents, given the previous colour (see `hysteresis`). */
export function zoneFor(cents: number, previous: Zone | null, o: TuningOptions = DEFAULT_OPTIONS): Zone {
  const off = Math.abs(cents);
  const greenLimit = previous === 'green' ? o.tolerance + o.hysteresis : previous === null ? o.tolerance : o.tolerance - o.hysteresis;
  const yellowLimit =
    previous === 'yellow' ? o.yellowLimit + o.hysteresis : previous === 'red' ? o.yellowLimit - o.hysteresis : o.yellowLimit;
  if (off <= greenLimit) return 'green';
  if (off <= yellowLimit) return 'yellow';
  return 'red';
}

/** One step: the previous state, a new reading (null = quiet or not sure) and the time in ms. */
export function nextState(previous: TunerState, hz: number | null, now: number, o: TuningOptions = DEFAULT_OPTIONS): TunerState {
  if (hz === null) return INITIAL_STATE;

  const reading = pitchToNote(hz, o.a4);

  // A decaying low string can suddenly sound an octave up (its second harmonic). Wait for it to hold.
  if (previous.midi !== null && Math.abs(reading.midi - previous.midi) === 12) {
    const count = previous.octaveCandidate?.midi === reading.midi ? previous.octaveCandidate.count + 1 : 1;
    if (count < o.octaveConfirm) return { ...previous, octaveCandidate: { midi: reading.midi, count } };
  }

  const sameNote = previous.midi === reading.midi && previous.noteStartedAt !== null;
  // A new note starts from its own reading, so the old note's cents do not drag across.
  const noteStartedAt = sameNote ? previous.noteStartedAt! : now;
  const note = { note: reading.name, midi: reading.midi, targetHz: reading.targetHz, noteStartedAt, octaveCandidate: null };

  // Skip the attack entirely: it moves neither the needle nor the trace, and is not smoothed in.
  if (now - noteStartedAt < o.settleMs) return { ...note, status: 'gray', cents: null, recent: [], direction: null };

  const before = sameNote ? previous.cents : null;
  const recent = [...(sameNote ? previous.recent : []), reading.cents].slice(-o.medianWindow);
  const median = [...recent].sort((a, b) => a - b)[Math.floor(recent.length / 2)];
  const cents = before === null ? reading.cents : before + o.smoothing * (median - before);
  const base = { ...note, cents, recent };

  const zone = zoneFor(cents, previous.status === 'gray' ? null : previous.status, o);
  return { ...base, status: zone, direction: zone === 'green' ? null : cents < 0 ? 'flat' : 'sharp' };
}
