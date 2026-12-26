import { centsBetween, midiToFreq } from '../music/notes';

/** Nearest string to a pitch. The current string is favoured slightly so the choice does not flicker. */
export function pickString(freq: number, strings: number[], a4: number, current: number | null): number {
  const distance = (i: number): number => Math.abs(centsBetween(freq, midiToFreq(strings[i], a4)));
  let best = 0;
  for (let i = 1; i < strings.length; i++) if (distance(i) < distance(best)) best = i;
  if (current !== null && current < strings.length && distance(current) < distance(best) + 30) return current;
  return best;
}

export const IN_TUNE_CENTS = 3;
const IN_TUNE_MS = 500;
const RELEASE_CENTS = 3.5;

/** Reports in tune only after the pitch has stayed within 3 cents for half a second. */
export class InTuneLatch {
  inTune = false;
  private since: number | null = null;

  reset(): void {
    this.inTune = false;
    this.since = null;
  }

  push(cents: number, now: number): boolean {
    if (Math.abs(cents) > (this.inTune ? RELEASE_CENTS : IN_TUNE_CENTS)) this.reset();
    else {
      this.since ??= now;
      if (now - this.since >= IN_TUNE_MS) this.inTune = true;
    }
    return this.inTune;
  }
}
