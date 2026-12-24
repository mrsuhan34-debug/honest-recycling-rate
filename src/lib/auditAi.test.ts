import test from 'node:test';
import assert from 'node:assert/strict';
import pretrainedArtifacts from '../engine/pretrainedArtifacts.json';
import { runAudit } from '../engine/audit';
import { DEMO_DEFAULTS } from '../engine/config';
import { makeDemoCity } from '../engine/generator';
import type { RiskModelBundle } from '../engine/model';
import {
  answerLedgerQuestionDeterministic,
  buildAuditDigest,
  extractRelevantTickets,
  formatMemoAsMarkdown,
  generateDeterministicAuditMemo,
  getMemoFilename,
  isValidMemoMode,
} from './auditAi';
import { estimateClimateAndBudgetImpact } from './impact';

const MODELS = pretrainedArtifacts.models as unknown as RiskModelBundle;

function getDefaultAudit() {
  const city = makeDemoCity({
    inflation: DEMO_DEFAULTS.phantomIntensity,
    doubleCount: 0,
    digitManipulation: 0,
    seed: DEMO_DEFAULTS.seed,
    population: DEMO_DEFAULTS.population,
  });
  const audit = runAudit(city.monthly, city.ledger, DEMO_DEFAULTS.priorPrevalence, MODELS);
  return { audit, city };
}

function getCleanAudit() {
  const city = makeDemoCity({
    inflation: 0,
    doubleCount: 0,
    digitManipulation: 0,
    seed: DEMO_DEFAULTS.seed,
    population: DEMO_DEFAULTS.population,
  });
  const audit = runAudit(city.monthly, city.ledger, DEMO_DEFAULTS.priorPrevalence, MODELS);
  return { audit, city };
}

test('buildAuditDigest preserves exact default demo metrics and ledger counts', () => {
  const { audit, city } = getDefaultAudit();
  const digest = buildAuditDigest(audit, 'Demo town', city.groundTruth.trueRecyclingRate);

  assert.equal(digest.reportedRatePct, 61.1);
  assert.equal(digest.adjustedMedianPct, 43.0);
  assert.equal(digest.plusMinusPts, 1.8);
  assert.equal(digest.riskScore, 100.0);
  assert.equal(digest.riskBand, 'Critical');
  assert.equal(Math.round(digest.massBalance.unexplainedTons), 16374);
  assert.equal(digest.ledgerRowCount, audit.ledger!.length);
  assert.equal(digest.monthsByWorstGap.length, 12);
  assert.ok(digest.monthsByWorstGap[0].unexplainedTons >= digest.monthsByWorstGap[1].unexplainedTons);
});

