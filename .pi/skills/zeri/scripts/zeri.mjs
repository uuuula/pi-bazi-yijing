#!/usr/bin/env node
/**
 * 择日择时（日课）引擎：给定日期区间与事由，逐日算出通书事实并按规则打分。
 *
 *   node .pi/skills/zeri/scripts/zeri.mjs --from=2027-03-01 --to=2027-03-31 --event=签约 \
 *        --use=水,木 --birth=案例/命例/19900101-张某/命盘.json --out=案例/占事/20261211-择日
 *
 * 铁律：所有干支、建除、黄黑道、二十八宿、宜忌、冲煞、彭祖百忌都由 lunar-typescript 算；
 *      四离四绝、杨公忌、三娘煞、十恶大败、天赦、月破、岁破按 references/rules.md 的固定表算。
 *      本脚本不判断「吉凶好坏」，只给「命中哪条规则、扣加分多少」，结论由解读层写。
 */
import fs from 'fs';
import path from 'path';
import { loadLunar } from '../../../lib/paths.mjs';
import { fail as die, checkYmdHms } from '../../../lib/check-input.mjs';
const argv = process.argv.slice(2);
const get = (k, d = '') => {
  const hit = argv.find((a) => a.startsWith(`--${k}=`));
  return hit ? hit.slice(k.length + 3) : d;
};
const getMulti = (k) => argv.filter((a) => a.startsWith(`--${k}=`)).map((a) => a.slice(k.length + 3))
  .flatMap((v) => v.split(/[,，]/)).map((s) => s.trim()).filter(Boolean);

// ── 事由 → 通书宜词 / 建除偏好 ────────────────────────────────
const EVENTS = {
  出行: { 宜: ['出行'], 忌: ['出行'], 建除: ['建', '满', '成', '开'] },
  签约: { 宜: ['立券', '交易', '纳财'], 忌: ['立券', '交易'], 建除: ['定', '成', '开'] },
  谈判: { 宜: ['会亲友', '开市', '交易'], 忌: ['词讼'], 建除: ['定', '成'] },
  面试: { 宜: ['赴任', '出行', '谒贵'], 忌: ['赴任'], 建除: ['建', '满', '成', '开'] },
  婚嫁: { 宜: ['嫁娶', '纳采', '订盟'], 忌: ['嫁娶'], 建除: ['定', '成', '危', '开'] },
  入宅: { 宜: ['入宅', '移徙', '安床'], 忌: ['入宅', '移徙'], 建除: ['定', '成', '开'] },
  动土: { 宜: ['动土', '修造', '竖柱', '上梁'], 忌: ['动土', '修造'], 建除: ['定', '成', '开'] },
  开市: { 宜: ['开市', '交易', '立券', '纳财'], 忌: ['开市'], 建除: ['满', '成', '开'] },
  求医: { 宜: ['求医', '治病', '解除'], 忌: ['求医', '治病'], 建除: ['除', '破', '开'] },
  诉讼: { 宜: ['词讼'], 忌: ['词讼'], 建除: ['定', '成'] },
  安葬: { 宜: ['安葬', '破土', '谢土'], 忌: ['安葬', '破土'], 建除: ['定', '成', '闭'] },
};
const DAY_NAMES = ['日', '一', '二', '三', '四', '五', '六'];

// 固定规则表（出处在 references/rules.md；改动必须同步那边）
const YANG_GONG = { 1: 13, 2: 11, 3: 9, 4: 7, 5: 5, 6: 3, 7: 1, 8: 27, 9: 25, 10: 23, 11: 21, 12: 19 }; // 杨公十三忌（农历月→农历日）
const SANN_YANG = [3, 7, 13, 18, 22, 27]; // 三娘煞（农历日，忌嫁娶）
const SHI_E = ['甲辰', '乙巳', '壬申', '丙申', '丁亥', '庚辰', '戊戌', '癸亥', '辛巳', '己丑']; // 十恶大败日（歌诀：甲辰乙巳与壬申，丙申丁亥及庚辰，戊戌癸亥加辛巳，己丑都来十位神）
const TIAN_SHE = { // 天赦日：春戊寅、夏甲午、秋戊申、冬甲子
  春: '戊寅', 夏: '甲午', 秋: '戊申', 冬: '甲子',
};
const WX = ['水', '木', '金', '火', '土'];
const GAN_WX = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
const ZHI_WX = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const CHONG = { 子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅', 卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳' };
// 四季按节气月的月支划分（寅卯辰春、巳午未夏、申酉戌秋、亥子丑冬），不是按农历月份
const SEASON_OF_ZHI = (z) => (['寅', '卯', '辰'].includes(z) ? '春' : ['巳', '午', '未'].includes(z) ? '夏' : ['申', '酉', '戌'].includes(z) ? '秋' : '冬');

