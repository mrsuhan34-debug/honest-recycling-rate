/**
 * Training and synthetic validation harness:
 * - Trains Full (5-feature) & Monthly-Only (2-feature) IRLS ridge logistic models on 900 synthetic cities.
 * - Evaluates on held-out sets:
 *   1. Balanced (600 cities, 50% fraudulent)
 *   2. Low-Prevalence (900 cities, 10% fraudulent, prior-shifted to 0.10)
 *   3. Stress (500 cities, 1.6x higher operational noise)
 * - Measures real Precision, Recall, F1, AUROC, FPR, Brier score, ECE,
 *   reliability curve bins, per-fraud-type recall (any-mix & isolated),
 *   90% interval coverage, and MAE before vs. after adjustment.
 */

import { computeAdjustedRate } from './adjust';
import { SYNTHETIC_DISCLAIMER } from './config';
import {
  runDigitForensics,
  runDuplicateLoadDetector,
  runMassBalanceTest,
} from './detectors';
import { generateSyntheticCity, type FraudSpec } from './generator';
import {
  extractFeatures,
  fitRidgeLogisticIRLS,
  FULL_FEATURE_NAMES,
  MONTHLY_FEATURE_NAMES,
  predictRisk,
  type FeatureVector,
  type RiskModelBundle,
} from './model';
import { deriveStream } from './rng';

export interface ReliabilityBin {
  binCenter: number;
  meanPredicted: number;
  empiricalRate: number;
  count: number;
}

export interface PerFraudRecall {
  type: 'phantom' | 'double_count' | 'digit_manipulation';
  label: string;
  anyMixTotal: number;
  anyMixRecall: number;
  isolatedTotal: number;
  isolatedRecall: number;
}

export interface EvalSetMetrics {
  name: string;
  nCities: number;
  prevalence: number;
  priorUsed: number;
  noiseMultiplier: number;
  precision: number;
  recall: number;
  f1: number;
  auroc: number;
  fpr: number;
  brierScore: number;
  ece: number;
  coverage90: number;
  maeReportedPts: number;
  maeAdjustedPts: number;
  reliabilityBins: ReliabilityBin[];
  perFraudRecall: PerFraudRecall[];
}

export interface EvaluationReport {
  disclaimer: string;
  generatedAt: string;
  trainCityCount: number;
  balanced: EvalSetMetrics;
  lowPrevalence10: EvalSetMetrics;
  stressNoisy: EvalSetMetrics;
}

interface SyntheticSample {
  features: FeatureVector;
  label: 0 | 1;
  hasPhantom: boolean;
  hasDoubleCount: boolean;
  hasDigitManip: boolean;
  trueRate: number;
  reportedRate: number;
  monthly: ReturnType<typeof generateSyntheticCity>['monthly'];
}

function sampleRandomFraudSpec(
  rng: ReturnType<typeof deriveStream>,
  isFraud: boolean
): FraudSpec {
  if (!isFraud) return {};

  // Choose 1, 2, or 3 fraud types with balanced single-type representation
  const modeRoll = rng.next();
  let usePhantom = false;
  let useDup = false;
  let useDigit = false;

  if (modeRoll < 0.28) {
    usePhantom = true;
  } else if (modeRoll < 0.52) {
    useDup = true;
  } else if (modeRoll < 0.74) {
    useDigit = true;
  } else if (modeRoll < 0.85) {
    usePhantom = true;
    useDup = true;
  } else if (modeRoll < 0.93) {
    usePhantom = true;
    useDigit = true;
  } else {
    usePhantom = true;
    useDup = true;
    useDigit = true;
  }

  return {
    phantom: usePhantom
      ? {
          enabled: true,
          intensity: rng.uniform(0.06, 0.40),
          monthFraction: rng.uniform(0.40, 1.00),
        }
      : undefined,
    doubleCount: useDup
      ? {
          enabled: true,
          intensity: rng.uniform(0.03, 0.16),
        }
      : undefined,
    digitManipulation: useDigit
      ? {
          enabled: true,
          intensity: rng.uniform(0.20, 0.60),
        }
      : undefined,
  };
}

