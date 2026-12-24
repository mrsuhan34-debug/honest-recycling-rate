/**
 * Pure, strictly grounded AI context builder, prompt templates, and
 * deterministic offline engines for:
 *  1) City Council Audit Memo Generator
 *  2) "Ask the Ledger" Q&A Copilot
 *
 * Zero network calls here—safe for both browser and Node server + unit tests.
 */

import type { AuditResult } from '../engine/audit';
import { SYNTHETIC_DISCLAIMER } from '../engine/config';

export interface BuyerSummary {
  buyer: string;
  shipments: number;
  tons: number;
  duplicateLoads: number;
  duplicateTons: number;
  sampleTickets: string[];
}

export interface MaterialSummary {
  material: string;
  loads: number;
  tons: number;
}

export interface MonthGapSummary {
  month: string;
  inboundTons: number;
  residueTons: number;
  shippedTons: number;
  reportedRecycledTons: number;
  residualPct: number;
  unexplainedTons: number;
  isViolation: boolean;
  duplicateTons: number;
}

export interface TicketLookupItem {
  ticketNo: string;
  month: string;
  kind: 'shipment' | 'account';
  weightLb: number;
  buyer: string;
  material: string;
  shipDate: string;
}

export interface AuditDigest {
  sourceLabel: string;
  disclaimer: string;
  hasLedger: boolean;
  ledgerRowCount: number;
  shipmentCount: number;
  accountCount: number;
  reportedRatePct: number;
  adjustedMedianPct: number;
  ciLow90Pct: number;
  ciHigh90Pct: number;
  plusMinusPts: number;
  overstatedPts: number;
  physicalRebuildMedianPct: number;
  riskScore: number;
  riskBand: string;
  modelUsed: 'full' | 'monthly_only';
  priorPrevalencePct: number;
  totals: {
    generatedTons: number;
    inboundTons: number;
    residueTons: number;
    shippedTons: number;
    reportedRecycledTons: number;
    contaminationRatePct: number;
  };
  massBalance: {
    status: string;
    zScore: number;
    pValue: number;
    meanResidualPct: number;
    violationMonths: number;
    totalMonths: number;
    unexplainedTons: number;
  };
  duplicates: {
    available: boolean;
    status: string;
    suspectLoads: number;
    suspectTons: number;
    tonnageFractionPct: number;
    topPairs: Array<{
      month: string;
      shipDate: string;
      buyer: string;
      material: string;
      ticketA: string;
      ticketB: string;
      weightA_lb: number;
      weightB_lb: number;
      diffPct: number;
      reason: string;
      suspectTons: number;
    }>;
  };
  benford: {
    enoughData: boolean;
    sampleSize: number;
    mad: number | null;
    chiSquare: number | null;
    pValue: number | null;
    conformityBand: string;
    status: string;
  };
  lastDigit: {
    enoughData: boolean;
    sampleSize: number;
    chiSquare: number | null;
    pValue: number | null;
    zeroFiveSharePct: number;
    status: string;
  };
  monthsByWorstGap: MonthGapSummary[];
  topBuyers: BuyerSummary[];
  topMaterials: MaterialSummary[];
  notes: string[];
  /** Illustrative climate & public-budget impact computed from EPA WARM-style factors. */
  impact?: {
    blendedCo2ePerShortTon: number;
    estimatedCo2eMetricTons: number;
    passengerCarsPerYear: number;
    creditUsdPerShortTon: number;
    estimatedBudgetExposureUsd: number;
    usedLedgerMaterialMix: boolean;
    disclosure: string;
  };
  /** Hidden synthetic truth when running in Demo mode (optional). */
  hiddenTrueRatePct: number | null;
}

export type MemoMode = 'council' | 'foia' | 'vendor';

export const MEMO_MODE_OPTIONS: ReadonlyArray<{
  id: MemoMode;
  label: string;
  shortLabel: string;
  filename: string;
}> = [
  {
    id: 'council',
    label: 'Council Brief',
    shortLabel: 'Council Brief',
    filename: 'city_council_recycling_audit_brief.md',
  },
  {
    id: 'foia',
    label: 'FOIA / Records Request',
    shortLabel: 'FOIA Request',
    filename: 'foia_public_records_request.md',
  },
  {
    id: 'vendor',
    label: 'Vendor Audit Notice',
    shortLabel: 'Vendor Notice',
    filename: 'vendor_audit_notice.md',
  },
];

export function isValidMemoMode(value: unknown): value is MemoMode {
  return value === 'council' || value === 'foia' || value === 'vendor';
}

export function getMemoFilename(mode: MemoMode = 'council'): string {
  return MEMO_MODE_OPTIONS.find((m) => m.id === mode)?.filename ?? 'city_council_recycling_audit_brief.md';
}

export interface AuditMemo {
  mode: MemoMode;
  title: string;
  subtitle: string;
  verdictHeadline: string;
  executiveVerdict: string;
  keyEvidence: string[];
  auditChecklist: Array<{
    priority: 'High' | 'Medium' | 'Low';
    action: string;
    detail: string;
  }>;
  limitations: string;
  source: 'gemini' | 'deterministic';
  notice?: string;
  generatedAt: string;
}

export interface CopilotAnswer {
  answer: string;
  citations: string[];
  source: 'gemini' | 'deterministic';
  notice?: string;
}

const LB_PER_SHORT_TON = 2000;

function round1(n: number): number {
  return Number(n.toFixed(1));
}
function round2(n: number): number {
  return Number(n.toFixed(2));
}

