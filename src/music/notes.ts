export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Pitch class 0-11 of a name such as "C#", "Eb" or "F♯"; null if it is not a note. */
export function pitchClass(name: string): number | null {
  const m = /^([A-Ga-g])([#b♯♭]?)$/.exec(name);
  if (!m) return null;
  const accidental = m[2] === '' ? 0 : m[2] === '#' || m[2] === '♯' ? 1 : -1;
  return (LETTER[m[1].toUpperCase()] + accidental + 12) % 12;
}

/** "E2" -> 40, "Eb2" -> 39. A4 is 69. */
export function parseNote(note: string): number {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(note);
  const pc = m && pitchClass(m[1]);
  if (!m || pc === null) throw new Error(`Bad note: ${note}`);
  return pc + (Number(m[2]) + 1) * 12;
}

export const midiToFreq = (midi: number, a4 = 440): number => a4 * 2 ** ((midi - 69) / 12);
export const freqToMidi = (freq: number, a4 = 440): number => 69 + 12 * Math.log2(freq / a4);
export const centsBetween = (freq: number, target: number): number => 1200 * Math.log2(freq / target);

export const pretty = (name: string): string => name.replace('#', '♯').replace(/b$/, '♭');

export interface NoteLabel { name: string; octave: number }
export function noteLabel(midi: number, flats = false): NoteLabel {
  const pc = ((midi % 12) + 12) % 12;
  return { name: pretty((flats ? FLAT_NAMES : SHARP_NAMES)[pc]), octave: Math.floor(midi / 12) - 1 };
}
