# MY4D Pulse — Malaysia 4D Statistical Predictor & Open-Data Lab

A zero-dependency, browser-based Malaysia 4D statistical analysis, ensemble number predictor, live results viewer, and RM payout calculator powered by free open-source GitHub datasets and public APIs.

- **Works 100% Offline:** Open `index.html` directly in Chrome or Edge — zero Node.js, zero Python, zero PowerShell, zero backend required.
- **GitHub Pages Ready:** Enable **Settings → Pages → Deploy from branch (`main` / `/ (root)`)** to open it from your phone or any browser at `https://lih1256.github.io/my4d-pulse/`.

## Statistical Engine & Accuracy Upgrades

Every prediction evaluates **all 10,000 combinations (`0000`–`9999`)** transparently with full **"Why Picked?"** math breakdowns:

1. **Empirical-Bayes (Dirichlet-Shrunk) Positional Drums:** Smoothly blends empirical 4×10 drum digit frequencies with a uniform Dirichlet prior to prevent small-sample noise overfitting on shorter lookback windows (`Last 30` / `Last 100` draws).
2. **EWMA Recency Decay (Half-Life = 45 Draws):** Exponentially decays older draws so **Hot Momentum** smoothly prioritizes recent draw velocity over decades-old noise.
3. **Markov Digit-Pair Chain + Malaysian 2D/3D Substring Affinity:** Combines `D1→D2→D3→D4` transition probabilities with Front-2D (`AB__`), Back-2D (`__CD`), and Tail-3D (`_BCD` / 1+3D) empirical density.
4. **Upcoming Draw-Day Affinity:** Auto-detects the next Malaysia 4D draw day (Wed / Sat / Sun / Special Tue at 7:00 PM MYT) and blends that weekday's historical digit signature.
5. **Overdue Gap Reversion, Sum & Parity Bell-Curve Balance, & Cross-Operator Sync:** Full multi-engine consensus strip showing which numbers **all 6 strategies independently agree on**, plus a **Score My 4D** ranker (`#Rank / 10,000`).
6. **Walk-Forward Auto-Calibration & 6-Strategy Head-to-Head Backtest:** Strictly out-of-sample simulation (zero future leakage) comparing exact hits, iBox hits, and RM1 Big ROI against the exact theoretical baseline.
7. **Exact Hypergeometric Hit Probability Math:** Displays exact sampling-without-replacement Big & iBox hit percentages (e.g., `0.23%` Straight Big vs `5.38%` 1-operator iBox 24P vs `15.3%` Big-3 iBox 24P).

## Free GitHub Resources & Open APIs Integrated

| Resource | License | Role |
|---|---|---|
| [`deadboy18/malaysia-4d`](https://github.com/deadboy18/malaysia-4d) | MIT | 40+ years of historical draw CSVs for **Magnum 4D** (1985–2026), **Sports Toto 4D** (1992–2026), and **Da Ma Cai 1+3D** (2005–2026), auto-updated Wed/Sat/Sun at 9 PM MYT. |
| [`oddsflowai-team/4dlivetoday-mcp`](https://github.com/oddsflowai-team/4dlivetoday-mcp) (`https://4dlivetoday.com/api/v1/`) | CC BY 4.0 (Data) / MIT (Code) | Free CORS-open JSON REST API (no API key) for live draw-night results, upcoming regular & Special Tuesday schedules, East Malaysia (**Sabah 88**, **Sandakan STC**, **Sarawak Cash Sweep**), Singapore 4D, GD Lotto, and cross-operator number lookup. |
| [`rouze-d/Malaysia-4D-Prediction`](https://github.com/rouze-d/Malaysia-4D-Prediction) | Open Source Reference | Multi-method statistical analysis methodology reference. |
| [`arun-ks/Malaysia-4DMagnumAnalysis`](https://github.com/arun-ks/Malaysia-4DMagnumAnalysis) | Open Source Reference | Chi-Square uniformity & distribution analysis reference. |

## Attribution & Responsible Gaming

- **Historical Archive:** [`deadboy18/malaysia-4d`](https://github.com/deadboy18/malaysia-4d) (MIT License).
- **Live Results API:** Results from [4dlivetoday.com](https://4dlivetoday.com), compiled from each operator's official site (CC BY 4.0).
- **Disclaimer:** Licensed Malaysia 4D draws use physical mechanical ball machines where every draw is independent and random. No statistical or AI model can guarantee future winning numbers. Built for statistical exploration and entertainment only (Malaysia 21+, non-Muslims). Play responsibly.
