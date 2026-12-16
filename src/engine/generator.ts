/**
 * Deterministic synthetic municipal recycling generator with isolated RNG
 * streams per fraud type so toggling one fraud type never alters the honest base.
 */

import {
  DAYS_IN_MONTH_2025,
  DEMO_DEFAULTS,
  GENERATOR_ASSUMPTIONS,
  MONTHS_2025,
} from './config';
import { clip, deriveStream } from './rng';
import type { LedgerRow, MonthlyRow } from './schema';

export interface FraudSpec {
  phantom?: {
    enabled: boolean;
    /** Extra fake shipped tonnage as a fraction of honest shipped tonnage (e.g. 0.41 = +41%). */
    intensity: number;
    /** Share of months affected (0.40..1.00). Default 1.0 in interactive demo. */
    monthFraction?: number;
  };
  doubleCount?: {
    enabled: boolean;
    /** Fraction of honest shipment rows duplicated (0.03..0.16). */
    intensity: number;
  };
  digitManipulation?: {
    enabled: boolean;
    /** Fraction of ledger rows replaced with human-fabricated numbers (0.20..0.60). */
    intensity: number;
  };
}

export interface CityGenerationOptions {
  seed: number;
  population?: number;
  noiseMultiplier?: number;
  fraud?: FraudSpec;
  /** Optional calibration lock for the canonical demo city baseline (seed 7, pop 142k). */
  demoCalibration?: boolean;
}

export interface GroundTruth {
  seed: number;
  population: number;
  trueRecyclingRate: number;
  reportedRecyclingRate: number;
  trueInboundShare: number;
  trueContaminationRate: number;
  trueShrinkRate: number;
  isFraudulent: boolean;
  injectedErrors: {
    phantom: boolean;
    phantomIntensity: number;
    phantomTons: number;
    doubleCount: boolean;
    doubleCountIntensity: number;
    duplicateRowsInjected: number;
    duplicateTons: number;
    digitManipulation: boolean;
    digitManipulationIntensity: number;
    digitManipRows: number;
  };
}

export interface GeneratedCity {
  monthly: MonthlyRow[];
  ledger: LedgerRow[];
  groundTruth: GroundTruth;
}

const MATERIAL_NAMES = GENERATOR_ASSUMPTIONS.materials.map((m) => m.name);
const MATERIAL_SHARES = GENERATOR_ASSUMPTIONS.materials.map((m) => m.share);

function formatDate(monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(clip(day, 1, DAYS_IN_MONTH_2025[monthIndex])).padStart(2, '0');
  return `2025-${m}-${d}`;
}

/**
 * Generate a human-fabricated number exhibiting:
 * - Flatter leading digit distribution (human bias away from Benford's 30.1% on '1')
 * - Heaping on last digits 0 and 5
 * - Frequent rounding to multiples of 10, 50, 100, or 500
 */
function fabricateHumanWeight(
  originalWeight: number,
  kind: 'shipment' | 'account',
  rng: ReturnType<typeof deriveStream>
): number {
  const roll = rng.next();

  if (kind === 'account') {
    // Flatter leading digit distribution (digits 2..8 heavily overrepresented)
    const leadWeights = [0.11, 0.13, 0.14, 0.13, 0.13, 0.11, 0.10, 0.08, 0.07];
    const leadDigit = rng.weightedIndex(leadWeights) + 1;
    // Preserve rough order of magnitude of original commercial weigh-in
    const mag = Math.max(100, Math.pow(10, Math.floor(Math.log10(Math.max(100, originalWeight)))));
    const tail = rng.uniform(0, 1);
    let val = (leadDigit + tail) * mag;

    // Rounding / last-digit heaping on 0 and 5
    if (roll < 0.35) {
      val = Math.round(val / 100) * 100;
    } else if (roll < 0.62) {
      val = Math.round(val / 50) * 50;
    } else if (roll < 0.85) {
      val = Math.round(val / 10) * 10;
    } else {
      val = Math.round(val / 5) * 5;
    }
    return Math.max(50, val);
  }

  // Shipment truckload: round to 500, 100, 50, or 10 with strong 0/5 heaping
  let val = originalWeight + rng.normal(0, 450);
  if (roll < 0.38) {
    val = Math.round(val / 500) * 500;
  } else if (roll < 0.68) {
    val = Math.round(val / 100) * 100;
  } else if (roll < 0.88) {
    val = Math.round(val / 50) * 50;
  } else {
    val = Math.round(val / 10) * 10;
  }
  return Math.max(GENERATOR_ASSUMPTIONS.truckloadMinLb, val);
}

