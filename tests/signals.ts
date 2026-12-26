/** Deterministic noise so failures reproduce. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PluckOptions {
  freq: number;
  sampleRate: number;
  seconds?: number;
  /** Where the string is plucked, as a fraction of its length. */
  position?: number;
  /** Multiplies the first harmonic, e.g. 0.05 for a nearly missing fundamental. */
  fundamental?: number;
  /** Multiplies harmonics 2-4. */
  lowHarmonics?: number;
  /** Stiffness: partial n sits at n f sqrt(1 + B n^2). */
  inharmonicity?: number;
  /** Signal-to-noise ratio in dB over the whole signal. */
  snr?: number;
  /** Mains hum amplitude relative to the signal RMS. */
  hum?: number;
  rms?: number;
  seed?: number;
}

export function pluck(o: PluckOptions): Float32Array {
  const { freq, sampleRate, seconds = 0.6, position = 0.18, fundamental = 1, lowHarmonics = 1, inharmonicity = 0, rms = 0.05 } = o;
  const random = rng(o.seed ?? 1);
  const n = Math.round(seconds * sampleRate);
  const out = new Float64Array(n);
  for (let h = 1; h <= 24; h++) {
    const f = h * freq * Math.sqrt(1 + inharmonicity * h * h);
    if (f > Math.min(sampleRate * 0.45, 8000)) break;
    let amp = Math.abs(Math.sin(Math.PI * h * position)) / h ** 1.3;
    if (h === 1) amp *= fundamental;
    else if (h <= 4) amp *= lowHarmonics;
    const decay = 0.7 + 0.35 * h;
    const phase = random() * 2 * Math.PI;
    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      out[i] += amp * Math.exp(-decay * t) * Math.sin(2 * Math.PI * f * t + phase);
    }
  }
  const scale = rms / Math.sqrt(out.reduce((s, v) => s + v * v, 0) / n);
  const noiseRms = o.snr === undefined ? 0 : rms / 10 ** (o.snr / 20);
  const result = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const gauss = noiseRms ? Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()) : 0;
    const hum = (o.hum ?? 0) * rms * Math.SQRT2 * Math.sin((2 * Math.PI * 60 * i) / sampleRate);
    result[i] = out[i] * scale + gauss * noiseRms + hum;
  }
  return result;
}
