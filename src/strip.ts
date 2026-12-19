// The note strip: a ruler of notes that slides under a fixed middle line. Lower notes are on the
// left, so a flat note leaves the middle line left of its name and a sharp one right of it.

const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export type StripMark = { x: number; /** Set on whole notes, not on the small ticks between them. */ name: string | null };

/**
 * The ticks to draw. `pitch` is a MIDI note number with a fraction (69.2 = A4, 20 cents sharp),
 * `spacing` is the distance between two notes. There is a tick every 10 cents.
 */
export function stripMarks(pitch: number, width: number, spacing: number): StripMark[] {
  const marks: StripMark[] = [];
  const first = Math.ceil((pitch - width / 2 / spacing) * 10);
  const last = Math.floor((pitch + width / 2 / spacing) * 10);
  for (let tenth = first; tenth <= last; tenth++) {
    marks.push({
      x: width / 2 + (tenth / 10 - pitch) * spacing,
      name: tenth % 10 === 0 ? NOTE_NAMES[(((tenth / 10) % 12) + 12) % 12] : null,
    });
  }
  return marks;
}
