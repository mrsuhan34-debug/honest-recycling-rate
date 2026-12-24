import React, { useState } from 'react';
import { MessageSquare, Send, Sparkles, Trash2 } from 'lucide-react';
import type { CopilotAnswer } from '../lib/auditAi';

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations?: string[];
  source?: 'gemini' | 'deterministic';
  notice?: string;
}

export interface LedgerCopilotPanelProps {
  messages: CopilotMessage[];
  loading: boolean;
  ledgerRowCount: number;
  sampleTicketId?: string;
  onAsk: (question: string) => void;
  onClear: () => void;
}

export const LedgerCopilotPanel: React.FC<LedgerCopilotPanelProps> = ({
  messages,
  loading,
  ledgerRowCount,
  sampleTicketId,
  onAsk,
  onClear,
}) => {
  const [input, setInput] = useState('');

  const starterChips = [
    'Which month had the worst gap?',
    'Why did Benford pass?',
    'Which duplicate tickets should we inspect first?',
    sampleTicketId ? `What happened on ${sampleTicketId}?` : 'Which buyers have the most volume?',
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    onAsk(trimmed);
    setInput('');
  };

  return (
    <section
      aria-label="Ask the Ledger Copilot"
      data-testid="ledger-copilot-panel"
      className="rounded-2xl border border-[#E7E4DC] bg-white p-6 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1B5E3A]/10 text-[#1B5E3A] shrink-0 mt-0.5">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              Ask the Ledger
            </h3>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Strictly grounded Q&amp;A over the live audit JSON and{' '}
              <span className="font-mono tabular-nums text-[#111111]">
                {ledgerRowCount.toLocaleString()}
              </span>{' '}
              scale-ticket rows. Every answer cites exact numbers, months, and ticket IDs.
            </p>
          </div>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#57534E] hover:text-[#111111] hover:border-[#111111] transition-colors shrink-0"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        )}
      </div>

      {/* Starter Chips */}
      <div className="flex flex-wrap gap-2">
        {starterChips.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={loading}
            onClick={() => onAsk(chip)}
            className="rounded-lg border border-[#D6D3CB] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#292524] hover:border-[#1B5E3A] hover:text-[#1B5E3A] hover:bg-[#EEF6F1] disabled:opacity-45 transition-colors text-left"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Conversation Thread */}
      {messages.length > 0 && (
        <div
          aria-live="polite"
          className="space-y-3 border-t border-[#EEECE6] pt-4 max-h-[420px] overflow-y-auto pr-1"
        >
          {messages.map((m) => (
            <div
              key={m.id}
              className={
                m.role === 'user'
                  ? 'ml-auto max-w-[85%] rounded-xl bg-[#111111] px-4 py-2.5 text-xs text-[#FAF9F6]'
                  : 'mr-auto max-w-[95%] rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] px-4 py-3 text-sm leading-relaxed text-[#292524] space-y-2'
              }
            >
              <p className={m.role === 'user' ? 'font-medium' : 'text-[13px] leading-relaxed'}>
                {m.text}
              </p>
              {m.role === 'assistant' && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pt-1 border-t border-[#E7E4DC]">
                  {m.source && (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[#1B5E3A]">
                      <Sparkles className="h-3 w-3" />
                      {m.source === 'gemini' ? 'Gemini · Grounded' : 'Local grounded'}
                    </span>
                  )}
                  {m.citations?.slice(0, 4).map((c, idx) => (
                    <span
                      key={idx}
                      className="max-w-full truncate rounded border border-[#DFDDD4] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#57534E]"
                      title={c}
                    >
                      {c}
                    </span>
                  ))}
                  {m.notice && (
                    <span className="font-mono text-[10px] text-[#78716C]">{m.notice}</span>
                  )}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] px-4 py-3 text-xs text-[#57534E] font-mono">
              Checking live audit figures and ticket rows…
            </div>
          )}
        </div>
      )}

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-1">
        <label htmlFor="ledger-copilot-input" className="sr-only">
          Ask a question about this audit or ticket ledger
        </label>
        <input
          id="ledger-copilot-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about a month, buyer, Benford test, or ticket ID…"
          maxLength={400}
          className="flex-1 rounded-xl border border-[#D6D3CB] bg-[#FAF9F6] px-3.5 py-2.5 text-xs sm:text-sm text-[#111111] placeholder:text-[#78716C] focus:border-[#1B5E3A] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B5E3A] px-4 py-2.5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#154A2E] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
          Ask
        </button>
      </form>
    </section>
  );
};

export type { CopilotAnswer };
