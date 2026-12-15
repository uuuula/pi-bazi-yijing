/**
 * hepan.mjs —— 合婚/合盘（两盘跨盘关系计算，确定性）
 *
 * 只算事实：日主生克十神、五行互补、跨盘天干与地支关系矩阵、位置权重。
 * 不做吉凶断言（「必合/必散」这类话不归这里），结论由解读层按 references/hepan.md 写。
 *
 * 用法：
 *   node .pi/skills/bazi/scripts/hepan.mjs --a=案例/命例/A/命盘.json --b=案例/命例/B/命盘.json
 *   node .pi/skills/bazi/scripts/hepan.mjs --a-pillars=乙丑,戊寅,庚寅,丁丑 --b-pillars=乙丑,戊寅,戊子,丙辰
 *   加 --out=合婚盘.json 落盘；不给则打印 JSON
 *
 * 关系表口径：《渊海子平》《三命通会》通行的六合/三合/六冲/六害/三刑/相破，
 * 流派异表（如以「破」不取者）在输出里注明，不在本脚本里二选一。
 */
import fs from 'fs';
import path from 'path';
import { fail } from '../../../lib/check-input.mjs';

const argv = process.argv.slice(2);
const get = (k, d = null) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const has = (k) => argv.includes(`--${k}`);

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const GAN_WX = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
const ZHI_WX = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
const PILLARS = ['year', 'month', 'day', 'hour'];
const PILLAR_CN = { year: '年', month: '月', day: '日', hour: '时' };

// ── 关系表 ────────────────────────────────────────────────
const LIU_HE = [['子', '丑'], ['寅', '亥'], ['卯', '戌'], ['辰', '酉'], ['巳', '申'], ['午', '未']];
const LIU_CHONG = [['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']];
const LIU_HAI = [['子', '未'], ['丑', '午'], ['寅', '巳'], ['卯', '辰'], ['申', '亥'], ['酉', '戌']];
const LIU_PO = [['子', '酉'], ['卯', '午'], ['辰', '丑'], ['未', '戌'], ['寅', '亥'], ['巳', '申']];
const SAN_HE = [
  { zhi: ['申', '子', '辰'], wx: '水' }, { zhi: ['亥', '卯', '未'], wx: '木' },
  { zhi: ['寅', '午', '戌'], wx: '火' }, { zhi: ['巳', '酉', '丑'], wx: '金' },
];
const XING = [
  { zhi: ['子', '卯'], name: '无礼之刑' },
  { zhi: ['寅', '巳', '申'], name: '无恩之刑' },
  { zhi: ['丑', '戌', '未'], name: '恃势之刑' },
];
const SELF_XING = ['辰', '午', '酉', '亥'];
const GAN_HE = [['甲', '己'], ['乙', '庚'], ['丙', '辛'], ['丁', '壬'], ['戊', '癸']];
const GAN_CHONG = [['甲', '庚'], ['乙', '辛'], ['丙', '壬'], ['丁', '癸']];

const pairIn = (a, b, table) => table.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

function zhiRelations(a, b) {
  const out = [];
  if (pairIn(a, b, LIU_HE)) out.push('六合');
  if (pairIn(a, b, LIU_CHONG)) out.push('六冲');
  if (pairIn(a, b, LIU_HAI)) out.push('六害');
  if (pairIn(a, b, LIU_PO)) out.push('相破');
  for (const x of XING) if (a !== b && x.zhi.includes(a) && x.zhi.includes(b)) out.push('相刑(' + x.name + ')');
  if (a === b && SELF_XING.includes(a)) out.push('自刑');
  // 跨盘"半合"：两支同处一个三合局且非同类
  for (const s of SAN_HE) if (a !== b && s.zhi.includes(a) && s.zhi.includes(b)) out.push(`半合(${s.wx}局)`);
  return out;
}

function ganRelations(a, b) {
  const out = [];
  if (pairIn(a, b, GAN_HE)) out.push('天干五合');
  if (pairIn(a, b, GAN_CHONG)) out.push('天干相冲');
  return out;
}

/** 十神：以 dayMaster 为我，看 targetGan */
function shiShen(dayMaster, targetGan) {
  const me = GAN_WX[dayMaster], it = GAN_WX[targetGan];
  const same = GAN.indexOf(dayMaster) % 2 === GAN.indexOf(targetGan) % 2;
  if (me === it) return same ? '比肩' : '劫财';
  if (SHENG[me] === it) return same ? '食神' : '伤官';
  if (KE[me] === it) return same ? '偏财' : '正财';
  if (KE[it] === me) return same ? '七杀' : '正官';
  if (SHENG[it] === me) return same ? '偏印' : '正印';
  return '未知';
}

