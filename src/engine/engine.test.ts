import test from 'node:test';
import assert from 'node:assert/strict';
import pretrainedArtifacts from './pretrainedArtifacts.json';
import {
  generateSyntheticCity,
  getBundledExampleCsvs,
  makeDemoCity,
} from './generator';
import {
  chiSquarePValue,
  normalSurvival,
  runDigitForensics,
  runDuplicateLoadDetector,
  runMassBalanceTest,
} from './detectors';
import {
  extractFeatures,
  fitRidgeLogisticIRLS,
  predictRisk,
  type RiskModelBundle,
} from './model';
import { computeAdjustedRate } from './adjust';
import { runAudit } from './audit';
import {
  LEDGER_CSV_TEMPLATE,
  MONTHLY_CSV_TEMPLATE,
  normalizeHeader,
  parseAndValidateLedgerCsv,
  parseAndValidateMonthlyCsv,
} from './schema';

const MODELS = pretrainedArtifacts.models as unknown as RiskModelBundle;

// =========================================================================
// 1. GENERATOR TESTS (determinism, isolated RNG streams, conservation)
// =========================================================================

test('1. Generator is strictly deterministic by seed', () => {
  const a = generateSyntheticCity({ seed: 42, population: 100_000, fraud: { phantom: { enabled: true, intensity: 0.25 } } });
  const b = generateSyntheticCity({ seed: 42, population: 100_000, fraud: { phantom: { enabled: true, intensity: 0.25 } } });
  assert.deepEqual(a.monthly, b.monthly);
  assert.deepEqual(a.ledger, b.ledger);
  assert.deepEqual(a.groundTruth, b.groundTruth);
});

test('2. Different seeds produce distinct cities', () => {
  const a = generateSyntheticCity({ seed: 11 });
  const b = generateSyntheticCity({ seed: 12 });
  assert.notEqual(a.groundTruth.trueRecyclingRate, b.groundTruth.trueRecyclingRate);
});

test('3. Toggling phantom shipments leaves honest base generated/inbound/residue identical', () => {
  const clean = makeDemoCity({ inflation: 0, doubleCount: 0, digitManipulation: 0, seed: 7 });
  const phantom = makeDemoCity({ inflation: 0.41, doubleCount: 0, digitManipulation: 0, seed: 7 });
  assert.equal(clean.groundTruth.trueRecyclingRate, phantom.groundTruth.trueRecyclingRate);
  for (let m = 0; m < 12; m++) {
    assert.equal(clean.monthly[m].generated_t, phantom.monthly[m].generated_t);
    assert.equal(clean.monthly[m].inbound_t, phantom.monthly[m].inbound_t);
    assert.equal(clean.monthly[m].residue_t, phantom.monthly[m].residue_t);
  }
});

test('4. Toggling double counting leaves honest base and accounts identical', () => {
  const clean = makeDemoCity({ inflation: 0, doubleCount: 0, digitManipulation: 0, seed: 7 });
  const dup = makeDemoCity({ inflation: 0, doubleCount: 0.1, digitManipulation: 0, seed: 7 });
  assert.equal(clean.groundTruth.trueRecyclingRate, dup.groundTruth.trueRecyclingRate);
  const cleanAccounts = clean.ledger.filter((r) => r.kind === 'account');
  const dupAccounts = dup.ledger.filter((r) => r.kind === 'account');
  assert.deepEqual(cleanAccounts, dupAccounts);
});

test('5. Toggling digit manipulation leaves honest base true rate identical', () => {
  const clean = makeDemoCity({ inflation: 0, doubleCount: 0, digitManipulation: 0, seed: 7 });
  const dig = makeDemoCity({ inflation: 0, doubleCount: 0, digitManipulation: 0.5, seed: 7 });
  assert.equal(clean.groundTruth.trueRecyclingRate, dig.groundTruth.trueRecyclingRate);
  for (let m = 0; m < 12; m++) {
    assert.equal(clean.monthly[m].inbound_t, dig.monthly[m].inbound_t);
  }
});

