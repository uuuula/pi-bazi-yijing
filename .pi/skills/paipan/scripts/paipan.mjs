/**
 * 统一排盘入口：一个命令调各技能的确定性引擎，产出同一份 JSON 信封 + 单文件 HTML 盘面。
 *
 *   node .pi/skills/paipan/scripts/paipan.mjs --list
 *   node .pi/skills/paipan/scripts/paipan.mjs --system=bazi-ziwei --year=2000 --month=1 --day=1 --hour=12 --minute=0 --gender=male
 *   node .pi/skills/paipan/scripts/paipan.mjs --system=liuyao --at=2026-12-10T09:30 --method=coins --lines=9,8,7,6,7,8 --question=某事
 *   node .pi/skills/paipan/scripts/paipan.mjs --system=qimen  --at=2026-12-10T09:30 --question=某事
 *   加 --out=x.json --html=x.html（或 --case=案例/占事/20261210-某事 一次生成 排盘.json + 盘面.html）
 *
 * 铁律：本脚本只调用引擎、搬运字段，不做任何推算；引擎没给的字段一律留空并在 HTML 标「未计算」。
 */
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { renderHtml } from './render.mjs';
import { repoRoot, baziSolar } from '../../../lib/paths.mjs';
import { checkCliYmdHms, checkAt, fail } from '../../../lib/check-input.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = repoRoot(here);
const S = (...p) => path.join(ROOT, '.pi/skills', ...p);   // 技能脚本
const E = (...p) => path.join(ROOT, '.pi/engines', ...p);  // 计算引擎（无 SKILL.md，不被 pi 加载）
const argv = process.argv.slice(2);
const get = (k, d = null) => {
  const eq = argv.find((x) => x.startsWith(`--${k}=`));
  if (eq) return eq.slice(k.length + 3);
  const idx = argv.indexOf(`--${k}`);
  if (idx >= 0 && idx + 1 < argv.length && !argv[idx + 1].startsWith('--')) return argv[idx + 1];
  return d;
};
const has = (k) => argv.includes(`--${k}`);

const SYSTEMS = {
  'bazi-ziwei': { desc: '八字 + 紫微（dzcmemory TS 引擎，钟表时间，无真太阳时）', need: ['year', 'month', 'day', 'hour', 'minute', 'gender'] },
  'bazi': { desc: '八字（同上，只取四柱层）', need: ['year', 'month', 'day', 'hour', 'minute', 'gender'] },
  'ziwei': { desc: '紫微斗数（同上，只取十二宫层）', need: ['year', 'month', 'day', 'hour', 'minute', 'gender'] },
  'bazi-solar': { desc: '八字（Python 引擎，真太阳时/经纬度校正）', need: ['year', 'month', 'day', 'hour', 'minute', 'gender', 'place'] },
  'bazi-py': { desc: 'bazi-solar 的旧别名', need: ['year', 'month', 'day', 'hour', 'minute', 'gender', 'place'] },
  'liuyao': { desc: '六爻纳甲 + 经文（--method=coins 需 --lines；--method=time 只需 --at）', need: ['at'] },
  'meihua': { desc: '梅花易数时间卦（同一引擎，method=time）', need: ['at'] },
  'qimen': { desc: '奇门遁甲时家盘（拆补/符头）', need: ['at'] },
};

if (has('list') || !get('system')) {
  console.log('可用体系（--system=）：');
  for (const [k, v] of Object.entries(SYSTEMS)) console.log(`  ${k.padEnd(11)} ${v.desc}\n              必需参数：${v.need.join(', ')}`);
  console.log('\n公共参数：--out=x.json --html=x.html --case=案例/占事/日期-主题 --title=标题');
  console.log('八字专用：--lunar（农历输入）--leap-month（闰月）--birth-place=成都 --longitude=104.07 --latitude=30.66');
  console.log('          --pretty（终端彩色盘，直接打印不落盘）--color=auto|always|never');
  console.log('其余：--target-year=2026 --dayun（大运与神煞引动）');
  process.exit(0);
}

const system = get('system');
if (!SYSTEMS[system]) { console.error('未知 --system=' + system + '，可用：' + Object.keys(SYSTEMS).join(', ')); process.exit(1); }

