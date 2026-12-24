/**
 * Pure, illustrative climate & public-budget impact translator plus
 * auditor-ready flagged evidence CSV builder.
 *
 * IMPORTANT: Emission factors and $/ton diversion-credit values are
 * published-style EPA WARM-inspired illustrative assumptions — NOT
 * site-specific LCA measurements or actual municipal budgets.
 */

import type { AuditResult } from '../engine/audit';

export const DEFAULT_DIVERSION_CREDIT_USD_PER_TON = 85;
export const CARS_PER_YEAR_CO2E_METRIC_TONS = 4.6;
export const DEFAULT_BLENDED_CO2E_FACTOR = 2.5; // metric tons CO2e / short ton recycled

export const IMPACT_ASSUMPTION_DISCLOSURE =
  'Illustrative assumptions only: emission factors use EPA WARM-style published averages (metric tons CO₂e avoided per short ton recycled) and $/ton exposure reflects a user-adjustable diversion-credit/grant benchmark — not verified municipal accounting or site-specific LCA measurements.';

interface FactorRule {
  label: string;
  match: RegExp;
  co2ePerShortTon: number;
}

const MATERIAL_FACTOR_RULES: FactorRule[] = [
  { label: 'Aluminum Cans', match: /alum|ubc/i, co2ePerShortTon: 9.13 },
  { label: 'Mixed Paper', match: /mixed\s*paper/i, co2ePerShortTon: 3.55 },
  { label: 'OCC Cardboard', match: /cardboard|occ|corrugat/i, co2ePerShortTon: 3.14 },
  { label: 'Newsprint / Office Paper', match: /news|office|paper/i, co2ePerShortTon: 2.7 },
  { label: 'Steel / Ferrous Metal', match: /steel|tin|iron|metal/i, co2ePerShortTon: 1.83 },
  { label: 'HDPE / PET Plastics', match: /hdpe|pet|plastic|polymer/i, co2ePerShortTon: 1.25 },
  { label: 'Glass Cullet', match: /glass|cullet/i, co2ePerShortTon: 0.28 },
];

export interface MaterialFactorShare {
  material: string;
  tons: number;
  sharePct: number;
  factorCo2ePerTon: number;
  sourceLabel: string;
}

export interface ClimateBudgetImpact {
  unexplainedTons: number;
  duplicateTons: number;
  isMaterialExposure: boolean;
  blendedCo2ePerShortTon: number;
  estimatedCo2eMetricTons: number;
  passengerCarsPerYear: number;
  creditUsdPerShortTon: number;
  estimatedBudgetExposureUsd: number;
  usedLedgerMaterialMix: boolean;
  materialShares: MaterialFactorShare[];
  disclosure: string;
}

function lookupFactor(material: string): { factor: number; label: string } {
  for (const rule of MATERIAL_FACTOR_RULES) {
    if (rule.match.test(material)) {
      return { factor: rule.co2ePerShortTon, label: rule.label };
    }
  }
  return { factor: DEFAULT_BLENDED_CO2E_FACTOR, label: 'Blended default' };
}

export function estimateClimateAndBudgetImpact(
  audit: AuditResult,
  creditUsdPerShortTon: number = DEFAULT_DIVERSION_CREDIT_USD_PER_TON
): ClimateBudgetImpact {
  const safeCredit = Number.isFinite(creditUsdPerShortTon)
    ? Math.max(0, Math.min(500, creditUsdPerShortTon))
    : DEFAULT_DIVERSION_CREDIT_USD_PER_TON;

  const unexplainedTons = Math.max(0, audit.massBalance.unexplainedTons);
  const duplicateTons = Math.max(0, audit.duplicates.suspectTons);

  const matTotals = new Map<string, number>();
  let totalMatTons = 0;

  if (audit.ledger) {
    for (const row of audit.ledger) {
      if (row.kind !== 'shipment') continue;
      const mat = row.material?.trim() || 'Unspecified';
      const tons = Math.max(0, row.weight_lb / 2000);
      matTotals.set(mat, (matTotals.get(mat) ?? 0) + tons);
      totalMatTons += tons;
    }
  }

  let blendedCo2ePerShortTon = DEFAULT_BLENDED_CO2E_FACTOR;
  let usedLedgerMaterialMix = false;
  let materialShares: MaterialFactorShare[] = [];

  if (totalMatTons > 0) {
    usedLedgerMaterialMix = true;
    let weightedSum = 0;
    materialShares = Array.from(matTotals.entries())
      .map(([material, tons]) => {
        const { factor, label } = lookupFactor(material);
        weightedSum += tons * factor;
        return {
          material,
          tons: Number(tons.toFixed(1)),
          sharePct: Number(((tons / totalMatTons) * 100).toFixed(1)),
          factorCo2ePerTon: factor,
          sourceLabel: label,
        };
      })
      .sort((a, b) => b.tons - a.tons);
    blendedCo2ePerShortTon = weightedSum / totalMatTons;
  }

  const roundedUnexplainedTons = Number(unexplainedTons.toFixed(1));
  const isMaterialExposure =
    (audit.massBalance.status !== 'Pass' || audit.massBalance.violationMonths > 0) &&
    roundedUnexplainedTons >= 100;
  const exposureTons = isMaterialExposure ? roundedUnexplainedTons : 0;
  const estimatedCo2eMetricTons = exposureTons * blendedCo2ePerShortTon;
  const passengerCarsPerYear = estimatedCo2eMetricTons / CARS_PER_YEAR_CO2E_METRIC_TONS;
  const estimatedBudgetExposureUsd = exposureTons * safeCredit;

  return {
    unexplainedTons: roundedUnexplainedTons,
    duplicateTons: Number(duplicateTons.toFixed(1)),
    isMaterialExposure,
    blendedCo2ePerShortTon: Number(blendedCo2ePerShortTon.toFixed(2)),
    estimatedCo2eMetricTons: Number(estimatedCo2eMetricTons.toFixed(0)),
    passengerCarsPerYear: Number(passengerCarsPerYear.toFixed(0)),
    creditUsdPerShortTon: safeCredit,
    estimatedBudgetExposureUsd: Math.round(estimatedBudgetExposureUsd),
    usedLedgerMaterialMix,
    materialShares,
    disclosure: IMPACT_ASSUMPTION_DISCLOSURE,
  };
}