// ── 参数 ─────────────────────────────────────────────────────
// 校验 YYYY-MM-DD，返回规范化字符串
const checkDay = (v, label) => {
  if (!v) return '';
  const m = String(v).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) die(`${label} 格式应为 YYYY-MM-DD，收到 ${v}`);
  const { year, month, day } = checkYmdHms({ year: +m[1], month: +m[2], day: +m[3], hour: 0, minute: 0 });
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};
const from = checkDay(get('from'), '--from');
const to = checkDay(get('to'), '--to');
if (!from) die('缺 --from=YYYY-MM-DD');
if (!to) die('缺 --to=YYYY-MM-DD');
const events = getMulti('event');
if (!events.length) die(`缺 --event=事由，可选：${Object.keys(EVENTS).join(' / ')}`);
for (const e of events) if (!EVENTS[e]) die(`未知事由「${e}」，可选：${Object.keys(EVENTS).join(' / ')}`);
const use = getMulti('use');
for (const x of use) if (!WX.includes(x)) die(`--use 里有非法五行「${x}」，只收 ${WX.join('/')}`);
const topN = Number(get('top', '5'));
if (!Number.isInteger(topN) || topN < 1 || topN > 30) die(`--top 收 1–30 的整数，收到「${get('top')}」`);
const outDir = get('out') ? path.resolve(get('out')) : '';
const jsonOnly = argv.includes('--json-only');

const DAY = 86400000;
const d0 = Date.parse(from + 'T00:00:00Z');
const d1 = Date.parse(to + 'T00:00:00Z');
if (Number.isNaN(d0) || Number.isNaN(d1)) die('--from/--to 必须是 YYYY-MM-DD');
if (d1 < d0) die(`--to（${to}）早于 --from（${from}）`);
const span = Math.round((d1 - d0) / DAY) + 1;
if (span > 62) die(`区间 ${span} 天超过 62 天上限（择日看一个节气月足够，长区间请分段）`);

// 命主信息（可选）：只用日支冲合关系与喜用神，不做整体命理推断；同时兼容 TS 与 bazi-solar 命盘 JSON
let natal = null;
const birthPath = get('birth');
if (birthPath) {
  const p = path.resolve(birthPath);
  if (!fs.existsSync(p)) die(`找不到命盘 JSON：${birthPath}`);
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  const sz = j?.bazi?.siZhu || j?.data?.bazi?.siZhu;
  const oc = j?.original_chart || j?.data?.original_chart;
  if (sz?.day?.zhi && sz?.year?.zhi) {
    natal = { 日支: sz.day.zhi, 年支: sz.year.zhi, 日干: sz.day.gan, 年干: sz.year.gan };
  } else if (oc?.day_pillar?.di_zhi?.value && oc?.year_pillar?.di_zhi?.value) {
    natal = {
      日支: oc.day_pillar.di_zhi.value, 年支: oc.year_pillar.di_zhi.value,
      日干: oc.day_pillar.tian_gan.value, 年干: oc.year_pillar.tian_gan.value,
    };
  } else {
    die(`${birthPath} 里没有可识别的四柱字段（需 bazi.siZhu 或 bazi-solar original_chart），换 paipan 产出的命盘 JSON`);
  }
}

const { Solar } = loadLunar();

// ── 逐日算 ───────────────────────────────────────────────────
function jieqiNextDay(lunar) {
  // 该日是否为某节气的前一日 → 四离（分至前）或四绝（四立前）
  const table = lunar.getJieQiTable();
  const next = new Date(Date.parse(Solar.fromYmd(
    lunar.getSolar().getYear(), lunar.getSolar().getMonth(), lunar.getSolar().getDay()).toYmd() + 'T00:00:00Z') + DAY);
  const nextYmd = next.toISOString().slice(0, 10);
  for (const [name, solar] of Object.entries(table)) {
    if (!/^[\u4e00-\u9fff]{2}$/.test(name)) continue;
    if (solar.toYmd() !== nextYmd) continue;
    if (['春分', '秋分', '夏至', '冬至'].includes(name)) return `四离日（${name}前一日）`;
    if (['立春', '立夏', '立秋', '立冬'].includes(name)) return `四绝日（${name}前一日）`;
  }
  return '';
}

