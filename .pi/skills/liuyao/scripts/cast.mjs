/**
 * 六爻 / 梅花易数统一排盘引擎（确定性算法层）
 *
 *   所有盘面事实由本脚本计算，AI 只负责解读。
 *   依赖：lunar-typescript（自动定位 dzcmemory calculator 的 node_modules）
 *
 * 用法：
 *   node .pi/skills/liuyao/scripts/cast.mjs --method=time  --at=2026-12-08T11:21 --question="某事"
 *   node .pi/skills/liuyao/scripts/cast.mjs --method=coins --at=2026-12-08T11:21 --lines=7,8,9,7,6,8 --question="某事"
 *   加 --out=path.json 落盘；--ruleset 记录流派口径（默认 meihua-time / three-coin）。
 *
 * 输入约定：
 *   --at   起卦的本地钟表时间（默认按东八区记录，不做真太阳时校正；要校正在 SKILL.md 里另议）。
 *   --lines 六个值，顺序「初爻→上爻」，6=老阴(动) 7=少阳 8=少阴 9=老阳(动)。支持多个动爻。
 */
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { jingOf, jingMeta } from './jing.mjs';
import { loadLunar } from '../../../lib/paths.mjs';
import { checkAt } from '../../../lib/check-input.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
// 路径统一走 .pi/lib/paths.mjs：引擎在 .pi/engines/，不再猜目录层级
const { Solar } = loadLunar(here);

// ── 参数 ─────────────────────────────────────────────────
const argv = process.argv.slice(2);
const get = (k, d = null) => {
  const a = argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : d;
};
const method = get('method', 'time');
const at = get('at');
const linesArg = get('lines');
const question = get('question', '');
const outFile = get('out');
const ruleset = get('ruleset', method === 'time' ? 'meihua-shuxian-time-v1' : 'three-coin-v1');

if (!['time', 'coins'].includes(method)) fail(`--method 只能是 time 或 coins，收到 ${method}`);
if (!at) fail('必须给 --at=YYYY-MM-DDTHH:MM');
const mt = at.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
if (!mt) fail('--at 格式应为 2026-12-08T11:21');
const atOk = checkAt(at);
const solar = Solar.fromYmdHms(atOk.year, atOk.month, atOk.day, atOk.hour, atOk.minute, 0);
const lunar = solar.getLunar();

function fail(msg) { console.error('[cast.mjs] ' + msg); process.exit(1); }