/** Format USD cleanly without decimal clutter. */
export function formatUsdCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `$${safe.toLocaleString('en-US')}`;
}

/** Escape a CSV cell and neutralize spreadsheet formula injection (=, +, -, @, tab, CR). */
export function csvSafeCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * Build a single auditor-ready CSV packet containing:
 *  - Every mass-balance violation month
 *  - Every flagged suspect duplicate ticket pair
 *  - Clear header columns so auditors can filter by `record_type`.
 */
export function buildFlaggedEvidenceCsv(audit: AuditResult): string {
  const headers = [
    'record_type',
    'month',
    'date_or_scope',
    'severity',
    'buyer',
    'material',
    'ticket_a',
    'ticket_b',
    'weight_a_lb',
    'weight_b_lb',
    'metric_tons',
    'residual_or_diff_pct',
    'reason_or_finding',
  ];

  const rows: Array<Array<string | number>> = [];

  for (const m of audit.massBalance.evidenceRows) {
    if (!m.isViolation) continue;
    rows.push([
      'mass_balance_violation',
      m.month,
      'monthly_summary',
      m.residual >= 0.15 ? 'High' : 'Medium',
      '',
      '',
      '',
      '',
      '',
      '',
      Number(m.unexplainedTons.toFixed(1)),
      Number((m.residual * 100).toFixed(2)),
      `Outbound (${m.shipped_t.toFixed(1)} t) + residue (${m.residue_t.toFixed(1)} t) exceeded inbound (${m.inbound_t.toFixed(1)} t)`,
    ]);
  }

  for (const dup of audit.duplicates.evidenceRows) {
    rows.push([
      'duplicate_ticket_pair',
      dup.month,
      dup.shipDate,
      dup.reason === 'Repeated Ticket' || dup.reason === 'Exact Match' ? 'High' : 'Medium',
      dup.buyer,
      dup.material,
      dup.ticketA,
      dup.ticketB,
      Math.round(dup.weightA_lb),
      Math.round(dup.weightB_lb),
      Number(dup.suspectTons.toFixed(1)),
      Number((dup.diffPct * 100).toFixed(3)),
      dup.reason,
    ]);
  }

  if (rows.length === 0) {
    rows.push([
      'summary_clean',
      audit.monthly[0]?.month ?? '',
      `${audit.monthly.length} months audited`,
      'Low',
      '',
      '',
      '',
      '',
      '',
      '',
      0,
      0,
      'No mass-balance violation months or suspect duplicate ticket pairs flagged.',
    ]);
  }

  return [
    headers.map(csvSafeCell).join(','),
    ...rows.map((r) => r.map(csvSafeCell).join(',')),
  ].join('\n');
}

export function countFlaggedEvidenceRows(audit: AuditResult): {
  violationMonths: number;
  duplicatePairs: number;
  total: number;
} {
  const violationMonths = audit.massBalance.evidenceRows.filter((m) => m.isViolation).length;
  const duplicatePairs = audit.duplicates.evidenceRows.length;
  return {
    violationMonths,
    duplicatePairs,
    total: violationMonths + duplicatePairs,
  };
}
