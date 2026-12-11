// 彩色终端命盘渲染 — 由 run-chart --pretty 或 pretty.js --input=chart.json 调用
//
// 颜色约定：木=绿 火=红 土=黄 金=白 水=青；日主加粗下划线；当前大运高亮。

import { Solar } from 'lunar-typescript';

const ESC = '\x1b[';
const RESET = `${ESC}0m`;
const BOLD = `${ESC}1m`;
const DIM = `${ESC}2m`;
const UNDERLINE = `${ESC}4m`;
const WUXING_COLOR: Record<string, string> = {
  木: `${ESC}32m`,
  火: `${ESC}31m`,
  土: `${ESC}33m`,
  金: `${ESC}37m`,
  水: `${ESC}36m`,
};
const GAN_WUXING: Record<string, string> = {
  甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土',
  己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水',
};
const ZHI_WUXING: Record<string, string> = {
  子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火',
  午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水',
};
const GAN_YINYANG: Record<string, string> = {
  甲: '阳', 乙: '阴', 丙: '阳', 丁: '阴', 戊: '阳',
  己: '阴', 庚: '阳', 辛: '阴', 壬: '阳', 癸: '阴',
};
const ZHI_YINYANG: Record<string, string> = {
  子: '阳', 丑: '阴', 寅: '阳', 卯: '阴', 辰: '阳', 巳: '阴',
  午: '阳', 未: '阴', 申: '阳', 酉: '阴', 戌: '阳', 亥: '阴',
};
const TITLE_COLOR = `${ESC}1;35m`;
const LABEL_COLOR = `${ESC}2;37m`;
const SECTION_COLOR = `${ESC}1;36m`;

/** 终端显示宽度：CJK 字符按 2 列计算 */
function displayWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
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

function padEnd(text: string, width: number): string {
  return text + ' '.repeat(Math.max(0, width - displayWidth(text)));
}

function paint(text: string, color: string | undefined, colorize: boolean): string {
  if (!colorize || color === undefined || text === '') return text;
  return `${color}${text}${RESET}`;
}

interface RenderOptions {
  color?: boolean;
}

interface Pillar {
  gan: string;
  zhi: string;
}

function pillarText(pillar: Pillar | undefined): string {
  return pillar === undefined ? '—' : `${pillar.gan}${pillar.zhi}`;
}

function wuxingOf(pillar: Pillar | undefined): string {
  if (pillar === undefined) return '';
  return `${GAN_WUXING[pillar.gan] ?? '?'}${ZHI_WUXING[pillar.zhi] ?? '?'}`;
}

function zuText(zu: unknown): string {
  if (zu === null || typeof zu !== 'object') return '';
  const record = zu as { type?: string; gans?: string[]; zhi?: string[]; detail?: string };
  const parts = [record.type ?? '', (record.gans ?? record.zhi ?? []).join('')];
  return parts.filter(Boolean).join(' ');
}

