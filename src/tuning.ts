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
  /** Up to this many cents off is yellow (drawn orange); beyond it is red. */
  yellowLimit: number;
  /** A colour only changes once the note is this far past a limit, so it does not flash. */
  hysteresis: number;
  /** The middle value of this many readings is used, so stray readings change nothing. */
  medianWindow: number;
  /** Weight of the newest value in the smoothed cents, 0 to 1 (1 = no smoothing). */
  smoothing: number;
  /** A different note must be heard this many times in a row before it replaces the current one. */
  noteConfirm: number;
  /** If the same note is back within this time after a gap, the smoothing carries on. */
  resumeMs: number;
};

export const DEFAULT_OPTIONS: TuningOptions = {
  a4: REFERENCE_HZ,
  tolerance: 2,
  yellowLimit: 10,
  hysteresis: 0.5,
  medianWindow: 7,
  smoothing: 0.1,
  noteConfirm: 3,
  resumeMs: 500,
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

type Memory = { midi: number; cents: number; recent: number[]; lostAt: number };

export type TunerState = {
  status: Status;
  /** Name of the note, or null when nothing is heard. */
  note: string | null;
  midi: number | null;
  /** Smoothed cents off the note, or null when nothing is heard. */
  cents: number | null;
  targetHz: number | null;
  /** Which way to tune; only set in the yellow and red states. */
  direction: Direction | null;
  /** The last raw cents of the current note, for the median. */
  recent: number[];
  /** Another note that was heard but has not held long enough yet. */
  candidate: { midi: number; count: number } | null;
  /** The note from before a gap. It is not shown, only used if the same note returns. */
  memory: Memory | null;
};

export const INITIAL_STATE: TunerState = {
  status: 'gray',
  note: null,
  midi: null,
  cents: null,
  targetHz: null,
  direction: null,
  recent: [],
  candidate: null,
  memory: null,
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
  if (hz === null) {
    const memory =
      previous.midi !== null ? { midi: previous.midi, cents: previous.cents!, recent: previous.recent, lostAt: now } : previous.memory;
    return { ...INITIAL_STATE, memory };
  }

  const reading = pitchToNote(hz, o.a4);
  const recentMemory = previous.memory && now - previous.memory.lostAt <= o.resumeMs ? previous.memory : null;
  const from = previous.midi !== null ? { midi: previous.midi, cents: previous.cents!, recent: previous.recent } : recentMemory;

  // A stray reading of another note (a pluck, a harmonic an octave up) is ignored.
  if (from && from.midi !== reading.midi) {
    const count = previous.candidate?.midi === reading.midi ? previous.candidate.count + 1 : 1;
    if (count < o.noteConfirm) return { ...previous, candidate: { midi: reading.midi, count } };
  }

  const before = from && from.midi === reading.midi ? from : null;
  const recent = [...(before ? before.recent : []), reading.cents].slice(-o.medianWindow);
  const median = [...recent].sort((a, b) => a - b)[Math.floor(recent.length / 2)];
  // Until there are enough readings the median alone is used, so a sharp first reading is soon gone.
  const settled = before !== null && before.recent.length >= o.medianWindow;
  const cents = settled ? before.cents + o.smoothing * (median - before.cents) : median;

  const zone = zoneFor(cents, previous.status === 'gray' ? null : previous.status, o);
  return {
    status: zone,
    note: reading.name,
    midi: reading.midi,
    cents,
    targetHz: reading.targetHz,
    direction: zone === 'green' ? null : cents < 0 ? 'flat' : 'sharp',
    recent,
    candidate: null,
    memory: null,
  };
}
