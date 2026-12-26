import { describe, expect, it } from 'vitest';
import { PitchDetector } from '../src/audio/pitch';
import { renderPluck } from '../src/audio/synth';
import { InTuneLatch, pickString } from '../src/audio/target';
import { centsBetween, midiToFreq, parseNote } from '../src/music/notes';
import { BUILT_IN } from '../src/music/tunings';
import { parseSettings } from '../src/state';
import { pegLayout } from '../src/music/pegs';

it('drop and lowered tunings are the right intervals from standard', () => {
  const strings = (id: string) => BUILT_IN.find((t) => t.id === id)!.strings;
  const lowered = (by: number) => strings('standard').map((m) => m - by);
  const drop = (by: number) => lowered(by).map((m, i) => (i === 0 ? m - 2 : m));
  expect(strings('c-sharp-standard')).toEqual(lowered(3));
  expect(strings('c-standard')).toEqual(lowered(4));
  expect(strings('drop-c-sharp')).toEqual(drop(1));
  expect(strings('drop-c')).toEqual(drop(2));
});

describe('string choice', () => {
  it('finds every string of every tuning, even 80 cents out', () => {
    for (const t of BUILT_IN) t.strings.forEach((midi, i) => {
      for (const off of [-0.8, 0, 0.8]) expect(pickString(midiToFreq(midi + off), t.strings, 440, null)).toBe(i);
    });
  });
  it('follows A4 calibration', () => {
    expect(midiToFreq(69, 432)).toBe(432);
    expect(midiToFreq(parseNote('E2'), 440)).toBeCloseTo(82.407, 3);
  });
});

describe('InTuneLatch', () => {
  it('needs half a second within 3 cents', () => {
    const l = new InTuneLatch();
    expect(l.push(2.9, 0)).toBe(false);
    expect(l.push(-2.9, 499)).toBe(false);
    expect(l.push(0, 500)).toBe(true);
    expect(l.push(5, 520)).toBe(false);
    expect(l.push(0, 540)).toBe(false);
  });
  it('restarts the wait after leaving the zone', () => {
    const l = new InTuneLatch();
    l.push(0, 0);
    l.push(4, 300);
    expect(l.push(0, 600)).toBe(false);
  });
});

it('reference tones are at the right pitch', () => {
  const d = new PitchDetector(48000);
  for (const midi of new Set(BUILT_IN.flatMap((t) => t.strings))) {
    const r = d.detect(renderPluck(midiToFreq(midi), 48000).subarray(4000, 4000 + d.inputLength))!;
    expect(Math.abs(centsBetween(r.freq, midiToFreq(midi))), `midi ${midi}`).toBeLessThan(1);
  }
});

it('headstock mirrors for left-handed players', () => {
  const right = pegLayout(BUILT_IN[0], false);
  expect(right.map((p) => (p.left ? 'L' : 'R') + p.row).join(' ')).toBe('L0 L1 L2 R2 R1 R0');
  expect(pegLayout(BUILT_IN[0], true).map((p) => p.left)).toEqual(right.map((p) => !p.left));
});

describe('saved settings', () => {
  it('survives damaged data', () => {
    for (const bad of [null, '', '{', 'null', '[]', '{"a4":9999,"custom":[{"strings":["x"]},null],"tuningId":"gone"}']) {
      const s = parseSettings(bad);
      expect(s.a4).toBe(440);
      expect(s.custom).toEqual([]);
      expect(s.tuningId).toBe('standard');
    }
  });
  it('keeps custom tunings', () => {
    const custom = [{ id: 'custom-1', name: 'Mine', strings: [40, 45] }];
    const s = parseSettings(JSON.stringify({ custom, tuningId: 'custom-1' }));
    expect(s.custom[0]).toMatchObject({ name: 'Mine', strings: [40, 45] });
    expect(s.tuningId).toBe('custom-1');
  });
});
