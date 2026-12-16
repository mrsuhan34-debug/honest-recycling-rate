import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { AuditResult } from '../engine/audit';
import {
  DigitDistributionChart,
  MassBalanceMonthlyChart,
  PosteriorHistogramChart,
  ReportedVsAdjustedChart,
  ShippedDuplicatesChart,
} from './AuditCharts';

export interface EvidenceTabProps {
  audit: AuditResult;
  trueRate?: number | null;
}

function statusColorClass(status: string): string {
  if (status === 'Fail') return 'text-[#C8281F] font-semibold';
  if (status === 'Elevated') return 'text-[#A65E00] font-semibold';
  if (status === 'Pass') return 'text-[#1B5E3A] font-semibold';
  return 'text-[#57534E]';
}

function friendlyStatusLabel(status: string): string {
  if (status === 'Fail') return 'Busted';
  if (status === 'Elevated') return 'Fishy';
  if (status === 'Pass') return 'Clean';
  return status;
}

export const EvidenceTab: React.FC<EvidenceTabProps> = ({ audit, trueRate }) => {
  const [dupTableOpen, setDupTableOpen] = useState(audit.duplicates.suspectLoads > 0);
  const [nerdPhysicsOpen, setNerdPhysicsOpen] = useState(false);
  const [nerdDigitsOpen, setNerdDigitsOpen] = useState(false);

  return (
    <div className="space-y-6">
      {/* Row 1: Rate Comparison + Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs">
          <h3 className="font-display text-lg font-semibold text-[#111111]">
            What they claimed vs. What&apos;s actually possible
          </h3>
          <p className="mt-1 text-xs text-[#57534E]">
            Side-by-side check with our 90% honest range
            {trueRate !== null && trueRate !== undefined ? ' and the hidden real rate' : ''}.
          </p>
          <div className="mt-4">
            <ReportedVsAdjustedChart adjusted={audit.adjusted} trueRate={trueRate} />
          </div>
        </section>

        <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs">
          <h3 className="font-display text-lg font-semibold text-[#111111]">
            Where the real recycling rate likely sits
          </h3>
          <p className="mt-1 text-xs text-[#57534E]">
            20,000 simulated worlds. Shaded green = 90% likely range; dashed red = what the city claimed.
          </p>
          <div className="mt-4">
            <PosteriorHistogramChart adjusted={audit.adjusted} trueRate={trueRate} />
          </div>
        </section>
      </div>

      {/* Row 2: 4-Part Scorecard */}
      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              The 4-part lie-detector scorecard
            </h3>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Every test runs on its own—so faking one metric won&apos;t hide another.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead className="border-y border-[#E5E2DA] text-xs text-[#57534E]">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Check</th>
                <th className="py-2.5 px-3 text-right font-medium">Reading</th>
                <th className="py-2.5 px-3 text-right font-medium">Detail</th>
                <th className="py-2.5 px-3 font-medium">Verdict</th>
                <th className="py-2.5 pl-4 font-medium">What we found</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEECE6]">
              <tr>
                <td className="py-3 pr-4 font-medium text-[#111111] whitespace-nowrap">
                  1. Does the weight add up?
                </td>
                <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#111111] whitespace-nowrap">
                  z = {audit.massBalance.zScore.toFixed(2)}
                </td>
                <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#57534E] whitespace-nowrap">
                  p ={' '}
                  {audit.massBalance.pValue < 0.0001
                    ? audit.massBalance.pValue.toExponential(1)
                    : audit.massBalance.pValue.toFixed(4)}
                </td>
                <td className={`py-3 px-3 text-xs whitespace-nowrap ${statusColorClass(audit.massBalance.status)}`}>
                  {friendlyStatusLabel(audit.massBalance.status)}
                </td>
                <td className="py-3 pl-4 text-xs text-[#44403C]">{audit.massBalance.explanation}</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium text-[#111111] whitespace-nowrap">
                  2. Clone truckload scan
                </td>
                <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#111111] whitespace-nowrap">
                  {audit.duplicates.available
                    ? `${audit.duplicates.suspectLoads} loads (${(audit.duplicates.tonnageFraction * 100).toFixed(2)}%)`
                    : '—'}
                </td>
                <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#57534E] whitespace-nowrap">
                  {audit.duplicates.available
                    ? `${audit.duplicates.suspectTons.toFixed(1)} t`
                    : 'No ledger'}
                </td>
                <td className={`py-3 px-3 text-xs whitespace-nowrap ${statusColorClass(audit.duplicates.status)}`}>
                  {friendlyStatusLabel(audit.duplicates.status)}
                </td>
                <td className="py-3 pl-4 text-xs text-[#44403C]">{audit.duplicates.explanation}</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium text-[#111111] whitespace-nowrap">
                  3a. Benford first-digit test
                </td>
                <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#111111] whitespace-nowrap">
                  {audit.digits.benford.enoughData && audit.digits.benford.mad !== null
                    ? `MAD ${audit.digits.benford.mad.toFixed(4)}`
                    : 'N/A'}
                </td>
                <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#57534E] whitespace-nowrap">
                  {audit.digits.benford.conformityBand}
                </td>
                <td className={`py-3 px-3 text-xs whitespace-nowrap ${statusColorClass(audit.digits.benford.status)}`}>
                  {friendlyStatusLabel(audit.digits.benford.status)}
                </td>
                <td className="py-3 pl-4 text-xs text-[#44403C]">{audit.digits.benford.explanation}</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium text-[#111111] whitespace-nowrap">
                  3b. Round-number detector
                </td>
                <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#111111] whitespace-nowrap">
                  {audit.digits.lastDigit.enoughData && audit.digits.lastDigit.chiSquare !== null
                    ? `χ² = ${audit.digits.lastDigit.chiSquare.toFixed(1)}`
                    : 'N/A'}
                </td>
                <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#57534E] whitespace-nowrap">
                  {audit.digits.lastDigit.enoughData && audit.digits.lastDigit.pValue !== null
                    ? `p = ${
                        audit.digits.lastDigit.pValue < 0.0001
                          ? audit.digits.lastDigit.pValue.toExponential(1)
                          : audit.digits.lastDigit.pValue.toFixed(3)
                      }`
                    : 'n < 100'}
                </td>
                <td className={`py-3 px-3 text-xs whitespace-nowrap ${statusColorClass(audit.digits.lastDigit.status)}`}>
                  {friendlyStatusLabel(audit.digits.lastDigit.status)}
                </td>
                <td className="py-3 pl-4 text-xs text-[#44403C]">{audit.digits.lastDigit.explanation}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Row 3: Physics Check + Monthly Truckloads */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-4">
              <h3 className="font-display text-lg font-semibold text-[#111111]">
                Did more leave the building than came in?
              </h3>
              <span className="font-mono text-xs tabular-nums text-[#57534E] shrink-0">
                {audit.massBalance.violationMonths}/{audit.massBalance.totalMonths} flagged mos
              </span>
            </div>
            <p className="mt-1 text-xs text-[#57534E]">
              Shaded band = normal moisture loss (−7.8% to +2.3%). Bars above +3% mean extra tons showed up from nowhere.
            </p>
            <div className="mt-4">
              <MassBalanceMonthlyChart rows={audit.massBalance.evidenceRows} />
            </div>
          </div>

          <div className="mt-4 border-t border-[#EEECE6] pt-3">
            <button
              type="button"
              onClick={() => setNerdPhysicsOpen((o) => !o)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#57534E] hover:text-[#111111]"
            >
              {nerdPhysicsOpen ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  Hide physics formula
                </>
              ) : (
                <>
                  <ChevronRight className="h-3.5 w-3.5" />
                  Nerd details: how we calculate r_t
                </>
              )}
            </button>
            {nerdPhysicsOpen && (
              <p className="mt-2 text-xs text-[#57534E] font-mono leading-relaxed">
                r_t = (shipped_t + residue_t − inbound_t) / inbound_t. Compared against a physical null distribution (mean −2.75%, monthly SD 2.5%, facility SD 1.1%).
              </p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs">
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              Monthly truckloads (suspected clones in amber)
            </h3>
            <span className="font-mono text-xs tabular-nums text-[#57534E] shrink-0">
              {audit.duplicates.available
                ? `${audit.duplicates.suspectTons.toFixed(1)} t flagged`
                : 'No ledger'}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#57534E]">
            Dark bars = unique shipments; amber caps = loads counted twice on the same day.
          </p>
          <div className="mt-4">
            <ShippedDuplicatesChart
              rows={audit.massBalance.evidenceRows}
              suspectTonsByMonth={audit.duplicates.suspectTonsByMonth}
            />
          </div>
        </section>
      </div>

      {/* Row 4: Digit Forensics Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-display text-lg font-semibold text-[#111111]">
                Do the first digits look natural? (Benford&apos;s Law)
              </h3>
              <span className="font-mono text-xs tabular-nums text-[#57534E] shrink-0">
                n = {audit.digits.benford.sampleSize.toLocaleString()}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#57534E]">
              Real commercial accounts naturally start with 1s (~30%) far more often than 9s (~4.6%).
            </p>
            {audit.digits.benford.enoughData ? (
              <div className="mt-4">
                <DigitDistributionChart bins={audit.digits.benford.bins} mode="benford" />
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-5 text-center text-xs text-[#57534E]">
                Needs at least 100 commercial account tickets (we found {audit.digits.benford.sampleSize}).
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-[#EEECE6] pt-3">
            <button
              type="button"
              onClick={() => setNerdDigitsOpen((o) => !o)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#57534E] hover:text-[#111111]"
            >
              {nerdDigitsOpen ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  Hide Benford caveat
                </>
              ) : (
                <>
                  <ChevronRight className="h-3.5 w-3.5" />
                  Why we skip semi-trucks here
                </>
              )}
            </button>
            {nerdDigitsOpen && (
              <p className="mt-2 text-xs text-[#57534E] leading-relaxed">
                Highway axle laws cap full trailers near ~41,000 lb, so almost every honest truck starts with a 3 or 4 and would falsely fail Benford&apos;s Law. Commercial accounts span hundreds to hundreds of thousands of pounds, so Benford works cleanly there.
              </p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              Are the last digits weirdly round?
            </h3>
            <span className="font-mono text-xs tabular-nums text-[#57534E] shrink-0">
              0 &amp; 5 share: {(audit.digits.lastDigit.zeroFiveShare * 100).toFixed(1)}%
            </span>
          </div>
          <p className="mt-1 text-xs text-[#57534E]">
            Real truck scales land evenly on 0–9 (~10% each). Humans making up numbers love 0s and 5s.
          </p>
          {audit.digits.lastDigit.enoughData ? (
            <div className="mt-4">
              <DigitDistributionChart
                bins={audit.digits.lastDigit.bins}
                mode="last_digit"
                highlightZeroFive={audit.digits.lastDigit.status !== 'Pass'}
              />
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-5 text-center text-xs text-[#57534E]">
              Needs at least 100 weigh-in tickets (we found {audit.digits.lastDigit.sampleSize}).
            </div>
          )}
        </section>
      </div>

      {/* Row 5: Suspected Duplicate Tickets */}
      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs">
        <button
          type="button"
          onClick={() => setDupTableOpen((o) => !o)}
          aria-expanded={dupTableOpen}
          className="flex w-full items-center justify-between text-left hover:opacity-80 transition-opacity"
        >
          <div>
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              Suspected duplicate tickets ({audit.duplicates.suspectLoads})
            </h3>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Same buyer, same material, same day, nearly identical weight.
            </p>
          </div>
          {dupTableOpen ? (
            <ChevronDown className="h-4 w-4 text-[#111111] shrink-0" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[#111111] shrink-0" />
          )}
        </button>

        {dupTableOpen && (
          <div className="mt-4">
            {audit.duplicates.evidenceRows.length === 0 ? (
              <div className="border-t border-[#EEECE6] pt-4 text-xs text-[#57534E]">
                {audit.duplicates.available
                  ? 'No suspicious duplicate ticket pairs spotted here.'
                  : 'Upload a shipment ledger CSV to inspect ticket-by-ticket duplicates.'}
              </div>
            ) : (
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-white border-y border-[#E5E2DA] text-[#57534E]">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 px-3 font-medium">Buyer</th>
                      <th className="py-2 px-3 font-medium">Material</th>
                      <th className="py-2 px-3 font-medium">Ticket A / B</th>
                      <th className="py-2 px-3 text-right font-medium">Weights (lb)</th>
                      <th className="py-2 px-3 text-right font-medium">Diff</th>
                      <th className="py-2 pl-3 font-medium">Match</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEECE6] font-mono tabular-nums">
                    {audit.duplicates.evidenceRows.slice(0, 80).map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#FAF9F6]">
                        <td className="py-2 pr-3 whitespace-nowrap">{row.shipDate}</td>
                        <td className="py-2 px-3 font-sans text-[#111111]">{row.buyer}</td>
                        <td className="py-2 px-3 font-sans text-[#44403C]">{row.material}</td>
                        <td className="py-2 px-3 whitespace-nowrap text-[#44403C]">
                          {row.ticketA} / {row.ticketB}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          {row.weightA_lb.toLocaleString()} / {row.weightB_lb.toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          {(row.diffPct * 100).toFixed(3)}%
                        </td>
                        <td className="py-2 pl-3 font-sans text-[#A65E00] font-medium whitespace-nowrap">
                          {row.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
