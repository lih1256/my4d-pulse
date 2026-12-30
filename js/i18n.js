'use strict';

window.MY4D = window.MY4D || {};

window.MY4D.I18N = (function () {
  const STORAGE_KEY = 'my4d_lang_v1';

  // Bilingual UI dictionary: 'both' (CN + EN), 'zh' (简体中文), 'en' (English)
  const TEXT = {
    'tab-predictor': { zh: 'AI 统计选号室', en: 'Predictor Lab' },
    'tab-live': { zh: '最新开彩成绩', en: 'Live Results' },
    'tab-analytics': { zh: '40年深度统计', en: 'Deep Analytics' },
    'tab-lookup': { zh: '查号码 & iBox全保', en: 'Number & iBox' },
    'tab-slip': { zh: '我的号码单 & 奖金', en: 'My Picks & RM' },
    'tab-resources': { zh: '同步免费数据', en: 'Data Sync' },
    'btnSyncAll': { zh: '同步最新开彩', en: 'Sync Live Data' },
    'honestyNote': {
      zh: '理性统计研究工具（仅限马来西亚 21 岁以上非穆斯林）：万能 (Magnum)、多多 (Sports Toto)、大马彩 (Da Ma Cai) 均使用透明物理摇珠机，每期开奖独立随机，任何算法都不能保证必中。请利用本工具科学回测历史规律、核算 iBox 全保概率与真实赔率，设定每期娱乐预算，理性娱乐。',
      en: 'Data-Driven Statistical Explorer (Malaysia 21+, Non-Muslims Only): Magnum 4D, Sports Toto, and Da Ma Cai use physical mechanical ball-draw machines — every draw is independent and random. No algorithm can guarantee winning numbers. Explore 40+ years of draw history, test strategies honestly, and stick to a responsible entertainment budget.'
    },
    'kpiDrawsLbl': { zh: '已载入历史期数', en: 'Historical Draws Loaded' },
    'kpiNumbersLbl': { zh: '已索引中奖号码', en: 'Winning Numbers Indexed' },
    'kpiLatestLbl': { zh: '最新记录日期', en: 'Latest Draw Recorded' },
    'kpiNextLbl': { zh: '下一期 7:00 PM 开彩', en: 'Next 7:00 PM MYT Draw' },
    'ctrlTitle': { zh: '选号引擎参数设置', en: 'Prediction Engine Controls' },
    'ctrlSub': { zh: '选择投注站、统计模型、包字过滤与车牌/生日灵感号', en: 'Configure operator, model, constraints & car-plate/dream seed' },
    'lblPresets': { zh: '一键快捷模式', en: 'Quick Presets (1-Click)' },
    'btnPresetMaxHit': { zh: '最高中奖率 (iBox 24保)', en: 'Max Hit % (iBox 24P)' },
    'btnPresetHot': { zh: '近期热号趋势 (EWMA)', en: 'EWMA Hot Trend' },
    'btnPresetSmartRand': { zh: '高分池随机幸运号', en: 'Smart High-Fit Random' },
    'btnAutoCalibrate': { zh: '自动回测校准权重', en: 'Auto-Calibrate (45 Draws)' },
    'lblTargetOp': { zh: '目标开彩公司', en: 'Target Operator' },
    'lblStrategy': { zh: '统计算法模型', en: 'Statistical Strategy' },
    'lblWindow': { zh: '历史统计范围', en: 'History Lookback' },
    'lblTier': { zh: '奖项权重侧重', en: 'Prize Focus' },
    'lblPattern': { zh: '号码形态 / 包字结构', en: 'Structure Filter' },
    'lblCount': { zh: '生成组数', en: 'Number of Picks' },
    'lblLockDigits': { zh: '锁定指定位置数字（选填，例如锁头尾）', en: 'Lock Specific Position Digits (Optional)' },
    'lblExcludeDigits': { zh: '排除不喜欢的数字（点击禁用）', en: 'Exclude Digits (Click to Ban)' },
    'lblSeed': { zh: '灵感号码转化（车牌、生日、生肖/梦境中英文）', en: 'Lucky Inspiration (Car Plate, Birthday, Zodiac/Dream CN/EN)' },
    'summaryTune': { zh: '手动微调 6 大公式权重 & 随机度', en: 'Tune 6-Engine Formula Weights & Shuffle' },
    'btnGeneratePreds': { zh: '生成推荐号码', en: 'Generate Predictions' },
    'btnBacktest': { zh: '历史回测验证', en: 'Backtest' },
    'btnResetFilters': { zh: '重置所有过滤条件', en: 'Reset Constraints' },
    'consensusTitle': { zh: '6 大引擎共同投票 Top 4 共识号', en: 'Top 4 Multi-Engine Consensus Picks' },
    'consensusSub': { zh: '同时在 6 种独立统计算法中排名前列的高共振号码', en: 'Numbers scoring highest across all 6 statistical engines simultaneously' },
    'btnScoreMyNum': { zh: '测算我的心水号', en: 'Score My 4D' },
    'btnExplainFormula': { zh: '算法原理说明', en: 'How Picks Work?' },
    'btnSaveAllPreds': { zh: '保存前 4 组到号码单', en: 'Save Top 4 to Slip' },
    'btnCopyAllPreds': { zh: '复制号码', en: 'Copy Numbers' },
    'drumSnapTitle': { zh: '当前 4 个摇珠桶冷热快照', en: 'Active 4-Drum Signal Snapshot' },
    'drumSnapSub': { zh: '所选时间段内千、百、十、个位出现率最高与最低数字', en: 'Top & coldest empirical digit per drum position in selected window' },
    'slipTitle': { zh: '我的心水号码单 & 自动对奖器', en: 'My Saved 4D Picks & Multi-Draw Prize Checker' },
    'slipSub': { zh: '支持正字 (Straight) 与全保 (iBox/iPerm) 自动对奖（最新一期 + 近10期）', en: 'Checks Straight & iBox/iPerm wins against Latest Draw & Last 10 Draws' },
    'budgetLabel': { zh: '每期理性娱乐预算上限 (RM)', en: 'Responsible Per-Draw Budget Cap (RM)' },
    'calcTitle': { zh: '马来西亚 4D 奖金与庄家优势计算器', en: 'Malaysia 4D RM Payout & House Edge Calculator' },
    'calcSub': { zh: '精准计算大万 (Big) / 小万 (Small) / 正字 / iBox全保 / 滚字 (Roll) 奖金', en: 'Exact fixed-odds payouts for Straight, iBox/iPerm & Roll bets' }
  };

  const STRATEGY_I18N = {
    ensemble: {
      nameZh: '六合一综合共识 (Ensemble)',
      descZh: '融合全部 6 大统计引擎（贝叶斯摇珠位频、EWMA 近期热度、遗漏回补、马尔可夫连号链、和值奇偶平衡、三家共振）。'
    },
    hot_momentum: {
      nameZh: 'EWMA 近期热号趋势',
      descZh: '侧重最近 45 期半衰期指数加权高频出现的热门数字与位置动量。'
    },
    overdue_gap: {
      nameZh: '最大遗漏冷号回补',
      descZh: '寻找长期未开出、当前遗漏期数远超历史中位数的回补候选号码。'
    },
    markov_chain: {
      nameZh: '马尔可夫连号 + 2D/3D 尾数链',
      descZh: '根据千→百→十→个位相邻数字转移概率，以及前二码、后二码、后三码 (1+3D) 密度评分。'
    },
    positional_freq: {
      nameZh: '贝叶斯 4 桶位置频率',
      descZh: '按第 1 桶至第 4 桶各自的历史数字出现概率进行经验贝叶斯平滑评分。'
    },
    balanced_harmonic: {
      nameZh: '黄金和值 (14-22) 与奇偶大小平衡',
      descZh: '锁定概率最高的 14–22 点数字总和区间，以及 2奇2偶、2大2小黄金对称结构。'
    },
    cross_operator: {
      nameZh: '万能/多多/大马彩 三家共振',
      descZh: '筛选在 Magnum、Sports Toto 与 Da Ma Cai 三大台同时高频出现的共振号码。'
    },
    custom: {
      nameZh: '自定义权重公式 (滑块调节)',
      descZh: '使用你下方滑块设定的自定义权重，实时对 0000–9999 全部一万组号码重新打分。'
    }
  };

  const DREAM_DICTIONARY = [
    { keys: ['snake', '蛇', '大蛇', '青蛇'], label: '蛇 / Snake', nums: ['2769', '5724', '0729'] },
    { keys: ['dragon', '龙', '金龙'], label: '龙 / Dragon', nums: ['5508', '8850', '1498'] },
    { keys: ['tiger', '虎', '老虎'], label: '虎 / Tiger', nums: ['3495', '1349', '7413'] },
    { keys: ['rabbit', '兔', '白兔'], label: '兔 / Rabbit', nums: ['1462', '0416', '2614'] },
    { keys: ['horse', '马', '赛马'], label: '马 / Horse', nums: ['5814', '2851', '8814'] },
    { keys: ['monkey', '猴', '猴子'], label: '猴 / Monkey', nums: ['6392', '0963', '3629'] },
    { keys: ['dog', '狗', '小狗', '旺'], label: '狗 / Dog', nums: ['1479', '4719', '9417'] },
    { keys: ['cat', '猫', '招财猫'], label: '猫 / Cat', nums: ['1846', '5418', '0486'] },
    { keys: ['fish', '鱼', '金鱼', '鲤鱼'], label: '鱼 / Fish', nums: ['3088', '8308', '1283'] },
    { keys: ['gold', 'money', 'wealth', 'huat', '金', '黄金', '发财', '财神', '钱'], label: '发财金 / Gold & Wealth', nums: ['8838', '1688', '2888'] },
    { keys: ['car', 'accident', 'plate', '车', '汽车', '买车'], label: '汽车 / Car', nums: ['4189', '8419', '1048'] },
    { keys: ['water', 'rain', 'flood', '水', '下雨', '发大水'], label: '水 / Water & Rain', nums: ['1069', '3610', '2690'] },
    { keys: ['fire', '火', '大火'], label: '火 / Fire', nums: ['0947', '4709', '2794'] },
    { keys: ['house', 'home', '屋', '买房', '新家'], label: '新屋 / House', nums: ['4808', '1480', '8240'] },
    { keys: ['baby', 'child', '宝宝', '小孩', '婴儿'], label: '宝宝 / Baby', nums: ['0512', '1205', '2510'] },
    { keys: ['ghost', 'ancestor', '拜神', '祖先', '大伯公', '观音'], label: '祈福灵感 / Blessing', nums: ['4901', '1388', '7049'] }
  ];

  let currentLang = 'both';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'both' || saved === 'zh' || saved === 'en') currentLang = saved;
  } catch (_) {}

  function getLang() {
    return currentLang;
  }

  function setLang(mode) {
    if (mode !== 'both' && mode !== 'zh' && mode !== 'en') return;
    currentLang = mode;
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch (_) {}
    document.documentElement.setAttribute('data-lang', mode);
  }

  function t(key, fallbackEn) {
    const item = TEXT[key];
    if (!item) return fallbackEn || key;
    if (currentLang === 'zh') return item.zh;
    if (currentLang === 'en') return item.en;
    return `${item.zh} / ${item.en}`;
  }

  function tPair(zh, en) {
    if (currentLang === 'zh') return zh;
    if (currentLang === 'en') return en;
    return `${zh} / ${en}`;
  }

  function getStrategyLabel(strat) {
    const zhMeta = STRATEGY_I18N[strat.id];
    if (!zhMeta) return strat.name;
    if (currentLang === 'zh') return zhMeta.nameZh;
    if (currentLang === 'en') return `${strat.name} (${strat.tag || 'Custom'})`;
    return `${zhMeta.nameZh} · ${strat.name}`;
  }

  function getStrategyDesc(stratId, defaultEn) {
    const zhMeta = STRATEGY_I18N[stratId];
    if (!zhMeta) return defaultEn;
    if (currentLang === 'zh') return zhMeta.descZh;
    if (currentLang === 'en') return defaultEn;
    return `${zhMeta.descZh} (${defaultEn})`;
  }

  function decodeLuckyInspiration(rawText) {
    const s = String(rawText || '').trim();
    if (!s) return [];
    const results = [];
    const seen = new Set();
    const push = (num, source) => {
      if (!/^\d{4}$/.test(num) || seen.has(num)) return;
      seen.add(num);
      results.push({ num, source });
    };

    const isoMatch = s.match(/\b(19\d{2}|20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/);
    if (isoMatch) {
      const yyyy = isoMatch[1];
      const mm = isoMatch[2].padStart(2, '0');
      const dd = isoMatch[3].padStart(2, '0');
      push(`${mm}${dd}`, `生日月日 ${mm}-${dd}`);
      push(`${dd}${mm}`, `日/月 ${dd}/${mm}`);
      push(yyyy, `年份 ${yyyy}`);
    }
    const dmyMatch = s.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](19\d{2}|20\d{2})\b/);
    if (dmyMatch) {
      const dd = dmyMatch[1].padStart(2, '0');
      const mm = dmyMatch[2].padStart(2, '0');
      const yyyy = dmyMatch[3];
      push(`${dd}${mm}`, `日期 ${dd}/${mm}`);
      push(`${mm}${dd}`, `月日 ${mm}-${dd}`);
      push(yyyy, `年份 ${yyyy}`);
    }

    const digitGroups = s.match(/\d{1,4}/g) || [];
    for (const grp of digitGroups) {
      if (grp.length === 4) {
        push(grp, `直取号码 ${grp}`);
      } else if (grp.length === 3) {
        push(`0${grp}`, `3位车牌补零 0${grp}`);
        push(`${grp}0`, `3位车牌尾零 ${grp}0`);
      } else if (grp.length === 2) {
        push(`00${grp}`, `2位车牌补零 00${grp}`);
        push(`${grp}${grp}`, `双叠号 ${grp}${grp}`);
      } else if (grp.length === 1) {
        push(`000${grp}`, `单号补零 000${grp}`);
        push(`${grp}${grp}${grp}${grp}`, `四豹子 ${grp}${grp}${grp}${grp}`);
      }
    }

    const lower = s.toLowerCase();
    for (const entry of DREAM_DICTIONARY) {
      if (entry.keys.some((k) => lower.includes(k))) {
        for (const n of entry.nums) {
          push(n, entry.label);
        }
      }
    }

    return results.slice(0, 6);
  }

  function applyStaticDomTranslations() {
    document.documentElement.setAttribute('data-lang', currentLang);
    const setTxt = (id, key) => {
      const el = document.getElementById(id);
      if (el && TEXT[key]) el.textContent = t(key);
    };

    ['tab-predictor', 'tab-live', 'tab-analytics', 'tab-lookup', 'tab-resources'].forEach((id) => setTxt(id, id));
    const tabSlip = document.getElementById('tab-slip');
    if (tabSlip) {
      const badge = document.getElementById('savedCountBadge');
      const countTxt = badge ? badge.textContent : '0';
      tabSlip.innerHTML = `${t('tab-slip')} <span class="tab-badge mono" id="savedCountBadge">${countTxt}</span>`;
    }

    setTxt('btnSyncAll', 'btnSyncAll');
    setTxt('honestyBannerText', 'honestyNote');
    setTxt('kpiDrawsLbl', 'kpiDrawsLbl');
    setTxt('kpiNumbersLbl', 'kpiNumbersLbl');
    setTxt('kpiLatestLbl', 'kpiLatestLbl');
    setTxt('kpiNextLbl', 'kpiNextLbl');
    setTxt('ctrlTitle', 'ctrlTitle');
    setTxt('ctrlSub', 'ctrlSub');
    setTxt('lblPresets', 'lblPresets');
    setTxt('btnPresetMaxHit', 'btnPresetMaxHit');
    setTxt('btnPresetHot', 'btnPresetHot');
    setTxt('btnPresetSmartRand', 'btnPresetSmartRand');
    setTxt('btnAutoCalibrate', 'btnAutoCalibrate');
    setTxt('lblTargetOp', 'lblTargetOp');
    setTxt('lblStrategy', 'lblStrategy');
    setTxt('lblWindow', 'lblWindow');
    setTxt('lblTier', 'lblTier');
    setTxt('lblPattern', 'lblPattern');
    setTxt('lblCount', 'lblCount');
    setTxt('lblLockDigits', 'lblLockDigits');
    setTxt('lblExcludeDigits', 'lblExcludeDigits');
    setTxt('lblSeed', 'lblSeed');
    setTxt('summaryTune', 'summaryTune');
    setTxt('btnGeneratePreds', 'btnGeneratePreds');
    setTxt('btnBacktest', 'btnBacktest');
    setTxt('btnResetFilters', 'btnResetFilters');
    setTxt('consensusTitle', 'consensusTitle');
    setTxt('consensusFormulaNote', 'consensusSub');
    setTxt('btnScoreMyNum', 'btnScoreMyNum');
    setTxt('btnExplainFormula', 'btnExplainFormula');
    setTxt('btnSaveAllPreds', 'btnSaveAllPreds');
    setTxt('btnCopyAllPreds', 'btnCopyAllPreds');
    setTxt('drumSnapTitle', 'drumSnapTitle');
    setTxt('drumSnapSub', 'drumSnapSub');
    setTxt('slipTitle', 'slipTitle');
    setTxt('slipSub', 'slipSub');
    setTxt('lblBudgetCap', 'budgetLabel');
    setTxt('calcTitle', 'calcTitle');
    setTxt('calcSub', 'calcSub');

    document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-lang-btn') === currentLang);
    });
  }

  return {
    getLang,
    setLang,
    t,
    tPair,
    getStrategyLabel,
    getStrategyDesc,
    decodeLuckyInspiration,
    applyStaticDomTranslations
  };
})();
