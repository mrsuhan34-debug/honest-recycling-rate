/**
 * Smart CSV Column Mapper for messy real-world municipal uploads.
 *
 * Pure, zero-network module — safe for browser, Node Express server, and tests.
 * Keeps `src/engine/schema.ts` and all 46 existing unit tests completely untouched.
 */

import { MONTHLY_REQUIRED_COLS, normalizeHeader } from '../engine/schema';

export type MonthlyCanonicalField =
  | 'month'
  | 'generated_t'
  | 'inbound_t'
  | 'residue_t'
  | 'reported_recycled_t'
  | 'shipped_t';

export type WeightField = Exclude<MonthlyCanonicalField, 'month'>;

export type WeightUnit = 'short_tons' | 'lbs' | 'metric_tonnes' | 'kg';

export const MONTHLY_FIELD_META: ReadonlyArray<{
  key: MonthlyCanonicalField;
  label: string;
  required: boolean;
  hint: string;
}> = [
  { key: 'month', label: 'Month / Period', required: true, hint: 'e.g. 2025-01' },
  { key: 'generated_t', label: 'Total Trash Generated', required: true, hint: 'Curbside MSW total' },
  { key: 'inbound_t', label: 'MRF Inbound', required: true, hint: 'Tip floor intake' },
  { key: 'residue_t', label: 'Residue / Contamination', required: true, hint: 'Landfill rejects' },
  { key: 'reported_recycled_t', label: 'Reported Recycled', required: true, hint: 'Claimed diversion' },
  { key: 'shipped_t', label: 'Outbound Shipped', required: false, hint: 'Optional bale tonnage' },
];

export const WEIGHT_UNIT_OPTIONS: ReadonlyArray<{
  value: WeightUnit;
  label: string;
  shortLabel: string;
  factorLabel: string;
}> = [
  { value: 'short_tons', label: 'Short tons (US)', shortLabel: 'short t', factorLabel: '× 1' },
  { value: 'lbs', label: 'Pounds (lb)', shortLabel: 'lbs', factorLabel: '÷ 2,000' },
  { value: 'metric_tonnes', label: 'Metric tonnes (MT)', shortLabel: 'MT', factorLabel: '× 1.1023' },
  { value: 'kg', label: 'Kilograms (kg)', shortLabel: 'kg', factorLabel: '÷ 907.18' },
];

export const VALID_WEIGHT_UNITS: ReadonlySet<WeightUnit> = new Set([
  'short_tons',
  'lbs',
  'metric_tonnes',
  'kg',
]);

export type ColumnMapping = Partial<Record<MonthlyCanonicalField, string>>;
export type UnitMapping = Record<WeightField, WeightUnit>;

export interface MappingProposal {
  mapping: ColumnMapping;
  units: UnitMapping;
  missingRequired: MonthlyCanonicalField[];
  unmatchedHeaders: string[];
  source: 'deterministic' | 'gemini';
  notice?: string;
}

export interface RawCsvData {
  headers: string[];
  rows: string[][];
}

export const MESSY_SAMPLE_FILENAME = 'oakridge_messy_monthly_2025.csv';

/**
 * Realistic messy municipal monthly CSV export with non-standard headers AND
 * mixed units (lbs, metric tonnes, short tons) plus a ~36% phantom-shipment gap.
 */
export const MESSY_SAMPLE_MONTHLY_CSV = [
  'Reporting Period,Total MSW Collected (lbs),Gross Tip Floor (lbs),Contamination_Lbs,Claimed Diverted_MT,Outbound Bales_ShortTons,Facility Notes',
  '2025-01,15280000,8540000,1740000,4045.0,4458.8,Winter baseline',
  '2025-02,14120000,7960000,1610000,3772.0,4158.0,Short month',
  '2025-03,15640000,8820000,1790000,4210.0,4640.5,Spring cleanup',
  '2025-04,15100000,8480000,1715000,4028.0,4440.1,Audit pending',
  '2025-05,15980000,9010000,1830000,4315.0,4756.4,Yard waste peak',
  '2025-06,16240000,9160000,1880000,4380.0,4828.1,Summer curb run',
  '2025-07,16500000,9300000,1920000,4462.0,4918.5,July holiday week',
  '2025-08,16320000,9210000,1890000,4418.0,4870.0,High moisture',
  '2025-09,15460000,8680000,1765000,4290.0,4728.9,Fall spike',
  '2025-10,15220000,8560000,1740000,4125.0,4547.0,Normal run',
  '2025-11,14860000,8360000,1700000,3980.0,4387.2,Holiday cartons',
  '2025-12,15800000,8920000,1815000,4340.0,4784.0,Year-end close',
].join('\n');