function run(cmd, args, opts = {}) {
  try {
    return execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 32 << 20, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
  } catch (e) {
    const err = new Error(`${cmd} ${args[0]} 失败：${(e.stderr || e.message).toString().split('\n').slice(0, 4).join(' | ')}`);
    err.stderr = (e.stderr || '').toString();
    err.code = e.code;
    throw err;
  }
}
function parseJsonLoose(out) {
  const i = out.indexOf('{\n');                       // 容忍引擎/依赖往 stdout 混入提示行
  const j = out.lastIndexOf('}');
  if (i < 0 || j < 0) throw new Error('引擎输出里找不到 JSON：' + out.slice(0, 200));
  return JSON.parse(out.slice(i, j + 1));
}

function shenshaLayer(pillars, dayunStr = '') {
  const extra = [];
  if (get('target-year')) extra.push(`--target-year=${get('target-year')}`);
  if (has('dayun') && dayunStr) extra.push('--dayun-list=' + dayunStr);
  try {
    const d = JSON.parse(run(process.execPath, [S('shensha/scripts/shensha.mjs'), `--pillars=${pillars.join(',')}`, ...extra]));
    return d;
  } catch (e) {
    const msg = String(e.message || e).split(' | ')[0];
    return { calculation_status: 'not_calculated', note: '神煞层调用失败：' + msg.replace(/^.*?node\.exe\s+\S*\s+/, '').slice(0, 160) };
  }
}

const missing = SYSTEMS[system].need.filter((k) => {
  if (get(k)) return false;
  // 真太阳时链路：地名与经纬度二选一
  if (k === 'place' && (system === 'bazi-solar' || system === 'bazi-py') && get('latitude') && get('longitude')) return false;
  return true;
});
if (missing.length) { console.error(`[${system}] 缺少参数：${missing.map((m) => '--' + m).join(' ')}`); process.exit(1); }

// 输入校验：在调用引擎前把越界参数耕在门外，不让它变成底层栈堆
if (['bazi-ziwei', 'bazi', 'ziwei', 'bazi-solar', 'bazi-py'].includes(system)) checkCliYmdHms(get);
if (['liuyao', 'meihua', 'qimen'].includes(system) && get('at')) checkAt(get('at'));
if (get('target-year') && !/^\d{4}$/.test(String(get('target-year')))) fail(`--target-year 必须是四位公元年（如 2026），收到 ${get('target-year')}`);
if (!['male', 'female', 'M', 'F', '男', '女'].includes(String(get('gender', 'male')))) fail(`--gender 只能是 male/female（或 M/F/男/女），收到 ${get('gender')}`);

let data, engine, inputs, notes = [];
const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

