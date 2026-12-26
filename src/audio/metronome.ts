export const BPM_MIN = 30;
export const BPM_MAX = 250;
export const clampBpm = (bpm: number): number => Math.max(BPM_MIN, Math.min(BPM_MAX, Math.round(bpm)));

export interface ClickOutput {
  /** Audio clock, in seconds. */
  readonly now: number;
  click(time: number, accent: boolean): void;
}

const LOOKAHEAD = 0.15;
const TIMER_MS = 25;

/**
 * The timer only decides when to top up the queue. Each click is placed on the
 * audio clock, so timer jitter cannot be heard.
 */
export class Metronome {
  bpm = 100;
  beats = 4;
  running = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  private next = 0;
  private beat = 0;
  private queue: { time: number; beat: number }[] = [];

  constructor(private readonly out: ClickOutput) {}

  start(): void {
    this.stop();
    this.running = true;
    this.beat = 0;
    this.next = this.out.now + 0.08;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), TIMER_MS);
  }

  stop(): void {
    clearInterval(this.timer);
    this.running = false;
    this.queue = [];
  }

  /** Queues every click due in the next moment. */
  schedule(): void {
    const { now } = this.out;
    while (this.next < now + LOOKAHEAD) {
      if (this.beat >= this.beats) this.beat = 0;
      // After a stall, skip late clicks instead of playing them in a burst.
      if (this.next >= now) {
        this.out.click(this.next, this.beat === 0);
        this.queue.push({ time: this.next, beat: this.beat });
      }
      this.next += 60 / this.bpm;
      this.beat++;
    }
  }

  /** The beat sounding at the given audio time, or null before the first. */
  beatAt(time: number): { time: number; beat: number } | null {
    while (this.queue.length > 1 && this.queue[1].time <= time) this.queue.shift();
    return this.queue.length && this.queue[0].time <= time ? this.queue[0] : null;
  }
}

export class TapTempo {
  private taps: number[] = [];

  /** Returns the tempo once there are two taps. A pause or a clear change of speed starts over. */
  tap(ms: number): number | null {
    const last = this.taps[this.taps.length - 1];
    const gap = ms - last;
    if (gap > 2400) this.taps = [];
    else if (this.taps.length > 1) {
      const average = (last - this.taps[0]) / (this.taps.length - 1);
      if (gap < average * 0.6 || gap > average * 1.6) this.taps = [last];
    }
    this.taps = [...this.taps, ms].slice(-7);
    const n = this.taps.length;
    return n < 2 ? null : clampBpm((60000 * (n - 1)) / (this.taps[n - 1] - this.taps[0]));
  }
}
