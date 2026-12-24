import assert from 'node:assert/strict';
import test from 'node:test';
import { runAudit } from '../engine/audit';
import type { RiskModelBundle } from '../engine/model';
import pretrainedArtifacts from '../engine/pretrainedArtifacts.json';
import { MONTHLY_CSV_TEMPLATE, parseAndValidateMonthlyCsv } from '../engine/schema';
import {
  applyColumnMappingToMonthlyCsv,
  convertToShortTons,
  inferUnitFromHeader,
  MESSY_SAMPLE_MONTHLY_CSV,
  needsColumnMapping,
  proposeDeterministicMapping,
  validateMappingProposal,
} from './csvMapper';

test('needsColumnMapping returns false for canonical CSV and true for messy headers', () => {
  assert.equal(needsColumnMapping(MONTHLY_CSV_TEMPLATE), false);
  assert.equal(needsColumnMapping(MESSY_SAMPLE_MONTHLY_CSV), true);
});

test('inferUnitFromHeader detects lbs, metric tonnes, kg, and defaults to short_tons', () => {
  assert.equal(inferUnitFromHeader('Gross Tip Floor (lbs)'), 'lbs');
  assert.equal(inferUnitFromHeader('Contamination_Lbs'), 'lbs');
  assert.equal(inferUnitFromHeader('Claimed Diverted_MT'), 'metric_tonnes');
  assert.equal(inferUnitFromHeader('Inbound Waste (kg)'), 'kg');
  assert.equal(inferUnitFromHeader('Outbound Bales_ShortTons'), 'short_tons');
});

test('proposeDeterministicMapping resolves realistic messy municipal headers and units', () => {
  const headers = [
    'Reporting Period',
    'Total MSW Collected (lbs)',
    'Gross Tip Floor (lbs)',
    'Contamination_Lbs',
    'Claimed Diverted_MT',
    'Outbound Bales_ShortTons',
    'Facility Notes',
  ];
  const proposal = proposeDeterministicMapping(headers);
  assert.equal(proposal.source, 'deterministic');
  assert.deepEqual(proposal.missingRequired, []);
  assert.equal(proposal.mapping.month, 'Reporting Period');
  assert.equal(proposal.mapping.generated_t, 'Total MSW Collected (lbs)');
  assert.equal(proposal.mapping.inbound_t, 'Gross Tip Floor (lbs)');
  assert.equal(proposal.mapping.residue_t, 'Contamination_Lbs');
  assert.equal(proposal.mapping.reported_recycled_t, 'Claimed Diverted_MT');
  assert.equal(proposal.mapping.shipped_t, 'Outbound Bales_ShortTons');
  assert.equal(proposal.units.generated_t, 'lbs');
  assert.equal(proposal.units.inbound_t, 'lbs');
  assert.equal(proposal.units.residue_t, 'lbs');
  assert.equal(proposal.units.reported_recycled_t, 'metric_tonnes');
  assert.equal(proposal.units.shipped_t, 'short_tons');
  assert.deepEqual(proposal.unmatchedHeaders, ['Facility Notes']);
});

test('validateMappingProposal rejects hallucinated headers, duplicate reuse, and invalid units', () => {
  const headers = ['Period', 'Trash_Lbs', 'TipFloor_Lbs', 'Rejects_Lbs', 'Diverted_MT'];
  const fallback = proposeDeterministicMapping(headers);
  const validated = validateMappingProposal(
    {
      mapping: {
        month: 'INVENTED_HEADER',
        generated_t: 'Trash_Lbs',
        inbound_t: 'Trash_Lbs', // duplicate reuse — must reject
        residue_t: 'Rejects_Lbs',
        reported_recycled_t: 'Diverted_MT',
      },
      units: {
        generated_t: 'furlongs', // invalid unit — must fall back to lbs
        inbound_t: 'lbs',
        residue_t: 'kg',
        reported_recycled_t: 'metric_tonnes',
      },
    },
    headers,
    fallback
  );

  assert.equal(validated.mapping.month, 'Period');
  assert.equal(validated.mapping.generated_t, 'Trash_Lbs');
  assert.equal(validated.mapping.inbound_t, 'TipFloor_Lbs');
  assert.equal(validated.units.generated_t, 'lbs');
  assert.equal(validated.units.residue_t, 'kg');
  assert.equal(validated.units.reported_recycled_t, 'metric_tonnes');
  assert.deepEqual(validated.missingRequired, []);
});

test('convertToShortTons converts mixed weight units accurately', () => {
  assert.equal(convertToShortTons(2000, 'lbs'), 1);
  assert.ok(Math.abs(convertToShortTons(907.18474, 'kg') - 1) < 1e-6);
  assert.ok(Math.abs(convertToShortTons(1, 'metric_tonnes') - 1.10231131) < 1e-6);
  assert.equal(convertToShortTons(42.5, 'short_tons'), 42.5);
});

test('MESSY_SAMPLE_MONTHLY_CSV maps cleanly into canonical schema and flags critical risk', () => {
  const proposal = proposeDeterministicMapping([
    'Reporting Period',
    'Total MSW Collected (lbs)',
    'Gross Tip Floor (lbs)',
    'Contamination_Lbs',
    'Claimed Diverted_MT',
    'Outbound Bales_ShortTons',
    'Facility Notes',
  ]);
  const normalizedCsv = applyColumnMappingToMonthlyCsv(
    MESSY_SAMPLE_MONTHLY_CSV,
    proposal.mapping,
    proposal.units
  );
  const parsed = parseAndValidateMonthlyCsv(normalizedCsv, null);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.rows.length, 12);

  // Check Row 1 exact conversions: 15,280,000 lbs = 7,640 short tons; 8,540,000 lbs = 4,270 short tons
  assert.equal(parsed.rows[0].generated_t, 7640);
  assert.equal(parsed.rows[0].inbound_t, 4270);
  assert.equal(parsed.rows[0].residue_t, 870);
  assert.ok(Math.abs(parsed.rows[0].reported_recycled_t - 4045 * 1.10231131) < 0.05);

  const models = pretrainedArtifacts.models as unknown as RiskModelBundle;
  const audit = runAudit(parsed.rows, null, 0.5, models);
  assert.equal(audit.massBalance.status, 'Fail');
  assert.equal(audit.risk.band, 'Critical');
});
