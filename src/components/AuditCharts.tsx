import React, { useState } from 'react';
import { DESIGN_TOKENS, MASS_BALANCE_NULL } from '../engine/config';
import type { AdjustedRateResult } from '../engine/adjust';
import type { DigitBin, MonthlyResidualEvidence } from '../engine/detectors';
import type { FeatureContribution } from '../engine/model';
import type { ReliabilityBin } from '../engine/evaluation';

const INK = '#111111';
const MUTED = '#57534E';
const GRID = '#E7E4DC';
const FOREST = DESIGN_TOKENS.colors.honest;
const VERMILION = DESIGN_TOKENS.colors.phantom;
const OCHRE = DESIGN_TOKENS.colors.duplicate;
const COBALT = DESIGN_TOKENS.colors.trueMarker;

// ---------------------------------------------------------------------------
// 1. Reported vs Adjusted Rate Comparison (with 90% CI Whisker & Truth Marker)
// ---------------------------------------------------------------------------

export const ReportedVsAdjustedChart: React.FC<{
  adjusted: AdjustedRateResult;
  trueRate?: number | null;
}> = ({ adjusted, trueRate }) => {
  const w = 520;
  const h = 198;
  const pad = { top: 28, right: 24, bottom: 32, left: 126 };
  const plotW = w - pad.left - pad.right;

  const repPct = adjusted.reportedRate * 100;
  const adjPct = adjusted.medianRate * 100;
  const ciLo = adjusted.ciLow90 * 100;
  const ciHi = adjusted.ciHigh90 * 100;
  const truthPct = trueRate !== null && trueRate !== undefined ? trueRate * 100 : null;

  const maxPct = Math.min(
    100,
    Math.max(70, Math.ceil(Math.max(repPct, ciHi, truthPct ?? 0) / 10) * 10 + 10)
  );
  const x = (pct: number) => pad.left + (pct / maxPct) * plotW;
  const ticks = [0, 20, 40, 60, 80, 100].filter((t) => t <= maxPct);

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto"
      role="img"
      aria-label="What they claimed versus what is physically possible"
    >
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={x(t)}
            y1={pad.top}
            x2={x(t)}
            y2={h - pad.bottom}
            stroke={t === 0 ? INK : GRID}
            strokeWidth={t === 0 ? 1.2 : 1}
            strokeDasharray={t === 0 ? undefined : '2 3'}
          />
          <text
            x={x(t)}
            y={h - pad.bottom + 17}
            textAnchor="middle"
            fill={MUTED}
            className="font-mono text-[10.5px]"
          >
            {t}%
          </text>
        </g>
      ))}

      {/* Reported Bar */}
      <text
        x={pad.left - 12}
        y={pad.top + 32}
        textAnchor="end"
        fill={INK}
        className="text-[12px] font-medium"
      >
        What they claimed
      </text>
      <rect
        x={x(0)}
        y={pad.top + 14}
        width={Math.max(2, x(repPct) - x(0))}
        height={28}
        rx={4}
        fill={DESIGN_TOKENS.colors.reported}
      />
      <text
        x={x(repPct) + 8}
        y={pad.top + 32}
        fill={INK}
        className="font-mono text-[12px] font-semibold"
      >
        {repPct.toFixed(1)}%
      </text>

      {/* Adjusted Bar + 90% CI Whisker */}
      <text
        x={pad.left - 12}
        y={pad.top + 92}
        textAnchor="end"
        fill={INK}
        className="text-[12px] font-medium"
      >
        Honest guess
      </text>
      <rect
        x={x(0)}
        y={pad.top + 74}
        width={Math.max(2, x(adjPct) - x(0))}
        height={28}
        rx={4}
        fill={FOREST}
      />
      {/* Whisker range */}
      <line
        x1={x(ciLo)}
        y1={pad.top + 88}
        x2={x(ciHi)}
        y2={pad.top + 88}
        stroke={INK}
        strokeWidth={2}
      />
      <line x1={x(ciLo)} y1={pad.top + 80} x2={x(ciLo)} y2={pad.top + 96} stroke={INK} strokeWidth={2} />
      <line x1={x(ciHi)} y1={pad.top + 80} x2={x(ciHi)} y2={pad.top + 96} stroke={INK} strokeWidth={2} />
      <text
        x={x(ciHi) + 8}
        y={pad.top + 92}
        fill={FOREST}
        className="font-mono text-[12px] font-semibold"
      >
        {adjPct.toFixed(1)}% ± {adjusted.plusMinusPctPoints.toFixed(1)}
      </text>

      {/* Hidden Synthetic Ground Truth Reference Line */}
      {truthPct !== null && (
        <g>
          <line
            x1={x(truthPct)}
            y1={pad.top - 8}
            x2={x(truthPct)}
            y2={h - pad.bottom + 2}
            stroke={COBALT}
            strokeWidth={1.8}
            strokeDasharray="4 3"
          />
          <text
            x={x(truthPct)}
            y={pad.top - 12}
            textAnchor="middle"
            fill={COBALT}
            className="font-mono text-[10.5px] font-semibold"
          >
            Real rate {truthPct.toFixed(1)}%
          </text>
        </g>
      )}
    </svg>
  );
};

