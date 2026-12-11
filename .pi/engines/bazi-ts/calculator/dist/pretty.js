'use strict';
// 彩色终端命盘渲染（dist 侧实现，与 pretty.ts 对应）
// 颜色约定：木=绿 火=红 土=黄 金=白 水=青；日主加粗下划线；当前大运高亮。

const { Solar } = require('lunar-typescript');

const ESC = '\x1b[';
const RESET = `${ESC}0m`;
const BOLD = `${ESC}1m`;
const DIM = `${ESC}2m`;
const UNDERLINE = `${ESC}4m`;
const WUXING_COLOR = {
  木: `${ESC}32m`,
  火: `${ESC}31m`,
  土: `${ESC}33m`,
  金: `${ESC}37m`,
  水: `${ESC}36m`,
};
const GAN_WUXING = {
  甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土',
  己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水',
};
const ZHI_WUXING = {
  子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火',
  午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水',
};
const GAN_YINYANG = {
  甲: '阳', 乙: '阴', 丙: '阳', 丁: '阴', 戊: '阳',
  己: '阴', 庚: '阳', 辛: '阴', 壬: '阳', 癸: '阴',
};
const ZHI_YINYANG = {
  子: '阳', 丑: '阴', 寅: '阳', 卯: '阴', 辰: '阳', 巳: '阴',
  午: '阳', 未: '阴', 申: '阳', 酉: '阴', 戌: '阳', 亥: '阴',
};
const TITLE_COLOR = `${ESC}1;35m`;
const LABEL_COLOR = `${ESC}2;37m`;
const SECTION_COLOR = `${ESC}1;36m`;

function displayWidth(text) {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) || 0;
    const wide = code >= 0x1100 && (
      code <= 0x115f
      || code === 0x2329 || code === 0x232a
      || (code >= 0x2e80 && code <= 0xa4cf)
      || (code >= 0xac00 && code <= 0xd7a3)
      || (code >= 0xf900 && code <= 0xfaff)
      || (code >= 0xfe30 && code <= 0xfe6f)
      || (code >= 0xff00 && code <= 0xff60)
      || (code >= 0xffe0 && code <= 0xffe6)
    );
    width += wide ? 2 : 1;
  }
  return width;
}

function padEnd(text, width) {
  return text + ' '.repeat(Math.max(0, width - displayWidth(text)));
}

function paint(text, color, colorize) {
  if (!colorize || color === undefined || text === '') return text;
  return `${color}${text}${RESET}`;
}

