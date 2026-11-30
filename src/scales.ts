// Root notes and scales for the piano. Keys in the chosen scale light up,
// the root in its own color; the other keys are dimmed but still play.

export type ScaleId = "major" | "minor" | "minor-pentatonic";

export interface Scale {
  id: ScaleId;
  name: string;
  /** Semitones above the root that are in the scale. */
  steps: number[];
}

export const SCALES: Scale[] = [
  { id: "major", name: "Major", steps: [0, 2, 4, 5, 7, 9, 11] },
  { id: "minor", name: "Minor", steps: [0, 2, 3, 5, 7, 8, 10] },
  { id: "minor-pentatonic", name: "Minor pentatonic", steps: [0, 3, 5, 7, 10] },
];

export const SCALE_BY_ID = new Map(SCALES.map((s) => [s.id, s]));

/** Root note names, from C (0) up to B (11). */
export const ROOTS = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

/** The key the piano starts in: every key in it sounds good together. */
export const DEFAULT_KEY = { root: 9, scale: "minor-pentatonic" as ScaleId };

/** Where a note sits in a key: its root, in the scale, or outside it. */
export function placeInKey(note: number, root: number, scale: ScaleId): "root" | "in" | "out" {
  const step = (((note - root) % 12) + 12) % 12;
  if (step === 0) return "root";
  return SCALE_BY_ID.get(scale)?.steps.includes(step) ? "in" : "out";
}
