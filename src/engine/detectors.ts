/**
 * Three independent forensic detection layers:
 * 1. Physical Mass-Balance Hierarchical Residual Test
 * 2. Duplicate-Load Detector (exact, re-ticketed, and weight-jittered)
 * 3. Digit Forensics (Benford First-Digit on commercial accounts only; Last-Digit Uniformity on all weights)
 */

import { DETECTOR_CONFIG, GENERATOR_ASSUMPTIONS, MASS_BALANCE_NULL } from './config';
import type { LedgerRow, MonthlyRow } from './schema';

// ---------------------------------------------------------------------------
// Exact statistical distribution helpers (no external stats library needed)
// ---------------------------------------------------------------------------

/** Complementary error function erfc(x) — Abramowitz & Stegun 7.1.26 (max error 1.5e-7). */
export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? ans : 2 - ans;
}

/** Upper tail survival probability P(Z >= z) for standard normal Z ~ N(0, 1). */
export function normalSurvival(z: number): number {
  if (z > 8.5) {
    // Mills ratio asymptotic approximation to avoid underflow to 0 for extreme z
    return Math.exp(-0.5 * z * z) / (z * Math.sqrt(2 * Math.PI));
  }
  return Math.max(1e-300, 0.5 * erfc(z / Math.SQRT2));
}

/** Log-gamma function via Lanczos approximation. */
function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm1 = z - 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) {
    x += p[i] / (zm1 + i);
  }
  const t = zm1 + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm1 + 0.5) * Math.log(t) - t + Math.log(x);
}

/** Regularized upper incomplete gamma Q(a, x) = P(Gamma(a, 1) >= x) for chi-square p-values. */
function gammaUpperQ(a: number, x: number): number {
  if (x <= 0) return 1;
  if (x < a + 1) {
    // Series representation for P(a, x), then Q = 1 - P
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 1; n <= 200; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-12) break;
    }
    const p = sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
    return Math.max(0, Math.min(1, 1 - p));
  }
  // Lentz continued fraction for Q(a, x)
  let b = x + 1 - a;
  let c = 1 / 1e-30;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = b + an / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  const q = Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
  return Math.max(1e-300, Math.min(1, q));
}

/** Chi-square upper-tail p-value P(X^2_df >= chi2). */
export function chiSquarePValue(chi2: number, df: number): number {
  if (!Number.isFinite(chi2) || chi2 <= 0) return 1;
  return gammaUpperQ(df / 2, chi2 / 2);
}

// ---------------------------------------------------------------------------
// 1. Physical Mass-Balance Detector
// ---------------------------------------------------------------------------

export interface MonthlyResidualEvidence {
  month: string;
  inbound_t: number;
  residue_t: number;
  shipped_t: number;
  reported_recycled_t: number;
  residual: number;
  isViolation: boolean;
  unexplainedTons: number;
}

export interface MassBalanceResult {
  zScore: number;
  pValue: number;
  meanResidual: number;
  violationMonths: number;
  totalMonths: number;
  violationFraction: number;
  unexplainedTons: number;
  status: 'Pass' | 'Elevated' | 'Fail';
  explanation: string;
  evidenceRows: MonthlyResidualEvidence[];
}

