/**
 * Central configuration, published-style synthetic generator assumptions,
 * physical mass-balance null parameters, and visual design tokens.
 *
 * DISCLOSURE: All numerical ranges in GENERATOR_ASSUMPTIONS are published-style
 * engineering assumptions for synthetic validation, not empirical measurements
 * from any specific real municipality.
 */

export const DESIGN_TOKENS = {
  colors: {
    canvas: '#FAF9F6',
    surface: '#FFFFFF',
    surfaceMuted: '#F3F1EC',
    border: '#D6D3CB',
    ink: '#111111',
    inkMuted: '#55534E',
    inkSubtle: '#78756E',
    honest: '#1B5E3A',       // Certified Forest Ink — physically reconciled
    reported: '#3D3B37',     // Warm Graphite — municipal reported claim
    phantom: '#C8281F',      // Editorial Vermilion — phantom excess / critical risk
    duplicate: '#A65E00',    // Ochre Ink — duplicate load / elevated risk
    highRisk: '#B84214',     // Burnt Rust — high risk band
    trueMarker: '#1D4ED8',   // Cobalt Blueprint — hidden synthetic ground truth
    bandFill: 'rgba(27, 94, 58, 0.11)',
    gridLine: '#E3E0D8',
  },
  fonts: {
    display: '"Fraunces", Georgia, serif',
    sans: '"DM Sans", sans-serif',
    mono: '"IBM Plex Mono", monospace',
  },
} as const;

export const SYNTHETIC_DISCLAIMER =
  'Synthetic validation disclosure: All benchmark cities, injected fraud regimes, and evaluation metrics come from a deterministic synthetic generator using published-style engineering assumptions—not audited real-city disclosures. Reported accuracy represents an upper bound on real-world municipal performance.';

export const MONTHS_2025 = [
  '2025-01',
  '2025-02',
  '2025-03',
  '2025-04',
  '2025-05',
  '2025-06',
  '2025-07',
  '2025-08',
  '2025-09',
  '2025-10',
  '2025-11',
  '2025-12',
] as const;

export const DAYS_IN_MONTH_2025 = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

/**
 * Published-style assumptions for synthetic municipal waste & MRF operations.
 */
export const GENERATOR_ASSUMPTIONS = {
  // Per-capita MSW generation (kg/person/day) — published-style municipal range
  perCapitaMswKgDayMin: 1.0,
  perCapitaMswKgDayMax: 2.2,
  kgPerShortTon: 907.18474,
  lbPerShortTon: 2000.0,

  // Population log-normal distribution (median 90,000, sigma 0.7, clipped 20k-300k)
  populationMedian: 90_000,
  populationSigma: 0.7,
  populationMin: 20_000,
  populationMax: 300_000,

  // Share of generated MSW arriving at MRF as inbound recyclables
  inboundShareMin: 0.30,
  inboundShareMax: 0.62,

  // Contamination / residue fraction of inbound stream
  contaminationMean: 0.20,
  contaminationSd: 0.05,
  contaminationMin: 0.08,
  contaminationMax: 0.38,

  // Physical process shrink (moisture loss, fines, glass dust)
  shrinkMin: 0.010,
  shrinkMax: 0.045,

  // Month-to-month bale yard inventory fluctuation SD
  inventorySdMin: 0.010,
  inventorySdMax: 0.030,

  // Outbound commodity truckload weight distribution (lb)
  truckloadMeanLb: 41_000,
  truckloadSdLb: 2_500,
  truckloadMinLb: 15_000,

  // Commercial account weigh-ins (wide dynamic range across orders of magnitude for Benford)
  accountCountMin: 45,
  accountCountMax: 120,
  accountLnMean: 8.8,
  accountLnSd: 2.0,

  // Material commodity shares (sum = 1.00)
  materials: [
    { name: 'OCC Cardboard', share: 0.33, color: '#B45309' },
    { name: 'Mixed Paper', share: 0.27, color: '#64748B' },
    { name: 'Glass Cullet', share: 0.14, color: '#0F766E' },
    { name: 'PET / HDPE', share: 0.14, color: '#0284C7' },
    { name: 'Aluminum / Steel', share: 0.07, color: '#475569' },
    { name: 'Other Commodities', share: 0.05, color: '#7C3AED' },
  ] as const,

  // Eight regional commodity buyers
  buyers: [
    'Cascadia Millworks',
    'Redwood Fiber Co.',
    'Harbor Cullet Partners',
    'Northstar Polymers',
    'Tri-State Metals',
    'Pacific Pulp & Board',
    'Summit Secondary Fiber',
    'Clearwater Scrap Exchange',
  ] as const,
} as const;

/**
 * Physical hierarchical null model for monthly mass-balance residuals:
 *   r_t = (shipped_t + residue_t - inbound_t) / inbound_t
 * Honest facilities lose mass to shrink, moisture evaporation, and fines.
 */
export const MASS_BALANCE_NULL = {
  mean: -0.0275,             // Expected honest residual (-2.75% shrink)
  monthSd: 0.025,            // Month-to-month inventory & scale noise SD
  betweenFacilitySd: 0.011,  // Facility-to-facility structural shrink variation SD
  violationThreshold: 0.03,  // Month flagged as violation if r_t > +3.0%
} as const;

export const DETECTOR_CONFIG = {
  duplicateWeightRelTol: 0.001, // Exact 0.1% weight tolerance per specification
  minDigitSampleSize: 100,
  benfordMadBands: {
    close: 0.006,
    acceptable: 0.012,
    marginal: 0.015,
  },
} as const;

export const DEMO_DEFAULTS = {
  seed: 7,
  population: 142_000,
  phantomEnabled: true,
  phantomIntensity: 0.41,
  doubleCountEnabled: false,
  doubleCountIntensity: 0.08,
  digitManipEnabled: false,
  digitManipIntensity: 0.40,
  priorPrevalence: 0.50,
} as const;

export type RiskBand = 'Low' | 'Elevated' | 'High' | 'Critical';

export function getRiskBand(score0to100: number): RiskBand {
  if (score0to100 < 25) return 'Low';
  if (score0to100 < 55) return 'Elevated';
  if (score0to100 < 80) return 'High';
  return 'Critical';
}
