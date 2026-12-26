import { describe, expect, it } from 'vitest';
import { CHORDS, chordMidi, QUALITIES, searchChords } from '../src/music/chords';

const names = (q: string) => [...new Set(searchChords(q).map((c) => c.name))];

describe('chord shapes', () => {
  it('contain exactly the notes of the chord, with the root in them', () => {
    for (const c of CHORDS) {
      const got = [...new Set(chordMidi(c).map((m) => (m - c.root + 120) % 12))].sort((a, b) => a - b);
      const all = QUALITIES[c.quality].intervals;
      const id = `${c.name} ${c.frets.join(' ')}`;
      expect(got.every((i) => all.includes(i)), `${id}: ${got}`).toBe(true);
      // Leaving out the fifth is normal in 7th chords. Nothing else may be missing.
      expect(all.filter((i) => !got.includes(i)).every((i) => i === 7 && all.length > 3), `${id}: ${got}`).toBe(true);
    }
  });
  it('are playable: fingers match frets and span four frets or fewer', () => {
    for (const c of CHORDS) {
      const fretted = c.frets.filter((f): f is number => !!f);
      expect(Math.max(...fretted) - Math.min(...fretted), c.name).toBeLessThanOrEqual(3);
      c.frets.forEach((f, i) => expect(!!f, `${c.name} string ${i}`).toBe(c.fingers[i] > 0));
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
        if (c.fingers[i] && c.fingers[i] === c.fingers[j]) expect(c.frets[i], c.name).toBe(c.frets[j]);
      }
    }
  });
  it('cover major, minor and 7ths on all twelve roots', () => {
    for (let root = 0; root < 12; root++) for (const q of ['', 'm', '7', 'm7', 'maj7']) {
      expect(CHORDS.some((c) => c.root === root && c.quality === q), `${root}${q}`).toBe(true);
    }
  });
});

describe('search', () => {
  it('understands different spellings', () => {
    expect(names('f#m7')).toEqual(['F♯m7']);
    expect(names('Db')).toContain('C♯');
    expect(names('c sharp minor')).toEqual(['C♯m', 'C♯m7']);
    expect(names('B flat')).toContain('B♭');
    expect(names('bb')).toContain('B♭');
    expect(names('Bm')).toEqual(['Bm', 'Bm7']);
    expect(names('AM7')).toEqual(['Amaj7']);
    expect(names('a major')).toEqual(['A', 'Amaj7']);
  });
  it('finds types', () => {
    expect(names('dim')).toEqual(['Bdim']);
    expect(searchChords('barre').every((c) => c.kind === 'barre')).toBe(true);
    expect(names('sus4')).toContain('Dsus4');
    expect(names('zzz')).toEqual([]);
  });
});
