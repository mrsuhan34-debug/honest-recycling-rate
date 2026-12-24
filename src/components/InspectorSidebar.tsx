import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Download, TableProperties, Upload } from 'lucide-react';
import { LEDGER_CSV_TEMPLATE, MONTHLY_CSV_TEMPLATE } from '../engine/schema';
import type { BundledExampleKey } from '../engine/generator';

export type InspectorMode = 'demo' | 'upload';

export interface DemoControlsState {
  phantomEnabled: boolean;
  phantomIntensity: number;
  doubleCountEnabled: boolean;
  doubleCountIntensity: number;
  digitManipEnabled: boolean;
  digitManipIntensity: number;
  seed: number;
  population: number;
  priorPrevalence: number;
}

export interface InspectorSidebarProps {
  mode: InspectorMode;
  onModeChange: (mode: InspectorMode) => void;
  demo: DemoControlsState;
  onDemoChange: (patch: Partial<DemoControlsState>) => void;
  selectedExample: BundledExampleKey;
  onSelectExample: (key: BundledExampleKey) => void;
  uploadedMonthlyName: string | null;
  uploadedLedgerName: string | null;
  onUploadMonthly: (fileName: string, content: string) => void;
  onUploadLedger: (fileName: string, content: string) => void;
  onClearLedger: () => void;
  onLoadMessySample?: () => void;
}

interface ScenarioPreset {
  id: string;
  label: string;
  patch: Partial<DemoControlsState>;
  matches: (d: DemoControlsState) => boolean;
}

const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'clean',
    label: 'Honest',
    patch: { phantomEnabled: false, doubleCountEnabled: false, digitManipEnabled: false },
    matches: (d) => !d.phantomEnabled && !d.doubleCountEnabled && !d.digitManipEnabled,
  },
  {
    id: 'phantom',
    label: 'Phantom +41%',
    patch: {
      phantomEnabled: true,
      phantomIntensity: 0.41,
      doubleCountEnabled: false,
      digitManipEnabled: false,
    },
    matches: (d) =>
      d.phantomEnabled &&
      Math.round(d.phantomIntensity * 100) === 41 &&
      !d.doubleCountEnabled &&
      !d.digitManipEnabled,
  },
  {
    id: 'duplicates',
    label: 'Duplicates',
    patch: {
      phantomEnabled: false,
      doubleCountEnabled: true,
      doubleCountIntensity: 0.1,
      digitManipEnabled: false,
    },
    matches: (d) => !d.phantomEnabled && d.doubleCountEnabled && !d.digitManipEnabled,
  },
  {
    id: 'digits',
    label: 'Faked digits',
    patch: {
      phantomEnabled: false,
      doubleCountEnabled: false,
      digitManipEnabled: true,
      digitManipIntensity: 0.45,
    },
    matches: (d) => !d.phantomEnabled && !d.doubleCountEnabled && d.digitManipEnabled,
  },
  {
    id: 'all',
    label: 'All three',
    patch: {
      phantomEnabled: true,
      phantomIntensity: 0.3,
      doubleCountEnabled: true,
      doubleCountIntensity: 0.08,
      digitManipEnabled: true,
      digitManipIntensity: 0.4,
    },
    matches: (d) => d.phantomEnabled && d.doubleCountEnabled && d.digitManipEnabled,
  },
];