/** 日主关系：谁生谁、谁克谁 */
function dayMasterRelation(a, b) {
  const wa = GAN_WX[a], wb = GAN_WX[b];
  let rel;
  if (wa === wb) rel = '同气（比劫）';
  else if (SHENG[wa] === wb) rel = `${a} 生 ${b}（A 供 B）`;
  else if (SHENG[wb] === wa) rel = `${b} 生 ${a}（B 供 A）`;
  else if (KE[wa] === wb) rel = `${a} 克 ${b}（A 制 B）`;
  else if (KE[wb] === wa) rel = `${b} 克 ${a}（B 制 A）`;
  else rel = '无直接生克';
  return { 关系: rel, A看B: shiShen(a, b), B看A: shiShen(b, a) };
}

/** 位置权重：以关系亲密度定权（日-日最重） */
const WEIGHT = {
  'day|day': 3, 'day|month': 2, 'month|day': 2, 'month|month': 2,
  'year|year': 1.5, 'year|month': 1.2, 'month|year': 1.2,
  'hour|hour': 1, 'day|year': 1, 'year|day': 1, 'day|hour': 1, 'hour|day': 1,
};
const weightOf = (pa, pb) => WEIGHT[`${pa}|${pb}`] ?? 1;

/** 从 命盘.json / 排盘.json 里取四柱 + 五行统计（同时兼容 TS 引擎与 bazi-solar） */
function readChart(p) {
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  const b = j.bazi || j.data?.bazi;
  if (b?.siZhu) {
    const s = b.siZhu;
    const pillars = Object.fromEntries(PILLARS.map((k) => [k, s[k].gan + s[k].zhi]));
    const en = b.enrichment || j.data?.bazi?.enrichment || {};
    return {
      who: p,
      gender: b.birthInfo?.gender || '',
      birth: b.birthInfo ? `${b.birthInfo.year}-${b.birthInfo.month}-${b.birthInfo.day} ${String(b.birthInfo.hour).padStart(2, '0')}:${String(b.birthInfo.minute || 0).padStart(2, '0')}` : '',
      pillars,
      dayMaster: s.day.gan,
      dayunStart: b.dayunStart ?? null,
      yueLing: en.旺衰?.verdict || null,
      geju: en.格局?.primary || null,
      tiaohou: en.调候用神 || [],
      wuxing: en.五行统计?.withCangGan || en.五行统计 || {},
    };
  }
  const oc = j.original_chart || j.data?.original_chart;
  if (oc?.day_pillar?.tian_gan?.value) {
    const ic = j.input_confirmed || j.data?.input_confirmed || {};
    const lc = j.life_cycle || j.data?.life_cycle || {};
    const pillars = Object.fromEntries(PILLARS.map((k) => {
      const col = oc[`${k}_pillar`];
      return [k, (col?.tian_gan?.value || '') + (col?.di_zhi?.value || '')];
    }));
    const wuxing = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    for (const k of PILLARS) {
      const g = pillars[k][0], z = pillars[k][1];
      if (GAN_WX[g]) wuxing[GAN_WX[g]] += 1;
      if (ZHI_WX[z]) wuxing[ZHI_WX[z]] += 1;
    }
    return {
      who: p,
      gender: ic.gender || '',
      birth: ic.solar_datetime_corrected || ic.solar_datetime_original || '',
      pillars,
      dayMaster: pillars.day[0],
      dayunStart: lc.qi_yun_age ?? null,
      yueLing: null,
      geju: null,
      tiaohou: [],
      wuxing,
    };
  }
  fail(`${p} 里没有可识别的四柱字段（需 TS 引擎 bazi.siZhu 或 bazi-solar original_chart）`);
}

/** 从 --x-pillars=甲子,乙丑,… 取四柱（专业模式，不做历法校验） */
function readPillars(str, who) {
  const arr = String(str).split(',').map((x) => x.trim());
  if (arr.length !== 4 || arr.some((x) => !/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(x))) {
    fail(`${who} 四柱要四个干支，逗号分隔：乙丑,戊寅,庚寅,丁丑`);
  }
  const pillars = Object.fromEntries(PILLARS.map((k, i) => [k, arr[i]]));
  return { who, gender: '', birth: '', pillars, dayMaster: arr[2][0], dayunStart: null, yueLing: null, geju: null, tiaohou: [], wuxing: {} };
}

// ── 输入 ─────────────────────────────────────────────────
const aPath = get('a'), bPath = get('b');
const aP = get('a-pillars'), bP = get('b-pillars');
if ((!aPath || !bPath) && (!aP || !bP)) {
  fail('用法：--a=命盘.json --b=命盘.json  或  --a-pillars=四柱 --b-pillars=四柱');
}
if ((aPath && !fs.existsSync(aPath)) || (bPath && !fs.existsSync(bPath))) {
  fail('找不到 命盘.json：' + (aPath && !fs.existsSync(aPath) ? aPath : bPath));
}
const A = aPath ? readChart(aPath) : readPillars(aP, 'A');
const B = bPath ? readChart(bPath) : readPillars(bP, 'B');

// ── 计算 ─────────────────────────────────────────────────
const dm = dayMasterRelation(A.dayMaster, B.dayMaster);

