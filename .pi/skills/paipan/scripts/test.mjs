/**
 * 排盘入口冒烟测试：每个体系跑一遍，检查 JSON 信封与 HTML 渲染都成形。
 *   node .pi/skills/paipan/scripts/test.mjs          # 快（不起 Python 引擎）
 *   node .pi/skills/paipan/scripts/test.mjs --all    # 连 bazi-solar（真太阳时）一起测
 */
import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { repoRoot } from '../../../lib/paths.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = repoRoot(here);
const paipan = path.join(here, 'paipan.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'paipan-'));
let n = 0, bad = 0;
const eq = (label, got, want) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { bad++; console.log(`FAIL ${label} -> got ${JSON.stringify(got).slice(0, 140)}, want ${JSON.stringify(want).slice(0, 140)}`); }
  else console.log(`PASS ${label}`);
};
const run = (args) => {
  const j = path.join(tmp, 'x.json'), h = path.join(tmp, 'x.html');
  const out = execFileSync(process.execPath, [paipan, ...args, `--out=${j}`, `--html=${h}`], { encoding: 'utf8' });
  return { env: JSON.parse(fs.readFileSync(j, 'utf8')), html: fs.readFileSync(h, 'utf8') };
};
const has = (html, ...needles) => needles.map((x) => [x, html.includes(x)]);

const cases = [
  ['bazi-ziwei', ['--system=bazi-ziwei', '--year=2000', '--month=1', '--day=1', '--hour=12', '--minute=0', '--gender=male'],
    ['四柱', '十二宫', '五行局', '生年四化', '大运', '神煞 · 空亡 · 纳音', 'ruleset shensha-tongxing-v1']],
  ['liuyao-coins', ['--system=liuyao', '--at=2026-12-10T09:30', '--method=coins', '--lines=9,8,7,6,7,8', '--question=测试'],
    ['水火既济', '泽山咸', '经文来源', '当动之爻', '旬空']],
  ['meihua-time', ['--system=meihua', '--at=2026-12-08T11:21', '--question=测试'], ['山水蒙', '擊蒙', '伏神']],
  ['qimen', ['--system=qimen', '--at=2026-12-10T09:30', '--question=测试'], ['九宫盘', '定局', '天任', '奇門法竅']],
  ['bazi-流年大运', ['--system=bazi', '--year=1989', '--month=4', '--day=9', '--hour=17', '--minute=40', '--gender=female', '--target-year=2027', '--dayun'],
    ['神煞 · 空亡 · 纳音', '流年（丁未）', '大运神煞与引动', 'ruleset shensha-tongxing-v1']],
];
if (process.argv.includes('--all')) cases.push(
  ['bazi-solar', ['--system=bazi-solar', '--year=2000', '--month=1', '--day=1', '--hour=12', '--minute=0', '--gender=M', '--place=北京市'],
    ['四柱', '校正后时间', '十二长生', '大运', '神煞 · 空亡 · 纳音']]);

let skipped = 0;
for (const [name, args, needles] of cases) {
  let r;
  try { r = run(args); } catch (e) {
    const msg = String(e.message);
    // 干净环境没建 Python venv 时：标记 SKIP，不算代码坏（见 INSTALL.md 安装步骤）
    if (name === 'bazi-solar' && /缺 Python 依赖|找不到 Python|lunar-python|venv/i.test(msg)) {
      skipped++;
      console.log(`SKIP ${name}（本机未建 bazi-solar 的 Python venv，按 INSTALL.md 装完重跑）`);
      continue;
    }
    eq(`${name} 运行成功`, msg.slice(0, 120), 'ok');
    continue;
  }
  eq(`${name} 信封字段齐全`, ['system', 'generated_at', 'calculation_status', 'engine', 'inputs', 'data'].every((k) => r.env[k] !== undefined), true);
  eq(`${name} calculation_status`, r.env.calculation_status, 'complete');
  eq(`${name} HTML 段落`, has(r.html, ...needles).filter(([, v]) => !v).map(([k]) => k), []);
  eq(`${name} HTML 无渲染残留`, ['[object Object]', '>undefined<', '>null<'].filter((x) => r.html.includes(x)), []);
  eq(`${name} 免责声明在页`, r.html.includes('不作为医疗、法律、投资'), true);
}
fs.rmSync(tmp, { recursive: true, force: true });