export function runMassBalanceTest(monthly: MonthlyRow[]): MassBalanceResult {
  const n = monthly.length;
  const evidenceRows: MonthlyResidualEvidence[] = [];
  let sumResidual = 0;
  let violationMonths = 0;
  let unexplainedTons = 0;

  for (const row of monthly) {
    const residual = (row.shipped_t + row.residue_t - row.inbound_t) / row.inbound_t;
    const isViolation = residual > MASS_BALANCE_NULL.violationThreshold;
    if (isViolation) violationMonths++;

    // Excess shipped tonnage above what the honest null mean (-2.75% shrink) physically allows
    const maxHonestShipped = Math.max(
      0,
      row.inbound_t * (1 + MASS_BALANCE_NULL.mean) - row.residue_t
    );
    const excess = Math.max(0, row.shipped_t - maxHonestShipped);
    unexplainedTons += excess;

    sumResidual += residual;
    evidenceRows.push({
      month: row.month,
      inbound_t: row.inbound_t,
      residue_t: row.residue_t,
      shipped_t: row.shipped_t,
      reported_recycled_t: row.reported_recycled_t,
      residual,
      isViolation,
      unexplainedTons: excess,
    });
  }

  const meanResidual = n > 0 ? sumResidual / n : 0;
  const se = Math.sqrt(
    MASS_BALANCE_NULL.betweenFacilitySd ** 2 +
      (MASS_BALANCE_NULL.monthSd ** 2) / Math.max(1, n)
  );
  const zScore = (meanResidual - MASS_BALANCE_NULL.mean) / se;
  const pValue = normalSurvival(zScore);
  const violationFraction = n > 0 ? violationMonths / n : 0;

  let status: 'Pass' | 'Elevated' | 'Fail' = 'Pass';
  if (zScore >= 3.2 || violationFraction >= 0.25) {
    status = 'Fail';
  } else if (zScore >= 1.96 || violationMonths >= 1) {
    status = 'Elevated';
  }

  const explanation =
    status === 'Pass'
      ? `Monthly shipped + residue mass stays within the physical shrink envelope (mean residual ${(meanResidual * 100).toFixed(2)}%, z = ${zScore.toFixed(2)}).`
      : `Outbound shipped + residue exceeds physical inbound material (mean residual ${(meanResidual * 100).toFixed(2)}%, z = ${zScore.toFixed(2)}, ${violationMonths}/${n} violation months, ~${Math.round(unexplainedTons).toLocaleString()} unexplained tons).`;

  return {
    zScore,
    pValue,
    meanResidual,
    violationMonths,
    totalMonths: n,
    violationFraction,
    unexplainedTons,
    status,
    explanation,
    evidenceRows,
  };
}

// ---------------------------------------------------------------------------
// 2. Duplicate-Load Detector
// ---------------------------------------------------------------------------

export type DuplicateReason = 'Repeated Ticket' | 'Exact Match' | 'Jittered Weight (±0.1%)';

export interface DuplicatePairEvidence {
  month: string;
  buyer: string;
  material: string;
  shipDate: string;
  ticketA: string;
  ticketB: string;
  weightA_lb: number;
  weightB_lb: number;
  diffPct: number;
  reason: DuplicateReason;
  suspectTons: number;
}

export interface DuplicateLoadResult {
  available: boolean;
  suspectLoads: number;
  totalShipments: number;
  suspectTons: number;
  totalShippedTons: number;
  tonnageFraction: number;
  status: 'Pass' | 'Elevated' | 'Fail' | 'Unavailable';
  explanation: string;
  evidenceRows: DuplicatePairEvidence[];
  suspectTonsByMonth: Record<string, number>;
}

