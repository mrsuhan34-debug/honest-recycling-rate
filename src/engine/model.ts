/**
 * From-scratch ridge-regularized Logistic Regression trained via
 * Iteratively Reweighted Least Squares (IRLS) with Gaussian elimination.
 *
 * Supports:
 * - Full model (5 features when shipment/account ledger is present)
 * - Monthly-only model (2 features when only monthly summary is present)
 * - Prior-prevalence logit shift
 * - Per-feature log-odds contribution decomposition
 */

import { getRiskBand, type RiskBand } from './config';
import type { DigitForensicsResult, DuplicateLoadResult, MassBalanceResult } from './detectors';

export const FULL_FEATURE_NAMES = [
  'mass_z_pos',
  'viol_frac',
  'dup_ton_frac',
  'benford_mad',
  'lastdigit_nlogp',
] as const;

export const MONTHLY_FEATURE_NAMES = ['mass_z_pos', 'viol_frac'] as const;

export const FEATURE_LABELS: Record<string, string> = {
  mass_z_pos: 'Mass-balance residual z (+)',
  viol_frac: 'Violation month fraction',
  dup_ton_frac: 'Suspect duplicate tonnage share',
  benford_mad: 'Benford MAD (commercial accounts)',
  lastdigit_nlogp: 'Last-digit non-uniformity (−log₁₀ p)',
};

export interface FeatureVector {
  mass_z_pos: number;
  viol_frac: number;
  dup_ton_frac: number;
  benford_mad: number;
  lastdigit_nlogp: number;
}

export interface TrainedLogisticModel {
  featureNames: string[];
  means: number[];
  stds: number[];
  intercept: number;
  weights: number[];
  ridgeLambda: number;
  trainPrevalence: number;
  iterations: number;
  converged: boolean;
}

export interface RiskModelBundle {
  version: string;
  trainedAt: string;
  trainCityCount: number;
  full: TrainedLogisticModel;
  monthlyOnly: TrainedLogisticModel;
}

export interface FeatureContribution {
  feature: string;
  label: string;
  rawValue: number;
  standardizedValue: number;
  weight: number;
  logOddsDelta: number;
}

export interface RiskPrediction {
  modelUsed: 'full' | 'monthly_only';
  probability: number;
  score0to100: number;
  band: RiskBand;
  rawLogOdds: number;
  priorShiftLogOdds: number;
  shiftedLogOdds: number;
  interceptLogOdds: number;
  contributions: FeatureContribution[];
}

export function sigmoid(z: number): number {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

export function logit(p: number): number {
  const clamped = Math.max(1e-6, Math.min(1 - 1e-6, p));
  return Math.log(clamped / (1 - clamped));
}

export function extractFeatures(
  massBalance: MassBalanceResult,
  duplicates: DuplicateLoadResult,
  digits: DigitForensicsResult
): FeatureVector {
  return {
    mass_z_pos: Math.max(0, Math.min(35, massBalance.zScore)),
    viol_frac: massBalance.violationFraction,
    dup_ton_frac: duplicates.available ? duplicates.tonnageFraction : 0,
    benford_mad: digits.benford.enoughData && digits.benford.mad !== null ? digits.benford.mad : 0.008,
    lastdigit_nlogp: digits.lastDigit.enoughData ? digits.lastDigit.negLog10P : 0,
  };
}

/** Solve symmetric positive-definite linear system A x = b via Gaussian elimination with partial pivoting. */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-12) continue;

    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / pivot;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let c = r + 1; c < n; c++) {
      sum -= M[r][c] * x[c];
    }
    x[r] = Math.abs(M[r][r]) < 1e-12 ? 0 : sum / M[r][r];
  }
  return x;
}

/**
 * Fit a ridge-regularized logistic regression via IRLS (Newton-Raphson)
 * on standardized features, with L2 penalty applied to feature weights only
 * (intercept unpenalized).
 */
