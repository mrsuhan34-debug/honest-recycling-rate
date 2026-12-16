/**
 * CSV schema types, header normalization, strict validation with human-readable
 * error messages, messy-data warning extraction, and CSV template/export helpers.
 */

export interface MonthlyRow {
  month: string;
  generated_t: number;
  inbound_t: number;
  residue_t: number;
  reported_recycled_t: number;
  shipped_t: number;
}

export type LedgerKind = 'shipment' | 'account';

export interface LedgerRow {
  month: string;
  kind: LedgerKind;
  weight_lb: number;
  buyer?: string;
  material?: string;
  ship_date?: string;
  ticket_no?: string;
  /** Internal synthetic tag for demo transparency (absent on uploaded CSVs). */
  synthetic_origin?: 'honest' | 'phantom' | 'duplicate_exact' | 'duplicate_reticket' | 'duplicate_jitter' | 'digit_manip';
}

export interface ValidationOutcome<T> {
  ok: boolean;
  rows: T[];
  errors: string[];
  warnings: string[];
}

export const MONTHLY_REQUIRED_COLS = [
  'month',
  'generated_t',
  'inbound_t',
  'residue_t',
  'reported_recycled_t',
] as const;

export const MONTHLY_OPTIONAL_COLS = ['shipped_t'] as const;

export const LEDGER_REQUIRED_COLS = ['month', 'kind', 'weight_lb'] as const;

export const LEDGER_OPTIONAL_COLS = ['buyer', 'material', 'ship_date', 'ticket_no'] as const;

/** Normalize a CSV column header: trim, lowercase, collapse spaces/hyphens to underscores. */
export function normalizeHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

/** RFC-4180 aware CSV parser handling quoted fields and CRLF/LF line endings. */
export function parseCsvText(csvText: string): { headers: string[]; rawRows: Record<string, string>[] } {
  const text = csvText.replace(/^\uFEFF/, '').trim();
  if (!text) {
    return { headers: [], rawRows: [] };
  }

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
        if (row.some((cell) => cell.trim() !== '')) lines.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        if (row.some((cell) => cell.trim() !== '')) lines.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== '')) lines.push(row);

  if (lines.length === 0) return { headers: [], rawRows: [] };

  const headers = lines[0].map(normalizeHeader);
  const rawRows: Record<string, string>[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = lines[r];
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = (cols[c] ?? '').trim();
    }
    rawRows.push(obj);
  }
  return { headers, rawRows };
}

