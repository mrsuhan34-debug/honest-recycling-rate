import React, { useMemo, useState } from 'react';
import { Download, Flag, Search } from 'lucide-react';
import type { AuditResult } from '../engine/audit';
import { ledgerRowsToCsv, monthlyRowsToCsv } from '../engine/schema';
import { buildFlaggedEvidenceCsv, countFlaggedEvidenceRows } from '../lib/impact';

export interface DataExportTabProps {
  audit: AuditResult;
  onExportJson: () => void;
}

function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const DataExportTab: React.FC<DataExportTabProps> = ({ audit, onExportJson }) => {
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'shipment' | 'account'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredLedger = useMemo(() => {
    if (!audit.ledger) return [];
    const q = searchQuery.trim().toLowerCase();
    return audit.ledger.filter((r) => {
      if (ledgerFilter !== 'all' && r.kind !== ledgerFilter) return false;
      if (!q) return true;
      return (
        r.month.toLowerCase().includes(q) ||
        (r.buyer ?? '').toLowerCase().includes(q) ||
        (r.material ?? '').toLowerCase().includes(q) ||
        (r.ticket_no ?? '').toLowerCase().includes(q)
      );
    });
  }, [audit.ledger, ledgerFilter, searchQuery]);

  const handleExportMonthly = () => {
    downloadText('honest_rate_monthly_audit.csv', monthlyRowsToCsv(audit.monthly), 'text/csv;charset=utf-8;');
  };

  const handleExportLedger = () => {
    if (!audit.ledger) return;
    downloadText('honest_rate_ledger.csv', ledgerRowsToCsv(audit.ledger), 'text/csv;charset=utf-8;');
  };

  const handleExportFlaggedEvidence = () => {
    downloadText(
      'honest_rate_flagged_evidence.csv',
      buildFlaggedEvidenceCsv(audit),
      'text/csv;charset=utf-8;'
    );
  };

  const flaggedCounts = useMemo(() => countFlaggedEvidenceRows(audit), [audit]);

  return (
    <div className="space-y-6">
      {/* Export Bar */}
      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-[#111111]">
            Take the receipts with you
          </h3>
          <p className="mt-0.5 text-xs text-[#57534E]">
            Download normalized CSVs or the full JSON verdict for your own spreadsheet.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportMonthly}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6D3CB] bg-[#FAF9F6] px-3.5 py-2 text-xs font-medium text-[#111111] hover:border-[#111111] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Monthly CSV
          </button>
          <button
            type="button"
            disabled={!audit.ledger}
            onClick={handleExportLedger}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6D3CB] bg-[#FAF9F6] px-3.5 py-2 text-xs font-medium text-[#111111] hover:border-[#111111] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Ledger CSV
          </button>
          <button
            type="button"
            onClick={handleExportFlaggedEvidence}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C5DFCF] bg-[#EEF6F1] px-3.5 py-2 text-xs font-semibold text-[#1B5E3A] hover:border-[#1B5E3A] whitespace-nowrap shrink-0"
          >
            <Flag className="h-3.5 w-3.5" />
            Flagged Evidence CSV
            {flaggedCounts.total > 0 && (
              <span className="font-mono text-[10px] opacity-80">({flaggedCounts.total})</span>
            )}
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#292524] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Audit JSON
          </button>
        </div>
      </section>

      {/* Monthly Reconciliation Table */}
      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs">
        <div className="flex items-baseline justify-between mb-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              Month-by-month numbers ({audit.monthly.length} months)
            </h3>
            <p className="mt-0.5 text-xs text-[#57534E]">All weights are in short tons.</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="border-y border-[#E5E2DA] text-[#57534E]">
              <tr>
                <th className="py-2.5 pr-3 font-medium">Month</th>
                <th className="py-2.5 px-3 text-right font-medium">Trash (t)</th>
                <th className="py-2.5 px-3 text-right font-medium">Inbound (t)</th>
                <th className="py-2.5 px-3 text-right font-medium">Residue (t)</th>
                <th className="py-2.5 px-3 text-right font-medium">Shipped (t)</th>
                <th className="py-2.5 px-3 text-right font-medium">Difference</th>
                <th className="py-2.5 pl-3 text-right font-medium">Mystery (t)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEECE6] font-mono tabular-nums">
              {audit.massBalance.evidenceRows.map((ev, i) => {
                const m = audit.monthly[i];
                return (
                  <tr key={ev.month} className="hover:bg-[#FAF9F6]">
                    <td className="py-2.5 pr-3 font-medium text-[#111111]">{ev.month}</td>
                    <td className="py-2.5 px-3 text-right text-[#44403C]">
                      {m.generated_t.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#44403C]">
                      {m.inbound_t.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#44403C]">
                      {m.residue_t.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#111111] font-medium">
                      {m.shipped_t.toFixed(1)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-semibold ${
                        ev.isViolation ? 'text-[#C8281F]' : 'text-[#1B5E3A]'
                      }`}
                    >
                      {ev.residual >= 0 ? '+' : ''}
                      {(ev.residual * 100).toFixed(2)}%
                    </td>
                    <td className="py-2.5 pl-3 text-right text-[#44403C]">
                      {ev.unexplainedTons.toFixed(1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Every single scale ticket */}
      <section className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              Every single scale ticket ({audit.ledger ? audit.ledger.length.toLocaleString() : 0} rows)
            </h3>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Search by buyer, material, or ticket number.
            </p>
          </div>

          {audit.ledger && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-xl border border-[#E5E2DA] bg-[#F4F2EC] p-0.5">
                {(['all', 'shipment', 'account'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setLedgerFilter(k)}
                    className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      ledgerFilter === k
                        ? 'bg-[#111111] text-[#FAF9F6]'
                        : 'text-[#57534E] hover:text-[#111111]'
                    }`}
                  >
                    {k === 'all' ? 'All' : k === 'shipment' ? 'Shipments' : 'Accounts'}
                  </button>
                ))}
              </div>
              <label className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#57534E]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buyer, material, ticket..."
                  aria-label="Filter ledger rows"
                  className="rounded-xl border border-[#D6D3CB] bg-[#FAF9F6] pl-8 pr-3 py-1.5 text-xs text-[#111111] placeholder:text-[#78716C] focus:border-[#111111] focus:outline-none w-52"
                />
              </label>
            </div>
          )}
        </div>

        {!audit.ledger ? (
          <div className="border-t border-[#EEECE6] pt-4 text-xs text-[#57534E]">
            No scale ticket ledger loaded yet. Switch to Demo mode or upload a ledger CSV to inspect individual tickets.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-white border-y border-[#E5E2DA] text-[#57534E]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Month</th>
                  <th className="py-2 px-3 font-medium">Kind</th>
                  <th className="py-2 px-3 text-right font-medium">Weight (lb)</th>
                  <th className="py-2 px-3 font-medium">Buyer</th>
                  <th className="py-2 px-3 font-medium">Material</th>
                  <th className="py-2 px-3 font-medium">Ship date</th>
                  <th className="py-2 pl-3 font-medium">Ticket no</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEECE6]">
                {filteredLedger.slice(0, 60).map((r, idx) => (
                  <tr key={idx} className="hover:bg-[#FAF9F6]">
                    <td className="py-2 pr-3 font-mono tabular-nums text-[#44403C]">{r.month}</td>
                    <td className="py-2 px-3 text-[#111111]">{r.kind}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-[#111111]">
                      {r.weight_lb.toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-[#44403C]">{r.buyer ?? '—'}</td>
                    <td className="py-2 px-3 text-[#44403C]">{r.material ?? '—'}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-[#57534E]">
                      {r.ship_date ?? '—'}
                    </td>
                    <td className="py-2 pl-3 font-mono tabular-nums text-[#57534E]">
                      {r.ticket_no ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