export function runDuplicateLoadDetector(ledger: LedgerRow[] | null): DuplicateLoadResult {
  if (!ledger || ledger.length === 0) {
    return {
      available: false,
      suspectLoads: 0,
      totalShipments: 0,
      suspectTons: 0,
      totalShippedTons: 0,
      tonnageFraction: 0,
      status: 'Unavailable',
      explanation: 'No shipment ledger uploaded; duplicate-load check skipped.',
      evidenceRows: [],
      suspectTonsByMonth: {},
    };
  }

  const shipments = ledger.filter((r) => r.kind === 'shipment');
  const totalShipments = shipments.length;
  const totalShippedTons =
    shipments.reduce((acc, r) => acc + r.weight_lb, 0) / GENERATOR_ASSUMPTIONS.lbPerShortTon;

  const flaggedIndices = new Set<number>();
  const evidenceRows: DuplicatePairEvidence[] = [];
  const suspectTonsByMonth: Record<string, number> = {};

  // Pass 1: Repeated non-empty ticket numbers
  const ticketMap = new Map<string, number>();
  for (let i = 0; i < shipments.length; i++) {
    const row = shipments[i];
    const tkt = row.ticket_no?.trim();
    if (!tkt) continue;
    const prevIdx = ticketMap.get(tkt);
    if (prevIdx !== undefined) {
      const prev = shipments[prevIdx];
      flaggedIndices.add(i);
      const diffPct =
        Math.abs(row.weight_lb - prev.weight_lb) / Math.max(1, prev.weight_lb);
      const tons = row.weight_lb / GENERATOR_ASSUMPTIONS.lbPerShortTon;
      suspectTonsByMonth[row.month] = (suspectTonsByMonth[row.month] ?? 0) + tons;
      evidenceRows.push({
        month: row.month,
        buyer: row.buyer ?? 'Unknown',
        material: row.material ?? 'Unknown',
        shipDate: row.ship_date ?? row.month,
        ticketA: prev.ticket_no ?? '—',
        ticketB: tkt,
        weightA_lb: prev.weight_lb,
        weightB_lb: row.weight_lb,
        diffPct,
        reason: 'Repeated Ticket',
        suspectTons: tons,
      });
    } else {
      ticketMap.set(tkt, i);
    }
  }

  // Pass 2: Same buyer + material + day within 0.15% weight tolerance (or exact weight within month if dates missing)
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < shipments.length; i++) {
    const row = shipments[i];
    const dateKey = row.ship_date ?? `MONTH:${row.month}`;
    const key = `${dateKey}||${row.buyer ?? ''}||${row.material ?? ''}`;
    const list = buckets.get(key);
    if (list) list.push(i);
    else buckets.set(key, [i]);
  }

  for (const [, indices] of buckets.entries()) {
    if (indices.length < 2) continue;
    // Sort by weight to find close pairs in O(k log k)
    const sorted = indices.slice().sort((a, b) => shipments[a].weight_lb - shipments[b].weight_lb);
    for (let p = 1; p < sorted.length; p++) {
      const idxA = sorted[p - 1];
      const idxB = sorted[p];
      if (flaggedIndices.has(idxB)) continue;

      const a = shipments[idxA];
      const b = shipments[idxB];
      const hasDate = Boolean(a.ship_date && b.ship_date);
      const relDiff = Math.abs(b.weight_lb - a.weight_lb) / Math.max(1, a.weight_lb);

      const isMatch = hasDate
        ? relDiff <= DETECTOR_CONFIG.duplicateWeightRelTol
        : Math.abs(b.weight_lb - a.weight_lb) < 1e-6;

      if (isMatch) {
        flaggedIndices.add(idxB);
        const tons = b.weight_lb / GENERATOR_ASSUMPTIONS.lbPerShortTon;
        suspectTonsByMonth[b.month] = (suspectTonsByMonth[b.month] ?? 0) + tons;
        evidenceRows.push({
          month: b.month,
          buyer: b.buyer ?? 'Unknown',
          material: b.material ?? 'Unknown',
          shipDate: b.ship_date ?? b.month,
          ticketA: a.ticket_no ?? '—',
          ticketB: b.ticket_no ?? '—',
          weightA_lb: a.weight_lb,
          weightB_lb: b.weight_lb,
          diffPct: relDiff,
          reason: relDiff < 1e-6 ? 'Exact Match' : 'Jittered Weight (±0.1%)',
          suspectTons: tons,
        });
      }
    }
  }

  const suspectLoads = flaggedIndices.size;
  let suspectTons = 0;
  for (const idx of flaggedIndices) {
    suspectTons += shipments[idx].weight_lb / GENERATOR_ASSUMPTIONS.lbPerShortTon;
  }
  const tonnageFraction = totalShippedTons > 0 ? suspectTons / totalShippedTons : 0;

  const repeatedTicketCount = evidenceRows.filter((e) => e.reason === 'Repeated Ticket').length;
  let status: 'Pass' | 'Elevated' | 'Fail' = 'Pass';
  if (tonnageFraction >= 0.02 || repeatedTicketCount >= 4) {
    status = 'Fail';
  } else if (tonnageFraction >= 0.008 || repeatedTicketCount >= 1) {
    status = 'Elevated';
  }

  const explanation =
    suspectLoads === 0
      ? `Scanned ${totalShipments.toLocaleString()} outbound loads; zero repeated tickets or near-identical same-day buyer/material pairs detected.`
      : `Flagged ${suspectLoads} suspect duplicate load(s) totaling ${suspectTons.toFixed(1)} tons (${(tonnageFraction * 100).toFixed(2)}% of shipped tonnage).`;

  return {
    available: true,
    suspectLoads,
    totalShipments,
    suspectTons,
    totalShippedTons,
    tonnageFraction,
    status,
    explanation,
    evidenceRows,
    suspectTonsByMonth,
  };
}

// ---------------------------------------------------------------------------
// 3. Digit Forensics (Benford on Accounts ONLY + Last-Digit on All Weights)
// ---------------------------------------------------------------------------