/** 渲染整张命盘（八字 + 大运 + 紫微摘要） */
export function renderPretty(chart: any, options: RenderOptions = {}): string {
  const colorize = options.color !== false;
  const bazi = chart.bazi ?? {};
  const ziwei = chart.ziwei ?? {};
  const input = chart.input ?? {};
  const info = bazi.birthInfo ?? {};
  const genderCn = (input.gender ?? info.gender) === 'female' ? '女' : '男';
  const siZhu = bazi.siZhu ?? {};
  const lines: string[] = [];
  const rule = '━'.repeat(46);

  // ── 抬头 ──
  const calendarLabel = input.original?.calendar === 'lunar'
    ? `农历${input.original.leapMonth ? '闰' : ''}${input.original.month}月${input.original.day}日`
    : '公历';
  const clockText = input.solarTime?.clockText
    ?? `${info.year}-${String(info.month).padStart(2, '0')}-${String(info.day).padStart(2, '0')} ${String(info.hour).padStart(2, '0')}:${String(info.minute).padStart(2, '0')}`;
  const correctedText = input.solarTime?.correctedText ?? clockText;
  lines.push(paint(rule, TITLE_COLOR, colorize));
  lines.push(paint(' 八字命盘', TITLE_COLOR, colorize) + paint(`  ${genderCn}`, undefined, colorize));

  const extraNotes: string[] = [];
  if (input.original !== undefined && input.original.calendar === 'lunar') {
    extraNotes.push(`原输入 ${calendarLabel} ${String(input.original.hour).padStart(2, '0')}:${String(input.original.minute).padStart(2, '0')}`);
  }
  extraNotes.push(`排盘用 公历 ${correctedText}`);
  if (input.solarTime?.applied) {
    const offset = input.solarTime.offsetMinutes;
    extraNotes.push(
      `真太阳时 ${offset >= 0 ? '+' : ''}${offset} 分`
      + (input.place ? ` · ${input.place.place} ${Number(input.place.longitude).toFixed(2)}°E` : ''),
    );
  }
  lines.push(' ' + paint(extraNotes.join('    '), DIM, colorize));
  const headPlace = input.place as { latitude?: number; longitude?: number } | undefined;
  const coordsText = headPlace !== undefined
    ? `坐标 ${Number(headPlace.latitude ?? 0).toFixed(2)}N ${Number(headPlace.longitude ?? 0).toFixed(2)}E`
    : '坐标 未提供';
  const calendarText = input.original?.calendar === 'lunar' ? '历法 农历→公历' : '历法 公历';
  const colorText = colorize ? '显示 彩色' : '显示 纯文本';
  lines.push(' ' + paint([coordsText, calendarText, colorText].join(' · '), DIM, colorize));

  const lunar = ziwei.lunarDate;
  if (lunar !== undefined) {
    const lunarHour = (() => {
      try {
        return Solar.fromYmdHms(
          info.year ?? 2000, info.month ?? 1, info.day ?? 1, info.hour ?? 0, info.minute ?? 0, 0,
        ).getLunar().getTimeZhi();
      } catch {
        return '';
      }
    })();
    lines.push(
      ' ' + paint(
        `农历 ${input.original?.calendar === 'lunar' ? '' : ''}${lunar.monthCn ?? ''}月${lunar.dayCn ?? ''}${lunarHour}时`
        + `（${lunar.year}年）`,
        DIM,
        colorize,
      ),
    );
  }
  lines.push(paint(rule, TITLE_COLOR, colorize));

  // ── 四柱 ──
  const pillars: Array<{ key: string; label: string }> = [
    { key: 'year', label: '年柱' },
    { key: 'month', label: '月柱' },
    { key: 'day', label: '日柱' },
    { key: 'hour', label: '时柱' },
  ];
  const CN_KEY = { year: '年', month: '月', day: '日', hour: '时' };
  const cellWidth = 13;
  const labelWidth = 8;
  const headerCells = pillars.map(p => padEnd(p.label, cellWidth)).join('');
  lines.push(padEnd('', labelWidth) + paint(headerCells, LABEL_COLOR, colorize));

  const row = (label: string, cells: string[]) => {
    lines.push(paint(padEnd(label, labelWidth), LABEL_COLOR, colorize) + cells.map(cell => padEnd(cell, cellWidth)).join(''));
  };

  row('十神', pillars.map(p => String(bazi.shiShen?.[p.key] ?? '')));

  const ganCells = pillars.map((p) => {
    const gan = siZhu[p.key]?.gan ?? '';
    const label = GAN_WUXING[gan] ? `(${GAN_WUXING[gan]}${GAN_YINYANG[gan] ?? ''})` : '';
    const text = gan + label + (p.key === 'day' ? '日主' : '');
    const color = p.key === 'day'
      ? `${BOLD}${UNDERLINE}${WUXING_COLOR[GAN_WUXING[gan]] ?? ''}`
      : WUXING_COLOR[GAN_WUXING[gan]];
    return paint(text, color, colorize);
  });
  lines.push(paint(padEnd('天干', labelWidth), LABEL_COLOR, colorize) + joinColored(ganCells, cellWidth));

  const zhiCells = pillars.map((p) => {
    const zhi = siZhu[p.key]?.zhi ?? '';
    const zlabel = ZHI_WUXING[zhi] ? `(${ZHI_WUXING[zhi]}${ZHI_YINYANG[zhi] ?? ''})` : '';
    return paint(zhi + zlabel, WUXING_COLOR[ZHI_WUXING[zhi]], colorize);
  });
  lines.push(paint(padEnd('地支', labelWidth), LABEL_COLOR, colorize) + joinColored(zhiCells, cellWidth));


  row('纳音', pillars.map(p => String(bazi.naYin?.[p.key] ?? '')));
  row('星运', pillars.map(p => String(bazi.zhangSheng?.[p.key] ?? '')));
  row('自坐', pillars.map(p => String(bazi.enrichment?.['自坐']?.[CN_KEY[p.key]] ?? '')));
  row('五行', pillars.map(p => wuxingOf(siZhu[p.key])));

  const CN_LABEL: Record<string, string> = { year: '年', month: '月', day: '日', hour: '时' };
  const hiddenLines: string[] = [];
  pillars.forEach((p, index) => {
    const items = (bazi.cangGan?.[p.key] ?? []).map((c: any) => `${c.gan}(${c.shiShen})`).join(' ');
    if (items === '') return;
    hiddenLines.push(`${index === 0 ? ' 藏干  ' : '       '}${CN_LABEL[p.key] ?? p.key}  ${items}`);
  });
  if (hiddenLines.length > 0) {
    lines.push(...hiddenLines.map(l => paint(l, DIM, colorize)));
  }

  const geju = bazi.enrichment?.['格局'];
  const wangshuai = bazi.enrichment?.['旺衰'];
  if (geju !== undefined || wangshuai !== undefined) {
    const parts: string[] = [];
    if (geju !== undefined) parts.push(`格局 ${geju.primary ?? '?'}${geju.confidence ? `(${geju.confidence}置信)` : ''}`);
    if (wangshuai !== undefined) parts.push(`旺衰 ${wangshuai.verdict ?? '?'}`);
    const tiaohou = bazi.enrichment?.['调候用神'];
    if (Array.isArray(tiaohou) && tiaohou.length > 0) parts.push(`调候 ${tiaohou.join('')}`);
    lines.push(' ' + paint(parts.join('   '), '', colorize));
  }

  const relations = [
    ...(Array.isArray(bazi.enrichment?.['天干关系']) ? bazi.enrichment['天干关系'].map(zuText) : []),
    ...(Array.isArray(bazi.enrichment?.['地支关系']) ? bazi.enrichment['地支关系'].map(zuText) : []),
  ].filter(Boolean);
  if (relations.length > 0) {
    lines.push(' ' + paint('关系 ', LABEL_COLOR, colorize) + relations.join(' · '));
  }

  // ── 大运 ──
  const dayun: any[] = Array.isArray(bazi.dayun) ? bazi.dayun : [];
  if (dayun.length > 0) {
    const currentYear = new Date().getFullYear();
    lines.push('');
    lines.push(paint(`大运（起运 ${bazi.dayunStart ?? '?'} 岁${bazi.qiYunDate ? ` · ${bazi.qiYunDate}` : ''}）`, SECTION_COLOR, colorize));
    for (const step of dayun.slice(0, 10)) {
      const ganZhi = pillarText(step.ganZhi);
      const isCurrent = typeof step.startYear === 'number'
        && typeof step.endYear === 'number'
        && currentYear >= step.startYear
        && currentYear <= step.endYear;
      const marker = isCurrent ? '▶' : ' ';
      const line = `${marker} ${String(step.startAge ?? '?').padStart(2)}-${String(step.endAge ?? '?').padStart(2)}岁  `
        + `${padEnd(ganZhi, 6)}${padEnd(`${step.ganShiShen ?? ''}/${step.zhiShiShen ?? ''}`, 10)}`
        + `${step.startYear ?? '?'}-${step.endYear ?? '?'}`;
      lines.push(isCurrent ? paint(line, `${ESC}1;33m`, colorize) : line);
    }
    const sys = chart.system;
    if (sys?.currentLiuNian !== undefined) {
      const ln = sys.currentLiuNian;
      lines.push(
        ` ${paint('当前流年', LABEL_COLOR, colorize)} ${ln.year} ${ln.ganZhi.gan}${ln.ganZhi.zhi}`
        + `  ${ln.ganShiShen}/${(ln.zhiShiShen ?? []).join('')}  虚岁 ${ln.age}`,
      );
    }
  }

  // ── 紫微摘要 ──
  const gongs: any[] = Array.isArray(ziwei.gongs) ? ziwei.gongs : [];
  if (gongs.length > 0) {
    lines.push('');
    const ming = gongs[ziwei.mingGongIndex ?? 0];
    const shen = gongs[ziwei.shenGongIndex ?? 0];
    lines.push(
      paint(
        `紫微斗数  ${ziwei.yinYang ?? ''} · ${ziwei.wuXingJu?.name ?? ''}`
        + ` · 命宫 ${ming?.dizhi ?? '?'} · 身宫 ${shen?.dizhi ?? '?'}`,
        SECTION_COLOR,
        colorize,
      ),
    );
    for (const gong of gongs) {
      const stars = [...(gong.mainStars ?? []), ...(gong.auxStars ?? [])].join(' ');
      const sihua = Array.isArray(gong.sihua) && gong.sihua.length > 0 ? ' ' + gong.sihua.map(s => s.star + s.hua).join('/') : '';
      const daxian = gong.daXian !== undefined
        ? ` 大限 ${gong.daXian.startAge}-${gong.daXian.endAge}${gong.daXian.isCurrent ? '(当前)' : ''}`
        : '';
      lines.push(
        ` ${padEnd(`${gong.gong}(${gong.dizhi})`, 12)}${padEnd(stars, 22)}${paint(sihua + daxian, DIM, colorize)}`,
      );
    }
  }

  return lines.join('\n');
}

function stripAnsi(text: string): string {
  return text.replace(/\x1b\[[0-9;]*m/g, '');
}

function joinColored(cells: string[], cellWidth: number): string {
  return cells.map(cell => cell + ' '.repeat(Math.max(0, cellWidth - displayWidth(stripAnsi(cell))))).join('');
}

/** 判断当前输出流是否该上色 */
export function shouldColorize(mode: string | undefined): boolean {
  if (mode === 'always') return true;
  if (mode === 'never') return false;
  return process.stdout.isTTY === true;
}