export function buildAuditDigest(
  audit: AuditResult,
  sourceLabel: string,
  trueRate?: number | null,
  impact?: AuditDigest['impact']
): AuditDigest {
  const ledger = audit.ledger ?? [];
  let shipmentCount = 0;
  let accountCount = 0;

  const buyerMap = new Map<
    string,
    {
      shipments: number;
      tons: number;
      duplicateLoads: number;
      duplicateTons: number;
      sampleTickets: string[];
    }
  >();
  const materialMap = new Map<string, { loads: number; tons: number }>();

  for (const r of ledger) {
    if (r.kind === 'shipment') {
      shipmentCount++;
      const buyer = r.buyer?.trim() || 'Unknown buyer';
      const tons = r.weight_lb / LB_PER_SHORT_TON;
      const entry = buyerMap.get(buyer) ?? {
        shipments: 0,
        tons: 0,
        duplicateLoads: 0,
        duplicateTons: 0,
        sampleTickets: [],
      };
      entry.shipments += 1;
      entry.tons += tons;
      if (r.ticket_no && entry.sampleTickets.length < 3) {
        entry.sampleTickets.push(r.ticket_no);
      }
      buyerMap.set(buyer, entry);

      const mat = r.material?.trim() || 'Unspecified';
      const mEntry = materialMap.get(mat) ?? { loads: 0, tons: 0 };
      mEntry.loads += 1;
      mEntry.tons += tons;
      materialMap.set(mat, mEntry);
    } else {
      accountCount++;
    }
  }

  for (const dup of audit.duplicates.evidenceRows) {
    const buyer = dup.buyer || 'Unknown buyer';
    const entry = buyerMap.get(buyer);
    if (entry) {
      entry.duplicateLoads += 1;
      entry.duplicateTons += dup.suspectTons;
    }
  }

  const topBuyers: BuyerSummary[] = Array.from(buyerMap.entries())
    .map(([buyer, v]) => ({
      buyer,
      shipments: v.shipments,
      tons: round1(v.tons),
      duplicateLoads: v.duplicateLoads,
      duplicateTons: round1(v.duplicateTons),
      sampleTickets: v.sampleTickets,
    }))
    .sort((a, b) => b.duplicateTons - a.duplicateTons || b.tons - a.tons)
    .slice(0, 8);

  const topMaterials: MaterialSummary[] = Array.from(materialMap.entries())
    .map(([material, v]) => ({
      material,
      loads: v.loads,
      tons: round1(v.tons),
    }))
    .sort((a, b) => b.tons - a.tons)
    .slice(0, 8);

  const monthsByWorstGap: MonthGapSummary[] = audit.massBalance.evidenceRows
    .map((m) => ({
      month: m.month,
      inboundTons: round1(m.inbound_t),
      residueTons: round1(m.residue_t),
      shippedTons: round1(m.shipped_t),
      reportedRecycledTons: round1(m.reported_recycled_t),
      residualPct: round2(m.residual * 100),
      unexplainedTons: round1(m.unexplainedTons),
      isViolation: m.isViolation,
      duplicateTons: round1(audit.duplicates.suspectTonsByMonth[m.month] ?? 0),
    }))
    .sort((a, b) => b.unexplainedTons - a.unexplainedTons || b.residualPct - a.residualPct);

  const topPairs = audit.duplicates.evidenceRows
    .slice()
    .sort((a, b) => {
      const score = (r: string) =>
        r === 'Repeated Ticket' ? 3 : r === 'Exact Match' ? 2 : 1;
      return score(b.reason) - score(a.reason) || b.suspectTons - a.suspectTons;
    })
    .slice(0, 12)
    .map((p) => ({
      month: p.month,
      shipDate: p.shipDate,
      buyer: p.buyer,
      material: p.material,
      ticketA: p.ticketA,
      ticketB: p.ticketB,
      weightA_lb: Math.round(p.weightA_lb),
      weightB_lb: Math.round(p.weightB_lb),
      diffPct: Number((p.diffPct * 100).toFixed(3)),
      reason: p.reason,
      suspectTons: round1(p.suspectTons),
    }));

  return {
    sourceLabel,
    disclaimer: SYNTHETIC_DISCLAIMER,
    hasLedger: audit.hasLedger,
    ledgerRowCount: ledger.length,
    shipmentCount,
    accountCount,
    reportedRatePct: round1(audit.adjusted.reportedRate * 100),
    adjustedMedianPct: round1(audit.adjusted.medianRate * 100),
    ciLow90Pct: round1(audit.adjusted.ciLow90 * 100),
    ciHigh90Pct: round1(audit.adjusted.ciHigh90 * 100),
    plusMinusPts: round1(audit.adjusted.plusMinusPctPoints),
    overstatedPts: round1(audit.adjusted.overstatedPctPoints),
    physicalRebuildMedianPct: round1(audit.adjusted.physicalRebuildMedian * 100),
    riskScore: round1(audit.risk.score0to100),
    riskBand: audit.risk.band,
    modelUsed: audit.risk.modelUsed,
    priorPrevalencePct: Math.round(audit.priorPrevalence * 100),
    totals: {
      generatedTons: round1(audit.totals.generatedTons),
      inboundTons: round1(audit.totals.inboundTons),
      residueTons: round1(audit.totals.residueTons),
      shippedTons: round1(audit.totals.shippedTons),
      reportedRecycledTons: round1(audit.totals.reportedRecycledTons),
      contaminationRatePct: round1(audit.totals.contaminationRate * 100),
    },
    massBalance: {
      status: audit.massBalance.status,
      zScore: round2(audit.massBalance.zScore),
      pValue: Number(formatP(audit.massBalance.pValue)),
      meanResidualPct: round2(audit.massBalance.meanResidual * 100),
      violationMonths: audit.massBalance.violationMonths,
      totalMonths: audit.massBalance.totalMonths,
      unexplainedTons: round1(audit.massBalance.unexplainedTons),
    },
    duplicates: {
      available: audit.duplicates.available,
      status: audit.duplicates.status,
      suspectLoads: audit.duplicates.suspectLoads,
      suspectTons: round1(audit.duplicates.suspectTons),
      tonnageFractionPct: round2(audit.duplicates.tonnageFraction * 100),
      topPairs,
    },
    benford: {
      enoughData: audit.digits.benford.enoughData,
      sampleSize: audit.digits.benford.sampleSize,
      mad:
        audit.digits.benford.mad !== null
          ? Number(audit.digits.benford.mad.toFixed(4))
          : null,
      chiSquare:
        audit.digits.benford.chiSquare !== null
          ? round1(audit.digits.benford.chiSquare)
          : null,
      pValue: audit.digits.benford.pValue !== null ? Number(formatP(audit.digits.benford.pValue)) : null,
      conformityBand: audit.digits.benford.conformityBand,
      status: audit.digits.benford.status,
    },
    lastDigit: {
      enoughData: audit.digits.lastDigit.enoughData,
      sampleSize: audit.digits.lastDigit.sampleSize,
      chiSquare:
        audit.digits.lastDigit.chiSquare !== null
          ? round1(audit.digits.lastDigit.chiSquare)
          : null,
      pValue: audit.digits.lastDigit.pValue !== null ? Number(formatP(audit.digits.lastDigit.pValue)) : null,
      zeroFiveSharePct: round1(audit.digits.lastDigit.zeroFiveShare * 100),
      status: audit.digits.lastDigit.status,
    },
    monthsByWorstGap,
    topBuyers,
    topMaterials,
    notes: audit.notes.slice(0, 8),
    impact,
    hiddenTrueRatePct:
      trueRate !== null && trueRate !== undefined ? round1(trueRate * 100) : null,
  };
}