test('6. Ledger shipment sums match monthly shipped_t exactly across all 12 months', () => {
  const city = makeDemoCity({ inflation: 0.35, doubleCount: 0.08, digitManipulation: 0.25, seed: 9 });
  for (const m of city.monthly) {
    const sumTons =
      city.ledger
        .filter((r) => r.month === m.month && r.kind === 'shipment')
        .reduce((acc, r) => acc + r.weight_lb, 0) / 2000;
    assert.ok(Math.abs(sumTons - m.shipped_t) < 1e-6);
  }
});

test('7. Default demo city (seed 7, pop 142k, phantom 41%) hits headline targets', () => {
  const city = makeDemoCity();
  const truePct = city.groundTruth.trueRecyclingRate * 100;
  const repPct = city.groundTruth.reportedRecyclingRate * 100;
  assert.ok(truePct >= 43.0 && truePct <= 44.0, `Expected truePct ~43.5%, got ${truePct.toFixed(2)}%`);
  assert.ok(repPct >= 60.8 && repPct <= 62.0, `Expected repPct ~61.4%, got ${repPct.toFixed(2)}%`);
  assert.equal(city.groundTruth.injectedErrors.phantom, true);
  assert.equal(city.groundTruth.injectedErrors.doubleCount, false);
  assert.equal(city.groundTruth.injectedErrors.digitManipulation, false);
});

test('8. Ground truth flags accurately reflect injected error counts', () => {
  const city = makeDemoCity({ inflation: 0.2, doubleCount: 0.1, digitManipulation: 0.4, seed: 13 });
  assert.equal(city.groundTruth.isFraudulent, true);
  assert.ok(city.groundTruth.injectedErrors.phantomTons > 0);
  assert.ok(city.groundTruth.injectedErrors.duplicateRowsInjected > 0);
  assert.ok(city.groundTruth.injectedErrors.digitManipRows > 0);
});

test('9. Commercial account weigh-ins span multiple orders of magnitude', () => {
  const city = makeDemoCity({ inflation: 0, seed: 7 });
  const accts = city.ledger.filter((r) => r.kind === 'account').map((r) => r.weight_lb);
  assert.ok(accts.length >= 500);
  const ratio = Math.max(...accts) / Math.min(...accts);
  assert.ok(ratio > 100, `Expected wide dynamic range >100x, got ${ratio.toFixed(1)}x`);
});

test('10. Double counting injects all three duplicate styles (exact, reticket, jitter)', () => {
  const city = makeDemoCity({ inflation: 0, doubleCount: 0.16, seed: 21, population: 160_000 });
  const origins = new Set(city.ledger.map((r) => r.synthetic_origin));
  assert.ok(origins.has('duplicate_exact'));
  assert.ok(origins.has('duplicate_reticket'));
  assert.ok(origins.has('duplicate_jitter'));
});

// =========================================================================
// 2. STATISTICAL & DETECTOR TESTS
// =========================================================================

test('11. Normal survival and chi-square p-values match known reference quantiles', () => {
  assert.ok(Math.abs(normalSurvival(0) - 0.5) < 1e-6);
  assert.ok(Math.abs(normalSurvival(1.959964) - 0.025) < 1e-4);
  assert.ok(Math.abs(chiSquarePValue(15.507, 8) - 0.05) < 1e-3);
  assert.ok(Math.abs(chiSquarePValue(16.919, 9) - 0.05) < 1e-3);
});

test('12. Clean city passes mass-balance test with low z and zero unexplained excess', () => {
  const clean = makeDemoCity({ inflation: 0, doubleCount: 0, digitManipulation: 0, seed: 7 });
  const mb = runMassBalanceTest(clean.monthly);
  assert.equal(mb.status, 'Pass');
  assert.ok(mb.zScore < 1.96, `Expected z < 1.96, got ${mb.zScore}`);
  assert.equal(mb.violationMonths, 0);
});

