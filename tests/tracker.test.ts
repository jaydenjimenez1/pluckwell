import { describe, expect, it } from 'vitest';
import { PitchDetector } from '../src/audio/pitch';
import { PitchTracker } from '../src/audio/tracker';
import { centsBetween, midiToFreq } from '../src/music/notes';
import { BUILT_IN } from '../src/music/tunings';
import { pluck } from './signals';

const good = (freq: number) => ({ freq, clarity: 0.98, rms: 0.05 });

describe('PitchTracker', () => {
  it('ignores a brief octave jump', () => {
    const t = new PitchTracker();
    let now = 0;
    for (let i = 0; i < 10; i++) t.push(good(110), (now += 30));
    for (let i = 0; i < 4; i++) expect(t.push(good(220), (now += 30))!.freq).toBeCloseTo(110);
    expect(t.push(good(110), (now += 30))!.freq).toBeCloseTo(110);
  });

  it('accepts a real octave change quickly', () => {
    const t = new PitchTracker();
    let now = 0;
    for (let i = 0; i < 10; i++) t.push(good(110), (now += 30));
    let r = null;
    for (let i = 0; i < 6; i++) r = t.push(good(220), (now += 30));
    expect(r!.freq).toBeCloseTo(220);
  });

  it('removes single-frame spikes', () => {
    const t = new PitchTracker();
    let now = 0;
    for (const f of [100, 100.1, 99.9, 103, 100]) t.push(good(f), (now += 30));
    expect(t.push(good(100), (now += 30))!.freq).toBeCloseTo(100, 0);
  });

  it('holds the last reading, then lets go', () => {
    const t = new PitchTracker({ holdMs: 1000 });
    t.push(good(110), 0);
    expect(t.push(null, 900)).toEqual({ freq: 110, held: true });
    expect(t.push(null, 1100)).toBeNull();
  });

  it('gates quiet and unclear input', () => {
    const t = new PitchTracker();
    expect(t.push({ freq: 110, clarity: 0.99, rms: 0.0005 }, 0)).toBeNull();
    expect(t.push({ freq: 110, clarity: 0.5, rms: 0.05 }, 30)).toBeNull();
  });

  it('never leaves the right note through a whole decaying pluck', () => {
    const sampleRate = 48000;
    const d = new PitchDetector(sampleRate);
    const notes = new Set(BUILT_IN.flatMap((b) => b.strings));
    for (const midi of notes) {
      const freq = midiToFreq(midi);
      const quiet = new Float32Array(d.inputLength);
      const note = pluck({ freq, sampleRate, seconds: 2, snr: 22, fundamental: 0.1, lowHarmonics: 2, seed: midi });
      const audio = new Float32Array(quiet.length + note.length);
      audio.set(note, quiet.length);
      const t = new PitchTracker();
      let shown = 0;
      for (let end = d.inputLength; end <= audio.length; end += 1600) {
        const r = t.push(d.detect(audio.subarray(end - d.inputLength, end)), (end / sampleRate) * 1000);
        if (!r) continue;
        // Skip the attack, where the window is still partly silence.
        if (end < quiet.length + sampleRate * 0.25) continue;
        shown++;
        expect(Math.abs(centsBetween(r.freq, freq)), `midi ${midi}`).toBeLessThan(6);
      }
      expect(shown, `midi ${midi}`).toBeGreaterThan(40);
    }
  }, 30_000);
});