function parseFiniteNonNegative(val: string | undefined): number | null {
  if (val === undefined || val.trim() === '') return null;
  const cleaned = val.replace(/,/g, '').trim();
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function isValidIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function parseAndValidateMonthlyCsv(
  csvText: string,
  ledgerRows?: LedgerRow[] | null
): ValidationOutcome<MonthlyRow> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const { headers, rawRows } = parseCsvText(csvText);

  if (headers.length === 0) {
    return {
      ok: false,
      rows: [],
      errors: ['Monthly CSV is empty. Upload a file with columns: month, generated_t, inbound_t, residue_t, reported_recycled_t.'],
      warnings,
    };
  }

  const missingCols = MONTHLY_REQUIRED_COLS.filter((col) => !headers.includes(col));
  if (missingCols.length > 0) {
    return {
      ok: false,
      rows: [],
      errors: [
        `Monthly CSV is missing required column(s): ${missingCols.join(', ')}. Expected: ${MONTHLY_REQUIRED_COLS.join(', ')} (optional: shipped_t).`,
      ],
      warnings,
    };
  }

  const knownCols = new Set<string>([...MONTHLY_REQUIRED_COLS, ...MONTHLY_OPTIONAL_COLS]);
  const unknownCols = headers.filter((h) => h && !knownCols.has(h));
  if (unknownCols.length > 0) {
    warnings.push(`Monthly CSV contained unrecognized column(s) that were ignored: ${unknownCols.join(', ')}.`);
  }

  const hasShippedCol = headers.includes('shipped_t');
  const ledgerShippedByMonth = new Map<string, number>();
  if (ledgerRows && ledgerRows.length > 0) {
    for (const r of ledgerRows) {
      if (r.kind === 'shipment') {
        ledgerShippedByMonth.set(r.month, (ledgerShippedByMonth.get(r.month) ?? 0) + r.weight_lb / 2000);
      }
    }
  }

  if (!hasShippedCol) {
    if (ledgerShippedByMonth.size > 0) {
      warnings.push('Monthly CSV omitted shipped_t; derived shipped tonnage from shipment ledger totals.');
    } else {
      warnings.push('Monthly CSV omitted shipped_t and no shipment ledger was provided; used reported_recycled_t as shipped_t.');
    }
  }

  const rows: MonthlyRow[] = [];
  const seenMonths = new Set<string>();
  let skippedBadRows = 0;
  let derivedMissingShipped = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const raw = rawRows[i];
    const rowNum = i + 2;
    const month = (raw.month ?? '').trim();
    if (!month) {
      skippedBadRows++;
      warnings.push(`Row ${rowNum} in monthly CSV had a blank month and was skipped.`);
      continue;
    }

    const generated_t = parseFiniteNonNegative(raw.generated_t);
    const inbound_t = parseFiniteNonNegative(raw.inbound_t);
    const residue_t = parseFiniteNonNegative(raw.residue_t);
    const reported_recycled_t = parseFiniteNonNegative(raw.reported_recycled_t);

    if (
      generated_t === null ||
      inbound_t === null ||
      residue_t === null ||
      reported_recycled_t === null
    ) {
      skippedBadRows++;
      warnings.push(
        `Row ${rowNum} (${month}) had missing or invalid numeric values and was skipped.`
      );
      continue;
    }

    if (generated_t <= 0 || inbound_t <= 0) {
      skippedBadRows++;
      warnings.push(`Row ${rowNum} (${month}) had zero generated_t or inbound_t and was skipped.`);
      continue;
    }

    if (seenMonths.has(month)) {
      warnings.push(`Duplicate month entry "${month}" detected in monthly CSV.`);
    }
    seenMonths.add(month);

    let shipped_t = hasShippedCol ? parseFiniteNonNegative(raw.shipped_t) : null;
    if (shipped_t === null) {
      const fromLedger = ledgerShippedByMonth.get(month);
      if (fromLedger !== undefined && fromLedger > 0) {
        shipped_t = fromLedger;
      } else {
        shipped_t = reported_recycled_t;
      }
      if (hasShippedCol) derivedMissingShipped++;
    }

    rows.push({
      month,
      generated_t,
      inbound_t,
      residue_t,
      reported_recycled_t,
      shipped_t,
    });
  }

  if (derivedMissingShipped > 0) {
    warnings.push(
      `${derivedMissingShipped} monthly row(s) had blank shipped_t and were filled from ledger or reported_recycled_t.`
    );
  }
  if (rows.length === 0) {
    errors.push(
      skippedBadRows > 0
        ? `No valid monthly rows remained after skipping ${skippedBadRows} malformed row(s). Check that numeric columns contain positive numbers.`
        : 'Monthly CSV contained header row only and no data rows.'
    );
    return { ok: false, rows: [], errors, warnings };
  }

  return { ok: true, rows, errors, warnings };
}