const rows = [];
for (let t = d0; t <= d1; t += DAY) {
  const d = new Date(t);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dd = d.getUTCDate();
  const solar = Solar.fromYmd(y, m, dd);
  const lunar = solar.getLunar();
  const gz = lunar.getDayInGanZhi();
  const gan = gz[0], zhi = gz[1];
  const yueZhi = lunar.getMonthZhi();
  const nianZhi = lunar.getYearZhi();
  const lm = Math.abs(lunar.getMonth()); // 闰月取绝对值月份
  const ld = lunar.getDay();

  const hits = [];
  const add = (rule, delta, note) => hits.push({ rule, delta, note });

  // 黄黑道
  const luck = lunar.getDayTianShenLuck();          // 吉/凶
  const type = lunar.getDayTianShenType();          // 黄道/黑道
  add(`十二天神·${lunar.getDayTianShen()}（${type}）`, type === '黄道' ? 10 : -10, `天神吉凶：${luck}`);

  // 二十八宿
  const xiuLuck = lunar.getXiuLuck();
  add(`二十八宿·${lunar.getXiu()}宿（${xiuLuck}）`, xiuLuck === '吉' ? 6 : -6, `宿吉凶：${xiuLuck}`);

  // 建除十二神
  const jianchu = lunar.getZhiXing();
  const pref = events.map((e) => EVENTS[e].建除).flat();
  if (pref.includes(jianchu)) add(`建除·${jianchu}日（事由偏宜）`, 10, `建除偏好：${[...new Set(pref)].join('/')}`);

  // 宜忌命中
  const yi = lunar.getDayYi();
  const ji = lunar.getDayJi();
  for (const e of events) {
    const hitYi = EVENTS[e].宜.filter((k) => yi.includes(k));
    const hitJi = EVENTS[e].忌.filter((k) => ji.includes(k));
    if (hitYi.length) add(`${e}·宜词命中 ${hitYi.join('/')}`, Math.min(8 * hitYi.length, 16), `通书宜：${hitYi.join('、')}`);
    if (hitJi.length) add(`${e}·忌词命中 ${hitJi.join('/')}`, -Math.min(12 * hitJi.length, 24), `通书忌：${hitJi.join('、')}`);
  }

  // 月破 / 岁破
  if (CHONG[zhi] === yueZhi) add('月破（日支冲月建）', -35, `月建 ${yueZhi}，日支 ${zhi}`);
  if (CHONG[zhi] === nianZhi) add('岁破（日支冲太岁）', -25, `太岁 ${nianZhi}，日支 ${zhi}`);

  // 四离四绝
  const liJue = jieqiNextDay(lunar);
  if (liJue) add(liJue, -50, '节气交接前一日，大事不用');

  // 杨公十三忌
  if (YANG_GONG[lm] === ld) add(`杨公忌日（农历${lm}月${ld}）`, -40, '《杨公忌》十三日之一');

  // 三娘煞：仅对婚嫁计分
  if (events.includes('婚嫁') && SANN_YANG.includes(ld)) add(`三娘煞（农历${ld}）`, -40, '三娘煞忌嫁娶');

  // 十恶大败
  if (SHI_E.includes(gz)) add(`十恶大败日（${gz}）`, -35, '十恶大败日之一');

  // 天赦日
  if (TIAN_SHE[SEASON_OF_ZHI(yueZhi)] === gz) add(`天赦日（${gz}）`, 15, `春戊寅/夏甲午/秋戊申/冬甲子，本日月建 ${yueZhi}`);

  // 喜用神（给了才有）
  if (use.length) {
    if (use.includes(GAN_WX[gan])) add(`日干 ${gan} 属${GAN_WX[gan]}（喜用）`, 5, '');
    if (use.includes(ZHI_WX[zhi])) add(`日支 ${zhi} 属${ZHI_WX[zhi]}（喜用）`, 5, '');
  }

  // 命主
  if (natal) {
    if (CHONG[zhi] === natal.日支) add(`冲命主日支（${natal.日支}）`, -30, '日支相冲');
    if (CHONG[zhi] === natal.年支) add(`冲命主年支（${natal.年支}）`, -15, '年支相冲');
  }

  const raw = 50 + hits.reduce((s, h) => s + h.delta, 0);
  const score = Math.min(100, Math.max(0, raw)); // 裁剪到 0–100
  rows.push({
    date: `${y}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`,
    weekday: '周' + DAY_NAMES[solar.getWeek()],
    lunar: `${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    ganZhi: gz,
    yearGanZhi: `${lunar.getYearInGanZhi()}（${lunar.getYearShengXiao()}）`,
    monthGanZhi: lunar.getMonthInGanZhi(),
    jianchu,
    tianShen: `${lunar.getDayTianShen()}·${type}`,
    xiu: `${lunar.getXiu()}宿·${xiuLuck}`,
    yi, ji,
    chong: lunar.getDayChongDesc(),
    sha: lunar.getDaySha(),
    pengZu: `${lunar.getPengZuGan()}／${lunar.getPengZuZhi()}`,
    caiShen: lunar.getDayPositionCaiDesc(),
    xiShen: lunar.getDayPositionXiDesc(),
    score,
    hits,
  });
}

const ranked = [...rows].sort((a, b) => b.score - a.score || a.date.localeCompare(b.date));
const top = ranked.slice(0, topN);

// ── 输出 ─────────────────────────────────────────────────────
const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
const envelope = {
  system: 'zeri',
  generated_at: stamp,
  calculation_status: 'complete',
  engine: { name: 'lunar-typescript 日课层 + 本套件固定规则表', ruleset: 'zeri-tongshu-v1', rules_doc: '.pi/skills/zeri/references/rules.md' },
  inputs: {
    区间: `${from} ~ ${to}（${span} 天）`,
    事由: events,
    喜用五行: use.length ? use : '未提供（不加分）',
    命主: natal ? `日柱${natal.日干}${natal.日支}` : '未提供',
    打分量纲: '基线 50，规则命中加减后裁剪到 0–100；分数只表示通书口径的偏向，不是概率',
  },
  data: { days: rows, ranking: ranked.map((x) => ({ date: x.date, score: x.score })), top: top.map((x) => x.date) },
};
const payload = JSON.stringify(envelope, null, 2);

if (!outDir || jsonOnly) {
  console.log(payload);
  process.exit(0);
}

fs.mkdirSync(path.join(outDir, '数据'), { recursive: true });
fs.writeFileSync(path.join(outDir, '数据', '择日.json'), payload);

const md = [];
md.push(`# 择日：${events.join(' / ')}（${from} ~ ${to}）`);
md.push('');
md.push(`> 逐日事实由 lunar-typescript 算（干支、建除、黄黑道、二十八宿、通书宜忌、冲煞、彭祖百忌）；`);
md.push(`> 规则加减分按 \`references/rules.md\` 的固定表。分数是**通书口径的偏向**，不是成功率。`);
md.push('');
md.push('## 一、结论');
md.push('');
for (const [i, x] of top.slice(0, 3).entries()) {
  const why = x.hits.filter((h) => h.delta > 0).map((h) => h.rule).slice(0, 3).join('；') || '无明显加分项';
  md.push(`${i + 1}. **${x.date}（${x.weekday}，${x.lunar}，${x.ganZhi}日）** 分 ${x.score} —— ${why}`);
}
const worst = [...rows].sort((a, b) => a.score - b.score).slice(0, 3);
md.push('');
md.push('优先避开的日期：' + worst.map((x) => `${x.date}（${x.score} 分：${x.hits.filter((h) => h.delta < 0).map((h) => h.rule).slice(0, 2).join('、') || '—'}）`).join('；'));
md.push('');
md.push(`## 二、Top ${top.length} 明细`);
md.push('');
for (const x of top) {
  md.push(`### ${x.date} ${x.weekday} · ${x.lunar} · ${x.ganZhi}日（${x.score} 分）`);
  md.push('');
  md.push(`- 年月柱：${x.yearGanZhi}年 ${x.monthGanZhi}月；建除：${x.jianchu}日；天神：${x.tianShen}；值宿：${x.xiu}`);
  md.push(`- 冲煞：${x.chong}，煞${x.sha}；喜神${x.xiShen} / 财神${x.caiShen}`);
  md.push(`- 通书宜：${x.yi.join('、') || '无'}`);
  md.push(`- 通书忌：${x.ji.join('、') || '无'}`);
  md.push(`- 彭祖百忌：${x.pengZu}`);
  md.push(`- 命中规则：${x.hits.length ? x.hits.map((h) => `${h.rule}${h.delta > 0 ? '+' : ''}${h.delta}`).join('；') : '无'}`);
  md.push('');
}
md.push('## 三、逐日一览');
md.push('');
md.push('| 日期 | 星期 | 农历 | 日干支 | 建除 | 天神 | 值宿 | 宜关键词 | 忌关键词 | 分数 |');
md.push('|---|---|---|---|---|---|---|---|---|---|');
for (const x of rows) {
  md.push(`| ${x.date} | ${x.weekday} | ${x.lunar} | ${x.ganZhi} | ${x.jianchu} | ${x.tianShen.split('·')[0]} | ${x.xiu.split('·')[0]} | ${x.yi.slice(0, 4).join('/')} | ${x.ji.slice(0, 3).join('/')} | ${x.score} |`);
}
md.push('');
md.push('## 四、边界');
md.push('');
md.push('- 宜忌词取自通书口径（lunar-typescript 内置表），流派之间不一致的地方本表不调和；要换流派就改 `references/rules.md` 并同步测试。');
md.push('- 本引擎不做「奇门择时」「六壬课体」「太乙」——那几套要另配引擎，别拿日课表冒充奇门择时。');
md.push('- 分数只用于同区间内排序，跨事由、跨区间比较没有意义。');
md.push('- 传统择日不构成对结果好坏、成败、健康的预测或保证。');

fs.writeFileSync(path.join(outDir, '择日.md'), md.join('\n'));
console.log(`逐日 ${rows.length} 天 → 择日.json / 择日.md`);
console.log(`Top ${top.length}：${top.map((x) => `${x.date}(${x.score})`).join(' ')}`);
