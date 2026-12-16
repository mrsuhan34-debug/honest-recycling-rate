/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight, ChevronDown, ChevronRight, Download, SlidersHorizontal } from 'lucide-react';
import pretrainedArtifacts from './engine/pretrainedArtifacts.json';
import { runAudit, type AuditResult } from './engine/audit';
import { DEMO_DEFAULTS, SYNTHETIC_DISCLAIMER, type RiskBand } from './engine/config';
import type { EvaluationReport } from './engine/evaluation';
import {
  getBundledExampleCsvs,
  makeDemoCity,
  type BundledExampleKey,
  type GroundTruth,
} from './engine/generator';
import type { RiskModelBundle } from './engine/model';
import {
  parseAndValidateLedgerCsv,
  parseAndValidateMonthlyCsv,
  type LedgerRow,
  type MonthlyRow,
} from './engine/schema';
import {
  InspectorSidebar,
  type DemoControlsState,
  type InspectorMode,
} from './components/InspectorSidebar';
import { EvidenceTab } from './components/EvidenceTab';
import { WhyThisScoreTab } from './components/WhyThisScoreTab';
import { ProofTab } from './components/ProofTab';
import { DataExportTab } from './components/DataExportTab';
import { FacilityScene3D } from './components/FacilityScene3D';
import { MethodologyDocsView } from './components/MethodologyDocsView';

type TopView = 'dashboard' | 'twin3d' | 'docs';
type AuditTab = 'evidence' | 'why' | 'proof' | 'data';

const MODELS = pretrainedArtifacts.models as unknown as RiskModelBundle;
const EVALUATION = pretrainedArtifacts.evaluation as unknown as EvaluationReport;

function riskBandTextClass(band: RiskBand): string {
  switch (band) {
    case 'Low':
      return 'text-[#1B5E3A]';
    case 'Elevated':
      return 'text-[#A65E00]';
    case 'High':
      return 'text-[#C2410C]';
    case 'Critical':
      return 'text-[#C8281F]';
  }
}

function riskBandSurfaceClass(band: RiskBand): string {
  switch (band) {
    case 'Low':
      return 'bg-[#EEF6F1] border-[#C5DFCF] text-[#1B5E3A]';
    case 'Elevated':
      return 'bg-[#FBF5E9] border-[#EAD6AC] text-[#A65E00]';
    case 'High':
      return 'bg-[#FDF1EB] border-[#F0C8B3] text-[#C2410C]';
    case 'Critical':
      return 'bg-[#FDF1F0] border-[#F0C4C1] text-[#C8281F]';
  }
}

function playfulVerdictLine(band: RiskBand): string {
  switch (band) {
    case 'Low':
      return 'Looks legit! Nothing fishy here';
    case 'Elevated':
      return 'Hmm, something smells off';
    case 'High':
      return 'Pretty suspicious—worth a closer look';
    case 'Critical':
      return "Whoa—the math isn't mathing";
  }
}