function stripAnsi(text) {
  return text.replace(/\x1b\[[0-9;]*m/g, '');
}

function joinColored(cells, cellWidth) {
  return cells.map((cell) => cell + ' '.repeat(Math.max(0, cellWidth - displayWidth(stripAnsi(cell))))).join('');
}

function pillarText(pillar) {
  return pillar === undefined ? '—' : `${pillar.gan}${pillar.zhi}`;
}

function wuxingOf(pillar) {
  if (pillar === undefined) return '';
  return `${GAN_WUXING[pillar.gan] || '?'}${ZHI_WUXING[pillar.zhi] || '?'}`;
}

function zuText(zu) {
  if (zu === null || typeof zu !== 'object') return '';
  const parts = [zu.type || '', (zu.gans || zu.zhi || []).join('')];
  return parts.filter(Boolean).join(' ');
}

function renderPretty(chart, options) {
  const opts = options || {};
  const colorize = opts.color !== false;
  const bazi = chart.bazi || {};
  const ziwei = chart.ziwei || {};
  const input = chart.input || {};
  const info = bazi.birthInfo || {};
  const genderCn = (input.gender || info.gender) === 'female' ? '女' : '男';
  const siZhu = bazi.siZhu || {};
  const lines = [];
  const rule = '━'.repeat(46);

  const calendarLabel = input.original && input.original.calendar === 'lunar'
    ? `农历${input.original.leapMonth ? '闰' : ''}${input.original.month}月${input.original.day}日`
    : '公历';
  const clockText = (input.solarTime && input.solarTime.clockText)
    || `${info.year}-${String(info.month).padStart(2, '0')}-${String(info.day).padStart(2, '0')} ${String(info.hour).padStart(2, '0')}:${String(info.minute).padStart(2, '0')}`;
  const correctedText = (input.solarTime && input.solarTime.correctedText) || clockText;

  lines.push(paint(rule, TITLE_COLOR, colorize));
  lines.push(paint(' 八字命盘', TITLE_COLOR, colorize) + `  ${genderCn}`);

  const extraNotes = [];
  if (input.original && input.original.calendar === 'lunar') {
    extraNotes.push(`原输入 ${calendarLabel} ${String(input.original.hour).padStart(2, '0')}:${String(input.original.minute).padStart(2, '0')}`);
  }
  extraNotes.push(`排盘用 公历 ${correctedText}`);
  if (input.solarTime && input.solarTime.applied) {
    const offset = input.solarTime.offsetMinutes;
    extraNotes.push(
      `真太阳时 ${offset >= 0 ? '+' : ''}${offset} 分`
      + (input.place ? ` · ${input.place.place} ${Number(input.place.longitude).toFixed(2)}°E` : ''),
    );
  }
  lines.push(' ' + paint(extraNotes.join('    '), DIM, colorize));
  const headPlace = input.place;
  const coordsText = headPlace
    ? `坐标 ${Number(headPlace.latitude || 0).toFixed(2)}N ${Number(headPlace.longitude || 0).toFixed(2)}E`
    : '坐标 未提供';
  const calendarText = input.original && input.original.calendar === 'lunar' ? '历法 农历→公历' : '历法 公历';
  const colorText = colorize ? '显示 彩色' : '显示 纯文本';
  lines.push(' ' + paint([coordsText, calendarText, colorText].join(' · '), DIM, colorize));

  const lunar = ziwei.lunarDate;
  if (lunar !== undefined) {
    let lunarHour = '';
    try {
      lunarHour = Solar.fromYmdHms(
        info.year || 2000, info.month || 1, info.day || 1, info.hour || 0, info.minute || 0, 0,
      ).getLunar().getTimeZhi();
    } catch {
      lunarHour = '';
    }
    lines.push(' ' + paint(`农历 ${lunar.monthCn || ''}月${lunar.dayCn || ''}${lunarHour}时（${lunar.year}年）`, DIM, colorize));
  }
  lines.push(paint(rule, TITLE_COLOR, colorize));

  const pillars = [
    { key: 'year', label: '年柱' },
    { key: 'month', label: '月柱' },
    { key: 'day', label: '日柱' },
    { key: 'hour', label: '时柱' },
  ];
  const CN_KEY = { year: '年', month: '月', day: '日', hour: '时' };
  const cellWidth = 13;
  const labelWidth = 8;
  lines.push(padEnd('', labelWidth) + paint(pillars.map(p => padEnd(p.label, cellWidth)).join(''), LABEL_COLOR, colorize));

  const row = (label, cells) => {
    lines.push(paint(padEnd(label, labelWidth), LABEL_COLOR, colorize) + cells.map(cell => padEnd(cell, cellWidth)).join(''));
  };

  row('十神', pillars.map(p => String((bazi.shiShen && bazi.shiShen[p.key]) || '')));

  const ganCells = pillars.map((p) => {
    const gan = (siZhu[p.key] && siZhu[p.key].gan) || '';
    const label = GAN_WUXING[gan] ? `(${GAN_WUXING[gan]}${GAN_YINYANG[gan] || ''})` : '';
    const text = gan + label + (p.key === 'day' ? '日主' : '');
    const color = p.key === 'day'
      ? `${BOLD}${UNDERLINE}${WUXING_COLOR[GAN_WUXING[gan]] || ''}`
      : WUXING_COLOR[GAN_WUXING[gan]];
    return paint(text, color, colorize);
  });
  lines.push(paint(padEnd('天干', labelWidth), LABEL_COLOR, colorize) + joinColored(ganCells, cellWidth));

  const zhiCells = pillars.map((p) => {
    const zhi = (siZhu[p.key] && siZhu[p.key].zhi) || '';
    const label = ZHI_WUXING[zhi] ? `(${ZHI_WUXING[zhi]}${ZHI_YINYANG[zhi] || ''})` : '';
    return paint(zhi + label, WUXING_COLOR[ZHI_WUXING[zhi]], colorize);
  });
  lines.push(paint(padEnd('地支', labelWidth), LABEL_COLOR, colorize) + joinColored(zhiCells, cellWidth));


  row('纳音', pillars.map(p => String((bazi.naYin && bazi.naYin[p.key]) || '')));
  row('星运', pillars.map(p => String((bazi.zhangSheng && bazi.zhangSheng[p.key]) || '')));
  row('自坐', pillars.map(p => String(((bazi.enrichment && bazi.enrichment['自坐']) || {})[CN_KEY[p.key]] || '')));
  row('五行', pillars.map(p => wuxingOf(siZhu[p.key])));

  // 藏干 + 十神（比表格一行更宽，单独成块）
  const CN_LABEL = { year: '年', month: '月', day: '日', hour: '时' };
  let hiddenLines = [];
  (pillars || []).forEach((p, index) => {
    const items = ((bazi.cangGan && bazi.cangGan[p.key]) || []).map(c => `${c.gan}(${c.shiShen})`).join(' ');
    if (items === '') return;
    const prefix = index === 0 ? ' 藏干  ' : '       ';
    hiddenLines.push(`${prefix}${CN_LABEL[p.key] || p.key}  ${items}`);
  });
  if (hiddenLines.length > 0) {
    lines.push(...hiddenLines.map(l => paint(l, DIM, colorize)));
  }

  const enrichment = bazi.enrichment || {};
  const geju = enrichment['格局'];
  const wangshuai = enrichment['旺衰'];
  if (geju !== undefined || wangshuai !== undefined) {
    const parts = [];
    if (geju !== undefined) parts.push(`格局 ${geju.primary || '?'}${geju.confidence ? `(${geju.confidence}置信)` : ''}`);
    if (wangshuai !== undefined) parts.push(`旺衰 ${wangshuai.verdict || '?'}`);
    const tiaohou = enrichment['调候用神'];
    if (Array.isArray(tiaohou) && tiaohou.length > 0) parts.push(`调候 ${tiaohou.join('')}`);
    lines.push(' ' + paint(parts.join('   '), '', colorize));
  }

  const ganRel = Array.isArray(enrichment['天干关系']) ? enrichment['天干关系'].map(zuText) : [];
  const zhiRel = Array.isArray(enrichment['地支关系']) ? enrichment['地支关系'].map(zuText) : [];
  const relations = ganRel.concat(zhiRel).filter(Boolean);
  if (relations.length > 0) {
    lines.push(' ' + paint('关系 ', LABEL_COLOR, colorize) + relations.join(' · '));
  }

  const dayun = Array.isArray(bazi.dayun) ? bazi.dayun : [];
  if (dayun.length > 0) {
    const currentYear = new Date().getFullYear();
    lines.push('');
    lines.push(paint(`大运（起运 ${bazi.dayunStart === undefined ? '?' : bazi.dayunStart} 岁${bazi.qiYunDate ? ` · ${bazi.qiYunDate}` : ''}）`, SECTION_COLOR, colorize));
    for (const step of dayun.slice(0, 10)) {
      const ganZhi = pillarText(step.ganZhi);
      const isCurrent = typeof step.startYear === 'number'
        && typeof step.endYear === 'number'
        && currentYear >= step.startYear
        && currentYear <= step.endYear;
      const marker = isCurrent ? '▶' : ' ';
      const line = `${marker} ${String(step.startAge === undefined ? '?' : step.startAge).padStart(2)}-${String(step.endAge === undefined ? '?' : step.endAge).padStart(2)}岁  `
        + `${padEnd(ganZhi, 6)}${padEnd(`${step.ganShiShen || ''}/${step.zhiShiShen || ''}`, 10)}`
        + `${step.startYear === undefined ? '?' : step.startYear}-${step.endYear === undefined ? '?' : step.endYear}`;
      lines.push(isCurrent ? paint(line, `${ESC}1;33m`, colorize) : line);
    }
    const sys = chart.system;
    if (sys && sys.currentLiuNian) {
      const ln = sys.currentLiuNian;
      lines.push(
        ` ${paint('当前流年', LABEL_COLOR, colorize)} ${ln.year} ${ln.ganZhi.gan}${ln.ganZhi.zhi}`
        + `  ${ln.ganShiShen}/${(ln.zhiShiShen || []).join('')}  虚岁 ${ln.age}`,
      );
    }
  }

  const gongs = Array.isArray(ziwei.gongs) ? ziwei.gongs : [];
  if (gongs.length > 0) {
    lines.push('');
    const ming = gongs[ziwei.mingGongIndex === undefined ? 0 : ziwei.mingGongIndex];
    const shen = gongs[ziwei.shenGongIndex === undefined ? 0 : ziwei.shenGongIndex];
    lines.push(
      paint(
        `紫微斗数  ${ziwei.yinYang || ''} · ${(ziwei.wuXingJu && ziwei.wuXingJu.name) || ''}`
        + ` · 命宫 ${(ming && ming.dizhi) || '?'} · 身宫 ${(shen && shen.dizhi) || '?'}`,
        SECTION_COLOR,
        colorize,
      ),
    );
    for (const gong of gongs) {
      const stars = (gong.mainStars || []).concat(gong.auxStars || []).join(' ');
      const sihua = Array.isArray(gong.sihua) && gong.sihua.length > 0 ? ' ' + gong.sihua.map(s => s.star + s.hua).join('/') : '';
      const daxian = gong.daXian !== undefined
        ? ` 大限 ${gong.daXian.startAge}-${gong.daXian.endAge}${gong.daXian.isCurrent ? '(当前)' : ''}`
        : '';
      lines.push(` ${padEnd(`${gong.gong}(${gong.dizhi})`, 12)}${padEnd(stars, 22)}${paint(sihua + daxian, DIM, colorize)}`);
    }
  }

  return lines.join('\n');
}

function shouldColorize(mode) {
  if (mode === 'always') return true;
  if (mode === 'never') return false;
  return process.stdout.isTTY === true;
}

module.exports = { renderPretty, shouldColorize };
