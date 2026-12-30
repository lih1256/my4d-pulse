'use strict';

window.MY4D = window.MY4D || {};

window.MY4D.ENGINE = (function () {
  const { normalize4D, BIG_THREE_IDS } = window.MY4D.CONSTANTS;

  // Deterministic PRNG (Mulberry32) for reproducible seed-based predictions
  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seedStr) {
    if (!seedStr) return Math.random;
    let a = hashSeed(String(seedStr));
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Classify permutation type of a 4D string
  function getPermInfo(num) {
    const counts = {};
    for (let i = 0; i < 4; i++) {
      counts[num[i]] = (counts[num[i]] || 0) + 1;
    }
    const vals = Object.values(counts).sort((a, b) => b - a);
    if (vals[0] === 4) return { type: 'quad', perms: 1 };
    if (vals[0] === 3) return { type: 'triple', perms: 4 };
    if (vals[0] === 2 && vals[1] === 2) return { type: 'two_pair', perms: 6 };
    if (vals[0] === 2) return { type: 'one_pair', perms: 12 };
    return { type: 'all_diff', perms: 24 };
  }

  // Generate all unique permutations (iBox / iPerm / mBox)
  function getPermutations(num) {
    const s = normalize4D(num);
    if (!s) return [];
    const results = new Set();
    const chars = s.split('');
    function permute(arr, l) {
      if (l === arr.length - 1) {
        results.add(arr.join(''));
        return;
      }
      for (let i = l; i < arr.length; i++) {
        const tmp = arr[l];
        arr[l] = arr[i];
        arr[i] = tmp;
        permute(arr, l + 1);
        arr[i] = arr[l];
        arr[l] = tmp;
      }
    }
    permute(chars, 0);
    return Array.from(results).sort();
  }

  // Inspect structural properties of a 4D number
  function inspectNumberTraits(num) {
    const d0 = num.charCodeAt(0) - 48;
    const d1 = num.charCodeAt(1) - 48;
    const d2 = num.charCodeAt(2) - 48;
    const d3 = num.charCodeAt(3) - 48;
    const digits = [d0, d1, d2, d3];
    const sum = d0 + d1 + d2 + d3;
    let even = 0;
    let big = 0;
    for (let i = 0; i < 4; i++) {
      if (digits[i] % 2 === 0) even++;
      if (digits[i] >= 5) big++;
    }
    const perm = getPermInfo(num);
    const isPalindrome = d0 === d3 && d1 === d2;
    const isAsc = d0 < d1 && d1 < d2 && d2 < d3;
    const isDesc = d0 > d1 && d1 > d2 && d2 > d3;
    const isSequential = (d1 === d0 + 1 && d2 === d1 + 1 && d3 === d2 + 1) ||
                         (d1 === d0 - 1 && d2 === d1 - 1 && d3 === d2 - 1);

    const tags = [];
    if (isPalindrome) tags.push('Palindrome');
    if (isSequential) tags.push('Sequential');
    else if (isAsc) tags.push('Ascending');
    else if (isDesc) tags.push('Descending');
    if (even === 4) tags.push('All Even');
    else if (even === 0) tags.push('All Odd');
    else if (even === 2) tags.push('2E/2O');

    return {
      digits,
      sum,
      even,
      odd: 4 - even,
      big,
      small: 4 - big,
      permType: perm.type,
      perms: perm.perms,
      isPalindrome,
      isSequential,
      tags
    };
  }

  // Slice draws according to lookback window
  function filterDrawsByWindow(draws, windowKey) {
    if (!draws || draws.length === 0) return [];
    if (!windowKey || windowKey === 'all') return draws;
    if (windowKey === 'last30') return draws.slice(-30);
    if (windowKey === 'last100') return draws.slice(-100);
    if (windowKey === 'last300') return draws.slice(-300);
    const latestDate = draws[draws.length - 1].date;
    if (!latestDate) return draws;
    const latestYear = Number(latestDate.slice(0, 4));
    if (windowKey === '1y') {
      const cutoff = `${latestYear - 1}${latestDate.slice(4)}`;
      return draws.filter((d) => d.date >= cutoff);
    }
    if (windowKey === '5y') {
      const cutoff = `${latestYear - 5}${latestDate.slice(4)}`;
      return draws.filter((d) => d.date >= cutoff);
    }
    return draws;
  }

  // Weight per prize tier according to selected mode
  function getTierWeights(tierMode) {
    if (tierMode === 'p1_only') return { p1: 1, p2: 0, p3: 0, sp: 0, co: 0 };
    if (tierMode === 'top3_weighted') return { p1: 5.0, p2: 3.0, p3: 2.0, sp: 0.6, co: 0.3 };
    if (tierMode === 'top3_only') return { p1: 1.5, p2: 1.2, p3: 1.0, sp: 0, co: 0 };
    return { p1: 1, p2: 1, p3: 1, sp: 1, co: 1 };
  }

  // Chi-square upper-tail approximation for df = 9 (digits 0-9) using Wilson-Hilferty
  function chiSquarePValueDf9(chi2) {
    if (chi2 <= 0) return 1.0;
    const df = 9;
    const z = (Math.pow(chi2 / df, 1 / 3) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df));
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
    const prob = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z > 0 ? Math.max(0, Math.min(1, prob)) : Math.max(0, Math.min(1, 1 - prob));
  }

  // Exact hypergeometric probability of hitting >=1 of 23 winning Big slots with k unique permutations
  function exactIboxHitPct(perms, operatorCount) {
    const k = Math.max(1, Math.min(24, Number(perms) || 1));
    const ops = Math.max(1, Number(operatorCount) || 1);
    let pMissOneOp = 1.0;
    for (let j = 0; j < k; j++) {
      pMissOneOp *= (10000 - 23 - j) / (10000 - j);
    }
    const pHitTotal = 1 - Math.pow(pMissOneOp, ops);
    return pHitTotal * 100;
  }

  // Core Analytics Computer for an array of draws (oldest -> newest)
  function computeAnalytics(draws, options) {
    const opts = options || {};
    const tierMode = opts.tierMode || 'all';
    const weights = getTierWeights(tierMode);
    const totalDraws = draws.length;
    const halfLife = 45;
    const decayLambda = Math.LN2 / halfLife;

    const totalHits = new Uint16Array(10000);
    const weightedHits = new Float32Array(10000);
    const ewmaHits = new Float32Array(10000);
    const recentHits = new Uint16Array(10000);
    const p1Hits = new Uint16Array(10000);
    const p2Hits = new Uint16Array(10000);
    const p3Hits = new Uint16Array(10000);
    const spHits = new Uint16Array(10000);
    const coHits = new Uint16Array(10000);
    const lastSeenIdx = new Int32Array(10000).fill(-1);

    const posCounts = [
      new Float64Array(10),
      new Float64Array(10),
      new Float64Array(10),
      new Float64Array(10)
    ];
    const posRaw = [
      new Uint32Array(10),
      new Uint32Array(10),
      new Uint32Array(10),
      new Uint32Array(10)
    ];
    const recentPosCounts = [
      new Float64Array(10),
      new Float64Array(10),
      new Float64Array(10),
      new Float64Array(10)
    ];

    const markov = [
      Array.from({ length: 10 }, () => new Float64Array(10)),
      Array.from({ length: 10 }, () => new Float64Array(10)),
      Array.from({ length: 10 }, () => new Float64Array(10))
    ];

    const front2D = new Float32Array(100);
    const back2D = new Float32Array(100);
    const tail3D = new Float32Array(1000);

    const sumDist = new Uint32Array(37);
    const patternCounts = { all_diff: 0, one_pair: 0, two_pair: 0, triple: 0, quad: 0 };
    const evenDist = new Uint32Array(5);
    const bigDist = new Uint32Array(5);
    const weekdayDraws = { Sun: 0, Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0 };
    const weekdayHits = { Sun: new Uint16Array(10000), Tue: new Uint16Array(10000), Wed: new Uint16Array(10000), Sat: new Uint16Array(10000) };
    const weekdayPos = {
      Wed: [new Float64Array(10), new Float64Array(10), new Float64Array(10), new Float64Array(10)],
      Sat: [new Float64Array(10), new Float64Array(10), new Float64Array(10), new Float64Array(10)],
      Sun: [new Float64Array(10), new Float64Array(10), new Float64Array(10), new Float64Array(10)],
      Tue: [new Float64Array(10), new Float64Array(10), new Float64Array(10), new Float64Array(10)]
    };

    const recentWindow = Math.min(60, Math.max(15, Math.floor(totalDraws * 0.12)));
    const recentStart = Math.max(0, totalDraws - recentWindow);

    let totalNumbers = 0;
    let totalWeighted = 0;

    for (let idx = 0; idx < totalDraws; idx++) {
      const draw = draws[idx];
      const isRecent = idx >= recentStart;
      const age = (totalDraws - 1) - idx;
      const decay = Math.exp(-decayLambda * age);

      let wd = '';
      if (draw.date && draw.date.length === 10) {
        const dt = new Date(`${draw.date}T12:00:00+08:00`);
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        wd = dayNames[dt.getUTCDay()];
        weekdayDraws[wd] = (weekdayDraws[wd] || 0) + 1;
      }

      const entries = [];
      if (draw.p1) entries.push([draw.p1, 'p1', weights.p1]);
      if (draw.p2) entries.push([draw.p2, 'p2', weights.p2]);
      if (draw.p3) entries.push([draw.p3, 'p3', weights.p3]);
      if (draw.sp) {
        for (let i = 0; i < draw.sp.length; i++) entries.push([draw.sp[i], 'sp', weights.sp]);
      }
      if (draw.co) {
        for (let i = 0; i < draw.co.length; i++) entries.push([draw.co[i], 'co', weights.co]);
      }

      for (let e = 0; e < entries.length; e++) {
        const numStr = entries[e][0];
        const tier = entries[e][1];
        const w = entries[e][2];
        if (!numStr || numStr.length !== 4) continue;

        const code = (numStr.charCodeAt(0) - 48) * 1000 +
                     (numStr.charCodeAt(1) - 48) * 100 +
                     (numStr.charCodeAt(2) - 48) * 10 +
                     (numStr.charCodeAt(3) - 48);
        if (code < 0 || code > 9999) continue;

        totalHits[code]++;
        if (tier === 'p1') p1Hits[code]++;
        else if (tier === 'p2') p2Hits[code]++;
        else if (tier === 'p3') p3Hits[code]++;
        else if (tier === 'sp') spHits[code]++;
        else coHits[code]++;

        lastSeenIdx[code] = idx;
        if (weekdayHits[wd]) weekdayHits[wd][code]++;

        if (w <= 0) continue;

        const ew = w * decay;
        totalNumbers++;
        totalWeighted += w;
        weightedHits[code] += w;
        ewmaHits[code] += ew;
        if (isRecent) recentHits[code]++;

        const d0 = numStr.charCodeAt(0) - 48;
        const d1 = numStr.charCodeAt(1) - 48;
        const d2 = numStr.charCodeAt(2) - 48;
        const d3 = numStr.charCodeAt(3) - 48;

        posCounts[0][d0] += w; posRaw[0][d0]++;
        posCounts[1][d1] += w; posRaw[1][d1]++;
        posCounts[2][d2] += w; posRaw[2][d2]++;
        posCounts[3][d3] += w; posRaw[3][d3]++;

        recentPosCounts[0][d0] += ew;
        recentPosCounts[1][d1] += ew;
        recentPosCounts[2][d2] += ew;
        recentPosCounts[3][d3] += ew;

        if (weekdayPos[wd]) {
          weekdayPos[wd][0][d0] += w;
          weekdayPos[wd][1][d1] += w;
          weekdayPos[wd][2][d2] += w;
          weekdayPos[wd][3][d3] += w;
        }

        const mWeight = w * (0.65 + 0.35 * decay);
        markov[0][d0][d1] += mWeight;
        markov[1][d1][d2] += mWeight;
        markov[2][d2][d3] += mWeight;

        front2D[d0 * 10 + d1] += mWeight;
        back2D[d2 * 10 + d3] += mWeight;
        tail3D[d1 * 100 + d2 * 10 + d3] += mWeight;

        sumDist[d0 + d1 + d2 + d3]++;
        const ev = ((d0 & 1) ^ 1) + ((d1 & 1) ^ 1) + ((d2 & 1) ^ 1) + ((d3 & 1) ^ 1);
        evenDist[ev]++;
        const bg = (d0 >= 5 ? 1 : 0) + (d1 >= 5 ? 1 : 0) + (d2 >= 5 ? 1 : 0) + (d3 >= 5 ? 1 : 0);
        bigDist[bg]++;

        const eq01 = d0 === d1;
        const eq02 = d0 === d2;
        const eq03 = d0 === d3;
        const eq12 = d1 === d2;
        const eq13 = d1 === d3;
        const eq23 = d2 === d3;
        const pairs = (eq01 ? 1 : 0) + (eq02 ? 1 : 0) + (eq03 ? 1 : 0) + (eq12 ? 1 : 0) + (eq13 ? 1 : 0) + (eq23 ? 1 : 0);
        if (pairs === 0) patternCounts.all_diff++;
        else if (pairs === 1) patternCounts.one_pair++;
        else if (pairs === 2) patternCounts.two_pair++;
        else if (pairs === 3) patternCounts.triple++;
        else patternCounts.quad++;
      }
    }

    const gaps = new Int32Array(10000);
    const seenGaps = [];
    let uniqueSeen = 0;
    for (let i = 0; i < 10000; i++) {
      if (lastSeenIdx[i] >= 0) {
        uniqueSeen++;
        const g = (totalDraws - 1) - lastSeenIdx[i];
        gaps[i] = g;
        seenGaps.push(g);
      } else {
        gaps[i] = totalDraws;
      }
    }

    seenGaps.sort((a, b) => a - b);
    const gapMedian = seenGaps.length ? seenGaps[Math.floor(seenGaps.length / 2)] : 0;
    const gapMean = seenGaps.length ? seenGaps.reduce((a, b) => a + b, 0) / seenGaps.length : 0;

    const posProbs = [];
    const recentPosProbs = [];
    const posChiSquare = [];
    const alphaPos = 35;
    const alphaRec = 20;
    for (let p = 0; p < 4; p++) {
      let sumW = 0;
      let sumRaw = 0;
      let sumRec = 0;
      for (let d = 0; d < 10; d++) {
        sumW += posCounts[p][d];
        sumRaw += posRaw[p][d];
        sumRec += recentPosCounts[p][d];
      }
      const probs = new Float64Array(10);
      const rProbs = new Float64Array(10);
      let chi2 = 0;
      const expected = sumRaw / 10;
      for (let d = 0; d < 10; d++) {
        probs[d] = (posCounts[p][d] + alphaPos) / (sumW + alphaPos * 10);
        rProbs[d] = (recentPosCounts[p][d] + alphaRec) / (sumRec + alphaRec * 10);
        if (expected > 0) {
          const diff = posRaw[p][d] - expected;
          chi2 += (diff * diff) / expected;
        }
      }
      posProbs.push(probs);
      recentPosProbs.push(rProbs);
      posChiSquare.push({ chi2, pValue: chiSquarePValueDf9(chi2) });
    }

    const weekdayPosProbs = {};
    for (const wd of ['Wed', 'Sat', 'Sun', 'Tue']) {
      weekdayPosProbs[wd] = [];
      for (let p = 0; p < 4; p++) {
        let s = 0;
        for (let d = 0; d < 10; d++) s += weekdayPos[wd][p][d];
        const arr = new Float64Array(10);
        for (let d = 0; d < 10; d++) arr[d] = (weekdayPos[wd][p][d] + 30) / (s + 300);
        weekdayPosProbs[wd].push(arr);
      }
    }

    const alphaMarkov = 6;
    const markovProbs = markov.map((mat) =>
      mat.map((row) => {
        let s = 0;
        for (let d = 0; d < 10; d++) s += row[d] + alphaMarkov;
        const out = new Float64Array(10);
        for (let d = 0; d < 10; d++) out[d] = (row[d] + alphaMarkov) / s;
        return out;
      })
    );

    let sumF2 = 0, sumB2 = 0, sumT3 = 0;
    for (let i = 0; i < 100; i++) { sumF2 += front2D[i]; sumB2 += back2D[i]; }
    for (let i = 0; i < 1000; i++) { sumT3 += tail3D[i]; }
    const front2DRatio = new Float32Array(100);
    const back2DRatio = new Float32Array(100);
    const tail3DRatio = new Float32Array(1000);
    for (let i = 0; i < 100; i++) {
      front2DRatio[i] = (front2D[i] + 5) / ((sumF2 / 100) + 5);
      back2DRatio[i] = (back2D[i] + 5) / ((sumB2 / 100) + 5);
    }
    for (let i = 0; i < 1000; i++) {
      tail3DRatio[i] = (tail3D[i] + 3) / ((sumT3 / 1000) + 3);
    }
    let maxEwmaHit = 0.1;
    for (let i = 0; i < 10000; i++) {
      if (ewmaHits[i] > maxEwmaHit) maxEwmaHit = ewmaHits[i];
    }

    const buildRankList = (comparator, limit, filterFn) => {
      const items = [];
      for (let i = 0; i < 10000; i++) {
        if (filterFn && !filterFn(i)) continue;
        items.push(i);
      }
      items.sort(comparator);
      return items.slice(0, limit).map((i) => ({
        num: String(i).padStart(4, '0'),
        total: totalHits[i],
        weighted: weightedHits[i],
        recent: recentHits[i],
        p1: p1Hits[i],
        p2: p2Hits[i],
        p3: p3Hits[i],
        sp: spHits[i],
        co: coHits[i],
        gap: gaps[i],
        neverDrawn: lastSeenIdx[i] < 0
      }));
    };

    const hotAll = buildRankList((a, b) => totalHits[b] - totalHits[a] || gaps[a] - gaps[b], 40, (i) => totalHits[i] > 0);
    const hotTop3 = buildRankList(
      (a, b) => (p1Hits[b] + p2Hits[b] + p3Hits[b]) - (p1Hits[a] + p2Hits[a] + p3Hits[a]) || totalHits[b] - totalHits[a],
      40,
      (i) => (p1Hits[i] + p2Hits[i] + p3Hits[i]) > 0
    );
    const hotP1 = buildRankList((a, b) => p1Hits[b] - p1Hits[a] || totalHits[b] - totalHits[a], 40, (i) => p1Hits[i] > 0);
    const hotRecent = buildRankList((a, b) => recentHits[b] - recentHits[a] || totalHits[b] - totalHits[a], 40, (i) => recentHits[i] > 0);
    const coldSeen = buildRankList((a, b) => totalHits[a] - totalHits[b] || gaps[b] - gaps[a], 40, (i) => totalHits[i] > 0);
    const overdue = buildRankList((a, b) => gaps[b] - gaps[a] || totalHits[b] - totalHits[a], 40, (i) => lastSeenIdx[i] >= 0);

    const weekdayTop = {};
    for (const wd of ['Wed', 'Sat', 'Sun', 'Tue']) {
      if (weekdayDraws[wd] > 0) {
        const arr = weekdayHits[wd];
        const idxList = [];
        for (let i = 0; i < 10000; i++) {
          if (arr[i] > 0) idxList.push(i);
        }
        idxList.sort((a, b) => arr[b] - arr[a]);
        weekdayTop[wd] = {
          draws: weekdayDraws[wd],
          top: idxList.slice(0, 8).map((i) => ({ num: String(i).padStart(4, '0'), count: arr[i] }))
        };
      }
    }

    return {
      totalDraws,
      totalNumbers,
      totalWeighted,
      uniqueSeen,
      neverDrawnCount: 10000 - uniqueSeen,
      coveragePct: (uniqueSeen / 100).toFixed(1),
      expectedPerNumber: totalNumbers / 10000,
      dateFrom: totalDraws ? draws[0].date : '—',
      dateTo: totalDraws ? draws[totalDraws - 1].date : '—',
      latestDraw: totalDraws ? draws[totalDraws - 1] : null,
      recentWindow,
      gapMedian,
      gapMean,
      totalHits,
      weightedHits,
      ewmaHits,
      maxEwmaHit,
      recentHits,
      p1Hits,
      p2Hits,
      p3Hits,
      spHits,
      coHits,
      gaps,
      lastSeenIdx,
      posRaw,
      posCounts,
      posProbs,
      recentPosProbs,
      weekdayPosProbs,
      posChiSquare,
      markovProbs,
      front2DRatio,
      back2DRatio,
      tail3DRatio,
      sumDist,
      patternCounts,
      evenDist,
      bigDist,
      hotAll,
      hotTop3,
      hotP1,
      hotRecent,
      coldSeen,
      overdue,
      weekdayDraws,
      weekdayTop
    };
  }

  function getStrategyWeights(strategy, customWeights) {
    if (strategy === 'custom' && customWeights) {
      const raw = {
        positional: Math.max(0, Number(customWeights.positional) || 0),
        hot: Math.max(0, Number(customWeights.hot) || 0),
        overdue: Math.max(0, Number(customWeights.overdue) || 0),
        markov: Math.max(0, Number(customWeights.markov) || 0),
        balanced: Math.max(0, Number(customWeights.balanced) || 0),
        cross: Math.max(0, Number(customWeights.cross) || 0)
      };
      const sum = raw.positional + raw.hot + raw.overdue + raw.markov + raw.balanced + raw.cross;
      if (sum > 0) {
        return {
          positional: raw.positional / sum,
          hot: raw.hot / sum,
          overdue: raw.overdue / sum,
          markov: raw.markov / sum,
          balanced: raw.balanced / sum,
          cross: raw.cross / sum
        };
      }
    }
    if (strategy === 'hot_momentum') return { positional: 0.18, hot: 0.58, overdue: 0.00, markov: 0.14, balanced: 0.00, cross: 0.10 };
    if (strategy === 'overdue_gap') return { positional: 0.12, hot: 0.00, overdue: 0.62, markov: 0.08, balanced: 0.18, cross: 0.00 };
    if (strategy === 'markov_chain') return { positional: 0.20, hot: 0.08, overdue: 0.00, markov: 0.60, balanced: 0.12, cross: 0.00 };
    if (strategy === 'positional_freq') return { positional: 0.65, hot: 0.15, overdue: 0.00, markov: 0.00, balanced: 0.12, cross: 0.08 };
    if (strategy === 'balanced_harmonic') return { positional: 0.20, hot: 0.00, overdue: 0.15, markov: 0.10, balanced: 0.55, cross: 0.00 };
    if (strategy === 'cross_operator') return { positional: 0.12, hot: 0.16, overdue: 0.00, markov: 0.00, balanced: 0.10, cross: 0.62 };
    return { positional: 0.22, hot: 0.20, overdue: 0.16, markov: 0.16, balanced: 0.14, cross: 0.12 };
  }

  function computeDrumRanks(analytics) {
    const ranks = [];
    for (let p = 0; p < 4; p++) {
      const order = Array.from({ length: 10 }, (_, d) => d)
        .sort((a, b) => analytics.posProbs[p][b] - analytics.posProbs[p][a]);
      const r = new Uint8Array(10);
      for (let idx = 0; idx < 10; idx++) r[order[idx]] = idx + 1;
      ranks.push(r);
    }
    return ranks;
  }

  function buildCandidateEvidence(c, analytics, drumRanks, weights, crossOpAnalytics) {
    const d = c.traits.digits;
    const drumDetails = d.map((digit, pos) => ({
      pos: pos + 1,
      digit,
      pct: Number((analytics.posProbs[pos][digit] * 100).toFixed(2)),
      raw: analytics.posRaw[pos][digit],
      rank: drumRanks[pos][digit]
    }));

    const markovPairs = [
      { label: `${d[0]}→${d[1]}`, posLabel: 'D1→D2', prob: Number((analytics.markovProbs[0][d[0]][d[1]] * 100).toFixed(2)) },
      { label: `${d[1]}→${d[2]}`, posLabel: 'D2→D3', prob: Number((analytics.markovProbs[1][d[1]][d[2]] * 100).toFixed(2)) },
      { label: `${d[2]}→${d[3]}`, posLabel: 'D3→D4', prob: Number((analytics.markovProbs[2][d[2]][d[3]] * 100).toFixed(2)) }
    ];

    const contributions = {
      positional: Number((c.rawSignals.positional * weights.positional * 100).toFixed(1)),
      hot: Number((c.rawSignals.hot * weights.hot * 100).toFixed(1)),
      overdue: Number((c.rawSignals.overdue * weights.overdue * 100).toFixed(1)),
      markov: Number((c.rawSignals.markov * weights.markov * 100).toFixed(1)),
      balanced: Number((c.rawSignals.balanced * weights.balanced * 100).toFixed(1)),
      cross: Number((c.rawSignals.cross * weights.cross * 100).toFixed(1))
    };

    const crossHits = [];
    if (crossOpAnalytics && crossOpAnalytics.length >= 3) {
      const names = ['Magnum', 'Toto', 'Da Ma Cai'];
      for (let k = 0; k < 3; k++) {
        if (crossOpAnalytics[k]) {
          crossHits.push({ name: names[k], hits: crossOpAnalytics[k].totalHits[c.code] });
        }
      }
    }

    const reasons = [];
    const hotDrums = drumDetails.filter((x) => x.rank <= 3);
    if (hotDrums.length >= 2) {
      reasons.push(`Strong drums: ${hotDrums.slice(0, 2).map((x) => `D${x.pos}='${x.digit}' (#${x.rank}, ${x.pct}%)`).join(' & ')}`);
    } else if (hotDrums.length === 1) {
      reasons.push(`Top drum: D${hotDrums[0].pos}='${hotDrums[0].digit}' (#${hotDrums[0].rank} at ${hotDrums[0].pct}%)`);
    }

    const bestPair = markovPairs.slice().sort((a, b) => b.prob - a.prob)[0];
    if (bestPair && bestPair.prob >= 10.6) {
      reasons.push(`Frequent pair ${bestPair.label} (${bestPair.prob}% vs 10% avg)`);
    }

    if (c.recent >= 2) {
      reasons.push(`Recent hot surge: hit ${c.recent}× in last ${analytics.recentWindow} draws`);
    } else if (!c.neverDrawn && analytics.gapMedian > 0 && c.gap >= analytics.gapMedian * 1.25) {
      reasons.push(`Overdue ${c.gap} draws (${(c.gap / analytics.gapMedian).toFixed(1)}× median gap)`);
    } else if (c.neverDrawn && analytics.totalDraws >= 200) {
      reasons.push(`Unseen in last ${analytics.totalDraws.toLocaleString()} draws (max gap signal)`);
    }

    if (c.traits.sum >= 14 && c.traits.sum <= 22 && c.traits.even === 2) {
      reasons.push(`Sweet-spot Sum ${c.traits.sum} • balanced 2E/2O (${c.traits.perms}-perm)`);
    } else if (reasons.length < 2) {
      reasons.push(`Sum ${c.traits.sum} • ${c.traits.even}E/${c.traits.odd}O • ${c.traits.perms}-perm iBox`);
    }

    return {
      drumDetails,
      markovPairs,
      contributions,
      weights,
      crossHits,
      reasons: reasons.slice(0, 2)
    };
  }

  function generatePredictions(analytics, options, crossOpAnalytics) {
    const opts = options || {};
    const strategy = opts.strategy || 'ensemble';
    const count = Math.max(1, Math.min(20, Number(opts.count) || 8));
    const locks = opts.locks || [null, null, null, null];
    const excludeDigits = new Set(opts.excludeDigits || []);
    const patternFilter = opts.patternFilter || 'any';
    const seedText = (opts.seed || '').trim();
    const exploration = opts.exploration != null ? Number(opts.exploration) : 0.12;
    const weights = getStrategyWeights(strategy, opts.customWeights);
    const drumRanks = computeDrumRanks(analytics);

    const rng = createRng(seedText ? `${seedText}|${strategy}|${analytics.dateTo}` : null);
    const seedBonusHash = seedText ? hashSeed(seedText) : 0;

    const expHits = Math.max(0.5, analytics.expectedPerNumber);
    const medianGap = Math.max(10, analytics.gapMedian || 200);
    const maxRecent = Math.max(1, analytics.hotRecent.length ? analytics.hotRecent[0].recent : 1);

    const crossScore = new Float32Array(10000);
    if (crossOpAnalytics && crossOpAnalytics.length > 0) {
      for (const opA of crossOpAnalytics) {
        if (!opA || !opA.totalDraws) continue;
        const opExp = Math.max(0.5, opA.expectedPerNumber);
        for (let i = 0; i < 10000; i++) {
          const hitRatio = opA.totalHits[i] / opExp;
          const recBoost = opA.recentHits[i] > 0 ? 0.5 : 0;
          crossScore[i] += Math.min(2.5, hitRatio) + recBoost;
        }
      }
      const denom = crossOpAnalytics.length * 3.0;
      for (let i = 0; i < 10000; i++) crossScore[i] /= denom;
    }

    const candidates = [];
    for (let i = 0; i < 10000; i++) {
      const d0 = Math.floor(i / 1000);
      const d1 = Math.floor((i % 1000) / 100);
      const d2 = Math.floor((i % 100) / 10);
      const d3 = i % 10;

      if (locks[0] !== null && locks[0] !== '' && Number(locks[0]) !== d0) continue;
      if (locks[1] !== null && locks[1] !== '' && Number(locks[1]) !== d1) continue;
      if (locks[2] !== null && locks[2] !== '' && Number(locks[2]) !== d2) continue;
      if (locks[3] !== null && locks[3] !== '' && Number(locks[3]) !== d3) continue;

      if (excludeDigits.size > 0) {
        if (excludeDigits.has(d0) || excludeDigits.has(d1) || excludeDigits.has(d2) || excludeDigits.has(d3)) continue;
      }

      const numStr = `${d0}${d1}${d2}${d3}`;
      const traits = inspectNumberTraits(numStr);

      if (patternFilter !== 'any') {
        if (patternFilter === 'palindrome' && !traits.isPalindrome) continue;
        else if (patternFilter === 'sequential' && !traits.isSequential) continue;
        else if (patternFilter !== 'palindrome' && patternFilter !== 'sequential' && traits.permType !== patternFilter) continue;
      }

      let pPos = (analytics.posProbs[0][d0] + analytics.posProbs[1][d1] + analytics.posProbs[2][d2] + analytics.posProbs[3][d3]) / 4;
      if (opts.targetWeekday && analytics.weekdayPosProbs && analytics.weekdayPosProbs[opts.targetWeekday]) {
        const wdp = analytics.weekdayPosProbs[opts.targetWeekday];
        const pWd = (wdp[0][d0] + wdp[1][d1] + wdp[2][d2] + wdp[3][d3]) / 4;
        pPos = 0.72 * pPos + 0.28 * pWd;
      }
      const sPositional = Math.max(0, Math.min(1, 0.5 + (pPos - 0.10) * 34));

      const rPos = (analytics.recentPosProbs[0][d0] + analytics.recentPosProbs[1][d1] + analytics.recentPosProbs[2][d2] + analytics.recentPosProbs[3][d3]) / 4;
      const sRecentPos = Math.max(0, Math.min(1, 0.5 + (rPos - 0.10) * 18));
      const sEwmaNum = analytics.ewmaHits ? Math.min(1, analytics.ewmaHits[i] / Math.max(0.8, analytics.maxEwmaHit || 1)) : Math.min(1, analytics.recentHits[i] / Math.max(2, maxRecent));
      const sHot = 0.52 * sEwmaNum + 0.48 * sRecentPos;

      const gapRatio = analytics.gaps[i] / medianGap;
      const sOverdue = Math.max(0, Math.min(1, Math.tanh(gapRatio / 2.2)));

      const mLog = Math.log(analytics.posProbs[0][d0] + 1e-6) +
                   Math.log(analytics.markovProbs[0][d0][d1] + 1e-6) +
                   Math.log(analytics.markovProbs[1][d1][d2] + 1e-6) +
                   Math.log(analytics.markovProbs[2][d2][d3] + 1e-6);
      const sMarkovPure = Math.max(0, Math.min(1, 0.5 + (mLog + 9.2103) * 1.45));
      const sub23 = analytics.front2DRatio
        ? (analytics.front2DRatio[d0 * 10 + d1] + analytics.back2DRatio[d2 * 10 + d3] + analytics.tail3DRatio[d1 * 100 + d2 * 10 + d3]) / 3
        : 1.0;
      const sSub23 = Math.max(0, Math.min(1, 0.5 + (sub23 - 1.0) * 1.3));
      const sMarkov = 0.65 * sMarkovPure + 0.35 * sSub23;

      const sumScore = Math.exp(-Math.pow((traits.sum - 18) / 7.5, 2));
      const eoScore = traits.even === 2 ? 1.0 : (traits.even === 1 || traits.even === 3 ? 0.68 : 0.25);
      const bsScore = traits.big === 2 ? 1.0 : (traits.big === 1 || traits.big === 3 ? 0.68 : 0.25);
      const sBalanced = 0.50 * sumScore + 0.25 * eoScore + 0.25 * bsScore;

      const histAffinity = Math.min(1, analytics.weightedHits[i] / (expHits * 1.8));
      const sCross = crossOpAnalytics && crossOpAnalytics.length > 0
        ? 0.68 * crossScore[i] + 0.32 * histAffinity
        : histAffinity;

      const baseScore =
        weights.positional * sPositional +
        weights.hot * sHot +
        weights.overdue * sOverdue +
        weights.markov * sMarkov +
        weights.balanced * sBalanced +
        weights.cross * sCross;

      let seedBoost = 0;
      if (seedText) {
        const mix = ((i * 2654435761) ^ seedBonusHash) >>> 0;
        seedBoost = ((mix % 1000) / 1000) * 0.22;
      }

      const noise = exploration > 0 ? rng() * exploration : 0;
      const finalScore = baseScore + seedBoost + noise;

      candidates.push({
        code: i,
        num: numStr,
        score: finalScore,
        baseScore,
        seedBoost,
        noise,
        rawSignals: {
          positional: sPositional,
          hot: sHot,
          overdue: sOverdue,
          markov: sMarkov,
          balanced: sBalanced,
          cross: sCross
        },
        breakdown: {
          positional: Math.round(sPositional * 100),
          hot: Math.round(sHot * 100),
          overdue: Math.round(sOverdue * 100),
          markov: Math.round(sMarkov * 100),
          balanced: Math.round(sBalanced * 100),
          cross: Math.round(sCross * 100)
        },
        hits: analytics.totalHits[i],
        p1: analytics.p1Hits[i],
        p2: analytics.p2Hits[i],
        p3: analytics.p3Hits[i],
        recent: analytics.recentHits[i],
        gap: analytics.gaps[i],
        neverDrawn: analytics.lastSeenIdx[i] < 0,
        traits
      });
    }

    candidates.sort((a, b) => b.score - a.score);

    const selected = [];
    const seenSigs = new Set();
    for (let k = 0; k < candidates.length && selected.length < count; k++) {
      const c = candidates[k];
      const sig = c.num.split('').sort().join('');
      if (seenSigs.has(sig) && candidates.length > count * 4) continue;
      seenSigs.add(sig);
      selected.push(c);
    }

    const maxS = candidates.length ? candidates[0].baseScore : 1;
    const minS = selected.length ? Math.min(...selected.map((x) => x.baseScore)) : 0;
    const span = Math.max(0.06, maxS - minS);

    return selected.map((c, rank) => ({
      ...c,
      rank: rank + 1,
      totalPool: candidates.length,
      fitIndex: Math.min(99, Math.max(55, Math.round(70 + ((c.baseScore - minS) / span) * 28))),
      evidence: buildCandidateEvidence(c, analytics, drumRanks, weights, crossOpAnalytics)
    }));
  }

  function scoreSpecificNumber(numInput, analytics, options, crossOpAnalytics) {
    const clean = normalize4D(numInput);
    if (!clean) return null;
    const opts = Object.assign({}, options || {}, {
      count: 10000,
      locks: [null, null, null, null],
      excludeDigits: [],
      patternFilter: 'any',
      exploration: 0
    });
    const strategy = opts.strategy || 'ensemble';
    const weights = getStrategyWeights(strategy, opts.customWeights);
    const drumRanks = computeDrumRanks(analytics);
    const expHits = Math.max(0.5, analytics.expectedPerNumber);
    const medianGap = Math.max(10, analytics.gapMedian || 200);
    const maxRecent = Math.max(1, analytics.hotRecent.length ? analytics.hotRecent[0].recent : 1);

    const crossScore = new Float32Array(10000);
    if (crossOpAnalytics && crossOpAnalytics.length > 0) {
      for (const opA of crossOpAnalytics) {
        if (!opA || !opA.totalDraws) continue;
        const opExp = Math.max(0.5, opA.expectedPerNumber);
        for (let i = 0; i < 10000; i++) {
          crossScore[i] += Math.min(2.5, opA.totalHits[i] / opExp) + (opA.recentHits[i] > 0 ? 0.5 : 0);
        }
      }
      const denom = crossOpAnalytics.length * 3.0;
      for (let i = 0; i < 10000; i++) crossScore[i] /= denom;
    }

    const targetCode = Number(clean);
    let targetItem = null;
    let betterCount = 0;
    let bestBase = 0;

    const evalOne = (i) => {
      const d0 = Math.floor(i / 1000);
      const d1 = Math.floor((i % 1000) / 100);
      const d2 = Math.floor((i % 100) / 10);
      const d3 = i % 10;
      const numStr = `${d0}${d1}${d2}${d3}`;
      const traits = inspectNumberTraits(numStr);
      const pPosBase = (analytics.posProbs[0][d0] + analytics.posProbs[1][d1] + analytics.posProbs[2][d2] + analytics.posProbs[3][d3]) / 4;
      const pPos = (opts.targetWeekday && analytics.weekdayPosProbs && analytics.weekdayPosProbs[opts.targetWeekday])
        ? 0.72 * pPosBase + 0.28 * ((analytics.weekdayPosProbs[opts.targetWeekday][0][d0] + analytics.weekdayPosProbs[opts.targetWeekday][1][d1] + analytics.weekdayPosProbs[opts.targetWeekday][2][d2] + analytics.weekdayPosProbs[opts.targetWeekday][3][d3]) / 4)
        : pPosBase;
      const sPositional = Math.max(0, Math.min(1, 0.5 + (pPos - 0.10) * 34));
      const rPos = (analytics.recentPosProbs[0][d0] + analytics.recentPosProbs[1][d1] + analytics.recentPosProbs[2][d2] + analytics.recentPosProbs[3][d3]) / 4;
      const sRecentPos = Math.max(0, Math.min(1, 0.5 + (rPos - 0.10) * 18));
      const sEwmaNum = analytics.ewmaHits ? Math.min(1, analytics.ewmaHits[i] / Math.max(0.8, analytics.maxEwmaHit || 1)) : Math.min(1, analytics.recentHits[i] / Math.max(2, maxRecent));
      const sHot = 0.52 * sEwmaNum + 0.48 * sRecentPos;
      const sOverdue = Math.max(0, Math.min(1, Math.tanh((analytics.gaps[i] / medianGap) / 2.2)));
      const mLog = Math.log(analytics.posProbs[0][d0] + 1e-6) +
                   Math.log(analytics.markovProbs[0][d0][d1] + 1e-6) +
                   Math.log(analytics.markovProbs[1][d1][d2] + 1e-6) +
                   Math.log(analytics.markovProbs[2][d2][d3] + 1e-6);
      const sMarkovPure = Math.max(0, Math.min(1, 0.5 + (mLog + 9.2103) * 1.45));
      const sub23 = analytics.front2DRatio
        ? (analytics.front2DRatio[d0 * 10 + d1] + analytics.back2DRatio[d2 * 10 + d3] + analytics.tail3DRatio[d1 * 100 + d2 * 10 + d3]) / 3
        : 1.0;
      const sMarkov = 0.65 * sMarkovPure + 0.35 * Math.max(0, Math.min(1, 0.5 + (sub23 - 1.0) * 1.3));
      const sumScore = Math.exp(-Math.pow((traits.sum - 18) / 7.5, 2));
      const eoScore = traits.even === 2 ? 1.0 : (traits.even === 1 || traits.even === 3 ? 0.68 : 0.25);
      const bsScore = traits.big === 2 ? 1.0 : (traits.big === 1 || traits.big === 3 ? 0.68 : 0.25);
      const sBalanced = 0.50 * sumScore + 0.25 * eoScore + 0.25 * bsScore;
      const histAffinity = Math.min(1, analytics.weightedHits[i] / (expHits * 1.8));
      const sCross = crossOpAnalytics && crossOpAnalytics.length > 0
        ? 0.68 * crossScore[i] + 0.32 * histAffinity
        : histAffinity;
      const baseScore =
        weights.positional * sPositional +
        weights.hot * sHot +
        weights.overdue * sOverdue +
        weights.markov * sMarkov +
        weights.balanced * sBalanced +
        weights.cross * sCross;
      return {
        code: i, num: numStr, baseScore, score: baseScore, seedBoost: 0, noise: 0,
        rawSignals: { positional: sPositional, hot: sHot, overdue: sOverdue, markov: sMarkov, balanced: sBalanced, cross: sCross },
        breakdown: {
          positional: Math.round(sPositional * 100),
          hot: Math.round(sHot * 100),
          overdue: Math.round(sOverdue * 100),
          markov: Math.round(sMarkov * 100),
          balanced: Math.round(sBalanced * 100),
          cross: Math.round(sCross * 100)
        },
        hits: analytics.totalHits[i], p1: analytics.p1Hits[i], p2: analytics.p2Hits[i], p3: analytics.p3Hits[i],
        recent: analytics.recentHits[i], gap: analytics.gaps[i], neverDrawn: analytics.lastSeenIdx[i] < 0, traits
      };
    };

    targetItem = evalOne(targetCode);
    for (let i = 0; i < 10000; i++) {
      const sc = i === targetCode ? targetItem.baseScore : evalOne(i).baseScore;
      if (sc > bestBase) bestBase = sc;
      if (sc > targetItem.baseScore) betterCount++;
    }

    const overallRank = betterCount + 1;
    const percentile = Number(((1 - betterCount / 10000) * 100).toFixed(1));
    return {
      ...targetItem,
      rank: overallRank,
      totalPool: 10000,
      percentile,
      fitIndex: Math.min(99, Math.max(10, Math.round((targetItem.baseScore / Math.max(0.01, bestBase)) * 99))),
      evidence: buildCandidateEvidence(targetItem, analytics, drumRanks, weights, crossOpAnalytics)
    };
  }

  function computeConsensusTop4(analytics, options, crossOpAnalytics) {
    const pureStrategies = [
      { id: 'positional_freq', short: 'Positional' },
      { id: 'hot_momentum', short: 'Hot Trend' },
      { id: 'overdue_gap', short: 'Overdue' },
      { id: 'markov_chain', short: 'Markov' },
      { id: 'balanced_harmonic', short: 'Balanced' },
      { id: 'cross_operator', short: 'Cross-Op' }
    ];
    const votes = new Map();
    for (const st of pureStrategies) {
      const topList = generatePredictions(analytics, Object.assign({}, options || {}, {
        strategy: st.id,
        count: 12,
        exploration: 0,
        seed: ''
      }), crossOpAnalytics);
      topList.forEach((item, idx) => {
        const entry = votes.get(item.num) || { num: item.num, score: 0, engines: [], item };
        entry.score += (13 - idx);
        entry.engines.push(st.short);
        if (item.baseScore > entry.item.baseScore) entry.item = item;
        votes.set(item.num, entry);
      });
    }
    const sorted = Array.from(votes.values())
      .sort((a, b) => b.engines.length - a.engines.length || b.score - a.score);
    const out = [];
    const seenSigs = new Set();
    for (const entry of sorted) {
      const sig = entry.num.split('').sort().join('');
      if (seenSigs.has(sig) && sorted.length > 8) continue;
      seenSigs.add(sig);
      out.push(entry);
      if (out.length >= 4) break;
    }
    return out;
  }

  function runBacktestComparison(draws, testDrawsCount, picksPerDraw) {
    const N = Math.min(testDrawsCount || 40, Math.max(0, draws.length - 120));
    const K = Math.min(5, Math.max(1, picksPerDraw || 4));
    if (N < 10) return [];
    const stratIds = ['ensemble', 'hot_momentum', 'overdue_gap', 'markov_chain', 'positional_freq', 'balanced_harmonic'];
    const stats = {};
    for (const s of stratIds) stats[s] = { strategy: s, exactHits: 0, iboxHits: 0, payoutRM: 0, costRM: 0 };

    const payoutMap = window.MY4D.CONSTANTS.PAYOUTS.big;
    const startIdx = draws.length - N;
    let cachedAnalytics = null;
    for (let t = startIdx; t < draws.length; t++) {
      if ((t - startIdx) % 8 === 0 || !cachedAnalytics) {
        cachedAnalytics = computeAnalytics(draws.slice(0, t), { tierMode: 'all' });
      }
      const actual = draws[t];
      const allMap = new Map();
      const iboxSet = new Set();
      const addNum = (num, tier) => {
        if (!num) return;
        if (!allMap.has(num)) allMap.set(num, tier);
        iboxSet.add(num.split('').sort().join(''));
      };
      addNum(actual.p1, 'p1'); addNum(actual.p2, 'p2'); addNum(actual.p3, 'p3');
      for (const s of (actual.sp || [])) addNum(s, 'sp');
      for (const c of (actual.co || [])) addNum(c, 'co');

      for (const s of stratIds) {
        const preds = generatePredictions(cachedAnalytics, { strategy: s, count: K, exploration: 0, seed: '' });
        stats[s].costRM += K;
        for (const p of preds) {
          if (allMap.has(p.num)) {
            stats[s].exactHits++;
            stats[s].payoutRM += payoutMap[allMap.get(p.num)] || 0;
          }
          if (iboxSet.has(p.num.split('').sort().join(''))) stats[s].iboxHits++;
        }
      }
    }
    return stratIds.map((s) => ({
      ...stats[s],
      totalPicks: N * K,
      roiPct: stats[s].costRM > 0 ? Number((((stats[s].payoutRM - stats[s].costRM) / stats[s].costRM) * 100).toFixed(1)) : 0
    }));
  }

  function runBacktest(draws, strategy, testDrawsCount, picksPerDraw) {
    const N = Math.min(testDrawsCount || 40, Math.max(0, draws.length - 120));
    const K = Math.min(10, Math.max(1, picksPerDraw || 5));
    if (N < 10) {
      return { error: 'Not enough draws in this dataset for walk-forward backtesting (need at least 130 draws).' };
    }

    const startIdx = draws.length - N;
    let exactHits = 0;
    let iboxHits = 0;
    let top3Hits = 0;
    let totalCostRM = 0;
    let totalPayoutBigRM = 0;
    const hitLog = [];

    let cachedAnalytics = null;
    for (let t = startIdx; t < draws.length; t++) {
      if ((t - startIdx) % 5 === 0 || !cachedAnalytics) {
        cachedAnalytics = computeAnalytics(draws.slice(0, t), { tierMode: 'all' });
      }
      const preds = generatePredictions(cachedAnalytics, {
        strategy,
        count: K,
        exploration: 0.02,
        seed: `bt-${t}`
      });

      const actual = draws[t];
      const allMap = new Map();
      const iboxSet = new Set();
      const addNum = (num, tier) => {
        if (!num) return;
        if (!allMap.has(num)) allMap.set(num, tier);
        iboxSet.add(num.split('').sort().join(''));
      };
      addNum(actual.p1, 'p1');
      addNum(actual.p2, 'p2');
      addNum(actual.p3, 'p3');
      for (const s of (actual.sp || [])) addNum(s, 'sp');
      for (const c of (actual.co || [])) addNum(c, 'co');

      const payoutMap = window.MY4D.CONSTANTS.PAYOUTS.big;
      totalCostRM += K;

      for (const p of preds) {
        if (allMap.has(p.num)) {
          const tier = allMap.get(p.num);
          exactHits++;
          if (tier === 'p1' || tier === 'p2' || tier === 'p3') top3Hits++;
          const won = payoutMap[tier] || 0;
          totalPayoutBigRM += won;
          hitLog.push({ date: actual.date, num: p.num, tier, payout: won });
        }
        const sig = p.num.split('').sort().join('');
        if (iboxSet.has(sig)) iboxHits++;
      }
    }

    const totalPicks = N * K;
    const expectedRandomHits = totalPicks * (23 / 10000);
    const roiPct = totalCostRM > 0 ? ((totalPayoutBigRM - totalCostRM) / totalCostRM) * 100 : 0;

    return {
      strategy,
      drawsTested: N,
      picksPerDraw: K,
      totalPicks,
      exactHits,
      top3Hits,
      iboxHits,
      expectedRandomHits: Number(expectedRandomHits.toFixed(2)),
      totalCostRM,
      totalPayoutBigRM,
      roiPct: Number(roiPct.toFixed(1)),
      hitLog: hitLog.slice(-15).reverse()
    };
  }

  function lookupNumberLocal(numInput, datasetsByOp) {
    const num = normalize4D(numInput);
    if (!num) return null;

    const perms = getPermutations(num);
    const permSet = new Set(perms);
    const permCounts = {};
    for (const p of perms) permCounts[p] = 0;

    const appearances = [];
    const byOperator = {};

    for (const opId of Object.keys(datasetsByOp)) {
      const draws = datasetsByOp[opId] || [];
      let total = 0;
      const tiers = { p1: 0, p2: 0, p3: 0, sp: 0, co: 0 };
      let lastIdx = -1;

      for (let i = 0; i < draws.length; i++) {
        const d = draws[i];
        const check = (val, tier) => {
          if (!val) return;
          if (permSet.has(val)) permCounts[val]++;
          if (val === num) {
            total++;
            tiers[tier]++;
            lastIdx = i;
            appearances.push({
              operator: opId,
              date: d.date,
              drawSeq: d.drawSeq,
              tier
            });
          }
        };
        check(d.p1, 'p1');
        check(d.p2, 'p2');
        check(d.p3, 'p3');
        if (d.sp) for (let j = 0; j < d.sp.length; j++) check(d.sp[j], 'sp');
        if (d.co) for (let j = 0; j < d.co.length; j++) check(d.co[j], 'co');
      }

      byOperator[opId] = {
        total,
        tiers,
        draws: draws.length,
        gap: lastIdx >= 0 ? (draws.length - 1) - lastIdx : null
      };
    }

    appearances.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));

    const permutationStats = perms
      .map((p) => ({ num: p, count: permCounts[p], isExact: p === num }))
      .sort((a, b) => b.count - a.count);

    return {
      num,
      traits: inspectNumberTraits(num),
      totalExactHits: appearances.length,
      totalPermHits: permutationStats.reduce((acc, x) => acc + x.count, 0),
      byOperator,
      appearances,
      permutationStats
    };
  }

  function mergeDraws(baseDraws, incomingDraws) {
    const map = new Map();
    for (const d of (baseDraws || [])) {
      if (d && d.date) map.set(d.date, d);
    }
    for (const d of (incomingDraws || [])) {
      if (d && d.date) {
        const existing = map.get(d.date);
        if (!existing || (d.co && d.co.length >= (existing.co ? existing.co.length : 0))) {
          map.set(d.date, d);
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
  }

  function autoCalibrateWeights(draws) {
    const N = Math.min(45, Math.max(0, draws.length - 150));
    if (N < 12) return null;
    const profiles = [
      { name: 'Balanced Ensemble', weights: { positional: 22, hot: 20, overdue: 16, markov: 16, balanced: 14, cross: 12 } },
      { name: 'EWMA Recency + 3D Chain', weights: { positional: 18, hot: 34, overdue: 8, markov: 26, balanced: 8, cross: 6 } },
      { name: 'Bayesian Drums + Balance', weights: { positional: 36, hot: 12, overdue: 12, markov: 14, balanced: 22, cross: 4 } },
      { name: 'Overdue Mean-Reversion', weights: { positional: 14, hot: 6, overdue: 44, markov: 12, balanced: 18, cross: 6 } },
      { name: 'Markov 2D/3D Specialist', weights: { positional: 16, hot: 18, overdue: 10, markov: 40, balanced: 10, cross: 6 } }
    ];

    const scores = profiles.map((p) => ({ ...p, exactHits: 0, iboxHits: 0, totalPicks: 0 }));
    const startIdx = draws.length - N;
    let cachedA = null;
    for (let t = startIdx; t < draws.length; t++) {
      if ((t - startIdx) % 9 === 0 || !cachedA) {
        cachedA = computeAnalytics(draws.slice(0, t), { tierMode: 'all' });
      }
      const actual = draws[t];
      const exactSet = new Set([actual.p1, actual.p2, actual.p3, ...(actual.sp || []), ...(actual.co || [])].filter(Boolean));
      const iboxSet = new Set(Array.from(exactSet).map((n) => n.split('').sort().join('')));

      for (let pi = 0; pi < profiles.length; pi++) {
        const picks = generatePredictions(cachedA, {
          strategy: 'custom',
          customWeights: profiles[pi].weights,
          count: 4,
          patternFilter: 'all_diff',
          exploration: 0
        });
        scores[pi].totalPicks += picks.length;
        for (const pk of picks) {
          if (exactSet.has(pk.num)) scores[pi].exactHits++;
          if (iboxSet.has(pk.num.split('').sort().join(''))) scores[pi].iboxHits++;
        }
      }
    }

    scores.sort((a, b) => (b.exactHits * 6 + b.iboxHits) - (a.exactHits * 6 + a.iboxHits));
    return { best: scores[0], all: scores, drawsTested: N };
  }

  return {
    getPermInfo,
    getPermutations,
    inspectNumberTraits,
    exactIboxHitPct,
    filterDrawsByWindow,
    computeAnalytics,
    getStrategyWeights,
    generatePredictions,
    scoreSpecificNumber,
    computeConsensusTop4,
    runBacktest,
    runBacktestComparison,
    autoCalibrateWeights,
    lookupNumberLocal,
    mergeDraws
  };
})();