// ── 基础表 ───────────────────────────────────────────────
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const GAN = '甲乙丙丁戊己庚辛壬癸';
// 先天八卦数（乾1兑2离3震4巽5坎6艮7坤8），bits 自下而上，1=阳爻
const TRI = {
  1: { name: '乾', symbol: '☰', wuxing: '金', bits: [1, 1, 1] },
  2: { name: '兑', symbol: '☱', wuxing: '金', bits: [1, 1, 0] },
  3: { name: '离', symbol: '☲', wuxing: '火', bits: [1, 0, 1] },
  4: { name: '震', symbol: '☳', wuxing: '木', bits: [1, 0, 0] },
  5: { name: '巽', symbol: '☴', wuxing: '木', bits: [0, 1, 1] },
  6: { name: '坎', symbol: '☵', wuxing: '水', bits: [0, 1, 0] },
  7: { name: '艮', symbol: '☶', wuxing: '土', bits: [0, 0, 1] },
  8: { name: '坤', symbol: '☷', wuxing: '土', bits: [0, 0, 0] },
};
// 京房八宫五行
// 自检：八卦 bits 必须互不相同（旧实现曾把 兑 误写成 [0,1,1] 与 巽 撞车，现为 [1,1,0]）
if (new Set(Object.values(TRI).map((t) => t.bits.join(''))).size !== 8) throw new Error('八卦 bits 表有重复，纳甲必错');
const GONG_WUXING = { 乾: '金', 兑: '金', 离: '火', 震: '木', 巽: '木', 坎: '水', 艮: '土', 坤: '土' };
// 每宫八卦顺序：本宫(纯) → 一至五世 → 游魂 → 归魂
const NAMES = {
  乾: ['乾为天', '天风姤', '天山遁', '天地否', '风地观', '山地剥', '火地晋', '火天大有'],
  坎: ['坎为水', '水泽节', '水雷屯', '水火既济', '泽火革', '雷火丰', '地火明夷', '地水师'],
  艮: ['艮为山', '山火贲', '山天大畜', '山泽损', '火泽睽', '天泽履', '风泽中孚', '风山渐'],
  震: ['震为雷', '雷地豫', '雷水解', '雷风恒', '地风升', '水风井', '泽风大过', '泽雷随'],
  巽: ['巽为风', '风天小畜', '风火家人', '风雷益', '天雷无妄', '火雷噬嗑', '山雷颐', '山风蛊'],
  离: ['离为火', '火山旅', '火风鼎', '火水未济', '山水蒙', '风水涣', '天水讼', '天火同人'],
  坤: ['坤为地', '地雷复', '地泽临', '地天泰', '雷天大壮', '泽天夬', '水天需', '水地比'],
  兑: ['兑为泽', '泽水困', '泽地萃', '泽山咸', '水山蹇', '地山谦', '雷山小过', '雷泽归妹'],
};
const HEX = {};
for (const [gong, list] of Object.entries(NAMES)) list.forEach((name, i) => (HEX[name] = { gong, shi: i }));
// 卦名 → [上卦, 下卦]（人工校核的 64 卦结构表）
const STRUCT = {
  '乾为天': ['乾', '乾'], '天风姤': ['乾', '巽'], '天山遁': ['乾', '艮'], '天地否': ['乾', '坤'],
  '风地观': ['巽', '坤'], '山地剥': ['艮', '坤'], '火地晋': ['离', '坤'], '火天大有': ['离', '乾'],
  '坎为水': ['坎', '坎'], '水泽节': ['坎', '兑'], '水雷屯': ['坎', '震'], '水火既济': ['坎', '离'],
  '泽火革': ['兑', '离'], '雷火丰': ['震', '离'], '地火明夷': ['坤', '离'], '地水师': ['坤', '坎'],
  '艮为山': ['艮', '艮'], '山火贲': ['艮', '离'], '山天大畜': ['艮', '乾'], '山泽损': ['艮', '兑'],
  '火泽睽': ['离', '兑'], '天泽履': ['乾', '兑'], '风泽中孚': ['巽', '兑'], '风山渐': ['巽', '艮'],
  '震为雷': ['震', '震'], '雷地豫': ['震', '坤'], '雷水解': ['震', '坎'], '雷风恒': ['震', '巽'],
  '地风升': ['坤', '巽'], '水风井': ['坎', '巽'], '泽风大过': ['兑', '巽'], '泽雷随': ['兑', '震'],
  '巽为风': ['巽', '巽'], '风天小畜': ['巽', '乾'], '风火家人': ['巽', '离'], '风雷益': ['巽', '震'],
  '天雷无妄': ['乾', '震'], '火雷噬嗑': ['离', '震'], '山雷颐': ['艮', '震'], '山风蛊': ['艮', '巽'],
  '离为火': ['离', '离'], '火山旅': ['离', '艮'], '火风鼎': ['离', '巽'], '火水未济': ['离', '坎'],
  '山水蒙': ['艮', '坎'], '风水涣': ['巽', '坎'], '天水讼': ['乾', '坎'], '天火同人': ['乾', '离'],
  '坤为地': ['坤', '坤'], '地雷复': ['坤', '震'], '地泽临': ['坤', '兑'], '地天泰': ['坤', '乾'],
  '雷天大壮': ['震', '乾'], '泽天夬': ['兑', '乾'], '水天需': ['坎', '乾'], '水地比': ['坎', '坤'],
  '兑为泽': ['兑', '兑'], '泽水困': ['兑', '坎'], '泽地萃': ['兑', '坤'], '泽山咸': ['兑', '艮'],
  '水山蹇': ['坎', '艮'], '地山谦': ['坤', '艮'], '雷山小过': ['震', '艮'], '雷泽归妹': ['震', '兑'],
};
// 纳甲：乾甲壬 坤乙癸（内外不同），余卦单干；zhi 为初爻→上爻六支
const NAJIA = {
  乾: { gan: '甲壬', zhi: ['子', '寅', '辰', '午', '申', '戌'] },
  震: { gan: '庚', zhi: ['子', '寅', '辰', '午', '申', '戌'] },
  坎: { gan: '戊', zhi: ['寅', '辰', '午', '申', '戌', '子'] },
  艮: { gan: '丙', zhi: ['辰', '午', '申', '戌', '子', '寅'] },
  坤: { gan: '乙癸', zhi: ['未', '巳', '卯', '丑', '亥', '酉'] },
  巽: { gan: '辛', zhi: ['丑', '亥', '酉', '未', '巳', '卯'] },
  离: { gan: '己', zhi: ['卯', '丑', '亥', '酉', '未', '巳'] },
  兑: { gan: '丁', zhi: ['巳', '卯', '丑', '亥', '酉', '未'] },
};
const WX_OF_ZHI = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
const LIUCHONG = { 子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅', 卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳' };
const LIUHE = { 子: '丑', 丑: '子', 寅: '亥', 亥: '寅', 卯: '戌', 戌: '卯', 辰: '酉', 酉: '辰', 巳: '申', 申: '巳', 午: '未', 未: '午' };
const SANHE = { 水: ['申', '子', '辰'], 火: ['寅', '午', '戌'], 金: ['巳', '酉', '丑'], 木: ['亥', '卯', '未'] };
// 六神起于日干
const LIUSHEN_BASE = { 甲: '青龙', 乙: '青龙', 丙: '朱雀', 丁: '朱雀', 戊: '勾陈', 己: '螣蛇', 庚: '白虎', 辛: '白虎', 壬: '玄武', 癸: '玄武' };
const LS_ORDER = ['青龙', '朱雀', '勾陈', '螣蛇', '白虎', '玄武'];
// 世爻位（本宫/一至五世/游魂/归魂）
const SHI_POS = [6, 1, 2, 3, 4, 5, 4, 3];

