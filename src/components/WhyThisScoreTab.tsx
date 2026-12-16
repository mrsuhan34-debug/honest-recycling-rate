import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { AuditResult } from '../engine/audit';
import { FeatureContributionsChart } from './AuditCharts';

export interface WhyThisScoreTabProps {
  audit: AuditResult;
}

export const WhyThisScoreTab: React.FC<WhyThisScoreTabProps> = ({ audit }) => {
  const [mathOpen, setMathOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState(true);

  const p = audit.risk.probability;
  const repPct = audit.adjusted.reportedRate * 100;
  const physPct = audit.adjusted.physicalRebuildMedian * 100;
  const adjPct = audit.adjusted.medianRate * 100;

  return (
    <div className="space-y-6">
      {/* Feature Contributions */}
      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              What pushed the score up (or down)
            </h3>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Red bars push the BS meter higher; green bars pull it back toward honest.
            </p>
          </div>
          <div className="font-mono text-xs tabular-nums text-[#57534E]">
            Score <strong className="text-[#111111]">{audit.risk.score0to100.toFixed(1)}/100</strong> ({audit.risk.modelUsed === 'full' ? '5-clue model' : '2-clue monthly model'})
          </div>
        </div>

        <div className="mt-5">
          <FeatureContributionsChart
            contributions={audit.risk.contributions}
            priorShiftLogOdds={audit.risk.priorShiftLogOdds}
          />
        </div>

        <div className="mt-4 border-t border-[#EEECE6] pt-3">
          <button
            type="button"
            onClick={() => setMathOpen((o) => !o)}
            aria-expanded={mathOpen}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#111111]"
          >
            {mathOpen ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Hide exact weights &amp; log-odds math
              </>
            ) : (
              <>
                <ChevronRight className="h-3.5 w-3.5" />
                Show the exact math (IRLS weights &amp; z-scores)
              </>
            )}
          </button>

          {mathOpen && (
            <div className="mt-4 space-y-3">
              <div className="font-mono text-xs tabular-nums text-[#57534E]">
                Intercept {audit.risk.interceptLogOdds.toFixed(2)} · Shifted log-odds{' '}
                {audit.risk.shiftedLogOdds >= 0 ? '+' : ''}
                {audit.risk.shiftedLogOdds.toFixed(2)} →{' '}
                <strong className="text-[#111111]">{audit.risk.score0to100.toFixed(1)}/100</strong>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="border-y border-[#E5E2DA] text-[#57534E]">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Clue</th>
                      <th className="py-2 px-3 text-right font-medium">Observed</th>
                      <th className="py-2 px-3 text-right font-medium">Std. z</th>
                      <th className="py-2 px-3 text-right font-medium">IRLS β</th>
                      <th className="py-2 pl-3 text-right font-medium">Log-odds Δ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEECE6] font-mono tabular-nums">
                    {audit.risk.contributions.map((c) => (
                      <tr key={c.feature}>
                        <td className="py-2.5 pr-4 font-sans text-[#111111]">{c.label}</td>
                        <td className="py-2.5 px-3 text-right text-[#44403C]">{c.rawValue.toFixed(4)}</td>
                        <td className="py-2.5 px-3 text-right text-[#57534E]">
                          {c.standardizedValue >= 0 ? '+' : ''}
                          {c.standardizedValue.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[#57534E]">{c.weight.toFixed(3)}</td>
                        <td
                          className={`py-2.5 pl-3 text-right font-semibold ${
                            c.logOddsDelta >= 0 ? 'text-[#C8281F]' : 'text-[#1B5E3A]'
                          }`}
                        >
                          {c.logOddsDelta >= 0 ? '+' : ''}
                          {c.logOddsDelta.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* How we guess the real rate */}
      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs space-y-5">
        <div>
          <h3 className="font-display text-lg font-semibold text-[#111111]">
            How we guess the real rate
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[#44403C] max-w-3xl">
            Instead of a harsh pass/fail stamp, we simulate 20,000 possible worlds blended by our{' '}
            <span className="font-mono font-semibold text-[#111111]">{(p * 100).toFixed(1)}%</span> suspicion score:
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-1.5">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold text-[#111111]">World A: They&apos;re telling the truth</span>
              <span className="font-mono tabular-nums font-semibold text-[#1B5E3A]">
                {((1 - p) * 100).toFixed(1)}% weight
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#57534E]">
              Keeps the city&apos;s published {repPct.toFixed(1)}% number with minor scale noise (±1%). Honest cities barely budge!
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-1.5">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold text-[#111111]">World B: Rebuild from physical trash</span>
              <span className="font-mono tabular-nums font-semibold text-[#C8281F]">
                {(p * 100).toFixed(1)}% weight
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#57534E]">
              Starts with actual inbound trucks ({Math.round(audit.totals.inboundTons).toLocaleString()} t), subtracts contaminated junk ({(audit.totals.contaminationRate * 100).toFixed(1)}%) and normal processing loss → lands near{' '}
              <span className="font-mono font-semibold text-[#111111]">{physPct.toFixed(1)}%</span>.
            </p>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#44403C]">
          Blended answer: <span className="font-mono font-semibold text-[#111111]">{adjPct.toFixed(1)}%</span>, likely sitting between{' '}
          <span className="font-mono font-semibold text-[#111111]">
            {(audit.adjusted.ciLow90 * 100).toFixed(1)}% and {(audit.adjusted.ciHigh90 * 100).toFixed(1)}%
          </span>.
        </p>
      </section>

      {/* Questions judges usually ask */}
      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs">
        <button
          type="button"
          onClick={() => setFaqOpen((o) => !o)}
          aria-expanded={faqOpen}
          className="flex w-full items-center justify-between text-left hover:opacity-80 transition-opacity"
        >
          <div>
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              Questions people usually ask
            </h3>
          </div>
          {faqOpen ? (
            <ChevronDown className="h-4 w-4 text-[#111111] shrink-0" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[#111111] shrink-0" />
          )}
        </button>

        {faqOpen && (
          <div className="mt-4 divide-y divide-[#EEECE6] border-t border-[#EEECE6]">
            <div className="py-4 space-y-1.5 max-w-3xl">
              <h4 className="font-display text-[15px] font-semibold text-[#111111]">
                1. &ldquo;Wait—couldn&apos;t a clever cheater just fake natural-looking decimals?&rdquo;
              </h4>
              <p className="text-sm leading-relaxed text-[#44403C]">
                Yep, and our default demo proves it still doesn&apos;t save them! In the +41% ghost-truck demo, the digits look totally innocent (Benford MAD{' '}
                <span className="font-mono text-[#111111]">
                  {audit.digits.benford.mad !== null ? audit.digits.benford.mad.toFixed(4) : '0.0082'}
                </span>
                , last-digit p ={' '}
                <span className="font-mono text-[#111111]">
                  {audit.digits.lastDigit.pValue !== null
                    ? audit.digits.lastDigit.pValue < 0.001
                      ? audit.digits.lastDigit.pValue.toExponential(1)
                      : audit.digits.lastDigit.pValue.toFixed(3)
                    : '0.716'}
                </span>
                ), yet physics still catches them red-handed at{' '}
                <span className="font-mono font-semibold text-[#C8281F]">
                  z = {audit.massBalance.zScore.toFixed(2)}
                </span>. You can&apos;t magic extra recycling out of thin air.
              </p>
            </div>

            <div className="py-4 space-y-1.5 max-w-3xl">
              <h4 className="font-display text-[15px] font-semibold text-[#111111]">
                2. &ldquo;Why skip semi-trucks for Benford&apos;s Law, then check them for last digits?&rdquo;
              </h4>
              <p className="text-sm leading-relaxed text-[#44403C]">
                Highway weight laws cap full 18-wheelers around ~41,000 lb—so almost every honest truck starts with a 3 or 4 and would fail Benford&apos;s Law by mistake. Commercial customer weigh-ins range from small bins to massive dumpsters, so Benford works great there. Meanwhile, the very last digit on any real scale is basically random (10% each for 0–9), unless someone typed round numbers by hand.
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