export const BENFORD_EXPECTED = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) =>
  Math.log10(1 + 1 / d)
);

export type BenfordConformityBand =
  | 'Close conformity'
  | 'Acceptable conformity'
  | 'Marginal conformity'
  | 'Nonconformity'
  | 'Not enough data';

export interface DigitBin {
  digit: number;
  observedCount: number;
  observedShare: number;
  expectedShare: number;
}

export interface BenfordResult {
  available: boolean;
  enoughData: boolean;
  sampleSize: number;
  chiSquare: number | null;
  pValue: number | null;
  mad: number | null;
  conformityBand: BenfordConformityBand;
  status: 'Pass' | 'Elevated' | 'Fail' | 'Not enough data';
  explanation: string;
  bins: DigitBin[];
}

export interface LastDigitResult {
  available: boolean;
  enoughData: boolean;
  sampleSize: number;
  chiSquare: number | null;
  pValue: number | null;
  negLog10P: number;
  zeroFiveShare: number;
  status: 'Pass' | 'Elevated' | 'Fail' | 'Not enough data';
  explanation: string;
  bins: DigitBin[];
}

export interface DigitForensicsResult {
  benford: BenfordResult;
  lastDigit: LastDigitResult;
}

function leadingDigit(x: number): number | null {
  if (!Number.isFinite(x) || x <= 0) return null;
  const s = Math.abs(x).toExponential();
  const d = Number(s[0]);
  return d >= 1 && d <= 9 ? d : null;
}

function terminalIntegerDigit(x: number): number | null {
  if (!Number.isFinite(x) || x <= 0) return null;
  return Math.round(Math.abs(x)) % 10;
}

