# ♻️ The Honest Recycling Rate

**Built for ForgeHacks December 2026 — Track: `AI for Social Good`**

**Live App:** https://honest-recycling-rate.vercel.app/  
**Repository:** https://github.com/mrsuhan34-debug/honest-recycling-rate  
**License:** MIT  
**Stack:** `React 19` · `TypeScript` · `Vite` · `Tailwind CSS` · `Three.js` · `Gemini API (server-side)`  
**Quality:** `52 / 52` unit tests passing · Zero TypeScript errors · Zero external ML black boxes

> **Because 100 tons of trash can't magically turn into 120 tons of recycling.**  
> **The Honest Recycling Rate** is a statistical lie detector and civic audit workbench for municipal recycling reports. It catches phantom outbound shipments, duplicate scale tickets, and fabricated digits—then translates the gap into **climate emissions, public-budget exposure, printable City Council briefs, FOIA requests, and vendor audit notices**.

---

## 🔥 Headline Audit Demo (`seed = 7`, pop. `142,000`, `+41%` phantom shipments)

| Claimed Rate | Honest Adjusted Rate | Risk Score | Unexplained Tonnage | Hidden True Rate |
| :---: | :---: | :---: | :---: | :---: |
| ~~`61.1%`~~ | **`43.0% ± 1.8`** (`90% CI: 41.1%–44.7%`) | **`100.0 / 100`** (`Critical`) | **`16,374 t`** (`z = 23.75`) | **`43.3%`** *(inside 90% CI)* |

> [!IMPORTANT]
> **All 12 out of 12 months** violate physical mass-balance limits—even though the faked data's Benford (`MAD = 0.0082`) and last-digit (`χ² = 6.2`) scores look completely innocent. **You can't fake your way past conservation of mass.**

---

## 🚀 What's New in the ForgeHacks Edition (`Dec 21–24, 2026`)

> [!NOTE]
> **Transparent Build Disclosure:** This submission builds on top of a prior deterministic base (`src/engine/*` 3-layer statistical engine and `src/scene/*` Three.js 3D MRF digital twin). All **5 major AI, civic-action, and usability upgrades** below were added specifically during **ForgeHacks December 2026** without modifying the core engine or 3D scene.

| # | New ForgeHacks Feature | What It Does |
| :-: | :--- | :--- |
| **1** | **Grounded AI Audit Memo Generator** | Turns live audit metrics into a crisp 1-page City Council Brief with Executive Verdict, Key Evidence, Prioritized Audit Checklist, and synthetic disclosure. |
| **2** | **Interactive "Ask the Ledger" Q&A** | Live chat panel inside both `Audit` and `Raw Data` views answering questions with **exact figures and real ticket IDs** from all `5,821` rows—zero hallucinated numbers. |
| **3** | **Climate & Public-Budget Impact Translator** | Converts `unexplained_tons` and material mix into illustrative EPA WARM–style CO₂e avoided and adjustable `$/ton` taxpayer/diversion-credit exposure (gated so honest cities never trigger false alarms). |
| **4** | **Multi-Audience Draft Switcher + Evidence Packet** | 3-way switch (`Council Brief` \| `FOIA Request` \| `Vendor Notice`) drafting ready-to-send civic letters citing exact worst months & duplicate ticket pairs—plus **Flagged Evidence CSV** download and **1-page Print / PDF** layout via `@media print`. |
| **5** | **Smart CSV Column Mapper** | Auto-maps messy municipal exports with unrecognized headers and mixed units (`lbs`, `MT`, `kg`, `short tons`) via a confirm-before-audit bar with live Row 1 conversion previews and a one-click **`Try Messy Sample CSV`** button. |

---

## 🧠 System Architecture

```mermaid
flowchart LR
    A["Monthly & Weighbridge CSV"] --> M["Smart CSV Mapper (AI / Alias)"]
    M --> B["Layer 1: Mass Balance"]
    M --> C["Layer 2: Clone Load Scanner"]
    M --> D["Layer 3: Digit Forensics"]
    B --> E["From-Scratch IRLS Logistic Model"]
    C --> E
    D --> E
    E --> F["Calibrated Risk Score (0-100)"]
    F --> G["20,000-Draw Mixture Posterior"]
    G --> H["Honest Rate +/- 90% CI"]
    H --> I["Climate & Budget Impact"]
    H --> J["AI Audit Memo / FOIA / Vendor"]
    H --> K["Ask the Ledger Q&A"]
    B --> L["3D MRF Digital Twin (Three.js)"]
    C --> L
```

---

## 🛡️ Security, Grounding & Honesty Guarantees

> [!TIP]
> Every AI endpoint is engineered for **zero-bluff reliability**: if `GEMINI_API_KEY` is configured on the server, responses run live through Gemini; when offline or unconfigured, every tool falls back cleanly to a deterministic grounded local engine.