// ── 缺 npm 依赖时的提示（回归：曾经直接抛栈） ──
// 用一个没有 node_modules 的临时套件影子目录跑，避免污染真实环境
const shadow = fs.mkdtempSync(path.join(os.tmpdir(), 'no-dep-'));
try {
  fs.mkdirSync(path.join(shadow, '.pi', 'skills', 'liuyao', 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(shadow, '.pi', 'lib'), { recursive: true });
  fs.mkdirSync(path.join(shadow, '.pi', 'engines', 'bazi-ts', 'calculator'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, '.pi/skills/liuyao/scripts/cast.mjs'), path.join(shadow, '.pi/skills/liuyao/scripts/cast.mjs'));
  fs.copyFileSync(path.join(ROOT, '.pi/skills/liuyao/scripts/jing.mjs'), path.join(shadow, '.pi/skills/liuyao/scripts/jing.mjs'));
  fs.copyFileSync(path.join(ROOT, '.pi/lib/paths.mjs'), path.join(shadow, '.pi/lib/paths.mjs'));
  fs.copyFileSync(path.join(ROOT, '.pi/lib/check-input.mjs'), path.join(shadow, '.pi/lib/check-input.mjs'));
  const nd = spawnSync(process.execPath, [path.join(shadow, '.pi/skills/liuyao/scripts/cast.mjs'), '--method=time', '--at=2026-01-01T09:30'], { encoding: 'utf8', cwd: shadow });
  eq('缺依赖 → 退出码 3 且提示 npm install', [nd.status, /缺少 npm 依赖/.test(String(nd.stderr)), /npm install/.test(String(nd.stderr)), /at .*cast\.mjs/.test(String(nd.stderr))], [3, true, true, false]);
} finally {
  fs.rmSync(shadow, { recursive: true, force: true });
}

// ── 输入校验与路径边界（回归：曾经崩栈 / 绝对路径被拼到 ROOT 后） ──
const invoke = (args, extra = []) => {
  const p = spawnSync(process.execPath, [paipan, ...args, ...extra], { encoding: 'utf8' });
  return { code: p.status, out: String(p.stdout || ''), err: String(p.stderr || '') };
};
const B = ['--year=2026', '--month=1', '--day=1', '--hour=9', '--minute=0'];
let r1 = invoke(['--system=bazi', '--year=2026', '--month=13', '--day=1', '--hour=9', '--minute=0', '--gender=male']);
eq('月份 13 → 退出码 2 + 友好提示', [r1.code, /^\[输入错误\] 月份 13/.test(r1.err), /at .*paipan\.mjs/.test(r1.err)], [2, true, false]);
let r2 = invoke(['--system=liuyao', '--at=2026-02-30T09:30']);
eq('2月30日 → 被拒且不爆栈', [r2.code, /只有 28 天/.test(r2.err)], [2, true]);
let r3 = invoke(['--system=bazi', ...B, '--gender=abc']);
eq('性别非法 → 被拒', [r3.code, /--gender/.test(r3.err)], [2, true]);
let r4 = invoke(['--system=bazi', ...B, '--gender=male', '--target-year=abc']);
let r4b = invoke(['--system=liuyao', '--at=2026-01-01T09:30:99garbage']);
eq('at 带非法后缀 → 被拒', [r4b.code, /--at 格式/.test(r4b.err)], [2, true]);
eq('target-year 非法 → 被拒', [r4.code, /四位公元年/.test(r4.err)], [2, true]);

// 六爻不给 --method：有 --lines 走摇钱，没 --lines 走时间卦
const r5 = invoke(['--system=liuyao', '--at=2026-01-01T09:30'], [`--out=${path.join(tmp, 'd.json')}`]);
const d5 = r5.code === 0 ? JSON.parse(fs.readFileSync(path.join(tmp, 'd.json'), 'utf8')) : { inputs: {} };
eq('liuyao 缺 --method 默认走时间卦', [r5.code, /时间卦/.test(String(d5.inputs.起卦方式))], [0, true]);

// 纯 ziwei 不混入八字神煞层
const zwOut = path.join(tmp, 'zw.json');
const rZw = invoke(['--system=ziwei', ...B, '--gender=male'], [`--out=${zwOut}`]);
const dZw = rZw.code === 0 ? JSON.parse(fs.readFileSync(zwOut, 'utf8')) : { data: {} };
eq('纯 ziwei 盘不附加八字神煞层', [rZw.code, dZw.data.神煞层 === undefined], [0, true]);

// ── 引擎侧能力：终端彩盘 / 农历输入 / 真太阳时 / 命盘存档 ──
const B2 = ['--year=2000', '--month=1', '--day=1', '--hour=12', '--minute=0', '--gender=male'];

// 1) --pretty 只打印终端盘，不吐 JSON
const pretty = invoke(['--system=bazi', ...B2, '--pretty', '--color=never']);
eq('--pretty 输出终端盘而非 JSON', [pretty.code, pretty.out.includes('八字命盘'), pretty.out.trim().startsWith('{')], [0, true, false]);
eq('--pretty 盘面含四柱与旺衰', [pretty.out.includes('年柱'), pretty.out.includes('大运')], [true, true]);

// 2) 农历输入等价于对应公历（农历 1999-11-25 午时 = 公历 2000-01-01 12:00）
const lunarOut = path.join(tmp, 'lunar.json');
const lr = invoke(['--system=bazi', '--year=1999', '--month=11', '--day=25', '--hour=12', '--minute=0', '--gender=male', '--lunar'], [`--out=${lunarOut}`]);
const lj = lr.code === 0 ? JSON.parse(fs.readFileSync(lunarOut, 'utf8')) : { data: {}, inputs: {} };
const solarOut = path.join(tmp, 'solar.json');
invoke(['--system=bazi', ...B2], [`--out=${solarOut}`]);
const sj = JSON.parse(fs.readFileSync(solarOut, 'utf8'));
const pillars = (j) => ['year', 'month', 'day', 'hour'].map((k) => j.data.bazi.siZhu[k].gan + j.data.bazi.siZhu[k].zhi).join(' ');
eq('--lunar 农历输入与公历同盘', [lr.code, lj.inputs['公历或农历'], pillars(lj)], [0, '农历', pillars(sj)]);

// 2b) 闰月输入：农历 2020 闰四月初一 10:00 = 公历 2020-05-23，四柱 庚子 辛巳 丙寅 癸巳
const leapOut = path.join(tmp, 'leap.json');
const lp = invoke(['--system=bazi', '--year=2020', '--month=4', '--day=1', '--hour=10', '--minute=0', '--gender=male', '--lunar', '--leap-month'], [`--out=${leapOut}`]);
const lpj = lp.code === 0 ? JSON.parse(fs.readFileSync(leapOut, 'utf8')) : { data: {}, inputs: {} };
eq('--leap-month 闰月换算与四柱', [lp.code, lpj.inputs['公历或农历'], lpj.data.bazi?.birthInfo?.month, lpj.data.bazi?.birthInfo?.day, pillars(lpj)],
  [0, '农历（闰月）', 5, 23, '庚子 辛巳 丙寅 癸巳']);

// 3) 真太阳时：给经度就要有校正说明
const st = invoke(['--system=bazi', ...B2, '--longitude=104.07', '--birth-place=成都', '--pretty', '--color=never']);
eq('--longitude 触发真太阳时校正', [st.code, /真太阳时\s*-?\d+\s*分/.test(st.out)], [0, true]);

// 4) dump-pretty 直调：已有 JSON → 终端盘
const dp = spawnSync(process.execPath, [path.join(ROOT, '.pi/engines/bazi-ts/calculator/dist/dump-pretty.js'),
  `--input=${solarOut}`, '--color=never'], { encoding: 'utf8' });
eq('dump-pretty 读 JSON 出盘', [dp.status, String(dp.stdout).includes('八字命盘')], [0, true]);

// 5) store-chart：存档 / 列表 / 删除（用临时 profile 目录，绝不碰用户 ~/.bazi-ziwei）
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'profiles-'));
const store = path.join(ROOT, '.pi/engines/bazi-ts/calculator/dist/store-chart.js');
const env = { ...process.env, BAZI_PROFILE_DIR: prof };
const saveRes = spawnSync(process.execPath, [store, 'save', '--name=冒烟', '--slug=smoke', `--data-file=${solarOut}`], { encoding: 'utf8', env });
const listRes = spawnSync(process.execPath, [store, 'list'], { encoding: 'utf8', env });
const delRes = spawnSync(process.execPath, [store, 'delete', '--slug=smoke'], { encoding: 'utf8', env });
eq('store-chart 存档/列表/删除', [saveRes.status, listRes.status, String(listRes.stdout).includes('smoke'), delRes.status,
  fs.readdirSync(prof).filter((f) => f.endsWith('.json')).length], [0, 0, true, 0, 0]);
fs.rmSync(prof, { recursive: true, force: true });

// --case 给绝对路径（回归：曾被拼成 ROOT + 绝对路径）
const absCase = path.join(os.tmpdir(), 'paipan-case-' + process.pid);
const r6 = invoke(['--system=bazi', ...B, '--gender=male', `--case=${absCase}`]);
fs.rmSync(absCase, { recursive: true, force: true });
eq('--case 绝对路径可用且写入 数据/ 子目录', [r6.code, /数据[\\/]排盘\.json/.test(r6.err), r6.err.includes('数据') && r6.err.includes('盘面.html'), /ENOENT|mkdir/.test(r6.err)], [0, true, true, false]);

console.log(bad ? `\n${bad}/${n} FAILED` : `\nALL ${n} PASS${skipped ? `（${skipped} 项 SKIP）` : ''}`);
process.exit(bad ? 1 : 0);
