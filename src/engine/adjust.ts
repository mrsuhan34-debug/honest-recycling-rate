/**
 * Credibility-adjusted recycling rate via a two-branch Bayesian mixture posterior:
 *   Branch 1 (weight 1 - p): Honest claim => reported_rate * N(1, 0.01)
 *   Branch 2 (weight p):     Physical rebuild from inbound =>
 *       inbound * (1 - reported_contamination - hidden_contam_uncertainty - shrink + inventory) / generated
 *       capped at the reported claim.
 */

import { GENERATOR_ASSUMPTIONS, MASS_BALANCE_NULL } from './config';
import { clip, deriveStream } from './rng';
import type { MonthlyRow } from './schema';

export interface HistogramBin {
  startPct: number;
  endPct: number;
  midPct: number;
  count: number;
  density: number;
}

export interface AdjustedRateResult {
  reportedRate: number;
  medianRate: number;
  meanRate: number;
  ciLow90: number;
  ciHigh90: number;
  plusMinusPctPoints: number;
  overstatedPctPoints: number;
  physicalRebuildMedian: number;
  sampleCount: number;
  histogram: HistogramBin[];
}

function quantile(sorted: Float64Array, q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  const frac = pos - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function computeAdjustedRate(
  monthly: MonthlyRow[],
  riskProbability: number,
  sampleCount = 20_000,
  seed = 202501
): AdjustedRateResult {
  const totalGenerated = monthly.reduce((acc, r) => acc + r.generated_t, 0);
  const totalInbound = monthly.reduce((acc, r) => acc + r.inbound_t, 0);
  const totalResidue = monthly.reduce((acc, r) => acc + r.residue_t, 0);
  const totalReported = monthly.reduce((acc, r) => acc + r.reported_recycled_t, 0);

  const reportedRate = totalGenerated > 0 ? totalReported / totalGenerated : 0;
  const inboundShare = totalGenerated > 0 ? totalInbound / totalGenerated : 0;
  const reportedContam = totalInbound > 0 ? totalResidue / totalInbound : 0.2;

  const p = clip(riskProbability, 0, 1);
  const nMonths = Math.max(1, monthly.length);
  const rng = deriveStream(seed, 'posterior_mixture');

  const samples = new Float64Array(sampleCount);
  const physicalSamples = new Float64Array(Math.min(4000, sampleCount));
  let sumSamples = 0;

  // Shrink prior over [0.010, 0.045] centered near 0.0275
  const shrinkLow = GENERATOR_ASSUMPTIONS.shrinkMin;
  const shrinkHigh = GENERATOR_ASSUMPTIONS.shrinkMax;

  // Annual inventory carry-over SD scales down by 1/sqrt(nMonths)
  const annualInventorySd = MASS_BALANCE_NULL.monthSd / Math.sqrt(nMonths);

  for (let i = 0; i < sampleCount; i++) {
    const useDistrust = rng.next() < p;
    let draw: number;

    if (!useDistrust) {
      // Honest branch: reported claim * N(1, 0.01)
      draw = clip(reportedRate * rng.normal(1.0, 0.01), 0, 1);
    } else {
      // Distrust branch: physical rebuild from inbound tonnage
      const shrink = rng.uniform(shrinkLow, shrinkHigh);
      // Asymmetric slight positive uncertainty for under-reported hidden contamination
      const hiddenContam = Math.max(-0.012, rng.normal(0.008, 0.016));
      const inventoryTerm = rng.normal(0, annualInventorySd);
      const netYield = clip(1 - reportedContam - hiddenContam - shrink + inventoryTerm, 0.02, 0.96);
      const rebuilt = inboundShare * netYield;
      draw = clip(Math.min(rebuilt, reportedRate), 0, 1);
    }

    samples[i] = draw;
    sumSamples += draw;

    if (i < physicalSamples.length) {
      const shrink = rng.uniform(shrinkLow, shrinkHigh);
      const hiddenContam = Math.max(-0.012, rng.normal(0.008, 0.016));
      const inventoryTerm = rng.normal(0, annualInventorySd);
      const netYield = clip(1 - reportedContam - hiddenContam - shrink + inventoryTerm, 0.02, 0.96);
      physicalSamples[i] = clip(Math.min(inboundShare * netYield, reportedRate), 0, 1);
    }
  }

  samples.sort();
  physicalSamples.sort();

  const medianRate = quantile(samples, 0.5);
  const ciLow90 = quantile(samples, 0.05);
  const ciHigh90 = quantile(samples, 0.95);
  const meanRate = sumSamples / sampleCount;
  const plusMinusPctPoints = ((ciHigh90 - ciLow90) / 2) * 100;
  const overstatedPctPoints = Math.max(0, (reportedRate - medianRate) * 100);
  const physicalRebuildMedian = quantile(physicalSamples, 0.5);

  // Build 28-bin posterior histogram covering the samples + reported value
  const minVal = Math.max(0, Math.min(samples[0], reportedRate) - 0.02);
  const maxVal = Math.min(1, Math.max(samples[sampleCount - 1], reportedRate) + 0.02);
  const binCount = 28;
  const width = Math.max(0.002, (maxVal - minVal) / binCount);
  const counts = new Array<number>(binCount).fill(0);

  for (let i = 0; i < sampleCount; i++) {
    const idx = Math.min(binCount - 1, Math.max(0, Math.floor((samples[i] - minVal) / width)));
    counts[idx]++;
  }

  const histogram: HistogramBin[] = counts.map((count, i) => {
    const startPct = (minVal + i * width) * 100;
    const endPct = (minVal + (i + 1) * width) * 100;
    return {
      startPct,
      endPct,
      midPct: (startPct + endPct) / 2,
      count,
      density: count / sampleCount,
    };
  });

  return {
    reportedRate,
    medianRate,
    meanRate,
    ciLow90,
    ciHigh90,
    plusMinusPctPoints,
    overstatedPctPoints,
    physicalRebuildMedian,
    sampleCount,
    histogram,
  };
}