export default function App() {
  const [topView, setTopView] = useState<TopView>('dashboard');
  const [activeTab, setActiveTab] = useState<AuditTab>('evidence');
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [truthDetailsOpen, setTruthDetailsOpen] = useState(false);

  const [mode, setMode] = useState<InspectorMode>('demo');
  const [demo, setDemo] = useState<DemoControlsState>({
    phantomEnabled: DEMO_DEFAULTS.phantomEnabled,
    phantomIntensity: DEMO_DEFAULTS.phantomIntensity,
    doubleCountEnabled: DEMO_DEFAULTS.doubleCountEnabled,
    doubleCountIntensity: DEMO_DEFAULTS.doubleCountIntensity,
    digitManipEnabled: DEMO_DEFAULTS.digitManipEnabled,
    digitManipIntensity: DEMO_DEFAULTS.digitManipIntensity,
    seed: DEMO_DEFAULTS.seed,
    population: DEMO_DEFAULTS.population,
    priorPrevalence: DEMO_DEFAULTS.priorPrevalence,
  });

  const [selectedExample, setSelectedExample] = useState<BundledExampleKey>('inflated_city');
  const [customMonthly, setCustomMonthly] = useState<{ name: string; text: string } | null>(null);
  const [customLedger, setCustomLedger] = useState<{ name: string; text: string } | null>(null);
  const [omitBundledLedger, setOmitBundledLedger] = useState(false);

  const updateDemo = (patch: Partial<DemoControlsState>) => {
    setDemo((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectExample = (key: BundledExampleKey) => {
    setSelectedExample(key);
    setCustomMonthly(null);
    setCustomLedger(null);
    setOmitBundledLedger(false);
  };

  const computed = useMemo<{
    audit: AuditResult | null;
    groundTruth: GroundTruth | null;
    errors: string[];
    warnings: string[];
    sourceLabel: string;
  }>(() => {
    if (mode === 'demo') {
      const city = makeDemoCity({
        inflation: demo.phantomEnabled ? demo.phantomIntensity : 0,
        doubleCount: demo.doubleCountEnabled ? demo.doubleCountIntensity : 0,
        digitManipulation: demo.digitManipEnabled ? demo.digitManipIntensity : 0,
        seed: demo.seed,
        population: demo.population,
      });
      const audit = runAudit(city.monthly, city.ledger, demo.priorPrevalence, MODELS);
      return {
        audit,
        groundTruth: city.groundTruth,
        errors: [],
        warnings: [],
        sourceLabel: `Demo town · ${demo.population.toLocaleString()} people · seed #${demo.seed}`,
      };
    }

    const bundled = getBundledExampleCsvs(selectedExample);
    const monthlyText = customMonthly ? customMonthly.text : bundled.monthlyCsv;
    const ledgerText = customLedger
      ? customLedger.text
      : omitBundledLedger
      ? null
      : bundled.ledgerCsv;

    const errors: string[] = [];
    const warnings: string[] = [];

    let ledgerRows: LedgerRow[] | null = null;
    if (ledgerText !== null) {
      const lRes = parseAndValidateLedgerCsv(ledgerText);
      warnings.push(...lRes.warnings);
      if (!lRes.ok) {
        errors.push(...lRes.errors);
      } else {
        ledgerRows = lRes.rows;
      }
    }

    const mRes = parseAndValidateMonthlyCsv(monthlyText, ledgerRows);
    warnings.push(...mRes.warnings);
    if (!mRes.ok) {
      errors.push(...mRes.errors);
      return {
        audit: null,
        groundTruth: null,
        errors,
        warnings,
        sourceLabel: customMonthly ? customMonthly.name : bundled.label,
      };
    }

    const monthlyRows: MonthlyRow[] = mRes.rows;
    const audit = runAudit(monthlyRows, ledgerRows, demo.priorPrevalence, MODELS, warnings);
    return {
      audit,
      groundTruth: null,
      errors,
      warnings,
      sourceLabel: customMonthly ? customMonthly.name : bundled.label,
    };
  }, [mode, demo, selectedExample, customMonthly, customLedger, omitBundledLedger]);

  const handleExportAuditJson = () => {
    if (!computed.audit) return;
    const a = computed.audit;
    const payload = {
      source: computed.sourceLabel,
      disclaimer: SYNTHETIC_DISCLAIMER,
      prior_prevalence: a.priorPrevalence,
      model_used: a.risk.modelUsed,
      reported_rate_pct: Number((a.adjusted.reportedRate * 100).toFixed(2)),
      adjusted_rate_median_pct: Number((a.adjusted.medianRate * 100).toFixed(2)),
      adjusted_rate_ci90_pct: [
        Number((a.adjusted.ciLow90 * 100).toFixed(2)),
        Number((a.adjusted.ciHigh90 * 100).toFixed(2)),
      ],
      plus_minus_pct_pts: Number(a.adjusted.plusMinusPctPoints.toFixed(2)),
      overstated_pct_pts: Number(a.adjusted.overstatedPctPoints.toFixed(2)),
      risk_score_0_100: a.risk.score0to100,
      risk_band: a.risk.band,
      unexplained_tons: Number(a.massBalance.unexplainedTons.toFixed(1)),
      mass_balance_z: Number(a.massBalance.zScore.toFixed(3)),
      duplicate_suspect_loads: a.duplicates.suspectLoads,
      benford_mad: a.digits.benford.mad,
      last_digit_p: a.digits.lastDigit.pValue,
      notes: a.notes,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'honest_recycling_rate_audit.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const activeAudit = computed.audit;
  const gt = computed.groundTruth;

  const injectedSummary = useMemo(() => {
    if (!gt) return '';
    const parts: string[] = [];
    if (gt.injectedErrors.phantom) {
      parts.push(`Phantom +${Math.round(gt.injectedErrors.phantomIntensity * 100)}%`);
    }
    if (gt.injectedErrors.doubleCount) {
      parts.push(`Duplicates ${Math.round(gt.injectedErrors.doubleCountIntensity * 100)}%`);
    }
    if (gt.injectedErrors.digitManipulation) {
      parts.push(`Faked digits ${Math.round(gt.injectedErrors.digitManipulationIntensity * 100)}%`);
    }
    return parts.length > 0 ? parts.join(' · ') : 'None (honest town)';
  }, [gt]);

  const ciContainsTruth =
    gt && activeAudit
      ? gt.trueRecyclingRate >= activeAudit.adjusted.ciLow90 &&
        gt.trueRecyclingRate <= activeAudit.adjusted.ciHigh90
      : false;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#111111]">
      {/* Airy 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-15 border-b border-[#E5E2DA] bg-[#FAF9F6]/95 px-4 lg:px-7 flex items-center justify-between gap-3 md:gap-8">
        <button
          type="button"
          onClick={() => setTopView('dashboard')}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-[#111111] whitespace-nowrap shrink-0 text-left hover:opacity-75 transition-opacity"
        >
          The Honest Recycling Rate
        </button>

        <nav aria-label="Primary views" className="hidden md:flex items-center gap-6 text-[13px] font-medium">
          {(
            [
              ['dashboard', 'Lie Detector'],
              ['twin3d', '3D Facility Model'],
              ['docs', 'How It Works & Script'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTopView(id)}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                topView === id
                  ? 'border-[#111111] text-[#111111] font-semibold'
                  : 'border-transparent text-[#57534E] hover:text-[#111111]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!activeAudit}
            onClick={handleExportAuditJson}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#292524] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 shadow-xs"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export JSON</span>
            <span className="sm:hidden">Export</span>
          </button>
        </div>
      </header>

      {/* Mobile Compact Sub-bar */}
      <div className="flex md:hidden items-center justify-between gap-2 border-b border-[#E5E2DA] bg-[#F3F1EC] px-4 py-2.5 overflow-x-auto">
        <div className="flex items-center gap-1.5">
          {(
            [
              ['dashboard', 'Audit'],
              ['twin3d', '3D Model'],
              ['docs', 'Script'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTopView(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                topView === id
                  ? 'bg-[#111111] text-[#FAF9F6]'
                  : 'text-[#57534E] hover:text-[#111111]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {topView === 'dashboard' && (
          <button
            type="button"
            onClick={() => setMobileInspectorOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CB] bg-white px-3 py-1.5 text-xs font-medium text-[#111111] whitespace-nowrap shrink-0 shadow-xs"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {mobileInspectorOpen ? 'Hide controls' : 'Controls'}
          </button>
        )}
      </div>

      {/* VIEW 1: 3D FACILITY MODEL */}
      {topView === 'twin3d' && activeAudit && (
        <main className="flex-1">
          <FacilityScene3D
            audit={activeAudit}
            phantomEnabled={mode === 'demo' ? demo.phantomEnabled : activeAudit.massBalance.status === 'Fail'}
            doubleCountEnabled={
              mode === 'demo' ? demo.doubleCountEnabled : activeAudit.duplicates.suspectLoads > 0
            }
            onTogglePhantom={
              mode === 'demo'
                ? () => updateDemo({ phantomEnabled: !demo.phantomEnabled })
                : undefined
            }
            onToggleDoubleCount={
              mode === 'demo'
                ? () => updateDemo({ doubleCountEnabled: !demo.doubleCountEnabled })
                : undefined
            }
          />
        </main>
      )}

      {/* VIEW 2: HOW IT WORKS & LIVE DEMO SCRIPT */}
      {topView === 'docs' && (
        <main className="flex-1">
          <MethodologyDocsView evaluation={EVALUATION} />
        </main>
      )}

      {/* VIEW 3: PRIMARY LIE DETECTOR WORKSPACE */}
      {topView === 'dashboard' && (
        <div className="flex-1 flex flex-col lg:flex-row min-w-0">
          <div className={`${mobileInspectorOpen ? 'block' : 'hidden'} lg:block`}>
            <InspectorSidebar
              mode={mode}
              onModeChange={setMode}
              demo={demo}
              onDemoChange={updateDemo}
              selectedExample={selectedExample}
              onSelectExample={handleSelectExample}
              uploadedMonthlyName={customMonthly?.name ?? null}
              uploadedLedgerName={
                customLedger ? customLedger.name : omitBundledLedger ? null : `${selectedExample}_ledger.csv`
              }
              onUploadMonthly={(name, text) => setCustomMonthly({ name, text })}
              onUploadLedger={(name, text) => {
                setCustomLedger({ name, text });
                setOmitBundledLedger(false);
              }}
              onClearLedger={() => {
                setCustomLedger(null);
                setOmitBundledLedger(true);
              }}
            />
          </div>

          <main className="flex-1 min-w-0 px-5 py-7 sm:px-8 lg:px-10 max-w-[1160px] space-y-7">
            {/* Airy Hero Intro */}
            <div className="space-y-2.5">
              <div className="text-xs font-medium text-[#57534E]">
                {computed.sourceLabel}
              </div>
              <h1 className="font-display text-2xl sm:text-[34px] font-bold tracking-tight text-[#111111] leading-[1.15]">
                The Honest Recycling Rate
              </h1>
              <p className="text-[15px] leading-relaxed text-[#44403C] max-w-2xl">
                Because 100 tons of trash can&apos;t magically turn into 120 tons of recycling. We check the physics, catch ghost trucks, and show the real number.
              </p>
              <p className="text-xs text-[#78716C] max-w-2xl">
                Note: Demo towns and accuracy numbers here use synthetic simulations (not real city reports), so they represent a clean best-case upper bound.
              </p>
            </div>

            {/* Friendly CSV Validation Errors */}
            {computed.errors.length > 0 && (
              <div
                role="alert"
                className="rounded-2xl border border-[#F0C4C1] bg-[#FDF2F2] p-5 space-y-1.5 text-sm text-[#7F1D1D]"
              >
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-[#C8281F] shrink-0" />
                  <span>We hit a snag reading that CSV</span>
                </div>
                <ul className="list-disc pl-5 text-xs space-y-1">
                  {computed.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Messy CSV / Input Notes */}
            {activeAudit && activeAudit.notes.length > 0 && (
              <div className="rounded-2xl border border-[#EAD6AC] bg-[#FBF5E9] px-5 py-3.5 text-xs text-[#451A03] space-y-1">
                <div className="font-semibold">Heads up about your CSV</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {activeAudit.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </div>
            )}

            {activeAudit && (
              <>
                {/* Spacious Headline Verdict Card */}
                <section
                  aria-label="Audit headline verdict"
                  className="rounded-2xl border border-[#E7E4DC] bg-white p-6 sm:p-7 shadow-xs space-y-5"
                >
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <span
                          className={`inline-flex items-center rounded-lg border px-3 py-1 text-xs font-semibold ${riskBandSurfaceClass(
                            activeAudit.risk.band
                          )}`}
                        >
                          {playfulVerdictLine(activeAudit.risk.band)}
                        </span>
                        <span className="font-mono text-xs text-[#57534E] tabular-nums">
                          {activeAudit.risk.band} risk · {activeAudit.risk.score0to100.toFixed(1)}/100
                        </span>
                      </div>

                      <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1.5">
                        <span className="font-mono text-2xl sm:text-3xl font-medium tabular-nums text-[#78716C] line-through decoration-[#C8281F]/60">
                          {(activeAudit.adjusted.reportedRate * 100).toFixed(1)}%
                        </span>
                        <span className="font-display text-2xl text-[#A8A29E]" aria-hidden="true">
                          →
                        </span>
                        <span className="font-mono text-4xl sm:text-[44px] font-bold tabular-nums tracking-tight text-[#1B5E3A] leading-none">
                          {(activeAudit.adjusted.medianRate * 100).toFixed(1)}%
                          <span className="text-2xl sm:text-3xl font-medium">
                            {' '}
                            ± {activeAudit.adjusted.plusMinusPctPoints.toFixed(1)}
                          </span>
                        </span>
                        {activeAudit.adjusted.overstatedPctPoints >= 0.5 ? (
                          <span className="text-sm font-semibold text-[#C8281F]">
                            Overstated by {activeAudit.adjusted.overstatedPctPoints.toFixed(1)} pts
                          </span>
                        ) : (
                          <span className="text-sm font-medium text-[#1B5E3A]">
                            Matches what physically came through the door
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-[#57534E] font-mono tabular-nums">
                        Likely real range (90% guess):{' '}
                        <span className="text-[#111111] font-medium">
                          {(activeAudit.adjusted.ciLow90 * 100).toFixed(1)}% –{' '}
                          {(activeAudit.adjusted.ciHigh90 * 100).toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setTopView('twin3d')}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#D6D3CB] bg-[#FAF9F6] px-4 py-2.5 text-xs font-semibold text-[#111111] hover:bg-[#111111] hover:text-[#FAF9F6] hover:border-[#111111] transition-colors whitespace-nowrap shrink-0 self-start md:self-center shadow-xs"
                    >
                      3D Facility Model
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Quiet Synthetic Ground Truth Line + Collapsible Details */}
                  {gt && (
                    <div className="border-t border-[#EEECE6] pt-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#44403C]">
                          <span className="font-semibold text-[#1D4ED8] font-mono tabular-nums">
                            Psst — the hidden real rate is {(gt.trueRecyclingRate * 100).toFixed(1)}%
                          </span>
                          <span className={ciContainsTruth ? 'font-semibold text-[#1B5E3A]' : 'font-semibold text-[#A65E00]'}>
                            {ciContainsTruth
                              ? 'Right inside our 90% guess!'
                              : 'Just outside our 90% guess'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTruthDetailsOpen((o) => !o)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#57534E] hover:text-[#111111]"
                        >
                          {truthDetailsOpen ? (
                            <>
                              Hide demo details
                              <ChevronDown className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              What tricks are turned on?
                              <ChevronRight className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      </div>
                      {truthDetailsOpen && (
                        <p className="text-xs text-[#57534E] font-mono">
                          Active tricks: {injectedSummary} · Honest baseline stays untouched regardless of toggles.
                        </p>
                      )}
                    </div>
                  )}
                </section>

                {/* 4 Spacious KPI Cards */}
                <section
                  aria-label="Key audit metrics"
                  className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
                >
                  <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 shadow-xs">
                    <div className="text-xs font-medium text-[#57534E]">
                      What they claimed
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#111111]">
                      {(activeAudit.adjusted.reportedRate * 100).toFixed(1)}%
                    </div>
                    <div className="mt-1 text-xs tabular-nums text-[#78716C]">
                      {Math.round(activeAudit.totals.reportedRecycledTons).toLocaleString()} t out of{' '}
                      {Math.round(activeAudit.totals.generatedTons).toLocaleString()} t trash
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 shadow-xs">
                    <div className="text-xs font-medium text-[#57534E]">
                      Our honest estimate
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#1B5E3A]">
                      {(activeAudit.adjusted.medianRate * 100).toFixed(1)}%
                    </div>
                    <div className="mt-1 text-xs tabular-nums text-[#78716C]">
                      ± {activeAudit.adjusted.plusMinusPctPoints.toFixed(1)} pts (90% range)
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 shadow-xs">
                    <div className="text-xs font-medium text-[#57534E]">
                      BS meter score
                    </div>
                    <div
                      className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${riskBandTextClass(
                        activeAudit.risk.band
                      )}`}
                    >
                      {activeAudit.risk.score0to100.toFixed(1)}
                      <span className="text-sm font-normal text-[#78716C]"> / 100</span>
                    </div>
                    <div className="mt-1 text-xs text-[#78716C]">
                      {activeAudit.risk.band} · {activeAudit.risk.modelUsed === 'full' ? 'Full check' : 'Monthly only'}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 shadow-xs">
                    <div className="text-xs font-medium text-[#57534E]">
                      Mystery tons
                    </div>
                    <div
                      className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
                        activeAudit.massBalance.unexplainedTons > 500
                          ? 'text-[#C8281F]'
                          : 'text-[#111111]'
                      }`}
                    >
                      {Math.round(activeAudit.massBalance.unexplainedTons).toLocaleString()} t
                    </div>
                    <div className="mt-1 text-xs tabular-nums text-[#78716C]">
                      {activeAudit.massBalance.unexplainedTons > 500
                        ? `Appeared out of thin air (${activeAudit.massBalance.violationMonths}/${activeAudit.massBalance.totalMonths} mos)`
                        : `Physics checks out (z = ${activeAudit.massBalance.zScore.toFixed(2)})`}
                    </div>
                  </div>
                </section>

                {/* 4 Friendly Tabs */}
                <div className="space-y-6">
                  <div
                    role="tablist"
                    aria-label="Forensic audit views"
                    className="flex items-center gap-6 border-b border-[#E5E2DA] overflow-x-auto"
                  >
                    {(
                      [
                        ['evidence', 'The Evidence'],
                        ['why', 'Why This Score?'],
                        ['proof', 'Proof It Works'],
                        ['data', 'Raw Data & Export'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        role="tab"
                        type="button"
                        aria-selected={activeTab === id}
                        onClick={() => setActiveTab(id)}
                        className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                          activeTab === id
                            ? 'border-[#111111] text-[#111111] font-semibold'
                            : 'border-transparent text-[#57534E] hover:text-[#111111]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div role="tabpanel">
                    {activeTab === 'evidence' && (
                      <EvidenceTab audit={activeAudit} trueRate={gt?.trueRecyclingRate ?? null} />
                    )}
                    {activeTab === 'why' && <WhyThisScoreTab audit={activeAudit} />}
                    {activeTab === 'proof' && <ProofTab evaluation={EVALUATION} />}
                    {activeTab === 'data' && (
                      <DataExportTab audit={activeAudit} onExportJson={handleExportAuditJson} />
                    )}
                  </div>
                </div>
              </>
            )}
          </main>
        </div>
      )}
    </div>
  );
}
