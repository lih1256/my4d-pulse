'use strict';

window.MY4D = window.MY4D || {};

(function () {
  const C = window.MY4D.CONSTANTS;
  const I18N = window.MY4D.I18N;
  const E = window.MY4D.ENGINE;
  const DS = window.MY4D.DATA_STORE;
  const CH = window.MY4D.CHARTS;

  const appState = {
    activeTab: 'predictor',
    predOp: 'all',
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
    budgetCapRm: 10,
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

  function populateStrategyDropdown() {
    const stratSel = $('predStrategy');
    if (!stratSel) return;
    const prev = appState.predStrategy;
    stratSel.innerHTML = C.STRATEGIES.map((s) =>
      `<option value="${s.id}">${C.escapeHtml(I18N.getStrategyLabel(s))}</option>`
    ).join('') + `<option value="custom">${C.escapeHtml(I18N.getStrategyLabel({ id: 'custom', name: 'Custom Formula' }))}</option>`;
    stratSel.value = prev;
  }

  function initLanguageControls() {
    I18N.applyStaticDomTranslations();
    document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-lang-btn');
        I18N.setLang(mode);
        I18N.applyStaticDomTranslations();
        updateSavedBadge();
        populateStrategyDropdown();
        updateStrategyDesc();
        renderPredictorOperatorPills();
        updateHeaderKpis();
        runPredictions(false);
        if (appState.activeTab === 'slip') renderSavedSlipView(false);
        if (appState.activeTab === 'analytics') renderAnalyticsView();
        if (appState.activeTab === 'live') renderLiveResultsView();
      });
    });
  }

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
      $('countdownText').textContent = `${I18N.tPair('距开彩', 'Next')}: ${cdStr} (MYT ${hh}:${mm})`;
      $('kpiNextDraw').textContent = C.formatDateDisplay(next.date);
      $('kpiNextKind').textContent = next.kind === 'special'
        ? I18N.tPair('周二特别期 — 7:00 PM MYT', 'Special Tuesday Draw — 7:00 PM MYT')
        : `${I18N.tPair('常规开彩', 'Regular')} — 7:00 PM MYT (${hh}:${mm}:${ss})`;
    } else {
      $('countdownText').textContent = `MYT ${hh}:${mm}:${ss}`;
    }
  }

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
    else if (tabKey === 'slip') renderSavedSlipView(false);
    else if (tabKey === 'resources') renderResourcesView();
  }

  function updateHeaderKpis() {
    const s = DS.getTotalStatsSummary();
    $('kpiDraws').textContent = s.totalDraws.toLocaleString();
    $('kpiNumbers').textContent = s.totalNumbers.toLocaleString();
    const hasData = s.totalDraws > 0 && s.latest !== '0000-00-00';
    $('kpiLatestDate').textContent = hasData ? C.formatDateDisplay(s.latest) : I18N.tPair('同步中...', 'Syncing...');
    $('kpiRange').textContent = hasData
      ? `${s.earliest.slice(0, 4)}–${s.latest.slice(0, 4)} (万能 • 多多 • 大马彩)`
      : 'Syncing 1985–2026 MIT Archive...';
    $('archiveStatusLine').textContent = hasData
      ? `${s.totalDraws.toLocaleString()} ${I18N.tPair('期历史已载入', 'draws indexed')} (${s.earliest.slice(0, 4)}–${s.latest}) • MIT + CC BY 4.0`
      : I18N.tPair('正在载入 40 年马来西亚 4D 历史数据库...', 'Loading 40-year Malaysia 4D open-data archive...');

    const dot = $('syncDot');
    if (DS.state.syncMeta.apiOnline || DS.state.syncMeta.githubOnline) {
      dot.classList.remove('offline');
      $('kpiSourceStatus').textContent = I18N.tPair('已实时同步 + IndexedDB 离线缓存', 'Live Synced + IndexedDB Cached');
    } else if (DS.state.syncMeta.idbCached || hasData) {
      dot.classList.add('offline');
      $('kpiSourceStatus').textContent = I18N.tPair('本地 IndexedDB 离线秒开模式', 'Offline IndexedDB Cache Ready');
    } else {
      dot.classList.add('offline');
      $('kpiSourceStatus').textContent = I18N.tPair('请点击右上角「同步最新开彩」', 'Click Sync Live Data above');
    }
  }

  function renderDecodedSeedChips() {
    const strip = $('decodedSeedStrip');
    if (!strip) return;
    const raw = ($('predSeed').value || '').trim();
    if (!raw) {
      strip.innerHTML = '';
      return;
    }
    const decoded = I18N.decodeLuckyInspiration(raw);
    if (!decoded.length) {
      strip.innerHTML = `<span class="muted" style="font-size:0.74rem">${I18N.tPair('已按文字哈希注入幸运种子', 'Seed hash active')}</span>`;
      return;
    }
    strip.innerHTML = decoded.map((d) => `
      <span class="seed-chip">
        <button type="button" class="seed-chip-btn" data-seed-score="${d.num}" title="Click to score ${d.num}">${d.num}</button>
        <span class="muted">${C.escapeHtml(d.source)}</span>
        <button type="button" class="seed-chip-add" data-seed-save="${d.num}" title="Add ${d.num} to My Slip">+单</button>
      </span>
    `).join('');

    strip.querySelectorAll('[data-seed-score]').forEach((b) => {
      b.addEventListener('click', () => {
        const num = b.getAttribute('data-seed-score');
        const analytics = getCachedAnalytics(appState.predOp, appState.predWindow, appState.predTier);
        const crossOps = C.BIG_THREE_IDS.map((id) => getCachedAnalytics(id, appState.predWindow, appState.predTier));
        const scored = E.scoreSpecificNumber(num, analytics, {
          strategy: appState.predStrategy,
          customWeights: appState.customWeights
        }, crossOps);
        if (scored) openWhyPickModal(scored, true);
      });
    });
    strip.querySelectorAll('[data-seed-save]').forEach((b) => {
      b.addEventListener('click', () => {
        addPickToSlip(b.getAttribute('data-seed-save'), appState.predOp, 1, 1, 'ibox', false);
      });
    });
  }

  function initPredictorControls() {
    populateStrategyDropdown();
    updateStrategyDesc();
    syncSlidersFromStrategy();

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
            showToast(I18N.tPair('请至少保留 2 个可用数字。', 'Keep at least 2 digits allowed.'));
            return;
          }
          appState.excludeDigits.add(d);
          btn.classList.add('excluded');
          btn.setAttribute('aria-pressed', 'true');
        }
        runPredictions();
      });
    });

    ['lockD0', 'lockD1', 'lockD2', 'lockD3'].forEach((id) => {
      const inp = $(id);
      inp.addEventListener('input', () => {
        inp.value = inp.value.replace(/[^0-9]/g, '').slice(0, 1);
        runPredictions();
      });
    });

    const stratSel = $('predStrategy');
    stratSel.addEventListener('change', () => {
      appState.predStrategy = stratSel.value;
      updateStrategyDesc();
      if (appState.predStrategy !== 'custom') syncSlidersFromStrategy();
      runPredictions();
    });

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

    $('scoreMyNumInput').addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
    });
    $('scoreMyNumForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const num = C.normalize4D($('scoreMyNumInput').value);
      if (!num) {
        showToast(I18N.tPair('请输入 4 位号码 (0000–9999)。', 'Enter any 4-digit number (0000–9999).'));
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
    $('predSeed').addEventListener('input', () => {
      renderDecodedSeedChips();
      runPredictions();
    });

    $('btnGeneratePreds').addEventListener('click', () => runPredictions(true));
    $('btnBacktest').addEventListener('click', openBacktestModal);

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
      showToast(I18N.tPair('已切换至最高中奖率模式：三家 + 24保 iBox（单组三家中奖率 15.3%）！', 'Max Hit % Preset: All Big 3 + 24-Perm iBox (15.3% Big 3 hit chance)!'));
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
      showToast(I18N.tPair('已切换至近期热号趋势：近 100 期 + 三甲加权 + 24保！', 'Hot Momentum Preset: Last 100 Draw Dates + Top 3 Weighted + 24-Perm!'));
    });

    $('btnPresetSmartRand').addEventListener('click', () => {
      appState.predStrategy = 'balanced_harmonic';
      appState.predPattern = 'all_diff';
      $('predStrategy').value = 'balanced_harmonic';
      $('predPattern').value = 'all_diff';
      $('predSeed').value = '';
      renderDecodedSeedChips();
      updateStrategyDesc();
      syncSlidersFromStrategy();
      runPredictions('smart_random');
      showToast(I18N.tPair('已从黄金和值 24保高分池中随机抽取全新幸运组合！', 'Smart High-Fit Random: fresh picks sampled from top 24-perm balanced pool!'));
    });

    $('btnAutoCalibrate').addEventListener('click', () => {
      const opKey = appState.predOp === 'all' ? 'magnum' : appState.predOp;
      const draws = getDrawsForOp(opKey);
      const crossDatasets = C.BIG_THREE_IDS.map((id) => DS.state.datasets[id]);
      showToast(I18N.tPair('正在用最近 45 期真实开奖做无未来函数滚动校准...', 'Running 45-draw walk-forward calibration...'));
      setTimeout(() => {
        const cal = E.autoCalibrateWeights(draws, crossDatasets);
        if (!cal) {
          showToast(I18N.tPair('历史期数不足 165 期，请先点击右上角「同步最新开彩」。', 'Need at least 165 draws — click Sync Live Data first.'));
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
        showToast(`${I18N.tPair('已校准最佳权重', 'Calibrated')}: ${cal.best.name} (${cal.best.iboxHits} iBox / ${cal.best.exactHits} Exact)`);
      }, 20);
    });

    $('chkMatchDrawDay').addEventListener('change', (e) => {
      appState.matchDrawDay = !!e.target.checked;
      runPredictions(false);
    });

    $('btnResetFilters').addEventListener('click', () => {
      ['lockD0', 'lockD1', 'lockD2', 'lockD3'].forEach((id) => { $(id).value = ''; });
      $('predSeed').value = '';
      renderDecodedSeedChips();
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
      showToast(I18N.tPair('已重置所有过滤与权重条件。', 'Constraints & sliders reset to defaults.'));
    });

    $('btnSaveAllPreds').addEventListener('click', () => {
      const top4 = appState.lastPredictions.slice(0, 4);
      let added = 0;
      for (const p of top4) {
        const mode = p.traits && p.traits.perms === 1 ? 'straight' : 'ibox';
        if (addPickToSlip(p.num, appState.predOp, 1, 1, mode, true)) added++;
      }
      showToast(added
        ? I18N.tPair(`已保存前 ${added} 组推荐号到「我的号码单」(默认 iBox 全保)！`, `Saved ${added} top picks to My Slip (iBox)!`)
        : I18N.tPair('前 4 组号码已在你的号码单中。', 'Top 4 picks are already in your slip.'));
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
      { id: 'all', label: I18N.tPair('三家综合 Big 3', 'All Big 3'), color: '#f5b82e', count: DS.getCombinedBigThreeDraws().length },
      { id: 'magnum', label: I18N.tPair('万能 Magnum', 'Magnum 4D'), color: C.OPERATORS.magnum.color, count: DS.state.datasets.magnum.length },
      { id: 'sportstoto', label: I18N.tPair('多多 Toto', 'Sports Toto'), color: C.OPERATORS.sportstoto.color, count: DS.state.datasets.sportstoto.length },
      { id: 'damacai', label: I18N.tPair('大马彩 DMC', 'Da Ma Cai'), color: C.OPERATORS.damacai.color, count: DS.state.datasets.damacai.length }
    ];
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
      $('predStrategyDesc').textContent = I18N.getStrategyDesc('custom', 'Custom Formula: scoring all 10,000 numbers live using your exact slider weights below.');
      return;
    }
    const strat = C.STRATEGIES.find((s) => s.id === appState.predStrategy) || C.STRATEGIES[0];
    $('predStrategyDesc').textContent = I18N.getStrategyDesc(strat.id, strat.desc);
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
      $('predCardsContainer').innerHTML = `<p class="muted">${I18N.tPair('正在同步 40 年历史开奖数据（或点击右上角「同步最新开彩」）...', 'Syncing 40-year archive (or click "Sync Live Data" above)...')}</p>`;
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

    let targetWeekday = null;
    const nextDraw = C.getNextDrawInfo(DS.state.liveSchedule);
    if (nextDraw && nextDraw.date) {
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const wd = dayNames[new Date(`${nextDraw.date}T12:00:00+08:00`).getUTCDay()];
      if ($('lblMatchDrawDay')) {
        $('lblMatchDrawDay').textContent = I18N.tPair(
          `匹配下一期开彩日规律 (${wd}, ${C.formatDateDisplay(nextDraw.date)})`,
          `Match Upcoming Draw Day Affinity (${wd}, ${C.formatDateDisplay(nextDraw.date)})`
        );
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

    const consensus = E.computeConsensusTop4(analytics, {
      locks,
      excludeDigits: Array.from(appState.excludeDigits),
      patternFilter: appState.predPattern
    }, crossOps);
    appState.lastConsensus = consensus;
    renderConsensusTop4(consensus);

    const opName = appState.predOp === 'all'
      ? I18N.tPair('三家综合 (万能 + 多多 + 大马彩)', 'Big 3 Combined (Magnum + Toto + Da Ma Cai)')
      : C.OPERATORS[appState.predOp].name;
    const stratObj = appState.predStrategy === 'custom'
      ? { id: 'custom', name: 'Custom Formula' }
      : (C.STRATEGIES.find((s) => s.id === appState.predStrategy) || C.STRATEGIES[0]);
    const stratName = I18N.getStrategyLabel(stratObj);

    const wActive = E.getStrategyWeights(appState.predStrategy, appState.customWeights);
    const activeTerms = [
      ['Pos', wActive.positional], ['Hot', wActive.hot], ['Overdue', wActive.overdue],
      ['Markov', wActive.markov], ['Balance', wActive.balanced], ['Cross', wActive.cross]
    ].filter((x) => x[1] > 0.005).map((x) => `${x[0]} ${Math.round(x[1] * 100)}%`).join(' + ');

    $('predResultsTitle').textContent = `${stratName} — ${opName}`;
    $('predResultsMeta').textContent = `Scored ${preds.length ? preds[0].totalPool.toLocaleString() : 0} candidates across ${(analytics.uniqueDrawDates || analytics.totalDraws).toLocaleString()} draw dates (${analytics.totalDraws.toLocaleString()} draws) • ${activeTerms}${exploration > 0 ? ` + ${Math.round(exploration * 100)}% shuffle` : ''}`;

    const grid = $('predCardsContainer');
    if (!preds.length) {
      grid.innerHTML = `<p class="muted">${I18N.tPair('没有号码同时满足你当前设定的锁定数字与排除条件，请放宽其中一项。', 'No 4D combinations match your current digit locks + exclusions + pattern filter.')}</p>`;
      return;
    }

    grid.innerHTML = preds.map((p, idx) => {
      const ipermPayout = C.PAYOUTS.ipermBig[p.traits.perms] || C.PAYOUTS.ipermBig[24];
      const gapText = p.neverDrawn ? I18N.tPair('未曾开出', 'Never drawn') : `${p.gap} ${I18N.tPair('期未开', 'dates ago')}`;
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

        <div class="hit-prob-strip mono" title="True hypergeometric probability of hitting >=1 of 23 Big prizes">
          <span>${hitLabel}</span>
          <span class="muted">正字: 0.23%</span>
        </div>

        <div class="why-box">
          ${reasons.map((r) => `<span>&bull; ${C.escapeHtml(r)}</span>`).join('')}
        </div>

        <div class="pred-meta-row">
          <span class="meta-chip mono">Hits: ${p.hits}</span>
          <span class="meta-chip mono">和值: ${p.traits.sum}</span>
          <span class="meta-chip mono">${p.traits.even}偶/${p.traits.odd}奇</span>
          <span class="meta-chip">iBox 头奖: RM${ipermPayout.p1}</span>
          <span class="meta-chip">${gapText}</span>
        </div>

        <div class="breakdown-bars">
          <div class="mini-meter"><span>位频 ${p.breakdown.positional}%</span><div class="mini-meter-track"><div class="mini-meter-fill" style="width:${p.breakdown.positional}%"></div></div></div>
          <div class="mini-meter"><span>热度 ${p.breakdown.hot}%</span><div class="mini-meter-track"><div class="mini-meter-fill" style="width:${p.breakdown.hot}%"></div></div></div>
          <div class="mini-meter"><span>遗漏 ${p.breakdown.overdue}%</span><div class="mini-meter-track"><div class="mini-meter-fill" style="width:${p.breakdown.overdue}%"></div></div></div>
          <div class="mini-meter"><span>连号 ${p.breakdown.markov}%</span><div class="mini-meter-track"><div class="mini-meter-fill" style="width:${p.breakdown.markov}%"></div></div></div>
          <div class="mini-meter"><span>平衡 ${p.breakdown.balanced}%</span><div class="mini-meter-track"><div class="mini-meter-fill" style="width:${p.breakdown.balanced}%"></div></div></div>
          <div class="mini-meter"><span>共振 ${p.breakdown.cross}%</span><div class="mini-meter-track"><div class="mini-meter-fill" style="width:${p.breakdown.cross}%"></div></div></div>
        </div>

        <div class="pred-actions">
          <button type="button" class="btn" data-why-idx="${idx}">${I18N.tPair('解析', 'Why')} #${p.rank}</button>
          <button type="button" class="btn" data-save-pick="${p.num}">+ ${I18N.tPair('收单', 'Slip')}</button>
          <button type="button" class="btn" data-inspect-modal="${p.num}">${I18N.tPair('历史', 'History')}</button>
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
        addPickToSlip(num, appState.predOp, 1, 1, 'ibox', false);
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
        <div class="consensus-votes">${c.engines.length}/6 ${I18N.tPair('大引擎同票', 'Engines Agreed')}</div>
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
      ['位频 Positional Drum Frequency', pick.breakdown.positional, Math.round(ev.weights.positional * 100), ev.contributions.positional],
      ['热度 EWMA Hot Momentum', pick.breakdown.hot, Math.round(ev.weights.hot * 100), ev.contributions.hot],
      ['遗漏 Overdue / Gap Reversion', pick.breakdown.overdue, Math.round(ev.weights.overdue * 100), ev.contributions.overdue],
      ['连号链 Markov + 2D/3D Chain', pick.breakdown.markov, Math.round(ev.weights.markov * 100), ev.contributions.markov],
      ['和值奇偶 Sum & Parity Balance', pick.breakdown.balanced, Math.round(ev.weights.balanced * 100), ev.contributions.balanced],
      ['三家共振 Cross-Operator Sync', pick.breakdown.cross, Math.round(ev.weights.cross * 100), ev.contributions.cross]
    ];
    const totalPts = rows.reduce((a, r) => a + r[3], 0).toFixed(1);
    const pOne = E.exactIboxHitPct(pick.traits.perms, 1);
    const pBig3 = E.exactIboxHitPct(pick.traits.perms, 3);

    const title = consensusMeta
      ? `Top #${consensusMeta.consRank} 共识号 — ${pick.num} (${consensusMeta.engines.length}/6 引擎同票)`
      : (isCustomScored
        ? `心水号评分 — ${pick.num} (全库排名 #${pick.rank.toLocaleString()} / 10,000)`
        : `推荐解析 #${pick.rank} — ${pick.num} (完整评分拆解)`);

    const consBanner = consensusMeta
      ? `<div class="strategy-desc" style="margin-top:0"><strong>多引擎共振 (${consensusMeta.engines.length}/6):</strong> 同时被 <strong>${C.escapeHtml(consensusMeta.engines.join(', '))}</strong> 独立评入前 12 名。</div>`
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
            iBox ${pick.traits.perms}保 中奖率: <strong>${pOne.toFixed(2)}%</strong> (单台) &bull; <strong>${pBig3.toFixed(1)}%</strong> (买齐三家)
          </div>
        </div>
      </div>

      <h4 style="margin:12px 0 6px">1. 六大统计信号加权明细 / Weighted Score Formula</h4>
      <table class="data-table">
        <thead><tr><th>引擎 Signal Engine</th><th>原始分 Raw</th><th>权重 Weight</th><th>加分 Points</th></tr></thead>
        <tbody>
          ${rows.map((r) => `<tr>
            <td><strong>${r[0]}</strong></td>
            <td class="mono">${r[1]} / 100</td>
            <td class="mono">&times; ${r[2]}%</td>
            <td class="mono"><strong>+${r[3].toFixed(1)}</strong></td>
          </tr>`).join('')}
        </tbody>
      </table>

      <h4 style="margin:16px 0 6px">2. 四个摇珠桶位频证据 (理论均值 10.00%) / 4-Drum Position Evidence</h4>
      <div class="kpi-strip" style="margin-bottom:12px">
        ${ev.drumDetails.map((d) => `<div class="kpi-card">
          <div class="kpi-label">第 ${d.pos} 桶 / Drum ${d.pos}</div>
          <div class="kpi-value mono">${d.digit} <small style="font-size:0.8rem;color:var(--gold)">#${d.rank}</small></div>
          <div class="kpi-sub mono">${d.pct}% (${d.raw.toLocaleString()} hits)</div>
        </div>`).join('')}
      </div>

      <h4 style="margin:14px 0 6px">3. 马尔可夫相邻连号 &amp; 三家历史中奖次数</h4>
      <div class="formula-pill-row">
        ${ev.markovPairs.map((m) => `<span class="meta-chip mono">${m.posLabel}: <strong>${m.label}</strong> (${m.prob}%)</span>`).join('')}
        ${ev.crossHits.map((ch) => `<span class="meta-chip mono">${ch.name}: <strong>${ch.hits}&times;</strong></span>`).join('')}
      </div>

      <div class="honesty-banner" style="margin-top:12px;margin-bottom:0">
        <div>
          <strong>理性提示 / Reminder:</strong> 0000–9999 每一组号码均按上表公开透明计分。高分代表最契合你所选的历史统计特征，但真实物理摇珠每期依然独立随机，请按娱乐预算理性投注。
        </div>
      </div>
    `);
  }

  function openHowItWorksModal() {
    openDialog('算法原理说明 / How MY4D Pulse Scores All 10,000 Numbers', `
      <p style="margin-top:0">每次点击生成时，引擎会在 ~15 毫秒内对 <strong>0000 至 9999 全部 10,000 组号码</strong> 执行 4 步透明评分：</p>
      <ol style="padding-left:20px;display:flex;flex-direction:column;gap:8px;font-size:0.88rem">
        <li><strong>先执行你的过滤规则：</strong> 锁定千/百/十/个位数字、排除不喜欢的数字（如禁 4）、筛选包字形态（如 24保四字不同）。</li>
        <li><strong>6 大统计引擎独立打分 (0–100 分)：</strong>
          <ul style="margin-top:4px">
            <li><em>贝叶斯摇珠位频 (22%)：</em> 第 1–4 桶各数字的历史出现概率（含平滑防小样本过拟合）。</li>
            <li><em>EWMA 近期热号动量 (20%)：</em> 45 期半衰期指数衰减热度，优先捕捉近期活跃号码。</li>
            <li><em>最大遗漏回补 (16%)：</em> 按真实开彩日计算的未开期数对比历史中位数。</li>
            <li><em>马尔可夫连号 + 2D/3D 链 (16%)：</em> 千→百→十→个位转移概率及前二码/后二码/后三码密度。</li>
            <li><em>黄金和值与奇偶大小平衡 (14%)：</em> 聚焦概率最高的 14–22 点总和与 2奇2偶、2大2小对称结构。</li>
            <li><em>万能/多多/大马彩 三家共振 (12%)：</em> 跨三大博彩台同时高频出现的共振强度。</li>
          </ul>
        </li>
        <li><strong>自动去重相同 iBox 家族：</strong> 例如 <code>9450</code> 与 <code>9540</code> 属于同一组 24 保，系统只保留最高分代表，确保前 4 组覆盖 <strong>4 组完全不同的 iBox 家族（最高覆盖 96 个号码！）</strong>。</li>
        <li><strong>车牌/生日/梦境灵感解码：</strong> 在灵感框输入车牌（如 <code>WXY 8828</code>）、生日或生肖（如 <code>蛇</code> / <code>发财</code>），会自动提取对应 4D 并给予共振加权。</li>
      </ol>
    `);
  }

  function renderPredSignalSnapshot(analytics) {
    const box = $('predSignalSnapshot');
    const posNames = [
      I18N.tPair('第 1 桶 (千位)', 'Drum 1 (Thousands)'),
      I18N.tPair('第 2 桶 (百位)', 'Drum 2 (Hundreds)'),
      I18N.tPair('第 3 桶 (十位)', 'Drum 3 (Tens)'),
      I18N.tPair('第 4 桶 (个位)', 'Drum 4 (Ones)')
    ];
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
          <span class="meta-chip mono" style="color:var(--sky)">冷 Cold: <strong>${cold1.d}</strong> (${cold1.pct.toFixed(1)}%)</span>
        </div>
      </div>`;
    }
    box.innerHTML = html;
  }

  function openBacktestModal() {
    const opKey = appState.predOp === 'all' ? 'magnum' : appState.predOp;
    const draws = getDrawsForOp(opKey);
    const opName = appState.predOp === 'all'
      ? `${C.OPERATORS.magnum.name} (代表回测 + 三家共振输入)`
      : C.OPERATORS[opKey].name;
    const stratId = appState.predStrategy;
    const stratLabel = stratId === 'custom'
      ? I18N.tPair('自定义/校准公式 (Custom)', 'Custom / Calibrated Formula')
      : I18N.getStrategyLabel(C.STRATEGIES.find((s) => s.id === stratId) || C.STRATEGIES[0]);

    openDialog(`无未来函数滚动历史回测 / Walk-Forward Backtest (${opName})`, '<p class="muted">Running leak-free walk-forward simulation over the last 40 draws across all strategies (Straight + iBox RM1 Big)...</p>');

    setTimeout(() => {
      const crossDatasets = C.BIG_THREE_IDS.map((id) => DS.state.datasets[id]);
      const btOpts = {
        customWeights: appState.customWeights,
        includeCustom: stratId === 'custom',
        patternFilter: appState.predPattern,
        tierMode: appState.predTier,
        crossOpDatasets: crossDatasets
      };
      const res = E.runBacktest(draws, stratId, 40, 5, btOpts);
      if (res.error) {
        $('dialogBody').innerHTML = `<p class="muted">${C.escapeHtml(res.error)}</p>`;
        return;
      }
      const comp = E.runBacktestComparison(draws, 40, 4, btOpts);
      const roiColor = res.roiPct >= 0 ? 'var(--emerald)' : 'var(--crimson)';
      const iboxRoiColor = res.iboxRoiPct >= 0 ? 'var(--emerald)' : 'var(--crimson)';
      const stratNameMap = Object.fromEntries(C.STRATEGIES.map((s) => [s.id, I18N.getStrategyLabel(s)]));
      stratNameMap.custom = I18N.tPair('当前自定义/校准权重 (Custom)', 'Your Custom / Calibrated Formula');

      $('dialogBody').innerHTML = `
        <div class="honesty-banner" style="margin-bottom:14px">
          <div>
            <strong>严格零作弊回测 (${C.escapeHtml(stratLabel)}):</strong> 在最近 <strong>${res.drawsTested} 期</strong> 中，每期只用开奖前的历史数据训练并选出 <strong>${res.picksPerDraw} 组号码</strong>（总本金 RM ${res.totalCostRM}），分别核算 <strong>正字 (Straight)</strong> 与 <strong>全保 (iBox)</strong> 真实赔率回报。
          </div>
        </div>
        <div class="kpi-strip" style="margin-bottom:16px">
          <div class="kpi-card">
            <div class="kpi-label">正字命中 / Exact Hits</div>
            <div class="kpi-value mono">${res.exactHits} / ${res.totalPicks}</div>
            <div class="kpi-sub">随机理论均值: ${res.expectedRandomHits} 次</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">iBox 全保命中 / Perm Hits</div>
            <div class="kpi-value mono">${res.iboxHits}</div>
            <div class="kpi-sub">含同期多奖槽叠加赔付</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">正字 RM1 大万回报</div>
            <div class="kpi-value mono" style="color:${roiColor}">RM ${res.totalPayoutBigRM.toLocaleString()}</div>
            <div class="kpi-sub">本金 RM ${res.totalCostRM} (${res.roiPct >= 0 ? '+' : ''}${res.roiPct}%)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">iBox RM1 大万回报</div>
            <div class="kpi-value mono" style="color:${iboxRoiColor}">RM ${res.totalPayoutIboxRM.toLocaleString()}</div>
            <div class="kpi-sub">本金 RM ${res.totalCostRM} (${res.iboxRoiPct >= 0 ? '+' : ''}${res.iboxRoiPct}%)</div>
          </div>
        </div>

        <h4 style="margin:0 0 8px">全模型横向对比 (近 40 期 &times; 每期前 4 组 = 160 注) / All Strategies Head-to-Head</h4>
        <div class="table-scroll mb-12">
          <table class="data-table">
            <thead><tr><th>模型 Strategy</th><th>正字中 Exact</th><th>iBox 中</th><th>正字回报 (ROI)</th><th>iBox 回报 (ROI)</th></tr></thead>
            <tbody>
              ${comp.map((row) => `<tr>
                <td><strong>${C.escapeHtml(stratNameMap[row.strategy] || row.strategy)}</strong></td>
                <td class="mono">${row.exactHits} / ${row.totalPicks}</td>
                <td class="mono">${row.iboxHits}</td>
                <td class="mono" style="color:${row.roiPct >= 0 ? 'var(--emerald)' : 'var(--crimson)'}">RM ${row.payoutRM.toLocaleString()} (${row.roiPct >= 0 ? '+' : ''}${row.roiPct}%)</td>
                <td class="mono" style="color:${row.iboxRoiPct >= 0 ? 'var(--emerald)' : 'var(--crimson)'}">RM ${row.iboxPayoutRM.toLocaleString()} (${row.iboxRoiPct >= 0 ? '+' : ''}${row.iboxRoiPct}%)</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>

        <h4 style="margin:12px 0 8px">最近命中明细 (正字 + iBox) / Matched Hits (${res.hitLog.length})</h4>
        ${res.hitLog.length ? `
          <div class="table-scroll">
            <table class="data-table">
              <thead><tr><th>Date</th><th>推荐号 Pick</th><th>开出 Drawn</th><th>方式 Mode</th><th>奖项 Tier</th><th>RM1 大万奖金</th></tr></thead>
              <tbody>
                ${res.hitLog.map((h) => `<tr>
                  <td class="mono">${C.escapeHtml(h.date)}</td>
                  <td class="mono"><strong>${C.escapeHtml(h.num)}</strong></td>
                  <td class="mono">${C.escapeHtml(h.drawnNum || h.num)}</td>
                  <td><span class="meta-chip mono">${C.escapeHtml(h.matchType || 'Straight')}</span></td>
                  <td><span class="tier-badge tier-${h.tier}">${C.TIER_LABELS[h.tier]}</span></td>
                  <td class="mono">RM ${h.payout.toLocaleString()}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        ` : '<p class="muted">该 40 期窗口内暂无命中记录（单注正字中奖概率为 23/10,000 = 0.23%）。</p>'}
      `;
    }, 30);
  }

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
    const strip = $('scheduleStrip');
    const sched = DS.state.liveSchedule;
    if (sched && sched.length) {
      strip.innerHTML = sched.slice(0, 7).map((item) => `
        <div class="sched-chip ${item.kind === 'special' ? 'special' : ''}">
          <strong class="mono">${C.formatDateDisplay(item.date)}</strong>
          <span class="sched-tag">${item.kind === 'special' ? '特别期 Special' : '常规 Regular'}</span>
          <div class="muted" style="font-size:0.72rem;margin-top:3px">7:00 PM MYT &bull; ${(item.operators || []).length || 3} operators</div>
        </div>
      `).join('');
    } else {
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
          <span class="sched-tag">常规 Regular</span>
          <div class="muted" style="font-size:0.72rem;margin-top:3px">7:00 PM MYT &bull; Big 3 + East MY</div>
        </div>
      `).join('');
    }

    const grid = $('liveResultsGrid');
    const opOrder = appState.liveFilter === 'all'
      ? [...C.BIG_THREE_IDS, ...C.EAST_MY_IDS, ...C.REGIONAL_IDS]
      : [...C.BIG_THREE_IDS, ...C.EAST_MY_IDS];

    const cardsHtml = [];
    for (const opId of opOrder) {
      const op = C.OPERATORS[opId];
      const list = DS.state.datasets[opId];
      if (!list || !list.length) {
        if (C.EAST_MY_IDS.includes(opId) || C.BIG_THREE_IDS.includes(opId)) {
          cardsHtml.push(`<article class="result-board" style="--op-color:${op.color}">
            <div class="rb-banner">
              <div>
                <h3 class="rb-op-name">${C.escapeHtml(op.name)}</h3>
                <div class="rb-date">${C.escapeHtml(op.region)}</div>
              </div>
            </div>
            <div class="rb-body">
              <p class="muted" style="font-size:0.84rem">${I18N.tPair('点击上方「刷新最新开彩」即可从免费 4dlivetoday.com API 拉取最新成绩。', `Click Refresh Live above to pull the latest ${op.name} draw.`)}</p>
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
              <span class="podium-label">头奖 1st</span>
              <span class="podium-num mono">${C.escapeHtml(d.p1 || '----')}</span>
            </button>
            <button type="button" class="podium-box" data-board-num="${C.escapeHtml(d.p2 || '')}">
              <span class="podium-label">二奖 2nd</span>
              <span class="podium-num mono">${C.escapeHtml(d.p2 || '----')}</span>
            </button>
            <button type="button" class="podium-box" data-board-num="${C.escapeHtml(d.p3 || '')}">
              <span class="podium-label">三奖 3rd</span>
              <span class="podium-num mono">${C.escapeHtml(d.p3 || '----')}</span>
            </button>
          </div>

          <div class="tier-section-title">特别奖 Special Prizes (10)</div>
          <div class="prize-num-grid">
            ${(d.sp || []).map((n) => `<button type="button" class="prize-cell" data-board-num="${C.escapeHtml(n)}">${C.escapeHtml(n)}</button>`).join('')}
          </div>

          <div class="tier-section-title">安慰奖 Consolation Prizes (10)</div>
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
      : 'Offline cache displayed — click Refresh Live for latest draw night results';
  }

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
      { id: 'magnum', label: I18N.tPair('万能 Magnum', 'Magnum 4D'), color: C.OPERATORS.magnum.color },
      { id: 'sportstoto', label: I18N.tPair('多多 Toto', 'Sports Toto'), color: C.OPERATORS.sportstoto.color },
      { id: 'damacai', label: I18N.tPair('大马彩 DMC', 'Da Ma Cai'), color: C.OPERATORS.damacai.color },
      { id: 'all', label: I18N.tPair('三家综合 Big 3', 'Big 3 Combined'), color: '#f5b82e' }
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

    const titles = {
      hotAll: '最旺号码榜 Top 40 Hot Numbers (All 23 Prizes)',
      hotTop3: '三甲常客榜 Top 40 Podium Champions (1st + 2nd + 3rd)',
      hotP1: '头奖之王 Top 40 First Prize Kings',
      hotRecent: `近期连旺榜 Recent Surge (Last ${analytics.recentWindow} Draw Dates)`,
      overdue: `最大遗漏冷号榜 Most Overdue (Median Gap: ${analytics.gapMedian} dates)`,
      coldSeen: '历史最少开出榜 Coldest Drawn Numbers'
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
      <td class="mono">${row.neverDrawn ? 'Never' : `${row.gap} 期`}</td>
      <td><button type="button" class="btn btn-sm" data-rank-save="${row.num}">+ 单</button></td>
    </tr>`).join('');

    tbody.querySelectorAll('[data-rank-num]').forEach((b) => {
      b.addEventListener('click', () => openNumberModal(b.getAttribute('data-rank-num')));
    });
    tbody.querySelectorAll('[data-rank-save]').forEach((b) => {
      b.addEventListener('click', () => addPickToSlip(b.getAttribute('data-rank-save'), appState.analyticsOp, 1, 1, 'ibox', false));
    });
  }

  function initLookupControls() {
    const inp = $('lookupInput');
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/[^0-9]/g, '').slice(0, 4);
    });
    $('lookupForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const num = C.normalize4D(inp.value);
      if (!num) {
        showToast(I18N.tPair('请输入 4 位号码 (0000–9999)。', 'Please enter a 4-digit number (0000–9999).'));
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
        <div class="kpi-sub">${st.gap != null ? `距上次开出 ${st.gap} 期 / ${st.gap} draws ago` : '未曾开出 / Never drawn'}</div>
      </div>`;
    }).join('');

    const permsHtml = res.permutationStats.map((p) => `
      <button type="button" class="perm-chip ${p.isExact ? 'exact' : ''}" data-perm-jump="${p.num}" title="Inspect permutation ${p.num}">
        <strong class="mono">${p.num}</strong>
        <small class="muted mono">${p.count} hits</small>
      </button>
    `).join('');

    const liveNote = liveExtra && liveExtra.count != null
      ? `<div class="strategy-desc">4dlivetoday.com 跨区总记录（全马 + 东马 + 新加坡 + 豪龙）：共开出 <strong>${liveExtra.count.toLocaleString()} 次</strong>。</div>`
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
              <span class="meta-chip mono">正字开出 Exact: <strong>${res.totalExactHits}</strong></span>
              <span class="meta-chip mono">iBox ${res.traits.perms}保总开出: <strong>${res.totalPermHits}</strong></span>
              <span class="meta-chip mono">和值 Sum: ${res.traits.sum}</span>
              <span class="meta-chip">${res.traits.even}偶 / ${res.traits.odd}奇</span>
            </div>
            <div class="mt-12 row-gap">
              <button type="button" class="btn btn-sm btn-primary" data-lookup-save-ibox="${res.num}">+ 加入号码单 (iBox 全保)</button>
              <button type="button" class="btn btn-sm" data-lookup-save-str="${res.num}">+ 加入号码单 (正字 Straight)</button>
            </div>
          </div>
        </div>
      </div>

      ${liveNote}

      <div class="kpi-strip">${opCards}</div>

      <h3 class="card-title mt-16 mb-12">全部 iBox / iPerm 全保排列 (${res.permutationStats.length} 组)</h3>
      <div class="perm-grid mb-12">${permsHtml}</div>

      <h3 class="card-title mt-16 mb-12">历史中奖记录明细 (最近 ${Math.min(60, res.appearances.length)} / 共 ${res.appearances.length} 次)</h3>
      ${res.appearances.length ? `
        <div class="table-scroll">
          <table class="data-table">
            <thead><tr><th>日期 Date</th><th>开彩公司 Operator</th><th>期号 Draw #</th><th>奖项 Tier</th></tr></thead>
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
      ` : '<p class="muted">该正字 4 位号码在当前载入的历史库中尚未开出过。</p>'}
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
      root.querySelectorAll('[data-lookup-save-ibox]').forEach((b) => {
        b.addEventListener('click', () => addPickToSlip(b.getAttribute('data-lookup-save-ibox'), 'all', 1, 1, 'ibox', false));
      });
      root.querySelectorAll('[data-lookup-save-str]').forEach((b) => {
        b.addEventListener('click', () => addPickToSlip(b.getAttribute('data-lookup-save-str'), 'all', 1, 1, 'straight', false));
      });
    };

    area.innerHTML = buildNumberInspectorHtml(res, null);
    bindActions(area);

    if (alsoQueryLiveApi) {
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
    openDialog(`4D 历史透视 — ${res.num}`, buildNumberInspectorHtml(res, null));
    const body = $('dialogBody');
    body.querySelectorAll('[data-perm-jump]').forEach((b) => {
      b.addEventListener('click', () => openNumberModal(b.getAttribute('data-perm-jump')));
    });
    body.querySelectorAll('[data-lookup-save-ibox]').forEach((b) => {
      b.addEventListener('click', () => addPickToSlip(b.getAttribute('data-lookup-save-ibox'), 'all', 1, 1, 'ibox', false));
    });
    body.querySelectorAll('[data-lookup-save-str]').forEach((b) => {
      b.addEventListener('click', () => addPickToSlip(b.getAttribute('data-lookup-save-str'), 'all', 1, 1, 'straight', false));
    });
  }

  function initSlipAndCalculator() {
    appState.savedPicks = DS.getSavedPicks();
    appState.budgetCapRm = DS.getBudgetCapRm();
    if ($('budgetCapInput')) {
      $('budgetCapInput').value = String(appState.budgetCapRm);
      $('budgetCapInput').addEventListener('input', (e) => {
        appState.budgetCapRm = DS.saveBudgetCapRm(e.target.value);
        renderSavedSlipView(false);
      });
    }
    updateSavedBadge();

    $('customPickNum').addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
    });

    $('addCustomPickForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const num = C.normalize4D($('customPickNum').value);
      if (!num) {
        showToast(I18N.tPair('请输入有效 4 位号码 (0000–9999)。', 'Enter a valid 4-digit number (0000–9999).'));
        return;
      }
      const op = $('customPickOp').value;
      const mode = $('customPickMode') ? $('customPickMode').value : 'ibox';
      const big = Math.max(0, Number($('customPickBig').value) || 0);
      const small = Math.max(0, Number($('customPickSmall').value) || 0);
      addPickToSlip(num, op, big, small, mode, false);
      $('customPickNum').value = '';
    });

    $('btnCheckSlip').addEventListener('click', () => {
      renderSavedSlipView(true);
      showToast(I18N.tPair('已核对最新一期 + 最近 10 期正字与 iBox 中奖结果！', 'Checked Straight & iBox wins against Latest & Last 10 Draws!'));
    });

    $('btnCopySlipText').addEventListener('click', () => {
      if (!appState.savedPicks.length) {
        showToast(I18N.tPair('你的号码单目前是空的。', 'Your ticket slip is empty.'));
        return;
      }
      let sumRm = 0;
      const lines = appState.savedPicks.map((p) => {
        const opLabel = p.op === 'all' ? 'M/T/D (三家)' : (C.OPERATORS[p.op] ? C.OPERATORS[p.op].shortName : p.op);
        const perm = E.getPermInfo(p.num);
        const modeTxt = p.mode === 'straight' ? '正字 Straight' : `iBox ${perm.perms}P 全保`;
        const cost = ((p.bigRm || 0) + (p.smallRm || 0)) * (p.op === 'all' ? 3 : 1);
        sumRm += cost;
        return `${p.num} [${modeTxt}] — ${opLabel} | RM${p.bigRm} Big / RM${p.smallRm} Small (RM${cost})`;
      });
      const text = `MY4D Pulse 号码单 (Total: RM ${sumRm} / Budget Cap: RM ${appState.budgetCapRm}):\n${lines.join('\n')}`;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => showToast(I18N.tPair('已复制完整号码单文本！', 'Copied formatted slip text!'))).catch(() => showToast(text));
      } else {
        showToast(text);
      }
    });

    $('btnClearSlip').addEventListener('click', () => {
      appState.savedPicks = [];
      DS.savePicks([]);
      updateSavedBadge();
      renderSavedSlipView(false);
      showToast(I18N.tPair('号码单已清空。', 'Ticket slip cleared.'));
    });

    ['calcNum', 'calcMode', 'calcBigRm', 'calcSmallRm'].forEach((id) => {
      $(id).addEventListener('input', renderPayoutCalculator);
      $(id).addEventListener('change', renderPayoutCalculator);
    });

    renderPayoutCalculator();
  }

  function updateSavedBadge() {
    const badge = $('savedCountBadge');
    if (badge) badge.textContent = String(appState.savedPicks.length);
  }

  function addPickToSlip(num, op, bigRm, smallRm, mode, silent) {
    const clean = C.normalize4D(num);
    if (!clean) return false;
    const betMode = mode === 'straight' ? 'straight' : 'ibox';
    const exists = appState.savedPicks.some((p) => p.num === clean && p.op === op && (p.mode || 'ibox') === betMode);
    if (exists) {
      if (!silent) showToast(`${clean} (${betMode.toUpperCase()}) is already in your slip.`);
      return false;
    }
    appState.savedPicks.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      num: clean,
      op: op || 'all',
      mode: betMode,
      bigRm: bigRm != null ? bigRm : 1,
      smallRm: smallRm != null ? smallRm : 1,
      addedAt: new Date().toISOString()
    });
    DS.savePicks(appState.savedPicks);
    updateSavedBadge();
    if (!silent) showToast(I18N.tPair(`已加入号码单：${clean} (${betMode === 'ibox' ? 'iBox全保' : '正字'})`, `Saved ${clean} (${betMode.toUpperCase()}) to My Picks!`));
    if (appState.activeTab === 'slip') renderSavedSlipView(false);
    return true;
  }

  function checkPickMultiDraws(pick) {
    const opsToCheck = pick.op === 'all' ? C.BIG_THREE_IDS : [pick.op];
    const latestMatches = [];
    const recent10Matches = [];

    for (const opId of opsToCheck) {
      const draws = DS.state.datasets[opId];
      if (!draws || !draws.length) continue;
      const opShort = C.OPERATORS[opId] ? C.OPERATORS[opId].shortName : opId;

      const latest = draws[draws.length - 1];
      for (const h of E.evaluatePickWinsOnDraw(pick, latest, opShort)) {
        latestMatches.push(h);
      }

      const start = Math.max(0, draws.length - 10);
      for (let idx = draws.length - 2; idx >= start; idx--) {
        for (const h of E.evaluatePickWinsOnDraw(pick, draws[idx], opShort)) {
          recent10Matches.push(h);
        }
      }
    }
    return { latestMatches, recent10Matches };
  }

  function renderBudgetMeter(totalCost) {
    const box = $('budgetMeterBox');
    if (!box) return;
    const cap = Math.max(1, appState.budgetCapRm || 10);
    const pct = Math.min(100, (totalCost / cap) * 100);
    const over = totalCost > cap;
    const color = over ? 'var(--crimson)' : (pct >= 80 ? 'var(--gold)' : 'var(--emerald)');
    const msg = over
      ? I18N.tPair(
          `⚠️ 当前每期花费 RM ${totalCost} 已超出你设定的 RM ${cap} 娱乐预算上限（超出 RM ${totalCost - cap}），建议删减号码理性娱乐！`,
          `⚠️ Slip cost RM ${totalCost} exceeds your RM ${cap} per-draw budget cap by RM ${totalCost - cap} — consider trimming picks.`
        )
      : I18N.tPair(
          `🟢 当前每期花费 RM ${totalCost} / 预算上限 RM ${cap}（理性娱乐范围内）`,
          `🟢 Slip cost RM ${totalCost} / RM ${cap} cap (Within responsible budget)`
        );

    box.innerHTML = `
      <div style="font-size:0.78rem;color:${color};font-weight:700">${C.escapeHtml(msg)}</div>
      <div class="budget-bar-track">
        <div class="budget-bar-fill" style="width:${pct.toFixed(1)}%;background:${color}"></div>
      </div>
    `;
  }

  function renderSavedSlipView(showCheckResult) {
    const listEl = $('savedPicksList');
    if (!appState.savedPicks.length) {
      renderBudgetMeter(0);
      listEl.innerHTML = `<p class="muted">${I18N.tPair('还没有保存任何心水号码。在选号室点「+ 收单」或在上方手动输入添加即可。', 'No saved numbers yet. Click + Slip on any prediction or add a number above.')}</p>`;
      $('slipSummaryBox').innerHTML = '';
      return;
    }

    let totalCost = 0;
    let totalLatestWon = 0;
    let totalRecent10Won = 0;

    listEl.innerHTML = appState.savedPicks.map((p) => {
      const mode = p.mode === 'straight' ? 'straight' : 'ibox';
      const opMult = p.op === 'all' ? 3 : 1;
      const ticketCost = ((p.bigRm || 0) + (p.smallRm || 0)) * opMult;
      totalCost += ticketCost;

      const { latestMatches, recent10Matches } = checkPickMultiDraws(p);
      const hitLatestRm = latestMatches.reduce((a, m) => a + m.won, 0);
      const hitRecentRm = recent10Matches.reduce((a, m) => a + m.won, 0);
      totalLatestWon += hitLatestRm;
      totalRecent10Won += hitRecentRm;

      const opLabel = p.op === 'all' ? '三家 Big 3' : (C.OPERATORS[p.op] ? C.OPERATORS[p.op].shortName : p.op);
      const perm = E.getPermInfo(p.num);
      const modeBadge = mode === 'ibox' ? `iBox ${perm.perms}保` : '正字 Straight';

      return `<div class="slip-item ${latestMatches.length ? 'hit-winner' : ''}">
        <div class="row-gap">
          <button type="button" class="num-link" data-slip-inspect="${p.num}" style="font-size:1.1rem">${p.num}</button>
          <div>
            <div class="row-gap" style="font-size:0.82rem;font-weight:700">
              <span>${C.escapeHtml(opLabel)} &bull; RM${p.bigRm} 大 / RM${p.smallRm} 小</span>
              <button type="button" class="mode-toggle-pill" data-slip-toggle-mode="${p.id}" title="Click to switch between iBox and Straight">${modeBadge} &#8644;</button>
            </div>
            <div class="muted" style="font-size:0.74rem">每期本金 Cost: RM ${ticketCost}</div>
            ${latestMatches.length
              ? `<div style="color:var(--emerald);font-size:0.78rem;font-weight:700">🎉 最新一期命中 LATEST WIN: ${latestMatches.map((m) => `${m.opName} ${m.drawnNum} [${m.matchType === 'exact' ? '正字' : 'iBox'}] ${C.TIER_LABELS[m.tier]} (RM ${m.won.toLocaleString()})`).join(' • ')}</div>`
              : (showCheckResult ? '<div class="muted" style="font-size:0.74rem">最新一期未中 / No match in latest draw</div>' : '')}
            ${recent10Matches.length
              ? `<div style="color:var(--gold);font-size:0.75rem">✨ 前 9 期曾中: ${recent10Matches.slice(0, 3).map((m) => `${m.date} ${m.opName} ${m.drawnNum} ${C.TIER_LABELS[m.tier]} (RM ${m.won.toLocaleString()})`).join(' • ')}</div>`
              : ''}
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" data-slip-del="${p.id}" aria-label="Remove ${p.num}">删除</button>
      </div>`;
    }).join('');

    renderBudgetMeter(totalCost);

    listEl.querySelectorAll('[data-slip-inspect]').forEach((b) => {
      b.addEventListener('click', () => openNumberModal(b.getAttribute('data-slip-inspect')));
    });
    listEl.querySelectorAll('[data-slip-toggle-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-slip-toggle-mode');
        const target = appState.savedPicks.find((x) => x.id === id);
        if (target) {
          target.mode = target.mode === 'straight' ? 'ibox' : 'straight';
          DS.savePicks(appState.savedPicks);
          renderSavedSlipView(true);
        }
      });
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
        <strong>每期总花费 Total Per-Draw Cost:</strong> RM ${totalCost.toLocaleString()}
        &nbsp;&bull;&nbsp; <strong>数学期望回收 (~64.5%):</strong> RM ${(totalCost * 0.645).toFixed(2)}
        ${totalLatestWon > 0 ? `<br><strong style="color:var(--emerald)">🎉 最新一期总奖金 Latest Draw Wins: RM ${totalLatestWon.toLocaleString()}</strong>` : ''}
        ${totalRecent10Won > 0 ? ` &nbsp;&bull;&nbsp; <strong style="color:var(--gold)">前 9 期累计命中奖金: RM ${totalRecent10Won.toLocaleString()}</strong>` : ''}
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
      { key: 'p1', label: '头奖 1st Prize' },
      { key: 'p2', label: '二奖 2nd Prize' },
      { key: 'p3', label: '三奖 3rd Prize' },
      { key: 'sp', label: '特别奖 Special (x10)' },
      { key: 'co', label: '安慰奖 Consolation (x10)' }
    ];

    const evBig = bigRm * costMult * 0.64;
    const evSmall = smallRm * costMult * 0.65;
    const totalEv = evBig + evSmall;
    const houseEdgePct = totalCost > 0 ? ((1 - totalEv / totalCost) * 100).toFixed(1) : '35.5';
    const hitPct = mode === 'iperm'
      ? E.exactIboxHitPct(perm.perms, 1).toFixed(2)
      : (mode === 'roll' ? E.exactIboxHitPct(10, 1).toFixed(2) : '0.23');

    $('payoutCalcOutput').innerHTML = `
      <div class="strategy-desc">
        <strong>单台票价 Ticket Cost:</strong> RM ${totalCost.toLocaleString()}
        ${mode === 'iperm' ? ` &bull; 覆盖 <span class="mono">${num}</span> 的全部 <strong>${perm.perms} 种排列 (${perm.perms}保)</strong>` : ''}
        ${mode === 'roll' ? ' &bull; 覆盖 10 组滚字号码 (0–9)' : ''}
        &bull; <strong>单台中任意大万概率: ${hitPct}%</strong>
        <br><strong>长期数学期望回报 Expected Value:</strong> RM ${totalEv.toFixed(2)} (庄家抽水 House Edge: <strong>${houseEdgePct}%</strong>)
      </div>
      <table class="data-table">
        <thead>
          <tr><th>奖项 Tier</th><th>大万 Big</th><th>小万 Small</th><th>合计奖金 Combined</th></tr>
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

  function initResourcesControls() {
    $('btnSyncAll').addEventListener('click', () => triggerFullSync(true));
    $('btnSyncApiHub').addEventListener('click', () => triggerApiSyncOnly());
    $('btnSyncGithubHub').addEventListener('click', () => triggerGithubSyncOnly());

    $('btnImportCsv').addEventListener('click', () => {
      const fileInput = $('csvFileInput');
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        showToast(I18N.tPair('请先选择一个 .csv 或 .txt 文件。', 'Choose a .csv or .txt file first.'));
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
    runPredictions(false);
    if (appState.activeTab === 'live') renderLiveResultsView();
    if (appState.activeTab === 'resources') renderResourcesView();
    if (res.ok) {
      showToast(I18N.tPair(`最新开彩 API 同步成功！已更新 ${res.updatedOperators.length} 家开彩公司。`, `Live API synced! ${res.updatedOperators.length} operators updated.`));
    } else {
      showToast(I18N.tPair('实时 API 暂时离线，当前使用本地缓存数据库。', 'Live API unavailable offline — using cached archive.'));
    }
  }

  async function triggerGithubSyncOnly() {
    $('btnSyncAll').disabled = true;
    const res = await DS.syncGitHubCsvs(setSyncLog);
    $('btnSyncAll').disabled = false;
    appState.analyticsCache.clear();
    updateHeaderKpis();
    renderPredictorOperatorPills();
    runPredictions(false);
    renderLiveResultsView();
    if (appState.activeTab === 'analytics') renderAnalyticsView();
    if (appState.activeTab === 'resources') renderResourcesView();
    if (res.ok) {
      showToast(I18N.tPair(`40 年历史库同步完成并已永久存入本地 IndexedDB (+${res.added} 期)！`, `40-year GitHub archive synced & cached in IndexedDB (+${res.added} draws)!`));
    } else {
      showToast(`GitHub sync unavailable (${res.error}).`);
    }
  }

  async function triggerFullSync(userInitiated) {
    $('btnSyncAll').disabled = true;
    $('btnSyncAll').textContent = I18N.tPair('同步中...', 'Syncing...');

    const needFullArchive = DS.getTotalStatsSummary().totalDraws < 1000;
    const tasks = [DS.syncLiveApi(setSyncLog)];
    if (userInitiated || needFullArchive) {
      tasks.push(DS.syncGitHubCsvs(setSyncLog));
    }
    const [apiRes, ghRes = { ok: false, added: 0 }] = await Promise.all(tasks);

    $('btnSyncAll').disabled = false;
    $('btnSyncAll').textContent = I18N.t('btnSyncAll', 'Sync Live Data');
    appState.analyticsCache.clear();
    updateHeaderKpis();
    renderPredictorOperatorPills();
    updateClockAndCountdown();
    runPredictions(false);
    if (appState.activeTab === 'live') renderLiveResultsView();
    if (appState.activeTab === 'analytics') renderAnalyticsView();
    if (appState.activeTab === 'resources') renderResourcesView();
    if (appState.activeTab === 'slip') renderSavedSlipView(false);

    if (userInitiated || ghRes.added > 0) {
      if (apiRes.ok || ghRes.ok) {
        showToast(I18N.tPair(
          `同步完成！历史库共 ${DS.getTotalStatsSummary().totalDraws.toLocaleString()} 期已离线缓存。`,
          `Sync complete! ${DS.getTotalStatsSummary().totalDraws.toLocaleString()} draws cached locally.`
        ));
      } else {
        showToast(I18N.tPair('当前离线：正在使用本地缓存历史数据。', 'Offline mode: showing cached archive.'));
      }
    }
  }

  function initDialog() {
    const dlg = $('appDialog');
    $('btnCloseDialog').addEventListener('click', () => dlg.close());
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

  async function boot() {
    initTheme();
    initDialog();
    initTabs();

    DS.initOffline();

    initPredictorControls();
    initLiveResultsControls();
    initAnalyticsControls();
    initLookupControls();
    initSlipAndCalculator();
    initResourcesControls();
    initLanguageControls();

    updateHeaderKpis();
    updateClockAndCountdown();
    setInterval(updateClockAndCountdown, 1000);

    const restoredCount = await DS.hydrateFromIdb();
    if (restoredCount > 0) {
      appState.analyticsCache.clear();
      setSyncLog(`Restored ${restoredCount.toLocaleString()} historical draws from local IndexedDB offline cache.`);
      updateHeaderKpis();
      renderPredictorOperatorPills();
    }

    runPredictions(false);
    renderLiveResultsView();
    renderResourcesView();

    if (DS.getTotalStatsSummary().totalDraws < 1000 && navigator.onLine !== false) {
      triggerFullSync(false);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