const GONG_SEQ = ['本宫卦', '一世卦', '二世卦', '三世卦', '四世卦', '五世卦', '游魂卦', '归魂卦'];
const qin = (mine, other) => {
  if (other === mine) return '兄弟';
  if (SHENG[other] === mine) return '父母';
  if (SHENG[mine] === other) return '子孙';
  if (KE[mine] === other) return '妻财';
  if (KE[other] === mine) return '官鬼';
  return '?';
};
// 月建/日辰对爻五行的作用：同旺、我生相、生我休、我克囚、克我死（以月日为「我」）
function state(wx, ref) {
  if (wx === ref) return '旺';
  if (SHENG[ref] === wx) return '相';
  if (SHENG[wx] === ref) return '休';
  if (KE[ref] === wx) return '囚';
  if (KE[wx] === ref) return '死';
  return '?';
}
const triByBits = (bits) => Object.values(TRI).find((t) => t.bits.join('') === bits.join(''));
const nameOf = (bits) => {
  const up = triByBits(bits.slice(3)).name, low = triByBits(bits.slice(0, 3)).name;
  return Object.keys(STRUCT).find((k) => STRUCT[k][0] === up && STRUCT[k][1] === low);
};
function dress(bits, gongName) {
  const mine = GONG_WUXING[gongName];
  const upTri = triByBits(bits.slice(3)), lowTri = triByBits(bits.slice(0, 3));
  const rows = [];
  for (let i = 0; i < 6; i++) {
    const isOuter = i >= 3;
    const cfg = NAJIA[(isOuter ? upTri : lowTri).name];
    const gan = cfg.gan.length === 1 ? cfg.gan : cfg.gan[isOuter ? 1 : 0];
    const zhi = cfg.zhi[i];
    rows.push({ 位: i + 1, 阴阳: bits[i] ? '阳' : '阴', 爻辰: gan + zhi, 支: zhi, 五行: WX_OF_ZHI[zhi], 六亲: qin(mine, WX_OF_ZHI[zhi]) });
  }
  return rows;
}

// ── 1. 起卦 ─────────────────────────────────────────────
const mod8 = (a) => (a % 8 === 0 ? 8 : a % 8);
const mod6 = (a) => (a % 6 === 0 ? 6 : a % 6);
let casting, bits, movingLines, nums = null;