export function isValidWeightUnit(value: unknown): value is WeightUnit {
  return typeof value === 'string' && VALID_WEIGHT_UNITS.has(value as WeightUnit);
}

/** RFC-4180 aware CSV parser that preserves exact original header strings. */
export function parseRawCsvForMapping(csvText: string): RawCsvData {
  const text = csvText.replace(/^\uFEFF/, '').trim();
  if (!text) return { headers: [], rows: [] };

  const lines: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        row.push(field);
        if (row.some((c) => c.trim() !== '')) lines.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        if (row.some((c) => c.trim() !== '')) lines.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) lines.push(row);

  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = lines[0].map((h) => h.replace(/^\uFEFF/, '').trim());
  const rows = lines.slice(1).map((cols) => headers.map((_, idx) => (cols[idx] ?? '').trim()));
  return { headers, rows };
}

/**
 * Returns true if the monthly CSV is missing at least one required canonical column
 * header and therefore should open the confirm-before-audit column mapper.
 */
export function needsColumnMapping(csvText: string): boolean {
  const { headers } = parseRawCsvForMapping(csvText);
  if (headers.length === 0) return false;
  const normalized = headers.map(normalizeHeader);
  return MONTHLY_REQUIRED_COLS.some((col) => !normalized.includes(col));
}

export function inferUnitFromHeader(rawHeader: string): WeightUnit {
  const h = rawHeader.toLowerCase();
  if (/\b(lbs?|pounds?)\b|_lbs?\b|\(lbs?\)/i.test(h)) return 'lbs';
  if (/\b(kg|kgs|kilograms?)\b|_kgs?\b|\(kg\)/i.test(h)) return 'kg';
  if (/\b(metric\s*ton(ne)?s?|tonnes?|mt)\b|_mt\b|\(mt\)/i.test(h)) return 'metric_tonnes';
  return 'short_tons';
}

export function convertToShortTons(value: number, unit: WeightUnit): number {
  switch (unit) {
    case 'lbs':
      return value / 2000;
    case 'kg':
      return value / 907.18474;
    case 'metric_tonnes':
      return value * 1.10231131;
    case 'short_tons':
    default:
      return value;
  }
}

export function parseNumericCell(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/,/g, '')
    .replace(/\s*(short\s*tons?|metric\s*tonnes?|tonnes?|tons?|lbs?|pounds?|kg|mt)\s*$/i, '')
    .trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const FIELD_PATTERNS: ReadonlyArray<{
  field: MonthlyCanonicalField;
  exact: RegExp[];
  aliases: RegExp[];
}> = [
  {
    field: 'month',
    exact: [/^month$/i, /^period$/i, /^reporting_period$/i, /^month_ending$/i, /^year_month$/i],
    aliases: [/month|period|yr_?mo|billing_date|report_date|date/i],
  },
  {
    field: 'residue_t',
    exact: [/^residue_t$/i, /^contamination$/i, /^contamination_lbs$/i, /^residue$/i, /^rejects$/i],
    aliases: [/contamin|residu|reject|process_?loss|non_?recycl|landfill_?reject|spoilage/i],
  },
  {
    field: 'shipped_t',
    exact: [/^shipped_t$/i, /^outbound_bales/i, /^shipped$/i, /^outbound$/i],
    aliases: [/outbound|shipped|bale|export|commodit|sold|market_?out/i],
  },
  {
    field: 'reported_recycled_t',
    exact: [/^reported_recycled_t$/i, /^claimed_diverted/i, /^reported_diversion/i],
    aliases: [/reported.*recycl|claimed|divert|net_?recycl|public_?recycl|recycled_?reported/i],
  },
  {
    field: 'inbound_t',
    exact: [/^inbound_t$/i, /^gross_tip_floor/i, /^inbound$/i, /^tip_floor/i],
    aliases: [/tip_?floor|inbound|mrf_?in|intake|received|single_?stream|gate_?in|wet_?in/i],
  },
  {
    field: 'generated_t',
    exact: [/^generated_t$/i, /^total_msw/i, /^total_trash/i, /^total_waste/i],
    aliases: [/generated|msw|total_?trash|total_?waste|solid_?waste|curbside_?total|collected/i],
  },
];

