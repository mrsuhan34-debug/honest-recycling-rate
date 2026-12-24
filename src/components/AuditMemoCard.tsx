import React, { useState } from 'react';
import { Check, Copy, Download, FileText, Printer, RefreshCw, X } from 'lucide-react';
import {
  formatMemoAsMarkdown,
  getMemoFilename,
  getMemoSectionLabels,
  MEMO_MODE_OPTIONS,
  type AuditMemo,
  type MemoMode,
} from '../lib/auditAi';

export interface AuditMemoCardProps {
  mode: MemoMode;
  onModeChange: (nextMode: MemoMode) => void;
  memo: AuditMemo | null;
  loading: boolean;
  error: string | null;
  assumptionsStale?: boolean;
  onRegenerate: () => void;
  onClose: () => void;
}

function priorityStyle(priority: 'High' | 'Medium' | 'Low'): string {
  switch (priority) {
    case 'High':
      return 'text-[#C8281F] bg-[#FDF1F0] border-[#F0C4C1]';
    case 'Medium':
      return 'text-[#A65E00] bg-[#FBF5E9] border-[#EAD6AC]';
    case 'Low':
      return 'text-[#1B5E3A] bg-[#EEF6F1] border-[#C5DFCF]';
  }
}

export const AuditMemoCard: React.FC<AuditMemoCardProps> = ({
  mode,
  onModeChange,
  memo,
  loading,
  error,
  assumptionsStale = false,
  onRegenerate,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const sectionLabels = getMemoSectionLabels(mode);
  const modeLabel = MEMO_MODE_OPTIONS.find((m) => m.id === mode)?.label ?? 'Audit Brief';

  const handleCopy = async () => {
    if (!memo) return;
    try {
      await navigator.clipboard.writeText(formatMemoAsMarkdown(memo));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleDownload = () => {
    if (!memo) return;
    const blob = new Blob([formatMemoAsMarkdown(memo)], {
      type: 'text/markdown;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = getMemoFilename(memo.mode);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <section
      aria-label={modeLabel}
      data-testid="audit-memo-card"
      className="print-memo-root rounded-2xl border border-[#C5DFCF] bg-white shadow-sm overflow-hidden"
    >
      {/* Brief Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E2DA] bg-[#FAF9F6] px-6 py-4 print-header">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1B5E3A]/10 text-[#1B5E3A] shrink-0 print-hide">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#111111] truncate">
              {memo ? memo.title : modeLabel}
            </h2>
            <p className="text-xs text-[#57534E] truncate">
              {memo ? memo.subtitle : `Drafting grounded ${modeLabel.toLowerCase()} from live audit figures…`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print-hide">
          {memo && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#1B5E3A]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                Download .md
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-2.5 py-1.5 text-xs font-medium text-[#FAF9F6] hover:bg-[#292524] transition-colors"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / PDF
              </button>
            </>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={onRegenerate}
            aria-label="Regenerate draft"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111111] hover:border-[#111111] disabled:opacity-45 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close audit memo"
            className="inline-flex items-center justify-center rounded-lg p-1.5 text-[#57534E] hover:bg-[#EEECE6] hover:text-[#111111] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Multi-Audience Draft Action Switcher */}
      <div
        role="tablist"
        aria-label="Draft action format"
        className="flex flex-wrap items-center gap-1.5 border-b border-[#EEECE6] bg-[#FAF9F6]/60 px-6 py-2.5 print-hide"
      >
        {MEMO_MODE_OPTIONS.map((opt) => {
          const active = opt.id === mode;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onModeChange(opt.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#1B5E3A] text-[#FAF9F6] shadow-xs'
                  : 'border border-[#E5E2DA] bg-white text-[#44403C] hover:border-[#1B5E3A] hover:text-[#1B5E3A]'
              }`}
            >
              {opt.shortLabel}
            </button>
          );
        })}
        {assumptionsStale && memo && (
          <button
            type="button"
            onClick={onRegenerate}
            className="ml-auto text-[11px] font-medium text-[#A65E00] hover:underline"
          >
            $/ton updated — click Refresh to update draft
          </button>
        )}
      </div>

      {/* Body */}
      <div className="p-6 space-y-5 print-body">
        {loading && (
          <div className="space-y-3">
            <p className="text-xs font-mono text-[#57534E]">
              Drafting your grounded {modeLabel.toLowerCase()} from live audit figures… this can take up to 20 seconds when using Gemini.
            </p>
            <div className="space-y-3 animate-pulse">
              <div className="h-4 w-1/3 rounded bg-[#EEECE6]" />
              <div className="h-16 w-full rounded bg-[#F4F2EC]" />
              <div className="h-24 w-full rounded bg-[#F4F2EC]" />
            </div>
          </div>
        )}

        {error && !loading && (
          <div className="rounded-xl border border-[#F0C4C1] bg-[#FDF2F2] px-4 py-3 text-xs text-[#7F1D1D]">
            {error}
          </div>
        )}

        {!loading && memo && (
          <>
            {/* Grounding Source Notice */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
              <span className="font-mono">
                {memo.source === 'gemini'
                  ? 'Drafted by Gemini · Grounded strictly in live audit JSON'
                  : 'Grounded local brief · Built directly from live audit JSON'}
              </span>
              {memo.notice && <span className="text-[#78716C] print-hide">{memo.notice}</span>}
            </div>

            {/* 1. Executive Verdict / Purpose / Notice Summary */}
            <div className="space-y-2 border-b border-[#EEECE6] pb-4 print-block">
              <div className="text-xs font-semibold text-[#1B5E3A]">{sectionLabels.verdict}</div>
              <h3 className="font-display text-lg font-semibold text-[#111111]">
                {memo.verdictHeadline}
              </h3>
              <p className="text-sm leading-relaxed text-[#44403C]">
                {memo.executiveVerdict}
              </p>
            </div>

            {/* 2. Key Evidence / Statistical Basis / Discrepancies */}
            <div className="space-y-2 border-b border-[#EEECE6] pb-4 print-block">
              <div className="text-xs font-semibold text-[#111111]">{sectionLabels.evidence}</div>
              <ul className="space-y-1.5 text-sm leading-relaxed text-[#44403C] list-disc pl-5">
                {memo.keyEvidence.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            {/* 3. Prioritized Checklist / Records Requested / Remediation */}
            <div className="space-y-2.5 border-b border-[#EEECE6] pb-4 print-block">
              <div className="text-xs font-semibold text-[#111111]">{sectionLabels.checklist}</div>
              <ol className="space-y-2">
                {memo.auditChecklist.map((step, i) => (
                  <li
                    key={i}
                    className="print-item rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] px-4 py-2.5 space-y-1"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${priorityStyle(
                          step.priority
                        )}`}
                      >
                        {step.priority}
                      </span>
                      <span className="text-sm font-semibold text-[#111111]">
                        {i + 1}. {step.action.replace(/^\d+[.)]\s*/, '')}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#44403C]">{step.detail}</p>
                  </li>
                ))}
              </ol>
            </div>

            {/* 4. Limitations / Synthetic Disclosure */}
            <div className="print-item rounded-xl border border-[#EAD6AC] bg-[#FBF5E9] px-4 py-3 text-xs leading-relaxed text-[#451A03]">
              <strong className="font-semibold mr-1.5">{sectionLabels.limitations}:</strong>
              {memo.limitations}
            </div>
          </>
        )}
      </div>
    </section>
  );
};