if (method === 'time') {
  // 梅花年月日时取数：年支数+月+日 为上卦；再加时支数为下卦；总数除六取余为动爻
  const yearZhiIdx = ZHI.indexOf(lunar.getYearInGanZhiByLiChun().charAt(1));
  const lunarMonth = lunar.getMonth();          // 正数常月，负数闰月
  const lunarDay = lunar.getDay();
  const hourZhiIdx = ZHI.indexOf(lunar.getTimeZhi());
  const nYear = yearZhiIdx + 1, nMonth = Math.abs(lunarMonth), nDay = lunarDay, nHour = hourZhiIdx + 1;
  const upperNum = mod8(nYear + nMonth + nDay);
  const lowerNum = mod8(nYear + nMonth + nDay + nHour);
  const mv = mod6(nYear + nMonth + nDay + nHour);
  nums = { 年支数: nYear, 月数: nMonth, 日数: nDay, 时支数: nHour, 上卦数: upperNum, 下卦数: lowerNum, 动爻: mv, 闰月: lunarMonth < 0 ? `闰${lunarMonth}` : '' };
  bits = [...TRI[lowerNum].bits, ...TRI[upperNum].bits];
  movingLines = [mv];
  casting = '梅花易数·年月日时取数（时间卦）';
} else {
  if (!linesArg) fail('--method=coins 必须给 --lines=7,8,9,7,6,8（初爻至上爻）');
  const vals = linesArg.split(',').map((x) => Number(x.trim()));
  if (vals.length !== 6 || vals.some((v) => ![6, 7, 8, 9].includes(v))) fail('--lines 必须是六个值，每个只能是 6/7/8/9');
  bits = vals.map((v) => (v === 7 || v === 9 ? 1 : 0));
  movingLines = vals.map((v, i) => (v === 6 || v === 9 ? i + 1 : 0)).filter(Boolean);
  nums = { 六爻原数_初至上: vals };
  casting = '六爻·三枚钱摇卦（手动报数）';
}
const bitsMoved = bits.map((b, i) => (movingLines.includes(i + 1) ? 1 - b : b));
const bitsCuo = bits.map((b) => 1 - b);            // 错卦：六爻全变
const bitsZong = [...bits].reverse();              // 综卦：上下颠倒
const huBits = [bits[1], bits[2], bits[3], bits[2], bits[3], bits[4]]; // 下互 2-4 爻，上互 3-5 爻

const benName = nameOf(bits);
const bianName = nameOf(bitsMoved);
const huName = nameOf(huBits);
const gongOfBen = HEX[benName].gong;
const shiIdx = SHI_POS[HEX[benName].shi];

// ── 2. 历法层 ────────────────────────────────────────────
const dayGan = lunar.getDayGan(), dayZhi = lunar.getDayZhi();
const monthZhi = lunar.getMonthZhi();
const monthWx = WX_OF_ZHI[monthZhi], dayWx = WX_OF_ZHI[dayZhi];
const xun = lunar.getDayXun();           // 日旬，如 甲子
const xunkong = lunar.getDayXunKong();   // 旬空两支，如 戌亥
const start = LS_ORDER.indexOf(LIUSHEN_BASE[dayGan]);
const liushen = [0, 1, 2, 3, 4, 5].map((i) => LS_ORDER[(start + i) % 6]);

// ── 3. 装卦 + 断卦要素 ───────────────────────────────────
const rows = dress(bits, gongOfBen);
const zhiSet = rows.map((r) => r.支);
rows.forEach((r, i) => {
  r.六神 = liushen[i];
  r.世应 = i + 1 === shiIdx ? '世' : i + 1 === ((shiIdx + 2) % 6) + 1 ? '应' : '';
  r.动爻 = movingLines.includes(i + 1) ? (r.阴阳 === '阳' ? '○动(老阳)' : '×动(老阴)') : '';
  r.月建 = state(r.五行, monthWx);
  r.日辰 = state(r.五行, dayWx);
  r.旬空 = xunkong.includes(r.支) ? '空' : '';
  const chongDay = LIUCHONG[dayZhi] === r.支;
  const chongMonth = LIUCHONG[monthZhi] === r.支;
  if (chongMonth) r.月破 = '月破';
  if (chongDay) r.冲态 = (r.日辰 === '旺' || r.日辰 === '相') ? (movingLines.includes(i + 1) ? '动而逢冲' : '暗动(旺相逢冲)') : '日破(衰绝逢冲)';
  r.日合 = LIUHE[dayZhi] === r.支 ? '合日' : '';
});
// 动爻化出之支（变卦同位）
const bianRows = dress(bitsMoved, HEX[bianName].gong);
rows.forEach((r) => { if (movingLines.includes(r.位)) r.变爻 = bianRows[r.位 - 1].爻辰; });

// 三合局：卦中（含动爻化出）三支齐全则标注
const pool = [...zhiSet, ...rows.filter((r) => r.变爻).map((r) => r.变爻[1])];
const 三合 = Object.entries(SANHE).filter(([, z]) => z.every((x) => pool.includes(x))).map(([k, z]) => `${k}局(${z.join('')})`);
// 六冲/六合卦：按纳支位置关系推导（初四、二五、三上 全冲=六冲；全合=六合）
let nChong = 0, nHe = 0;
for (let i = 0; i < 3; i++) {
  if (LIUCHONG[rows[i].支] === rows[i + 3].支) nChong++;
  if (LIUHE[rows[i].支] === rows[i + 3].支) nHe++;
}
const 卦体 = nChong === 3 ? '六冲卦' : nHe === 3 ? '六合卦' : '';

