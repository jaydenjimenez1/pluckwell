import { parseNote, pitchClass, pretty } from './notes';

export type Quality = '' | 'm' | '7' | 'm7' | 'maj7' | 'sus2' | 'sus4' | 'add9' | 'dim';

export const QUALITIES: Record<Quality, { name: string; intervals: number[] }> = {
  '': { name: 'major', intervals: [0, 4, 7] },
  m: { name: 'minor', intervals: [0, 3, 7] },
  '7': { name: 'dominant 7th', intervals: [0, 4, 7, 10] },
  m7: { name: 'minor 7th', intervals: [0, 3, 7, 10] },
  maj7: { name: 'major 7th', intervals: [0, 4, 7, 11] },
  sus2: { name: 'suspended 2nd', intervals: [0, 2, 7] },
  sus4: { name: 'suspended 4th', intervals: [0, 5, 7] },
  add9: { name: 'added 9th', intervals: [0, 2, 4, 7] },
  dim: { name: 'diminished', intervals: [0, 3, 6] },
};

export interface Chord {
  root: number;
  quality: Quality;
  /** Display name, e.g. "F♯m7". */
  name: string;
  kind: 'open' | 'barre';
  /** Low E to high E. null is a muted string, 0 is open. */
  frets: (number | null)[];
  /** 0 means no finger. */
  fingers: number[];
  barre?: { fret: number; from: number; to: number };
}

const OPEN = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseNote);
const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

const OPEN_SHAPES: [string, Quality, string, string][] = [
  ['C', '', 'x32010', '032010'], ['D', '', 'xx0232', '000132'], ['E', '', '022100', '023100'],
  ['G', '', '320003', '210003'], ['A', '', 'x02220', '001230'],
  ['D', 'm', 'xx0231', '000231'], ['E', 'm', '022000', '023000'], ['A', 'm', 'x02210', '002310'],
  ['C', '7', 'x32310', '032410'], ['D', '7', 'xx0212', '000213'], ['E', '7', '020100', '020100'],
  ['G', '7', '320001', '320001'], ['A', '7', 'x02020', '002030'], ['B', '7', 'x21202', '021304'],
  ['D', 'm7', 'xx0211', '000211'], ['E', 'm7', '020000', '020000'], ['A', 'm7', 'x02010', '002010'],
  ['C', 'maj7', 'x32000', '032000'], ['D', 'maj7', 'xx0222', '000123'], ['E', 'maj7', '021100', '031200'],
  ['F', 'maj7', 'xx3210', '003210'], ['G', 'maj7', '320002', '320001'], ['A', 'maj7', 'x02120', '002130'],
  ['A', 'sus2', 'x02200', '001200'], ['D', 'sus2', 'xx0230', '000130'],
  ['A', 'sus4', 'x02230', '001240'], ['D', 'sus4', 'xx0233', '000134'], ['E', 'sus4', '022200', '023400'],
  ['G', 'sus4', '330013', '230014'], ['C', 'add9', 'x32030', '021030'], ['B', 'dim', 'x2343x', '012430'],
];

/** Movable shapes: fret offsets from the barre, and fingers. The root is on the lowest played string. */
const MOVABLE: [Quality, string, string][] = [
  ['', '022100', '134211'], ['m', '022000', '134111'], ['7', '020100', '131211'], ['m7', '020000', '131111'], ['maj7', '021100', '142311'],
  ['', 'x02220', '012341'], ['m', 'x02210', '013421'], ['7', 'x02020', '013141'], ['m7', 'x02010', '013121'], ['maj7', 'x02120', '013241'],
  ['sus2', 'x02200', '013411'], ['sus4', 'x02230', '012341'],
];

const digits = (s: string): number[] => [...s].map(Number);
const chordName = (root: number, quality: Quality): string => pretty(ROOTS[root]) + quality;

function build(): Chord[] {
  const chords: Chord[] = OPEN_SHAPES.map(([rootName, quality, frets, fingers]) => {
    const root = pitchClass(rootName)!;
    return {
      root, quality, name: chordName(root, quality), kind: 'open',
      frets: [...frets].map((f) => (f === 'x' ? null : Number(f))), fingers: digits(fingers),
    };
  });
  for (const [quality, shape, fingers] of MOVABLE) {
    const from = shape.startsWith('x') ? 1 : 0;
    for (let fret = 1; fret <= 10; fret++) {
      const root = (OPEN[from] + fret) % 12;
      chords.push({
        root, quality, name: chordName(root, quality), kind: 'barre',
        frets: [...shape].map((f) => (f === 'x' ? null : Number(f) + fret)), fingers: digits(fingers),
        barre: { fret, from, to: 5 },
      });
    }
  }
  const order = Object.keys(QUALITIES);
  const lowest = (c: Chord): number => (c.kind === 'open' ? 0 : c.barre!.fret);
  // Object.keys lists "7" first because it looks like an index, so rank qualities explicitly.
  const rank = (q: Quality): number => (q === '' ? -2 : q === 'm' ? -1 : order.indexOf(q));
  return chords.sort((a, b) => a.root - b.root || rank(a.quality) - rank(b.quality) || lowest(a) - lowest(b));
}

export const CHORDS: Chord[] = build();

export const chordMidi = (chord: Chord): number[] =>
  chord.frets.flatMap((fret, i) => (fret === null ? [] : [OPEN[i] + fret]));

/** Finds chords by name ("F#m7", "Db", "c sharp minor") or by type ("sus4", "barre"). */
export function searchChords(query: string): Chord[] {
  const q = query.trim()
    .replace(/M7/g, 'maj7')
    .toLowerCase()
    .replace(/♯|\s*sharp/g, '#').replace(/♭|\s+flat/g, 'b')
    .replace(/major/g, 'maj').replace(/minor|min/g, 'm').replace(/diminished/g, 'dim')
    .replace(/seventh|7th/g, '7').replace(/\s+/g, '');
  if (!q) return CHORDS;

  const m = /^([a-g][#b]?)(.*)$/.exec(q);
  if (m) {
    const root = pitchClass(m[1]);
    const rest = m[2];
    const found = CHORDS.filter((c) => {
      if (c.root !== root) return false;
      if (rest === 'maj') return c.quality === '' || c.quality === 'maj7';
      if (rest === 'm') return c.quality === 'm' || c.quality === 'm7';
      return c.quality.startsWith(rest);
    });
    if (found.length) return found;
  }
  return CHORDS.filter((c) => {
    if (q === 'maj') return c.quality === '';
    if (q === 'm') return c.quality === 'm';
    return c.kind === q || (c.quality !== '' && c.quality.startsWith(q)) || (q === '7' && c.quality.endsWith('7'));
  });
}
