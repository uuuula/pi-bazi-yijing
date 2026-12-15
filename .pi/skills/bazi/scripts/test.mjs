/**
 * 八字合盘（hepan.mjs）黄金测试：
 *   node .pi/skills/bazi/scripts/test.mjs
 *
 * 守什么：
 *   1) 日主生克与十神互看
 *   2) 跨盘天干/地支关系与三刑名称（寅巳申=无恩之刑、丑戌未=恃势之刑、子卯=无礼之刑）
 *   3) 专业模式不凭空编造「最旺」五行；地支关系不静默截断
 *   4) 同时兼容 TS 引擎与 bazi-solar 两种命盘 JSON 格式
 *   5) 非法输入一律返回退出码 2 且带 [输入错误]
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { repoRoot } from '../../../lib/paths.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = repoRoot(here);
const script = path.join(here, 'hepan.mjs');
const paipan = path.join(ROOT, '.pi/skills/paipan/scripts/paipan.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bazi-hepan-'));

let n = 0, bad = 0;
const eq = (label, got, want) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { bad++; console.log(`FAIL ${label} -> got ${JSON.stringify(got).slice(0, 160)}, want ${JSON.stringify(want).slice(0, 160)}`); }
  else console.log(`PASS ${label}`);
};
const run = (args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd: ROOT });
const json = (args) => {
  const r = run(args);
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
  return JSON.parse(r.stdout);
};

// 1) 专业模式：日主十神 + 天干合 + 地支关系 + 最旺不编造
const p1 = json(['--a-pillars=乙丑,戊寅,庚寅,丁丑', '--b-pillars=甲子,丙寅,乙丑,戊寅']);
eq('信封基本字段', [p1.system, p1.calculation_status], ['hepan', 'complete']);
eq('日主 庚/乙：A看B正财、B看A正官', [p1.data.日主关系.A看B, p1.data.日主关系.B看A], ['正财', '正官']);
eq('乙庚天干五合被检出', p1.data.跨盘天干.明细.some((x) => x.关系.includes('天干五合')), true);
eq('专业模式 wuxing 为空时不编造最旺', [p1.data.双方.A.最旺, p1.data.双方.B.最旺], [null, null]);

// 2) 三刑名称与《三命通会》及 bazi-solar/chart.py 一致
const x1 = json(['--a-pillars=甲寅,丙巳,戊申,庚子', '--b-pillars=乙巳,丁申,己寅,辛卯']);
const rels1 = x1.data.跨盘地支.明细.flatMap((x) => x.关系);
eq('寅巳申标为无恩之刑', rels1.includes('相刑(无恩之刑)'), true);
eq('子卯标为无礼之刑', rels1.includes('相刑(无礼之刑)'), true);
const x2 = json(['--a-pillars=甲丑,丙戌,戊未,庚辰', '--b-pillars=乙戌,丁未,己丑,辛辰']);
const rels2 = x2.data.跨盘地支.明细.flatMap((x) => x.关系);
eq('丑戌未标为恃势之刑', rels2.includes('相刑(恃势之刑)'), true);
eq('辰辰标为自刑', rels2.includes('自刑'), true);

// 3) 跨盘地支超过 12 对时不静默截断（全辰 vs 全辰 → 16 对全部自刑）
const full16 = json(['--a-pillars=甲辰,丙辰,戊辰,庚辰', '--b-pillars=乙辰,丁辰,己辰,辛辰']);
eq('16 对跨盘地支完整保留不截断', [full16.data.跨盘地支.合计, full16.data.跨盘地支.明细.length], [16, 16]);

// 4) 兼容 TS 引擎排盘 JSON
const tsA = path.join(tmp, 'a.json'), tsB = path.join(tmp, 'b.json');
spawnSync(process.execPath, [paipan, '--system=bazi', '--year=1989', '--month=4', '--day=9', '--hour=17', '--minute=40', '--gender=female', `--out=${tsA}`], { cwd: ROOT });
spawnSync(process.execPath, [paipan, '--system=bazi', '--year=2000', '--month=1', '--day=1', '--hour=12', '--minute=0', '--gender=male', `--out=${tsB}`], { cwd: ROOT });
const fromTs = json([`--a=${tsA}`, `--b=${tsB}`]);
eq('读取 TS 引擎 JSON 正常出最旺与日主', [!!fromTs.data.双方.A.最旺, !!fromTs.data.双方.B.最旺, fromTs.data.双方.A.日主], [true, true, '己']);

// 5) 兼容 bazi-solar 命盘 JSON 结构（original_chart）
const solarPath = path.join(tmp, 'solar.json');
fs.writeFileSync(solarPath, JSON.stringify({
  system: 'bazi-solar',
  data: {
    input_confirmed: { gender: 'F', solar_datetime_corrected: '1989-04-09 17:57' },
    original_chart: {
      year_pillar: { tian_gan: { value: '己' }, di_zhi: { value: '巳' } },
      month_pillar: { tian_gan: { value: '戊' }, di_zhi: { value: '辰' } },
      day_pillar: { tian_gan: { value: '己' }, di_zhi: { value: '亥' } },
      hour_pillar: { tian_gan: { value: '癸' }, di_zhi: { value: '酉' } },
    },
  },
}), 'utf8');
const fromSolar = json([`--a=${solarPath}`, `--b=${tsB}`]);
eq('读取 bazi-solar 结构 JSON 正常合盘', [fromSolar.data.双方.A.四柱, fromSolar.data.双方.A.日主, !!fromSolar.data.双方.A.最旺], ['己巳 戊辰 己亥 癸酉', '己', true]);

// 6) 参数校验：统一退出码 2 + [输入错误]
const bads = [
  [[], '缺参数'],
  [['--a-pillars=甲子,乙丑,丙寅', '--b-pillars=甲子,乙丑,丙寅,丁卯'], '三柱'],
  [['--a-pillars=甲X,乙丑,丙寅,丁卯', '--b-pillars=甲子,乙丑,丙寅,丁卯'], '非法干支'],
  [['--a=/nope/a.json', `--b=${tsB}`], '文件缺失'],
];
for (const [args, label] of bads) {
  const r = run(args);
  eq(`${label} → 退出码 2`, [r.status, /\[输入错误\]/.test(r.stderr)], [2, true]);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `\n${bad}/${n} FAILED` : `\nALL ${n} PASS`);
process.exit(bad ? 1 : 0);