// 伏神：本卦缺的六亲，取本宫首卦（上=下=宫名）同六亲之爻，伏于同位数之下
const gongTri = Object.values(TRI).find((t) => t.name === gongOfBen);
const benGongRows = dress([...gongTri.bits, ...gongTri.bits], gongOfBen);
const present = new Set(rows.map((r) => r.六亲));
const 伏神 = [];
for (const need of ['父母', '兄弟', '子孙', '妻财', '官鬼']) {
  if (present.has(need)) continue;
  const idx = benGongRows.findIndex((r) => r.六亲 === need);
  if (idx < 0) continue;
  const fly = rows[idx];
  const fEl = WX_OF_ZHI[fly.支], vEl = WX_OF_ZHI[benGongRows[idx].支];
  let rel;
  if (SHENG[fEl] === vEl) rel = '飞来生伏，伏易出';
  else if (SHENG[vEl] === fEl) rel = '伏去生飞，泄气';
  else if (KE[fEl] === vEl) rel = '飞克伏，伏难出';
  else if (KE[vEl] === fEl) rel = '伏克飞，出必快';
  else rel = '飞伏比和';
  伏神.push({ 六亲: need, 伏神: benGongRows[idx].爻辰, 伏于第几爻: idx + 1, 飞神: fly.爻辰, 关系: rel });
}

// ── 经文层（卦辞 / 爻辞，来自维基文库抓取件；查不到就留 null，绝不用模型记忆补）──
const jing = (bs) => { const j = jingOf(bs); return j ? { 经文卦名: j.卦名, 序: j.序, 卦辞: j.卦辞, 爻: j.爻 } : null; };
const benJing = jingOf(bits);
const 经文 = {
  来源: jingMeta(),
  本卦: jing(bits),
  互卦: jing(huBits),
  变卦: jing(bitsMoved),
  当动之爻: benJing ? movingLines.map((i) => ({ 位: i, 爻题: benJing.爻[i - 1].爻题, 爻辞: benJing.爻[i - 1].爻辞 })) : [],
};

const out = {
  system: 'liuyao',
  schema_version: 1,
  engine: { name: 'liuyao/scripts/cast.mjs', lang: 'node+typescript-lunar', calendar_lib: 'lunar-typescript', ruleset },
  calculation_status: 'complete',
  起卦方式: casting,
  起卦时间: {
    输入: at, 时间标准: '本地钟表时间（未做真太阳时/经度校正）',
    公历: solar.toFullString(), 农历: lunar.toFullString(),
    四柱: {
      年: lunar.getYearInGanZhiByLiChun(), 月: lunar.getMonthInGanZhi(),
      日: lunar.getDayInGanZhi(), 时: lunar.getTimeInGanZhi(),
    },
  },
  所问之事: question,
  取数: nums,
  月建: `${lunar.getMonthInGanZhi()}（${monthZhi}·${monthWx}）`,
  日辰: `${lunar.getDayInGanZhi()}（${dayZhi}·${dayWx}）`,
  日旬: xun, 旬空: xunkong,
  本卦: { 卦名: benName, 八宫: gongOfBen, 宫五行: GONG_WUXING[gongOfBen], 世爻位: shiIdx, 卦体: 卦体,
          八宫序: GONG_SEQ[HEX[benName].shi], 世卦: HEX[benName].shi },
  互卦: { 卦名: huName },
  变卦: { 卦名: bianName, 八宫: HEX[bianName].gong, 动爻: movingLines },
  错卦: { 卦名: nameOf(bitsCuo) },
  综卦: { 卦名: nameOf(bitsZong) },
  三合局: 三合,
  经文,
  六爻: rows,
  伏神,
  变卦爻: bianRows,
  互卦爻: dress(huBits, HEX[huName]?.gong || gongOfBen),
  未计算: ['应期定量规则', '进神退神', '墓库（辰戌丑未入库细分）', '卦身', '太岁作用', '真太阳时校正'],
};

const json = JSON.stringify(out, null, 1);
if (outFile) { fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true }); fs.writeFileSync(outFile, json, 'utf8'); console.error('[cast.mjs] written: ' + outFile); }
else console.log(json);
