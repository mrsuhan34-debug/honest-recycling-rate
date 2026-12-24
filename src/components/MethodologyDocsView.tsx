import React from 'react';
import { SYNTHETIC_DISCLAIMER } from '../engine/config';
import type { EvaluationReport } from '../engine/evaluation';

export interface MethodologyDocsViewProps {
  evaluation: EvaluationReport;
}

export const MethodologyDocsView: React.FC<MethodologyDocsViewProps> = ({ evaluation }) => {
  return (
    <article className="mx-auto max-w-3xl px-5 py-10 space-y-7">
      <header className="space-y-3">
        <div className="text-xs font-medium text-[#57534E]">
          Arbiter Hacks V1 · Rethinking Waste Track
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          How It Works &amp; Live Demo Cheat-Sheet
        </h1>
        <p className="text-[15px] leading-relaxed text-[#44403C]">
          Cities publish headline recycling rates every year, yet almost nobody checks the math. Ghost trucks, double-counted scale tickets, and made-up round numbers distort waste policy—so we built a statistical lie detector for municipal recycling reports.
        </p>
      </header>

      <div className="rounded-2xl border border-[#EAD6AC] bg-[#FBF5E9] px-5 py-3.5 text-xs leading-relaxed text-[#451A03]">
        <strong className="font-semibold mr-1.5">Honesty check:</strong>
        {SYNTHETIC_DISCLAIMER}
      </div>

      {/* What's New in ForgeHacks Edition */}
      <section
        aria-label="What's New in ForgeHacks Edition"
        className="rounded-2xl border border-[#C5DFCF] bg-[#EEF6F1]/70 p-6 shadow-xs space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-[#111111]">
            What&apos;s New in ForgeHacks Edition
          </h2>
          <span className="font-mono text-xs font-semibold text-[#1B5E3A]">
            AI for Social Good Track
          </span>
        </div>
        <p className="text-sm leading-relaxed text-[#292524]">
          Grounded AI workflows and civic export tools built directly on top of the unchanged forensic engine—helping city auditors, journalists, and residents turn anomalies into clear public action:
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="rounded-xl border border-[#C5DFCF] bg-white p-4 space-y-1">
            <h3 className="text-sm font-semibold text-[#111111]">1. Multi-Audience Draft Action Switcher</h3>
            <p className="text-xs leading-relaxed text-[#44403C]">
              One-click switcher inside the AI Audit Memo card drafting a <strong>Council Brief</strong>, <strong>FOIA / Public Records Request</strong>, or <strong>Vendor Audit Notice</strong> citing exact worst months, buyers, and ticket IDs—with server-side Gemini support and deterministic offline fallback.
            </p>
          </div>
          <div className="rounded-xl border border-[#C5DFCF] bg-white p-4 space-y-1">
            <h3 className="text-sm font-semibold text-[#111111]">2. Climate &amp; Public-Budget Impact</h3>
            <p className="text-xs leading-relaxed text-[#44403C]">
              Translates unexplained tonnage into illustrative overstated CO₂e avoided (weighted EPA WARM–style factors) and taxpayer diversion-credit exposure, with an adjustable $/ton slider tucked inside a compact collapsible strip.
            </p>
          </div>
          <div className="rounded-xl border border-[#C5DFCF] bg-white p-4 space-y-1">
            <h3 className="text-sm font-semibold text-[#111111]">3. &ldquo;Ask the Ledger&rdquo; Copilot</h3>
            <p className="text-xs leading-relaxed text-[#44403C]">
              Compact interactive Q&amp;A citing exact live figures, months, buyers, and scale-ticket IDs across the current ledger. Truthfully labels Gemini vs. grounded local answers.
            </p>
          </div>
          <div className="rounded-xl border border-[#C5DFCF] bg-white p-4 space-y-1">
            <h3 className="text-sm font-semibold text-[#111111]">4. Evidence CSV &amp; 1-Page Print / PDF</h3>
            <p className="text-xs leading-relaxed text-[#44403C]">
              Export a formula-safe <strong>Flagged Evidence CSV</strong> containing violation months and suspect duplicate pairs, or hit <strong>Print / PDF</strong> for a clean 1-page council-ready handout with zero sidebar clutter.
            </p>
          </div>
          <div className="md:col-span-2 rounded-xl border border-[#C5DFCF] bg-white p-4 space-y-1">
            <h3 className="text-sm font-semibold text-[#111111]">5. Smart CSV Column Mapper</h3>
            <p className="text-xs leading-relaxed text-[#44403C]">
              When uploading a messy municipal CSV with unrecognized headers (like <span className="font-mono text-[11px]">Gross Tip Floor (lbs)</span> or <span className="font-mono text-[11px]">Outbound Bales_ShortTons</span>), a compact confirm-before-audit bar proposes exact column mappings and unit conversions (<span className="font-mono text-[11px]">lbs</span>, <span className="font-mono text-[11px]">MT</span>, <span className="font-mono text-[11px]">kg</span> → short tons). Uses instant local alias matching first with an optional server-side Gemini check, truthful source labeling, and a one-click <strong>Try Messy Sample CSV</strong> button beside Upload CSV.
            </p>
          </div>
        </div>
      </section>

      {/* Three-Layer Detective Engine */}
      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#111111]">
          The 3 tricks we catch
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-1.5">
            <h3 className="text-sm font-semibold text-[#111111]">
              1. Conservation of mass
            </h3>
            <p className="text-xs leading-relaxed text-[#44403C]">
              Checks whether more recycled bales and trash residue left the plant than ever rolled through the front gate. You can&apos;t conjure recycling out of thin air.
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-1.5">
            <h3 className="text-sm font-semibold text-[#111111]">
              2. Clone truckloads
            </h3>
            <p className="text-xs leading-relaxed text-[#44403C]">
              Spots repeated ticket numbers and same-buyer, same-material, same-day loads within ±0.1% weight—catching copy-pasted and slightly tweaked clones.
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-1.5">
            <h3 className="text-sm font-semibold text-[#111111]">
              3. Digit forensics
            </h3>
            <p className="text-xs leading-relaxed text-[#44403C]">
              Runs Benford&apos;s Law strictly on commercial accounts (never semi-trucks!) and checks if the last digits pile suspiciously onto 0 and 5.
            </p>
          </div>
        </div>
        <p className="text-sm leading-relaxed text-[#44403C]">
          Those clues feed a <strong className="font-semibold text-[#111111]">from-scratch ridge logistic model (IRLS)</strong>, producing a calibrated risk score that blends the city&apos;s claimed rate with a physical rebuild across 20,000 simulated draws.
        </p>
      </section>

      {/* Measured Benchmarks */}
      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#111111]">
          Benchmark scorecard (2,000 fake cities)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="border-y border-[#E5E2DA] text-[#57534E]">
              <tr>
                <th className="py-2 pr-3 font-medium">Test set</th>
                <th className="py-2 px-2 text-right font-medium">Prec.</th>
                <th className="py-2 px-2 text-right font-medium">Recall</th>
                <th className="py-2 px-2 text-right font-medium">AUROC</th>
                <th className="py-2 px-2 text-right font-medium">Brier / ECE</th>
                <th className="py-2 pl-3 text-right font-medium">Error before → after</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEECE6] font-mono tabular-nums">
              {[evaluation.balanced, evaluation.lowPrevalence10, evaluation.stressNoisy].map((s) => (
                <tr key={s.name}>
                  <td className="py-2.5 pr-3 font-sans font-medium text-[#111111]">{s.name}</td>
                  <td className="py-2.5 px-2 text-right">{s.precision.toFixed(3)}</td>
                  <td className="py-2.5 px-2 text-right">{s.recall.toFixed(3)}</td>
                  <td className="py-2.5 px-2 text-right text-[#1B5E3A] font-semibold">
                    {s.auroc.toFixed(4)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {s.brierScore.toFixed(4)} / {s.ece.toFixed(4)}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    {s.maeReportedPts.toFixed(2)} → {s.maeAdjustedPts.toFixed(2)} pts
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Timed 2:30 Live Demo Script */}
      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#111111]">
          Timed 2:30 hackathon demo script
        </h2>
        <ol className="divide-y divide-[#EEECE6] text-sm text-[#44403C]">
          <li className="py-4">
            <div className="font-mono text-xs font-semibold text-[#111111]">0:00 – 0:25 · The hook</div>
            <p className="mt-1">
              &ldquo;Because 100 tons of trash can&apos;t magically turn into 120 tons of recycling. Cities publish recycling rates every year, yet almost nobody audits them. We built The Honest Recycling Rate—a statistical lie detector for recycling reports.&rdquo;
            </p>
          </li>
          <li className="py-4">
            <div className="font-mono text-xs font-semibold text-[#111111]">0:25 – 0:50 · Start with an honest city</div>
            <p className="mt-1">
              Click <strong className="font-medium text-[#111111]">Honest</strong> in Quick scenarios. The badge flips to &ldquo;Looks legit! Nothing fishy here&rdquo; and our estimate matches the reported 43.3%—proving we don&apos;t falsely accuse clean cities.
            </p>
          </li>
          <li className="py-4">
            <div className="font-mono text-xs font-semibold text-[#111111]">0:50 – 1:25 · The mic-drop moment &amp; 3D plant</div>
            <p className="mt-1">
              Click <strong className="font-medium text-[#111111]">Phantom +41%</strong>. Reported shoots to 61.1%, while our detector rebuilds 43.0% ± 1.8—nailing the hidden 43.3% truth right inside our 90% range. Click <strong className="font-medium text-[#111111]">3D Facility Model</strong> to watch red ghost trailers leaving the dock without ever crossing the inbound scale.
            </p>
          </li>
          <li className="py-4">
            <div className="font-mono text-xs font-semibold text-[#111111]">1:25 – 2:00 · Evidence &amp; judge Q&amp;A</div>
            <p className="mt-1">
              Hover the monthly bars in The Evidence, then open <strong className="font-medium text-[#111111]">Why This Score?</strong> to show why clean digits alone can&apos;t beat physics (Benford MAD 0.0082 and last-digit p = 0.716 still get busted at z ≈ 23.8).
            </p>
          </li>
          <li className="py-4">
            <div className="font-mono text-xs font-semibold text-[#111111]">2:00 – 2:30 · Proof &amp; honesty</div>
            <p className="mt-1">
              Open <strong className="font-medium text-[#111111]">Proof It Works</strong>, note clearly that synthetic tests are a best-case upper bound, show average error dropping from {evaluation.balanced.maeReportedPts.toFixed(2)} to {evaluation.balanced.maeAdjustedPts.toFixed(2)} pts across 600 unseen cities, and wrap up with real CSV upload readiness.
            </p>
          </li>
        </ol>
      </section>

      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs space-y-2 text-sm text-[#44403C]">
        <h2 className="font-display text-lg font-semibold text-[#111111]">
          Limitations &amp; next steps
        </h2>
        <p>
          All accuracy numbers come from synthetic cities. Deploying this for a real city hall means calibrating moisture shrink and bale carryover against historical MRF scale tickets and splitting single-stream vs. dual-stream plants.
        </p>
      </section>
    </article>
  );
};
