import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  answerLedgerQuestionDeterministic,
  buildLedgerQAPrompt,
  buildMemoPrompt,
  COPILOT_SYSTEM_INSTRUCTION,
  generateDeterministicAuditMemo,
  getMemoSystemInstruction,
  isValidMemoMode,
  type AuditDigest,
  type AuditMemo,
  type MemoMode,
  type TicketLookupItem,
} from './src/lib/auditAi';
import {
  buildColumnMapPrompt,
  COLUMN_MAP_SYSTEM_INSTRUCTION,
  proposeDeterministicMapping,
  validateMappingProposal,
} from './src/lib/csvMapper';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_ID = 'gemini-helium';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function isValidDigest(d: unknown): d is AuditDigest {
  if (!d || typeof d !== 'object') return false;
  const obj = d as Record<string, unknown>;
  const impactOk =
    obj.impact === undefined ||
    (typeof obj.impact === 'object' &&
      obj.impact !== null &&
      typeof (obj.impact as Record<string, unknown>).estimatedCo2eMetricTons === 'number' &&
      typeof (obj.impact as Record<string, unknown>).estimatedBudgetExposureUsd === 'number' &&
      typeof (obj.impact as Record<string, unknown>).creditUsdPerShortTon === 'number');
  return (
    typeof obj.sourceLabel === 'string' &&
    typeof obj.reportedRatePct === 'number' &&
    typeof obj.adjustedMedianPct === 'number' &&
    typeof obj.riskScore === 'number' &&
    typeof obj.massBalance === 'object' &&
    obj.massBalance !== null &&
    Array.isArray(obj.monthsByWorstGap) &&
    impactOk
  );
}