export function defaultUnitMapping(): UnitMapping {
  return {
    generated_t: 'short_tons',
    inbound_t: 'short_tons',
    residue_t: 'short_tons',
    reported_recycled_t: 'short_tons',
    shipped_t: 'short_tons',
  };
}

/** Deterministic alias-based column mapper — instant, zero-network, never hallucinates headers. */
export function proposeDeterministicMapping(rawHeaders: string[]): MappingProposal {
  const headers = rawHeaders.map((h) => h.trim()).filter(Boolean);
  const used = new Set<string>();
  const mapping: ColumnMapping = {};
  const units = defaultUnitMapping();

  // Pass 1: exact normalized matches
  for (const spec of FIELD_PATTERNS) {
    for (const raw of headers) {
      if (used.has(raw)) continue;
      const norm = normalizeHeader(raw);
      if (spec.exact.some((re) => re.test(norm))) {
        mapping[spec.field] = raw;
        used.add(raw);
        if (spec.field !== 'month') {
          units[spec.field] = inferUnitFromHeader(raw);
        }
        break;
      }
    }
  }

  // Pass 2: fuzzy alias substring matches
  for (const spec of FIELD_PATTERNS) {
    if (mapping[spec.field]) continue;
    for (const raw of headers) {
      if (used.has(raw)) continue;
      const norm = normalizeHeader(raw);
      if (spec.aliases.some((re) => re.test(norm) || re.test(raw))) {
        mapping[spec.field] = raw;
        used.add(raw);
        if (spec.field !== 'month') {
          units[spec.field] = inferUnitFromHeader(raw);
        }
        break;
      }
    }
  }

  const missingRequired = MONTHLY_REQUIRED_COLS.filter((col) => !mapping[col]);
  const unmatchedHeaders = headers.filter((h) => !used.has(h));

  return {
    mapping,
    units,
    missingRequired,
    unmatchedHeaders,
    source: 'deterministic',
  };
}

/**
 * Strictly validate an untrusted (e.g. Gemini-generated) mapping proposal against
 * the exact original CSV headers. Rejects hallucinated column names & duplicate reuse.
 */
export function validateMappingProposal(
  candidate: unknown,
  allowedHeaders: string[],
  fallback: MappingProposal
): MappingProposal {
  if (!candidate || typeof candidate !== 'object') {
    return fallback;
  }

  const obj = candidate as {
    mapping?: Record<string, unknown>;
    units?: Record<string, unknown>;
  };

  const allowedSet = new Set(allowedHeaders);
  const used = new Set<string>();
  const mapping: ColumnMapping = {};
  const units = defaultUnitMapping();

  for (const meta of MONTHLY_FIELD_META) {
    const rawCandidate = obj.mapping?.[meta.key];
    if (
      typeof rawCandidate === 'string' &&
      allowedSet.has(rawCandidate) &&
      !used.has(rawCandidate)
    ) {
      mapping[meta.key] = rawCandidate;
      used.add(rawCandidate);
    } else if (
      fallback.mapping[meta.key] &&
      allowedSet.has(fallback.mapping[meta.key]!) &&
      !used.has(fallback.mapping[meta.key]!)
    ) {
      mapping[meta.key] = fallback.mapping[meta.key];
      used.add(fallback.mapping[meta.key]!);
    }

    if (meta.key !== 'month') {
      const unitCandidate = obj.units?.[meta.key];
      if (isValidWeightUnit(unitCandidate)) {
        units[meta.key] = unitCandidate;
      } else if (mapping[meta.key]) {
        units[meta.key] = inferUnitFromHeader(mapping[meta.key]!);
      } else {
        units[meta.key] = fallback.units[meta.key];
      }
    }
  }

  const missingRequired = MONTHLY_REQUIRED_COLS.filter((col) => !mapping[col]);
  const unmatchedHeaders = allowedHeaders.filter((h) => !used.has(h));

  return {
    mapping,
    units,
    missingRequired,
    unmatchedHeaders,
    source: 'gemini',
  };
}

