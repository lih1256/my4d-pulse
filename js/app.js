'use strict';

window.MY4D = window.MY4D || {};

(function () {
  const C = window.MY4D.CONSTANTS;
  const E = window.MY4D.ENGINE;
  const DS = window.MY4D.DATA_STORE;
  const CH = window.MY4D.CHARTS;

  const appState = {
    activeTab: 'predictor',
    predOp: 'all',          // 'all' | 'magnum' | 'sportstoto' | 'damacai' | 'sabah88' | 'stc' | 'cashsweep'
    predStrategy: 'ensemble',
    predWindow: '1y',
    predTier: 'top3_weighted',
    predPattern: 'any',
    predCount: 8,
    predRandomness: 0,
    matchDrawDay: true,
    customWeights: { positional: 22, hot: 20, overdue: 16, markov: 16, balanced: 14, cross: 12 },
    excludeDigits: new Set(),
    lastPredictions: [],
    lastConsensus: [],
    analyticsOp: 'magnum',
    analyticsWindow: 'all',
    analyticsRankKey: 'hotAll',
    liveFilter: 'malaysia',
    savedPicks: [],
    analyticsCache: new Map()
  };

  function $(id) {
    return document.getElementById(id);
  }

  function showToast(msg) {
    const host = $('toastContainer');
    if (!host) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  // Retrieve draws for an operator key (including 'all' Big 3 combined)
  function getDrawsForOp(opKey) {
    if (opKey === 'all') return DS.getCombinedBigThreeDraws();
    return DS.state.datasets[opKey] || [];
  }

  function getCachedAnalytics(opKey, windowKey, tierMode) {
    const draws = getDrawsForOp(opKey);
    const cacheKey = `${opKey}|${windowKey}|${tierMode}|${draws.length}`;
    if (appState.analyticsCache.has(cacheKey)) {
      return appState.analyticsCache.get(cacheKey);
    }
    const filtered = E.filterDrawsByWindow(draws, windowKey);
    const computed = E.computeAnalytics(filtered, { tierMode });
    appState.analyticsCache.set(cacheKey, computed);
    return computed;
  }

  // ========================
  // THEME & CLOCK
  // ========================
  function initTheme() {
    const saved = DS.loadJsonStorage(DS.STORAGE_KEYS.THEME, 'dark');
    applyTheme(saved === 'light' ? 'light' : 'dark');
    $('btnThemeToggle').addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      const next = cur === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      DS.saveJsonStorage(DS.STORAGE_KEYS.THEME, next);
    });
  }

  function applyTheme(mode) {
    document.documentElement.setAttribute('data-theme', mode);
    $('btnThemeToggle').innerHTML = mode === 'dark' ? '&#9788;' : '&#9790;';
    $('btnThemeToggle').title = mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  }

  function updateClockAndCountdown() {
    const next = C.getNextDrawInfo(DS.state.liveSchedule);
    const myt = C.getMytParts(new Date());
    const hh = String(myt.hour).padStart(2, '0');
    const mm = String(myt.minute).padStart(2, '0');
    const ss = String(myt.second).padStart(2, '0');

    if (next) {
      const diffSec = Math.max(0, Math.floor((next.targetMs - Date.now()) / 1000));
      const d = Math.floor(diffSec / 86400);
      const h = Math.floor((diffSec % 86400) / 3600);
      const m = Math.floor((diffSec % 3600) / 60);
      const s = diffSec % 60;
      const cdStr = d > 0 ? `${d}d ${h}h ${String(m).padStart(2, '0')}m` : `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
      $('countdownText').textContent = `Next Draw: ${cdStr} (MYT ${hh}:${mm})`;
      $('kpiNextDraw').textContent = C.formatDateDisplay(next.date);
      $('kpiNextKind').textContent = next.kind === 'special'
        ? 'Special Tuesday Draw — 7:00 PM MYT'
        : `Regular Draw — 7:00 PM MYT (Now ${hh}:${mm}:${ss})`;
    } else {
      $('countdownText').textContent = `MYT ${hh}:${mm}:${ss}`;
    }
  }

  // ========================
  // TABS & KEYBOARD NAV
  // ========================
  function initTabs() {
    const tabs = Array.from(document.querySelectorAll('.tab-btn[role="tab"]'));
    tabs.forEach((btn, idx) => {
      btn.addEventListener('click', () => switchTab(btn.id.replace('tab-', '')));
      btn.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
          ev.preventDefault();
          const dir = ev.key === 'ArrowRight' ? 1 : -1;
          const nextBtn = tabs[(idx + dir + tabs.length) % tabs.length];
          nextBtn.focus();
          switchTab(nextBtn.id.replace('tab-', ''));
        }
      });
    });
  }

  function switchTab(tabKey) {
    appState.activeTab = tabKey;
    document.querySelectorAll('.tab-btn[role="tab"]').forEach((b) => {
      const active = b.id === `tab-${tabKey}`;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel[role="tabpanel"]').forEach((p) => {
      p.hidden = p.id !== `panel-${tabKey}`;
    });

    if (tabKey === 'analytics') renderAnalyticsView();
    else if (tabKey === 'live') renderLiveResultsView();
    else if (tabKey === 'lookup') runNumberLookup($('lookupInput').value || '8838', false);
    else if (tabKey === 'slip') renderSavedSlipView();
    else if (tabKey === 'resources') renderResourcesView();
  }

  // ========================
  // KPI HEADER SUMMARY
  // ========================
  function updateHeaderKpis() {
    const s = DS.getTotalStatsSummary();
    $('kpiDraws').textContent = s.totalDraws.toLocaleString();
    $('kpiNumbers').textContent = s.totalNumbers.toLocaleString();
    const hasData = s.totalDraws > 0 && s.latest !== '0000-00-00';
    $('kpiLatestDate').textContent = hasData ? C.formatDateDisplay(s.latest) : 'Loading...';
    $('kpiRange').textContent = hasData
      ? `${s.earliest.slice(0, 4)}–${s.latest.slice(0, 4)} (Magnum, Toto, Da Ma Cai)`
      : 'Syncing 1985–2026 MIT Archive...';
    $('archiveStatusLine').textContent = hasData
      ? `${s.totalDraws.toLocaleString()} draws indexed (${s.earliest.slice(0, 4)}–${s.latest}) • MIT + CC BY 4.0 Open Data`
      : 'Loading 40-year Malaysia 4D open-data archive...';

    const dot = $('syncDot');
    if (DS.state.syncMeta.apiOnline || DS.state.syncMeta.githubOnline) {
      dot.classList.remove('offline');
      $('kpiSourceStatus').textContent = 'Live Synced (4dlivetoday + GitHub)';
    } else {
      dot.classList.add('offline');
      $('kpiSourceStatus').textContent = '100% Offline Mode (No Auto-Network Calls)';
    }
  }

  // ========================
  // TAB 1: PREDICTOR LAB
  // ========================
  function initPredictorControls() {
    // Strategy dropdown (including Custom Formula option)
    const stratSel = $('predStrategy');
    stratSel.innerHTML = C.STRATEGIES.map((s) =>
      `<option value="${s.id}">${C.escapeHtml(s.name)} (${C.escapeHtml(s.tag)})</option>`
    ).join('') + '<option value="custom">Custom Formula (Using Sliders Below)</option>';
    updateStrategyDesc();
    syncSlidersFromStrategy();

    // Exclude digit toggle row (0-9)
    const exRow = $('excludeDigitRow');
    exRow.innerHTML = Array.from({ length: 10 }, (_, d) =>
      `<button type="button" class="digit-toggle" data-ex-digit="${d}" aria-pressed="false">${d}</button>`
    ).join('');
    exRow.querySelectorAll('.digit-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = Number(btn.getAttribute('data-ex-digit'));
        if (appState.excludeDigits.has(d)) {
          appState.excludeDigits.delete(d);
          btn.classList.remove('excluded');
          btn.setAttribute('aria-pressed', 'false');
        } else {
          if (appState.excludeDigits.size >= 8) {
            showToast('Keep at least 2 digits allowed.');
            return;
          }
          appState.excludeDigits.add(d);
          btn.classList.add('excluded');
          btn.setAttribute('aria-pressed', 'true');
        }
        runPredictions();
      });
    });

    // Lock digit inputs: keep numeric single digit only
    ['lockD0', 'lockD1', 'lockD2', 'lockD3'].forEach((id) => {
      const inp = $(id);
      inp.addEventListener('input', () => {
        inp.value = inp.value.replace(/[^0-9]/g, '').slice(0, 1);
        runPredictions();
      });
    });

    stratSel.addEventListener('change', () => {
      appState.predStrategy = stratSel.value;
      updateStrategyDesc();
      if (appState.predStrategy !== 'custom') syncSlidersFromStrategy();
      runPredictions();
    });

    // Weight & randomness sliders
    const sliderMap = [
      ['wPos', 'wPosVal', 'positional'],
      ['wHot', 'wHotVal', 'hot'],
      ['wOver', 'wOverVal', 'overdue'],
      ['wMark', 'wMarkVal', 'markov'],
      ['wBal', 'wBalVal', 'balanced'],
      ['wCross', 'wCrossVal', 'cross']
    ];
    sliderMap.forEach(([sId, vId, key]) => {
      $(sId).addEventListener('input', () => {
        appState.customWeights[key] = Number($(sId).value);
        appState.predStrategy = 'custom';
        $('predStrategy').value = 'custom';
        updateStrategyDesc();
        refreshSliderLabels();
        runPredictions(false);
      });
    });

    $('wRand').addEventListener('input', () => {
      appState.predRandomness = Number($('wRand').value) / 100;
      const pct = Number($('wRand').value);
      $('wRandVal').textContent = pct === 0 ? '0% (Pure Top Math)' : `${pct}% Shuffle`;
      runPredictions(false);
    });

    // Score My Own 4D form
    $('scoreMyNumInput').addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
    });
    $('scoreMyNumForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const num = C.normalize4D($('scoreMyNumInput').value);
      if (!num) {
        showToast('Enter any 4-digit number (0000–9999) to score it.');
        return;
      }
      $('scoreMyNumInput').value = num;
      const analytics = getCachedAnalytics(appState.predOp, appState.predWindow, appState.predTier);
      const crossOps = C.BIG_THREE_IDS.map((id) => getCachedAnalytics(id, appState.predWindow, appState.predTier));
      const scored = E.scoreSpecificNumber(num, analytics, {
        strategy: appState.predStrategy,
        customWeights: appState.customWeights
      }, crossOps);
      if (scored) openWhyPickModal(scored, true);
    });

    $('btnExplainFormula').addEventListener('click', openHowItWorksModal);

    $('predWindow').addEventListener('change', (e) => {
      appState.predWindow = e.target.value;
      runPredictions();
    });
    $('predTier').addEventListener('change', (e) => {
      appState.predTier = e.target.value;
      runPredictions();
    });
    $('predPattern').addEventListener('change', (e) => {
      appState.predPattern = e.target.value;
      runPredictions();
    });
    $('predCount').addEventListener('change', (e) => {
      appState.predCount = Number(e.target.value);
      runPredictions();
    });
    $('predSeed').addEventListener('input', () => runPredictions());

    $('btnGeneratePreds').addEventListener('click', () => runPredictions(true));
    $('btnBacktest').addEventListener('click', openBacktestModal);

    // 1-Click Quick Presets
    $('btnPresetMaxHit').addEventListener('click', () => {
      appState.predOp = 'all';
      appState.predStrategy = 'ensemble';
      appState.predWindow = '1y';
      appState.predTier = 'all';
      appState.predPattern = 'all_diff';
      appState.predRandomness = 0;
      $('predStrategy').value = 'ensemble';
      $('predWindow').value = '1y';
      $('predTier').value = 'all';
      $('predPattern').value = 'all_diff';
      $('wRand').value = '0';
      $('wRandVal').textContent = '0% (Pure Top Math)';
      updateStrategyDesc();
      syncSlidersFromStrategy();
      renderPredictorOperatorPills();
      runPredictions(false);
      showToast('Max Hit % Preset: All Big 3 + 24-Perm iBox (15.3% Big 3 hit chance per pick!)');
    });

    $('btnPresetHot').addEventListener('click', () => {
      appState.predStrategy = 'hot_momentum';
      appState.predWindow = 'last100';
      appState.predTier = 'top3_weighted';
      appState.predPattern = 'all_diff';
      $('predStrategy').value = 'hot_momentum';
      $('predWindow').value = 'last100';
      $('predTier').value = 'top3_weighted';
      $('predPattern').value = 'all_diff';
      updateStrategyDesc();
      syncSlidersFromStrategy();
      runPredictions(false);
      showToast('Hot Momentum Preset: Last 100 Draws + Top 3 Weighted + 24-Perm iBox');
    });

    $('btnPresetSmartRand').addEventListener('click', () => {
      appState.predStrategy = 'balanced_harmonic';
      appState.predPattern = 'all_diff';
      $('predStrategy').value = 'balanced_harmonic';
      $('predPattern').value = 'all_diff';
      $('predSeed').value = '';
      updateStrategyDesc();
      syncSlidersFromStrategy();
      runPredictions('smart_random');
      showToast('Smart High-Fit Random: fresh random picks sampled strictly from top 24-perm balanced pool!');
    });

    $('btnAutoCalibrate').addEventListener('click', () => {
      const opKey = appState.predOp === 'all' ? 'magnum' : appState.predOp;
      const draws = getDrawsForOp(opKey);
      showToast('Running 45-draw walk-forward calibration...');
      setTimeout(() => {
        const cal = E.autoCalibrateWeights(draws);
        if (!cal) {
          showToast('Need at least 165 draws for walk-forward calibration.');
          return;
        }
        appState.customWeights = Object.assign({}, cal.best.weights);
        appState.predStrategy = 'custom';
        appState.predPattern = 'all_diff';
        $('predStrategy').value = 'custom';
        $('predPattern').value = 'all_diff';
        updateStrategyDesc();
        syncSlidersFromStrategy();
        runPredictions(false);
        showToast(`Calibrated to "${cal.best.name}" (${cal.best.iboxHits} iBox / ${cal.best.exactHits} exact in ${cal.drawsTested} draws)`);
      }, 20);
    });

    $('chkMatchDrawDay').addEventListener('change', (e) => {
      appState.matchDrawDay = !!e.target.checked;
      runPredictions(false);
    });
    $('btnResetFilters').addEventListener('click', () => {
      ['lockD0', 'lockD1', 'lockD2', 'lockD3'].forEach((id) => { $(id).value = ''; });
      $('predSeed').value = '';
      $('predPattern').value = 'any';
      appState.predPattern = 'any';
      appState.predRandomness = 0;
      $('wRand').value = '0';
      $('wRandVal').textContent = '0% (Pure Top Math)';
      if (appState.predStrategy === 'custom') {
        appState.predStrategy = 'ensemble';
        $('predStrategy').value = 'ensemble';
        updateStrategyDesc();
        syncSlidersFromStrategy();
      }
      appState.excludeDigits.clear();
      document.querySelectorAll('.digit-toggle').forEach((b) => {
        b.classList.remove('excluded');
        b.setAttribute('aria-pressed', 'false');
      });
      runPredictions();
      showToast('Constraints & sliders reset to defaults.');
    });

    $('btnSaveAllPreds').addEventListener('click', () => {
      const top4 = appState.lastPredictions.slice(0, 4);
      let added = 0;
      for (const p of top4) {
        if (addPickToSlip(p.num, appState.predOp, 1, 1, true)) added++;
      }
      showToast(added ? `Saved ${added} top picks to My Ticket Slip!` : 'Top 4 picks are already in your slip.');
    });

    $('btnCopyAllPreds').addEventListener('click', () => {
      const txt = appState.lastPredictions.map((p) => p.num).join(', ');
      if (navigator.clipboard && txt) {
        navigator.clipboard.writeText(txt).then(() => showToast(`Copied: ${txt}`)).catch(() => showToast(txt));
      } else {
        showToast(txt || 'No predictions to copy.');
      }
    });

    renderPredictorOperatorPills();
  }

  function renderPredictorOperatorPills() {
    const container = $('predOperatorPills');
    const ops = [
      { id: 'all', label: 'All Big 3', color: '#f5b82e', count: DS.getCombinedBigThreeDraws().length },
      { id: 'magnum', label: 'Magnum 4D', color: C.OPERATORS.magnum.color, count: DS.state.datasets.magnum.length },
      { id: 'sportstoto', label: 'Sports Toto', color: C.OPERATORS.sportstoto.color, count: DS.state.datasets.sportstoto.length },
      { id: 'damacai', label: 'Da Ma Cai', color: C.OPERATORS.damacai.color, count: DS.state.datasets.damacai.length }
    ];
    // Include East Malaysia operators once live API fetches their draws!
    for (const emId of C.EAST_MY_IDS) {
      if (DS.state.datasets[emId] && DS.state.datasets[emId].length > 0) {
        ops.push({
          id: emId,
          label: C.OPERATORS[emId].shortName,
          color: C.OPERATORS[emId].color,
          count: DS.state.datasets[emId].length
        });
      }
    }

    container.innerHTML = ops.map((op) => `
      <button type="button" class="op-pill ${appState.predOp === op.id ? 'active' : ''}" data-pred-op="${op.id}" style="--op-color:${op.color}">
        <span class="op-dot"></span>
        <span>${C.escapeHtml(op.label)}</span>
      </button>
    `).join('');

    container.querySelectorAll('[data-pred-op]').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.predOp = btn.getAttribute('data-pred-op');
        renderPredictorOperatorPills();
        runPredictions();
      });
    });
  }

  function updateStrategyDesc() {
    if (appState.predStrategy === 'custom') {
      $('predStrategyDesc').textContent = 'Custom Formula: scoring all 10,000 numbers live using your exact slider weights below.';
      return;
    }
    const strat = C.STRATEGIES.find((s) => s.id === appState.predStrategy) || C.STRATEGIES[0];
    $('predStrategyDesc').textContent = strat.desc;
  }

  function syncSlidersFromStrategy() {
    const w = E.getStrategyWeights(appState.predStrategy, appState.customWeights);
    appState.customWeights = {
      positional: Math.round(w.positional * 100),
      hot: Math.round(w.hot * 100),
      overdue: Math.round(w.overdue * 100),
      markov: Math.round(w.markov * 100),
      balanced: Math.round(w.balanced * 100),
      cross: Math.round(w.cross * 100)
    };
    $('wPos').value = String(appState.customWeights.positional);
    $('wHot').value = String(appState.customWeights.hot);
    $('wOver').value = String(appState.customWeights.overdue);
    $('wMark').value = String(appState.customWeights.markov);
    $('wBal').value = String(appState.customWeights.balanced);
    $('wCross').value = String(appState.customWeights.cross);
    refreshSliderLabels();
  }

  function refreshSliderLabels() {
    const norm = E.getStrategyWeights('custom', appState.customWeights);
    $('wPosVal').textContent = `${Math.round(norm.positional * 100)}%`;
    $('wHotVal').textContent = `${Math.round(norm.hot * 100)}%`;
    $('wOverVal').textContent = `${Math.round(norm.overdue * 100)}%`;
    $('wMarkVal').textContent = `${Math.round(norm.markov * 100)}%`;
    $('wBalVal').textContent = `${Math.round(norm.balanced * 100)}%`;
    $('wCrossVal').textContent = `${Math.round(norm.cross * 100)}%`;
  }

  function runPredictions(isReshuffle) {
    const draws = getDrawsForOp(appState.predOp);
    if (!draws.length) {
      $('predCardsContainer').innerHTML = '<p class="muted">No draws loaded for this operator yet. Click "Sync Live Data" above.</p>';
      return;
    }

    const analytics = getCachedAnalytics(appState.predOp, appState.predWindow, appState.predTier);
    const crossOps = C.BIG_THREE_IDS.map((id) => getCachedAnalytics(id, appState.predWindow, appState.predTier));

    const locks = ['lockD0', 'lockD1', 'lockD2', 'lockD3'].map((id) => {
      const v = $(id).value.trim();
      return v === '' ? null : Number(v);
    });
    const seedText = $('predSeed').value.trim();
    const isSmartRand = isReshuffle === 'smart_random';
    const exploration = isSmartRand
      ? 0.28
      : (isReshuffle === true ? Math.max(0.18, appState.predRandomness) : appState.predRandomness);

    // Determine upcoming Malaysia draw weekday for Draw-Day Affinity
    let targetWeekday = null;
    const nextDraw = C.getNextDrawInfo(DS.state.liveSchedule);
    if (nextDraw && nextDraw.date) {
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const wd = dayNames[new Date(`${nextDraw.date}T12:00:00+08:00`).getUTCDay()];
      if ($('lblMatchDrawDay')) {
        $('lblMatchDrawDay').textContent = `Match Upcoming Draw Day Affinity (${wd}, ${C.formatDateDisplay(nextDraw.date)})`;
      }
      if (appState.matchDrawDay && ['Wed', 'Sat', 'Sun', 'Tue'].includes(wd)) {
        targetWeekday = wd;
      }
    }

    const commonOpts = {
      strategy: appState.predStrategy,
      customWeights: appState.customWeights,
      targetWeekday,
      count: appState.predCount,
      locks,
      excludeDigits: Array.from(appState.excludeDigits),
      patternFilter: appState.predPattern,
      seed: (isReshuffle && !seedText) || isSmartRand ? '' : seedText,
      exploration
    };

    const preds = E.generatePredictions(analytics, commonOpts, crossOps);
    appState.lastPredictions = preds;

    // Also compute Top 4 Multi-Engine Consensus Picks across all 6 strategies
    const consensus = E.computeConsensusTop4(analytics, {
      locks,
      excludeDigits: Array.from(appState.excludeDigits),
      patternFilter: appState.predPattern
    }, crossOps);
    appState.lastConsensus = consensus;
    renderConsensusTop4(consensus);

    const opName = appState.predOp === 'all' ? 'Big 3 Combined (Magnum + Toto + Da Ma Cai)' : C.OPERATORS[appState.predOp].name;
    const stratName = appState.predStrategy === 'custom'
      ? 'Custom Formula'
      : ((C.STRATEGIES.find((s) => s.id === appState.predStrategy) || C.STRATEGIES[0]).name);
    const wActive = E.getStrategyWeights(appState.predStrategy, appState.customWeights);
    const activeTerms = [
      ['Pos', wActive.positional], ['Hot', wActive.hot], ['Overdue', wActive.overdue],
      ['Markov', wActive.markov], ['Balance', wActive.balanced], ['Cross', wActive.cross]
    ].filter((x) => x[1] > 0.005).map((x) => `${x[0]} ${Math.round(x[1] * 100)}%`).join(' + ');

    $('predResultsTitle').textContent = `${stratName} — ${opName}`;
    $('predResultsMeta').textContent = `Scored ${preds.length ? preds[0].totalPool.toLocaleString() : 0} candidates from ${analytics.totalDraws.toLocaleString()} draws • Active Formula: ${activeTerms}${exploration > 0 ? ` + ${Math.round(exploration * 100)}% shuffle` : ' (Pure Top Math)'}`;

    const grid = $('predCardsContainer');
    if (!preds.length) {
      grid.innerHTML = '<p class="muted">No 4D combinations match your current digit locks + exclusions + pattern filter. Try relaxing one constraint.</p>';
      return;
    }

    grid.innerHTML = preds.map((p, idx) => {
      const ipermPayout = C.PAYOUTS.ipermBig[p.traits.perms] || C.PAYOUTS.ipermBig[24];
      const gapText = p.neverDrawn ? 'Never drawn' : `${p.gap} draws ago`;
      const pOneOpIbox = E.exactIboxHitPct(p.traits.perms, 1);
      const pBig3Ibox = E.exactIboxHitPct(p.traits.perms, 3);
      const hitLabel = appState.predOp === 'all'
        ? `iBox ${p.traits.perms}P (Big 3): <strong>${pBig3Ibox.toFixed(1)}%</strong>`
        : `iBox ${p.traits.perms}P (1 Op): <strong>${pOneOpIbox.toFixed(2)}%</strong>`;
      const reasons = (p.evidence && p.evidence.reasons) || [];

      return `<article class="pred-card ${p.rank <= 4 ? 'top-rank' : ''}">
        <div class="pred-head">
          <span class="rank-tag">#${p.rank} PICK</span>
          <span class="fit-pill mono" title="Score ${(p.baseScore * 100).toFixed(1)}/100 before shuffle">Fit ${p.fitIndex}/99</span>
        </div>

        <div class="digit-tiles" aria-label="Predicted number ${p.num}">
          <span class="digit-tile">${p.num[0]}</span>
          <span class="digit-tile">${p.num[1]}</span>
          <span class="digit-tile">${p.num[2]}</span>
          <span class="digit-tile">${p.num[3]}</span>
        </div>

        <div class="hit-prob-strip mono" title="True mathematical probability of hitting any of the 23 Big prizes with iBox vs 0.23% straight">
          <span>${hitLabel}</span>
          <span class="muted">Straight: 0.23%</span>
        </div>

        <div class="why-box">
          ${reasons.map((r) => `<span>&bull; ${C.escapeHtml(r)}</span>`).join('')}
        </div>

        <div class="pred-meta-row">
          <span class="meta-chip mono" title="Past appearances in selected window">Hits: ${p.hits}</span>
          <span class="meta-chip mono">Sum: ${p.traits.sum}</span>
          <span class="meta-chip mono">${p.traits.even}E/${p.traits.odd}O</span>
          <span class="meta-chip" title="iBox RM1 Big 1st Prize = RM${ipermPayout.p1}">iBox 1st: RM${ipermPayout.p1}</span>
          <span class="meta-chip">${gapText}</span>
        </div>

        <div class="breakdown-bars">
          <div class="mini-meter"><span>Positional ${p.breakdown.positional}%</span><div class="mini-meter-track"><div class="mini-meter-fill" style="width:${p.breakdown.positional}%"></div></div></div>
          <div class="mini-meter"><span>Hot Trend ${p.breakdown.hot}%</span><div class="mini-meter-track"><div class="mini-meter-fill" style="width:${p.breakdown.hot}%"></div></div></div>
          <div class="mini-meter"><span>Overdue ${p.breakdown.overdue}%</span><div class="mini-meter-track"><div class="mini-meter-fill" style="width:${p.breakdown.overdue}%"></div></div></div>
          <div class="mini-meter"><span>Markov ${p.breakdown.markov}%</span><div class="mini-meter-track"><div class="mini-meter-fill" style="width:${p.breakdown.markov}%"></div></div></div>
          <div class="mini-meter"><span>Balance ${p.breakdown.balanced}%</span><div class="mini-meter-track"><div class="mini-meter-fill" style="width:${p.breakdown.balanced}%"></div></div></div>
          <div class="mini-meter"><span>Cross-Op ${p.breakdown.cross}%</span><div class="mini-meter-track"><div class="mini-meter-fill" style="width:${p.breakdown.cross}%"></div></div></div>
        </div>

        <div class="pred-actions">
          <button type="button" class="btn" data-why-idx="${idx}">Why #${p.rank}?</button>
          <button type="button" class="btn" data-save-pick="${p.num}">+ Slip</button>
          <button type="button" class="btn" data-inspect-modal="${p.num}">History</button>
        </div>
      </article>`;
    }).join('');

    grid.querySelectorAll('[data-why-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = appState.lastPredictions[Number(btn.getAttribute('data-why-idx'))];
        if (p) openWhyPickModal(p, false);
      });
    });

    grid.querySelectorAll('[data-save-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const num = btn.getAttribute('data-save-pick');
        addPickToSlip(num, appState.predOp, 1, 1, false);
      });
    });

    grid.querySelectorAll('[data-inspect-modal]').forEach((btn) => {
      btn.addEventListener('click', () => openNumberModal(btn.getAttribute('data-inspect-modal')));
    });

    renderPredSignalSnapshot(analytics);
  }

  function renderConsensusTop4(consensus) {
    const grid = $('consensusTop4Grid');
    if (!grid) return;
    if (!consensus || !consensus.length) {
      grid.innerHTML = '<p class="muted">No consensus candidates match current locks/filters.</p>';
      return;
    }
    grid.innerHTML = consensus.map((c, idx) => `
      <button type="button" class="consensus-card" data-cons-idx="${idx}" title="Click to inspect full math breakdown for ${c.num}">
        <div class="rank-tag" style="display:inline-block">TOP ${idx + 1}</div>
        <div class="consensus-num mono">${c.num}</div>
        <div class="consensus-votes">${c.engines.length}/6 Engines Agreed</div>
        <div class="consensus-tags">${C.escapeHtml(c.engines.join(' • '))}</div>
      </button>
    `).join('');

    grid.querySelectorAll('[data-cons-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-cons-idx'));
        const entry = appState.lastConsensus[idx];
        if (!entry) return;
        const analytics = getCachedAnalytics(appState.predOp, appState.predWindow, appState.predTier);
        const crossOps = C.BIG_THREE_IDS.map((id) => getCachedAnalytics(id, appState.predWindow, appState.predTier));
        const scored = E.scoreSpecificNumber(entry.num, analytics, {
          strategy: appState.predStrategy,
          customWeights: appState.customWeights
        }, crossOps);
        if (scored) openWhyPickModal(scored, true, { consRank: idx + 1, engines: entry.engines });
      });
    });
  }

  function openWhyPickModal(pick, isCustomScored, consensusMeta) {
    const ev = pick.evidence;
    const rows = [
      ['Positional Drum Frequency', pick.breakdown.positional, Math.round(ev.weights.positional * 100), ev.contributions.positional],
      ['Hot Momentum (Recent Surge)', pick.breakdown.hot, Math.round(ev.weights.hot * 100), ev.contributions.hot],
      ['Overdue / Gap Reversion', pick.breakdown.overdue, Math.round(ev.weights.overdue * 100), ev.contributions.overdue],
      ['Markov Digit-Pair Chain', pick.breakdown.markov, Math.round(ev.weights.markov * 100), ev.contributions.markov],
      ['Sum & Parity Bell Balance', pick.breakdown.balanced, Math.round(ev.weights.balanced * 100), ev.contributions.balanced],
      ['Cross-Operator Sync', pick.breakdown.cross, Math.round(ev.weights.cross * 100), ev.contributions.cross]
    ];
    const totalPts = rows.reduce((a, r) => a + r[3], 0).toFixed(1);
    const pOne = E.exactIboxHitPct(pick.traits.perms, 1);
    const pBig3 = E.exactIboxHitPct(pick.traits.perms, 3);

    const title = consensusMeta
      ? `Top #${consensusMeta.consRank} Consensus — ${pick.num} (${consensusMeta.engines.length}/6 Engines Agreed)`
      : (isCustomScored
        ? `My 4D Score — ${pick.num} (Rank #${pick.rank.toLocaleString()} / 10,000)`
        : `Why #${pick.rank} Pick — ${pick.num} (Full Math Breakdown)`);

    const consBanner = consensusMeta
      ? `<div class="strategy-desc" style="margin-top:0"><strong>Multi-Engine Agreement (${consensusMeta.engines.length}/6):</strong> Voted into the top 12 independently by <strong>${C.escapeHtml(consensusMeta.engines.join(', '))}</strong>.</div>`
      : '';

    openDialog(title, `
      ${consBanner}
      <div class="row-between mb-12">
        <div class="digit-tiles" style="padding:0">
          <span class="digit-tile">${pick.num[0]}</span>
          <span class="digit-tile">${pick.num[1]}</span>
          <span class="digit-tile">${pick.num[2]}</span>
          <span class="digit-tile">${pick.num[3]}</span>
        </div>
        <div class="stack-md" style="gap:6px">
          <div class="row-gap">
            <span class="rank-tag">${isCustomScored ? `Top ${pick.percentile}% (#${pick.rank.toLocaleString()}/10,000)` : `Rank #${pick.rank} of ${pick.totalPool.toLocaleString()}`}</span>
            <span class="fit-pill mono">Total Score: ${totalPts} / 100</span>
          </div>
          <div class="muted" style="font-size:0.78rem">
            iBox ${pick.traits.perms}-Perm Big Hit Odds: <strong>${pOne.toFixed(2)}%</strong> (1 op) &bull; <strong>${pBig3.toFixed(1)}%</strong> (Big 3)
          </div>
        </div>
      </div>

      <h4 style="margin:12px 0 6px">1. Exact Weighted Score Formula</h4>
      <table class="data-table">
        <thead><tr><th>Signal Engine</th><th>Raw Signal</th><th>Strategy Weight</th><th>Points Added</th></tr></thead>
        <tbody>
          ${rows.map((r) => `<tr>
            <td><strong>${r[0]}</strong></td>
            <td class="mono">${r[1]} / 100</td>
            <td class="mono">&times; ${r[2]}%</td>
            <td class="mono"><strong>+${r[3].toFixed(1)}</strong></td>
          </tr>`).join('')}
        </tbody>
      </table>

      <h4 style="margin:16px 0 6px">2. Exact Drum Position Evidence (vs 10.00% Expected)</h4>
      <div class="kpi-strip" style="margin-bottom:12px">
        ${ev.drumDetails.map((d) => `<div class="kpi-card">
          <div class="kpi-label">Drum ${d.pos}</div>
          <div class="kpi-value mono">${d.digit} <small style="font-size:0.8rem;color:var(--gold)">#${d.rank}</small></div>
          <div class="kpi-sub mono">${d.pct}% (${d.raw.toLocaleString()} hits)</div>
        </div>`).join('')}
      </div>

      <h4 style="margin:14px 0 6px">3. Markov Digit-Pair Transitions (vs 10.00% Average)</h4>
      <div class="formula-pill-row">
        ${ev.markovPairs.map((m) => `<span class="meta-chip mono">${m.posLabel}: <strong>${m.label}</strong> (${m.prob}%)</span>`).join('')}
        ${ev.crossHits.map((ch) => `<span class="meta-chip mono">${ch.name}: <strong>${ch.hits}&times;</strong></span>`).join('')}
      </div>

      <div class="honesty-banner" style="margin-top:12px;margin-bottom:0">
        <div>
          <strong>Reminder:</strong> Every number from 0000 to 9999 is scored by the exact table above. Top picks simply align strongest with your chosen historical signals — the physical draw drums remain independent and random.
        </div>
      </div>
    `);
  }

  function openHowItWorksModal() {
    openDialog('How MY4D Pulse Picks the Top 4 Numbers', `
      <p style="margin-top:0">Every time you click <strong>Generate Predictions</strong>, the app scores <strong>all 10,000 possible 4D numbers (0000–9999)</strong> in ~15 milliseconds through a 4-step pipeline:</p>
      <ol style="padding-left:20px;display:flex;flex-direction:column;gap:8px;font-size:0.88rem">
        <li><strong>Filter Your Rules First:</strong> Applies your Digit Locks (D1–D4), Excluded Digits (e.g. banning 4), and Structure Filter (e.g. 24-Perm All Different).</li>
        <li><strong>Score Every Candidate Across 6 Statistical Engines (0–100 each):</strong>
          <ul style="margin-top:4px">
            <li><em>Positional Drums (22%):</em> How often each digit (0–9) hit in Drums 1, 2, 3, and 4.</li>
            <li><em>Hot Momentum (20%):</em> Recent hit velocity over the sliding window (last 15–60 draws).</li>
            <li><em>Overdue Gap (16%):</em> How many draws since the number last appeared compared to the median gap.</li>
            <li><em>Markov Digit-Chain (16%):</em> Empirical digit-to-digit pair frequency (D1→D2, D2→D3, D3→D4).</li>
            <li><em>Sum &amp; Parity Balance (14%):</em> Alignment with the peak 14–22 digit sum zone and balanced 2E/2O + 2 Big/2 Small digits.</li>
            <li><em>Cross-Operator Sync (12%):</em> Combined hit strength across Magnum, Sports Toto, and Da Ma Cai.</li>
          </ul>
        </li>
        <li><strong>Diversity Filter (No Duplicate iBox Sets):</strong> If two top-ranked numbers share the exact same 4 digits rearranged (like <code>9450</code> and <code>9540</code>), the app keeps the strongest one so your Top 4 picks cover <strong>4 completely distinct iBox families (up to 96 unique permutations!)</strong>.</li>
        <li><strong>Optional Shuffle / Lucky Seed:</strong> At <code>0% Randomness</code> (default), picks are 100% pure top math. Turning up the Randomness slider or clicking <strong>Smart High-Fit Random</strong> adds controlled jitter among high-scoring picks.</li>
      </ol>
      <p class="muted" style="font-size:0.82rem;margin-bottom:0">Click <strong>Why #1?</strong> on any card to inspect the exact numbers behind that pick, or open <strong>Tune Formula Weights</strong> on the left to build your own custom weights.</p>
    `);
  }

  function renderPredSignalSnapshot(analytics) {
    const box = $('predSignalSnapshot');
    const posNames = ['Drum 1 (Thousands)', 'Drum 2 (Hundreds)', 'Drum 3 (Tens)', 'Drum 4 (Ones)'];
    let html = '';
    for (let p = 0; p < 4; p++) {
      const ranked = Array.from({ length: 10 }, (_, d) => ({ d, pct: analytics.posProbs[p][d] * 100 }))
        .sort((a, b) => b.pct - a.pct);
      const top3 = ranked.slice(0, 3);
      const cold1 = ranked[ranked.length - 1];
      html += `<div class="weekday-card">
        <div class="wd-head">
          <h4>${posNames[p]}</h4>
          <span class="wd-count mono">Chi&sup2; p=${analytics.posChiSquare[p].pValue.toFixed(2)}</span>
        </div>
        <div class="row-gap">
          ${top3.map((x, i) => `<span class="meta-chip mono" style="${i === 0 ? 'border-color:var(--gold);color:var(--gold)' : ''}"><strong>${x.d}</strong> (${x.pct.toFixed(1)}%)</span>`).join('')}
          <span class="meta-chip mono" style="color:var(--sky)">Cold: <strong>${cold1.d}</strong> (${cold1.pct.toFixed(1)}%)</span>
        </div>
      </div>`;
    }
    box.innerHTML = html;
  }

  function openBacktestModal() {
    const opKey = appState.predOp === 'all' ? 'magnum' : appState.predOp;
    const draws = getDrawsForOp(opKey);
    const opName = C.OPERATORS[opKey].name;
    const stratId = appState.predStrategy === 'custom' ? 'ensemble' : appState.predStrategy;
    const stratMeta = C.STRATEGIES.find((s) => s.id === stratId) || C.STRATEGIES[0];

    openDialog(`Walk-Forward Backtest & Strategy Benchmark (${opName})`, '<p class="muted">Running walk-forward simulation over the last 40 draws across all 6 strategies (strictly no future leakage)...</p>');

    setTimeout(() => {
      const res = E.runBacktest(draws, stratId, 40, 5);
      if (res.error) {
        $('dialogBody').innerHTML = `<p class="muted">${C.escapeHtml(res.error)}</p>`;
        return;
      }
      const comp = E.runBacktestComparison(draws, 40, 4);
      const roiColor = res.roiPct >= 0 ? 'var(--emerald)' : 'var(--crimson)';
      const stratNameMap = Object.fromEntries(C.STRATEGIES.map((s) => [s.id, s.name]));

      $('dialogBody').innerHTML = `
        <div class="honesty-banner" style="margin-bottom:14px">
          <div>
            <strong>Scientific Honesty Check (${C.escapeHtml(stratMeta.name)}):</strong> For each of the last <strong>${res.drawsTested} draws</strong>, the engine trained strictly on prior history, generated <strong>${res.picksPerDraw} picks</strong> (RM1 Big each = RM${res.totalCostRM} total), and checked against the real official draw outcome.
          </div>
        </div>
        <div class="kpi-strip" style="margin-bottom:16px">
          <div class="kpi-card">
            <div class="kpi-label">Exact 4D Hits</div>
            <div class="kpi-value mono">${res.exactHits} / ${res.totalPicks}</div>
            <div class="kpi-sub">Random baseline: ${res.expectedRandomHits} hits</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">iBox (Perm) Hits</div>
            <div class="kpi-value mono">${res.iboxHits}</div>
            <div class="kpi-sub">Any digit rearrangement</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Simulated Return (RM1 Big)</div>
            <div class="kpi-value mono" style="color:${roiColor}">RM ${res.totalPayoutBigRM.toLocaleString()}</div>
            <div class="kpi-sub">Stake RM ${res.totalCostRM} (${res.roiPct >= 0 ? '+' : ''}${res.roiPct}% ROI)</div>
          </div>
        </div>

        <h4 style="margin:0 0 8px">All 6 Strategies Head-to-Head (Last 40 Draws &times; Top 4 Picks = 160 Picks)</h4>
        <div class="table-scroll mb-12">
          <table class="data-table">
            <thead><tr><th>Strategy</th><th>Exact Hits</th><th>iBox Hits</th><th>RM1 Big Return</th><th>ROI</th></tr></thead>
            <tbody>
              ${comp.map((row) => `<tr>
                <td><strong>${C.escapeHtml(stratNameMap[row.strategy] || row.strategy)}</strong></td>
                <td class="mono">${row.exactHits} / ${row.totalPicks}</td>
                <td class="mono">${row.iboxHits}</td>
                <td class="mono">RM ${row.payoutRM.toLocaleString()}</td>
                <td class="mono" style="color:${row.roiPct >= 0 ? 'var(--emerald)' : 'var(--crimson)'}">${row.roiPct >= 0 ? '+' : ''}${row.roiPct}%</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>

        <h4 style="margin:12px 0 8px">Matched Historical Hits (${res.hitLog.length})</h4>
        ${res.hitLog.length ? `
          <div class="table-scroll">
            <table class="data-table">
              <thead><tr><th>Date</th><th>Number</th><th>Prize Tier</th><th>RM1 Big Payout</th></tr></thead>
              <tbody>
                ${res.hitLog.map((h) => `<tr>
                  <td class="mono">${C.escapeHtml(h.date)}</td>
                  <td class="mono"><strong>${C.escapeHtml(h.num)}</strong></td>
                  <td><span class="tier-badge tier-${h.tier}">${C.TIER_LABELS[h.tier]}</span></td>
                  <td class="mono">RM ${h.payout.toLocaleString()}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        ` : '<p class="muted">Zero exact hits in this 40-draw window — which aligns with the mathematical 1-in-435 single-pick probability (23/10,000).</p>'}
      `;
    }, 30);
  }

  // ========================
  // TAB 2: LIVE RESULTS
  // ========================
  function initLiveResultsControls() {
    document.querySelectorAll('[data-live-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.liveFilter = btn.getAttribute('data-live-filter');
        document.querySelectorAll('[data-live-filter]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        renderLiveResultsView();
      });
    });

    $('btnRefreshLive').addEventListener('click', () => triggerFullSync(true));
  }

  function renderLiveResultsView() {
    // 1. Schedule strip
    const strip = $('scheduleStrip');
    const sched = DS.state.liveSchedule;
    if (sched && sched.length) {
      strip.innerHTML = sched.slice(0, 7).map((item) => `
        <div class="sched-chip ${item.kind === 'special' ? 'special' : ''}">
          <strong class="mono">${C.formatDateDisplay(item.date)}</strong>
          <span class="sched-tag">${item.kind === 'special' ? 'Special Draw' : 'Regular'}</span>
          <div class="muted" style="font-size:0.72rem;margin-top:3px">7:00 PM MYT &bull; ${(item.operators || []).length || 3} operators</div>
        </div>
      `).join('');
    } else {
      // Compute next 5 regular Wed/Sat/Sun draws offline
      const upcoming = [];
      const mytNow = C.getMytParts(new Date());
      const base = new Date(`${mytNow.isoDate}T00:00:00+08:00`);
      const drawDays = new Set([0, 3, 6]);
      for (let i = 0; i < 16 && upcoming.length < 5; i++) {
        const cand = new Date(base.getTime() + i * 86400000);
        const parts = C.getMytParts(cand);
        const dow = new Date(`${parts.isoDate}T12:00:00+08:00`).getUTCDay();
        if (drawDays.has(dow)) upcoming.push(parts.isoDate);
      }
      strip.innerHTML = upcoming.map((dt) => `
        <div class="sched-chip">
          <strong class="mono">${C.formatDateDisplay(dt)}</strong>
          <span class="sched-tag">Regular</span>
          <div class="muted" style="font-size:0.72rem;margin-top:3px">7:00 PM MYT &bull; Big 3 + East MY</div>
        </div>
      `).join('');
    }

    // 2. Operator Result Boards
    const grid = $('liveResultsGrid');
    const opOrder = appState.liveFilter === 'all'
      ? [...C.BIG_THREE_IDS, ...C.EAST_MY_IDS, ...C.REGIONAL_IDS]
      : [...C.BIG_THREE_IDS, ...C.EAST_MY_IDS];

    const cardsHtml = [];
    for (const opId of opOrder) {
      const op = C.OPERATORS[opId];
      const list = DS.state.datasets[opId];
      if (!list || !list.length) {
        if (C.EAST_MY_IDS.includes(opId)) {
          cardsHtml.push(`<article class="result-board" style="--op-color:${op.color}">
            <div class="rb-banner">
              <div>
                <h3 class="rb-op-name">${C.escapeHtml(op.name)}</h3>
                <div class="rb-date">${C.escapeHtml(op.region)}</div>
              </div>
            </div>
            <div class="rb-body">
              <p class="muted" style="font-size:0.84rem">Click <strong>Refresh Live Results</strong> to pull the latest ${C.escapeHtml(op.name)} draw from the free 4dlivetoday.com API.</p>
            </div>
          </article>`);
        }
        continue;
      }

      const d = list[list.length - 1];
      cardsHtml.push(`<article class="result-board" style="--op-color:${op.color}">
        <div class="rb-banner">
          <div>
            <h3 class="rb-op-name">${C.escapeHtml(op.name)}</h3>
            <div class="rb-date">${C.formatDateDisplay(d.date)}${d.drawSeq ? ` &bull; Draw #${C.escapeHtml(d.drawSeq)}` : ''}</div>
          </div>
          <span class="meta-chip">${C.escapeHtml(op.region)}</span>
        </div>
        <div class="rb-body">
          <div class="podium-grid">
            <button type="button" class="podium-box first" data-board-num="${C.escapeHtml(d.p1 || '')}">
              <span class="podium-label">1st Prize</span>
              <span class="podium-num mono">${C.escapeHtml(d.p1 || '----')}</span>
            </button>
            <button type="button" class="podium-box" data-board-num="${C.escapeHtml(d.p2 || '')}">
              <span class="podium-label">2nd Prize</span>
              <span class="podium-num mono">${C.escapeHtml(d.p2 || '----')}</span>
            </button>
            <button type="button" class="podium-box" data-board-num="${C.escapeHtml(d.p3 || '')}">
              <span class="podium-label">3rd Prize</span>
              <span class="podium-num mono">${C.escapeHtml(d.p3 || '----')}</span>
            </button>
          </div>

          <div class="tier-section-title">Special Prizes (10)</div>
          <div class="prize-num-grid">
            ${(d.sp || []).map((n) => `<button type="button" class="prize-cell" data-board-num="${C.escapeHtml(n)}">${C.escapeHtml(n)}</button>`).join('')}
          </div>

          <div class="tier-section-title">Consolation Prizes (10)</div>
          <div class="prize-num-grid">
            ${(d.co || []).map((n) => `<button type="button" class="prize-cell" data-board-num="${C.escapeHtml(n)}">${C.escapeHtml(n)}</button>`).join('')}
          </div>
        </div>
      </article>`);
    }

    grid.innerHTML = cardsHtml.join('');
    grid.querySelectorAll('[data-board-num]').forEach((el) => {
      el.addEventListener('click', () => {
        const n = el.getAttribute('data-board-num');
        if (n && /^\d{4}$/.test(n)) openNumberModal(n);
      });
    });

    $('liveUpdatedLabel').textContent = DS.state.syncMeta.lastApiSync
      ? `Live API synced: ${new Date(DS.state.syncMeta.lastApiSync).toLocaleString()}`
      : 'Showing latest bundled archive (2026-12-27) — click Refresh for live API';
  }

  // ========================
  // TAB 3: DEEP ANALYTICS
  // ========================
  function initAnalyticsControls() {
    $('analyticsWindow').addEventListener('change', (e) => {
      appState.analyticsWindow = e.target.value;
      renderAnalyticsView();
    });
    $('analyticsTierRank').addEventListener('change', (e) => {
      appState.analyticsRankKey = e.target.value;
      renderAnalyticsView();
    });
  }

  function renderAnalyticsView() {
    const pills = $('analyticsOpPills');
    const ops = [
      { id: 'magnum', label: 'Magnum 4D', color: C.OPERATORS.magnum.color },
      { id: 'sportstoto', label: 'Sports Toto', color: C.OPERATORS.sportstoto.color },
      { id: 'damacai', label: 'Da Ma Cai', color: C.OPERATORS.damacai.color },
      { id: 'all', label: 'Big 3 Combined', color: '#f5b82e' }
    ];
    pills.innerHTML = ops.map((op) => `
      <button type="button" class="op-pill ${appState.analyticsOp === op.id ? 'active' : ''}" data-an-op="${op.id}" style="--op-color:${op.color}">
        <span class="op-dot"></span><span>${op.label}</span>
      </button>
    `).join('');
    pills.querySelectorAll('[data-an-op]').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.analyticsOp = btn.getAttribute('data-an-op');
        renderAnalyticsView();
      });
    });

    const analytics = getCachedAnalytics(appState.analyticsOp, appState.analyticsWindow, 'all');
    const accent = appState.analyticsOp === 'all' ? '#f5b82e' : C.OPERATORS[appState.analyticsOp].color;

    $('heatmapSubtitle').textContent = `${analytics.totalDraws.toLocaleString()} draws (${analytics.dateFrom} to ${analytics.dateTo}) • ${analytics.totalNumbers.toLocaleString()} winning numbers • Coverage ${analytics.coveragePct}% (${analytics.neverDrawnCount} never drawn)`;

    CH.renderPositionalHeatmap($('heatmapContainer'), analytics, accent);
    CH.renderDigitSumChart($('sumChartContainer'), analytics, accent);
    CH.renderPatternBreakdown($('patternChartContainer'), analytics);
    CH.renderWeekdayBreakdown($('weekdayContainer'), analytics, (num) => openNumberModal(num));

    // Rank Table
    const titles = {
      hotAll: 'Top 40 Hot Numbers (All 23 Prizes)',
      hotTop3: 'Top 40 Podium Champions (1st + 2nd + 3rd)',
      hotP1: 'Top 40 First Prize Kings',
      hotRecent: `Recent Surge Numbers (Last ${analytics.recentWindow} Draws)`,
      overdue: `Most Overdue Numbers (Median Gap: ${analytics.gapMedian} draws)`,
      coldSeen: 'Coldest Drawn Numbers (Fewest Historical Hits)'
    };
    $('rankTableTitle').textContent = titles[appState.analyticsRankKey] || 'Rankings';
    const list = analytics[appState.analyticsRankKey] || analytics.hotAll;

    const tbody = $('rankTableBody');
    tbody.innerHTML = list.map((row, idx) => `<tr>
      <td class="mono muted">${idx + 1}</td>
      <td><button type="button" class="num-link" data-rank-num="${row.num}">${row.num}</button></td>
      <td class="mono"><strong>${row.total}</strong></td>
      <td class="mono">${row.p1}</td>
      <td class="mono">${row.p2}</td>
      <td class="mono">${row.p3}</td>
      <td class="mono">${row.sp}</td>
      <td class="mono">${row.co}</td>
      <td class="mono">${row.neverDrawn ? 'Never' : `${row.gap} draws`}</td>
      <td><button type="button" class="btn btn-sm" data-rank-save="${row.num}">+ Slip</button></td>
    </tr>`).join('');

    tbody.querySelectorAll('[data-rank-num]').forEach((b) => {
      b.addEventListener('click', () => openNumberModal(b.getAttribute('data-rank-num')));
    });
    tbody.querySelectorAll('[data-rank-save]').forEach((b) => {
      b.addEventListener('click', () => addPickToSlip(b.getAttribute('data-rank-save'), appState.analyticsOp, 1, 1, false));
    });
  }

  // ========================
  // TAB 4: NUMBER & iBOX LOOKUP
  // ========================
  function initLookupControls() {
    const inp = $('lookupInput');
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/[^0-9]/g, '').slice(0, 4);
    });
    $('lookupForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const num = C.normalize4D(inp.value);
      if (!num) {
        showToast('Please enter a 4-digit number (0000–9999).');
        return;
      }
      inp.value = num;
      runNumberLookup(num, true);
    });
    $('btnRandomLookup').addEventListener('click', () => {
      const rnd = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
      inp.value = rnd;
      runNumberLookup(rnd, true);
    });
  }

  function buildNumberInspectorHtml(res, liveExtra) {
    const displayedOps = [...C.BIG_THREE_IDS];
    for (const extraId of [...C.EAST_MY_IDS, ...C.REGIONAL_IDS]) {
      if (res.byOperator[extraId] && res.byOperator[extraId].total > 0) {
        displayedOps.push(extraId);
      }
    }

    const opCards = displayedOps.map((opId) => {
      const op = C.OPERATORS[opId];
      const st = res.byOperator[opId] || { total: 0, tiers: { p1: 0, p2: 0, p3: 0, sp: 0, co: 0 }, gap: null };
      return `<div class="kpi-card" style="border-top:3px solid ${op.color}">
        <div class="kpi-label">${C.escapeHtml(op.name)}</div>
        <div class="kpi-value mono">${st.total} hits</div>
        <div class="kpi-sub mono">1st:${st.tiers.p1} &bull; 2nd:${st.tiers.p2} &bull; 3rd:${st.tiers.p3} &bull; Sp:${st.tiers.sp} &bull; Co:${st.tiers.co}</div>
        <div class="kpi-sub">${st.gap != null ? `Last seen ${st.gap} draws ago` : 'Never drawn in archive'}</div>
      </div>`;
    }).join('');

    const permsHtml = res.permutationStats.map((p) => `
      <button type="button" class="perm-chip ${p.isExact ? 'exact' : ''}" data-perm-jump="${p.num}" title="Inspect permutation ${p.num}">
        <strong class="mono">${p.num}</strong>
        <small class="muted mono">${p.count} hits</small>
      </button>
    `).join('');

    const liveNote = liveExtra && liveExtra.count != null
      ? `<div class="strategy-desc">Live 4dlivetoday.com cross-regional index (Malaysia + East MY + SG + Cambodia): <strong>${liveExtra.count.toLocaleString()} total recorded wins</strong> across all 10 operators.</div>`
      : '';

    return `
      <div class="row-between mb-12">
        <div class="row-gap">
          <div class="digit-tiles" style="padding:0">
            <span class="digit-tile">${res.num[0]}</span>
            <span class="digit-tile">${res.num[1]}</span>
            <span class="digit-tile">${res.num[2]}</span>
            <span class="digit-tile">${res.num[3]}</span>
          </div>
          <div>
            <div class="row-gap">
              <span class="meta-chip mono">Exact Hits (Loaded Archive): <strong>${res.totalExactHits}</strong></span>
              <span class="meta-chip mono">iBox ${res.traits.perms}-Perm Total: <strong>${res.totalPermHits}</strong></span>
              <span class="meta-chip mono">Sum: ${res.traits.sum}</span>
              <span class="meta-chip">${res.traits.even}E / ${res.traits.odd}O</span>
            </div>
            <div class="mt-12 row-gap">
              <button type="button" class="btn btn-sm btn-primary" data-lookup-save="${res.num}">+ Add to My Slip</button>
            </div>
          </div>
        </div>
      </div>

      ${liveNote}

      <div class="kpi-strip">${opCards}</div>

      <h3 class="card-title mt-16 mb-12">All iBox / iPerm Permutations (${res.permutationStats.length} ways)</h3>
      <div class="perm-grid mb-12">${permsHtml}</div>

      <h3 class="card-title mt-16 mb-12">Recent Historical Appearances (Showing latest ${Math.min(60, res.appearances.length)} of ${res.appearances.length})</h3>
      ${res.appearances.length ? `
        <div class="table-scroll">
          <table class="data-table">
            <thead><tr><th>Date</th><th>Operator</th><th>Draw #</th><th>Prize Tier</th></tr></thead>
            <tbody>
              ${res.appearances.slice(0, 60).map((a) => {
                const op = C.OPERATORS[a.operator] || { name: a.operator, color: '#f5b82e' };
                return `<tr>
                  <td class="mono">${C.formatDateDisplay(a.date)}</td>
                  <td><span class="op-dot" style="display:inline-block;margin-right:6px;--op-color:${op.color}"></span>${C.escapeHtml(op.name)}</td>
                  <td class="mono muted">${C.escapeHtml(a.drawSeq || '—')}</td>
                  <td><span class="tier-badge tier-${a.tier}">${C.TIER_LABELS[a.tier]}</span></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : '<p class="muted">This exact 4-digit number has not appeared in the loaded Big 3 historical archive.</p>'}
    `;
  }

  async function runNumberLookup(numInput, alsoQueryLiveApi) {
    const res = E.lookupNumberLocal(numInput, DS.state.datasets);
    const area = $('lookupResultsArea');
    if (!res) {
      area.innerHTML = '<p class="muted">Enter a valid 4-digit number.</p>';
      return;
    }

    const bindActions = (root) => {
      root.querySelectorAll('[data-perm-jump]').forEach((b) => {
        b.addEventListener('click', () => {
          const target = b.getAttribute('data-perm-jump');
          $('lookupInput').value = target;
          runNumberLookup(target, false);
        });
      });
      root.querySelectorAll('[data-lookup-save]').forEach((b) => {
        b.addEventListener('click', () => addPickToSlip(b.getAttribute('data-lookup-save'), 'all', 1, 1, false));
      });
    };

    area.innerHTML = buildNumberInspectorHtml(res, null);
    bindActions(area);

    if (alsoQueryLiveApi && DS.state.syncMeta.apiOnline) {
      const liveData = await DS.fetchLiveNumberLookup(res.num);
      if (liveData && $('lookupInput').value === res.num) {
        area.innerHTML = buildNumberInspectorHtml(res, liveData);
        bindActions(area);
      }
    }
  }

  function openNumberModal(num) {
    const res = E.lookupNumberLocal(num, DS.state.datasets);
    if (!res) return;
    openDialog(`4D Inspector — ${res.num}`, buildNumberInspectorHtml(res, null));
    const body = $('dialogBody');
    body.querySelectorAll('[data-perm-jump]').forEach((b) => {
      b.addEventListener('click', () => openNumberModal(b.getAttribute('data-perm-jump')));
    });
    body.querySelectorAll('[data-lookup-save]').forEach((b) => {
      b.addEventListener('click', () => addPickToSlip(b.getAttribute('data-lookup-save'), 'all', 1, 1, false));
    });
  }

  // ========================
  // TAB 5: MY PICKS & RM PAYOUT CALCULATOR
  // ========================
  function initSlipAndCalculator() {
    appState.savedPicks = DS.getSavedPicks();
    updateSavedBadge();

    $('customPickNum').addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
    });

    $('addCustomPickForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const num = C.normalize4D($('customPickNum').value);
      if (!num) {
        showToast('Enter a valid 4-digit number (0000–9999).');
        return;
      }
      const op = $('customPickOp').value;
      const big = Math.max(0, Number($('customPickBig').value) || 0);
      const small = Math.max(0, Number($('customPickSmall').value) || 0);
      addPickToSlip(num, op, big, small, false);
      $('customPickNum').value = '';
    });

    $('btnCheckSlip').addEventListener('click', () => {
      renderSavedSlipView(true);
      showToast('Checked saved picks against latest recorded draws.');
    });

    $('btnCopySlipText').addEventListener('click', () => {
      if (!appState.savedPicks.length) {
        showToast('Your ticket slip is empty.');
        return;
      }
      const lines = appState.savedPicks.map((p) => {
        const opLabel = p.op === 'all' ? 'M/T/D' : (C.OPERATORS[p.op] ? C.OPERATORS[p.op].shortName : p.op);
        const perm = E.getPermInfo(p.num);
        return `${p.num} — ${opLabel} | RM${p.bigRm} Big / RM${p.smallRm} Small (iBox ${perm.perms}P)`;
      });
      const text = `MY4D Pulse Ticket Slip:\n${lines.join('\n')}`;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => showToast('Copied formatted slip text!')).catch(() => showToast(text));
      } else {
        showToast(text);
      }
    });

    $('btnClearSlip').addEventListener('click', () => {
      appState.savedPicks = [];
      DS.savePicks([]);
      updateSavedBadge();
      renderSavedSlipView(false);
      showToast('Ticket slip cleared.');
    });

    ['calcNum', 'calcMode', 'calcBigRm', 'calcSmallRm'].forEach((id) => {
      $(id).addEventListener('input', renderPayoutCalculator);
      $(id).addEventListener('change', renderPayoutCalculator);
    });

    renderPayoutCalculator();
  }

  function updateSavedBadge() {
    $('savedCountBadge').textContent = String(appState.savedPicks.length);
  }

  function addPickToSlip(num, op, bigRm, smallRm, silent) {
    const clean = C.normalize4D(num);
    if (!clean) return false;
    const exists = appState.savedPicks.some((p) => p.num === clean && p.op === op);
    if (exists) {
      if (!silent) showToast(`${clean} is already in your slip.`);
      return false;
    }
    appState.savedPicks.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      num: clean,
      op: op || 'all',
      bigRm: bigRm != null ? bigRm : 1,
      smallRm: smallRm != null ? smallRm : 1,
      addedAt: new Date().toISOString()
    });
    DS.savePicks(appState.savedPicks);
    updateSavedBadge();
    if (!silent) showToast(`Saved ${clean} to My Picks!`);
    if (appState.activeTab === 'slip') renderSavedSlipView(false);
    return true;
  }

  function checkPickAgainstLatest(pick) {
    const opsToCheck = pick.op === 'all' ? C.BIG_THREE_IDS : [pick.op];
    const matches = [];
    for (const opId of opsToCheck) {
      const draws = DS.state.datasets[opId];
      if (!draws || !draws.length) continue;
      const latest = draws[draws.length - 1];
      const check = (val, tier) => {
        if (val === pick.num) {
          const bigWon = (C.PAYOUTS.big[tier] || 0) * (pick.bigRm || 0);
          const smallWon = (C.PAYOUTS.small[tier] || 0) * (pick.smallRm || 0);
          matches.push({ opName: C.OPERATORS[opId].shortName, date: latest.date, tier, won: bigWon + smallWon });
        }
      };
      check(latest.p1, 'p1');
      check(latest.p2, 'p2');
      check(latest.p3, 'p3');
      for (const s of (latest.sp || [])) check(s, 'sp');
      for (const c of (latest.co || [])) check(c, 'co');
    }
    return matches;
  }

  function renderSavedSlipView(showCheckResult) {
    const listEl = $('savedPicksList');
    if (!appState.savedPicks.length) {
      listEl.innerHTML = '<p class="muted">No saved numbers yet. Click <strong>+ Save Slip</strong> on any prediction or add a custom 4D number above.</p>';
      $('slipSummaryBox').innerHTML = '';
      return;
    }

    let totalCost = 0;
    let totalWon = 0;
    listEl.innerHTML = appState.savedPicks.map((p) => {
      const opMult = p.op === 'all' ? 3 : 1;
      const ticketCost = ((p.bigRm || 0) + (p.smallRm || 0)) * opMult;
      totalCost += ticketCost;
      const matches = checkPickAgainstLatest(p);
      const hitTotal = matches.reduce((a, m) => a + m.won, 0);
      totalWon += hitTotal;
      const opLabel = p.op === 'all' ? 'Big 3' : (C.OPERATORS[p.op] ? C.OPERATORS[p.op].shortName : p.op);
      const perm = E.getPermInfo(p.num);

      return `<div class="slip-item ${matches.length ? 'hit-winner' : ''}">
        <div class="row-gap">
          <button type="button" class="num-link" data-slip-inspect="${p.num}" style="font-size:1.1rem">${p.num}</button>
          <div>
            <div style="font-size:0.82rem;font-weight:700">${C.escapeHtml(opLabel)} &bull; RM${p.bigRm} Big / RM${p.smallRm} Small</div>
            <div class="muted" style="font-size:0.74rem">Cost: RM ${ticketCost} &bull; iBox ${perm.perms}-Perm</div>
            ${matches.length
              ? `<div style="color:var(--emerald);font-size:0.78rem;font-weight:700">MATCHED LATEST: ${matches.map((m) => `${m.opName} ${C.TIER_LABELS[m.tier]} (RM ${m.won.toLocaleString()})`).join(', ')}</div>`
              : (showCheckResult ? '<div class="muted" style="font-size:0.74rem">No exact match in latest draw</div>' : '')}
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" data-slip-del="${p.id}" aria-label="Remove ${p.num}">Remove</button>
      </div>`;
    }).join('');

    listEl.querySelectorAll('[data-slip-inspect]').forEach((b) => {
      b.addEventListener('click', () => openNumberModal(b.getAttribute('data-slip-inspect')));
    });
    listEl.querySelectorAll('[data-slip-del]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-slip-del');
        appState.savedPicks = appState.savedPicks.filter((x) => x.id !== id);
        DS.savePicks(appState.savedPicks);
        updateSavedBadge();
        renderSavedSlipView(false);
      });
    });

    $('slipSummaryBox').innerHTML = `
      <div class="strategy-desc">
        <strong>Total Virtual Ticket Cost:</strong> RM ${totalCost.toLocaleString()}
        &nbsp;&bull;&nbsp; <strong>Expected Statistical Return (~64.5%):</strong> RM ${(totalCost * 0.645).toFixed(2)}
        ${totalWon > 0 ? `&nbsp;&bull;&nbsp; <strong style="color:var(--emerald)">Latest Draw Wins: RM ${totalWon.toLocaleString()}</strong>` : ''}
      </div>
    `;
  }

  function renderPayoutCalculator() {
    const rawNum = $('calcNum').value.replace(/[^0-9]/g, '').slice(0, 4);
    const num = rawNum.length === 4 ? rawNum : '1234';
    const mode = $('calcMode').value;
    const bigRm = Math.max(0, Number($('calcBigRm').value) || 0);
    const smallRm = Math.max(0, Number($('calcSmallRm').value) || 0);

    const perm = E.getPermInfo(num);
    const costMult = mode === 'roll' ? 10 : 1;
    const totalCost = (bigRm + smallRm) * costMult;

    const bigTbl = mode === 'iperm' ? (C.PAYOUTS.ipermBig[perm.perms] || C.PAYOUTS.ipermBig[24]) : C.PAYOUTS.big;
    const smallTbl = mode === 'iperm' ? (C.PAYOUTS.ipermSmall[perm.perms] || C.PAYOUTS.ipermSmall[24]) : C.PAYOUTS.small;

    const tiers = [
      { key: 'p1', label: '1st Prize' },
      { key: 'p2', label: '2nd Prize' },
      { key: 'p3', label: '3rd Prize' },
      { key: 'sp', label: 'Special (x10)' },
      { key: 'co', label: 'Consolation (x10)' }
    ];

    const evBig = bigRm * costMult * 0.64;
    const evSmall = smallRm * costMult * 0.65;
    const totalEv = evBig + evSmall;
    const houseEdgePct = totalCost > 0 ? ((1 - totalEv / totalCost) * 100).toFixed(1) : '35.5';

    $('payoutCalcOutput').innerHTML = `
      <div class="strategy-desc">
        <strong>Ticket Cost:</strong> RM ${totalCost.toLocaleString()}
        ${mode === 'iperm' ? ` &bull; Covers <strong>${perm.perms} permutations</strong> of <span class="mono">${num}</span>` : ''}
        ${mode === 'roll' ? ' &bull; Covers 10 numbers (wildcard R = 0–9)' : ''}
        <br><strong>Mathematical Expected Return:</strong> RM ${totalEv.toFixed(2)} (House Edge: <strong>${houseEdgePct}%</strong>)
      </div>
      <table class="data-table">
        <thead>
          <tr><th>Prize Tier</th><th>Big Payout</th><th>Small Payout</th><th>Combined Win</th></tr>
        </thead>
        <tbody>
          ${tiers.map((t) => {
            const bWin = (bigTbl[t.key] || 0) * bigRm;
            const sWin = (smallTbl[t.key] || 0) * smallRm;
            return `<tr>
              <td><span class="tier-badge tier-${t.key}">${t.label}</span></td>
              <td class="mono">RM ${bWin.toLocaleString()}</td>
              <td class="mono">${sWin > 0 ? `RM ${sWin.toLocaleString()}` : '—'}</td>
              <td class="mono"><strong>RM ${(bWin + sWin).toLocaleString()}</strong></td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    `;
  }

  // ========================
  // TAB 6: GITHUB FREE RESOURCES & DATA SYNC
  // ========================
  function initResourcesControls() {
    $('btnSyncAll').addEventListener('click', () => triggerFullSync(true));
    $('btnSyncApiHub').addEventListener('click', () => triggerApiSyncOnly());
    $('btnSyncGithubHub').addEventListener('click', () => triggerGithubSyncOnly());

    $('btnImportCsv').addEventListener('click', () => {
      const fileInput = $('csvFileInput');
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        showToast('Choose a .csv or .txt file first.');
        return;
      }
      const opId = $('importOpSelect').value;
      const reader = new FileReader();
      reader.onload = () => {
        const res = DS.importCustomCsv(opId, String(reader.result || ''));
        if (!res.ok) {
          showToast(res.error);
          return;
        }
        appState.analyticsCache.clear();
        updateHeaderKpis();
        renderPredictorOperatorPills();
        runPredictions();
        renderResourcesView();
        showToast(`Imported ${res.parsed} rows (${res.added} new draws added to ${C.OPERATORS[opId].name}).`);
      };
      reader.readAsText(file);
    });
  }

  function renderResourcesView() {
    // Inventory table
    const tbody = $('datasetInventoryBody');
    const ops = [...C.BIG_THREE_IDS, ...C.EAST_MY_IDS, ...C.REGIONAL_IDS];
    tbody.innerHTML = ops.map((opId) => {
      const op = C.OPERATORS[opId];
      const arr = DS.state.datasets[opId] || [];
      const range = arr.length ? `${arr[0].date} to ${arr[arr.length - 1].date}` : 'Not synced yet';
      return `<tr>
        <td><span class="op-dot" style="display:inline-block;margin-right:6px;--op-color:${op.color}"></span><strong>${C.escapeHtml(op.name)}</strong></td>
        <td class="muted">${C.escapeHtml(op.region)}</td>
        <td class="mono">${arr.length.toLocaleString()}</td>
        <td class="mono muted">${range}</td>
        <td>
          ${arr.length ? `<button type="button" class="btn btn-sm" data-export-op="${opId}">Download CSV</button>` : '<span class="muted">—</span>'}
        </td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('[data-export-op]').forEach((b) => {
      b.addEventListener('click', () => {
        const opId = b.getAttribute('data-export-op');
        const csv = DS.exportOperatorCsv(opId);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${opId}_4d_draws.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast(`Exported ${opId}_4d_draws.csv`);
      });
    });

    // GitHub Resources Directory
    $('githubResourcesGrid').innerHTML = C.GITHUB_RESOURCES.map((r) => `
      <article class="resource-card">
        <div class="row-between">
          <a href="${C.escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer" style="font-weight:700;font-size:0.95rem">${C.escapeHtml(r.name)} &nearr;</a>
          <span class="license-pill">${C.escapeHtml(r.license)}</span>
        </div>
        <div style="font-size:0.84rem">${C.escapeHtml(r.role)}</div>
        <div class="muted" style="font-size:0.76rem">${C.escapeHtml(r.autoUpdated)}</div>
      </article>
    `).join('');
  }

  function setSyncLog(msg) {
    const el = $('syncStatusLog');
    if (el) el.textContent = msg;
  }

  async function triggerApiSyncOnly() {
    $('btnSyncAll').disabled = true;
    const res = await DS.syncLiveApi(setSyncLog);
    $('btnSyncAll').disabled = false;
    appState.analyticsCache.clear();
    updateHeaderKpis();
    renderPredictorOperatorPills();
    updateClockAndCountdown();
    if (appState.activeTab === 'live') renderLiveResultsView();
    if (appState.activeTab === 'resources') renderResourcesView();
    if (res.ok) {
      showToast(`Live API synced! ${res.updatedOperators.length} operators updated.`);
    } else {
      showToast(`Live API unavailable offline — using bundled archive.`);
    }
  }

  async function triggerGithubSyncOnly() {
    $('btnSyncAll').disabled = true;
    const res = await DS.syncGitHubCsvs(setSyncLog);
    $('btnSyncAll').disabled = false;
    appState.analyticsCache.clear();
    updateHeaderKpis();
    renderPredictorOperatorPills();
    runPredictions();
    renderLiveResultsView();
    if (appState.activeTab === 'analytics') renderAnalyticsView();
    if (appState.activeTab === 'resources') renderResourcesView();
    if (res.ok) {
      showToast(`GitHub CSV archive synced! ${res.added} new draws merged.`);
    } else {
      showToast(`GitHub sync unavailable (${res.error}). Offline archive intact.`);
    }
  }

  async function triggerFullSync(userInitiated) {
    $('btnSyncAll').disabled = true;
    $('btnSyncAll').textContent = 'Syncing...';
    const apiRes = await DS.syncLiveApi(setSyncLog);
    let ghRes = { ok: false, added: 0 };
    if (userInitiated) {
      ghRes = await DS.syncGitHubCsvs(setSyncLog);
    }
    $('btnSyncAll').disabled = false;
    $('btnSyncAll').textContent = 'Sync Live Data';

    appState.analyticsCache.clear();
    updateHeaderKpis();
    renderPredictorOperatorPills();
    updateClockAndCountdown();
    runPredictions();
    if (appState.activeTab === 'live') renderLiveResultsView();
    if (appState.activeTab === 'analytics') renderAnalyticsView();
    if (appState.activeTab === 'resources') renderResourcesView();

    if (userInitiated) {
      if (apiRes.ok || ghRes.ok) {
        showToast(`Sync complete! Live API: ${apiRes.ok ? 'OK' : 'Offline'}, GitHub: ${ghRes.ok ? `+${ghRes.added} draws` : 'Skipped/Offline'}`);
      } else {
        showToast('Offline mode: showing bundled 1985–2026 MIT archive.');
      }
    }
  }

  // ========================
  // NATIVE DIALOG MODAL
  // ========================
  function initDialog() {
    const dlg = $('appDialog');
    $('btnCloseDialog').addEventListener('click', () => dlg.close());
    // Light-dismiss when clicking backdrop outside modal content
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  }

  function openDialog(title, htmlContent) {
    $('dialogTitle').textContent = title;
    $('dialogBody').innerHTML = htmlContent;
    const dlg = $('appDialog');
    if (!dlg.open) dlg.showModal();
  }

  // ========================
  // BOOTSTRAP
  // ========================
  function boot() {
    initTheme();
    initDialog();
    initTabs();

    // 1. Instant offline boot from bundled 40-year datasets
    DS.initOffline();
    updateHeaderKpis();
    updateClockAndCountdown();
    setInterval(updateClockAndCountdown, 1000);

    // 2. Initialize all modules
    initPredictorControls();
    initLiveResultsControls();
    initAnalyticsControls();
    initLookupControls();
    initSlipAndCalculator();
    initResourcesControls();

    // 3. Render initial hero view immediately (100% offline on file:// — zero automatic network requests)
    runPredictions(false);
    renderLiveResultsView();
    renderResourcesView();

    // 4. Hosted fallback only (e.g. GitHub Pages before bundled data/*.js files exist)
    if (window.location.protocol.startsWith('http') && (!window.__MY4D_BUNDLED__ || DS.getTotalStatsSummary().totalDraws < 1000)) {
      if ($('predCardsContainer')) {
        $('predCardsContainer').innerHTML = '<p class="muted">Loading 40-year Malaysia 4D archive from GitHub (deadboy18/malaysia-4d)...</p>';
      }
      triggerGithubSyncOnly();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