- **Server-side API key isolation:** Gemini credentials stay strictly on the backend—never exposed in the browser bundle or UI.
- **Strict input validation:** `/api/ai/memo` allows only `"council"`, `"foia"`, or `"vendor"` (HTTP `400` on invalid values) and validates numeric fields; `/api/ai/map-columns` rejects hallucinated/duplicate mappings and invalid units.
- **Truthful labeling:** Every generated output explicitly states whether it came from **Gemini** or the **local grounded engine** (never masking offline output as AI-generated).
- **Safe rendering & CSV hardening:** All AI outputs render strictly as plain React text (no raw HTML injection), and exported CSV cells neutralize leading formula characters (`=`, `+`, `-`, `@`, tab, CR).

---

## 📊 Synthetic Validation Benchmarks

Trained on **900 synthetic cities** (`scripts/trainAndEvaluate.ts`) and evaluated across **2,000 unseen held-out synthetic cities** across three regimes:

| Held-Out Regime | Cities (`n`) | Precision | Recall | F1 | AUROC | FPR | Brier | ECE | 90% CI Cov. | MAE (Before → After) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Balanced (50% prev.)** | 600 | 0.997 | 0.990 | 0.993 | **0.9999** | 0.0033 | 0.0054 | 0.0261 | 95.0% | `2.23` → **`0.26 pts`** |
| **Low-Prevalence (10%)** | 900 | 1.000 | 0.878 | 0.935 | **0.9996** | 0.0000 | 0.0079 | 0.0107 | 99.3% | `0.40` → **`0.07 pts`** |
| **Stress Test (1.6× noise)** | 500 | 0.996 | 0.984 | 0.990 | **0.9996** | 0.0040 | 0.0098 | 0.0356 | 93.8% | `2.21` → **`0.29 pts`** |

> [!WARNING]
> **Synthetic-Data Honesty Disclosure:** All benchmark cities, injected fraud regimes, and evaluation metrics come from a deterministic synthetic generator built on published-style engineering assumptions—**not** audited real-city disclosures. Climate/budget figures likewise use illustrative published-style assumptions and represent upper-bound estimates.

---

<details>
<summary><b>🔬 Deep Dive: Three-Layer Statistical Engine & 3D Twin</b></summary>

- **Layer 1 — Physical Mass Balance (`detectors.ts`):** Evaluates monthly residual `(shipped + residue - inbound) / inbound` against a physical moisture-shrink null (`mean -2.75%`, `monthly SD 2.5%`, `facility SD 1.1%`, violation cutoff `+3.0%`).
- **Layer 2 — Duplicate & Clone Load Scanner (`detectors.ts`):** Detects repeated ticket numbers and same-buyer, same-material, same-day pairs within `±0.1%` weight tolerance (exact copies, re-ticketed loads, and jittered duplicates).
- **Layer 3 — Digit Forensics (`detectors.ts`):**
  - *Benford's Law (Nigrini MAD):* Runs strictly on commercial account weigh-ins spanning multiple orders of magnitude (highway axle limits cluster semi-trailers near ~41,000 lb, so trucks are excluded to avoid false positives).
  - *Last-Digit Uniformity (`χ²`):* Runs across all scale weights (`n >= 100`) to detect human rounding and `0` / `5` terminal-digit heaping.
- **Calibrated Risk & Two-Branch Posterior (`model.ts`, `adjust.ts`, `audit.ts`):** From-scratch ridge-regularized logistic regression (IRLS) with Bayesian prior-prevalence logit shift feeds a **20,000-draw mixture posterior** blending the claimed rate with a physical inbound rebuild.
- **Interactive 3D MRF Digital Twin (`src/scene/*`):** Built with **Three.js** (`OrbitControls`, `RoomEnvironment`, procedural PBR textures), visualizing inbound scales, sorting hall, outbound spur, and **translucent red ghost trailers** bypassing the inbound scale when phantom shipments are active.

</details>

---

## ⚙️ Running & Testing Locally

**Prerequisites:** Node.js 20+

```bash
# 1. Install dependencies
npm install

# 2. Run all 52 unit tests (38 engine + 14 ForgeHacks feature tests)
npx tsx --test src/engine/engine.test.ts

# 3. Typecheck & production build
npm run lint && npm run build

# 4. Start the local app
npm run dev
```

---

## 🌍 Impact on Waste & Measuring Success (`AI for Social Good`)

Municipalities and waste contractors routinely publish annual recycling rates that go unaudited—letting phantom shipments, duplicate scale tickets, and rounded estimates distort public funding and real climate progress. **The Honest Recycling Rate** closes that accountability gap by pairing deterministic forensic math with grounded AI tools that draft Council Briefs, FOIA records requests, and vendor notices, while handling messy real-world municipal CSVs out of the box.

- **Measured success (synthetic benchmark):** Cuts recycling-rate estimation error by **88%** (`2.23 → 0.26 pts` MAE) with **`0.9999 AUROC`** and a **`0.33%` false-positive rate**.
- **Real-world deployment path:** Calibrate facility-specific moisture shrink and bale carryover against independent municipal weighbridge audits, then track discrepancies resolved via flagged evidence packets.

---

## 📄 License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for details.
