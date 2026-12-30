'use strict';

window.MY4D = window.MY4D || {};

window.MY4D.CONSTANTS = (function () {
  const OPERATORS = {
    magnum: {
      id: 'magnum',
      apiId: 'magnum',
      name: 'Magnum 4D',
      shortName: 'Magnum',
      region: 'Peninsular Malaysia',
      color: '#f5b82e',
      accentBg: 'rgba(245, 184, 46, 0.14)',
      textOnColor: '#121212',
      since: 1985,
      hasLocalArchive: true,
      githubCsvUrl: 'https://raw.githubusercontent.com/deadboy18/malaysia-4d/main/data/magnum_draws.csv',
      officialUrl: 'https://www.magnum4d.my/',
      drawVenue: 'Magnum House, Jalan Pudu, KL'
    },
    sportstoto: {
      id: 'sportstoto',
      apiId: 'toto',
      name: 'Sports Toto 4D',
      shortName: 'Sports Toto',
      region: 'Peninsular Malaysia',
      color: '#e11d48',
      accentBg: 'rgba(225, 29, 72, 0.14)',
      textOnColor: '#ffffff',
      since: 1992,
      hasLocalArchive: true,
      githubCsvUrl: 'https://raw.githubusercontent.com/deadboy18/malaysia-4d/main/data/sportstoto_draws.csv',
      officialUrl: 'https://www.sportstoto.com.my/',
      drawVenue: 'Berjaya Times Square, KL'
    },
    damacai: {
      id: 'damacai',
      apiId: 'damacai',
      name: 'Da Ma Cai 1+3D',
      shortName: 'Da Ma Cai',
      region: 'Peninsular Malaysia',
      color: '#2563eb',
      accentBg: 'rgba(37, 99, 235, 0.15)',
      textOnColor: '#ffffff',
      since: 2005,
      hasLocalArchive: true,
      githubCsvUrl: 'https://raw.githubusercontent.com/deadboy18/malaysia-4d/main/data/damacai_draws.csv',
      officialUrl: 'https://www.damacai.com.my/',
      drawVenue: 'Pan Malaysian Pools, KL'
    },
    sabah88: {
      id: 'sabah88',
      apiId: 'sabah88',
      name: 'Sabah 88 4D',
      shortName: 'Sabah 88',
      region: 'East Malaysia',
      color: '#10b981',
      accentBg: 'rgba(16, 185, 129, 0.14)',
      textOnColor: '#06281e',
      since: 1988,
      hasLocalArchive: false,
      githubCsvUrl: null,
      officialUrl: 'https://www.diriwan88.com/',
      drawVenue: 'Kota Kinabalu, Sabah'
    },
    stc: {
      id: 'stc',
      apiId: 'stc',
      name: 'Sandakan STC 4D',
      shortName: 'STC 4D',
      region: 'East Malaysia',
      color: '#f97316',
      accentBg: 'rgba(249, 115, 22, 0.14)',
      textOnColor: '#1f1005',
      since: 1988,
      hasLocalArchive: false,
      githubCsvUrl: null,
      officialUrl: 'https://www.stc4d.com/',
      drawVenue: 'Sandakan, Sabah'
    },
    cashsweep: {
      id: 'cashsweep',
      apiId: 'cashsweep',
      name: 'Sarawak Cash Sweep',
      shortName: 'Cash Sweep',
      region: 'East Malaysia',
      color: '#8b5cf6',
      accentBg: 'rgba(139, 92, 246, 0.15)',
      textOnColor: '#ffffff',
      since: 1995,
      hasLocalArchive: false,
      githubCsvUrl: null,
      officialUrl: 'https://www.cashsweep.com.my/',
      drawVenue: 'Kuching, Sarawak'
    },
    sg: {
      id: 'sg',
      apiId: 'sg',
      name: 'Singapore 4D',
      shortName: 'SG Pools',
      region: 'Singapore',
      color: '#0ea5e9',
      accentBg: 'rgba(14, 165, 233, 0.14)',
      textOnColor: '#062030',
      since: 1986,
      hasLocalArchive: false,
      githubCsvUrl: null,
      officialUrl: 'https://www.singaporepools.com.sg/',
      drawVenue: 'Singapore Pools'
    },
    gd: {
      id: 'gd',
      apiId: 'gd',
      name: 'Grand Dragon 4D',
      shortName: 'GD Lotto',
      region: 'Regional',
      color: '#d97706',
      accentBg: 'rgba(217, 119, 6, 0.14)',
      textOnColor: '#ffffff',
      since: 2016,
      hasLocalArchive: false,
      githubCsvUrl: null,
      officialUrl: 'https://gdlotto.com/',
      drawVenue: 'Daily 7:10 PM MYT'
    }
  };

  const API_TO_LOCAL_OP = {
    magnum: 'magnum',
    toto: 'sportstoto',
    sportstoto: 'sportstoto',
    damacai: 'damacai',
    sabah88: 'sabah88',
    stc: 'stc',
    cashsweep: 'cashsweep',
    sg: 'sg',
    gd: 'gd'
  };

  const BIG_THREE_IDS = ['magnum', 'sportstoto', 'damacai'];
  const EAST_MY_IDS = ['sabah88', 'stc', 'cashsweep'];
  const REGIONAL_IDS = ['sg', 'gd'];

  // Standard Malaysia NFO Fixed-Odds Payouts per RM1 bet
  const PAYOUTS = {
    big: {
      p1: 2500,
      p2: 1000,
      p3: 500,
      sp: 180,
      co: 60,
      ev: 0.64,
      houseEdge: 36.0
    },
    small: {
      p1: 3500,
      p2: 2000,
      p3: 1000,
      sp: 0,
      co: 0,
      ev: 0.65,
      houseEdge: 35.0
    },
    ipermBig: {
      24: { p1: 105, p2: 42, p3: 21, sp: 8, co: 3 },
      12: { p1: 209, p2: 84, p3: 42, sp: 15, co: 5 },
      6:  { p1: 417, p2: 167, p3: 84, sp: 30, co: 10 },
      4:  { p1: 625, p2: 250, p3: 125, sp: 45, co: 15 },
      1:  { p1: 2500, p2: 1000, p3: 500, sp: 180, co: 60 }
    },
    ipermSmall: {
      24: { p1: 146, p2: 84, p3: 42, sp: 0, co: 0 },
      12: { p1: 292, p2: 167, p3: 84, sp: 0, co: 0 },
      6:  { p1: 584, p2: 334, p3: 167, sp: 0, co: 0 },
      4:  { p1: 875, p2: 500, p3: 250, sp: 0, co: 0 },
      1:  { p1: 3500, p2: 2000, p3: 1000, sp: 0, co: 0 }
    }
  };

  const GITHUB_RESOURCES = [
    {
      name: 'deadboy18/malaysia-4d',
      url: 'https://github.com/deadboy18/malaysia-4d',
      license: 'MIT License',
      role: 'Primary 40-Year Historical Archive (Magnum 1985, Sports Toto 1992, Da Ma Cai 2005)',
      autoUpdated: 'Auto-updated Wed / Sat / Sun at 9 PM MYT via GitHub Actions',
      dataUrls: [
        'https://raw.githubusercontent.com/deadboy18/malaysia-4d/main/data/magnum_draws.csv',
        'https://raw.githubusercontent.com/deadboy18/malaysia-4d/main/data/sportstoto_draws.csv',
        'https://raw.githubusercontent.com/deadboy18/malaysia-4d/main/data/damacai_draws.csv'
      ]
    },
    {
      name: 'oddsflowai-team/4dlivetoday-mcp',
      url: 'https://github.com/oddsflowai-team/4dlivetoday-mcp',
      license: 'CC BY 4.0 (Data) / MIT (Code)',
      role: 'Free Live REST API (No API Key, CORS-Open) for Malaysia, East Malaysia & Regional 4D',
      autoUpdated: 'Real-time on draw nights (Magnum, Toto, Da Ma Cai, Sabah 88, STC, Cash Sweep, SG, GD)',
      dataUrls: [
        'https://4dlivetoday.com/api/v1/latest',
        'https://4dlivetoday.com/api/v1/schedule',
        'https://4dlivetoday.com/api/v1/operators/magnum?limit=30'
      ]
    },
    {
      name: 'rouze-d/Malaysia-4D-Prediction',
      url: 'https://github.com/rouze-d/Malaysia-4D-Prediction',
      license: 'Open Source Reference',
      role: 'Statistical Methodologies (Hot/Cold, Sliding Window, Digit Sum, Even/Odd, Pattern Classification)',
      autoUpdated: 'Method reference for multi-strategy scoring',
      dataUrls: []
    },
    {
      name: 'arun-ks/Malaysia-4DMagnumAnalysis',
      url: 'https://github.com/arun-ks/Malaysia-4DMagnumAnalysis',
      license: 'Open Source Reference',
      role: 'Magnum 4D Distribution & Uniformity Statistical Analysis Reference',
      autoUpdated: 'Research reference for Chi-Square & uniformity validation',
      dataUrls: []
    }
  ];

  const API_BASE = 'https://4dlivetoday.com/api/v1';

  const TIER_LABELS = {
    p1: '1st Prize',
    p2: '2nd Prize',
    p3: '3rd Prize',
    sp: 'Special',
    co: 'Consolation'
  };

  const PATTERN_LABELS = {
    all_diff: { name: 'All Different (24-Perm)', short: 'All Diff', code: 'ABCD' },
    one_pair: { name: 'One Pair (12-Perm)', short: '1 Pair', code: 'AABC' },
    two_pair: { name: 'Two Pairs (6-Perm)', short: '2 Pairs', code: 'AABB' },
    triple:   { name: 'Triple (4-Perm)', short: 'Triple', code: 'AAAB' },
    quad:     { name: 'Quad (1-Perm)', short: 'Quad', code: 'AAAA' }
  };

  const SHAPE_LABELS = {
    palindrome: 'Palindrome (ABBA)',
    sequential: 'Sequential',
    mirror: 'Mirror / Bookend',
    all_even: 'All Even',
    all_odd: 'All Odd',
    balanced_eo: 'Balanced 2E / 2O'
  };

  const STRATEGIES = [
    {
      id: 'ensemble',
      name: 'Ensemble Consensus',
      tag: 'Recommended',
      desc: 'Blends all 6 statistical engines (Empirical-Bayes Positional Drums, EWMA Hot Momentum, Overdue Reversion, Markov + 2D/3D Chain, Sum & Parity Balance & Cross-Operator Sync).'
    },
    {
      id: 'hot_momentum',
      name: 'EWMA Hot Momentum',
      tag: 'Trend',
      desc: 'Prioritizes digits and numbers with elevated exponentially-decayed hit velocity (45-draw half-life) combined with positional momentum.'
    },
    {
      id: 'overdue_gap',
      name: 'Overdue / Gap Reversion',
      tag: 'Contrarian',
      desc: 'Targets numbers whose current drought exceeds the historical median gap (statistical mean-reversion explorer).'
    },
    {
      id: 'markov_chain',
      name: 'Markov + 2D/3D Chain',
      tag: 'Sequence',
      desc: 'Builds 4-digit candidates using Dirichlet-smoothed Markov transitions plus Front-2D, Back-2D, and Tail-3D (1+3D) density.'
    },
    {
      id: 'positional_freq',
      name: 'Empirical-Bayes Positional Drums',
      tag: 'Classic',
      desc: 'Scores combinations from the shrunk 4x10 drum digit matrix across Thousands, Hundreds, Tens, and Ones drums.'
    },
    {
      id: 'balanced_harmonic',
      name: 'Balanced Sum & Parity',
      tag: 'Structure',
      desc: 'Focuses on the peak bell-curve digit sum zone (14-22), 2-Even/2-Odd parity, and 2-Big(5-9)/2-Small(0-4) symmetry.'
    },
    {
      id: 'cross_operator',
      name: 'Cross-Operator Convergence',
      tag: 'Big 3 Sync',
      desc: 'Identifies numbers and digit signatures appearing frequently across Magnum 4D, Sports Toto, and Da Ma Cai simultaneously.'
    }
  ];

  // Utility: Malaysia Time (Asia/Kuala_Lumpur) formatting
  function getMytParts(dateObj) {
    const d = dateObj || new Date();
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kuala_Lumpur',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = {};
    for (const p of fmt.formatToParts(d)) {
      parts[p.type] = p.value;
    }
    return {
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
      weekday: parts.weekday,
      hour: Number(parts.hour === '24' ? 0 : parts.hour),
      minute: Number(parts.minute),
      second: Number(parts.second),
      isoDate: `${parts.year}-${parts.month}-${parts.day}`
    };
  }

  // Compute next regular Malaysia 4D draw (Wed, Sat, Sun at 19:00 MYT)
  // Optionally accepts live schedule array from 4dlivetoday.com to include Special Tuesday draws!
  function getNextDrawInfo(liveSchedule) {
    const now = new Date();
    const mytNow = getMytParts(now);

    if (Array.isArray(liveSchedule) && liveSchedule.length > 0) {
      for (const item of liveSchedule) {
        if (!item || !item.date) continue;
        const target = new Date(`${item.date}T19:00:00+08:00`);
        if (target.getTime() > now.getTime()) {
          return {
            date: item.date,
            kind: item.kind || 'regular',
            targetMs: target.getTime(),
            operators: item.operators || []
          };
        }
      }
    }

    const drawDays = new Set([0, 3, 6]);
    const baseMidnightMyt = new Date(`${mytNow.isoDate}T00:00:00+08:00`);
    for (let offset = 0; offset <= 7; offset++) {
      const candidate = new Date(baseMidnightMyt.getTime() + offset * 86400000);
      const cMyt = getMytParts(candidate);
      const target = new Date(`${cMyt.isoDate}T19:00:00+08:00`);
      const dayIndex = new Date(`${cMyt.isoDate}T12:00:00+08:00`).getUTCDay();
      if (drawDays.has(dayIndex) && target.getTime() > now.getTime()) {
        return {
          date: cMyt.isoDate,
          kind: 'regular',
          targetMs: target.getTime(),
          operators: [
            { id: 'magnum', name: 'Magnum 4D' },
            { id: 'toto', name: 'Sports Toto 4D' },
            { id: 'damacai', name: 'Da Ma Cai 1+3D' }
          ]
        };
      }
    }

    return null;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalize4D(val) {
    if (val == null) return null;
    const s = String(val).trim();
    if (!s || s === 'nan' || s === 'NaN' || s === 'null' || s === 'None') return null;
    const cleaned = s.includes('.') ? s.split('.')[0] : s;
    if (!/^\d{1,4}$/.test(cleaned)) return null;
    return cleaned.padStart(4, '0');
  }

  function formatDateDisplay(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '—';
    const d = new Date(`${isoDate}T12:00:00+08:00`);
    return new Intl.DateTimeFormat('en-MY', {
      timeZone: 'Asia/Kuala_Lumpur',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(d);
  }

  return {
    OPERATORS,
    API_TO_LOCAL_OP,
    BIG_THREE_IDS,
    EAST_MY_IDS,
    REGIONAL_IDS,
    PAYOUTS,
    GITHUB_RESOURCES,
    API_BASE,
    TIER_LABELS,
    PATTERN_LABELS,
    SHAPE_LABELS,
    STRATEGIES,
    getMytParts,
    getNextDrawInfo,
    escapeHtml,
    normalize4D,
    formatDateDisplay
  };
})();
