import React from 'react';
import { CheckCircle2, Sparkles, TableProperties, X } from 'lucide-react';
import {
  convertToShortTons,
  MONTHLY_FIELD_META,
  parseNumericCell,
  WEIGHT_UNIT_OPTIONS,
  type ColumnMapping,
  type MonthlyCanonicalField,
  type UnitMapping,
  type WeightField,
  type WeightUnit,
} from '../lib/csvMapper';

export interface ColumnMapperBarProps {
  fileName: string;
  rawHeaders: string[];
  sampleRow: string[];
  rowCount: number;
  mapping: ColumnMapping;
  units: UnitMapping;
  source: 'deterministic' | 'gemini';
  notice?: string;
  geminiLoading: boolean;
  onChangeMapping: (field: MonthlyCanonicalField, header: string | undefined) => void;
  onChangeUnit: (field: WeightField, unit: WeightUnit) => void;
  onRefineWithGemini: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ColumnMapperBar: React.FC<ColumnMapperBarProps> = ({
  fileName,
  rawHeaders,
  sampleRow,
  rowCount,
  mapping,
  units,
  source,
  notice,
  geminiLoading,
  onChangeMapping,
  onChangeUnit,
  onRefineWithGemini,
  onConfirm,
  onCancel,
}) => {
  const missingRequired = MONTHLY_FIELD_META.filter(
    (m) => m.required && !mapping[m.key]
  ).map((m) => m.label);

  const usedHeaders = new Set(
    Object.values(mapping).filter((v): v is string => Boolean(v))
  );

  const previewConverted = (field: MonthlyCanonicalField): string | null => {
    const col = mapping[field];
    if (!col) return null;
    const idx = rawHeaders.indexOf(col);
    if (idx < 0) return null;
    const rawVal = sampleRow[idx] ?? '';
    if (field === 'month') {
      return rawVal ? `"${rawVal}"` : null;
    }
    const num = parseNumericCell(rawVal);
    if (num === null) return rawVal ? `Invalid: "${rawVal}"` : null;
    const converted = convertToShortTons(num, units[field]);
    if (units[field] === 'short_tons') {
      return `${converted.toLocaleString('en-US', { maximumFractionDigits: 1 })} t`;
    }
    return `${rawVal} → ${converted.toLocaleString('en-US', { maximumFractionDigits: 1 })} t`;
  };

  return (
    <section
      aria-label="Confirm CSV column mapping"
      data-testid="column-mapper-bar"
      className="print-hide rounded-2xl border border-[#C5DFCF] bg-white shadow-sm overflow-hidden"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E2DA] bg-[#EEF6F1]/75 px-5 py-3.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1B5E3A]/10 text-[#1B5E3A] shrink-0 mt-0.5">
            <TableProperties className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-semibold text-[#111111]">
                Confirm messy CSV column mapping
              </h2>
              <span className="rounded border border-[#C5DFCF] bg-white px-2 py-0.5 font-mono text-[11px] text-[#1B5E3A] truncate max-w-[240px] sm:max-w-none">
                {fileName}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#44403C]">
              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#1B5E3A]">
                <Sparkles className="h-3 w-3" />
                {source === 'gemini'
                  ? 'Gemini · Auto-mapped'
                  : 'Local alias matching'}
              </span>
              <span className="text-[#57534E]">
                {rowCount} data row{rowCount === 1 ? '' : 's'} · Review units before auditing
              </span>
              {notice && (
                <span className="font-mono text-[11px] text-[#78716C]">{notice}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={geminiLoading}
            onClick={onRefineWithGemini}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5DFCF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1B5E3A] hover:border-[#1B5E3A] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Sparkles className={`h-3.5 w-3.5 ${geminiLoading ? 'animate-pulse' : ''}`} />
            {geminiLoading ? 'Checking Gemini…' : 'Check with Gemini'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel column mapping"
            className="inline-flex items-center justify-center rounded-lg p-1.5 text-[#57534E] hover:bg-white hover:text-[#111111] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Compact Mapping Grid */}
      <div className="p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {MONTHLY_FIELD_META.map((meta) => {
            const selected = mapping[meta.key] ?? '';
            const isMissing = meta.required && !selected;
            const preview = previewConverted(meta.key);
            const isWeight = meta.key !== 'month';

            return (
              <div
                key={meta.key}
                className={`rounded-xl border p-3 space-y-2 ${
                  isMissing
                    ? 'border-[#F0C4C1] bg-[#FDF1F0]/50'
                    : 'border-[#E7E4DC] bg-[#FAF9F6]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`map-col-${meta.key}`}
                    className="text-xs font-semibold text-[#111111]"
                  >
                    {meta.label}
                    {meta.required ? (
                      <span className="ml-1 text-[#C8281F]">*</span>
                    ) : (
                      <span className="ml-1 font-normal text-[#78716C]">(opt)</span>
                    )}
                  </label>
                  {isWeight && selected && (
                    <select
                      aria-label={`${meta.label} unit`}
                      value={units[meta.key as WeightField]}
                      onChange={(e) =>
                        onChangeUnit(meta.key as WeightField, e.target.value as WeightUnit)
                      }
                      className="rounded-md border border-[#D6D3CB] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#1B5E3A] focus:border-[#1B5E3A] focus:outline-none"
                    >
                      {WEIGHT_UNIT_OPTIONS.map((u) => (
                        <option key={u.value} value={u.value}>
                          {u.shortLabel} ({u.factorLabel})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <select
                  id={`map-col-${meta.key}`}
                  value={selected}
                  onChange={(e) =>
                    onChangeMapping(
                      meta.key,
                      e.target.value ? e.target.value : undefined
                    )
                  }
                  className="w-full rounded-lg border border-[#D6D3CB] bg-white px-2.5 py-1.5 text-xs text-[#111111] focus:border-[#1B5E3A] focus:outline-none"
                >
                  <option value="">
                    {meta.required ? '— Select column —' : '— Skip (derive automatically) —'}
                  </option>
                  {rawHeaders.map((h) => {
                    const takenElsewhere = usedHeaders.has(h) && h !== selected;
                    return (
                      <option key={h} value={h} disabled={takenElsewhere}>
                        {h}{takenElsewhere ? ' (used)' : ''}
                      </option>
                    );
                  })}
                </select>

                <div className="min-h-[16px] font-mono text-[10px] text-[#57534E] truncate tabular-nums">
                  {preview ? `Row 1: ${preview}` : meta.hint}
                </div>
              </div>
            );
          })}
        </div>

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEECE6] pt-3.5">
          <div className="text-xs text-[#57534E]">
            {missingRequired.length > 0 ? (
              <span className="font-medium text-[#C8281F]">
                Still needed: {missingRequired.join(', ')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#1B5E3A] font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Ready to normalize to short tons and run the 3-layer audit
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-[#D6D3CB] bg-white px-3.5 py-2 text-xs font-medium text-[#292524] hover:border-[#111111] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={missingRequired.length > 0}
              onClick={onConfirm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-[#FAF9F6] hover:bg-[#154A2E] disabled:opacity-40 transition-colors shadow-xs"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Confirm &amp; Audit
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
