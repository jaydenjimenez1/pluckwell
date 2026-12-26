/**
 * Plucked-string tone with exact pitch. Harmonics are kept strong so that bass
 * notes stay audible on a phone speaker, which cannot reproduce their fundamentals.
 */
export function renderPluck(freq: number, sampleRate: number, seconds = 2.6): Float32Array {
  const n = Math.round(seconds * sampleRate);
  const out = new Float32Array(n);
  const tilt = freq < 130 ? 0.55 : 1.1;
  for (let h = 1; h <= 20 && h * freq < Math.min(6000, sampleRate * 0.45); h++) {
    const w = (2 * Math.PI * h * freq) / sampleRate;
    const r = Math.exp(-(0.9 + 0.22 * h) / sampleRate);
    const amp = Math.abs(Math.sin(Math.PI * h * 0.21)) / h ** tilt;
    // Two-pole resonator: a decaying sine without calling sin() per sample.
    let y1 = 0;
    let y2 = -amp * Math.sin(w) / r;
    const c = 2 * r * Math.cos(w);
    for (let i = 0; i < n; i++) {
      const y = c * y1 - r * r * y2;
      out[i] += y;
      y2 = y1;
      y1 = y;
    }
  }
  const fadeIn = Math.round(0.003 * sampleRate);
  const fadeOut = Math.round(0.25 * sampleRate);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    out[i] *= Math.min(1, i / fadeIn, (n - i) / fadeOut);
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] *= 0.95 / peak;
  return out;
}