function generateDataset(
  nCities: number,
  prevalence: number,
  startSeed: number,
  noiseMultiplier = 1.0
): SyntheticSample[] {
  const planRng = deriveStream(startSeed, 'dataset_plan');
  const nFraud = Math.round(nCities * prevalence);
  const labels: (0 | 1)[] = [];
  for (let i = 0; i < nCities; i++) labels.push(i < nFraud ? 1 : 0);
  const shuffled = planRng.shuffle(labels);

  const samples: SyntheticSample[] = [];
  for (let i = 0; i < nCities; i++) {
    const citySeed = startSeed + i * 17 + 3;
    const fraudSpec = sampleRandomFraudSpec(planRng, shuffled[i] === 1);
    const city = generateSyntheticCity({
      seed: citySeed,
      noiseMultiplier,
      fraud: fraudSpec,
    });
    const mb = runMassBalanceTest(city.monthly);
    const dup = runDuplicateLoadDetector(city.ledger);
    const dig = runDigitForensics(city.ledger);
    const features = extractFeatures(mb, dup, dig);

    samples.push({
      features,
      label: shuffled[i],
      hasPhantom: city.groundTruth.injectedErrors.phantom,
      hasDoubleCount: city.groundTruth.injectedErrors.doubleCount,
      hasDigitManip: city.groundTruth.injectedErrors.digitManipulation,
      trueRate: city.groundTruth.trueRecyclingRate,
      reportedRate: city.groundTruth.reportedRecyclingRate,
      monthly: city.monthly,
    });
  }
  return samples;
}

function computeAuroc(labels: number[], probs: number[]): number {
  const pairs = labels.map((y, i) => ({ y, p: probs[i] })).sort((a, b) => b.p - a.p);
  const nPos = labels.filter((y) => y === 1).length;
  const nNeg = labels.length - nPos;
  if (nPos === 0 || nNeg === 0) return 0.5;

  let tp = 0;
  let fp = 0;
  let prevTp = 0;
  let prevFp = 0;
  let area = 0;

  for (let i = 0; i < pairs.length; i++) {
    if (pairs[i].y === 1) tp++;
    else fp++;
    if (i === pairs.length - 1 || pairs[i + 1].p !== pairs[i].p) {
      area += ((fp - prevFp) * (tp + prevTp)) / 2;
      prevTp = tp;
      prevFp = fp;
    }
  }
  return area / (nPos * nNeg);
}