function triggerDownload(filename: string, content: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const InspectorSidebar: React.FC<InspectorSidebarProps> = ({
  mode,
  onModeChange,
  demo,
  onDemoChange,
  selectedExample,
  onSelectExample,
  uploadedMonthlyName,
  uploadedLedgerName,
  onUploadMonthly,
  onUploadLedger,
  onClearLedger,
  onLoadMessySample,
}) => {
  const [cityOpen, setCityOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const handleFileInput = (
    e: React.ChangeEvent<HTMLInputElement>,
    cb: (name: string, text: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      cb(file.name, String(reader.result ?? ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <aside
      aria-label="Audit inspector controls"
      className="w-full lg:w-[288px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#E5E2DA] bg-[#F4F2EC]/80 px-5 py-6 space-y-6"
    >
      {/* Data Source Radio Switch */}
      <fieldset className="space-y-2.5">
        <legend className="text-xs font-semibold text-[#44403C]">
          Pick your data
        </legend>
        <div className="space-y-2">
          <label className="flex items-center gap-2.5 rounded-xl border border-[#DFDDD4] bg-[#FAF9F6] px-3.5 py-2.5 cursor-pointer transition-colors hover:border-[#111111] has-[:checked]:border-[#111111] has-[:checked]:bg-white has-[:checked]:shadow-xs">
            <input
              type="radio"
              name="audit_mode"
              value="demo"
              checked={mode === 'demo'}
              onChange={() => onModeChange('demo')}
              className="h-3.5 w-3.5 accent-[#111111]"
            />
            <span className="text-[13px] font-medium text-[#111111]">Demo town (play with fraud)</span>
          </label>
          <label className="flex items-center gap-2.5 rounded-xl border border-[#DFDDD4] bg-[#FAF9F6] px-3.5 py-2.5 cursor-pointer transition-colors hover:border-[#111111] has-[:checked]:border-[#111111] has-[:checked]:bg-white has-[:checked]:shadow-xs">
            <input
              type="radio"
              name="audit_mode"
              value="upload"
              checked={mode === 'upload'}
              onChange={() => onModeChange('upload')}
              className="h-3.5 w-3.5 accent-[#111111]"
            />
            <span className="text-[13px] font-medium text-[#111111]">Upload your own CSV</span>
          </label>
        </div>
      </fieldset>

      {mode === 'demo' ? (
        <div className="space-y-6">
          {/* Quick 1-Click Presets */}
          <div className="space-y-2.5 border-t border-[#E5E2DA] pt-5">
            <div className="text-xs font-semibold text-[#44403C]">
              Quick scenarios
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SCENARIO_PRESETS.map((sc) => {
                const active = sc.matches(demo);
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => onDemoChange(sc.patch)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#111111] bg-[#111111] text-[#FAF9F6] shadow-xs'
                        : 'border-[#DFDDD4] bg-white text-[#292524] hover:border-[#111111]'
                    }`}
                  >
                    {sc.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Independent Error Injectors */}
          <div className="space-y-4 border-t border-[#E5E2DA] pt-5">
            <div className="text-xs font-semibold text-[#44403C]">
              Cook the books yourself
            </div>

            {/* 1. Phantom Shipments */}
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-3.5 space-y-2 shadow-xs">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 text-[13px] font-medium text-[#111111]">
                  <input
                    type="checkbox"
                    checked={demo.phantomEnabled}
                    onChange={(e) => onDemoChange({ phantomEnabled: e.target.checked })}
                    className="h-3.5 w-3.5 accent-[#111111]"
                  />
                  Ghost trucks
                </span>
                <span className="font-mono text-xs tabular-nums text-[#57534E]">
                  +{Math.round(demo.phantomIntensity * 100)}%
                </span>
              </label>
              <input
                type="range"
                aria-label="Phantom shipments intensity"
                min={5}
                max={45}
                step={1}
                disabled={!demo.phantomEnabled}
                value={Math.round(demo.phantomIntensity * 100)}
                onChange={(e) => onDemoChange({ phantomIntensity: Number(e.target.value) / 100 })}
                className="w-full disabled:opacity-35"
              />
              <p className="text-[11px] text-[#78716C]">Imaginary outbound loads with zero trash coming in</p>
            </div>

            {/* 2. Double-Counted Loads */}
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-3.5 space-y-2 shadow-xs">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 text-[13px] font-medium text-[#111111]">
                  <input
                    type="checkbox"
                    checked={demo.doubleCountEnabled}
                    onChange={(e) => onDemoChange({ doubleCountEnabled: e.target.checked })}
                    className="h-3.5 w-3.5 accent-[#111111]"
                  />
                  Double counting
                </span>
                <span className="font-mono text-xs tabular-nums text-[#57534E]">
                  {Math.round(demo.doubleCountIntensity * 100)}%
                </span>
              </label>
              <input
                type="range"
                aria-label="Double-counted loads intensity"
                min={3}
                max={16}
                step={1}
                disabled={!demo.doubleCountEnabled}
                value={Math.round(demo.doubleCountIntensity * 100)}
                onChange={(e) =>
                  onDemoChange({ doubleCountIntensity: Number(e.target.value) / 100 })
                }
                className="w-full disabled:opacity-35"
              />
              <p className="text-[11px] text-[#78716C]">Counting the exact same truckload twice</p>
            </div>

            {/* 3. Digit Manipulation */}
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-3.5 space-y-2 shadow-xs">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 text-[13px] font-medium text-[#111111]">
                  <input
                    type="checkbox"
                    checked={demo.digitManipEnabled}
                    onChange={(e) => onDemoChange({ digitManipEnabled: e.target.checked })}
                    className="h-3.5 w-3.5 accent-[#111111]"
                  />
                  Faked digits
                </span>
                <span className="font-mono text-xs tabular-nums text-[#57534E]">
                  {Math.round(demo.digitManipIntensity * 100)}%
                </span>
              </label>
              <input
                type="range"
                aria-label="Digit manipulation intensity"
                min={20}
                max={60}
                step={2}
                disabled={!demo.digitManipEnabled}
                value={Math.round(demo.digitManipIntensity * 100)}
                onChange={(e) =>
                  onDemoChange({ digitManipIntensity: Number(e.target.value) / 100 })
                }
                className="w-full disabled:opacity-35"
              />
              <p className="text-[11px] text-[#78716C]">Suspiciously round numbers ending in 0 and 5</p>
            </div>
          </div>

          {/* City Settings Expander */}
          <div className="border-t border-[#E5E2DA] pt-3">
            <button
              type="button"
              onClick={() => setCityOpen((o) => !o)}
              aria-expanded={cityOpen}
              className="flex w-full items-center justify-between text-xs font-semibold text-[#44403C] py-1 hover:text-[#111111]"
            >
              <span>Town settings</span>
              {cityOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
            {cityOpen && (
              <div className="mt-3 space-y-3 rounded-xl border border-[#E5E2DA] bg-white p-3.5">
                <label className="block space-y-1">
                  <span className="text-xs text-[#57534E]">Random seed</span>
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    value={demo.seed}
                    onChange={(e) =>
                      onDemoChange({ seed: Math.max(1, Number(e.target.value) || 7) })
                    }
                    className="w-full rounded-lg border border-[#D6D3CB] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#111111] focus:border-[#111111] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs text-[#57534E]">
                    <span>Population</span>
                    <span className="font-mono tabular-nums text-[#111111]">
                      {demo.population.toLocaleString()}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={25000}
                    max={300000}
                    step={2000}
                    value={demo.population}
                    onChange={(e) => onDemoChange({ population: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4 border-t border-[#E5E2DA] pt-5">
          {/* Bundled Sample Selector */}
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#44403C]">
              Try a sample city
            </span>
            <select
              value={selectedExample}
              onChange={(e) => onSelectExample(e.target.value as BundledExampleKey)}
              className="w-full rounded-xl border border-[#D6D3CB] bg-white px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
            >
              <option value="inflated_city">inflated_city (Phantom +41%)</option>
              <option value="clean_city">clean_city (Honest baseline)</option>
              <option value="messy_city">messy_city (Mixed fraud + messy CSV)</option>
            </select>
          </label>

          {/* Monthly CSV Upload */}
          <div className="space-y-1.5 pt-2 border-t border-[#E5E2DA]">
            <div className="text-xs font-medium text-[#111111]">Monthly summary CSV (required)</div>
            <div className="flex flex-col gap-1.5">
              <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#A8A29E] bg-white px-3 py-2.5 text-xs font-medium text-[#292524] cursor-pointer hover:border-[#111111]">
                <Upload className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {uploadedMonthlyName ? uploadedMonthlyName : 'Choose monthly CSV'}
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={(e) => handleFileInput(e, onUploadMonthly)}
                />
              </label>
              {onLoadMessySample && (
                <button
                  type="button"
                  onClick={onLoadMessySample}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C5DFCF] bg-[#EEF6F1] px-3 py-2 text-xs font-medium text-[#1B5E3A] hover:border-[#1B5E3A] hover:bg-[#E2EFE7] transition-colors whitespace-nowrap"
                >
                  <TableProperties className="h-3.5 w-3.5 shrink-0" />
                  Try Messy Sample CSV
                </button>
              )}
            </div>
          </div>

          {/* Ledger CSV Upload */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#111111]">Scale ticket ledger (optional)</span>
              {uploadedLedgerName && (
                <button
                  type="button"
                  onClick={onClearLedger}
                  className="text-xs font-medium text-[#C8281F] hover:underline"
                >
                  Remove
                </button>
              )}
            </div>
            <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#A8A29E] bg-white px-3 py-2.5 text-xs font-medium text-[#292524] cursor-pointer hover:border-[#111111]">
              <Upload className="h-3.5 w-3.5" />
              <span className="truncate">
                {uploadedLedgerName ? uploadedLedgerName : 'Choose ledger CSV'}
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => handleFileInput(e, onUploadLedger)}
              />
            </label>
          </div>

          {/* Blank Templates */}
          <div className="space-y-2 pt-2 border-t border-[#E5E2DA]">
            <div className="text-xs font-semibold text-[#44403C]">
              Blank CSV templates
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => triggerDownload('monthly_template.csv', MONTHLY_CSV_TEMPLATE)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D6D3CB] bg-white px-2.5 py-2 text-xs font-medium text-[#111111] hover:border-[#111111] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Monthly
              </button>
              <button
                type="button"
                onClick={() => triggerDownload('ledger_template.csv', LEDGER_CSV_TEMPLATE)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D6D3CB] bg-white px-2.5 py-2 text-xs font-medium text-[#111111] hover:border-[#111111] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Ledger
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Skepticism / Prior Expander */}
      <div className="border-t border-[#E5E2DA] pt-3">
        <button
          type="button"
          onClick={() => setAdvancedOpen((o) => !o)}
          aria-expanded={advancedOpen}
          className="flex w-full items-center justify-between text-xs font-semibold text-[#44403C] py-1 hover:text-[#111111]"
        >
          <span>Nerd settings (skepticism)</span>
          {advancedOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </button>
        {advancedOpen && (
          <div className="mt-3 space-y-2 rounded-xl border border-[#E5E2DA] bg-white p-3.5">
            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-[#57534E]">
                <span>Expected shady cities</span>
                <span className="font-mono tabular-nums text-[#111111]">
                  {Math.round(demo.priorPrevalence * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Prior prevalence assumption"
                min={5}
                max={90}
                step={5}
                value={Math.round(demo.priorPrevalence * 100)}
                onChange={(e) =>
                  onDemoChange({ priorPrevalence: Number(e.target.value) / 100 })
                }
                className="w-full"
              />
            </label>
            <p className="text-[11px] text-[#78716C]">
              How common you think misreporting is before looking at any numbers.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
};
