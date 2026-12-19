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
  /** A new note is shown once this many readings in a row agree... */
  stableReadings: number;
  /** ...to within this many cents. */
  stableSpread: number;
  /** If they never agree, the note is shown after this long anyway. */
  maxSettleMs: number;
  /** If the same note is back within this time after a gap, it carries on where it was. */
  resumeMs: number;
  /** A level this many times higher than just before means the string was plucked again. */
  pluckRise: number;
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
  stableReadings: 4,
  stableSpread: 5,
  maxSettleMs: 500,
  resumeMs: 500,
  pluckRise: 2, // +6 dB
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

/** What is known about the note being heard. */
type Tracked = {
  midi: number;
  /** Smoothed cents off the note, or null while a new note has not settled. */
  cents: number | null;
  /** The last raw cents, for the median. */
  recent: number[];
  /** Raw cents collected while waiting for the note to settle. */
  probe: number[];
  settled: boolean;
  startedAt: number;
  /** Loudness of the last few readings. */
  levels: number[];
};

export type TunerState = {
  status: Status;
  /** Name of the note, or null when nothing is heard. */
  note: string | null;
  midi: number | null;
  cents: number | null;
  targetHz: number | null;
  /** Which way to tune; only set in the yellow and red states. */
  direction: Direction | null;
  recent: number[];
  probe: number[];
  settled: boolean;
  startedAt: number;
  levels: number[];
  octaveCandidate: { midi: number; count: number } | null;
  /** The note from before a gap. It is not shown, only used if the same note returns. */
  memory: (Tracked & { lostAt: number }) | null;
};

export const INITIAL_STATE: TunerState = {
  status: 'gray',
  note: null,
  midi: null,
  cents: null,
  targetHz: null,
  direction: null,
  recent: [],
  probe: [],
  settled: false,
  startedAt: 0,
  levels: [],
  octaveCandidate: null,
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

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** The last `stableReadings` agree with each other: the wobble of the attack is over. */
function isStable(probe: number[], o: TuningOptions): boolean {
  const last = probe.slice(-o.stableReadings);
  return last.length === o.stableReadings && Math.max(...last) - Math.min(...last) <= o.stableSpread;
}

/**
 * One step: the previous state, a new reading (null = quiet or not sure), the time in ms and
 * how loud the sound is (used to notice a second pluck).
 */
export function nextState(
  previous: TunerState,
  hz: number | null,
  now: number,
  o: TuningOptions = DEFAULT_OPTIONS,
  level = 0,
): TunerState {
  const current: Tracked | null =
    previous.midi === null
      ? null
      : {
          midi: previous.midi,
          cents: previous.cents,
          recent: previous.recent,
          probe: previous.probe,
          settled: previous.settled,
          startedAt: previous.startedAt,
          levels: previous.levels,
        };

  // A missed reading: show nothing, but remember the note in case it is right back.
  if (hz === null) return { ...INITIAL_STATE, memory: current ? { ...current, lostAt: now } : previous.memory };

  const reading = pitchToNote(hz, o.a4);
  const remembered = previous.memory && now - previous.memory.lostAt <= o.resumeMs ? previous.memory : null;
  const from: Tracked | null = current ?? remembered;

  // A decaying low string can suddenly sound an octave up (its second harmonic). Wait for it to hold.
  if (from && Math.abs(reading.midi - from.midi) === 12) {
    const count = previous.octaveCandidate?.midi === reading.midi ? previous.octaveCandidate.count + 1 : 1;
    if (count < o.octaveConfirm) return { ...previous, octaveCandidate: { midi: reading.midi, count } };
  }

  const same = from && from.midi === reading.midi ? from : null;
  // A sudden rise in volume is the string being plucked again.
  const plucked = same !== null && same.settled && same.levels.length > 0 && level > 0 && level >= o.pluckRise * Math.min(...same.levels);

  let settled = same !== null && same.settled && !plucked;
  const startedAt = same && !plucked ? same.startedAt : now;
  const probe = settled ? [] : [...(same && !plucked ? same.probe : []), reading.cents].slice(-o.stableReadings);
  const waitedEnough = now - startedAt >= o.maxSettleMs;

  // A new note starts from its own reading, so the old note's cents do not drag across.
  let cents = same ? same.cents : null;
  let recent = same ? same.recent : [];
  if (settled) {
    recent = [...recent, reading.cents].slice(-o.medianWindow);
    cents = cents! + o.smoothing * (median(recent) - cents!);
  } else if (isStable(probe, o) || waitedEnough) {
    settled = true;
    recent = probe.slice(-o.medianWindow);
    const steady = median(probe);
    cents = cents === null ? steady : cents + o.smoothing * (steady - cents);
  }

  const note = {
    note: reading.name,
    midi: reading.midi,
    targetHz: reading.targetHz,
    cents,
    recent,
    probe: settled ? [] : probe,
    settled,
    startedAt,
    levels: [...(same ? same.levels : []), level].slice(-3),
    octaveCandidate: null,
    memory: null,
  };

  // Still waiting on a new note: no needle and no line yet. After a second pluck they stay put.
  if (cents === null) return { ...note, status: 'gray', direction: null };

  const previousZone = previous.status === 'gray' ? null : previous.status;
  const zone = settled ? zoneFor(cents, previousZone, o) : (previousZone ?? zoneFor(cents, null, o));
  return { ...note, status: zone, direction: zone === 'green' ? null : cents < 0 ? 'flat' : 'sharp' };
}