function sanitizeTickets(raw: unknown): TicketLookupItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 20).map((r) => {
    const o = (r ?? {}) as Record<string, unknown>;
    return {
      ticketNo: String(o.ticketNo ?? '—').slice(0, 64),
      month: String(o.month ?? '').slice(0, 16),
      kind: o.kind === 'account' ? 'account' : 'shipment',
      weightLb: Number.isFinite(Number(o.weightLb)) ? Number(o.weightLb) : 0,
      buyer: String(o.buyer ?? 'Unknown').slice(0, 100),
      material: String(o.material ?? 'Unspecified').slice(0, 80),
      shipDate: String(o.shipDate ?? '').slice(0, 20),
    };
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/ai/status', (_req: Request, res: Response) => {
    res.json({ geminiConfigured: getGeminiClient() !== null });
  });

  app.post('/api/ai/memo', async (req: Request, res: Response) => {
    const digest = req.body?.digest;
    const rawMode = req.body?.mode;

    if (rawMode !== undefined && !isValidMemoMode(rawMode)) {
      res.status(400).json({ error: 'Invalid mode. Expected "council", "foia", or "vendor".' });
      return;
    }
    const mode: MemoMode = rawMode ?? 'council';

    if (!isValidDigest(digest)) {
      res.status(400).json({ error: 'Invalid or missing audit digest payload.' });
      return;
    }

    const fallback = generateDeterministicAuditMemo(digest, mode);
    const ai = getGeminiClient();

    if (!ai) {
      res.json({
        ...fallback,
        source: 'deterministic',
        notice: 'Running in grounded offline mode (no Gemini API key configured).',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        system_instruction: getMemoSystemInstruction(mode),
        input: buildMemoPrompt(digest, mode),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              verdictHeadline: { type: 'string' },
              executiveVerdict: { type: 'string' },
              keyEvidence: { type: 'array', items: { type: 'string' } },
              auditChecklist: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                    action: { type: 'string' },
                    detail: { type: 'string' },
                  },
                  required: ['priority', 'action', 'detail'],
                },
              },
              limitations: { type: 'string' },
            },
            required: [
              'title',
              'verdictHeadline',
              'executiveVerdict',
              'keyEvidence',
              'auditChecklist',
              'limitations',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.json({
          ...fallback,
          source: 'deterministic',
          notice: 'Gemini returned an empty response; showing grounded local brief.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Partial<AuditMemo>;
      const memo: AuditMemo = {
        mode,
        title: parsed.title || fallback.title,
        subtitle: fallback.subtitle,
        verdictHeadline: parsed.verdictHeadline || fallback.verdictHeadline,
        executiveVerdict: parsed.executiveVerdict || fallback.executiveVerdict,
        keyEvidence:
          Array.isArray(parsed.keyEvidence) && parsed.keyEvidence.length > 0
            ? parsed.keyEvidence.map(String)
            : fallback.keyEvidence,
        auditChecklist:
          Array.isArray(parsed.auditChecklist) && parsed.auditChecklist.length > 0
            ? parsed.auditChecklist.map((c) => ({
                priority:
                  c?.priority === 'High' || c?.priority === 'Medium' || c?.priority === 'Low'
                    ? c.priority
                    : 'Medium',
                action: String(c?.action ?? ''),
                detail: String(c?.detail ?? ''),
              }))
            : fallback.auditChecklist,
        limitations: parsed.limitations || fallback.limitations,
        source: 'gemini',
        generatedAt: new Date().toISOString(),
      };
      res.json(memo);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upstream request failed';
      res.json({
        ...fallback,
        source: 'deterministic',
        notice: `Gemini unavailable (${msg.slice(0, 90)}); showing grounded local brief.`,
      });
    }
  });

  app.post('/api/ai/ask', async (req: Request, res: Response) => {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const digest = req.body?.digest;
    const matchedTickets = sanitizeTickets(req.body?.matchedTickets);

    if (!question || question.length > 500) {
      res.status(400).json({ error: 'Question must be between 1 and 500 characters.' });
      return;
    }
    if (!isValidDigest(digest)) {
      res.status(400).json({ error: 'Invalid or missing audit digest payload.' });
      return;
    }

    const fallback = answerLedgerQuestionDeterministic(question, digest, null);
    const ai = getGeminiClient();

    if (!ai) {
      res.json({
        ...fallback,
        source: 'deterministic',
        notice: 'Grounded local mode (no Gemini API key configured).',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        system_instruction: COPILOT_SYSTEM_INSTRUCTION,
        input: buildLedgerQAPrompt(question, digest, matchedTickets),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answer: { type: 'string' },
              citations: { type: 'array', items: { type: 'string' } },
            },
            required: ['answer', 'citations'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.json({
          ...fallback,
          source: 'deterministic',
          notice: 'Gemini returned an empty response; showing grounded local answer.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as { answer?: unknown; citations?: unknown };
      res.json({
        answer: typeof parsed.answer === 'string' && parsed.answer.trim() ? parsed.answer.trim() : fallback.answer,
        citations: Array.isArray(parsed.citations)
          ? parsed.citations.slice(0, 6).map(String)
          : fallback.citations,
        source: 'gemini',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upstream request failed';
      res.json({
        ...fallback,
        source: 'deterministic',
        notice: `Gemini unavailable (${msg.slice(0, 90)}); showing grounded local answer.`,
      });
    }
  });

  app.post('/api/ai/map-columns', async (req: Request, res: Response) => {
    const rawHeaders = req.body?.headers;
    if (!Array.isArray(rawHeaders) || rawHeaders.length === 0 || rawHeaders.length > 40) {
      res.status(400).json({ error: 'headers must be a non-empty array of up to 40 column names.' });
      return;
    }

    const headers: string[] = [];
    for (const h of rawHeaders) {
      if (typeof h !== 'string') {
        res.status(400).json({ error: 'All header entries must be strings.' });
        return;
      }
      const trimmed = h.trim().slice(0, 120);
      if (trimmed) headers.push(trimmed);
    }
    if (headers.length === 0) {
      res.status(400).json({ error: 'At least one non-empty header name is required.' });
      return;
    }

    const rawSamples = req.body?.sampleRows;
    const sampleRows: string[][] = Array.isArray(rawSamples)
      ? rawSamples
          .slice(0, 3)
          .filter((r): r is unknown[] => Array.isArray(r))
          .map((r) => r.slice(0, headers.length).map((c) => String(c ?? '').trim().slice(0, 80)))
      : [];

    const fallback = proposeDeterministicMapping(headers);
    const ai = getGeminiClient();

    if (!ai) {
      res.json({
        ...fallback,
        source: 'deterministic',
        notice: 'Local alias matching (no Gemini API key configured).',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        system_instruction: COLUMN_MAP_SYSTEM_INSTRUCTION,
        input: buildColumnMapPrompt(headers, sampleRows),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              mapping: {
                type: 'object',
                properties: {
                  month: { type: 'string' },
                  generated_t: { type: 'string' },
                  inbound_t: { type: 'string' },
                  residue_t: { type: 'string' },
                  reported_recycled_t: { type: 'string' },
                  shipped_t: { type: 'string' },
                },
              },
              units: {
                type: 'object',
                properties: {
                  generated_t: { type: 'string', enum: ['short_tons', 'lbs', 'metric_tonnes', 'kg'] },
                  inbound_t: { type: 'string', enum: ['short_tons', 'lbs', 'metric_tonnes', 'kg'] },
                  residue_t: { type: 'string', enum: ['short_tons', 'lbs', 'metric_tonnes', 'kg'] },
                  reported_recycled_t: { type: 'string', enum: ['short_tons', 'lbs', 'metric_tonnes', 'kg'] },
                  shipped_t: { type: 'string', enum: ['short_tons', 'lbs', 'metric_tonnes', 'kg'] },
                },
              },
            },
            required: ['mapping', 'units'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.json({
          ...fallback,
          source: 'deterministic',
          notice: 'Gemini returned an empty response; using local alias matching.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as unknown;
      const validated = validateMappingProposal(parsed, headers, fallback);
      res.json(validated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upstream request failed';
      res.json({
        ...fallback,
        source: 'deterministic',
        notice: `Gemini unavailable (${msg.slice(0, 80)}); using local alias matching.`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`The Honest Recycling Rate server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
