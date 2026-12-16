/**
 * Unified audit pipeline: ties together physical mass-balance testing,
 * duplicate-load detection, Benford/last-digit forensics, ridge logistic
 * Reconciliation Risk Score, and Bayesian mixture credibility-adjusted rate.
 */

import { computeAdjustedRate, type AdjustedRateResult } from './adjust';
import {
  runDigitForensics,
  runDuplicateLoadDetector,
  runMassBalanceTest,
  type DigitForensicsResult,
  type DuplicateLoadResult,
  type MassBalanceResult,
} from './detectors';
import {
  extractFeatures,
  predictRisk,
  type FeatureVector,
  type RiskModelBundle,
  type RiskPrediction,
} from './model';
import type { LedgerRow, MonthlyRow } from './schema';

export interface AuditResult {
  hasLedger: boolean;
  priorPrevalence: number;
  monthly: MonthlyRow[];
  ledger: LedgerRow[] | null;
  totals: {
    generatedTons: number;
    inboundTons: number;
    residueTons: number;
    shippedTons: number;
    reportedRecycledTons: number;
    reportedRate: number;
    contaminationRate: number;
  };
  massBalance: MassBalanceResult;
  duplicates: DuplicateLoadResult;
  digits: DigitForensicsResult;
  features: FeatureVector;
  risk: RiskPrediction;
  adjusted: AdjustedRateResult;
  notes: string[];
}

export function runAudit(
  monthly: MonthlyRow[],
  ledger: LedgerRow[] | null,
  priorPrevalence: number,
  models: RiskModelBundle,
  extraNotes: string[] = []
): AuditResult {
  const hasLedger = Boolean(ledger && ledger.length > 0);
  const notes = [...extraNotes];

  if (!hasLedger) {
    notes.push(
      'Ledger not provided: switched automatically to the Monthly-Only risk model (mass-balance residual & violation fraction). Upload a shipment ledger to unlock duplicate-load and digit-forensics layers.'
    );
  }

  const massBalance = runMassBalanceTest(monthly);
  const duplicates = runDuplicateLoadDetector(hasLedger ? ledger : null);
  const digits = runDigitForensics(hasLedger ? ledger : null);

  if (hasLedger && !digits.benford.enoughData) {
    notes.push(
      `Benford first-digit test marked "Not enough data" (${digits.benford.sampleSize} account weigh-ins; requires >= 100).`
    );
  }
  if (hasLedger && !digits.lastDigit.enoughData) {
    notes.push(
      `Last-digit uniformity test marked "Not enough data" (${digits.lastDigit.sampleSize} weights; requires >= 100).`
    );
  }

  const features = extractFeatures(massBalance, duplicates, digits);
  const risk = predictRisk(features, models, hasLedger, priorPrevalence);
  const adjusted = computeAdjustedRate(monthly, risk.probability);

  const generatedTons = monthly.reduce((a, r) => a + r.generated_t, 0);
  const inboundTons = monthly.reduce((a, r) => a + r.inbound_t, 0);
  const residueTons = monthly.reduce((a, r) => a + r.residue_t, 0);
  const shippedTons = monthly.reduce((a, r) => a + r.shipped_t, 0);
  const reportedRecycledTons = monthly.reduce((a, r) => a + r.reported_recycled_t, 0);

  return {
    hasLedger,
    priorPrevalence,
    monthly,
    ledger: hasLedger ? ledger : null,
    totals: {
      generatedTons,
      inboundTons,
      residueTons,
      shippedTons,
      reportedRecycledTons,
      reportedRate: generatedTons > 0 ? reportedRecycledTons / generatedTons : 0,
      contaminationRate: inboundTons > 0 ? residueTons / inboundTons : 0,
    },
    massBalance,
    duplicates,
    digits,
    features,
    risk,
    adjusted,
    notes,
  };
}