test('13. Phantom shipments trip mass-balance test with high z and violation months', () => {
  const inflated = makeDemoCity({ inflation: 0.41, seed: 7 });
  const mb = runMassBalanceTest(inflated.monthly);
  assert.equal(mb.status, 'Fail');
  assert.ok(mb.zScore > 15, `Expected high z > 15, got ${mb.zScore}`);
  assert.equal(mb.violationMonths, 12);
  assert.ok(mb.unexplainedTons > 5_000);
});

test('14. Duplicate-load detector yields zero false positives on clean ledger', () => {
  const clean = makeDemoCity({ inflation: 0, doubleCount: 0, digitManipulation: 0, seed: 7 });
  const dup = runDuplicateLoadDetector(clean.ledger);
  assert.equal(dup.available, true);
  assert.equal(dup.suspectLoads, 0);
  assert.equal(dup.status, 'Pass');
});

test('15. Duplicate-load detector catches injected exact, re-ticketed, and jittered duplicates', () => {
  const city = makeDemoCity({ inflation: 0, doubleCount: 0.12, seed: 7 });
  const dup = runDuplicateLoadDetector(city.ledger);
  assert.equal(dup.status, 'Fail');
  assert.ok(dup.suspectLoads >= city.groundTruth.injectedErrors.duplicateRowsInjected * 0.85);
  assert.ok(dup.tonnageFraction > 0.05);
  const reasons = new Set(dup.evidenceRows.map((e) => e.reason));
  assert.ok(reasons.has('Repeated Ticket'));
  assert.ok(reasons.has('Exact Match') || reasons.has('Jittered Weight (±0.1%)'));
});

test('16. Duplicate detector works even when ship_date is missing (exact match within month)', () => {
  const dup = runDuplicateLoadDetector([
    { month: '2025-01', kind: 'shipment', weight_lb: 41234, buyer: 'BuyerA', material: 'OCC Cardboard', ticket_no: 'A1' },
    { month: '2025-01', kind: 'shipment', weight_lb: 41234, buyer: 'BuyerA', material: 'OCC Cardboard', ticket_no: 'A2' },
    { month: '2025-01', kind: 'shipment', weight_lb: 40500, buyer: 'BuyerB', material: 'Glass Cullet', ticket_no: 'B1' },
  ]);
  assert.equal(dup.suspectLoads, 1);
  assert.equal(dup.evidenceRows[0].reason, 'Exact Match');
});

test('17. Duplicate detector degrades gracefully when ledger is null', () => {
  const dup = runDuplicateLoadDetector(null);
  assert.equal(dup.available, false);
  assert.equal(dup.status, 'Unavailable');
});

test('18. Benford passes on honest lognormal commercial accounts and fails on digit manipulation', () => {
  const clean = makeDemoCity({ inflation: 0, digitManipulation: 0, seed: 7 });
  const fake = makeDemoCity({ inflation: 0, digitManipulation: 0.55, seed: 7 });

  const cleanDig = runDigitForensics(clean.ledger);
  const fakeDig = runDigitForensics(fake.ledger);

  assert.equal(cleanDig.benford.enoughData, true);
  assert.ok(cleanDig.benford.mad !== null && cleanDig.benford.mad < 0.015);
  assert.equal(cleanDig.benford.status, 'Pass');

  assert.equal(fakeDig.benford.enoughData, true);
  assert.ok(fakeDig.benford.mad !== null && fakeDig.benford.mad >= 0.015);
  assert.equal(fakeDig.benford.status, 'Fail');
});

test('19. Benford excludes outbound truckloads (runs ONLY on commercial accounts)', () => {
  const city = makeDemoCity({ inflation: 0, seed: 7 });
  const accountCount = city.ledger.filter((r) => r.kind === 'account').length;
  const dig = runDigitForensics(city.ledger);
  assert.equal(dig.benford.sampleSize, accountCount);
  assert.equal(dig.lastDigit.sampleSize, city.ledger.length);
});