function formatP(p: number | null): string {
  if (p === null || !Number.isFinite(p)) return 'N/A';
  return p < 0.0001 ? p.toExponential(1) : p.toFixed(3);
}

/** Extract ticket IDs or buyer/month-specific rows to ground Gemini answers in exact tickets. */
export function extractRelevantTickets(
  question: string,
  audit: AuditResult
): TicketLookupItem[] {
  const ledger = audit.ledger;
  if (!ledger || ledger.length === 0) return [];

  const q = question.toLowerCase();
  const ticketMatches: string[] = question.match(/TKT-[\w-]+/gi) ?? [];
  const monthMatches: string[] = question.match(/20\d{2}-\d{2}/g) ?? [];
  const matched: TicketLookupItem[] = [];

  for (const r of ledger) {
    if (matched.length >= 16) break;
    const tkt = (r.ticket_no ?? '').toLowerCase();
    const buyer = (r.buyer ?? '').toLowerCase();
    const mat = (r.material ?? '').toLowerCase();

    const hitTicket = ticketMatches.some((m) => tkt.includes(m.toLowerCase()));
    const hitMonth = monthMatches.includes(r.month);
    const hitBuyer = buyer.length > 2 && q.includes(buyer.split(' ')[0]);
    const hitMat = mat.length > 3 && q.includes(mat.split(' ')[0]);

    if (hitTicket || (hitMonth && (hitBuyer || hitMat)) || hitBuyer) {
      matched.push({
        ticketNo: r.ticket_no ?? '—',
        month: r.month,
        kind: r.kind,
        weightLb: Math.round(r.weight_lb),
        buyer: r.buyer ?? 'Unknown',
        material: r.material ?? 'Unspecified',
        shipDate: r.ship_date ?? r.month,
      });
    }
  }
  return matched;
}

// ---------------------------------------------------------------------------
// 1. Deterministic Grounded City Council Audit Memo
// ---------------------------------------------------------------------------

