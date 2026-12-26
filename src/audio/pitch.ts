import { FFT } from './fft';

export interface PitchReading {
  freq: number;
  /** Peak of the normalised square difference function, 0-1. Near 1 means strongly periodic. */
  clarity: number;
  rms: number;
}

const MIN_FREQ = 27;
const MAX_FREQ = 1400;
/** Notes above this use the short, responsive window; everything lower gets the long one. */
const LONG_WINDOW_BELOW = 100;
const SHORT_SECONDS = 0.093;
const LONG_SECONDS = 0.24;
/** The first peak at least this close to the best one is taken as the period. */
const PEAK_RATIO = 0.93;

/** One McLeod Pitch Method analysis at a fixed window length. */
class McLeod {
  private readonly fft: FFT;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly nsdf: Float64Array;
  private readonly maxLag: number;

  constructor(private readonly sampleRate: number, readonly length: number) {
    this.maxLag = Math.floor(length / 2);
    let size = 2;
    while (size < length + this.maxLag + 1) size *= 2;
    this.fft = new FFT(size);
    this.re = new Float64Array(size);
    this.im = new Float64Array(size);
    this.nsdf = new Float64Array(this.maxLag + 1);
  }

  /** Analyses the newest `length` samples in `input`. */
  analyse(input: Float32Array): { freq: number; clarity: number } | null {
    const n = this.length;
    const offset = input.length - n;
    const { re, im, nsdf, maxLag } = this;

    let mean = 0;
    for (let i = 0; i < n; i++) mean += input[offset + i];
    mean /= n;
    re.fill(0);
    im.fill(0);
    let energy = 0;
    for (let i = 0; i < n; i++) {
      const v = input[offset + i] - mean;
      re[i] = v;
      energy += v * v;
    }
    if (energy <= 1e-12) return null;

    // NSDF = 2 r(lag) / m(lag). m must be computed before `re` is overwritten.
    let m = 2 * energy;
    for (let lag = 0; lag <= maxLag; lag++) {
      if (lag > 0) m -= re[lag - 1] ** 2 + re[n - lag] ** 2;
      nsdf[lag] = m;
    }
    // Autocorrelation through the power spectrum (which is real and even).
    this.fft.forward(re, im);
    for (let i = 0; i < re.length; i++) {
      re[i] = re[i] * re[i] + im[i] * im[i];
      im[i] = 0;
    }
    this.fft.forward(re, im);
    for (let lag = 0; lag <= maxLag; lag++) {
      nsdf[lag] = nsdf[lag] > 1e-12 ? (2 * re[lag]) / re.length / nsdf[lag] : 0;
    }

    const first = this.firstPeriod();
    if (!first) return null;
    return { freq: this.sampleRate / this.refine(first.lag, first.value), clarity: Math.min(1, first.value) };
  }

  /** Highest point of each positive lobe; the earliest one near the best is the period. */
  private firstPeriod(): { lag: number; value: number } | null {
    const { nsdf } = this;
    const limit = Math.min(this.maxLag - 1, Math.ceil(this.sampleRate / MIN_FREQ));
    const minLag = Math.max(2, Math.floor(this.sampleRate / MAX_FREQ));
    let i = 1;
    while (i < limit && nsdf[i] > 0) i++;

    const peaks: { lag: number; value: number }[] = [];
    let best = 0;
    while (i < limit) {
      while (i < limit && nsdf[i] <= 0) i++;
      let top = -1;
      while (i < limit && nsdf[i] > 0) {
        if (nsdf[i] >= nsdf[i - 1] && nsdf[i] > nsdf[i + 1] && (top < 0 || nsdf[i] > nsdf[top])) top = i;
        i++;
      }
      if (top >= minLag) {
        const p = this.parabola(top);
        peaks.push(p);
        best = Math.max(best, p.value);
      }
    }
    return peaks.find((p) => p.value >= PEAK_RATIO * best) ?? null;
  }

  private parabola(i: number): { lag: number; value: number } {
    const a = this.nsdf[i - 1];
    const b = this.nsdf[i];
    const c = this.nsdf[i + 1];
    const curve = a - 2 * b + c;
    if (curve >= 0) return { lag: i, value: b };
    const shift = Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / curve));
    return { lag: i + shift, value: b - 0.25 * (a - c) * shift };
  }

  /** Measures across several periods, which divides the interpolation error by their count. */
  private refine(lag: number, value: number): number {
    let period = lag;
    for (let k = 2; k * lag * 1.02 < this.maxLag - 1; k++) {
      const reach = Math.max(2, Math.round(lag * 0.04));
      const centre = Math.round(k * period);
      let top = centre;
      for (let j = centre - reach; j <= centre + reach; j++) {
        if (j < this.maxLag && this.nsdf[j] > this.nsdf[top]) top = j;
      }
      if (Math.abs(top - centre) === reach || top >= this.maxLag) break;
      const p = this.parabola(top);
      if (p.value < 0.85 * value) break;
      period = p.lag / k;
    }
    return period;
  }
}

/** McLeod pitch detector that switches to a longer window for bass notes. */
export class PitchDetector {
  private readonly short: McLeod;
  private readonly long: McLeod;

  constructor(readonly sampleRate: number) {
    this.short = new McLeod(sampleRate, Math.round(sampleRate * SHORT_SECONDS));
    this.long = new McLeod(sampleRate, Math.round(sampleRate * LONG_SECONDS));
  }

  /** Samples `detect` needs. A longer buffer is fine: the newest samples are used. */
  get inputLength(): number {
    return this.long.length;
  }

  detect(input: Float32Array): PitchReading | null {
    if (input.length < this.long.length) throw new Error('Input shorter than the analysis window');
    const start = input.length - this.short.length;
    let sum = 0;
    for (let i = start; i < input.length; i++) sum += input[i] * input[i];
    const rms = Math.sqrt(sum / this.short.length);

    const quick = this.short.analyse(input);
    if (quick && quick.freq >= LONG_WINDOW_BELOW && quick.clarity >= 0.8) return { ...quick, rms };
    const slow = this.long.analyse(input);
    return slow && { ...slow, rms };
  }
}