// 跨盘天干
const ganPairs = [];
for (const pa of PILLARS) for (const pb of PILLARS) {
  const ga = A.pillars[pa][0], gb = B.pillars[pb][0];
  const rels = ganRelations(ga, gb);
  if (rels.length) ganPairs.push({ A: `${PILLAR_CN[pa]}${ga}`, B: `${PILLAR_CN[pb]}${gb}`, 关系: rels, 权重: weightOf(pa, pb) });
}

// 跨盘地支
const zhiPairs = [];
const tally = {};
for (const pa of PILLARS) for (const pb of PILLARS) {
  const za = A.pillars[pa][1], zb = B.pillars[pb][1];
  const rels = zhiRelations(za, zb);
  if (!rels.length) continue;
  const w = weightOf(pa, pb);
  zhiPairs.push({ A: `${PILLAR_CN[pa]}${za}`, B: `${PILLAR_CN[pb]}${zb}`, 关系: rels, 权重: w });
  for (const r of rels) tally[r] = (tally[r] || 0) + w;
}
zhiPairs.sort((x, y) => y.权重 - x.权重);

// 五行互补：一方的旺元素是否正是对方调候/所需
const WX = ['木', '火', '土', '金', '水'];
const r1 = (x) => Math.round((+x || 0) * 10) / 10;   // 含藏干统计是浮点，保留一位
const wxTable = WX.map((k) => ({ 五行: k, A: r1(A.wuxing[k]), B: r1(B.wuxing[k]) }));
// 调候用神给的是天干，先换成五行，再查对方盘里有没有这一类
const ganToWx = (g) => GAN_WX[String(g).slice(0, 1)] || g;
const complement = [];
for (const g of A.tiaohou) {
  const k = ganToWx(g);
  if ((+B.wuxing[k] || 0) > 0) complement.push(`B 有${k}（${r1(B.wuxing[k])}），正合 A 的调候 ${g}`);
}
for (const g of B.tiaohou) {
  const k = ganToWx(g);
  if ((+A.wuxing[k] || 0) > 0) complement.push(`A 有${k}（${r1(A.wuxing[k])}），正合 B 的调候 ${g}`);
}
const wxMax = (w) => {
  const vals = WX.map((k) => +w[k] || 0);
  if (vals.every((v) => v <= 0)) return null;
  return WX.reduce((m, k) => (+w[k] || 0) > (+w[m] || 0) ? k : m, WX[0]);
};
const bothStrong = [];
for (const k of WX) if ((+A.wuxing[k] || 0) >= 2 && (+B.wuxing[k] || 0) >= 2) bothStrong.push(k);

const data = {
  双方: {
    A: { 四柱: Object.values(A.pillars).join(' '), 日主: A.dayMaster, 性别: A.gender, 生: A.birth, 格局: A.geju, 旺衰: A.yueLing, 调候: A.tiaohou, 最旺: wxMax(A.wuxing) },
    B: { 四柱: Object.values(B.pillars).join(' '), 日主: B.dayMaster, 性别: B.gender, 生: B.birth, 格局: B.geju, 旺衰: B.yueLing, 调候: B.tiaohou, 最旺: wxMax(B.wuxing) },
  },
  日主关系: dm,
  五行互补: { 对照表: wxTable, 互补点: complement, 双方同旺: bothStrong },
  跨盘天干: { 合计: ganPairs.length, 明细: ganPairs },
  跨盘地支: { 合计: zhiPairs.length, 加权统计: tally, 明细: zhiPairs },
  位置权重口径: '日-日 3 · 日-月 2 · 月-月 2 · 年-年 1.5 · 时-时 1 · 其余 1',
};

const APathLabel = (p, raw) => (p ? p : `四柱 ${raw}`);

const env = {
  system: 'hepan',
  schema_version: 1,
  engine: { name: 'bazi/scripts/hepan.mjs', lang: 'node', ruleset: 'hepan-cross-chart-v1' },
  calculation_status: 'complete',
  generated_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
  inputs: { A: APathLabel(aPath, aP), B: APathLabel(bPath, bP) },
  data,
  notes: [
    '关系表取通行本：地支六合/六冲/六害/相破/三刑/自刑/半合，天干五合/相冲。有三合缺一为「半合」，不等于三合局成立。',
    '位置权重是本脚本的口径（日支为配偶宫故最重），不是古籍原文；解读时按需说明。',
    '本脚本只算两盘之间的确定关系，不判吉凶、不算婚期；时辰不确定时支结论要降置信度。',
    '神煞层面的合婚（红鸾天喜、孤辰寡宿等）请另跑 shensha.mjs，两边不混。',
  ],
};

const json = JSON.stringify(env, null, 1);
const outFile = get('out');
if (outFile) { fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true }); fs.writeFileSync(outFile, json, 'utf8'); console.error('written: ' + outFile); }
else console.log(json);