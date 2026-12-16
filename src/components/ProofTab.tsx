import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { SYNTHETIC_DISCLAIMER } from '../engine/config';
import type { EvaluationReport } from '../engine/evaluation';
import { ReliabilityCurveChart } from './AuditCharts';

export interface ProofTabProps {
  evaluation: EvaluationReport;
}

export const ProofTab: React.FC<ProofTabProps> = ({ evaluation }) => {
  const sets = [evaluation.balanced, evaluation.lowPrevalence10, evaluation.stressNoisy];
  const [detailsOpen, setDetailsOpen] = useState(false);

  return (
    <div className="space-y-6">
      {/* Honesty Note */}
      <div className="rounded-2xl border border-[#EAD6AC] bg-[#FBF5E9] px-5 py-3.5 text-xs leading-relaxed text-[#451A03]">
        <strong className="font-semibold mr-1.5">Honesty check:</strong>
        {SYNTHETIC_DISCLAIMER}
      </div>

      {/* Held-Out Benchmark Table */}
      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              Tested on 2,000 fake cities it had never seen before
            </h3>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Trained on {evaluation.trainCityCount} simulated cities, then graded on 2,000 fresh ones—including noisy, messy ones.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#57534E]">
            600 + 900 + 500 cities
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="border-y border-[#E5E2DA] text-[#57534E]">
              <tr>
                <th className="py-2.5 pr-3 font-medium">Test set</th>
                <th className="py-2.5 px-2 text-right font-medium">n</th>
                <th className="py-2.5 px-2 text-right font-medium">Prec.</th>
                <th className="py-2.5 px-2 text-right font-medium">Recall</th>
                <th className="py-2.5 px-2 text-right font-medium">F1</th>
                <th className="py-2.5 px-2 text-right font-medium">AUROC</th>
                <th className="py-2.5 px-2 text-right font-medium">FPR</th>
                <th className="py-2.5 px-2 text-right font-medium">Brier</th>
                <th className="py-2.5 px-2 text-right font-medium">ECE</th>
                <th className="py-2.5 px-2 text-right font-medium">90% CI</th>
                <th className="py-2.5 pl-3 text-right font-medium">Error before → after</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEECE6] font-mono tabular-nums">
              {sets.map((s) => (
                <tr key={s.name} className="hover:bg-[#FAF9F6]">
                  <td className="py-3 pr-3 font-sans font-medium text-[#111111] whitespace-nowrap">
                    {s.name.replace('Held-out ', '')}
                  </td>
                  <td className="py-3 px-2 text-right text-[#57534E]">{s.nCities}</td>
                  <td className="py-3 px-2 text-right font-semibold text-[#111111]">
                    {s.precision.toFixed(3)}
                  </td>
                  <td className="py-3 px-2 text-right font-semibold text-[#111111]">
                    {s.recall.toFixed(3)}
                  </td>
                  <td className="py-3 px-2 text-right text-[#44403C]">{s.f1.toFixed(3)}</td>
                  <td className="py-3 px-2 text-right font-semibold text-[#1B5E3A]">
                    {s.auroc.toFixed(4)}
                  </td>
                  <td className="py-3 px-2 text-right text-[#44403C]">{s.fpr.toFixed(4)}</td>
                  <td className="py-3 px-2 text-right text-[#44403C]">{s.brierScore.toFixed(4)}</td>
                  <td className="py-3 px-2 text-right text-[#44403C]">{s.ece.toFixed(4)}</td>
                  <td className="py-3 px-2 text-right text-[#111111]">
                    {(s.coverage90 * 100).toFixed(1)}%
                  </td>
                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                    <span className="text-[#C8281F]">{s.maeReportedPts.toFixed(2)} pts</span>
                    <span className="mx-1 text-[#A8A29E]">→</span>
                    <span className="font-semibold text-[#1B5E3A]">
                      {s.maeAdjustedPts.toFixed(2)} pts
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 border-t border-[#EEECE6] pt-3">
          <button
            type="button"
            onClick={() => setDetailsOpen((o) => !o)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#57534E] hover:text-[#111111]"
          >
            {detailsOpen ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Hide metric glossary
              </>
            ) : (
              <>
                <ChevronRight className="h-3.5 w-3.5" />
                What do AUROC, Brier, and ECE mean?
              </>
            )}
          </button>
          {detailsOpen && (
            <p className="mt-2 text-xs text-[#57534E] leading-relaxed">
              AUROC (closer to 1.0 = better) measures how cleanly we separate honest vs. inflated cities. Brier &amp; ECE (closer to 0.0 = better) measure whether a &ldquo;70% risk&rdquo; city really is shady ~70% of the time. 90% CI shows how often the hidden real recycling rate falls inside our interval.
            </p>
          )}
        </div>
      </section>

      {/* Reliability Curve + Catch Rate by Trick Type */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              How closely the risk score matches reality
            </h3>
            <span className="font-mono text-xs tabular-nums text-[#57534E] shrink-0">
              Brier {evaluation.balanced.brierScore.toFixed(4)}
            </span>
          </div>
          <div className="mt-4">
            <ReliabilityCurveChart bins={evaluation.balanced.reliabilityBins} />
          </div>
        </section>

        <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs flex flex-col justify-between space-y-6">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              Catch rate by trick type
            </h3>
            <p className="mt-1 text-xs text-[#57534E]">
              How often we catch each trick when mixed together vs. when used all by itself.
            </p>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="border-y border-[#E5E2DA] text-[#57534E]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Trick</th>
                    <th className="py-2 px-2 text-right font-medium">Mixed</th>
                    <th className="py-2 px-2 text-right font-medium">Solo</th>
                    <th className="py-2 pl-2 text-right font-medium">1.6× noise solo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEECE6] font-mono tabular-nums">
                  {evaluation.balanced.perFraudRecall.map((row, idx) => {
                    const stressRow = evaluation.stressNoisy.perFraudRecall[idx];
                    return (
                      <tr key={row.type}>
                        <td className="py-3 pr-3 font-sans font-medium text-[#111111]">
                          {row.label}
                        </td>
                        <td className="py-3 px-2 text-right text-[#44403C]">
                          {(row.anyMixRecall * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 px-2 text-right font-semibold text-[#1B5E3A]">
                          {(row.isolatedRecall * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 pl-2 text-right text-[#44403C]">
                          {(stressRow.isolatedRecall * 100).toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4">
            <div className="text-xs font-medium text-[#57534E]">
              Cutting the estimation error by{' '}
              {(
                (1 - evaluation.balanced.maeAdjustedPts / evaluation.balanced.maeReportedPts) *
                100
              ).toFixed(0)}
              %
            </div>
            <div className="mt-1.5 flex items-baseline gap-3 font-mono tabular-nums">
              <span className="text-xl font-semibold text-[#C8281F] line-through decoration-[#C8281F]/60">
                {evaluation.balanced.maeReportedPts.toFixed(2)} pts off
              </span>
              <span className="text-[#57534E]">→</span>
              <span className="text-2xl font-bold text-[#1B5E3A]">
                {evaluation.balanced.maeAdjustedPts.toFixed(2)} pts off
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
