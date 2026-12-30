'use strict';

window.MY4D = window.MY4D || {};

window.MY4D.DATA_STORE = (function () {
  const { OPERATORS, API_TO_LOCAL_OP, API_BASE, BIG_THREE_IDS, normalize4D } = window.MY4D.CONSTANTS;
  const { mergeDraws } = window.MY4D.ENGINE;

  const STORAGE_KEYS = {
    EXTRA_DRAWS: 'my4d_extra_draws_v1',
    LIVE_LATEST: 'my4d_live_latest_v1',
    LIVE_SCHEDULE: 'my4d_live_schedule_v1',
    SYNC_META: 'my4d_sync_meta_v1',
    SAVED_PICKS: 'my4d_saved_picks_v2',
    LEGACY_PICKS: 'my4d_saved_picks_v1',
    BUDGET_CAP_RM: 'my4d_budget_cap_rm_v1',
    THEME: 'my4d_theme_v1'
  };

  const IDB_NAME = 'my4d_pulse_archive_v1';
  const IDB_STORE = 'operator_bundles';

  const state = {
    datasets: {
      magnum: [],
      sportstoto: [],
      damacai: [],
      sabah88: [],
      stc: [],
      cashsweep: [],
      sg: [],
      gd: []
    },
    liveLatest: [],
    liveSchedule: [],
    syncMeta: {
      lastGithubSync: null,
      lastApiSync: null,
      apiOnline: false,
      githubOnline: false,
      idbCached: false,
      bundledDate: '2026-12-27'
    }
  };

  function parseCompactBundle(raw) {
    if (!raw || typeof raw !== 'string') return [];
    const lines = raw.split('\n');
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const p = line.split('|');
      if (p.length < 3) continue;
      const date = p[0];
      const drawSeq = p[1];
      const groups = p[2].split(';');
      const main = (groups[0] || '').split(',');
      const sp = groups[1] ? groups[1].split(',').filter(Boolean) : [];
      const co = groups[2] ? groups[2].split(',').filter(Boolean) : [];
      out.push({
        date,
        drawSeq,
        p1: main[0] || null,
        p2: main[1] || null,
        p3: main[2] || null,
        sp,
        co
      });
    }
    return out;
  }

  function serializeCompactBundle(draws) {
    if (!Array.isArray(draws) || !draws.length) return '';
    const rows = [];
    for (let i = 0; i < draws.length; i++) {
      const d = draws[i];
      if (!d || !d.date) continue;
      rows.push(
        `${d.date}|${d.drawSeq || ''}|${d.p1 || ''},${d.p2 || ''},${d.p3 || ''};${(d.sp || []).join(',')};${(d.co || []).join(',')}`
      );
    }
    return rows.join('\n');
  }

  function openArchiveIdb() {
    return new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function saveAllDatasetsToIdb() {
    const db = await openArchiveIdb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        for (const opId of Object.keys(state.datasets)) {
          const arr = state.datasets[opId];
          if (arr && arr.length > 0) {
            store.put(serializeCompactBundle(arr), opId);
          }
        }
        tx.oncomplete = () => {
          state.syncMeta.idbCached = true;
          db.close();
          resolve(true);
        };
        tx.onerror = () => {
          db.close();
          resolve(false);
        };
      } catch (_) {
        db.close();
        resolve(false);
      }
    });
  }

  async function hydrateFromIdb() {
    const db = await openArchiveIdb();
    if (!db) return 0;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const ops = Object.keys(state.datasets);
        let pending = ops.length;
        let restoredDraws = 0;

        ops.forEach((opId) => {
          const req = store.get(opId);
          req.onsuccess = () => {
            if (typeof req.result === 'string' && req.result.length > 0) {
              const parsed = parseCompactBundle(req.result);
              if (parsed.length) {
                state.datasets[opId] = mergeDraws(state.datasets[opId], parsed);
                restoredDraws += state.datasets[opId].length;
              }
            }
            pending--;
            if (pending === 0) {
              if (restoredDraws > 0) state.syncMeta.idbCached = true;
              db.close();
              resolve(restoredDraws);
            }
          };
          req.onerror = () => {
            pending--;
            if (pending === 0) {
              db.close();
              resolve(restoredDraws);
            }
          };
        });
      } catch (_) {
        db.close();
        resolve(0);
      }
    });
  }

  function parseCsvText(csvText) {
    if (!csvText || typeof csvText !== 'string') return [];
    const lines = csvText.split(/\r?\n/);
    if (lines.length < 2) return [];

    const header = lines[0].toLowerCase().split(',').map((h) => h.trim());
    const dateIdx = header.findIndex((h) => h === 'date' || h === 'draw_date' || h.includes('date'));
    const seqIdx = header.findIndex((h) => h === 'draw_seq' || h === 'draw_no' || h === 'draw');
    const p1Idx = header.findIndex((h) => h === 'prize_1' || h === '1st' || h === 'first');

    const out = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const cols = line.split(',');

      if (p1Idx >= 0 && cols.length >= p1Idx + 3) {
        const dtRaw = dateIdx >= 0 ? cols[dateIdx].trim() : '';
        const date = normalizeDateStr(dtRaw);
        if (!date) continue;
        const drawSeq = seqIdx >= 0 ? cols[seqIdx].trim() : String(i);
        const p1 = normalize4D(cols[p1Idx]);
        const p2 = normalize4D(cols[p1Idx + 1]);
        const p3 = normalize4D(cols[p1Idx + 2]);
        const sp = [];
        for (let c = p1Idx + 3; c < Math.min(cols.length, p1Idx + 13); c++) {
          const n = normalize4D(cols[c]);
          if (n) sp.push(n);
        }
        const co = [];
        for (let c = p1Idx + 13; c < Math.min(cols.length, p1Idx + 23); c++) {
          const n = normalize4D(cols[c]);
          if (n) co.push(n);
        }
        if (p1 || p2 || p3) {
          out.push({ date, drawSeq, p1, p2, p3, sp, co });
        }
      } else {
        let date = normalizeDateStr(cols[0]) || normalizeDateStr(cols[1]);
        if (!date) continue;
        const nums = [];
        for (let c = 0; c < cols.length; c++) {
          if (cols[c].includes('-') || cols[c].includes('/')) continue;
          const n = normalize4D(cols[c]);
          if (n) nums.push(n);
        }
        if (nums.length >= 3) {
          out.push({
            date,
            drawSeq: String(i),
            p1: nums[0],
            p2: nums[1],
            p3: nums[2],
            sp: nums.slice(3, 13),
            co: nums.slice(13, 23)
          });
        }
      }
    }
    return out;
  }

  function normalizeDateStr(raw) {
    if (!raw) return null;
    const s = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m1 = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (m1) return `${m1[3]}-${m1[2]}-${m1[1]}`;
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      const y = d.getFullYear();
      const mo = String(d.getMonth() + 1).padStart(2, '0');
      const dy = String(d.getDate()).padStart(2, '0');
      if (y >= 1980 && y <= 2040) return `${y}-${mo}-${dy}`;
    }
    return null;
  }

  function convertApiDraw(rec) {
    if (!rec || !rec.date) return null;
    return {
      date: rec.date,
      drawSeq: rec.draw_no || '',
      p1: normalize4D(rec.first),
      p2: normalize4D(rec.second),
      p3: normalize4D(rec.third),
      sp: Array.isArray(rec.special) ? rec.special.map(normalize4D).filter(Boolean) : [],
      co: Array.isArray(rec.consolation) ? rec.consolation.map(normalize4D).filter(Boolean) : [],
      status: rec.status || 'checked',
      sourceUrl: rec.url || 'https://4dlivetoday.com'
    };
  }

  function loadJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJsonStorage(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {
      // Storage quota full or unavailable
    }
  }

  function initOffline() {
    const bundled = window.__MY4D_BUNDLED__ || {};
    for (const opId of BIG_THREE_IDS) {
      if (bundled[opId]) {
        state.datasets[opId] = parseCompactBundle(bundled[opId]);
      }
    }

    const extraByOp = loadJsonStorage(STORAGE_KEYS.EXTRA_DRAWS, {});
    for (const opId of Object.keys(extraByOp)) {
      if (state.datasets[opId] && Array.isArray(extraByOp[opId])) {
        state.datasets[opId] = mergeDraws(state.datasets[opId], extraByOp[opId]);
      }
    }

    const cachedLatest = loadJsonStorage(STORAGE_KEYS.LIVE_LATEST, []);
    if (Array.isArray(cachedLatest) && cachedLatest.length) {
      state.liveLatest = cachedLatest;
    }

    const cachedSchedule = loadJsonStorage(STORAGE_KEYS.LIVE_SCHEDULE, []);
    if (Array.isArray(cachedSchedule) && cachedSchedule.length) {
      state.liveSchedule = cachedSchedule;
    }

    const savedMeta = loadJsonStorage(STORAGE_KEYS.SYNC_META, null);
    if (savedMeta) {
      state.syncMeta = Object.assign({}, state.syncMeta, savedMeta, {
        apiOnline: false,
        githubOnline: false
      });
    }

    return state;
  }

  function persistExtraDraws() {
    const hasBundledJs = Boolean(window.__MY4D_BUNDLED__ && window.__MY4D_BUNDLED__.magnum);
    const extra = {};
    for (const opId of Object.keys(state.datasets)) {
      const list = state.datasets[opId];
      if (!list || !list.length) continue;
      if (hasBundledJs && OPERATORS[opId] && OPERATORS[opId].hasLocalArchive) {
        const newer = list.filter((d) => d.date > '2026-12-27');
        if (newer.length) extra[opId] = newer;
      } else {
        extra[opId] = list.slice(-150);
      }
    }
    saveJsonStorage(STORAGE_KEYS.EXTRA_DRAWS, extra);
    saveJsonStorage(STORAGE_KEYS.SYNC_META, state.syncMeta);
    saveAllDatasetsToIdb();
  }

  async function syncLiveApi(onProgress) {
    const report = (msg) => { if (typeof onProgress === 'function') onProgress(msg); };
    const summary = { ok: false, updatedOperators: [], newDrawsCount: 0, error: null };

    try {
      report('Connecting to 4dlivetoday.com free API...');
      const [latestRes, schedRes] = await Promise.all([
        fetch(`${API_BASE}/latest`, { cache: 'no-cache' }),
        fetch(`${API_BASE}/schedule`, { cache: 'no-cache' })
      ]);

      if (!latestRes.ok) throw new Error(`API HTTP ${latestRes.status}`);
      const latestJson = await latestRes.json();
      const latestList = (latestJson && latestJson.data && latestJson.data.results) || [];

      state.liveLatest = latestList;
      saveJsonStorage(STORAGE_KEYS.LIVE_LATEST, latestList);

      for (const rec of latestList) {
        const localOp = API_TO_LOCAL_OP[rec.operator];
        if (!localOp || !state.datasets[localOp]) continue;
        const converted = convertApiDraw(rec);
        if (!converted) continue;
        const before = state.datasets[localOp].length;
        state.datasets[localOp] = mergeDraws(state.datasets[localOp], [converted]);
        if (state.datasets[localOp].length > before) {
          summary.newDrawsCount += (state.datasets[localOp].length - before);
        }
        if (!summary.updatedOperators.includes(localOp)) summary.updatedOperators.push(localOp);
      }

      if (schedRes.ok) {
        const schedJson = await schedRes.json();
        const schedList = (schedJson && schedJson.data && schedJson.data.schedule) || [];
        state.liveSchedule = schedList;
        saveJsonStorage(STORAGE_KEYS.LIVE_SCHEDULE, schedList);
      }

      report('Fetching recent 30 draws for Malaysia & East Malaysia operators...');
      const recentTargets = ['magnum', 'toto', 'damacai', 'sabah88', 'stc', 'cashsweep'];
      const recentResults = await Promise.allSettled(
        recentTargets.map((apiOp) =>
          fetch(`${API_BASE}/operators/${apiOp}?limit=30`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null))
        )
      );

      for (let i = 0; i < recentTargets.length; i++) {
        const res = recentResults[i];
        if (res.status !== 'fulfilled' || !res.value || !res.value.data) continue;
        const localOp = API_TO_LOCAL_OP[recentTargets[i]];
        const draws = (res.value.data.results || []).map(convertApiDraw).filter(Boolean);
        if (draws.length && state.datasets[localOp]) {
          const before = state.datasets[localOp].length;
          state.datasets[localOp] = mergeDraws(state.datasets[localOp], draws);
          summary.newDrawsCount += Math.max(0, state.datasets[localOp].length - before);
        }
      }

      state.syncMeta.lastApiSync = new Date().toISOString();
      state.syncMeta.apiOnline = true;
      persistExtraDraws();
      summary.ok = true;
      report('Live API sync complete!');
    } catch (err) {
      state.syncMeta.apiOnline = false;
      summary.error = err && err.message ? err.message : 'Unable to reach 4dlivetoday.com API';
      report(`Live API offline: ${summary.error}`);
    }

    return summary;
  }

  async function syncGitHubCsvs(onProgress) {
    const report = (msg) => { if (typeof onProgress === 'function') onProgress(msg); };
    const summary = { ok: false, added: 0, operators: {}, error: null };

    try {
      report('Downloading 40-year Magnum, Sports Toto & Da Ma Cai archives in parallel...');
      const downloads = await Promise.all(
        BIG_THREE_IDS.map(async (opId) => {
          const op = OPERATORS[opId];
          const res = await fetch(op.githubCsvUrl, { cache: 'no-cache' });
          if (!res.ok) throw new Error(`${op.name} GitHub HTTP ${res.status}`);
          const text = await res.text();
          return { opId, parsed: parseCsvText(text) };
        })
      );

      for (const item of downloads) {
        const before = state.datasets[item.opId].length;
        state.datasets[item.opId] = mergeDraws(state.datasets[item.opId], item.parsed);
        const delta = Math.max(0, state.datasets[item.opId].length - before);
        summary.added += delta;
        summary.operators[item.opId] = { total: state.datasets[item.opId].length, added: delta };
      }

      state.syncMeta.lastGithubSync = new Date().toISOString();
      state.syncMeta.githubOnline = true;
      persistExtraDraws();
      summary.ok = true;
      report('GitHub 40-year archive synced and cached locally in IndexedDB!');
    } catch (err) {
      state.syncMeta.githubOnline = false;
      summary.error = err && err.message ? err.message : 'Unable to reach raw.githubusercontent.com';
      report(`GitHub sync failed: ${summary.error}`);
    }

    return summary;
  }

  async function fetchLiveNumberLookup(num) {
    const clean = normalize4D(num);
    if (!clean) return null;
    try {
      const res = await fetch(`${API_BASE}/numbers/${clean}`, { cache: 'no-cache' });
      if (!res.ok) return null;
      const json = await res.json();
      return json && json.data ? json.data : null;
    } catch (_) {
      return null;
    }
  }

  function importCustomCsv(opId, csvText) {
    if (!state.datasets[opId]) return { ok: false, error: 'Unknown operator' };
    const parsed = parseCsvText(csvText);
    if (!parsed.length) return { ok: false, error: 'No valid 4D draw rows found in CSV file.' };
    const before = state.datasets[opId].length;
    state.datasets[opId] = mergeDraws(state.datasets[opId], parsed);
    const added = Math.max(0, state.datasets[opId].length - before);
    persistExtraDraws();
    return { ok: true, parsed: parsed.length, added, total: state.datasets[opId].length };
  }

  function exportOperatorCsv(opId) {
    const draws = state.datasets[opId] || [];
    const header = [
      'draw_seq', 'date', 'prize_1', 'prize_2', 'prize_3',
      'special_1', 'special_2', 'special_3', 'special_4', 'special_5',
      'special_6', 'special_7', 'special_8', 'special_9', 'special_10',
      'consol_1', 'consol_2', 'consol_3', 'consol_4', 'consol_5',
      'consol_6', 'consol_7', 'consol_8', 'consol_9', 'consol_10'
    ].join(',');
    const rows = [header];
    for (const d of draws) {
      const sp = Array.from({ length: 10 }, (_, idx) => (d.sp && d.sp[idx]) || '');
      const co = Array.from({ length: 10 }, (_, idx) => (d.co && d.co[idx]) || '');
      rows.push([d.drawSeq || '', d.date || '', d.p1 || '', d.p2 || '', d.p3 || '', ...sp, ...co].join(','));
    }
    return rows.join('\n');
  }

  function getSavedPicks() {
    const v2 = loadJsonStorage(STORAGE_KEYS.SAVED_PICKS, null);
    if (Array.isArray(v2)) return v2;
    const legacy = loadJsonStorage(STORAGE_KEYS.LEGACY_PICKS, []);
    if (Array.isArray(legacy) && legacy.length) {
      const migrated = legacy.map((p) => Object.assign({ mode: 'ibox' }, p));
      saveJsonStorage(STORAGE_KEYS.SAVED_PICKS, migrated);
      return migrated;
    }
    return [];
  }

  function savePicks(picks) {
    saveJsonStorage(STORAGE_KEYS.SAVED_PICKS, picks);
  }

  function getBudgetCapRm() {
    const val = Number(loadJsonStorage(STORAGE_KEYS.BUDGET_CAP_RM, 10));
    return Number.isFinite(val) && val > 0 ? val : 10;
  }

  function saveBudgetCapRm(val) {
    const clean = Math.max(1, Math.min(5000, Number(val) || 10));
    saveJsonStorage(STORAGE_KEYS.BUDGET_CAP_RM, clean);
    return clean;
  }

  function getCombinedBigThreeDraws() {
    const merged = [];
    for (const opId of BIG_THREE_IDS) {
      for (const d of state.datasets[opId]) {
        merged.push(Object.assign({ operator: opId }, d));
      }
    }
    merged.sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
    return merged;
  }

  function getTotalStatsSummary() {
    let totalDraws = 0;
    let totalNumbers = 0;
    let earliest = '9999-99-99';
    let latest = '0000-00-00';
    for (const opId of BIG_THREE_IDS) {
      const arr = state.datasets[opId];
      if (!arr || !arr.length) continue;
      totalDraws += arr.length;
      for (const d of arr) {
        if (d.date < earliest) earliest = d.date;
        if (d.date > latest) latest = d.date;
        totalNumbers += (d.p1 ? 1 : 0) + (d.p2 ? 1 : 0) + (d.p3 ? 1 : 0) + (d.sp ? d.sp.length : 0) + (d.co ? d.co.length : 0);
      }
    }
    return { totalDraws, totalNumbers, earliest, latest };
  }

  return {
    state,
    STORAGE_KEYS,
    initOffline,
    hydrateFromIdb,
    saveAllDatasetsToIdb,
    syncLiveApi,
    syncGitHubCsvs,
    fetchLiveNumberLookup,
    importCustomCsv,
    exportOperatorCsv,
    getSavedPicks,
    savePicks,
    getBudgetCapRm,
    saveBudgetCapRm,
    getCombinedBigThreeDraws,
    getTotalStatsSummary,
    loadJsonStorage,
    saveJsonStorage
  };
})();
