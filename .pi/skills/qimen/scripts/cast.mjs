/**
 * 奇门遁甲（时家）排盘封装
 *
 *   盘面事实全部来自第三方 MIT 引擎 qimen-dunjia，本脚本只做参数化、结构整形与出处去重。
 *   禁止模型自己填九宫。
 *
 * 用法：
 *   node .pi/skills/qimen-dunjia/scripts/cast.mjs --at=2026-12-10T09:30 --question="某事"
 *   node .pi/skills/qimen-dunjia/scripts/cast.mjs --at=2026-12-10T09:30 --method=符头 --night-zi=當日
 *   加 --out=占事/xxx/qimen.json 落盘
 *
 * --method 拆补（默认，按节气交接时刻顺推三元） | 符头（按日柱旬首定元，含超神接气置闰）
 */
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { qimenEngine } from '../../../lib/paths.mjs';
import { checkAt } from '../../../lib/check-input.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const QM = qimenEngine(here);

const pkg = { version: QM.version, license: QM.license };
const qm = await import(pathToFileURL(QM.entry));

function pathToFileURL(p) { return new URL('file:///' + p.replace(/\\/g, '/')); }

// ── 参数 ─────────────────────────────────────────────────
const argv = process.argv.slice(2);
const get = (k, d = null) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const at = get('at');
const methodRaw = get('method', '拆补');
const nightZi = get('night-zi', '次日');
const question = get('question', '');
const outFile = get('out');
if (!at) fail('必须给 --at=YYYY-MM-DDTHH:MM');
const mt = at.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
if (!mt) fail('--at 格式应为 2026-12-10T09:30');
const atOk = checkAt(at);
const METHOD = { 拆补: '拆補', 拆補: '拆補', 符头: '符頭', 符頭: '符頭', futou: '符頭', chaibu: '拆補' };
const ruleset = METHOD[methodRaw];
if (!ruleset) fail(`--method 只能是 拆补 或 符头，收到 ${methodRaw}`);
const NZ = { 次日: '次日', 当日: '當日', 當日: '當日' };
if (!NZ[nightZi]) fail('--night-zi 只能是 次日 或 当日');

function fail(msg) { console.error('[qimen cast.mjs] ' + msg); process.exit(1); }

// ── 排盘 ─────────────────────────────────────────────────
// 引擎按时辰起盘，分钟不参与定局（见输出 limitations）
const dt = String(atOk.year).padStart(4, '0') + String(atOk.month).padStart(2, '0') + String(atOk.day).padStart(2, '0') + String(atOk.hour).padStart(2, '0');
const chart = qm.generateChartByDatetime(dt, { 定局法: ruleset, 夜子時: NZ[nightZi] });
const o = qm.chartToObject(chart);
const patterns = qm.detectPatterns(o);
const vigor = qm.assessVigor(o);

// 出处去重：同一句古籍原文只存一次，格局项改为引用 id
const refs = [];
const refIndex = new Map();
const refId = (r) => {
  const key = `${r.書}|${r.篇 || ''}|${r.文}`;
  if (!refIndex.has(key)) { const id = `R${refs.length + 1}`; refIndex.set(key, id); refs.push({ id, 書: r.書, 篇: r.篇 || '', 文: r.文 }); }
  return refIndex.get(key);
};
const slim = (arr) => arr.map((p) => ({
  类: p.類, 格: p.格, 吉凶: p.吉凶, 宫: p.宮, 细节: p.細節,
  关系: p.關係, 主客: p.主客, 出处: (p.出處 || []).map(refId),
})).filter((p) => p.格);

// 九宫：引擎数组序 = 巽4 离9 坤2 震3 中5 兑7 艮8 坎1 乾6
const LUOSHU = [4, 9, 2, 3, 5, 7, 8, 1, 6];
// 字段辨析（引擎数组均按宫位序）：'九宮'=飞星紫白序，'原星'=本宫九星，'九星'=值符转后的临宫九星
const palaces = LUOSHU.map((num, i) => ({
  宫数: num, 宫名: o['方位'][i],
  本宫九星: o['原星'][i], 临宫九星: o['九星'][i], 飞星: o['九宮'][i],
  地盘: o['地盤'][i], 天盘: o['天盤'][i],
  本宫八门: o['地門'][i], 临宫八门: o['天門'][i],
  八神: o['八神'][i],
}));

const out = {
  system: 'qimen-dunjia',
  schema_version: 1,
  engine: {
    name: 'qimen-dunjia', version: pkg.version, license: pkg.license,
    repo: (pkg.repository && pkg.repository.url) || '', calendar_lib: 'lunar-javascript',
    wrapper: '.pi/skills/qimen-dunjia/scripts/cast.mjs',
  },
  calculation_status: 'complete',
  起盘方式: '时家奇门（转盘）',
  ruleset: ruleset === '拆補' ? 'qimen-chaibu-v1' : 'qimen-futou-v1',
  定局法: ruleset,
  输入: {
    起盘时间: at, 所问之事: question, 时区: 'UTC+8 墙上时钟',
    夜子时日柱: NZ[nightZi], 精度: '引擎按小时起盘，分钟不参与定局',
  },
  四柱: { 年: o['年柱'], 月: o['月柱'], 日: o['日柱'], 时: o['時柱'] },
  定局: {
    节气: o['節氣'], 三元: o['三元'], 阴遁阳遁: o['陰陽'], 局数: o['局數'],
    旬首: o['旬首'], 符首: o['符首'], 值符: o['值符'], 值符落宫: o['值符落宮'],
    值使: o['值使'], 值使落宫: o['值使落宮'], 飞步: o['飛步'], 天禽寄宫: o['天禽寄宮'],
    节后天数: o['節後天數'], 符头: o['符頭'], 上元符头: o['上元符頭'],
    超接: o['超接'], 超接天数: o['超接天數'], 闰局: o['閏局'], 夜子时: o['落於夜子時'],
  },
  九宫: palaces,
  旬空孤虚: {
    日旬空: o['日旬空'], 时旬空: o['時旬空'], 年旬空: o['年旬空'], 月旬空: o['月旬空'],
    日孤虚: o['日孤虛'], 时孤虚: o['時孤虛'],
  },
  格局: slim(patterns),
  旺相:  vigor,
  时间基准: o['時間基準'],
  历法基准: o['曆法基準'],
  出处: refs,
  未计算: ['阴盘奇门（道阴盘/飞盘）', '年家·月家奇门', '真太阳时与经度校正', '夏令时校正', '分钟级节气交接判定', '年命宫细则', '择日生肖冲克过滤'],
  口径提醒: [
    '拆补与符头两种定局法在节气边缘日期会给出不同局数，本报告只能用其中一种，不得混用两盘的星门。',
    '节气时刻依东经120度标准时（引擎自陈），本仓库未做真太阳时校正；出生地经度差大时局数可能变。',
    '1645 年（时宪历行用）以前的日期，三元与局数未必与当时历书相合。',
  ],
};

const json = JSON.stringify(out, null, 1);
if (outFile) { fs.mkdirSync(path.dirname(outFile), { recursive: true }); fs.writeFileSync(outFile, json, 'utf8'); console.error('[qimen cast.mjs] written: ' + outFile); }
else console.log(json);
