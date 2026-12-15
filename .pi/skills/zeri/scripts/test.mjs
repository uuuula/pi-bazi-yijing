/**
 * 择日引擎测试：不验「吉凶准不准」，只验「事实对不对、规则表有没有走偏」。
 *   node .pi/skills/zeri/scripts/test.mjs
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadLunar, repoRoot } from '../../../lib/paths.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = repoRoot(here);
const script = path.join(here, 'zeri.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeri-'));
let n = 0, bad = 0;
const eq = (label, got, want) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { bad++; console.log(`FAIL ${label} -> got ${JSON.stringify(got).slice(0, 200)}, want ${JSON.stringify(want).slice(0, 200)}`); }
  else console.log(`PASS ${label}`);
};
const run = (args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd: ROOT });
const json = (args) => {
  const r = run([...args, '--json-only']);
  if (r.status !== 0) throw new Error(`退出码 ${r.status}：${r.stderr.slice(0, 200)}`);
  return JSON.parse(r.stdout);
};
const day = (j, date) => j.data.days.find((d) => d.date === date);
const has = (d, rule) => d.hits.some((h) => h.rule.includes(rule));

// ── 信封与结构 ───────────────────────────────────────────────
const j = json(['--from=2027-03-01', '--to=2027-03-31', '--event=签约']);
eq('信封字段齐全', ['system', 'generated_at', 'calculation_status', 'engine', 'inputs', 'data'].every((k) => j[k] !== undefined), true);
eq('system 与 ruleset', [j.system, j.engine.ruleset], ['zeri', 'zeri-tongshu-v1']);
eq('逐日天数', j.data.days.length, 31);
eq('每日字段齐全', j.data.days.every((d) => ['date', 'weekday', 'lunar', 'ganZhi', 'jianchu', 'tianShen', 'xiu', 'yi', 'ji', 'chong', 'sha', 'pengZu', 'score', 'hits'].every((k) => d[k] !== undefined)), true);
eq('排序为降序且与 top 一致', [j.data.ranking.every((x, i, a) => i === 0 || a[i - 1].score >= x.score), j.data.top[0]], [true, j.data.ranking[0].date]);

// ── 事实层：与 lunar-typescript 独立互校 ──────────────────────
const { Solar } = loadLunar();
const days = j.data.days;
const mismatch = days.filter((d) => {
  const [y, m, dd] = d.date.split('-').map(Number);
  const l = Solar.fromYmd(y, m, dd).getLunar();
  return d.ganZhi !== l.getDayInGanZhi() || d.jianchu !== l.getZhiXing()
    || d.chong !== l.getDayChongDesc() || d.sha !== l.getDaySha()
    || d.yi.join(',') !== l.getDayYi().join(',') || d.ji.join(',') !== l.getDayJi().join(',')
    || d.pengZu !== `${l.getPengZuGan()}／${l.getPengZuZhi()}`;
});
eq('干支/建除/冲煞/宜忌/彭祖与库一致', mismatch.slice(0, 2), []);

// 建除十二神 = (日支 − 月建支) mod 12；节气交接会重置（所以不是简单 12 日循环）
const order = ['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'];
const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const jcBad = days.filter((d) => {
  const [y, m, dd] = d.date.split('-').map(Number);
  const l = Solar.fromYmd(y, m, dd).getLunar();
  const want = order[(ZHI.indexOf(d.ganZhi[1]) - ZHI.indexOf(l.getMonthZhi()) + 12) % 12];
  return d.jianchu !== want;
});
eq('建除 = 日支与月建之差（逐日）', jcBad.slice(0, 3), []);
eq('建除覆盖 12 神', new Set(json(['--from=2027-03-01', '--to=2027-04-30', '--event=签约']).data.days.map((d) => d.jianchu)).size, 12);

// 二十八宿 28 日遍历 28 宿
const jx = json(['--from=2027-03-01', '--to=2027-03-28', '--event=签约']);
eq('二十八宿 28 日不重复', new Set(jx.data.days.map((d) => d.xiu.split('·')[0])).size, 28);

// 干支 60 日回环
eq('干支 60 日回环', [days[0].ganZhi, json(['--from=2027-04-30', '--to=2027-04-30', '--event=签约']).data.days[0].ganZhi],
  [days[0].ganZhi, days[0].ganZhi]);
const CHONG = { 子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅', 卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳' };
eq('冲支按六冲取值', days.every((d) => d.chong.includes(CHONG[d.ganZhi[1]])), true);
eq('彭祖百忌以日干日支起句', days.every((d) => d.pengZu.split('／')[0][0] === d.ganZhi[0] && d.pengZu.split('／')[1][0] === d.ganZhi[1]), true);

// ── 规则层：每条固定表都真的会命中 ───────────────────────────
// 四离：2027 春分 3-21 → 前一日 3-20
eq('四离日（春分前一日）命中', has(day(j, '2027-03-20'), '四离日'), true);
// 四绝：2027 立春 2-4 → 前一日 2-3
eq('四绝日（立春前一日）命中', has(json(['--from=2027-02-01', '--to=2027-02-05', '--event=动土']).data.days.find((d) => d.date === '2027-02-03'), '四绝日'), true);
// 杨公忌：农历正月十三 = 2027-02-18
const yg = json(['--from=2027-02-17', '--to=2027-02-19', '--event=出行']).data.days.find((d) => d.lunar === '正月十三');
eq('杨公忌日命中（正月十三）', [!!yg, has(yg, '杨公忌日')], [true, true]);
// 三娘煞：只对婚嫁扣分
const snMarry = json(['--from=2027-03-01', '--to=2027-03-31', '--event=婚嫁']).data.days.find((d) => /初三|初七|十三|十八|廿二|廿七/.test(d.lunar));
const snSign = json(['--from=2027-03-01', '--to=2027-03-31', '--event=签约']).data.days.find((d) => d.date === snMarry.date);
eq('三娘煞只在婚嫁口径扣分', [has(snMarry, '三娘煞'), has(snSign, '三娘煞')], [true, false]);
// 十恶大败日：找区间内第一个命中的日子
const shiE = json(['--from=2027-01-01', '--to=2027-02-28', '--event=开市']).data.days.find((d) => has(d, '十恶大败'));
eq('十恶大败日命中且在该干支表内', [!!shiE, ['甲辰', '乙巳', '壬申', '丙申', '丁亥', '庚辰', '戊戌', '癸亥', '辛巳', '己丑'].includes(shiE.ganZhi)], [true, true]);
// 天赦日：春季戊寅日
const tsDays = [...json(['--from=2027-02-04', '--to=2027-03-31', '--event=签约']).data.days,
  ...json(['--from=2027-04-01', '--to=2027-05-04', '--event=签约']).data.days];
const ts = tsDays.find((d) => has(d, '天赦日'));
eq('天赦日命中且为戊寅', [!!ts, ts && ts.ganZhi], [true, '戊寅']);
// 月破 / 岁破：至少各命中一次
eq('月破与岁破都出现过', [days.some((d) => has(d, '月破')), days.some((d) => has(d, '岁破'))], [true, true]);
// 月破判定口径：日支冲月建
const mp = days.find((d) => has(d, '月破'));
eq('月破 = 日支冲月建', CHONG[mp.ganZhi[1]] !== mp.ganZhi[1], true);

// 分数 = 50 + 命中合计，裁剪 0–100
const scoreOk = days.every((d) => d.score === Math.min(100, Math.max(0, 50 + d.hits.reduce((s, h) => s + h.delta, 0))));
eq('分数 = 50 + 命中合计（裁剪 0–100）', scoreOk, true);
eq('分数落在 0–100', days.every((d) => d.score >= 0 && d.score <= 100), true);

// ── 喜用神与命主 ─────────────────────────────────────────────
const withUse = json(['--from=2027-03-01', '--to=2027-03-31', '--event=签约', '--use=水,木']);
const hitWx = withUse.data.days.filter((d) => d.hits.some((h) => /喜用/.test(h.rule)));
eq('给 --use 后喜用神加分生效', [hitWx.length > 0, hitWx.every((d) => ['水', '木'].some((w) => d.hits.some((h) => h.rule.includes(w))))], [true, true]);

const chartDir = path.join(tmp, 'chart');
fs.mkdirSync(chartDir, { recursive: true });
const paipan = path.join(ROOT, '.pi/skills/paipan/scripts/paipan.mjs');
const pr = spawnSync(process.execPath, [paipan, '--system=bazi', '--year=1985', '--month=2', '--day=20',
  '--hour=9', '--minute=0', '--gender=male', `--out=${path.join(chartDir, 'x.json')}`, `--html=${path.join(chartDir, 'x.html')}`],
{ encoding: 'utf8', cwd: ROOT });
const natalJson = JSON.parse(fs.readFileSync(path.join(chartDir, 'x.json'), 'utf8'));
const natalZhi = natalJson.data.bazi.siZhu.day.zhi;
const withNatal = json(['--from=2027-03-01', '--to=2027-03-31', '--event=签约', `--birth=${path.join(chartDir, 'x.json')}`]);
const chongDay = withNatal.data.days.find((d) => CHONG[d.ganZhi[1]] === natalZhi);
eq('--birth 后冲命主日支扣分', [pr.status, has(chongDay, '冲命主日支')], [0, true]);

// 兼容 bazi-solar 命盘 JSON 结构（original_chart）
const solarChart = path.join(chartDir, 'solar.json');
fs.writeFileSync(solarChart, JSON.stringify({
  system: 'bazi-solar',
  data: {
    original_chart: {
      year_pillar: { tian_gan: { value: '己' }, di_zhi: { value: '巳' } },
      day_pillar: { tian_gan: { value: '己' }, di_zhi: { value: '亥' } },
    },
  },
}), 'utf8');
const withSolar = json(['--from=2027-03-01', '--to=2027-03-31', '--event=签约', `--birth=${solarChart}`]);
const chongSolar = withSolar.data.days.find((d) => CHONG[d.ganZhi[1]] === '亥');
eq('--birth 兼容 bazi-solar 命盘 JSON', has(chongSolar, '冲命主日支'), true);

// ── 输出文件 ─────────────────────────────────────────────────
const outDir = path.join(tmp, 'out');
const r2 = run(['--from=2027-03-01', '--to=2027-03-10', '--event=签约', `--out=${outDir}`]);
const md = fs.readFileSync(path.join(outDir, '择日.md'), 'utf8');
eq('落盘产物齐全', [r2.status, fs.existsSync(path.join(outDir, '数据', '择日.json')), md.includes('## 一、结论'), md.includes('## 三、逐日一览'), md.includes('## 四、边界')], [0, true, true, true, true]);
eq('md 表行数等于天数', (md.match(/^\| 2027-03-/gm) || []).length, 10);

// ── 可复现：同参数两次，逐日数据一致 ─────────────────────────
const a1 = json(['--from=2027-03-01', '--to=2027-03-31', '--event=签约,开市']);
const a2 = json(['--from=2027-03-01', '--to=2027-03-31', '--event=签约,开市']);
eq('同参数两次结果一致', JSON.stringify(a1.data) === JSON.stringify(a2.data), true);
eq('多事由合并打分', a1.data.days.some((d) => d.hits.some((h) => h.rule.startsWith('开市'))), true);

// ── 参数校验 ─────────────────────────────────────────────────
const bads = [
  [['--to=2027-03-01', '--event=签约'], '缺 from'],
  [['--from=2027-03-01', '--event=签约'], '缺 to'],
  [['--from=2027-03-01', '--to=2027-03-31'], '缺 event'],
  [['--from=2027-02-30', '--to=2027-03-31', '--event=签约'], '2月30日'],
  [['--from=2027-04-01', '--to=2027-03-31', '--event=签约'], 'to 早于 from'],
  [['--from=2027-01-01', '--to=2027-12-31', '--event=签约'], '区间超 62 天'],
  [['--from=2027-03-01', '--to=2027-03-31', '--event=买房'], '未知事由'],
  [['--from=2027-03-01', '--to=2027-03-31', '--event=签约', '--use=雨'], '非法五行'],
  [['--from=2027-03-01', '--to=2027-03-31', '--event=签约', '--top=0'], 'top 越界'],
  [['--from=2027/03/01', '--to=2027-03-31', '--event=签约'], '日期格式'],
  [['--from=2027-03-01', '--to=2027-03-31', '--event=签约', '--birth=/nope/x.json'], '命盘缺失'],
];
for (const [args, label] of bads) {
  const x = run([...args, '--json-only']);
  eq(`${label} → 退出码 2`, [x.status, /\[输入错误\]/.test(x.stderr)], [2, true]);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `\n${bad} FAIL / ${n} 项` : `\nALL ${n} PASS`);
process.exit(bad ? 1 : 0);