export function parseAndValidateLedgerCsv(csvText: string): ValidationOutcome<LedgerRow> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const { headers, rawRows } = parseCsvText(csvText);

  if (headers.length === 0) {
    return {
      ok: false,
      rows: [],
      errors: ['Ledger CSV is empty. Expected required columns: month, kind, weight_lb.'],
      warnings,
    };
  }

  const missingCols = LEDGER_REQUIRED_COLS.filter((col) => !headers.includes(col));
  if (missingCols.length > 0) {
    return {
      ok: false,
      rows: [],
      errors: [
        `Ledger CSV is missing required column(s): ${missingCols.join(', ')}. Expected: month, kind, weight_lb (optional: buyer, material, ship_date, ticket_no).`,
      ],
      warnings,
    };
  }

  const knownCols = new Set<string>([...LEDGER_REQUIRED_COLS, ...LEDGER_OPTIONAL_COLS]);
  const unknownCols = headers.filter((h) => h && !knownCols.has(h));
  if (unknownCols.length > 0) {
    warnings.push(`Ledger CSV contained unrecognized column(s) that were ignored: ${unknownCols.join(', ')}.`);
  }

  const rows: LedgerRow[] = [];
  let badDateCount = 0;
  let badWeightCount = 0;
  let badKindCount = 0;
  let missingMonthCount = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const raw = rawRows[i];
    const month = (raw.month ?? '').trim();
    if (!month) {
      missingMonthCount++;
      continue;
    }

    const kindRaw = (raw.kind ?? '').trim().toLowerCase();
    if (kindRaw !== 'shipment' && kindRaw !== 'account') {
      badKindCount++;
      continue;
    }

    const weight_lb = parseFiniteNonNegative(raw.weight_lb);
    if (weight_lb === null || weight_lb <= 0) {
      badWeightCount++;
      continue;
    }

    let ship_date = raw.ship_date ? raw.ship_date.trim() : undefined;
    if (ship_date && !isValidIsoDate(ship_date)) {
      badDateCount++;
      ship_date = undefined;
    }

    rows.push({
      month,
      kind: kindRaw,
      weight_lb,
      buyer: raw.buyer ? raw.buyer.trim() : undefined,
      material: raw.material ? raw.material.trim() : undefined,
      ship_date,
      ticket_no: raw.ticket_no ? raw.ticket_no.trim() : undefined,
    });
  }

  if (missingMonthCount > 0) {
    warnings.push(`Skipped ${missingMonthCount} ledger row(s) with blank month.`);
  }
  if (badKindCount > 0) {
    warnings.push(
      `Skipped ${badKindCount} ledger row(s) whose kind was not "shipment" or "account".`
    );
  }
  if (badWeightCount > 0) {
    warnings.push(`Skipped ${badWeightCount} ledger row(s) with missing or non-positive weight_lb.`);
  }
  if (badDateCount > 0) {
    warnings.push(
      `${badDateCount} ledger row(s) had unparseable ship_date values; dates were cleared for those rows.`
    );
  }

  if (rows.length === 0) {
    errors.push(
      'Ledger CSV had zero valid rows after validation. Ensure kind is "shipment" or "account" and weight_lb is positive.'
    );
    return { ok: false, rows: [], errors, warnings };
  }

  return { ok: true, rows, errors, warnings };
}

export function monthlyRowsToCsv(rows: MonthlyRow[]): string {
  const header = 'month,generated_t,inbound_t,residue_t,reported_recycled_t,shipped_t';
  const body = rows.map(
    (r) =>
      `${r.month},${r.generated_t.toFixed(2)},${r.inbound_t.toFixed(2)},${r.residue_t.toFixed(2)},${r.reported_recycled_t.toFixed(2)},${r.shipped_t.toFixed(2)}`
  );
  return [header, ...body].join('\n');
}

export function ledgerRowsToCsv(rows: LedgerRow[]): string {
  const header = 'month,kind,weight_lb,buyer,material,ship_date,ticket_no';
  const esc = (s?: string) => {
    if (!s) return '';
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = rows.map(
    (r) =>
      `${r.month},${r.kind},${r.weight_lb.toFixed(1)},${esc(r.buyer)},${esc(r.material)},${r.ship_date ?? ''},${esc(r.ticket_no)}`
  );
  return [header, ...body].join('\n');
}

export const MONTHLY_CSV_TEMPLATE = [
  'month,generated_t,inbound_t,residue_t,reported_recycled_t,shipped_t',
  '2025-01,6200.00,3410.00,682.00,2640.00,2640.00',
  '2025-02,5850.00,3220.00,644.00,2490.00,2490.00',
].join('\n');

export const LEDGER_CSV_TEMPLATE = [
  'month,kind,weight_lb,buyer,material,ship_date,ticket_no',
  '2025-01,shipment,41280.0,Cascadia Millworks,OCC Cardboard,2025-01-04,TKT-2501-0001',
  '2025-01,account,3420.0,Commercial Route,Mixed Paper,2025-01-04,ACC-2501-0001',
].join('\n');