test('20. Last-digit uniformity passes clean ledger and flags human 0/5 rounding', () => {
  const clean = makeDemoCity({ inflation: 0, digitManipulation: 0, seed: 7 });
  const fake = makeDemoCity({ inflation: 0, digitManipulation: 0.40, seed: 7 });

  const cleanDig = runDigitForensics(clean.ledger);
  const fakeDig = runDigitForensics(fake.ledger);

  assert.equal(cleanDig.lastDigit.status, 'Pass');
  assert.ok(cleanDig.lastDigit.zeroFiveShare < 0.26);

  assert.equal(fakeDig.lastDigit.status, 'Fail');
  assert.ok(fakeDig.lastDigit.zeroFiveShare > 0.40);
  assert.ok(fakeDig.lastDigit.pValue !== null && fakeDig.lastDigit.pValue < 1e-6);
});

test('21. Digit forensics returns "Not enough data" when sample size < 100', () => {
  const tinyLedger = Array.from({ length: 40 }, (_, i) => ({
    month: '2025-01',
    kind: i < 20 ? ('shipment' as const) : ('account' as const),
    weight_lb: 40000 + i * 17,
  }));
  const dig = runDigitForensics(tinyLedger);
  assert.equal(dig.benford.enoughData, false);
  assert.equal(dig.benford.status, 'Not enough data');
  assert.equal(dig.benford.mad, null);
  assert.equal(dig.lastDigit.enoughData, false);
  assert.equal(dig.lastDigit.status, 'Not enough data');
  assert.equal(dig.lastDigit.pValue, null);
});

// =========================================================================
// 3. MODEL, IRLS, PRIOR SHIFT & ADJUSTED RATE TESTS
// =========================================================================

test('22. From-scratch IRLS ridge logistic regression converges cleanly on separable data', () => {
  const X = [
    [0.1, 0.0],
    [0.4, 0.0],
    [0.8, 0.0],
    [1.1, 0.1],
    [4.5, 0.6],
    [6.0, 0.8],
    [8.2, 1.0],
    [9.1, 1.0],
  ];
  const y = [0, 0, 0, 0, 1, 1, 1, 1];
  const m = fitRidgeLogisticIRLS(X, y, ['mass_z_pos', 'viol_frac'], 1.0);
  assert.equal(m.converged, true);
  assert.ok(m.weights[0] > 0);
  assert.ok(m.weights[1] > 0);
});

test('23. Pretrained risk models exist and have positive non-trivial weights', () => {
  assert.equal(MODELS.full.featureNames.length, 5);
  assert.equal(MODELS.monthlyOnly.featureNames.length, 2);
  assert.ok(MODELS.full.weights.every((w) => w >= 0));
  assert.ok(MODELS.full.weights[0] > 0.5);
});

test('24. Predicted risk probability is strictly monotone in forensic evidence', () => {
  const base = {
    mass_z_pos: 0.2,
    viol_frac: 0,
    dup_ton_frac: 0,
    benford_mad: 0.006,
    lastdigit_nlogp: 0.2,
  };
  const low = predictRisk(base, MODELS, true, 0.5);
  const mid = predictRisk({ ...base, mass_z_pos: 4.0, viol_frac: 0.35 }, MODELS, true, 0.5);
  const high = predictRisk({ ...base, mass_z_pos: 12.0, viol_frac: 0.9, dup_ton_frac: 0.1 }, MODELS, true, 0.5);
  assert.ok(low.probability < mid.probability);
  assert.ok(mid.probability < high.probability);
});

test('25. Prior-prevalence logit shift lowers score at 10% prior and raises it at 85% prior', () => {
  const borderline = {
    mass_z_pos: 2.2,
    viol_frac: 0.17,
    dup_ton_frac: 0.01,
    benford_mad: 0.011,
    lastdigit_nlogp: 0.8,
  };
  const p10 = predictRisk(borderline, MODELS, true, 0.10);
  const p50 = predictRisk(borderline, MODELS, true, 0.50);
  const p85 = predictRisk(borderline, MODELS, true, 0.85);
  assert.ok(p10.probability < p50.probability);
  assert.ok(p50.probability < p85.probability);
});