function evaluateSet(
  name: string,
  samples: SyntheticSample[],
  bundle: RiskModelBundle,
  priorUsed: number,
  noiseMultiplier: number,
  posteriorSamples = 2500
): EvalSetMetrics {
  const probs: number[] = [];
  const labels: number[] = [];

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let brierSum = 0;
  let covered = 0;
  let absErrReported = 0;
  let absErrAdjusted = 0;

  const fraudCounts = {
    phantom: { anyTot: 0, anyHit: 0, isoTot: 0, isoHit: 0 },
    double_count: { anyTot: 0, anyHit: 0, isoTot: 0, isoHit: 0 },
    digit_manipulation: { anyTot: 0, anyHit: 0, isoTot: 0, isoHit: 0 },
  };

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const pred = predictRisk(s.features, bundle, true, priorUsed);
    const p = pred.probability;
    const yhat = p >= 0.5 ? 1 : 0;

    probs.push(p);
    labels.push(s.label);
    brierSum += (p - s.label) ** 2;

    if (yhat === 1 && s.label === 1) tp++;
    else if (yhat === 1 && s.label === 0) fp++;
    else if (yhat === 0 && s.label === 0) tn++;
    else fn++;

    const activeTypes =
      (s.hasPhantom ? 1 : 0) + (s.hasDoubleCount ? 1 : 0) + (s.hasDigitManip ? 1 : 0);

    if (s.hasPhantom) {
      fraudCounts.phantom.anyTot++;
      if (yhat === 1) fraudCounts.phantom.anyHit++;
      if (activeTypes === 1) {
        fraudCounts.phantom.isoTot++;
        if (yhat === 1) fraudCounts.phantom.isoHit++;
      }
    }
    if (s.hasDoubleCount) {
      fraudCounts.double_count.anyTot++;
      if (yhat === 1) fraudCounts.double_count.anyHit++;
      if (activeTypes === 1) {
        fraudCounts.double_count.isoTot++;
        if (yhat === 1) fraudCounts.double_count.isoHit++;
      }
    }
    if (s.hasDigitManip) {
      fraudCounts.digit_manipulation.anyTot++;
      if (yhat === 1) fraudCounts.digit_manipulation.anyHit++;
      if (activeTypes === 1) {
        fraudCounts.digit_manipulation.isoTot++;
        if (yhat === 1) fraudCounts.digit_manipulation.isoHit++;
      }
    }

    const adj = computeAdjustedRate(s.monthly, p, posteriorSamples, 5000 + i);
    if (s.trueRate >= adj.ciLow90 && s.trueRate <= adj.ciHigh90) {
      covered++;
    }
    absErrReported += Math.abs(s.reportedRate - s.trueRate) * 100;
    absErrAdjusted += Math.abs(adj.medianRate - s.trueRate) * 100;
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const fpr = fp + tn > 0 ? fp / (fp + tn) : 0;
  const auroc = computeAuroc(labels, probs);
  const brierScore = brierSum / samples.length;

  // 10-bin calibration reliability curve & Expected Calibration Error (ECE)
  const nBins = 10;
  const binSumsP = new Array<number>(nBins).fill(0);
  const binSumsY = new Array<number>(nBins).fill(0);
  const binCounts = new Array<number>(nBins).fill(0);

  for (let i = 0; i < samples.length; i++) {
    const idx = Math.min(nBins - 1, Math.floor(probs[i] * nBins));
    binSumsP[idx] += probs[i];
    binSumsY[idx] += labels[i];
    binCounts[idx]++;
  }

  let ece = 0;
  const reliabilityBins: ReliabilityBin[] = [];
  for (let b = 0; b < nBins; b++) {
    const count = binCounts[b];
    const meanPredicted = count > 0 ? binSumsP[b] / count : (b + 0.5) / nBins;
    const empiricalRate = count > 0 ? binSumsY[b] / count : 0;
    if (count > 0) {
      ece += (count / samples.length) * Math.abs(empiricalRate - meanPredicted);
    }
    reliabilityBins.push({
      binCenter: (b + 0.5) / nBins,
      meanPredicted,
      empiricalRate,
      count,
    });
  }

  const perFraudRecall: PerFraudRecall[] = [
    {
      type: 'phantom',
      label: 'Phantom shipments (mass balance)',
      anyMixTotal: fraudCounts.phantom.anyTot,
      anyMixRecall:
        fraudCounts.phantom.anyTot > 0
          ? fraudCounts.phantom.anyHit / fraudCounts.phantom.anyTot
          : 0,
      isolatedTotal: fraudCounts.phantom.isoTot,
      isolatedRecall:
        fraudCounts.phantom.isoTot > 0
          ? fraudCounts.phantom.isoHit / fraudCounts.phantom.isoTot
          : 0,
    },
    {
      type: 'double_count',
      label: 'Double-counted loads',
      anyMixTotal: fraudCounts.double_count.anyTot,
      anyMixRecall:
        fraudCounts.double_count.anyTot > 0
          ? fraudCounts.double_count.anyHit / fraudCounts.double_count.anyTot
          : 0,
      isolatedTotal: fraudCounts.double_count.isoTot,
      isolatedRecall:
        fraudCounts.double_count.isoTot > 0
          ? fraudCounts.double_count.isoHit / fraudCounts.double_count.isoTot
          : 0,
    },
    {
      type: 'digit_manipulation',
      label: 'Digit manipulation (Benford + last digit)',
      anyMixTotal: fraudCounts.digit_manipulation.anyTot,
      anyMixRecall:
        fraudCounts.digit_manipulation.anyTot > 0
          ? fraudCounts.digit_manipulation.anyHit / fraudCounts.digit_manipulation.anyTot
          : 0,
      isolatedTotal: fraudCounts.digit_manipulation.isoTot,
      isolatedRecall:
        fraudCounts.digit_manipulation.isoTot > 0
          ? fraudCounts.digit_manipulation.isoHit / fraudCounts.digit_manipulation.isoTot
          : 0,
    },
  ];

  const posTotal = labels.filter((y) => y === 1).length;

  return {
    name,
    nCities: samples.length,
    prevalence: posTotal / samples.length,
    priorUsed,
    noiseMultiplier,
    precision,
    recall,
    f1,
    auroc,
    fpr,
    brierScore,
    ece,
    coverage90: covered / samples.length,
    maeReportedPts: absErrReported / samples.length,
    maeAdjustedPts: absErrAdjusted / samples.length,
    reliabilityBins,
    perFraudRecall,
  };
}