test('generateDeterministicAuditMemo includes all required council brief sections and disclosure', () => {
  const { audit } = getDefaultAudit();
  const digest = buildAuditDigest(audit, 'Demo town');
  const memo = generateDeterministicAuditMemo(digest);

  assert.match(memo.title, /City Council Recycling Audit Brief/i);
  assert.match(memo.executiveVerdict, /61\.1%/);
  assert.match(memo.executiveVerdict, /43\.0%/);
  assert.match(memo.executiveVerdict, /16,374/);
  assert.equal(memo.keyEvidence.length, 4);
  assert.ok(memo.auditChecklist.length >= 2);
  assert.match(memo.auditChecklist[0].detail, new RegExp(digest.monthsByWorstGap[0].month));
  assert.match(memo.limitations, /synthetic/i);

  const md = formatMemoAsMarkdown(memo);
  assert.match(md, /## Executive Verdict/);
  assert.match(md, /## Key Evidence/);
  assert.match(md, /## Prioritized Audit Checklist/);
  assert.match(md, /## Limitations & Synthetic Disclosure/);
});

test('multi-audience memo switcher generates distinct FOIA and Vendor drafts with impact figures', () => {
  const { audit } = getDefaultAudit();
  const impact = estimateClimateAndBudgetImpact(audit, 100);
  const digest = buildAuditDigest(audit, 'Demo town', null, {
    blendedCo2ePerShortTon: impact.blendedCo2ePerShortTon,
    estimatedCo2eMetricTons: impact.estimatedCo2eMetricTons,
    passengerCarsPerYear: impact.passengerCarsPerYear,
    creditUsdPerShortTon: impact.creditUsdPerShortTon,
    estimatedBudgetExposureUsd: impact.estimatedBudgetExposureUsd,
    usedLedgerMaterialMix: impact.usedLedgerMaterialMix,
    disclosure: impact.disclosure,
  });

  const foia = generateDeterministicAuditMemo(digest, 'foia');
  assert.equal(foia.mode, 'foia');
  assert.match(foia.title, /FOIA|Public Records/i);
  assert.match(foia.executiveVerdict, /public records/i);
  assert.ok(foia.keyEvidence.some((e) => e.includes('CO₂e')));
  assert.equal(getMemoFilename('foia'), 'foia_public_records_request.md');
  assert.match(formatMemoAsMarkdown(foia), /## Specific Records Requested/);

  const vendor = generateDeterministicAuditMemo(digest, 'vendor');
  assert.equal(vendor.mode, 'vendor');
  assert.match(vendor.title, /Vendor/i);
  assert.match(vendor.executiveVerdict, /15 business days/i);
  assert.ok(vendor.keyEvidence.some((e) => e.includes('$100/short ton')));
  assert.equal(getMemoFilename('vendor'), 'vendor_audit_notice.md');
  assert.match(formatMemoAsMarkdown(vendor), /## Required Documentation & Remediation/);

  assert.equal(isValidMemoMode('council'), true);
  assert.equal(isValidMemoMode('foia'), true);
  assert.equal(isValidMemoMode('vendor'), true);
  assert.equal(isValidMemoMode('invalid'), false);
  assert.equal(isValidMemoMode(null), false);
});

test('Ask the Ledger answers starter chip questions with exact live numbers and ticket IDs', () => {
  const { audit } = getDefaultAudit();
  const digest = buildAuditDigest(audit, 'Demo town');

  const worstQ = answerLedgerQuestionDeterministic('Which month had the worst gap?', digest, audit);
  assert.ok(worstQ.answer.includes(digest.monthsByWorstGap[0].month));
  assert.ok(worstQ.answer.includes('16,374'));

  const benfordQ = answerLedgerQuestionDeterministic('Why did Benford pass?', digest, audit);
  assert.ok(benfordQ.answer.includes(digest.benford.mad!.toFixed(4)));
  assert.match(benfordQ.answer, /41,000/);

  const dupQ = answerLedgerQuestionDeterministic(
    'Which duplicate tickets should we inspect first?',
    digest,
    audit
  );
  const firstPair = digest.duplicates.topPairs[0];
  assert.ok(dupQ.answer.includes(firstPair.ticketA));
  assert.ok(dupQ.answer.includes(firstPair.ticketB));
});

test('Ask the Ledger looks up exact ticket IDs and reflects honest baseline cleanly', () => {
  const { audit } = getDefaultAudit();
  const digest = buildAuditDigest(audit, 'Demo town');
  const firstPair = digest.duplicates.topPairs[0];

  const ticketQ = answerLedgerQuestionDeterministic(
    `What happened on ${firstPair.ticketA}?`,
    digest,
    audit
  );
  assert.ok(ticketQ.answer.includes(firstPair.ticketA));
  assert.ok(ticketQ.answer.includes(firstPair.buyer));

  const matched = extractRelevantTickets(firstPair.ticketA, audit);
  assert.ok(matched.some((r) => r.ticketNo === firstPair.ticketA));

  const { audit: cleanAudit } = getCleanAudit();
  const cleanDigest = buildAuditDigest(cleanAudit, 'Honest demo');
  const cleanMemo = generateDeterministicAuditMemo(cleanDigest);
  assert.match(cleanMemo.verdictHeadline, /Low risk/i);
  assert.match(cleanMemo.executiveVerdict, /No systemic overstatement/i);
});