test('26. Feature contributions plus intercept and prior shift reconstruct shifted log-odds exactly', () => {
  const city = makeDemoCity({ inflation: 0.25, doubleCount: 0.06, seed: 7 });
  const mb = runMassBalanceTest(city.monthly);
  const dup = runDuplicateLoadDetector(city.ledger);
  const dig = runDigitForensics(city.ledger);
  const pred = predictRisk(extractFeatures(mb, dup, dig), MODELS, true, 0.35);
  const sumContrib = pred.contributions.reduce((a, c) => a + c.logOddsDelta, 0);
  const reconstructed = pred.interceptLogOdds + sumContrib + pred.priorShiftLogOdds;
  assert.ok(Math.abs(reconstructed - pred.shiftedLogOdds) < 1e-9);
});

test('27. Clean city receives Low risk and adjusted rate matches reported rate', () => {
  const clean = makeDemoCity({ inflation: 0, doubleCount: 0, digitManipulation: 0, seed: 7 });
  const audit = runAudit(clean.monthly, clean.ledger, 0.5, MODELS);
  assert.equal(audit.risk.band, 'Low');
  assert.ok(audit.risk.score0to100 < 20);
  assert.ok(Math.abs(audit.adjusted.medianRate - audit.adjusted.reportedRate) < 0.005);
});

test('28. Default inflated demo city receives Critical risk and 90% CI contains true 43.5% rate', () => {
  const inflated = makeDemoCity({ inflation: 0.41, doubleCount: 0, digitManipulation: 0, seed: 7 });
  const audit = runAudit(inflated.monthly, inflated.ledger, 0.5, MODELS);
  assert.equal(audit.risk.band, 'Critical');
  assert.ok(audit.risk.score0to100 > 95);
  const truth = inflated.groundTruth.trueRecyclingRate;
  assert.ok(
    truth >= audit.adjusted.ciLow90 && truth <= audit.adjusted.ciHigh90,
    `Truth ${(truth * 100).toFixed(2)}% not inside 90% CI [${(audit.adjusted.ciLow90 * 100).toFixed(2)}%, ${(audit.adjusted.ciHigh90 * 100).toFixed(2)}%]`
  );
  assert.ok(audit.adjusted.overstatedPctPoints > 15);
});

test('29. Monthly-only path degrades gracefully when ledger is omitted', () => {
  const inflated = makeDemoCity({ inflation: 0.41, seed: 7 });
  const audit = runAudit(inflated.monthly, null, 0.5, MODELS);
  assert.equal(audit.hasLedger, false);
  assert.equal(audit.risk.modelUsed, 'monthly_only');
  assert.equal(audit.risk.band, 'Critical');
  assert.equal(audit.duplicates.available, false);
  assert.ok(audit.notes.some((n) => n.includes('Monthly-Only')));
});

test('30. Mixture posterior histogram densities sum to 1.0 and bounds order is valid', () => {
  const inflated = makeDemoCity({ inflation: 0.41, seed: 7 });
  const adj = computeAdjustedRate(inflated.monthly, 0.99, 10_000);
  assert.ok(adj.ciLow90 <= adj.medianRate && adj.medianRate <= adj.ciHigh90);
  const totalDensity = adj.histogram.reduce((a, b) => a + b.density, 0);
  assert.ok(Math.abs(totalDensity - 1.0) < 1e-6);
});

// =========================================================================
// 4. SCHEMA VALIDATION & BUNDLED EXAMPLE TESTS
// =========================================================================

test('31. Header normalization handles whitespace, uppercase, spaces, and hyphens', () => {
  assert.equal(normalizeHeader('  Reported Recycled-T  '), 'reported_recycled_t');
  assert.equal(normalizeHeader('\uFEFFMonth'), 'month');
  assert.equal(normalizeHeader('Weight Lb'), 'weight_lb');
});