export function runDigitForensics(ledger: LedgerRow[] | null): DigitForensicsResult {
  if (!ledger || ledger.length === 0) {
    return {
      benford: {
        available: false,
        enoughData: false,
        sampleSize: 0,
        chiSquare: null,
        pValue: null,
        mad: null,
        conformityBand: 'Not enough data',
        status: 'Not enough data',
        explanation: 'No ledger uploaded; Benford first-digit test requires at least 100 commercial account weigh-ins.',
        bins: BENFORD_EXPECTED.map((e, i) => ({
          digit: i + 1,
          observedCount: 0,
          observedShare: 0,
          expectedShare: e,
        })),
      },
      lastDigit: {
        available: false,
        enoughData: false,
        sampleSize: 0,
        chiSquare: null,
        pValue: null,
        negLog10P: 0,
        zeroFiveShare: 0,
        status: 'Not enough data',
        explanation: 'No ledger uploaded; last-digit uniformity test requires at least 100 ledger weigh-ins.',
        bins: Array.from({ length: 10 }, (_, d) => ({
          digit: d,
          observedCount: 0,
          observedShare: 0,
          expectedShare: 0.1,
        })),
      },
    };
  }

  // --- Benford First-Digit strictly on commercial `account` rows ---
  const accounts = ledger.filter((r) => r.kind === 'account');
  const benfordCounts = new Array<number>(9).fill(0);
  let nBenford = 0;
  for (const r of accounts) {
    const d = leadingDigit(r.weight_lb);
    if (d !== null) {
      benfordCounts[d - 1]++;
      nBenford++;
    }
  }

  const benfordBins: DigitBin[] = BENFORD_EXPECTED.map((exp, i) => ({
    digit: i + 1,
    observedCount: benfordCounts[i],
    observedShare: nBenford > 0 ? benfordCounts[i] / nBenford : 0,
    expectedShare: exp,
  }));

  let benford: BenfordResult;
  if (nBenford < DETECTOR_CONFIG.minDigitSampleSize) {
    benford = {
      available: true,
      enoughData: false,
      sampleSize: nBenford,
      chiSquare: null,
      pValue: null,
      mad: null,
      conformityBand: 'Not enough data',
      status: 'Not enough data',
      explanation: `Only ${nBenford} commercial account weigh-ins found (minimum ${DETECTOR_CONFIG.minDigitSampleSize} required for a valid Benford test). Outbound truckloads are deliberately excluded because they cluster near 41,000 lb.`,
      bins: benfordBins,
    };
  } else {
    let chi2 = 0;
    let absDiffSum = 0;
    for (let i = 0; i < 9; i++) {
      const obs = benfordCounts[i];
      const exp = nBenford * BENFORD_EXPECTED[i];
      chi2 += ((obs - exp) ** 2) / exp;
      absDiffSum += Math.abs(obs / nBenford - BENFORD_EXPECTED[i]);
    }
    const mad = absDiffSum / 9;
    const pValue = chiSquarePValue(chi2, 8);

    let conformityBand: BenfordConformityBand;
    let status: 'Pass' | 'Elevated' | 'Fail';
    if (mad < DETECTOR_CONFIG.benfordMadBands.close) {
      conformityBand = 'Close conformity';
      status = 'Pass';
    } else if (mad < DETECTOR_CONFIG.benfordMadBands.acceptable) {
      conformityBand = 'Acceptable conformity';
      status = 'Pass';
    } else if (mad < DETECTOR_CONFIG.benfordMadBands.marginal) {
      conformityBand = 'Marginal conformity';
      status = 'Elevated';
    } else {
      conformityBand = 'Nonconformity';
      status = 'Fail';
    }

    benford = {
      available: true,
      enoughData: true,
      sampleSize: nBenford,
      chiSquare: chi2,
      pValue,
      mad,
      conformityBand,
      status,
      explanation: `Evaluated on ${nBenford.toLocaleString()} commercial account weigh-ins only (truckloads excluded). Nigrini MAD = ${mad.toFixed(4)} (${conformityBand}), χ² = ${chi2.toFixed(1)} (p = ${pValue < 0.0001 ? pValue.toExponential(1) : pValue.toFixed(3)}).`,
      bins: benfordBins,
    };
  }

  // --- Last-Digit Uniformity on ALL ledger weights ---
  const lastCounts = new Array<number>(10).fill(0);
  let nLast = 0;
  for (const r of ledger) {
    const d = terminalIntegerDigit(r.weight_lb);
    if (d !== null) {
      lastCounts[d]++;
      nLast++;
    }
  }

  const lastBins: DigitBin[] = lastCounts.map((cnt, d) => ({
    digit: d,
    observedCount: cnt,
    observedShare: nLast > 0 ? cnt / nLast : 0,
    expectedShare: 0.1,
  }));

  const zeroFiveShare = nLast > 0 ? (lastCounts[0] + lastCounts[5]) / nLast : 0;

  let lastDigit: LastDigitResult;
  if (nLast < DETECTOR_CONFIG.minDigitSampleSize) {
    lastDigit = {
      available: true,
      enoughData: false,
      sampleSize: nLast,
      chiSquare: null,
      pValue: null,
      negLog10P: 0,
      zeroFiveShare,
      status: 'Not enough data',
      explanation: `Only ${nLast} total ledger weights found (minimum ${DETECTOR_CONFIG.minDigitSampleSize} required for last-digit uniformity testing).`,
      bins: lastBins,
    };
  } else {
    let chi2 = 0;
    const exp = nLast / 10;
    for (let d = 0; d < 10; d++) {
      chi2 += ((lastCounts[d] - exp) ** 2) / exp;
    }
    const pValue = chiSquarePValue(chi2, 9);
    const negLog10P = Math.min(20, -Math.log10(Math.max(1e-20, pValue)));

    let status: 'Pass' | 'Elevated' | 'Fail' = 'Pass';
    if (pValue < 0.001) status = 'Fail';
    else if (pValue < 0.02) status = 'Elevated';

    lastDigit = {
      available: true,
      enoughData: true,
      sampleSize: nLast,
      chiSquare: chi2,
      pValue,
      negLog10P,
      zeroFiveShare,
      status,
      explanation:
        status === 'Pass'
          ? `Terminal digits across ${nLast.toLocaleString()} weights are consistent with uniform scale readouts (χ² = ${chi2.toFixed(1)}, p = ${pValue.toFixed(3)}, digits 0 & 5 = ${(zeroFiveShare * 100).toFixed(1)}%).`
          : `Strong terminal-digit heaping detected across ${nLast.toLocaleString()} weights (digits 0 & 5 = ${(zeroFiveShare * 100).toFixed(1)}% vs 20% expected, χ² = ${chi2.toFixed(1)}, p = ${pValue < 0.0001 ? pValue.toExponential(1) : pValue.toFixed(4)}).`,
      bins: lastBins,
    };
  }

  return { benford, lastDigit };
}
