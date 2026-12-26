import { describe, expect, it } from 'vitest';
import { centsBetween } from '../src/music/notes';
import { detectors, errorCents } from './matrix';
import { pluck, rng } from './signals';

describe('range and edge cases', () => {
  // One test per rate, with room for slow build machines: this is a wide sweep.
  it.each([...detectors.keys()])('covers 30-1000 Hz within 1 cent at %i Hz', (sampleRate) => {
    for (let freq = 30; freq <= 1000; freq *= 1.037) {
      const e = errorCents({ freq, sampleRate });
      expect(Math.abs(e), `${freq} Hz at ${sampleRate}, error ${e}`).toBeLessThanOrEqual(1);
    }
  }, 30_000);

  it('gives low confidence for noise and nothing for silence', () => {
    const d = detectors.get(48000)!;
    expect(d.detect(new Float32Array(d.inputLength))).toBeNull();
    for (let seed = 1; seed < 40; seed++) {
      const random = rng(seed);
      const noise = Float32Array.from({ length: d.inputLength }, () => (random() - 0.5) * 0.1);
      expect(d.detect(noise)?.clarity ?? 0).toBeLessThan(0.5);
    }
  });

  it('ignores a DC offset', () => {
    const s = pluck({ freq: 82.41, sampleRate: 48000 }).map((v) => v + 0.2);
    expect(Math.abs(centsBetween(detectors.get(48000)!.detect(s)!.freq, 82.41))).toBeLessThan(1);
  });
});
