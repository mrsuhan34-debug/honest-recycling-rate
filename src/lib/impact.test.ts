import test from 'node:test';
import assert from 'node:assert/strict';
import pretrainedArtifacts from '../engine/pretrainedArtifacts.json';
import { runAudit } from '../engine/audit';
import { DEMO_DEFAULTS } from '../engine/config';
import { makeDemoCity } from '../engine/generator';
import type { RiskModelBundle } from '../engine/model';
import {
  buildFlaggedEvidenceCsv,
  countFlaggedEvidenceRows,
  csvSafeCell,
  DEFAULT_BLENDED_CO2E_FACTOR,
  estimateClimateAndBudgetImpact,
} from './impact';

const MODELS = pretrainedArtifacts.models as unknown as RiskModelBundle;

function getAudit(inflation: number, doubleCount = 0) {
  const city = makeDemoCity({
    inflation,
    doubleCount,
    digitManipulation: 0,
    seed: DEMO_DEFAULTS.seed,
    population: DEMO_DEFAULTS.population,
  });
  return runAudit(city.monthly, city.ledger, DEMO_DEFAULTS.priorPrevalence, MODELS);
}

test('estimateClimateAndBudgetImpact computes weighted CO2e and adjustable $/ton exposure', () => {
  const audit = getAudit(DEMO_DEFAULTS.phantomIntensity);
  const defaultImpact = estimateClimateAndBudgetImpact(audit, 85);

  assert.equal(defaultImpact.usedLedgerMaterialMix, true);
  assert.ok(defaultImpact.materialShares.length > 0);
  assert.equal(Math.round(defaultImpact.unexplainedTons), 16374);
  assert.ok(defaultImpact.estimatedCo2eMetricTons > 15000);
  assert.ok(defaultImpact.passengerCarsPerYear > 3000);
  assert.equal(
    defaultImpact.estimatedBudgetExposureUsd,
    Math.round(defaultImpact.unexplainedTons * 85)
  );
  assert.match(defaultImpact.disclosure, /illustrative/i);

  const highCredit = estimateClimateAndBudgetImpact(audit, 200);
  assert.equal(
    highCredit.estimatedBudgetExposureUsd,
    Math.round(defaultImpact.unexplainedTons * 200)
  );

  // Clean city yields zero overstated exposure even with normal moisture noise
  const cleanAudit = getAudit(0);
  const cleanImpact = estimateClimateAndBudgetImpact(cleanAudit, 85);
  assert.equal(cleanImpact.isMaterialExposure, false);
  assert.equal(cleanImpact.estimatedCo2eMetricTons, 0);
  assert.equal(cleanImpact.estimatedBudgetExposureUsd, 0);
});

test('estimateClimateAndBudgetImpact falls back to blended default when ledger is absent', () => {
  const audit = getAudit(DEMO_DEFAULTS.phantomIntensity);
  const noLedger = { ...audit, ledger: null, hasLedger: false };
  const impact = estimateClimateAndBudgetImpact(noLedger, 100);

  assert.equal(impact.usedLedgerMaterialMix, false);
  assert.equal(impact.blendedCo2ePerShortTon, DEFAULT_BLENDED_CO2E_FACTOR);
  assert.equal(impact.materialShares.length, 0);
});

test('buildFlaggedEvidenceCsv includes violation months, duplicate pairs, and formula neutralization', () => {
  const audit = getAudit(DEMO_DEFAULTS.phantomIntensity, 0.08);
  const counts = countFlaggedEvidenceRows(audit);
  assert.equal(counts.violationMonths, 12);
  assert.ok(counts.duplicatePairs > 0);

  const csv = buildFlaggedEvidenceCsv(audit);
  const lines = csv.split('\n');
  assert.equal(lines.length, 1 + counts.total);
  assert.match(lines[0], /^record_type,month,/);
  assert.match(csv, /mass_balance_violation/);
  assert.match(csv, /duplicate_ticket_pair/);

  // Neutralize Excel/Sheets formula injection characters
  assert.equal(csvSafeCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(csvSafeCell('+123'), "'+123");
  assert.equal(csvSafeCell('-cmd'), "'-cmd");
  assert.equal(csvSafeCell('@foo'), "'@foo");
  assert.equal(csvSafeCell('hello, "world"'), '"hello, ""world"""');

  // Clean city emits a clean summary row instead of empty file
  const cleanCsv = buildFlaggedEvidenceCsv(getAudit(0));
  assert.match(cleanCsv, /summary_clean/);
});