export function fitRidgeLogisticIRLS(
  Xraw: number[][],
  y: number[],
  featureNames: readonly string[],
  ridgeLambda = 1.5,
  maxIter = 40,
  tol = 1e-6
): TrainedLogisticModel {
  const n = Xraw.length;
  const p = featureNames.length;

  // Compute column means and stds for standardization
  const means = new Array<number>(p).fill(0);
  const stds = new Array<number>(p).fill(1);
  for (let j = 0; j < p; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += Xraw[i][j];
    means[j] = s / Math.max(1, n);

    let v = 0;
    for (let i = 0; i < n; i++) {
      const d = Xraw[i][j] - means[j];
      v += d * d;
    }
    const sd = Math.sqrt(v / Math.max(1, n));
    stds[j] = sd > 1e-8 ? sd : 1;
  }

  // Design matrix with intercept column at index 0
  const d = p + 1;
  const Z: number[][] = Xraw.map((row) => {
    const out = new Array<number>(d);
    out[0] = 1;
    for (let j = 0; j < p; j++) {
      out[j + 1] = (row[j] - means[j]) / stds[j];
    }
    return out;
  });

  const posCount = y.reduce((a, b) => a + b, 0);
  const trainPrevalence = posCount / Math.max(1, n);

  const beta = new Array<number>(d).fill(0);
  beta[0] = logit(trainPrevalence);

  let converged = false;
  let iterations = 0;

  for (let iter = 1; iter <= maxIter; iter++) {
    iterations = iter;
    const grad = new Array<number>(d).fill(0);
    const H: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));

    for (let i = 0; i < n; i++) {
      let eta = 0;
      for (let k = 0; k < d; k++) eta += Z[i][k] * beta[k];
      const pi = sigmoid(eta);
      const wi = Math.max(1e-6, pi * (1 - pi));
      const err = pi - y[i];

      for (let j = 0; j < d; j++) {
        grad[j] += Z[i][j] * err;
        const zj = Z[i][j] * wi;
        for (let k = j; k < d; k++) {
          H[j][k] += zj * Z[i][k];
        }
      }
    }

    // Symmetrize Hessian and add L2 ridge penalty on non-intercept weights
    for (let j = 0; j < d; j++) {
      for (let k = 0; k < j; k++) {
        H[j][k] = H[k][j];
      }
      if (j > 0) {
        grad[j] += ridgeLambda * beta[j];
        H[j][j] += ridgeLambda;
      } else {
        H[j][j] += 1e-6;
      }
    }

    // Newton step: H * delta = -grad
    const negGrad = grad.map((g) => -g);
    const delta = solveLinearSystem(H, negGrad);

    // Damped step if norm is very large
    let maxStep = 0;
    for (let j = 0; j < d; j++) maxStep = Math.max(maxStep, Math.abs(delta[j]));
    const stepScale = maxStep > 5 ? 5 / maxStep : 1;

    for (let j = 0; j < d; j++) {
      beta[j] += stepScale * delta[j];
    }

    // Enforce physical monotonicity: forensic anomaly features must have non-negative weights
    for (let j = 1; j < d; j++) {
      if (beta[j] < 0) beta[j] = 0;
    }

    if (maxStep * stepScale < tol) {
      converged = true;
      break;
    }
  }

  return {
    featureNames: [...featureNames],
    means,
    stds,
    intercept: beta[0],
    weights: beta.slice(1),
    ridgeLambda,
    trainPrevalence,
    iterations,
    converged,
  };
}

/**
 * Predict calibrated Reconciliation Risk Score with prior-prevalence logit shift
 * and per-feature log-odds contributions.
 */
export function predictRisk(
  features: FeatureVector,
  bundle: RiskModelBundle,
  hasLedger: boolean,
  priorPrevalence = 0.5
): RiskPrediction {
  const modelUsed = hasLedger ? 'full' : 'monthly_only';
  const model = hasLedger ? bundle.full : bundle.monthlyOnly;

  const contributions: FeatureContribution[] = [];
  let rawLogOdds = model.intercept;

  for (let j = 0; j < model.featureNames.length; j++) {
    const fname = model.featureNames[j] as keyof FeatureVector;
    const rawValue = features[fname];
    const standardizedValue = (rawValue - model.means[j]) / model.stds[j];
    const weight = model.weights[j];
    const logOddsDelta = standardizedValue * weight;
    rawLogOdds += logOddsDelta;

    contributions.push({
      feature: fname,
      label: FEATURE_LABELS[fname] ?? fname,
      rawValue,
      standardizedValue,
      weight,
      logOddsDelta,
    });
  }

  const clampedPrior = Math.max(0.01, Math.min(0.99, priorPrevalence));
  const priorShiftLogOdds = logit(clampedPrior) - logit(model.trainPrevalence);
  const shiftedLogOdds = rawLogOdds + priorShiftLogOdds;
  const probability = sigmoid(shiftedLogOdds);
  const score0to100 = Math.round(probability * 1000) / 10;

  return {
    modelUsed,
    probability,
    score0to100,
    band: getRiskBand(score0to100),
    rawLogOdds,
    priorShiftLogOdds,
    shiftedLogOdds,
    interceptLogOdds: model.intercept,
    contributions,
  };
}