function escapeCsvCell(val: string): string {
  return /[",\n\r]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;
}

/**
 * Apply confirmed column & unit mappings to a messy monthly CSV and produce a
 * clean canonical CSV compatible with the untouched `parseAndValidateMonthlyCsv`.
 */
export function applyColumnMappingToMonthlyCsv(
  csvText: string,
  mapping: ColumnMapping,
  units: UnitMapping
): string {
  const { headers, rows } = parseRawCsvForMapping(csvText);
  const indexOf = (colName: string | undefined) =>
    colName ? headers.indexOf(colName) : -1;

  const monthIdx = indexOf(mapping.month);
  const genIdx = indexOf(mapping.generated_t);
  const inIdx = indexOf(mapping.inbound_t);
  const resIdx = indexOf(mapping.residue_t);
  const repIdx = indexOf(mapping.reported_recycled_t);
  const shipIdx = indexOf(mapping.shipped_t);

  const includeShipped = shipIdx >= 0;
  const outHeader = includeShipped
    ? 'month,generated_t,inbound_t,residue_t,reported_recycled_t,shipped_t'
    : 'month,generated_t,inbound_t,residue_t,reported_recycled_t';

  const convertCell = (idx: number, row: string[], field: WeightField): string => {
    if (idx < 0) return '';
    const num = parseNumericCell(row[idx]);
    if (num === null) return row[idx] ?? '';
    return convertToShortTons(num, units[field]).toFixed(2);
  };

  const outRows = rows.map((row) => {
    const monthVal = monthIdx >= 0 ? (row[monthIdx] ?? '').trim() : '';
    const cols = [
      escapeCsvCell(monthVal),
      escapeCsvCell(convertCell(genIdx, row, 'generated_t')),
      escapeCsvCell(convertCell(inIdx, row, 'inbound_t')),
      escapeCsvCell(convertCell(resIdx, row, 'residue_t')),
      escapeCsvCell(convertCell(repIdx, row, 'reported_recycled_t')),
    ];
    if (includeShipped) {
      cols.push(escapeCsvCell(convertCell(shipIdx, row, 'shipped_t')));
    }
    return cols.join(',');
  });

  return [outHeader, ...outRows].join('\n');
}

export const COLUMN_MAP_SYSTEM_INSTRUCTION = `You are a municipal waste CSV schema mapper.
Map uploaded messy CSV headers to the canonical recycling audit schema:
- month (required): reporting month/period/date
- generated_t (required): total municipal trash/waste generated
- inbound_t (required): material entering the recycling facility / tip floor
- residue_t (required): contamination / landfill rejects / process loss
- reported_recycled_t (required): claimed/reported recycled or diverted tonnage
- shipped_t (optional): outbound bales / commodities shipped

STRICT RULES:
- For each mapped field, copy the EXACT verbatim header string from the provided headers array. Never invent, alter, or duplicate a header.
- Set each numeric field's unit to one of: "short_tons", "lbs", "metric_tonnes", "kg". Infer from header suffixes/units (e.g. "(lbs)" -> "lbs", "_MT" -> "metric_tonnes", "_ShortTons" -> "short_tons").
- Omit any field with no clear matching column (use null or empty string).`;

export function buildColumnMapPrompt(headers: string[], sampleRows: string[][]): string {
  return `Headers:\n${JSON.stringify(headers)}\n\nSample rows (first ${sampleRows.length}):\n${JSON.stringify(
    sampleRows
  )}\n\nReturn JSON with "mapping" and "units".`;
}
