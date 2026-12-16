/**
 * Deterministic PRNG with independent named sub-streams so toggling any fraud
 * injection never disturbs the honest base city stream or other fraud streams.
 */

function hashStringToUint32(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export class SeededRng {
  private state: number;
  private spareNormal: number | null = null;

  constructor(seed: number | string) {
    if (typeof seed === 'string') {
      this.state = hashStringToUint32(seed) || 0x9e3779b9;
    } else {
      this.state = (Math.floor(seed) >>> 0) || 0x9e3779b9;
    }
  }

  /** Derive a completely independent child stream from a string salt. */
  fork(streamName: string): SeededRng {
    return new SeededRng(`${this.state}:${streamName}`);
  }

  /** Uniform float in [0, 1). */
  next(): number {
    // Mulberry32
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform float in [min, max). */
  uniform(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** Uniform integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    return Math.floor(this.uniform(min, max + 1));
  }

  /** Standard normal N(0, 1) via Box-Muller transform. */
  normal(mean = 0, sd = 1): number {
    if (this.spareNormal !== null) {
      const z = this.spareNormal;
      this.spareNormal = null;
      return mean + sd * z;
    }
    let u = 0;
    let v = 0;
    while (u <= 1e-12) u = this.next();
    while (v <= 1e-12) v = this.next();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    const z0 = mag * Math.cos(2.0 * Math.PI * v);
    const z1 = mag * Math.sin(2.0 * Math.PI * v);
    this.spareNormal = z1;
    return mean + sd * z0;
  }

  /** Log-normal draw exp(lnMean + lnSd * Z). */
  lognormal(lnMean: number, lnSd: number): number {
    return Math.exp(this.normal(lnMean, lnSd));
  }

  /** Pick an element from a non-empty array uniformly. */
  choice<T>(items: readonly T[]): T {
    return items[this.int(0, items.length - 1)];
  }

  /** Pick an index according to positive weights. */
  weightedIndex(weights: readonly number[]): number {
    let total = 0;
    for (let i = 0; i < weights.length; i++) total += weights[i];
    let r = this.next() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) return i;
    }
    return weights.length - 1;
  }

  /** Fisher-Yates shuffle returning a new array. */
  shuffle<T>(items: readonly T[]): T[] {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }
}

export function deriveStream(seed: number, streamName: string): SeededRng {
  return new SeededRng(`honest-rate:v2:seed=${seed}:stream=${streamName}`);
}

export function clip(x: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, x));
}
