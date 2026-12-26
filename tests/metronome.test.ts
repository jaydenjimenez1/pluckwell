import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Metronome, TapTempo } from '../src/audio/metronome';

/** A fake audio clock that a badly behaved timer has to keep up with. */
function run(bpm: number, beats: number, seconds: number, tick: () => number) {
  const clicks: { time: number; accent: boolean }[] = [];
  const out = { now: 0, click: (time: number, accent: boolean) => void clicks.push({ time, accent }) };
  const m = new Metronome(out);
  m.bpm = bpm;
  m.beats = beats;
  m.start();
  while (out.now < seconds) {
    out.now += tick();
    m.schedule();
  }
  m.stop();
  return clicks;
}

describe('Metronome', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('keeps exact spacing with a jittery timer', () => {
    for (const bpm of [30, 97, 250]) {
      let i = 0;
      const clicks = run(bpm, 4, 20, () => [0.004, 0.09, 0.03, 0.12][i++ % 4]);
      expect(clicks.length).toBeGreaterThan(8);
      clicks.forEach((c, k) => expect(c.time).toBeCloseTo(0.08 + (k * 60) / bpm, 6));
    }
  });
  it('accents only the first beat of each bar', () => {
    for (const beats of [2, 3, 4, 5, 6, 7]) {
      run(120, beats, 10, () => 0.025).forEach((c, k) => expect(c.accent).toBe(k % beats === 0));
    }
  });
  it('does not burst after a stall, and stays on the beat', () => {
    let i = 0;
    const clicks = run(120, 4, 8, () => (i++ === 40 ? 3 : 0.025));
    clicks.slice(1).forEach((c, k) => {
      const gap = (c.time - clicks[k].time) / 0.5;
      expect(gap).toBeGreaterThan(0.99);
      expect(gap).toBeCloseTo(Math.round(gap), 6);
    });
  });
});

describe('TapTempo', () => {
  const tapAt = (gap: number, n = 6) => {
    const t = new TapTempo();
    let bpm: number | null = null;
    for (let i = 0; i < n; i++) bpm = t.tap(1000 + i * gap);
    return bpm;
  };
  it('reads tempos across the range', () => {
    expect(tapAt(500)).toBe(120);
    expect(tapAt(2000)).toBe(30);
    expect(tapAt(240)).toBe(250);
    expect(tapAt(100)).toBe(250);
    expect(tapAt(500, 1)).toBeNull();
  });
  it('restarts after a pause or a new speed', () => {
    const t = new TapTempo();
    [0, 500, 1000].forEach((x) => t.tap(x));
    expect(t.tap(5000)).toBeNull();
    expect(t.tap(6000)).toBe(60);
    expect(t.tap(6400)).toBe(150);
  });
});
