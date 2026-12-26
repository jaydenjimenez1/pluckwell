import { describe, expect, it } from 'vitest';
import { PitchDetector } from '../src/audio/pitch';
import { centsBetween, midiToFreq, noteLabel } from '../src/music/notes';
import { BUILT_IN } from '../src/music/tunings';
import { pluck, type PluckOptions } from './signals';

const RATES = [44100, 48000];
export const detectors = new Map([16000, 24000, 96000, ...RATES].map((r) => [r, new PitchDetector(r)]));

export function errorCents(o: PluckOptions): number {
  const r = detectors.get(o.sampleRate)!.detect(pluck(o));
  return r ? centsBetween(r.freq, o.freq) : NaN;
}

const CASES: { name: string; limit: number; options: Partial<PluckOptions> }[] = [
  { name: 'clean', limit: 1, options: {} },
  { name: 'clean, strong harmonics', limit: 1, options: { lowHarmonics: 5 } },
  { name: 'clean, weak fundamental', limit: 1, options: { fundamental: 0.03, lowHarmonics: 2 } },
  { name: 'clean, plucked near the bridge', limit: 1, options: { position: 0.06 } },
  { name: 'noisy (20 dB SNR)', limit: 3, options: { snr: 20 } },
  { name: 'noisy (12 dB SNR), weak fundamental, strong harmonics', limit: 6, options: { snr: 12, fundamental: 0.05, lowHarmonics: 3 } },
  { name: 'stiff string', limit: 5, options: { inharmonicity: 5e-5 } },
];

/** Every string of the given built-in tunings, in every signal condition. */
export function testTunings(first: number, end?: number): void {
  for (const tuning of BUILT_IN.slice(first, end)) {
    describe(tuning.name, () => {
      tuning.strings.forEach((midi, i) => {
        const { name, octave } = noteLabel(midi, tuning.flats);
        for (const c of CASES) {
          it(`string ${i + 1} ${name}${octave}: ${c.name}`, () => {
            for (const sampleRate of RATES) {
              for (const detune of [-45, -7, 0, 2.5, 30]) {
                const freq = midiToFreq(midi + detune / 100);
                const e = errorCents({ freq, sampleRate, seed: midi * 7 + i + Math.round(detune), ...c.options });
                expect(Math.abs(e), `${sampleRate} Hz, ${detune} cents, error ${e}`).toBeLessThanOrEqual(c.limit);
              }
            }
          });
        }
      });
    });
  }
}