if (['bazi', 'ziwei', 'bazi-ziwei'].includes(system)) {
  const calc = E('bazi-ts', 'calculator');
  if (!fs.existsSync(path.join(calc, 'dist/run-chart.js'))) throw new Error('缺 dist/run-chart.js，先在 calculator 目录 npx tsc');
  // 农历 / 闰月 / 真太阳时（引擎自带经度校正）一律透传给引擎，本脚本不自己换算
  const engineArgs = [
    `--year=${get('year')}`, `--month=${get('month')}`, `--day=${get('day')}`,
    `--hour=${get('hour')}`, `--minute=${get('minute')}`, `--gender=${get('gender')}`,
  ];
  if (has('lunar')) engineArgs.push('--isLunar=true');
  if (has('leap-month')) engineArgs.push('--leapMonth=true');
  if (get('birth-place')) engineArgs.push(`--birthPlace=${get('birth-place')}`);
  if (get('longitude')) engineArgs.push(`--longitude=${get('longitude')}`);
  if (get('latitude')) engineArgs.push(`--latitude=${get('latitude')}`);
  if (has('no-solar-time')) engineArgs.push('--solarTime=false');

  // --pretty：只要终端彩盘，不落 JSON（盘面由引擎的 pretty.js 画）
  if (has('pretty')) {
    const prettyOut = run(process.execPath, [path.join(calc, 'dist/run-chart.js'), ...engineArgs, '--pretty', `--color=${get('color', 'auto')}`]);
    process.stdout.write(prettyOut);
    process.exit(0);
  }

  const out = run(process.execPath, [path.join(calc, 'dist/run-chart.js'), ...engineArgs]);
  const full = parseJsonLoose(out);
  data = system === 'bazi' ? { bazi: full.bazi } : system === 'ziwei' ? { ziwei: full.ziwei } : full;
  // 真太阳时是否真的生效，以引擎自报的 input.solarTime.applied 为准（只有 --longitude 会触发，
  // 仅给 --birth-place 时 TS 引擎不做校正；别用参数猜）
  const usedSolarTime = full.input?.solarTime?.applied === true;
  engine = {
    name: 'dzcmemory run-chart.ts',
    path: 'calculator/dist/run-chart.js',
    ruleset: usedSolarTime ? 'true-solar-time-geoloc' : 'clock-time-no-solar-correction',
  };
  inputs = {
    公历或农历: has('lunar') ? (has('leap-month') ? '农历（闰月）' : '农历') : '公历',
    年月日时分: [get('year'), get('month'), get('day'), get('hour'), get('minute')].join('-'),
    性别: get('gender'),
    时间口径: usedSolarTime ? '真太阳时（TS 引擎按出生地经度校正）' : '钟表时间（未做真太阳时/经度校正）',
  };
  if (usedSolarTime) notes.push('时区：已按出生地/经度做真太阳时校正（未计均时差）。');
  else notes.push('时区：按钟表时间排盘，未做真太阳时校正；出生地经度差大时，时柱可能不同。');
  notes.push('紫微流派：中州派十八星 + 飞化，不含流派可选切换。');
  const ps = ['year', 'month', 'day', 'hour'].map((k) => full.bazi.siZhu[k].gan + full.bazi.siZhu[k].zhi);
  const dayunStr = (full.bazi.dayun || []).map((x) => `${x.ganZhi.gan}${x.ganZhi.zhi}@${x.startAge}-${x.endAge}`).join(',');
  data.神煞层 = shenshaLayer(ps, dayunStr);
  notes.push('神煞按通行表查算；天乙贵人等存在流派异表，遇分歧以所注查法为准。');
} else if (system === 'bazi-py' || system === 'bazi-solar') {
  const { dir: py, python: exe } = baziSolar(here);
  const isFemale = /^(f|female|女)$/i.test(String(get('gender', '')).trim());
  const payloadObj = { year: +get('year'), month: +get('month'), day: +get('day'), hour: +get('hour'), minute: +get('minute'), gender: isFemale ? 'F' : 'M', birth_place: get('place') };
  // 地名查不到时可直接给坐标，绕开离线地名表
  if (get('latitude')) payloadObj.latitude = +get('latitude');
  if (get('longitude')) payloadObj.longitude = +get('longitude');
  if (get('standard-longitude')) payloadObj.standard_longitude = +get('standard-longitude');
  const payload = JSON.stringify(payloadObj);
  try {
    data = JSON.parse(run(exe, [path.join(py, 'chart.py'), '--json', payload]));
  } catch (e) {
    // 区分四种失败：没装 Python / 缺 Python 包 / 引擎报的输入错误（如地名查不到）/ 其它运行失败
    if (e.code === 'ENOENT' || /not recognized|No such file/i.test(e.message)) {
      console.error('✗ Python 八字引擎不可用：找不到 Python 解释器或 chart.py');
      console.error('  安装：python -m venv .pi/engines/bazi-solar/.venv');
      console.error('        .venv/Scripts/python.exe -m pip install -r .pi/engines/bazi-solar/requirements.txt');
      console.error('  或改用 --system=bazi-ziwei（钟表时间，不需要 Python）。');
      process.exit(3);
    }
    const raw = String(e.stderr || '');
    if (/缺少 lunar-python|ModuleNotFoundError|No module named/i.test(raw)) {
      console.error('✗ 真太阳时引擎缺 Python 依赖（lunar-python）');
      console.error('  在本套件根目录执行：');
      console.error('    python -m venv .pi/engines/bazi-solar/.venv');
      console.error('    .pi/engines/bazi-solar/.venv/Scripts/python.exe -m pip install -r .pi/engines/bazi-solar/requirements.txt');
      console.error('  macOS/Linux 把 .venv/Scripts 换成 .venv/bin。');
      process.exit(3);
    }
    let detail = null;
    try { detail = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch { /* 不是 JSON */ }
    if (detail && detail.error) {
      console.error(`✗ 真太阳时引擎拒绝该输入：${detail.error}（${detail.input ?? ''}）`);
      if (detail.hint) console.error('  ' + detail.hint);
      process.exit(4);
    }
    console.error('✗ Python 八字引擎运行失败：' + String(e.message).split('\n')[0]);
    process.exit(4);
  }
  engine = { name: 'bazi-solar/chart.py', path: '.venv python', ruleset: 'true-solar-time-geoloc' };
  inputs = { 输入: payload, 时间口径: '真太阳时（按出生地经纬度校正）' };
  notes.push('真太阳时按 (经度 - 基准经度120°) × 4 分钟校正，未计均时差；出生地查离线地名表，查不到会报错而不是猜坐标。');
  const oc = data.original_chart || {};
  const ps = ['year', 'month', 'day', 'hour'].map((k) => (oc[k + '_pillar']?.tian_gan?.value || '') + (oc[k + '_pillar']?.di_zhi?.value || ''));
  const dayunStr = ((data.life_cycle || {}).da_yun_list || []).map((x) => `${x.gan_zhi}@${x.start_age}-${x.end_age}`).join(',');
  data.神煞层 = ps.every((x) => x.length === 2) ? shenshaLayer(ps, dayunStr) : { calculation_status: 'not_calculated', note: '未能从真太阳时引擎输出里取出四柱，神煞层未查表' };
  notes.push('神煞按本引擎四柱（真太阳时口径）查表；与钟表时间口径的神煞可能不同。');
} else if (system === 'liuyao' || system === 'meihua') {
  // 未显式给 --method 时：有 --lines 就摇钱，没 --lines 就走时间卦（与 --list 的说明一致）
  const method = system === 'meihua' ? 'time' : get('method', get('lines') ? 'coins' : 'time');
  const args = [S('liuyao/scripts/cast.mjs'), `--method=${method}`, `--at=${get('at')}`];
  if (get('lines')) args.push(`--lines=${get('lines')}`);
  if (get('question')) args.push(`--question=${get('question')}`);
  data = JSON.parse(run(process.execPath, args));
  engine = { name: 'liuyao/scripts/cast.mjs', ruleset: data.engine?.ruleset, calendar: 'lunar-typescript' };
  inputs = { 起卦时间: get('at'), 起卦方式: data.起卦方式, 六爻: get('lines') || '（时间卦自动取数）', 所问之事: get('question') || '' };
  notes.push('经文层来自维基文库《周易》通行本；未加载时该字段为 null，不会凭记忆补。');
} else if (system === 'qimen') {
  const args = [S('qimen/scripts/cast.mjs'), `--at=${get('at')}`, `--method=${get('method', '拆补')}`];
  if (get('question')) args.push(`--question=${get('question')}`);
  if (get('night-zi')) args.push(`--night-zi=${get('night-zi')}`);
  data = JSON.parse(run(process.execPath, args));
  engine = { name: data.engine?.name, version: data.engine?.version, ruleset: data.ruleset, license: 'MIT' };
  inputs = { 起盘时间: get('at'), 定局法: data.定局法, 夜子时日柱: data.输入?.夜子时日柱, 所问之事: get('question') || '' };
  notes.push('拆补与符头是两套盘面，报告只能取其一；两法盘面不同请并列写出。');
  notes.push(...(data.口径提醒 || []));
}

const env = {
  system, title: get('title', `${system} 排盘 ${get('at') || [get('year'), get('month'), get('day')].filter(Boolean).join('-')}`),
  generated_at: now, calculation_status: data.calculation_status || 'complete',
  engine, inputs, data, source: `本仓库 .pi/skills 下的确定性排盘脚本（${system}）`, notes,
};

// 统一路径解析：绝对路径原样使用，相对路径按套件根解析（避免把 C:\... 拼到 ROOT 后面）
const abs = p => (path.isAbsolute(p) ? p : path.resolve(ROOT, p));
const outFile = get('out'), htmlFile = get('html'), caseDir = get('case');
// 落在案件目录时，引擎输出放 数据/ 子目录：根目录留给结果（报告、海报、解读 md）
const dataDir = caseDir ? path.join(abs(caseDir), '数据') : null;
if (dataDir) { fs.mkdirSync(dataDir, { recursive: true }); }
const jsonPath = outFile || (dataDir ? path.join(dataDir, '排盘.json') : null);
const htmlPath = htmlFile || (dataDir ? path.join(dataDir, '盘面.html') : null);
const json = JSON.stringify(env, null, 1);
if (jsonPath) { fs.mkdirSync(path.dirname(abs(jsonPath)), { recursive: true }); fs.writeFileSync(abs(jsonPath), json, 'utf8'); console.error('written: ' + abs(jsonPath)); }
else console.log(json);
if (htmlPath) { fs.writeFileSync(abs(htmlPath), renderHtml(env), 'utf8'); console.error('written: ' + abs(htmlPath)); }
if (!jsonPath && !htmlPath) console.error('（未指定 --out/--html/--case，只打印了 JSON）');