export function generateDeterministicAuditMemo(
  digest: AuditDigest,
  mode: MemoMode = 'council'
): AuditMemo {
  const generatedAt = new Date().toISOString();
  const worstMonths = digest.monthsByWorstGap.slice(0, 3);
  const topDupBuyers = digest.topBuyers.filter((b) => b.duplicateLoads > 0).slice(0, 3);
  const topDupPairs = digest.duplicates.topPairs.slice(0, 3);
  const hasSeriousGap =
    digest.massBalance.unexplainedTons > 500 ||
    digest.riskBand === 'Critical' ||
    digest.riskBand === 'High';

  const impactLine =
    digest.impact &&
    (digest.massBalance.status !== 'Pass' || digest.massBalance.violationMonths > 0) &&
    digest.impact.estimatedCo2eMetricTons > 0
      ? `Illustrative climate & budget stake: ~${digest.impact.estimatedCo2eMetricTons.toLocaleString()} metric tons CO₂e overstated (~${digest.impact.passengerCarsPerYear.toLocaleString()} passenger cars/yr at ${digest.impact.blendedCo2ePerShortTon.toFixed(2)} tCO₂e/t) and ~$${digest.impact.estimatedBudgetExposureUsd.toLocaleString()} at $${digest.impact.creditUsdPerShortTon}/short ton diversion-credit assumption.`
      : null;

  const baseLimitations = `${digest.disclaimer}${
    digest.impact ? ` ${digest.impact.disclosure}` : ''
  } Real-world deployment requires calibrating facility shrink, moisture loss, and multi-quarter bale carryover against audited municipal scale records.`;

  const keyEvidence: string[] = [
    `Mass-balance conservation (${digest.massBalance.status}): Mean monthly residual of ${digest.massBalance.meanResidualPct >= 0 ? '+' : ''}${digest.massBalance.meanResidualPct.toFixed(2)}% (z = ${digest.massBalance.zScore.toFixed(2)}, p = ${formatP(digest.massBalance.pValue)}), with ${digest.massBalance.violationMonths} of ${digest.massBalance.totalMonths} months exceeding the +3.0% threshold and ~${Math.round(digest.massBalance.unexplainedTons).toLocaleString()} unexplained short tons.`,
    digest.duplicates.available
      ? `Duplicate-load scan (${digest.duplicates.status}): Scanned ${digest.shipmentCount.toLocaleString()} outbound shipments across ${digest.ledgerRowCount.toLocaleString()} total ledger rows; flagged ${digest.duplicates.suspectLoads} suspect duplicate load(s) totaling ${digest.duplicates.suspectTons.toFixed(1)} short tons (${digest.duplicates.tonnageFractionPct.toFixed(2)}% of shipped tonnage).`
      : `Duplicate-load scan (Unavailable): No shipment ledger was attached, so the model automatically ran the 2-feature monthly-only fallback.`,
    digest.benford.enoughData && digest.benford.mad !== null
      ? `Benford first-digit test (${digest.benford.status}): Commercial accounts only (n = ${digest.benford.sampleSize.toLocaleString()}, semi-trucks excluded) scored Nigrini MAD = ${digest.benford.mad.toFixed(4)} (${digest.benford.conformityBand}${digest.benford.pValue !== null ? `, p = ${formatP(digest.benford.pValue)}` : ''}).`
      : `Benford first-digit test (${digest.benford.status}): Requires at least 100 commercial account weigh-ins (found ${digest.benford.sampleSize}).`,
    digest.lastDigit.enoughData && digest.lastDigit.chiSquare !== null
      ? `Last-digit uniformity (${digest.lastDigit.status}): Across ${digest.lastDigit.sampleSize.toLocaleString()} ledger weights, χ² = ${digest.lastDigit.chiSquare.toFixed(1)} (p = ${formatP(digest.lastDigit.pValue)}), with digits 0 and 5 accounting for ${digest.lastDigit.zeroFiveSharePct.toFixed(1)}% (20.0% expected on unbiased scales).`
      : `Last-digit uniformity (${digest.lastDigit.status}): Requires at least 100 ledger weigh-ins (found ${digest.lastDigit.sampleSize}).`,
  ];

  if (impactLine) {
    keyEvidence.push(impactLine);
  }

  const worstSummary =
    worstMonths.length > 0
      ? worstMonths
          .map(
            (m) =>
              `${m.month} (${m.residualPct >= 0 ? '+' : ''}${m.residualPct.toFixed(1)}%, ~${Math.round(m.unexplainedTons).toLocaleString()} t excess)`
          )
          .join('; ')
      : 'all audited months';

  const pairText =
    topDupPairs.length > 0
      ? topDupPairs
          .map(
            (p) =>
              `${p.ticketA} / ${p.ticketB} (${p.buyer}, ${p.shipDate}, ${p.suspectTons.toFixed(1)} t, ${p.reason})`
          )
          .join('; ')
      : null;

  const buyerText =
    topDupBuyers.length > 0
      ? topDupBuyers
          .map(
            (b) =>
              `${b.buyer} (${b.duplicateLoads} flagged load(s), ${b.duplicateTons.toFixed(1)} t)`
          )
          .join(', ')
      : digest.topBuyers[0]
      ? `${digest.topBuyers[0].buyer} (${digest.topBuyers[0].tons.toLocaleString()} t across ${digest.topBuyers[0].shipments} shipments)`
      : null;

  if (mode === 'foia') {
    const recordsList: AuditMemo['auditChecklist'] = [
      {
        priority: hasSeriousGap ? 'High' : 'Medium',
        action: 'Unedited weighbridge CSV exports & calibration certificates',
        detail: `Provide raw, time-stamped inbound and outbound scale logs covering ${worstSummary}, plus certified scale calibration records for the audited period (${digest.massBalance.totalMonths} months).`,
      },
      {
        priority: pairText ? 'High' : 'Medium',
        action: 'Original gate tickets & buyer remittance receipts for flagged pairs',
        detail: pairText
          ? `Request signed scale tickets, gate-camera timestamps, and receiving-weight receipts for: ${pairText}.`
          : `Request a complete ticket-level outbound shipment ledger with ticket number, ship date, buyer, material, and gross/tare/net weights.`,
      },
      {
        priority: 'Medium',
        action: 'Beginning/ending bale inventory logs & diversion-credit filings',
        detail: `Include monthly carryover bale counts, landfill residue tipping receipts, and any grant, rebate, or diversion-credit invoices linked to ${buyerText ?? 'outbound commodity buyers'}.`,
      },
    ];

    return {
      mode: 'foia',
      title: 'Public Records / FOIA Request Draft',
      subtitle: `${digest.sourceLabel} · ${digest.riskBand} Risk (${digest.riskScore.toFixed(1)}/100)`,
      verdictHeadline: `Public-interest records request covering ${digest.massBalance.violationMonths}/${digest.massBalance.totalMonths} flagged months`,
      executiveVerdict: `Pursuant to applicable state/municipal public records laws, this request seeks original source records underlying the reported ${digest.reportedRatePct.toFixed(1)}% recycling rate for ${digest.sourceLabel}. Independent forensic screening estimates a credibility-adjusted rate of ${digest.adjustedMedianPct.toFixed(1)}% ± ${digest.plusMinusPts.toFixed(1)} pts (90% CI [${digest.ciLow90Pct.toFixed(1)}%, ${digest.ciHigh90Pct.toFixed(1)}%]), leaving ~${Math.round(digest.massBalance.unexplainedTons).toLocaleString()} unexplained short tons (z = ${digest.massBalance.zScore.toFixed(2)}) and ${digest.duplicates.suspectLoads} suspect duplicate load(s). Please waive or minimize fees in the public interest of municipal waste accountability, and provide electronic records in machine-readable CSV format.`,
      keyEvidence,
      auditChecklist: recordsList,
      limitations: `${baseLimitations} Note: Replace bracketed jurisdictional references with your state public-records statute and custodian address before sending.`,
      source: 'deterministic',
      generatedAt,
    };
  }

  if (mode === 'vendor') {
    const remediationList: AuditMemo['auditChecklist'] = [
      {
        priority: hasSeriousGap ? 'High' : 'Medium',
        action: 'Submit reconciled monthly mass-balance explanation (due in 15 business days)',
        detail: `Account for ~${Math.round(digest.massBalance.unexplainedTons).toLocaleString()} unexplained short tons across ${digest.massBalance.violationMonths}/${digest.massBalance.totalMonths} violation months, prioritizing ${worstSummary}. Include bale carryover, moisture shrinkage, and third-party residue manifests.`,
      },
      {
        priority: topDupPairs.length > 0 ? 'High' : 'Medium',
        action: 'Verify or reverse flagged duplicate load tickets',
        detail: pairText
          ? `Confirm whether each pair reflects two distinct trucks or a billing/data-entry duplicate and issue corrected tonnage credits if duplicated: ${pairText}.`
          : `Confirm all outbound shipment records include unique, non-repeating scale ticket identifiers and certified receiving weights.`,
      },
      {
        priority:
          digest.lastDigit.status !== 'Pass' && digest.lastDigit.enoughData ? 'High' : 'Low',
        action: 'Transition to direct digital scale-to-ledger exports',
        detail:
          digest.lastDigit.status !== 'Pass' && digest.lastDigit.enoughData
            ? `Digits 0 and 5 represent ${digest.lastDigit.zeroFiveSharePct.toFixed(1)}% of recorded weights (χ² = ${digest.lastDigit.chiSquare?.toFixed(1) ?? 'N/A'}, p = ${formatP(digest.lastDigit.pValue)}). Eliminate manual rounding and deliver automated raw scale outputs going forward.`
            : `Maintain direct digital weighbridge exports and independent buyer receiving confirmations${buyerText ? ` (including ${buyerText})` : ''}.`,
      },
    ];

    return {
      mode: 'vendor',
      title: 'Vendor Tonnage Reconciliation Notice',
      subtitle: `${digest.sourceLabel} · ${digest.riskBand} Risk (${digest.riskScore.toFixed(1)}/100)`,
      verdictHeadline: hasSeriousGap
        ? `Notice of discrepancy: ${digest.overstatedPts.toFixed(1)}-pt recycling rate gap requires documentation`
        : `Routine tonnage verification notice (${digest.riskScore.toFixed(1)}/100 Low risk)`,
      executiveVerdict: `This notice requests written reconciliation of the recycling tonnage submitted for ${digest.sourceLabel}, which reported a ${digest.reportedRatePct.toFixed(1)}% recycling rate. Screening indicates a physically supported estimate of ${digest.adjustedMedianPct.toFixed(1)}% ± ${digest.plusMinusPts.toFixed(1)} pts (90% CI [${digest.ciLow90Pct.toFixed(1)}%, ${digest.ciHigh90Pct.toFixed(1)}%]), with ~${Math.round(digest.massBalance.unexplainedTons).toLocaleString()} unexplained short tons (z = ${digest.massBalance.zScore.toFixed(2)}) and ${digest.duplicates.suspectLoads} suspect duplicate load(s) totaling ${digest.duplicates.suspectTons.toFixed(1)} t. Please note that a statistical flag is a request for documentation, not a final determination of misconduct; please submit supporting records within 15 business days.`,
      keyEvidence,
      auditChecklist: remediationList,
      limitations: `${baseLimitations} Legal note: Confirm contract notice provisions and cure periods with municipal counsel prior to issuance.`,
      source: 'deterministic',
      generatedAt,
    };
  }

  // Default: 'council'
  const verdictHeadline =
    digest.riskBand === 'Low'
      ? `Report appears physically consistent (${digest.riskScore.toFixed(1)}/100 Low risk)`
      : digest.riskBand === 'Elevated'
      ? `Targeted follow-up recommended (${digest.riskScore.toFixed(1)}/100 Elevated risk)`
      : `Independent reconciliation audit recommended (${digest.riskScore.toFixed(1)}/100 ${digest.riskBand} risk)`;

  const executiveVerdict =
    digest.riskBand === 'Low'
      ? `The reviewed municipal report claims a ${digest.reportedRatePct.toFixed(1)}% recycling rate (${Math.round(digest.totals.reportedRecycledTons).toLocaleString()} t recycled out of ${Math.round(digest.totals.generatedTons).toLocaleString()} t generated). Physical mass-balance, duplicate-ticket, and digit checks align with our credibility-adjusted estimate of ${digest.adjustedMedianPct.toFixed(1)}% ± ${digest.plusMinusPts.toFixed(1)} pts (90% CI [${digest.ciLow90Pct.toFixed(1)}%, ${digest.ciHigh90Pct.toFixed(1)}%]). No systemic overstatement is indicated.`
      : `The reviewed report claims a ${digest.reportedRatePct.toFixed(1)}% recycling rate, while our credibility-adjusted physical estimate is ${digest.adjustedMedianPct.toFixed(1)}% ± ${digest.plusMinusPts.toFixed(1)} pts (90% CI [${digest.ciLow90Pct.toFixed(1)}%, ${digest.ciHigh90Pct.toFixed(1)}%]) — an apparent overstatement of ${digest.overstatedPts.toFixed(1)} percentage points. Across ${digest.massBalance.totalMonths} months, the mass-balance check flags ${Math.round(digest.massBalance.unexplainedTons).toLocaleString()} unexplained short tons (z = ${digest.massBalance.zScore.toFixed(2)}, ${digest.massBalance.violationMonths}/${digest.massBalance.totalMonths} violation months).`;

  const auditChecklist: AuditMemo['auditChecklist'] = [];

  if (worstMonths.length > 0 && hasSeriousGap) {
    auditChecklist.push({
      priority: 'High',
      action: `Pull inbound & outbound scale logs for top gap months first`,
      detail: `Start with ${worstSummary}. Verify raw weighbridge tickets against certified haulage invoices and beginning/ending bale inventory logs.`,
    });
  } else if (worstMonths.length > 0) {
    auditChecklist.push({
      priority: 'Low',
      action: `Spot-check routine monthly inventory reconciliation`,
      detail: `Highest residual month was ${worstMonths[0].month} (${worstMonths[0].residualPct >= 0 ? '+' : ''}${worstMonths[0].residualPct.toFixed(1)}%, ${Math.round(worstMonths[0].unexplainedTons).toLocaleString()} t excess), within standard verification bounds.`,
    });
  }

  if (pairText) {
    auditChecklist.push({
      priority: digest.duplicates.status === 'Fail' ? 'High' : 'Medium',
      action: `Inspect highest-risk duplicate ticket pairs`,
      detail: `Request gate-camera timestamps and buyer remittance receipts for: ${pairText}.`,
    });
  }

  if (topDupBuyers.length > 0 && buyerText) {
    auditChecklist.push({
      priority: 'Medium',
      action: `Reconcile outbound volume directly with top flagged buyers`,
      detail: `Confirm paid receiving weights independently with ${buyerText}.`,
    });
  } else if (digest.topBuyers.length > 0) {
    const b0 = digest.topBuyers[0];
    auditChecklist.push({
      priority: 'Low',
      action: `Confirm receiving weights with largest buyer`,
      detail: `${b0.buyer} received the largest volume (${b0.tons.toLocaleString()} t across ${b0.shipments} shipments; sample ticket ${b0.sampleTickets[0] ?? 'N/A'}).`,
    });
  }

  if (digest.lastDigit.status !== 'Pass' && digest.lastDigit.enoughData) {
    auditChecklist.push({
      priority: 'Medium',
      action: `Review scale data-entry workflow for manual rounding`,
      detail: `Digits 0 and 5 make up ${digest.lastDigit.zeroFiveSharePct.toFixed(1)}% of all terminal digits (χ² = ${digest.lastDigit.chiSquare?.toFixed(1) ?? 'N/A'}, p = ${formatP(digest.lastDigit.pValue)}). Require automated digital scale exports rather than hand-typed weights.`,
    });
  }

  if (!digest.hasLedger) {
    auditChecklist.push({
      priority: 'Medium',
      action: `Request full ticket-level shipment & commercial account ledger`,
      detail: `Only monthly totals were audited. Uploading individual scale tickets unlocks duplicate-load detection and digit forensics.`,
    });
  }

  if (auditChecklist.length < 3) {
    auditChecklist.push({
      priority: 'Low',
      action: `Maintain annual third-party mass-balance sign-off`,
      detail: `Archive certified inbound scale dumps, residue landfill receipts, and quarterly bale carryover totals for future audit cycles.`,
    });
  }

  return {
    mode: 'council',
    title: 'City Council Recycling Audit Brief',
    subtitle: `${digest.sourceLabel} · Risk Score ${digest.riskScore.toFixed(1)}/100 (${digest.riskBand})`,
    verdictHeadline,
    executiveVerdict,
    keyEvidence,
    auditChecklist,
    limitations: baseLimitations,
    source: 'deterministic',
    generatedAt,
  };
}

