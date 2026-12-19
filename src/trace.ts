import type { Status } from './tuning.ts';

// The trace under the marker: how far off the note was over time. The newest reading is at the
// top and everything scrolls down at a fixed speed. Left is flat, right is sharp.

export type TracePoint = { time: number; cents: number | null; status: Status };

export type TraceGeometry = {
  width: number;
  height: number;
  /** The cents at the left and right end of the scale. */
  maxCents: number;
  /** Room left and right of the scale, so the marker fits at the ends. */
  inset: number;
  pixelsPerSecond: number;
};

export type TraceSegment = { status: Status; d: string };

export function centsToX(cents: number, g: TraceGeometry): number {
  'worklet'; // also used by the marker's animation, on the UI thread
  const clamped = Math.max(-g.maxCents, Math.min(g.maxCents, cents));
  return g.width / 2 + (clamped / g.maxCents) * (g.width / 2 - g.inset);
}

/** Adds a reading and drops those older than `keepMs`, without changing the list it was given. */
export function pushReading(history: TracePoint[], point: TracePoint, keepMs: number): TracePoint[] {
  return [...history.filter((p) => point.time - p.time <= keepMs), point];
}

/**
 * The line, cut into pieces of one colour each. A reading with no note leaves a gap.
 * A change of colour starts a new piece at the previous point, so the line stays joined.
 */
export function traceSegments(history: TracePoint[], now: number, g: TraceGeometry): TraceSegment[] {
  const segments: TraceSegment[] = [];
  let current: TraceSegment | null = null;
  let previous: string | null = null;
  for (const point of history) {
    if (point.cents === null) {
      current = null;
      previous = null;
      continue;
    }
    const xy = `${centsToX(point.cents, g).toFixed(1)} ${(((now - point.time) / 1000) * g.pixelsPerSecond).toFixed(1)}`;
    if (current === null || current.status !== point.status) {
      current = { status: point.status, d: previous === null ? `M ${xy} L ${xy}` : `M ${previous} L ${xy}` };
      segments.push(current);
    } else {
      current.d += ` L ${xy}`;
    }
    previous = xy;
  }
  return segments;
}

/** Heights of the horizontal grid lines, one for each second, moving down with the trace. */
export function gridLines(now: number, g: TraceGeometry): number[] {
  const lines: number[] = [];
  for (let y = ((now % 1000) / 1000) * g.pixelsPerSecond; y <= g.height; y += g.pixelsPerSecond) lines.push(y);
  return lines;
}