test('32. Monthly & Ledger CSV templates validate with zero errors', () => {
  const mRes = parseAndValidateMonthlyCsv(MONTHLY_CSV_TEMPLATE);
  const lRes = parseAndValidateLedgerCsv(LEDGER_CSV_TEMPLATE);
  assert.equal(mRes.ok, true);
  assert.equal(mRes.rows.length, 2);
  assert.equal(lRes.ok, true);
  assert.equal(lRes.rows.length, 2);
});

test('33. Missing required monthly columns produce clear human-readable error', () => {
  const badCsv = 'month,generated_t,inbound_t\n2025-01,5000,2500';
  const res = parseAndValidateMonthlyCsv(badCsv);
  assert.equal(res.ok, false);
  assert.ok(res.errors[0].includes('residue_t'));
  assert.ok(res.errors[0].includes('reported_recycled_t'));
});

test('34. Missing shipped_t in monthly CSV derives values from ledger or reported_recycled_t with warning', () => {
  const csv = 'month,generated_t,inbound_t,residue_t,reported_recycled_t\n2025-01,5000,2500,500,1900';
  const res = parseAndValidateMonthlyCsv(csv);
  assert.equal(res.ok, true);
  assert.equal(res.rows[0].shipped_t, 1900);
  assert.ok(res.warnings.some((w) => w.includes('omitted shipped_t')));
});

test('35. Messy bundled example parses cleanly while surfacing warnings for bad dates, blank shipped_t, and unknown columns', () => {
  const messy = getBundledExampleCsvs('messy_city');
  const lRes = parseAndValidateLedgerCsv(messy.ledgerCsv);
  const mRes = parseAndValidateMonthlyCsv(messy.monthlyCsv, lRes.rows);
  assert.equal(lRes.ok, true);
  assert.equal(mRes.ok, true);
  assert.ok(mRes.warnings.some((w) => w.includes('unrecognized column')));
  assert.ok(mRes.warnings.some((w) => w.includes('blank shipped_t')));
  assert.ok(lRes.warnings.some((w) => w.includes('unparseable ship_date')));
});

test('36. Invalid ledger kind and negative weights are skipped with warnings and fail if none remain', () => {
  const badLedger = 'month,kind,weight_lb\n2025-01,mystery,-50\n2025-01,shipment,0';
  const res = parseAndValidateLedgerCsv(badLedger);
  assert.equal(res.ok, false);
  assert.ok(res.errors[0].includes('zero valid rows'));
  assert.ok(res.warnings.length >= 2);
});

test('37. Bundled clean_city and inflated_city examples produce expected Low and Critical audits', () => {
  const cleanEx = getBundledExampleCsvs('clean_city');
  const cleanL = parseAndValidateLedgerCsv(cleanEx.ledgerCsv);
  const cleanM = parseAndValidateMonthlyCsv(cleanEx.monthlyCsv, cleanL.rows);
  const cleanAudit = runAudit(cleanM.rows, cleanL.rows, 0.5, MODELS);
  assert.equal(cleanAudit.risk.band, 'Low');

  const infEx = getBundledExampleCsvs('inflated_city');
  const infL = parseAndValidateLedgerCsv(infEx.ledgerCsv);
  const infM = parseAndValidateMonthlyCsv(infEx.monthlyCsv, infL.rows);
  const infAudit = runAudit(infM.rows, infL.rows, 0.5, MODELS);
  assert.equal(infAudit.risk.band, 'Critical');
});

test('38. Pretrained evaluation metrics demonstrate strong discrimination and MAE reduction', () => {
  const ev = pretrainedArtifacts.evaluation;
  assert.ok(ev.balanced.auroc > 0.99);
  assert.ok(ev.balanced.precision > 0.98);
  assert.ok(ev.balanced.recall > 0.92);
  assert.ok(ev.balanced.maeAdjustedPts < ev.balanced.maeReportedPts * 0.25);
  assert.ok(ev.stressNoisy.precision > 0.95);
  assert.ok(ev.stressNoisy.recall > 0.90);
});
