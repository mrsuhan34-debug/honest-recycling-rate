import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Leaf } from 'lucide-react';
import { formatUsdCompact, type ClimateBudgetImpact } from '../lib/impact';

export interface ImpactTranslatorStripProps {
  impact: ClimateBudgetImpact;
  creditUsdPerTon: number;
  onChangeCreditUsdPerTon: (next: number) => void;
}

export const ImpactTranslatorStrip: React.FC<ImpactTranslatorStripProps> = ({
  impact,
  creditUsdPerTon,
  onChangeCreditUsdPerTon,
}) => {
  const [open, setOpen] = useState(false);

  const hasExposure = impact.isMaterialExposure;

  return (
    <div
      data-testid="impact-translator-strip"
      className="border-t border-[#EEECE6] pt-4 space-y-3 print-hide"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[#292524]">
          <Leaf className="h-3.5 w-3.5 text-[#1B5E3A] shrink-0" />
          <span className="font-semibold text-[#111111]">
            Climate &amp; budget stake
          </span>
          {hasExposure ? (
            <span className="font-mono tabular-nums text-[#44403C]">
              ~<strong className="text-[#111111]">{impact.estimatedCo2eMetricTons.toLocaleString()}</strong> tCO₂e overstated
              <span className="text-[#78716C]"> (~{impact.passengerCarsPerYear.toLocaleString()} cars/yr)</span>
              {' · '}
              <strong className="text-[#A65E00]">{formatUsdCompact(impact.estimatedBudgetExposureUsd)}</strong>{' '}
              at ${creditUsdPerTon}/t
            </span>
          ) : (
            <span className="font-mono text-[#1B5E3A]">
              No material overstated CO₂e or credit exposure flagged
            </span>
          )}
          <span className="text-[11px] text-[#78716C]">(illustrative)</span>
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#57534E] hover:text-[#111111] shrink-0"
        >
          {open ? (
            <>
              Hide assumptions
              <ChevronDown className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              Adjust assumptions
              <ChevronRight className="h-3.5 w-3.5" />
            </>
          )}
        </button>
      </div>

      {open && (
        <div className="rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] p-4 space-y-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label htmlFor="diversion-credit-slider" className="space-y-0.5">
              <div className="font-semibold text-[#111111]">
                Diversion credit / tipping-fee benchmark:{' '}
                <span className="font-mono tabular-nums text-[#1B5E3A]">
                  ${creditUsdPerTon} / short ton
                </span>
              </div>
              <div className="text-[11px] text-[#57534E]">
                Adjust to match your city&apos;s grant, tipping fee, or recycling rebate rate.
              </div>
            </label>
            <input
              id="diversion-credit-slider"
              type="range"
              min={0}
              max={300}
              step={5}
              value={creditUsdPerTon}
              onChange={(e) => onChangeCreditUsdPerTon(Number(e.target.value))}
              className="w-full sm:w-52 shrink-0"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-[#44403C] border-t border-[#E5E2DA] pt-2.5">
            <span>
              Blended factor:{' '}
              <strong className="text-[#111111]">
                {impact.blendedCo2ePerShortTon.toFixed(2)} tCO₂e/t
              </strong>{' '}
              ({impact.usedLedgerMaterialMix ? 'weighted from ledger shipments' : 'default municipal blend'})
            </span>
            <span>
              Phantom tons:{' '}
              <strong className="text-[#111111]">
                {Math.round(impact.unexplainedTons).toLocaleString()} t
              </strong>
            </span>
            <span>
              Flagged duplicate tons:{' '}
              <strong className="text-[#111111]">
                {impact.duplicateTons.toFixed(1)} t
              </strong>
            </span>
          </div>

          {impact.materialShares.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 pt-1">
              {impact.materialShares.slice(0, 6).map((m) => (
                <div
                  key={m.material}
                  className="rounded-lg border border-[#E5E2DA] bg-white px-2.5 py-1.5 font-mono text-[10px] text-[#44403C]"
                >
                  <div className="font-sans font-medium text-[#111111] truncate">{m.material}</div>
                  <div className="tabular-nums">
                    {m.sharePct.toFixed(1)}% · {m.factorCo2ePerTon.toFixed(2)} tCO₂e/t
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-[#57534E]">
            {impact.disclosure}
          </p>
        </div>
      )}
    </div>
  );
};