export function getMemoSectionLabels(mode: MemoMode = 'council'): {
  verdict: string;
  evidence: string;
  checklist: string;
  limitations: string;
} {
  if (mode === 'foia') {
    return {
      verdict: 'Purpose & Public-Interest Summary',
      evidence: 'Statistical Basis for Request',
      checklist: 'Specific Records Requested',
      limitations: 'Scope, Assumptions & Synthetic Disclosure',
    };
  }
  if (mode === 'vendor') {
    return {
      verdict: 'Notice Summary & Response Window',
      evidence: 'Discrepancies Identified',
      checklist: 'Required Documentation & Remediation',
      limitations: 'Scope, Legal Note & Synthetic Disclosure',
    };
  }
  return {
    verdict: 'Executive Verdict',
    evidence: 'Key Evidence',
    checklist: 'Prioritized Audit Checklist (worst months & buyers first)',
    limitations: 'Limitations & Synthetic Disclosure',
  };
}

export function formatMemoAsMarkdown(memo: AuditMemo): string {
  const labels = getMemoSectionLabels(memo.mode);
  const lines = [
    `# ${memo.title}`,
    `_${memo.subtitle}_`,
    '',
    `## ${labels.verdict}`,
    `**${memo.verdictHeadline}**`,
    '',
    memo.executiveVerdict,
    '',
    `## ${labels.evidence}`,
    ...memo.keyEvidence.map((e) => `- ${e}`),
    '',
    `## ${labels.checklist}`,
    ...memo.auditChecklist.map(
      (c, i) => `${i + 1}. **[${c.priority}] ${c.action.replace(/^\d+[.)]\s*/, '')}** — ${c.detail}`
    ),
    '',
    `## ${labels.limitations}`,
    memo.limitations,
    '',
    `_Generated via ${memo.source === 'gemini' ? 'Gemini (grounded)' : 'Grounded local audit engine'}_`,
  ];
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// 2. Deterministic Grounded "Ask the Ledger" Copilot
// ---------------------------------------------------------------------------

const MONTH_NAME_TO_NUM: Record<string, string> = {
  january: '01', jan: '01',
  february: '02', feb: '02',
  march: '03', mar: '03',
  april: '04', apr: '04',
  may: '05',
  june: '06', jun: '06',
  july: '07', jul: '07',
  august: '08', aug: '08',
  september: '09', sep: '09', sept: '09',
  october: '10', oct: '10',
  november: '11', nov: '11',
  december: '12', dec: '12',
};

export function answerLedgerQuestionDeterministic(
  question: string,
  digest: AuditDigest,
  audit?: AuditResult | null
): CopilotAnswer {
  const q = question.trim().toLowerCase();
  const citations: string[] = [
    `Dataset: ${digest.ledgerRowCount.toLocaleString()} ledger rows (${digest.shipmentCount.toLocaleString()} shipments, ${digest.accountCount.toLocaleString()} accounts)`,
  ];

  if (!q) {
    return {
      answer:
        'Ask a question about the current audit—for example, which month had the largest mass-balance gap, why Benford passed or failed, or which duplicate tickets to inspect first.',
      citations,
      source: 'deterministic',
    };
  }

  // 1. Specific ticket ID lookup (e.g., TKT-202501-0168)
  const ticketMatch = question.match(/TKT-[\w-]+/i);
  if (ticketMatch && audit?.ledger) {
    const target = ticketMatch[0].toLowerCase();
    const row = audit.ledger.find((r) => (r.ticket_no ?? '').toLowerCase() === target);
    const pair = digest.duplicates.topPairs.find(
      (p) => p.ticketA.toLowerCase() === target || p.ticketB.toLowerCase() === target
    );
    if (row) {
      let answer = `Ticket ${row.ticket_no} (${row.month}, ${row.kind}) weighed ${Math.round(row.weight_lb).toLocaleString()} lb (${(row.weight_lb / LB_PER_SHORT_TON).toFixed(2)} short tons) for ${row.buyer ?? 'Unknown buyer'} (${row.material ?? 'Unspecified'}) on ${row.ship_date ?? row.month}.`;
      if (pair) {
        answer += ` It is flagged as a suspected duplicate pair with ${pair.ticketA === row.ticket_no ? pair.ticketB : pair.ticketA} (${pair.reason}, ${pair.diffPct.toFixed(3)}% weight difference, ${pair.suspectTons.toFixed(1)} t suspect).`;
      } else {
        answer += ` It does not appear in the top flagged duplicate pairs.`;
      }
      citations.push(`Ticket ${row.ticket_no}`, `Month ${row.month}`);
      return { answer, citations, source: 'deterministic' };
    }
    return {
      answer: `I couldn't find ticket "${ticketMatch[0]}" in the current ${digest.ledgerRowCount.toLocaleString()}-row ledger. Double-check the ticket ID in the Raw Data table.`,
      citations,
      source: 'deterministic',
    };
  }

  // 2. Specific month lookup (YYYY-MM or month name)
  let monthKey: string | null = null;
  const isoMatch = question.match(/20\d{2}-\d{2}/);
  if (isoMatch) {
    monthKey = isoMatch[0];
  } else {
    for (const [name, num] of Object.entries(MONTH_NAME_TO_NUM)) {
      if (new RegExp(`\\b${name}\\b`, 'i').test(q)) {
        const found = digest.monthsByWorstGap.find((m) => m.month.endsWith(`-${num}`));
        if (found) monthKey = found.month;
        break;
      }
    }
  }
  if (monthKey && !q.includes('worst') && !q.includes('gap')) {
    const m = digest.monthsByWorstGap.find((row) => row.month === monthKey);
    if (m) {
      citations.push(`Month ${m.month}`, `z = ${digest.massBalance.zScore.toFixed(2)}`);
      return {
        answer: `In ${m.month}, inbound volume was ${m.inboundTons.toLocaleString()} t, residue was ${m.residueTons.toLocaleString()} t, and outbound shipped was ${m.shippedTons.toLocaleString()} t. That gives a mass-balance residual of ${m.residualPct >= 0 ? '+' : ''}${m.residualPct.toFixed(2)}% (${m.unexplainedTons.toLocaleString()} t unexplained, ${m.isViolation ? 'above' : 'within'} the +3.0% threshold) and ${m.duplicateTons.toFixed(1)} t of suspected duplicate loads.`,
        citations,
        source: 'deterministic',
      };
    }
  }

  // 3. Worst month / biggest gap
  if (
    q.includes('worst') ||
    q.includes('biggest') ||
    q.includes('largest') ||
    q.includes('gap') ||
    q.includes('violation') ||
    q.includes('mystery') ||
    q.includes('unexplained')
  ) {
    const top3 = digest.monthsByWorstGap.slice(0, 3);
    if (top3.length === 0) {
      return { answer: 'No monthly rows are loaded in the current audit.', citations, source: 'deterministic' };
    }
    const w = top3[0];
    const runners = top3
      .slice(1)
      .map((m) => `${m.month} (${m.residualPct >= 0 ? '+' : ''}${m.residualPct.toFixed(1)}%, ${Math.round(m.unexplainedTons).toLocaleString()} t)`)
      .join(' and ');
    citations.push(
      `Worst month: ${w.month}`,
      `Total unexplained: ${Math.round(digest.massBalance.unexplainedTons).toLocaleString()} t`,
      `z = ${digest.massBalance.zScore.toFixed(2)}`
    );
    return {
      answer: `${w.month} had the largest gap with ${Math.round(w.unexplainedTons).toLocaleString()} unexplained short tons (residual ${w.residualPct >= 0 ? '+' : ''}${w.residualPct.toFixed(2)}%; shipped ${w.shippedTons.toLocaleString()} t + residue ${w.residueTons.toLocaleString()} t vs. inbound ${w.inboundTons.toLocaleString()} t). ${runners ? `Next worst were ${runners}. ` : ''}Across the full period, ${digest.massBalance.violationMonths}/${digest.massBalance.totalMonths} months exceeded the +3.0% threshold, totaling ~${Math.round(digest.massBalance.unexplainedTons).toLocaleString()} t unexplained.`,
      citations,
      source: 'deterministic',
    };
  }

  // 4. Benford / digit forensics / last digit
  if (
    q.includes('benford') ||
    q.includes('digit') ||
    q.includes('round') ||
    q.includes('last-digit') ||
    q.includes('last digit') ||
    q.includes('chi')
  ) {
    const bText =
      digest.benford.enoughData && digest.benford.mad !== null
        ? `Benford's first-digit test ran strictly on the ${digest.benford.sampleSize.toLocaleString()} commercial account weigh-ins (excluding outbound semi-trailers, which cluster near ~41,000 lb due to axle limits). It returned Nigrini MAD = ${digest.benford.mad.toFixed(4)} (${digest.benford.conformityBand}, status: ${digest.benford.status}${digest.benford.pValue !== null ? `, p = ${formatP(digest.benford.pValue)}` : ''}).`
        : `Benford's test needs at least 100 commercial account weigh-ins (found ${digest.benford.sampleSize}).`;

    const lText =
      digest.lastDigit.enoughData && digest.lastDigit.chiSquare !== null
        ? ` Last-digit uniformity checked all ${digest.lastDigit.sampleSize.toLocaleString()} ledger weights: χ² = ${digest.lastDigit.chiSquare.toFixed(1)}, p = ${formatP(digest.lastDigit.pValue)}, with 0 & 5 totaling ${digest.lastDigit.zeroFiveSharePct.toFixed(1)}% (20.0% expected on unbiased scales; status: ${digest.lastDigit.status}).`
        : '';

    const punchline =
      digest.benford.status === 'Pass' && digest.massBalance.status === 'Fail'
        ? ` That's why clean digits never excuse impossible physics—mass balance still flagged z = ${digest.massBalance.zScore.toFixed(2)}.`
        : '';

    citations.push(
      `Accounts n=${digest.benford.sampleSize.toLocaleString()}`,
      `All weights n=${digest.lastDigit.sampleSize.toLocaleString()}`,
      digest.benford.mad !== null ? `MAD ${digest.benford.mad.toFixed(4)}` : 'MAD N/A'
    );
    return {
      answer: bText + lText + punchline,
      citations,
      source: 'deterministic',
    };
  }

  // 5. Duplicate tickets / clones
  if (
    q.includes('dup') ||
    q.includes('clone') ||
    q.includes('ticket') ||
    q.includes('inspect') ||
    q.includes('repeat')
  ) {
    if (!digest.duplicates.available) {
      return {
        answer:
          'No shipment ledger is loaded right now, so duplicate-ticket scanning is unavailable. Switch to Demo mode or upload a ledger CSV to inspect individual ticket pairs.',
        citations,
        source: 'deterministic',
      };
    }
    if (digest.duplicates.suspectLoads === 0 || digest.duplicates.topPairs.length === 0) {
      return {
        answer: `Scanned all ${digest.shipmentCount.toLocaleString()} outbound shipments across ${digest.ledgerRowCount.toLocaleString()} ledger rows and found 0 suspected duplicate pairs.`,
        citations,
        source: 'deterministic',
      };
    }
    const top3 = digest.duplicates.topPairs.slice(0, 3);
    const listStr = top3
      .map(
        (p) =>
          `${p.ticketA} / ${p.ticketB} (${p.buyer}, ${p.material}, ${p.shipDate}, ${p.weightA_lb.toLocaleString()} vs ${p.weightB_lb.toLocaleString()} lb, Δ ${p.diffPct.toFixed(3)}%, ${p.reason})`
      )
      .join('; ');
    citations.push(
      `${digest.duplicates.suspectLoads} suspect loads (${digest.duplicates.suspectTons.toFixed(1)} t)`,
      ...top3.map((p) => `${p.ticketA}/${p.ticketB}`)
    );
    return {
      answer: `Out of ${digest.shipmentCount.toLocaleString()} shipments, we flagged ${digest.duplicates.suspectLoads} suspect duplicate load(s) totaling ${digest.duplicates.suspectTons.toFixed(1)} t (${digest.duplicates.tonnageFractionPct.toFixed(2)}% of shipped tonnage). Inspect these first: ${listStr}.`,
      citations,
      source: 'deterministic',
    };
  }

  // 6. Buyers / materials
  if (q.includes('buyer') || q.includes('vendor') || q.includes('company') || q.includes('customer')) {
    if (digest.topBuyers.length === 0) {
      return { answer: 'No buyer records are available without a shipment ledger.', citations, source: 'deterministic' };
    }
    const top = digest.topBuyers.slice(0, 4);
    const line = top
      .map(
        (b) =>
          `${b.buyer}: ${b.tons.toLocaleString()} t (${b.shipments} loads${b.duplicateLoads > 0 ? `, ${b.duplicateLoads} flagged / ${b.duplicateTons.toFixed(1)} t` : ''})`
      )
      .join('; ');
    citations.push(...top.slice(0, 2).map((b) => b.buyer));
    return {
      answer: `Top buyers prioritized by flagged duplicates and volume: ${line}.`,
      citations,
      source: 'deterministic',
    };
  }

  if (q.includes('material') || q.includes('cardboard') || q.includes('paper') || q.includes('glass') || q.includes('plastic')) {
    if (digest.topMaterials.length === 0) {
      return { answer: 'No material breakdown is available without a shipment ledger.', citations, source: 'deterministic' };
    }
    const line = digest.topMaterials
      .slice(0, 5)
      .map((m) => `${m.material}: ${m.tons.toLocaleString()} t (${m.loads} loads)`)
      .join('; ');
    citations.push(`Materials tracked: ${digest.topMaterials.length}`);
    return {
      answer: `Shipped volume by material across ${digest.shipmentCount.toLocaleString()} outbound loads: ${line}.`,
      citations,
      source: 'deterministic',
    };
  }

  // 7. Default grounded summary (rate / risk / overview)
  citations.push(
    `Reported ${digest.reportedRatePct.toFixed(1)}% vs Adjusted ${digest.adjustedMedianPct.toFixed(1)}% ± ${digest.plusMinusPts.toFixed(1)}`,
    `Risk ${digest.riskScore.toFixed(1)}/100 (${digest.riskBand})`
  );
  return {
    answer: `Current audit (${digest.sourceLabel}): reported ${digest.reportedRatePct.toFixed(1)}% vs. credibility-adjusted ${digest.adjustedMedianPct.toFixed(1)}% ± ${digest.plusMinusPts.toFixed(1)} pts (90% CI [${digest.ciLow90Pct.toFixed(1)}%, ${digest.ciHigh90Pct.toFixed(1)}%]). Risk score is ${digest.riskScore.toFixed(1)}/100 (${digest.riskBand}) with ~${Math.round(digest.massBalance.unexplainedTons).toLocaleString()} unexplained tons (z = ${digest.massBalance.zScore.toFixed(2)}, ${digest.massBalance.violationMonths}/${digest.massBalance.totalMonths} violation months) and ${digest.duplicates.suspectLoads} flagged duplicate load(s). Try asking about the worst month, Benford's Law, a buyer, or a specific ticket ID like ${digest.duplicates.topPairs[0]?.ticketA ?? 'TKT-...'}.`,
    citations,
    source: 'deterministic',
  };
}

// ---------------------------------------------------------------------------
// 3. Server-Side Gemini Prompt Builders
// ---------------------------------------------------------------------------

export function getMemoSystemInstruction(mode: MemoMode = 'council'): string {
  const grounding = `STRICT GROUNDING RULES:
- Use ONLY numbers, months, buyers, and ticket IDs explicitly provided in the JSON audit digest.
- Never invent or extrapolate facts, legal citations, or real city names.
- If digest.impact is present, label its CO2e and $/ton figures explicitly as illustrative assumptions (never verified accounting).
- Always retain the synthetic-data disclosure inside limitations when referencing benchmark/demo data.
- Keep sentences punchy, clear, and factual.
- Emit 3 to 5 concise auditChecklist items and do NOT prefix "action" with numbers like "1." (the UI numbers them automatically).`;

  if (mode === 'foia') {
    return `You are an investigative municipal accountability editor drafting a formal Public Records / FOIA Request JSON object.\n${grounding}\n- Request unedited raw scale logs for the exact worst months, original tickets for exact duplicate pairs, and diversion-credit filings.\n- Put the purpose & public-interest fee-waiver argument in executiveVerdict, the statistical basis in keyEvidence, and the numbered records requested in auditChecklist.`;
  }
  if (mode === 'vendor') {
    return `You are a municipal procurement compliance officer drafting a firm, fair, professional Vendor Tonnage Reconciliation Notice JSON object (15 business day response window).\n${grounding}\n- Frame statistical flags clearly as requests for documentation rather than accusations of misconduct.\n- Put the notice summary in executiveVerdict, discrepancies identified in keyEvidence, and required remediation/documentation items in auditChecklist.`;
  }
  return MEMO_SYSTEM_INSTRUCTION;
}

export const MEMO_SYSTEM_INSTRUCTION = `You are a municipal forensic waste auditor writing a crisp, plain-English 1-page City Council Audit Brief.
STRICT GROUNDING RULES:
- Use ONLY numbers, months, buyers, and ticket IDs explicitly provided in the JSON audit digest.
- Never invent or extrapolate facts, savings, or real city names.
- If digest.impact is present, label its CO2e and $/ton figures explicitly as illustrative assumptions (never verified accounting).
- Always retain the synthetic-data disclosure inside limitations when referencing benchmark/demo data.
- Keep sentences punchy, clear, and actionable for city council members.`;

export const COPILOT_SYSTEM_INSTRUCTION = `You are "Ask the Ledger", a forensic recycling audit copilot.
STRICT GROUNDING RULES:
- Answer ONLY using the provided JSON audit digest and matched scale-ticket rows.
- Always cite exact numbers, months (YYYY-MM), buyers, and ticket IDs from the provided data.
- If a question asks for information not present in the provided data, say so clearly instead of guessing.
- Keep answers concise (2–4 sentences, plain English, no fluff).
- Keep each item in "citations" very short (under 40 characters), e.g. "2025-09: +1,652.2 t gap" or "TKT-202506-0221".`;

export function buildMemoPrompt(digest: AuditDigest, mode: MemoMode = 'council'): string {
  const docName =
    mode === 'foia'
      ? 'Public Records / FOIA Request'
      : mode === 'vendor'
      ? 'Vendor Tonnage Reconciliation Notice'
      : '1-page City Council Audit Brief';
  return `Generate a ${docName} JSON object grounded strictly in this live audit digest:\n\n${JSON.stringify(
    digest,
    null,
    2
  )}`;
}

export function buildLedgerQAPrompt(
  question: string,
  digest: AuditDigest,
  matchedTickets: TicketLookupItem[]
): string {
  return `Question: ${question}\n\nLive Audit Digest:\n${JSON.stringify(
    digest
  )}\n\nMatched Scale Ticket Rows (${matchedTickets.length} shown of ${digest.ledgerRowCount}):\n${JSON.stringify(
    matchedTickets
  )}`;
}