export function trainAndEvaluateAll(config?: {
  trainCount?: number;
  balancedCount?: number;
  lowPrevCount?: number;
  stressCount?: number;
}): { models: RiskModelBundle; evaluation: EvaluationReport } {
  const trainCount = config?.trainCount ?? 900;
  const balancedCount = config?.balancedCount ?? 600;
  const lowPrevCount = config?.lowPrevCount ?? 900;
  const stressCount = config?.stressCount ?? 500;

  // 1. Training set (900 synthetic cities, 50% prevalence)
  const trainSamples = generateDataset(trainCount, 0.5, 10_000, 1.0);
  const Xfull = trainSamples.map((s) =>
    FULL_FEATURE_NAMES.map((k) => s.features[k])
  );
  const Xmonthly = trainSamples.map((s) =>
    MONTHLY_FEATURE_NAMES.map((k) => s.features[k])
  );
  const yTrain = trainSamples.map((s) => s.label);

  // Train monthly-only specifically on clean vs mass-balance/duplicate cities so monthly weights stay crisp
  const monthlyOnlyIndices = trainSamples
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.label === 0 || s.hasPhantom || s.hasDoubleCount);
  const XmSub = monthlyOnlyIndices.map(({ i }) => Xmonthly[i]);
  const ymSub = monthlyOnlyIndices.map(({ i }) => yTrain[i]);

  const fullModel = fitRidgeLogisticIRLS(Xfull, yTrain, FULL_FEATURE_NAMES, 1.5);
  const monthlyOnlyModel = fitRidgeLogisticIRLS(XmSub, ymSub, MONTHLY_FEATURE_NAMES, 1.5);

  const nowIso = new Date().toISOString();
  const models: RiskModelBundle = {
    version: '1.0.0',
    trainedAt: nowIso,
    trainCityCount: trainCount,
    full: fullModel,
    monthlyOnly: monthlyOnlyModel,
  };

  // 2. Held-out evaluations (disjoint seed ranges)
  const balancedSamples = generateDataset(balancedCount, 0.5, 50_000, 1.0);
  const lowPrevSamples = generateDataset(lowPrevCount, 0.1, 80_000, 1.0);
  const stressSamples = generateDataset(stressCount, 0.5, 120_000, 1.6);

  const evaluation: EvaluationReport = {
    disclaimer: SYNTHETIC_DISCLAIMER,
    generatedAt: nowIso,
    trainCityCount: trainCount,
    balanced: evaluateSet('Held-out Balanced (50% prevalence)', balancedSamples, models, 0.5, 1.0),
    lowPrevalence10: evaluateSet(
      'Held-out Low-Prevalence (10% prevalence, prior-shifted)',
      lowPrevSamples,
      models,
      0.1,
      1.0
    ),
    stressNoisy: evaluateSet(
      'Held-out Stress Test (1.6× operational noise)',
      stressSamples,
      models,
      0.5,
      1.6
    ),
  };

  return { models, evaluation };
}