/**
 * Generate a complete 12-month synthetic city with isolated RNG streams.
 */
export function generateSyntheticCity(options: CityGenerationOptions): GeneratedCity {
  const {
    seed,
    noiseMultiplier = 1.0,
    fraud = {},
    demoCalibration = false,
  } = options;

  const baseRng = deriveStream(seed, 'honest_base');
  const accountRng = deriveStream(seed, 'honest_accounts');
  const phantomRng = deriveStream(seed, 'fraud_phantom');
  const dupRng = deriveStream(seed, 'fraud_double_count');
  const digitRng = deriveStream(seed, 'fraud_digit_manip');

  // 1. City-level physical parameters (honest base stream ONLY)
  const rawPop =
    options.population !== undefined
      ? options.population
      : clip(
          Math.round(
            baseRng.lognormal(
              Math.log(GENERATOR_ASSUMPTIONS.populationMedian),
              GENERATOR_ASSUMPTIONS.populationSigma
            )
          ),
          GENERATOR_ASSUMPTIONS.populationMin,
          GENERATOR_ASSUMPTIONS.populationMax
        );
  const population = Math.max(5_000, Math.round(rawPop));

  let perCapitaKgDay = baseRng.uniform(
    GENERATOR_ASSUMPTIONS.perCapitaMswKgDayMin,
    GENERATOR_ASSUMPTIONS.perCapitaMswKgDayMax
  );
  let inboundShare = baseRng.uniform(
    GENERATOR_ASSUMPTIONS.inboundShareMin,
    GENERATOR_ASSUMPTIONS.inboundShareMax
  );
  let baseContam = clip(
    baseRng.normal(GENERATOR_ASSUMPTIONS.contaminationMean, GENERATOR_ASSUMPTIONS.contaminationSd),
    GENERATOR_ASSUMPTIONS.contaminationMin,
    GENERATOR_ASSUMPTIONS.contaminationMax
  );
  let shrinkRate = baseRng.uniform(
    GENERATOR_ASSUMPTIONS.shrinkMin,
    GENERATOR_ASSUMPTIONS.shrinkMax
  );
  let inventorySd =
    baseRng.uniform(GENERATOR_ASSUMPTIONS.inventorySdMin, GENERATOR_ASSUMPTIONS.inventorySdMax) *
    noiseMultiplier;

  // Canonical headline demo calibration when seed=7 and demoCalibration=true:
  // ensures clean rate = 43.5% and +41% phantom yields ~61.4% reported.
  if (demoCalibration && seed === DEMO_DEFAULTS.seed) {
    perCapitaKgDay = 1.62;
    inboundShare = 0.562;
    baseContam = 0.201;
    shrinkRate = 0.0255;
    inventorySd = 0.014 * noiseMultiplier;
  }

  // Monthly physical balance and honest shipment ledger
  const honestMonthly: MonthlyRow[] = [];
  const honestShipmentsByMonth: LedgerRow[][] = [];
  const honestAccountsByMonth: LedgerRow[][] = [];

  let prevInventoryDelta = 0;

  for (let m = 0; m < 12; m++) {
    const monthStr = MONTHS_2025[m];
    const days = DAYS_IN_MONTH_2025[m];

    // Gentle seasonal wave (±5% summer peak) + noise
    const seasonal = 1 + 0.045 * Math.sin(((m - 3) / 12) * 2 * Math.PI);
    const mswNoise = 1 + baseRng.normal(0, 0.018 * noiseMultiplier);
    const generated_t =
      ((population * perCapitaKgDay * days) / GENERATOR_ASSUMPTIONS.kgPerShortTon) *
      seasonal *
      mswNoise;

    const monthInboundShare = clip(
      inboundShare + baseRng.normal(0, 0.012 * noiseMultiplier),
      0.20,
      0.75
    );
    const inbound_t = generated_t * monthInboundShare;

    const monthContam = clip(
      baseContam + baseRng.normal(0, 0.014 * noiseMultiplier),
      0.06,
      0.44
    );
    const residue_t = inbound_t * monthContam;

    // Mean-reverting yard inventory shift so annual mass conservation holds closely
    const invShock = baseRng.normal(0, inventorySd);
    const inventoryEffect = invShock - 0.55 * prevInventoryDelta;
    prevInventoryDelta = invShock;

    const monthShrink = clip(
      shrinkRate + baseRng.normal(0, 0.005 * noiseMultiplier),
      0.004,
      0.075
    );

    const trueShippedTarget_t = Math.max(
      inbound_t * 0.25,
      inbound_t * (1 - monthContam - monthShrink + inventoryEffect)
    );

    // Build individual outbound truckloads that sum EXACTLY to shipped_t
    const targetLb = trueShippedTarget_t * GENERATOR_ASSUMPTIONS.lbPerShortTon;
    const estLoads = Math.max(
      6,
      Math.round(targetLb / GENERATOR_ASSUMPTIONS.truckloadMeanLb)
    );

    const rawWeights: number[] = [];
    let rawSum = 0;
    for (let k = 0; k < estLoads; k++) {
      const w = Math.max(
        GENERATOR_ASSUMPTIONS.truckloadMinLb,
        baseRng.normal(
          GENERATOR_ASSUMPTIONS.truckloadMeanLb,
          GENERATOR_ASSUMPTIONS.truckloadSdLb
        )
      );
      rawWeights.push(w);
      rawSum += w;
    }

    const scale = targetLb / rawSum;
    const monthShipments: LedgerRow[] = [];
    let exactShippedLb = 0;
    for (let k = 0; k < estLoads; k++) {
      // Natural integer/tenth-pound scale ticket readout (uniform last digit)
      const w = Math.max(
        GENERATOR_ASSUMPTIONS.truckloadMinLb,
        Math.round(rawWeights[k] * scale)
      );
      exactShippedLb += w;
      const day = baseRng.int(1, days);
      const matIdx = baseRng.weightedIndex(MATERIAL_SHARES);
      const buyer = baseRng.choice(GENERATOR_ASSUMPTIONS.buyers);
      const ticket_no = `TKT-${monthStr.replace('-', '')}-${String(k + 1).padStart(4, '0')}`;
      monthShipments.push({
        month: monthStr,
        kind: 'shipment',
        weight_lb: w,
        buyer,
        material: MATERIAL_NAMES[matIdx],
        ship_date: formatDate(m, day),
        ticket_no,
        synthetic_origin: 'honest',
      });
    }

    const shipped_t = exactShippedLb / GENERATOR_ASSUMPTIONS.lbPerShortTon;
    honestMonthly.push({
      month: monthStr,
      generated_t,
      inbound_t,
      residue_t,
      reported_recycled_t: shipped_t,
      shipped_t,
    });
    honestShipmentsByMonth.push(monthShipments);

    // Commercial account weigh-ins (separate honest stream, wide dynamic range for Benford)
    const nAccounts = accountRng.int(
      GENERATOR_ASSUMPTIONS.accountCountMin,
      GENERATOR_ASSUMPTIONS.accountCountMax
    );
    const monthAccounts: LedgerRow[] = [];
    for (let a = 0; a < nAccounts; a++) {
      let rawAcctLb = accountRng.lognormal(
        GENERATOR_ASSUMPTIONS.accountLnMean,
        GENERATOR_ASSUMPTIONS.accountLnSd
      );
      // Resample extreme outliers instead of clipping to round numbers (prevents artificial 0/5 digit heaping)
      let guard = 0;
      while ((rawAcctLb < 85 || rawAcctLb > 195_000) && guard < 12) {
        rawAcctLb = accountRng.lognormal(
          GENERATOR_ASSUMPTIONS.accountLnMean,
          GENERATOR_ASSUMPTIONS.accountLnSd
        );
        guard++;
      }
      const weight_lb = Math.max(85, Math.round(rawAcctLb));
      const day = accountRng.int(1, days);
      const matIdx = accountRng.weightedIndex(MATERIAL_SHARES);
      monthAccounts.push({
        month: monthStr,
        kind: 'account',
        weight_lb,
        buyer: 'Commercial Account',
        material: MATERIAL_NAMES[matIdx],
        ship_date: formatDate(m, day),
        ticket_no: `ACC-${monthStr.replace('-', '')}-${String(a + 1).padStart(4, '0')}`,
        synthetic_origin: 'honest',
      });
    }
    honestAccountsByMonth.push(monthAccounts);
  }

  // Compute true recycling rate strictly from the untouched honest base
  const totalGeneratedHonest = honestMonthly.reduce((acc, r) => acc + r.generated_t, 0);
  const totalTrueShippedHonest = honestMonthly.reduce((acc, r) => acc + r.shipped_t, 0);
  const totalInboundHonest = honestMonthly.reduce((acc, r) => acc + r.inbound_t, 0);
  const totalResidueHonest = honestMonthly.reduce((acc, r) => acc + r.residue_t, 0);
  const trueRecyclingRate = totalTrueShippedHonest / totalGeneratedHonest;

  // Clone mutable copies for optional fraud injection
  const monthly: MonthlyRow[] = honestMonthly.map((r) => ({ ...r }));
  const shipmentsByMonth: LedgerRow[][] = honestShipmentsByMonth.map((list) =>
    list.map((r) => ({ ...r }))
  );
  const accountsByMonth: LedgerRow[][] = honestAccountsByMonth.map((list) =>
    list.map((r) => ({ ...r }))
  );

  // 2. Fraud Stream A: Phantom Shipments (Mass-Balance Violation)
  let phantomTons = 0;
  const phantomEnabled = Boolean(fraud.phantom?.enabled && fraud.phantom.intensity > 0);
  const phantomIntensity = phantomEnabled ? fraud.phantom!.intensity : 0;

  if (phantomEnabled) {
    const monthFrac =
      fraud.phantom?.monthFraction !== undefined
        ? clip(fraud.phantom.monthFraction, 0.25, 1.0)
        : 1.0;
    const nAffected = Math.max(1, Math.round(12 * monthFrac));
    const affectedIndices = new Set(
      phantomRng.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]).slice(0, nAffected)
    );

    for (let m = 0; m < 12; m++) {
      if (!affectedIndices.has(m)) continue;
      const monthStr = MONTHS_2025[m];
      const days = DAYS_IN_MONTH_2025[m];
      const baseShippedLb = honestMonthly[m].shipped_t * GENERATOR_ASSUMPTIONS.lbPerShortTon;
      const targetFakeLb = baseShippedLb * phantomIntensity;
      const nFakeLoads = Math.max(
        1,
        Math.round(targetFakeLb / GENERATOR_ASSUMPTIONS.truckloadMeanLb)
      );

      const rawW: number[] = [];
      let rawSum = 0;
      for (let k = 0; k < nFakeLoads; k++) {
        const w = Math.max(
          GENERATOR_ASSUMPTIONS.truckloadMinLb,
          phantomRng.normal(
            GENERATOR_ASSUMPTIONS.truckloadMeanLb,
            GENERATOR_ASSUMPTIONS.truckloadSdLb
          )
        );
        rawW.push(w);
        rawSum += w;
      }

      const scale = targetFakeLb / rawSum;
      let addedLb = 0;
      const baseCount = shipmentsByMonth[m].length;
      for (let k = 0; k < nFakeLoads; k++) {
        const w = Math.max(
          GENERATOR_ASSUMPTIONS.truckloadMinLb,
          Math.round(rawW[k] * scale)
        );
        addedLb += w;
        const day = phantomRng.int(1, days);
        const matIdx = phantomRng.weightedIndex(MATERIAL_SHARES);
        const buyer = phantomRng.choice(GENERATOR_ASSUMPTIONS.buyers);
        shipmentsByMonth[m].push({
          month: monthStr,
          kind: 'shipment',
          weight_lb: w,
          buyer,
          material: MATERIAL_NAMES[matIdx],
          ship_date: formatDate(m, day),
          ticket_no: `TKT-${monthStr.replace('-', '')}-${String(baseCount + k + 1).padStart(4, '0')}`,
          synthetic_origin: 'phantom',
        });
      }
      phantomTons += addedLb / GENERATOR_ASSUMPTIONS.lbPerShortTon;
    }
  }

  // 3. Fraud Stream B: Double-Counted Loads (exact, re-ticketed, jittered)
  let duplicateRowsInjected = 0;
  let duplicateTons = 0;
  const dupEnabled = Boolean(fraud.doubleCount?.enabled && fraud.doubleCount.intensity > 0);
  const dupIntensity = dupEnabled ? fraud.doubleCount!.intensity : 0;

  if (dupEnabled) {
    for (let m = 0; m < 12; m++) {
      const honestList = honestShipmentsByMonth[m];
      const nDup = Math.max(1, Math.round(honestList.length * dupIntensity));
      const picked = dupRng
        .shuffle(honestList.map((_, idx) => idx))
        .slice(0, Math.min(nDup, honestList.length));

      let nextTicketIdx = shipmentsByMonth[m].length + 101;
      for (const idx of picked) {
        const src = honestList[idx];
        const styleRoll = dupRng.next();
        let dupRow: LedgerRow;
        if (styleRoll < 0.34) {
          // Exact copy (same ticket, buyer, material, date, weight)
          dupRow = { ...src, synthetic_origin: 'duplicate_exact' };
        } else if (styleRoll < 0.67) {
          // Re-ticketed (new ticket number, identical buyer/material/date/weight)
          dupRow = {
            ...src,
            ticket_no: `TKT-${src.month.replace('-', '')}-${String(nextTicketIdx++).padStart(4, '0')}`,
            synthetic_origin: 'duplicate_reticket',
          };
        } else {
          // Jittered (new ticket number, weight within ±0.1%)
          const jitterFactor = 1 + dupRng.uniform(-0.0009, 0.0009);
          dupRow = {
            ...src,
            weight_lb: Math.round(src.weight_lb * jitterFactor),
            ticket_no: `TKT-${src.month.replace('-', '')}-${String(nextTicketIdx++).padStart(4, '0')}`,
            synthetic_origin: 'duplicate_jitter',
          };
        }
        shipmentsByMonth[m].push(dupRow);
        duplicateRowsInjected++;
        duplicateTons += dupRow.weight_lb / GENERATOR_ASSUMPTIONS.lbPerShortTon;
      }
    }
  }

  // 4. Fraud Stream C: Digit Manipulation (Benford & Last-digit heaping)
  let digitManipRows = 0;
  const digitEnabled = Boolean(
    fraud.digitManipulation?.enabled && fraud.digitManipulation.intensity > 0
  );
  const digitIntensity = digitEnabled ? fraud.digitManipulation!.intensity : 0;

  if (digitEnabled) {
    for (let m = 0; m < 12; m++) {
      for (const row of shipmentsByMonth[m]) {
        if (digitRng.next() < digitIntensity) {
          row.weight_lb = fabricateHumanWeight(row.weight_lb, 'shipment', digitRng);
          if (row.synthetic_origin === 'honest') row.synthetic_origin = 'digit_manip';
          digitManipRows++;
        }
      }
      for (const row of accountsByMonth[m]) {
        if (digitRng.next() < digitIntensity) {
          row.weight_lb = fabricateHumanWeight(row.weight_lb, 'account', digitRng);
          row.synthetic_origin = 'digit_manip';
          digitManipRows++;
        }
      }
    }
  }

  // Reconcile monthly shipped_t and reported_recycled_t with ledger shipments
  const ledger: LedgerRow[] = [];
  for (let m = 0; m < 12; m++) {
    const shippedLb = shipmentsByMonth[m].reduce((acc, r) => acc + r.weight_lb, 0);
    const shipped_t = shippedLb / GENERATOR_ASSUMPTIONS.lbPerShortTon;
    monthly[m].shipped_t = shipped_t;
    monthly[m].reported_recycled_t = shipped_t;

    ledger.push(...shipmentsByMonth[m], ...accountsByMonth[m]);
  }

  const totalReported = monthly.reduce((acc, r) => acc + r.reported_recycled_t, 0);
  const reportedRecyclingRate = totalReported / totalGeneratedHonest;

  const isFraudulent = phantomEnabled || dupEnabled || digitEnabled;

  return {
    monthly,
    ledger,
    groundTruth: {
      seed,
      population,
      trueRecyclingRate,
      reportedRecyclingRate,
      trueInboundShare: totalInboundHonest / totalGeneratedHonest,
      trueContaminationRate: totalResidueHonest / totalInboundHonest,
      trueShrinkRate: shrinkRate,
      isFraudulent,
      injectedErrors: {
        phantom: phantomEnabled,
        phantomIntensity,
        phantomTons,
        doubleCount: dupEnabled,
        doubleCountIntensity: dupIntensity,
        duplicateRowsInjected,
        duplicateTons,
        digitManipulation: digitEnabled,
        digitManipulationIntensity: digitIntensity,
        digitManipRows,
      },
    },
  };
}

