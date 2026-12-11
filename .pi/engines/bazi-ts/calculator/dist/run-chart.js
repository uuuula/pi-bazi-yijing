'use strict';
// 排盘单一入口（dist 侧实现，与 run-chart.ts 对应）
// 输入生辰 → 完整 JSON 或彩色终端盘 (Yiqi createChart + enrichBazi)

const { createChart } = require('./yiqi-core/index');
const { getZhiCangGanFull, getShiShen } = require('./yiqi-core/bazi');
const { enrichBazi } = require('./bazi-enrich/enrich');
const { buildResolvedInput, parseGender } = require('./resolve-input');
const { renderPretty, shouldColorize } = require('./pretty');
const fs = require('fs');

function parseArgs() {
  const argv = process.argv.slice(2);
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const m = token.match(/^--([^=]+)(?:=(.*))?$/);
    if (!m) continue;
    if (m[2] !== undefined) {
      args[m[1]] = m[2];
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      args[m[1]] = argv[++i];
    } else {
      args[m[1]] = 'true';
    }
  }
  return args;
}

function flag(args, key) {
  const value = args[key];
  return value === 'true' || value === '1' || value === 'yes';
}

async function main() {
  const args = parseArgs();
  const required = ['year', 'month', 'day', 'hour', 'minute', 'gender'];
  const missing = required.filter(k => args[k] === undefined);
  if (missing.length > 0) {
    console.error(`Missing required arg: ${missing.map(k => `--${k}=...`).join(' ')}`);
    console.error('Usage: node dist/run-chart.js --year=2000 --month=8 --day=1 --hour=16 --minute=54 --gender=male');
    console.error('      可选 --isLunar=true --leapMonth=true --birthPlace=成都 --longitude=104.07 --pretty');
    process.exit(1);
  }

  const resolved = await buildResolvedInput({
    year: +args.year,
    month: +args.month,
    day: +args.day,
    hour: +args.hour,
    minute: +args.minute,
    gender: parseGender(args.gender),
    timeZone: args.timeZone ? +args.timeZone : 8,
    isLunar: flag(args, 'isLunar'),
    leapMonth: flag(args, 'leapMonth'),
    ...(args.birthPlace !== undefined ? { birthPlace: args.birthPlace } : {}),
    ...(args.longitude !== undefined ? { longitude: +args.longitude } : {}),
    ...(args.latitude !== undefined ? { latitude: +args.latitude } : {}),
    solarTime: args.solarTime === undefined ? true : flag(args, 'solarTime'),
  });

  const birthInfo = {
    year: resolved.solar.year,
    month: resolved.solar.month,
    day: resolved.solar.day,
    hour: resolved.solar.hour,
    minute: resolved.solar.minute,
    isLunar: false,
    gender: resolved.gender,
    timeZone: resolved.timeZone,
  };

  // Step 1: Yiqi 算法层 — 四柱+紫微+大运+流年
  const chart = createChart(birthInfo);

  // 输入校验记录：原始口述、农历换算、真太阳时校正全部留痕
  chart.input = resolved;

  // 附加地支藏干 (含十神)
  const dm = chart.bazi.dayMaster;
  const z = chart.bazi.siZhu;
  chart.bazi.cangGan = {
    year: getZhiCangGanFull(z.year.zhi, dm),
    month: getZhiCangGanFull(z.month.zhi, dm),
    day: getZhiCangGanFull(z.day.zhi, dm),
    hour: getZhiCangGanFull(z.hour.zhi, dm),
  };

  // 补 endAge 字段 (Yiqi 只给了 startAge/endYear)
  if (chart.bazi.dayun && Array.isArray(chart.bazi.dayun)) {
    for (const d of chart.bazi.dayun) {
      if (d.startAge !== undefined && d.endAge === undefined) {
        d.endAge = d.startAge + 9;
      }
    }
  }

  // Step 2: enrichBazi 补层 — 格局/旺衰/调候/刑冲合害/盖头
  const siZhuForEnrich = {
    '年': chart.bazi.siZhu.year,
    '月': chart.bazi.siZhu.month,
    '日': chart.bazi.siZhu.day,
    '时': chart.bazi.siZhu.hour,
  };
  chart.bazi.enrichment = enrichBazi(siZhuForEnrich);

  // 起运日期 + 当前流年（与 gaoxin492 对齐的便利字段）
  const pad2 = (n) => String(n).padStart(2, '0');
  try {
    const { Solar } = require('lunar-typescript');
    const yun = Solar.fromYmdHms(
      birthInfo.year, birthInfo.month, birthInfo.day, birthInfo.hour, birthInfo.minute, 0,
    ).getLunar().getEightChar().getYun(birthInfo.gender === 'male' ? 1 : 0);
    const startSolar = yun.getStartSolar();
    chart.bazi.qiYunDate = `${startSolar.getYear()}-${pad2(startSolar.getMonth())}-${pad2(startSolar.getDay())}`;
  } catch (error) {
    // 起运日期只是展示字段，算不出来不影响排盘
  }
  const now = new Date();
  const currentYear = now.getFullYear();
  let currentLiuNian;
  for (const step of chart.bazi.dayun || []) {
    for (const ln of step.liuNian || []) {
      if (ln.year === currentYear) { currentLiuNian = ln; break; }
    }
    if (currentLiuNian) break;
  }
  if (currentLiuNian) {
    const dm = chart.bazi.dayMaster;
    chart.system = {
      currentDate: `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`,
      currentYear,
      currentDaYunIndex: (chart.bazi.dayun || []).findIndex(d => d.startYear <= currentYear && currentYear <= d.endYear),
      currentLiuNian: {
        year: currentLiuNian.year,
        age: currentLiuNian.age,
        ganZhi: currentLiuNian.ganZhi,
        ganShiShen: getShiShen(dm, currentLiuNian.ganZhi.gan),
        zhiShiShen: getZhiCangGanFull(currentLiuNian.ganZhi.zhi, dm).map(c => c.shiShen),
      },
    };
  }

  const json = JSON.stringify(chart, null, 2);
  if (args.output) {
    fs.writeFileSync(args.output, json, 'utf-8');
    console.error(`Chart written to ${args.output}`);
  }

  if (flag(args, 'pretty')) {
    process.stdout.write(`${renderPretty(chart, { color: shouldColorize(args.color) })}\n`);
    return;
  }
  if (!args.output) {
    process.stdout.write(json);
  }
}

main().catch((error) => {
  console.error(`排盘失败：${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