// ---------------------------------------------------------------------------
// 2. Mixture Posterior Histogram (Interactive Hover Bin Inspection)
// ---------------------------------------------------------------------------

export const PosteriorHistogramChart: React.FC<{
  adjusted: AdjustedRateResult;
  trueRate?: number | null;
}> = ({ adjusted, trueRate }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const w = 520;
  const h = 204;
  const pad = { top: 28, right: 20, bottom: 34, left: 52 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const bins = adjusted.histogram;
  const minPct = bins.length > 0 ? bins[0].startPct : 0;
  const maxPct = bins.length > 0 ? bins[bins.length - 1].endPct : 100;
  const maxDensity = Math.max(0.05, ...bins.map((b) => b.density));

  const x = (pct: number) =>
    pad.left + ((pct - minPct) / Math.max(1, maxPct - minPct)) * plotW;
  const y = (d: number) => pad.top + plotH - (d / maxDensity) * plotH;

  const repPct = adjusted.reportedRate * 100;
  const ciLo = adjusted.ciLow90 * 100;
  const ciHi = adjusted.ciHigh90 * 100;
  const truthPct = trueRate !== null && trueRate !== undefined ? trueRate * 100 : null;
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => minPct + f * (maxPct - minPct));

  const hovered = hoveredIdx !== null ? bins[hoveredIdx] : null;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs text-[#57534E] min-h-[18px]">
        <span className="font-mono text-[11px]">
          {hovered
            ? `${hovered.startPct.toFixed(1)}–${hovered.endPct.toFixed(1)}% · ${hovered.count.toLocaleString()} sims (${((hovered.count / 20000) * 100).toFixed(1)}%)`
            : `Likely range: ${ciLo.toFixed(1)}% to ${ciHi.toFixed(1)}%`}
        </span>
        <span className="font-mono text-[11px] font-medium text-[#1B5E3A]">
          Best guess {(adjusted.medianRate * 100).toFixed(1)}%
        </span>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto"
        role="img"
        aria-label="Where the real recycling rate likely sits"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {/* 90% CI band */}
        <rect
          x={Math.max(pad.left, x(ciLo))}
          y={pad.top}
          width={Math.max(2, Math.min(w - pad.right, x(ciHi)) - Math.max(pad.left, x(ciLo)))}
          height={plotH}
          rx={4}
          fill={DESIGN_TOKENS.colors.bandFill}
        />

        {/* Ink baseline */}
        <line x1={pad.left} y1={pad.top + plotH} x2={w - pad.right} y2={pad.top + plotH} stroke={INK} strokeWidth={1.2} />

        {/* Histogram bars */}
        {bins.map((b, i) => {
          const bx = x(b.startPct);
          const bw = Math.max(1.5, x(b.endPct) - bx - 1);
          const bh = (b.density / maxDensity) * plotH;
          const inCi = b.midPct >= ciLo && b.midPct <= ciHi;
          const isHover = hoveredIdx === i;
          return (
            <rect
              key={i}
              x={bx}
              y={y(b.density)}
              width={bw}
              height={bh}
              rx={2}
              fill={inCi ? FOREST : '#A8A29E'}
              opacity={isHover ? 1 : inCi ? 0.86 : 0.45}
              stroke={isHover ? INK : 'none'}
              strokeWidth={isHover ? 1.2 : 0}
              className="cursor-crosshair"
              onMouseEnter={() => setHoveredIdx(i)}
            />
          );
        })}

        {/* Reported claim line */}
        <line
          x1={x(repPct)}
          y1={pad.top - 4}
          x2={x(repPct)}
          y2={pad.top + plotH}
          stroke={VERMILION}
          strokeWidth={1.8}
          strokeDasharray="4 3"
        />
        <text
          x={Math.min(w - pad.right - 2, x(repPct))}
          y={pad.top - 9}
          textAnchor={x(repPct) > w - 120 ? 'end' : 'middle'}
          fill={VERMILION}
          className="font-mono text-[10.5px] font-semibold"
        >
          Claimed {repPct.toFixed(1)}%
        </text>

        {/* Hidden truth line */}
        {truthPct !== null && truthPct >= minPct && truthPct <= maxPct && (
          <line
            x1={x(truthPct)}
            y1={pad.top}
            x2={x(truthPct)}
            y2={pad.top + plotH}
            stroke={COBALT}
            strokeWidth={1.8}
          />
        )}

        {xTicks.map((t, i) => (
          <text
            key={i}
            x={x(t)}
            y={h - pad.bottom + 17}
            textAnchor="middle"
            fill={MUTED}
            className="font-mono text-[10.5px]"
          >
            {t.toFixed(1)}%
          </text>
        ))}
        <text x={pad.left - 8} y={pad.top + 8} textAnchor="end" fill={MUTED} className="font-mono text-[9.5px]">
          Odds
        </text>
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 3. Monthly Mass-Balance Residual Chart (Interactive Hover per Month)
// ---------------------------------------------------------------------------

export const MassBalanceMonthlyChart: React.FC<{
  rows: MonthlyResidualEvidence[];
}> = ({ rows }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const w = 640;
  const h = 225;
  const pad = { top: 22, right: 18, bottom: 38, left: 54 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const vals = rows.map((r) => r.residual * 100);
  const minY = Math.min(-10, Math.floor(Math.min(...vals, -8) / 5) * 5);
  const maxY = Math.max(10, Math.ceil(Math.max(...vals, 6) / 5) * 5);

  const y = (pct: number) =>
    pad.top + plotH - ((pct - minY) / Math.max(1, maxY - minY)) * plotH;
  const stepX = plotW / Math.max(1, rows.length);

  const envHi = (MASS_BALANCE_NULL.mean + 2 * MASS_BALANCE_NULL.monthSd) * 100;
  const envLo = (MASS_BALANCE_NULL.mean - 2 * MASS_BALANCE_NULL.monthSd) * 100;
  const violLine = MASS_BALANCE_NULL.violationThreshold * 100;

  const yTicks = [minY, 0, Math.round(maxY / 2), maxY].filter(
    (v, idx, arr) => arr.indexOf(v) === idx
  );

  const hovered = hoveredIdx !== null ? rows[hoveredIdx] : null;

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#57534E] min-h-[18px]">
        {hovered ? (
          <span className="text-[#111111]">
            <strong>{hovered.month}</strong> · Difference{' '}
            <span className={hovered.isViolation ? 'text-[#C8281F] font-semibold' : 'text-[#1B5E3A] font-semibold'}>
              {hovered.residual >= 0 ? '+' : ''}
              {(hovered.residual * 100).toFixed(1)}%
            </span>{' '}
            ({Math.round(hovered.unexplainedTons).toLocaleString()} t mystery · Out {Math.round(hovered.shipped_t).toLocaleString()} t + Trash {Math.round(hovered.residue_t).toLocaleString()} t vs In {Math.round(hovered.inbound_t).toLocaleString()} t)
          </span>
        ) : (
          <span>Hover any month for the receipt check</span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto"
        role="img"
        aria-label="Monthly mass-balance check chart"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {/* Honest physical shrink band */}
        <rect
          x={pad.left}
          y={y(envHi)}
          width={plotW}
          height={Math.max(2, y(envLo) - y(envHi))}
          fill={DESIGN_TOKENS.colors.bandFill}
        />

        {yTicks.map((t) => (
          <g key={t}>
            <line
              x1={pad.left}
              y1={y(t)}
              x2={w - pad.right}
              y2={y(t)}
              stroke={t === 0 ? INK : GRID}
              strokeWidth={t === 0 ? 1.2 : 1}
              strokeDasharray={t === 0 ? undefined : '2 3'}
            />
            <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" fill={MUTED} className="font-mono text-[10.5px]">
              {t > 0 ? `+${t}%` : `${t}%`}
            </text>
          </g>
        ))}

        {/* +3% violation rule */}
        <line
          x1={pad.left}
          y1={y(violLine)}
          x2={w - pad.right}
          y2={y(violLine)}
          stroke={VERMILION}
          strokeWidth={1.2}
          strokeDasharray="4 3"
        />
        <text x={w - pad.right - 2} y={y(violLine) - 5} textAnchor="end" fill={VERMILION} className="font-mono text-[10px]">
          Red flag line (+3.0%)
        </text>

        {rows.map((r, i) => {
          const pct = r.residual * 100;
          const bx = pad.left + i * stepX + stepX * 0.18;
          const bw = stepX * 0.64;
          const yZero = y(0);
          const yVal = y(pct);
          const barY = Math.min(yZero, yVal);
          const barH = Math.max(2, Math.abs(yVal - yZero));
          const isHover = hoveredIdx === i;
          return (
            <g
              key={r.month}
              className="cursor-crosshair"
              onMouseEnter={() => setHoveredIdx(i)}
            >
              <rect x={pad.left + i * stepX} y={pad.top} width={stepX} height={plotH} fill="transparent" />
              <rect
                x={bx}
                y={barY}
                width={bw}
                height={barH}
                rx={3}
                fill={r.isViolation ? VERMILION : FOREST}
                opacity={isHover ? 1 : 0.88}
                stroke={isHover ? INK : 'none'}
                strokeWidth={isHover ? 1.4 : 0}
              />
              <text
                x={bx + bw / 2}
                y={h - pad.bottom + 16}
                textAnchor="middle"
                fill={isHover ? INK : MUTED}
                className={`font-mono text-[10px] ${isHover ? 'font-bold' : ''}`}
              >
                {r.month.slice(5)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 4. Shipped Tons per Month with Suspect Duplicates Highlighted (Interactive)
// ---------------------------------------------------------------------------

export const ShippedDuplicatesChart: React.FC<{
  rows: MonthlyResidualEvidence[];
  suspectTonsByMonth: Record<string, number>;
}> = ({ rows, suspectTonsByMonth }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const w = 640;
  const h = 205;
  const pad = { top: 18, right: 18, bottom: 34, left: 56 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const maxTons = Math.max(100, ...rows.map((r) => r.shipped_t)) * 1.12;
  const y = (t: number) => pad.top + plotH - (t / maxTons) * plotH;
  const stepX = plotW / Math.max(1, rows.length);

  const hovered = hoveredIdx !== null ? rows[hoveredIdx] : null;
  const hoveredDup = hovered ? suspectTonsByMonth[hovered.month] ?? 0 : 0;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-[#57534E] min-h-[18px]">
        {hovered ? (
          <span className="text-[#111111]">
            <strong>{hovered.month}</strong> · Shipped {Math.round(hovered.shipped_t).toLocaleString()} t · Suspected clones{' '}
            <span className={hoveredDup > 0 ? 'text-[#A65E00] font-semibold' : ''}>
              {Math.round(hoveredDup).toLocaleString()} t
            </span>
          </span>
        ) : (
          <span>Hover any month to inspect truckloads vs. clones</span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto"
        role="img"
        aria-label="Monthly shipped tonnage with suspect clones highlighted"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {[0, 0.5, 1].map((frac) => {
          const val = maxTons * frac;
          return (
            <g key={frac}>
              <line
                x1={pad.left}
                y1={y(val)}
                x2={w - pad.right}
                y2={y(val)}
                stroke={frac === 0 ? INK : GRID}
                strokeWidth={frac === 0 ? 1.2 : 1}
                strokeDasharray={frac === 0 ? undefined : '2 3'}
              />
              <text x={pad.left - 8} y={y(val) + 4} textAnchor="end" fill={MUTED} className="font-mono text-[10px]">
                {Math.round(val).toLocaleString()}
              </text>
            </g>
          );
        })}

        {rows.map((r, i) => {
          const dupT = Math.min(r.shipped_t, suspectTonsByMonth[r.month] ?? 0);
          const cleanT = Math.max(0, r.shipped_t - dupT);
          const bx = pad.left + i * stepX + stepX * 0.2;
          const bw = stepX * 0.6;
          const cleanH = (cleanT / maxTons) * plotH;
          const dupH = (dupT / maxTons) * plotH;
          const isHover = hoveredIdx === i;
          return (
            <g
              key={r.month}
              className="cursor-crosshair"
              onMouseEnter={() => setHoveredIdx(i)}
            >
              <rect x={pad.left + i * stepX} y={pad.top} width={stepX} height={plotH} fill="transparent" />
              <rect
                x={bx}
                y={pad.top + plotH - cleanH}
                width={bw}
                height={cleanH}
                rx={3}
                fill={DESIGN_TOKENS.colors.reported}
                opacity={isHover ? 1 : 0.85}
              />
              {dupH > 0.5 && (
                <rect
                  x={bx}
                  y={pad.top + plotH - cleanH - dupH}
                  width={bw}
                  height={dupH}
                  rx={2}
                  fill={OCHRE}
                  stroke={isHover ? INK : 'none'}
                  strokeWidth={1.2}
                />
              )}
              <text
                x={bx + bw / 2}
                y={h - pad.bottom + 16}
                textAnchor="middle"
                fill={isHover ? INK : MUTED}
                className={`font-mono text-[10px] ${isHover ? 'font-bold' : ''}`}
              >
                {r.month.slice(5)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 5. Digit Distribution Chart (Benford First-Digit OR Last-Digit Uniformity)
// ---------------------------------------------------------------------------

export const DigitDistributionChart: React.FC<{
  bins: DigitBin[];
  mode: 'benford' | 'last_digit';
  highlightZeroFive?: boolean;
}> = ({ bins, mode, highlightZeroFive = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const w = 500;
  const h = 205;
  const pad = { top: 18, right: 16, bottom: 32, left: 44 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const maxShare =
    Math.max(
      mode === 'benford' ? 0.36 : 0.25,
      ...bins.map((b) => Math.max(b.observedShare, b.expectedShare))
    ) * 1.1;

  const y = (s: number) => pad.top + plotH - (s / maxShare) * plotH;
  const stepX = plotW / Math.max(1, bins.length);

  const linePoints = bins
    .map((b, i) => `${pad.left + i * stepX + stepX / 2},${y(b.expectedShare)}`)
    .join(' ');

  const hovered = hoveredIdx !== null ? bins[hoveredIdx] : null;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-[#57534E] min-h-[18px]">
        {hovered ? (
          <span className="text-[#111111]">
            Digit <strong>{hovered.digit}</strong>: saw {(hovered.observedShare * 100).toFixed(1)}% ({hovered.observedCount}) vs normal {(hovered.expectedShare * 100).toFixed(1)}%
          </span>
        ) : (
          <span>
            {mode === 'benford'
              ? "Bars = what we saw · Line = Benford's natural curve"
              : 'Bars = what we saw · Dashed line = fair 10% each'}
          </span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto"
        role="img"
        aria-label={mode === 'benford' ? 'Benford first-digit distribution' : 'Last-digit uniformity distribution'}
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {[0, 0.1, 0.2, 0.3, 0.4]
          .filter((t) => t <= maxShare)
          .map((t) => (
            <g key={t}>
              <line
                x1={pad.left}
                y1={y(t)}
                x2={w - pad.right}
                y2={y(t)}
                stroke={t === 0 ? INK : GRID}
                strokeWidth={t === 0 ? 1.2 : 1}
                strokeDasharray={t === 0 ? undefined : '2 3'}
              />
              <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" fill={MUTED} className="font-mono text-[10px]">
                {Math.round(t * 100)}%
              </text>
            </g>
          ))}

        {bins.map((b, i) => {
          const bx = pad.left + i * stepX + stepX * 0.18;
          const bw = stepX * 0.64;
          const bh = (b.observedShare / maxShare) * plotH;
          const isZeroFive = highlightZeroFive && (b.digit === 0 || b.digit === 5);
          const isHover = hoveredIdx === i;
          return (
            <g
              key={b.digit}
              className="cursor-crosshair"
              onMouseEnter={() => setHoveredIdx(i)}
            >
              <rect x={pad.left + i * stepX} y={pad.top} width={stepX} height={plotH} fill="transparent" />
              <rect
                x={bx}
                y={y(b.observedShare)}
                width={bw}
                height={Math.max(1, bh)}
                rx={3}
                fill={isZeroFive ? VERMILION : FOREST}
                opacity={isHover ? 1 : 0.82}
                stroke={isHover ? INK : 'none'}
                strokeWidth={isHover ? 1.3 : 0}
              />
              <text
                x={bx + bw / 2}
                y={h - pad.bottom + 16}
                textAnchor="middle"
                fill={isHover ? INK : MUTED}
                className={`font-mono text-[11px] ${isHover ? 'font-bold' : ''}`}
              >
                {b.digit}
              </text>
            </g>
          );
        })}

        <polyline
          fill="none"
          stroke={INK}
          strokeWidth={1.8}
          strokeDasharray={mode === 'last_digit' ? '5 4' : undefined}
          points={linePoints}
        />
        {mode === 'benford' &&
          bins.map((b, i) => (
            <circle
              key={b.digit}
              cx={pad.left + i * stepX + stepX / 2}
              cy={y(b.expectedShare)}
              r={3}
              fill={INK}
            />
          ))}
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 6. Horizontal Log-Odds Feature Contribution Chart
// ---------------------------------------------------------------------------

export const FeatureContributionsChart: React.FC<{
  contributions: FeatureContribution[];
  priorShiftLogOdds: number;
}> = ({ contributions, priorShiftLogOdds }) => {
  const rows = [
    ...contributions.map((c) => ({ label: c.label, val: c.logOddsDelta })),
    { label: 'Skepticism baseline shift', val: priorShiftLogOdds },
  ];

  const w = 640;
  const rowH = 36;
  const pad = { top: 14, right: 64, bottom: 26, left: 230 };
  const h = pad.top + pad.bottom + rows.length * rowH;
  const plotW = w - pad.left - pad.right;

  const maxAbs = Math.max(3, ...rows.map((r) => Math.abs(r.val))) * 1.15;
  const x = (v: number) => pad.left + ((v + maxAbs) / (2 * maxAbs)) * plotW;
  const xZero = x(0);

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto"
      role="img"
      aria-label="What pushed the BS meter up or down"
    >
      <line x1={xZero} y1={pad.top - 4} x2={xZero} y2={h - pad.bottom} stroke={INK} strokeWidth={1.2} />

      {rows.map((r, i) => {
        const cy = pad.top + i * rowH + rowH / 2;
        const xVal = x(r.val);
        const bx = Math.min(xZero, xVal);
        const bw = Math.max(2, Math.abs(xVal - xZero));
        const pos = r.val >= 0;
        return (
          <g key={r.label}>
            <text x={pad.left - 12} y={cy + 4} textAnchor="end" fill={INK} className="text-[12px]">
              {r.label}
            </text>
            <rect x={bx} y={cy - 9} width={bw} height={18} rx={3} fill={pos ? VERMILION : FOREST} opacity={0.88} />
            <text
              x={pos ? xVal + 6 : xVal - 6}
              y={cy + 4}
              textAnchor={pos ? 'start' : 'end'}
              fill={INK}
              className="font-mono text-[11px] font-medium"
            >
              {r.val >= 0 ? `+${r.val.toFixed(2)}` : r.val.toFixed(2)}
            </text>
          </g>
        );
      })}

      <text x={xZero} y={h - 6} textAnchor="middle" fill={MUTED} className="font-mono text-[10px]">
        0.0 neutral
      </text>
    </svg>
  );
};

// ---------------------------------------------------------------------------
// 7. Calibration Reliability Curve (Interactive Hover per Probability Bin)
// ---------------------------------------------------------------------------

export const ReliabilityCurveChart: React.FC<{
  bins: ReliabilityBin[];
}> = ({ bins }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const w = 440;
  const h = 256;
  const pad = { top: 18, right: 22, bottom: 42, left: 50 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const x = (p: number) => pad.left + p * plotW;
  const y = (p: number) => pad.top + plotH - p * plotH;

  const active = bins.filter((b) => b.count > 0);
  const poly = active.map((b) => `${x(b.meanPredicted)},${y(b.empiricalRate)}`).join(' ');
  const hovered = hoveredIdx !== null ? active[hoveredIdx] : null;

  return (
    <div>
      <div className="mb-1.5 font-mono text-[11px] text-[#57534E] min-h-[18px]">
        {hovered
          ? `${hovered.count} cities: predicted ${(hovered.meanPredicted * 100).toFixed(1)}% vs actually shady ${(hovered.empiricalRate * 100).toFixed(1)}%`
          : 'Dashed diagonal = bullseye calibration · Hover any dot'}
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto"
        role="img"
        aria-label="How closely the risk score matches reality"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line
              x1={pad.left}
              y1={y(t)}
              x2={w - pad.right}
              y2={y(t)}
              stroke={t === 0 ? INK : GRID}
              strokeDasharray={t === 0 ? undefined : '2 3'}
            />
            <line
              x1={x(t)}
              y1={pad.top}
              x2={x(t)}
              y2={pad.top + plotH}
              stroke={t === 0 ? INK : GRID}
              strokeDasharray={t === 0 ? undefined : '2 3'}
            />
            <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" fill={MUTED} className="font-mono text-[10px]">
              {Math.round(t * 100)}%
            </text>
            <text x={x(t)} y={pad.top + plotH + 16} textAnchor="middle" fill={MUTED} className="font-mono text-[10px]">
              {Math.round(t * 100)}%
            </text>
          </g>
        ))}

        <line
          x1={x(0)}
          y1={y(0)}
          x2={x(1)}
          y2={y(1)}
          stroke={MUTED}
          strokeWidth={1.4}
          strokeDasharray="5 4"
        />

        <polyline fill="none" stroke={FOREST} strokeWidth={2.2} points={poly} />
        {active.map((b, i) => {
          const isHover = hoveredIdx === i;
          return (
            <circle
              key={i}
              cx={x(b.meanPredicted)}
              cy={y(b.empiricalRate)}
              r={Math.min(7.5, Math.max(3.8, Math.sqrt(b.count) * 0.45)) + (isHover ? 1.5 : 0)}
              fill={isHover ? INK : FOREST}
              stroke="#FAF9F6"
              strokeWidth={1.5}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
            />
          );
        })}

        <text x={pad.left + plotW / 2} y={h - 6} textAnchor="middle" fill={MUTED} className="text-[11px]">
          Our Predicted Risk
        </text>
        <text
          x={14}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
          fill={MUTED}
          className="text-[11px]"
        >
          Actual Fraud Rate
        </text>
      </svg>
    </div>
  );
};
