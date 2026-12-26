import { centsBetween } from '../music/notes';
import type { PitchReading } from './pitch';

export interface TrackedPitch {
  freq: number;
  /** True when the note has faded and this is the last good reading. */
  held: boolean;
}

export interface TrackerOptions {
  /** RMS level that opens the noise gate. It closes at 40% of this. */
  gate: number;
  minClarity: number;
  holdMs: number;
}

export const DEFAULT_TRACKER: TrackerOptions = { gate: 0.0015, minClarity: 0.86, holdMs: 1200 };

const MEDIAN_SIZE = 5;
const JUMP_CENTS = 80;

/** Turns raw per-frame readings into a steady pitch. */
export class PitchTracker {
  options: TrackerOptions;
  private recent: number[] = [];
  private candidate: number[] = [];
  private open = false;
  private lastGood = -Infinity;
  private value: number | null = null;

  constructor(options: Partial<TrackerOptions> = {}) {
    this.options = { ...DEFAULT_TRACKER, ...options };
  }

  reset(): void {
    this.recent = [];
    this.candidate = [];
    this.open = false;
    this.lastGood = -Infinity;
    this.value = null;
  }

  push(reading: PitchReading | null, now: number): TrackedPitch | null {
    const { gate, minClarity, holdMs } = this.options;
    const level = reading?.rms ?? 0;
    this.open = level >= (this.open ? gate * 0.4 : gate);

    if (!reading || !this.open || reading.clarity < minClarity) {
      this.candidate = [];
      if (this.value !== null && now - this.lastGood <= holdMs) return { freq: this.value, held: true };
      this.recent = [];
      this.value = null;
      return null;
    }

    if (this.value !== null && Math.abs(centsBetween(reading.freq, this.value)) > JUMP_CENTS) {
      // A different note, or a glitch. Wait for agreement before believing it.
      const agrees = this.candidate.length === 0 || Math.abs(centsBetween(reading.freq, median(this.candidate))) < JUMP_CENTS;
      this.candidate = agrees ? [...this.candidate, reading.freq] : [reading.freq];
      if (this.candidate.length < (isHarmonicJump(reading.freq, this.value) ? 6 : 3)) {
        if (now - this.lastGood <= holdMs) return { freq: this.value, held: true };
      }
      this.recent = this.candidate.slice(-MEDIAN_SIZE);
    } else {
      this.recent = [...this.recent, reading.freq].slice(-MEDIAN_SIZE);
    }
    this.candidate = [];
    this.lastGood = now;
    this.value = median(this.recent);
    return { freq: this.value, held: false };
  }
}

/** True for jumps of an octave, a twelfth or two octaves: the classic detector mistakes. */
function isHarmonicJump(a: number, b: number): boolean {
  const cents = Math.abs(centsBetween(a, b));
  return [1200, 1902, 2400].some((c) => Math.abs(cents - c) < 60);
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : Math.sqrt(s[mid - 1] * s[mid]);
}
