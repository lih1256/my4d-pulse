# MY4D Pulse — 马来西亚 4D 双语统计选号与数据实验室 / Malaysia 4D Statistical Lab

A zero-dependency, browser-based **Chinese + English (`中英双语 / 中文 / EN`)** Malaysia 4D statistical explorer, 6-engine consensus number ranker, live results viewer, iBox permutation prize checker, responsible RM budget guard, and walk-forward backtester powered by free open-source GitHub datasets and public APIs.

- **Instant Offline IndexedDB Cache:** On first sync, caches all **40+ years (`15,000+` draws)** of Magnum 4D, Sports Toto, and Da Ma Cai permanently in your browser's **IndexedDB** so every future open (including `file://` offline!) boots in `< 30 ms` with zero backend required.
- **Mobile & Desktop PWA Ready:** Open on your phone or laptop at `https://lih1256.github.io/my4d-pulse/` (enable **Settings → Pages → Deploy from branch `main` / `/ (root)`**) and tap **Add to Home Screen / Install App**.

---

## What's Upgraded in V2 / V2 核心升级亮点

1. **中英双语一键切换 (`中英 / 中文 / EN`)：** 完整适配马来西亚中文 4D 术语（万能 Magnum、多多 Toto、大马彩 Da Ma Cai、正字 Straight、iBox 全保、大万 Big、小万 Small、头二三奖/特别奖/安慰奖）。
2. **40 年全量数据 IndexedDB 永久离线缓存：** 并行极速同步 `deadboy18/malaysia-4d` 三大台历史库与 `4dlivetoday.com` 东马/最新开彩，解决原版缺少 `data/*.js` 时刷新丢失历史数据与 `localStorage` 容量截断的问题。
3. **车牌 / 生日 / 生肖梦境智能解码器：** 输入车牌（如 `WXY 8828`、`B 828`）、生日（`1995-08-18`）或中英文灵感词（如 `蛇 / Snake`、`龙`、`发财`、`车`），实时解码出 4D 候选芯片，支持一键测分或加入号码单。
4. **修复 `All Big 3` 真实开彩日窗口与遗漏期数计算：** 合并三大台时按**唯一开彩日 (`uniqueDrawDates`)** 切片与计算遗漏期数及 EWMA 衰减，消除原版三台合并后遗漏期数虚高 3 倍的问题。
5. **支持 iBox 全保 + 近 10 期自动对奖器 + 每期理性娱乐预算锁：**
   - 号码单支持每组独立切换 **`iBox 全保`** 与 **`正字 Straight`**，自动核对**最新一期 + 前 9 期**全部 23 个奖槽（含同期多组排列叠加中奖奖金计算）；
   - 新增 **每期娱乐预算上限进度条（默认 `RM 10`）**，超预算自动红灯提醒，防止冲动超额下注。
6. **零未来函数全模型回测升级（含自定义校准权重 + 正字与 iBox 双重 ROI）：** 支持直接回测你滑块微调或自动校准后的自定义公式，并同时展示 **全部 7+ 模型** 的正字回报率与 iBox 全保回报率。

---

## Free GitHub Resources & Open APIs Integrated

| Resource | License | Role |
|---|---|---|
| [`deadboy18/malaysia-4d`](https://github.com/deadboy18/malaysia-4d) | MIT | 40+ years of historical draw CSVs for **Magnum 4D** (1985–2026), **Sports Toto 4D** (1992–2026), and **Da Ma Cai 1+3D** (2005–2026). |
| [`oddsflowai-team/4dlivetoday-mcp`](https://github.com/oddsflowai-team/4dlivetoday-mcp) (`https://4dlivetoday.com/api/v1/`) | CC BY 4.0 (Data) / MIT (Code) | Free CORS-open JSON REST API (no API key) for live draw-night results, upcoming regular & Special Tuesday schedules, East Malaysia (**Sabah 88**, **Sandakan STC**, **Sarawak Cash Sweep**), Singapore 4D, and GD Lotto. |
| [`rouze-d/Malaysia-4D-Prediction`](https://github.com/rouze-d/Malaysia-4D-Prediction) | Open Source Reference | Multi-method statistical analysis methodology reference. |
| [`arun-ks/Malaysia-4DMagnumAnalysis`](https://github.com/arun-ks/Malaysia-4DMagnumAnalysis) | Open Source Reference | Chi-Square uniformity & distribution analysis reference. |

## Responsible Gaming Disclaimer / 理性娱乐声明

Licensed Malaysia 4D draws use physical transparent mechanical ball machines where every draw is independent and random. No statistical or AI model can guarantee future winning numbers. Built strictly for statistical exploration and entertainment (Malaysia 21+, non-Muslims). Set a small entertainment budget and play responsibly.
