'use strict';

window.MY4D = window.MY4D || {};

window.MY4D.CHARTS = (function () {
  const { escapeHtml, PATTERN_LABELS } = window.MY4D.CONSTANTS;

  function renderPositionalHeatmap(container, analytics, accentColor) {
    if (!container || !analytics) return;
    const posNames = ['1st (Thousands)', '2nd (Hundreds)', '3rd (Tens)', '4th (Ones)'];

    let maxDev = 0.008;
    for (let p = 0; p < 4; p++) {
      for (let d = 0; d < 10; d++) {
        const dev = Math.abs(analytics.posProbs[p][d] - 0.10);
        if (dev > maxDev) maxDev = dev;
      }
    }

    let html = '<div class="heatmap-wrap"><table class="heatmap-table" aria-label="Positional digit frequency matrix"><thead><tr><th>Position</th>';
    for (let d = 0; d < 10; d++) {
      html += `<th>${d}</th>`;
    }
    html += '<th>Chi&sup2; p</th></tr></thead><tbody>';

    for (let p = 0; p < 4; p++) {
      const chi = analytics.posChiSquare[p];
      let maxD = 0, minD = 0;
      for (let d = 1; d < 10; d++) {
        if (analytics.posProbs[p][d] > analytics.posProbs[p][maxD]) maxD = d;
        if (analytics.posProbs[p][d] < analytics.posProbs[p][minD]) minD = d;
      }

      html += `<tr><th class="hm-row-label">${posNames[p]}</th>`;
      for (let d = 0; d < 10; d++) {
        const prob = analytics.posProbs[p][d];
        const raw = analytics.posRaw[p][d];
        const pct = (prob * 100).toFixed(2);
        const dev = prob - 0.10;
        const norm = Math.min(1, Math.abs(dev) / maxDev);
        const alpha = (0.08 + norm * 0.42).toFixed(2);
        const bg = dev >= 0
          ? `rgba(245, 184, 46, ${alpha})`
          : `rgba(56, 189, 248, ${alpha})`;
        const badge = d === maxD ? 'hm-hot' : (d === minD ? 'hm-cold' : '');

        html += `<td class="hm-cell ${badge}" style="background:${bg}" title="Pos ${p + 1}, Digit ${d}: ${raw.toLocaleString()} hits (${pct}% vs 10.00% expected)">
          <span class="hm-pct">${pct}%</span>
          <span class="hm-raw">${raw.toLocaleString()}</span>
        </td>`;
      }
      const pTxt = chi ? chi.pValue.toFixed(2) : '—';
      const fairBadge = chi && chi.pValue >= 0.05 ? 'fair' : 'skew';
      html += `<td class="hm-chi"><span class="chi-pill ${fairBadge}" title="Pearson Chi-Square = ${chi ? chi.chi2.toFixed(2) : 0}, df=9 (p >= 0.05 is statistically uniform)">p=${pTxt}</span></td></tr>`;
    }

    html += '</tbody></table></div>';
    html += `<div class="hm-legend">
      <span><i class="swatch hot"></i> Above 10% expected (Hotter)</span>
      <span><i class="swatch cold"></i> Below 10% expected (Colder)</span>
      <span class="hm-note">Gold outline = #1 digit per drum &bull; Chi&sup2; p &ge; 0.05 confirms fair mechanical randomness</span>
    </div>`;

    container.innerHTML = html;
  }

  function renderDigitSumChart(container, analytics, accentColor) {
    if (!container || !analytics) return;
    const dist = analytics.sumDist;
    const color = accentColor || '#f5b82e';
    let maxVal = 1;
    let total = 0;
    for (let s = 0; s <= 36; s++) {
      if (dist[s] > maxVal) maxVal = dist[s];
      total += dist[s];
    }

    const W = 680;
    const H = 220;
    const padL = 34;
    const padR = 14;
    const padT = 18;
    const padB = 34;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const barW = innerW / 37;

    let bars = '';
    let xLabels = '';
    for (let s = 0; s <= 36; s++) {
      const val = dist[s];
      const h = (val / maxVal) * innerH;
      const x = padL + s * barW + 1.5;
      const y = padT + (innerH - h);
      const isPeakZone = s >= 14 && s <= 22;
      const fill = isPeakZone ? color : 'var(--chart-muted)';
      const pct = total > 0 ? ((val / total) * 100).toFixed(2) : '0.00';

      bars += `<g class="svg-bar-group">
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(4, barW - 3).toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="3" fill="${fill}" opacity="${isPeakZone ? '0.92' : '0.62'}">
          <title>Digit Sum ${s}: ${val.toLocaleString()} numbers (${pct}%)</title>
        </rect>
      </g>`;

      if (s % 4 === 0 || s === 18) {
        xLabels += `<text x="${(x + (barW - 3) / 2).toFixed(1)}" y="${H - 12}" text-anchor="middle" class="svg-axis-label ${s === 18 ? 'svg-peak-label' : ''}">${s}</text>`;
      }
    }

    const zoneX = padL + 14 * barW;
    const zoneW = 9 * barW;

    const svg = `<svg viewBox="0 0 ${W} ${H}" class="analytics-svg" role="img" aria-label="Distribution of 4D digit sums from 0 to 36">
      <rect x="${zoneX.toFixed(1)}" y="${padT}" width="${zoneW.toFixed(1)}" height="${innerH}" fill="${color}" opacity="0.08" rx="4"></rect>
      <text x="${(zoneX + zoneW / 2).toFixed(1)}" y="${padT + 12}" text-anchor="middle" class="svg-zone-tag">Peak Zone (14–22)</text>
      <line x1="${padL}" y1="${padT + innerH}" x2="${W - padR}" y2="${padT + innerH}" stroke="var(--border-subtle)" stroke-width="1"></line>
      ${bars}
      ${xLabels}
    </svg>`;

    container.innerHTML = svg;
  }

  function renderPatternBreakdown(container, analytics) {
    if (!container || !analytics) return;
    const total = Math.max(1, analytics.totalNumbers);
    const theoretical = {
      all_diff: 50.4,
      one_pair: 43.2,
      two_pair: 2.7,
      triple: 3.6,
      quad: 0.1
    };

    const order = ['all_diff', 'one_pair', 'triple', 'two_pair', 'quad'];
    let html = '<div class="bar-list">';
    for (const key of order) {
      const count = analytics.patternCounts[key] || 0;
      const pct = (count / total) * 100;
      const theo = theoretical[key];
      const meta = PATTERN_LABELS[key];
      const barWidth = Math.min(100, (pct / 55) * 100);
      html += `<div class="bar-item">
        <div class="bar-head">
          <span class="bar-title"><strong>${escapeHtml(meta.short)}</strong> <small class="muted">${escapeHtml(meta.code)}</small></span>
          <span class="bar-val mono">${pct.toFixed(2)}% <small class="muted">(Theory ${theo}%)</small></span>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${barWidth.toFixed(1)}%"></div>
        </div>
      </div>`;
    }
    html += '</div>';

    const eoLabels = ['0E/4O', '1E/3O', '2E/2O', '3E/1O', '4E/0O'];
    html += '<div class="parity-strip"><span class="parity-heading">Even / Odd Split</span><div class="parity-pills">';
    for (let i = 0; i < 5; i++) {
      const pct = ((analytics.evenDist[i] / total) * 100).toFixed(1);
      html += `<div class="parity-pill ${i === 2 ? 'peak' : ''}">
        <span class="pp-label">${eoLabels[i]}</span>
        <strong class="mono">${pct}%</strong>
      </div>`;
    }
    html += '</div></div>';

    container.innerHTML = html;
  }

  function renderWeekdayBreakdown(container, analytics, onClickNum) {
    if (!container || !analytics) return;
    const days = [
      { key: 'Wed', label: 'Wednesday', kind: 'Regular' },
      { key: 'Sat', label: 'Saturday', kind: 'Regular' },
      { key: 'Sun', label: 'Sunday', kind: 'Regular' },
      { key: 'Tue', label: 'Tuesday', kind: 'Special Draw' }
    ];

    let html = '<div class="weekday-grid">';
    for (const d of days) {
      const info = analytics.weekdayTop[d.key];
      if (!info) continue;
      html += `<div class="weekday-card">
        <div class="wd-head">
          <div>
            <h4>${d.label}</h4>
            <span class="wd-kind">${d.kind}</span>
          </div>
          <span class="wd-count mono">${info.draws.toLocaleString()} draws</span>
        </div>
        <div class="wd-nums">
          ${info.top.slice(0, 6).map((item) => `
            <button type="button" class="mini-num-btn" data-inspect-num="${item.num}" title="Inspect ${item.num}">
              <span class="mono">${item.num}</span>
              <small>&times;${item.count}</small>
            </button>
          `).join('')}
        </div>
      </div>`;
    }
    html += '</div>';
    container.innerHTML = html;

    if (typeof onClickNum === 'function') {
      container.querySelectorAll('[data-inspect-num]').forEach((btn) => {
        btn.addEventListener('click', () => onClickNum(btn.getAttribute('data-inspect-num')));
      });
    }
  }

  return {
    renderPositionalHeatmap,
    renderDigitSumChart,
    renderPatternBreakdown,
    renderWeekdayBreakdown
  };
})();
