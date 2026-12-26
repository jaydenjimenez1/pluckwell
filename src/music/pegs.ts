import type { Tuning } from './tunings';

export interface Peg { index: number; left: boolean; /** 0 is nearest the nut. */ row: number; rows: number }

/** Strings climb the left side from the nut, then come back down the right. Small basses are all on one side. */
export function pegLayout(tuning: Tuning, leftHanded: boolean): Peg[] {
  const n = tuning.strings.length;
  const leftCount = tuning.instrument === 'bass' && n <= 4 ? n : Math.ceil(n / 2);
  return tuning.strings.map((_, index) => {
    const left = index < leftCount;
    return { index, left: left !== leftHanded, row: left ? index : n - 1 - index, rows: left ? leftCount : n - leftCount };
  });
}