/**
 * Convenience demo entry point matching the spec:
 * Default: seed=7, population=142,000, phantom=0.41 => clean 43.5%, reported ~61.4%.
 */
export function makeDemoCity(params?: {
  inflation?: number;
  doubleCount?: number;
  digitManipulation?: number;
  seed?: number;
  population?: number;
}): GeneratedCity {
  const inflation = params?.inflation ?? DEMO_DEFAULTS.phantomIntensity;
  const doubleCount = params?.doubleCount ?? 0;
  const digitManipulation = params?.digitManipulation ?? 0;
  const seed = params?.seed ?? DEMO_DEFAULTS.seed;
  const population = params?.population ?? DEMO_DEFAULTS.population;

  return generateSyntheticCity({
    seed,
    population,
    demoCalibration: true,
    fraud: {
      phantom: { enabled: inflation > 0, intensity: inflation, monthFraction: 1.0 },
      doubleCount: { enabled: doubleCount > 0, intensity: doubleCount },
      digitManipulation: { enabled: digitManipulation > 0, intensity: digitManipulation },
    },
  });
}

export type BundledExampleKey = 'inflated_city' | 'clean_city' | 'messy_city';

/**
 * Generate deterministic bundled example CSVs for Upload mode.
 */
export function getBundledExampleCsvs(key: BundledExampleKey): {
  label: string;
  description: string;
  monthlyCsv: string;
  ledgerCsv: string;
} {
  if (key === 'clean_city') {
    const city = makeDemoCity({ inflation: 0, doubleCount: 0, digitManipulation: 0, seed: 7, population: 142_000 });
    return {
      label: 'clean_city (Honest Baseline)',
      description: 'Clean 12-month municipal report with physically balanced inbound, residue, and ledger weights.',
      monthlyCsv: monthlyRowsToCsvInline(city.monthly),
      ledgerCsv: ledgerRowsToCsvInline(city.ledger),
    };
  }

  if (key === 'messy_city') {
    const city = makeDemoCity({ inflation: 0.22, doubleCount: 0.09, digitManipulation: 0.35, seed: 19, population: 88_000 });
    // Intentionally introduce realistic CSV messiness: spaces in headers, unknown column, 2 bad dates, 1 blank shipped_t
    const monthlyHeader = 'Month , Generated T , Inbound T , Residue T , Reported Recycled T , Shipped T , Facility Notes';
    const monthlyLines = city.monthly.map((r, i) => {
      const shipVal = i === 2 ? '' : r.shipped_t.toFixed(2);
      return `${r.month},${r.generated_t.toFixed(2)},${r.inbound_t.toFixed(2)},${r.residue_t.toFixed(2)},${r.reported_recycled_t.toFixed(2)},${shipVal},district_${(i % 3) + 1}`;
    });
    const ledgerHeader = 'Month,Kind,Weight Lb,Buyer,Material,Ship Date,Ticket No,Source System';
    const ledgerLines = city.ledger.map((r, i) => {
      const dateVal = i === 5 || i === 18 ? '2025/99/40' : (r.ship_date ?? '');
      return `${r.month},${r.kind},${r.weight_lb.toFixed(1)},${r.buyer ?? ''},${r.material ?? ''},${dateVal},${r.ticket_no ?? ''},legacy_erp`;
    });
    return {
      label: 'messy_city (Mixed Fraud + Messy CSV)',
      description: 'Combined phantom loads, duplicates, digit heaping, unnormalized headers, blank shipped_t, and invalid dates.',
      monthlyCsv: [monthlyHeader, ...monthlyLines].join('\n'),
      ledgerCsv: [ledgerHeader, ...ledgerLines].join('\n'),
    };
  }

  // Default: inflated_city
  const city = makeDemoCity({ inflation: 0.41, doubleCount: 0, digitManipulation: 0, seed: 7, population: 142_000 });
  return {
    label: 'inflated_city (Phantom Shipments +41%)',
    description: 'Default demo city with +41% phantom shipments pushing reported recycling from 43.5% to 61.4%.',
    monthlyCsv: monthlyRowsToCsvInline(city.monthly),
    ledgerCsv: ledgerRowsToCsvInline(city.ledger),
  };
}

function monthlyRowsToCsvInline(rows: MonthlyRow[]): string {
  const header = 'month,generated_t,inbound_t,residue_t,reported_recycled_t,shipped_t';
  return [
    header,
    ...rows.map(
      (r) =>
        `${r.month},${r.generated_t.toFixed(2)},${r.inbound_t.toFixed(2)},${r.residue_t.toFixed(2)},${r.reported_recycled_t.toFixed(2)},${r.shipped_t.toFixed(2)}`
    ),
  ].join('\n');
}

function ledgerRowsToCsvInline(rows: LedgerRow[]): string {
  const header = 'month,kind,weight_lb,buyer,material,ship_date,ticket_no';
  return [
    header,
    ...rows.map(
      (r) =>
        `${r.month},${r.kind},${r.weight_lb.toFixed(1)},${r.buyer ?? ''},${r.material ?? ''},${r.ship_date ?? ''},${r.ticket_no ?? ''}`
    ),
  ].join('\n');
}
