# The Honest Recycling Rate

**Built for Arbiter Hacks V1 — Theme Track: Rethinking Waste**

Because 100 tons of trash can't magically turn into 120 tons of recycling: **The Honest Recycling Rate** is a statistical lie detector for municipal recycling reports that checks physical mass conservation, catches duplicate scale tickets, and flags fabricated digits. It outputs a calibrated **Reconciliation Risk Score** and rebuilds a **credibility-adjusted recycling rate with a 90% credible interval**.

> **Default Headline Demo (`seed = 7`, pop. `142,000`, `+41%` phantom shipments):**
> **61.1% reported** vs. **43.0% ± 1.8 adjusted** (`90% CI [41.1%, 44.7%]`) — **Risk Score: 100.0 / 100 (`Critical`)** — **16,374 t unexplained** (capturing the hidden synthetic true rate of **43.3%** inside the 90% interval).

---

## How It Works

### 1. Three-Layer Statistical Engine (`src/engine/*`)

All forensic math runs deterministically in TypeScript with zero external ML black boxes:

- **Layer 1 — Physical Mass Balance (`detectors.ts`)**: Evaluates the monthly residual $r_t = (\text{shipped}_t + \text{residue}_t - \text{inbound}_t) / \text{inbound}_t$ against a physical shrink null distribution (mean $-2.75\%$, monthly SD $2.5\%$, facility SD $1.1\%$, violation cutoff $+3.0\%$). You cannot ship more recycled bales + residue out the back door than rolled across the inbound weighbridge.
- **Layer 2 — Duplicate & Clone Load Scanner (`detectors.ts`)**: Scans weighbridge ledgers for repeated ticket numbers as well as same-buyer, same-material, same-day pairs within $\pm 0.1\%$ weight tolerance—catching exact copies, re-ticketed loads, and jittered duplicates.
- **Layer 3 — Digit Forensics (`detectors.ts`)**:
  - **Benford's Law (Nigrini MAD)**: Runs **strictly on commercial account weigh-ins** spanning multiple orders of magnitude (highway axle limits cluster honest semi-trailers near ~41,000 lb, so trucks are excluded to avoid false positives).
  - **Last-Digit Uniformity ($\chi^2$)**: Runs across all scale weights ($n \ge 100$) to spot human rounding and terminal `0` / `5` digit heaping.
- **Calibrated Risk & Two-Branch Posterior (`model.ts`, `adjust.ts`, `audit.ts`)**:
  - A **from-scratch ridge-regularized logistic regression (IRLS)** scores 5 standardized features (plus a 2-feature monthly-only fallback when no ledger is provided) with an exact Bayesian prior-prevalence logit shift.
  - A **20,000-draw two-branch mixture posterior** blends the published rate with a physical inbound rebuild weighted by the calibrated fraud probability $p$, keeping honest cities untouched while pulling inflated reports back to physical reality.
- **Deterministic Fraud Simulator & CSV Validator (`generator.ts`, `schema.ts`)**: Uses isolated RNG streams per fraud mechanism so toggling phantom shipments, double counting, or digit manipulation never mutates the underlying honest baseline; also accepts uploaded monthly/ledger CSVs with header normalization and blank template downloads.

### 2. Interactive 3D MRF Facility Digital Twin (`src/scene/*` & `src/components/FacilityScene3D.tsx`)

- Built with Three.js (`OrbitControls`, `RoomEnvironment`, procedural PBR textures in `src/scene/textures.ts`, and architectural facility models in `src/scene/models.ts`).
- Visualizes the live 12-month material flow across an **Inbound Scale**, **Sorting Hall & Residue Bay**, and **Outbound Scale Spur**.
- When phantom shipments or duplicate loads are active, translucent **red ghost trailers** appear on the outbound phantom spur bypassing the inbound scale, and **amber duplicate trailers** shadow real outbound trucks—tying the statistical `z`-score and unexplained tonnage directly to physical plant geometry.

---

## Synthetic Validation Benchmarks

Trained on **900 synthetic cities** (`scripts/trainAndEvaluate.ts` → `src/engine/pretrainedArtifacts.json`) and evaluated across **2,000 unseen held-out synthetic cities** across three regimes:

| Held-Out Regime | Cities ($n$) | Precision | Recall | F1 | AUROC | FPR | Brier | ECE | 90% CI Coverage | MAE (Reported → Adjusted) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Balanced (50% prevalence)** | 600 | 0.997 | 0.990 | 0.993 | 0.9999 | 0.0033 | 0.0054 | 0.0261 | 95.0% | 2.23 pts → **0.26 pts** |
| **Low-Prevalence (10%, prior-shifted)** | 900 | 1.000 | 0.878 | 0.935 | 0.9996 | 0.0000 | 0.0079 | 0.0107 | 99.3% | 0.40 pts → **0.07 pts** |
| **Stress Test (1.6× operational noise)** | 500 | 0.996 | 0.984 | 0.990 | 0.9996 | 0.0040 | 0.0098 | 0.0356 | 93.8% | 2.21 pts → **0.29 pts** |

> **Synthetic-Data Honesty Disclosure:** All benchmark cities, injected fraud regimes, and evaluation metrics come from a deterministic synthetic generator built on published-style engineering assumptions—**not** audited real-city disclosures. Reported accuracy represents an upper bound on real-world municipal performance.

---

## Running & Testing Locally

**Prerequisites:** Node.js 20+

```bash
# 1. Install dependencies
npm install

# 2. Run all 38 deterministic engine, detector, IRLS, schema, and pipeline unit tests
npx tsx --test src/engine/engine.test.ts

# 3. Start the interactive app at http://localhost:3000
npm run dev
```

Additional useful checks:

```bash
npm run lint     # TypeScript typecheck (tsc --noEmit)
npm run build    # Production bundle into dist/
```

---

## Project Summary (Devpost-Ready)

Cities and recycling facilities publish annual recycling rates that routinely go unaudited—leaving phantom shipments, double-counted scale tickets, and hand-rounded estimates unchecked. **The Honest Recycling Rate** acts as a statistical lie detector for municipal recycling reports by combining physical mass-balance conservation, ticket-level duplicate detection, and Benford/terminal-digit forensics inside a calibrated ridge logistic model and 20,000-draw mixture posterior, paired with an interactive 3D facility digital twin. Across 2,000 unseen synthetic cities, it achieves **0.9999 AUROC** on balanced held-out tests and cuts recycling-rate estimation error by **88%** (from 2.23 pts to 0.26 pts MAE), while clearly disclosing all benchmarks as synthetic upper bounds.
