import type { Status } from './tuning.ts';

// The trace: a short history of how far off the note was, drawn like a heart monitor.
// The newest reading is at the top and older ones scroll down. Left is flat, right is sharp.

export type TracePoint = { cents: number | null; status: Status };

export type TraceGeometry = {
  width: number;
  height: number;
  /** The cents at the left and right edge. */
  maxCents: number;
  /** How many readings fit from top to bottom. */
  maxPoints: number;
};

/** Adds a reading and drops the oldest ones, without changing the list it was given. */
export function pushReading(history: TracePoint[], point: TracePoint, maxPoints: number): TracePoint[] {
  const next = [...history, point];
  return next.length > maxPoints ? next.slice(next.length - maxPoints) : next;
}

/** Where a reading is drawn. `index` is its place in the history, 0 being the oldest. */
export function tracePoint(cents: number, index: number, length: number, g: TraceGeometry) {
  const clamped = Math.max(-g.maxCents, Math.min(g.maxCents, cents));
  return {
    x: g.width / 2 + (clamped / g.maxCents) * (g.width / 2),
    y: (length - 1 - index) * (g.height / (g.maxPoints - 1)),
  };
}

/** SVG path strings, one for each stretch of readings without a gap (a reading with no note is a gap). */
export function tracePaths(history: TracePoint[], g: TraceGeometry): string[] {
  const paths: string[] = [];
  let run: string[] = [];
  const close = () => {
    if (run.length === 1) run.push(run[0].replace('M', 'L')); // a single reading is drawn as a dot
    if (run.length > 0) paths.push(run.join(' '));
    run = [];
  };
  history.forEach((point, index) => {
    if (point.cents === null) return close();
    const { x, y } = tracePoint(point.cents, index, history.length, g);
    run.push(`${run.length === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
  });
  close();
  return paths;
}
