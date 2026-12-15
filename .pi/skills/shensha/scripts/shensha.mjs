/**
 * 八字神煞 / 空亡 / 纳音 / 十二长生 事实层（确定性表格，供 AI 解读时引用）
 *
 *   node .pi/skills/shensha/scripts/shensha.mjs --pillars=己卯,丙子,戊午,戊午
 *   node .pi/skills/shensha/scripts/shensha.mjs --year=1989 --month=4 --day=9 --hour=17 --minute=40 --gender=female
 *   加 --out=x.json
 *
 * 铁律：只查表，不推断。表外之神煞（天医、勾绞、攀鞍…）本引擎不产出，模型也不得凭记忆补。
 * 历法层（四柱、旬空、纳音）交给 lunar-typescript（MIT），本脚本不自己算干支。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadLunar } from '../../../lib/paths.mjs';
import { fail, checkCliYmdHms } from '../../../lib/check-input.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const { Solar, LunarUtil } = loadLunar(here);

const argv = process.argv.slice(2);
const get = (k, d = null) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const has = (k) => argv.includes(`--${k}`);

// ── 表格（通行本，主要出自《三命通会》一类命理书的通用查法） ──────────────
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const HE = { 申子辰: '水', 寅午戌: '火', 巳酉丑: '金', 亥卯未: '木' };
const group = (zhi) => Object.keys(HE).find((g) => g.includes(zhi));    // 三合局
const FANG = ['寅卯辰', '巳午未', '申酉戌', '亥子丑'];
const fangZu = (zhi) => FANG.find((g) => g.includes(zhi));               // 方局（孤辰寡宿用）

const TIANYI = { 甲: ['丑', '未'], 戊: ['丑', '未'], 庚: ['丑', '未'], 乙: ['子', '申'], 己: ['子', '申'], 丙: ['亥', '酉'], 丁: ['亥', '酉'], 壬: ['卯', '巳'], 癸: ['卯', '巳'], 辛: ['午', '寅'] };
const TIANYI_VARIANT = { 甲: ['丑', '未'], 戊: ['丑', '未'], 庚: ['丑', '未'], 乙: ['子', '申'], 己: ['子', '申'], 丙: ['亥', '酉'], 丁: ['亥', '酉'], 壬: ['卯', '巳'], 癸: ['卯', '巳'], 辛: ['巳', '午'], 羊: null };
const WENCHANG = { 甲: '巳', 乙: '午', 丙: '申', 丁: '酉', 戊: '申', 己: '酉', 庚: '亥', 辛: '子', 壬: '寅', 癸: '卯' };
const LU = { 甲: '寅', 乙: '卯', 丙: '巳', 丁: '午', 戊: '巳', 己: '午', 庚: '申', 辛: '酉', 壬: '亥', 癸: '子' };
const YANGREN = { 甲: '卯', 丙: '午', 戊: '午', 庚: '酉', 壬: '子', 乙: '寅', 丁: '巳', 己: '巳', 辛: '申', 癸: '亥' };
const YIMA = { 申子辰: '寅', 寅午戌: '申', 巳酉丑: '亥', 亥卯未: '巳' };
const TAOHUA = { 申子辰: '酉', 寅午戌: '卯', 巳酉丑: '午', 亥卯未: '子' };
const HUAGAI = { 申子辰: '辰', 寅午戌: '戌', 巳酉丑: '丑', 亥卯未: '未' };
const JIANGXING = { 申子辰: '子', 寅午戌: '午', 巳酉丑: '酉', 亥卯未: '卯' };
const JIESHA = { 申子辰: '巳', 寅午戌: '亥', 巳酉丑: '寅', 亥卯未: '申' };
const WANGSHEN = { 申子辰: '亥', 寅午戌: '巳', 巳酉丑: '申', 亥卯未: '寅' };
const TAIJI = { 甲: ['子', '午'], 乙: ['子', '午'], 丙: ['卯', '酉'], 丁: ['卯', '酉'], 戊: ['辰', '戌', '丑', '未'], 己: ['辰', '戌', '丑', '未'], 庚: ['寅', '亥'], 辛: ['寅', '亥'], 壬: ['巳', '申'], 癸: ['巳', '申'] };
const GUCHE = { 寅卯辰: ['巳', '丑'], 巳午未: ['申', '辰'], 申酉戌: ['亥', '未'], 亥子丑: ['寅', '戌'] }; // [孤辰, 寡宿]，以年支方局起
const HONGLUAN = { 子: '卯', 丑: '寅', 寅: '丑', 卯: '子', 辰: '亥', 巳: '戌', 午: '酉', 未: '申', 申: '未', 酉: '午', 戌: '巳', 亥: '辰' };
const CHANGSHENG0 = { 甲: '亥', 乙: '午', 丙: '寅', 丁: '酉', 戊: '寅', 己: '酉', 庚: '巳', 辛: '子', 壬: '申', 癸: '卯' };
const STAGES = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养'];
const YANG_GAN = '甲丙戊庚壬';
const TIUDE = { 寅: '丁', 卯: '坤申', 辰: '壬', 巳: '辛乾', 午: '亥', 未: '甲', 申: '癸', 酉: '艮寅', 戌: '丙', 亥: '乙', 子: '巽巳', 丑: '庚' };
const YUEDE = { 寅: '丙', 午: '丙', 戌: '丙', 申: '癸', 子: '癸', 辰: '癸', 亥: '甲', 卯: '甲', 未: '甲', 巳: '庚', 酉: '庚', 丑: '庚' };
const KUIGANG = ['庚辰', '庚戌', '壬辰', '戊戌'];
const YINCHAYANGCUO = ['丙子', '丁丑', '戊寅', '辛卯', '壬辰', '癸巳', '丙午', '丁未', '戊申', '辛酉', '壬戌', '癸亥'];
const SHILING = ['甲寅', '乙卯', '丙辰', '丁酉', '戊午', '己亥', '庚寅', '辛卯', '壬午', '癸未'];
const SANQI = { 天上三奇: ['甲', '戊', '庚'], 地下三奇: ['乙', '丙', '丁'], 人中三奇: ['壬', '癸', '辛'] };

const shengXiao = (zhi) => '鼠牛虎兔龙蛇马羊猴鸡狗猪'[ZHI.indexOf(zhi)];
function changSheng(gan, zhi) {
  const start = ZHI.indexOf(CHANGSHENG0[gan]);
  const idx = ZHI.indexOf(zhi);
  const step = YANG_GAN.includes(gan) ? idx - start : start - idx;
  return STAGES[((step % 12) + 12) % 12];
}

// ── 输入 ─────────────────────────────────────────────────
let pillars, gender = get('gender', ''), calendarNote = '';
if (get('pillars')) {
  pillars = get('pillars').split(',').map((x) => x.trim());
  if (pillars.length !== 4) fail('--pillars 要四柱，逗号分隔：年,月,日,时');
  calendarNote = '专业模式：四柱由用户/上游引擎提供，本脚本不校验历法正确性';
} else {
  const t = checkCliYmdHms(get);
  const lunar = Solar.fromYmdHms(t.year, t.month, t.day, t.hour, t.minute, 0).getLunar();
  const ec = lunar.getEightChar();
  pillars = [ec.getYear(), ec.getMonth(), ec.getDay(), ec.getTime()];
  calendarNote = `历法层由 lunar-typescript 计算（${t.year}-${t.month}-${t.day} ${t.hour}:${t.minute}，钟表时间，未做真太阳时校正）`;
}
const [yearP, monthP, dayP, timeP] = pillars;
for (const p of pillars) if (!/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(p)) fail(`干支不合法：${p}`);
const gz = (p) => p[0], zhi = (p) => p[1];
const allZhi = pillars.map(zhi);

// ── 查表 ─────────────────────────────────────────────────
const hits = [];
const push = (name, 查法, found, extra = {}) => hits.push({ 神煞: name, 查法, 命中: found, ...extra });
const scanZhi = (name, 查法, wanted) => {
  const f = allZhi.map((z, i) => wanted.includes(z) ? { 柱: ['年', '月', '日', '时'][i], 支: z, 生肖: shengXiao(z) } : null).filter(Boolean);
  push(name, 查法, f);
};

const dayZhi = zhi(dayP);
const dayGroup = group(dayZhi);
scanZhi('天乙贵人', `日干${gz(dayP)} → ${TIANYI[gz(dayP)].join('、')}`, TIANYI[gz(dayP)]);
scanZhi('文昌贵人', `日干${gz(dayP)} → ${WENCHANG[gz(dayP)]}`, [WENCHANG[gz(dayP)]]);
scanZhi('建禄', `日干${gz(dayP)} → ${LU[gz(dayP)]}`, [LU[gz(dayP)]]);
scanZhi('羊刃', `日干${gz(dayP)} → ${YANGREN[gz(dayP)]}`, [YANGREN[gz(dayP)]]);
scanZhi('太极贵人', `日干${gz(dayP)} → ${TAIJI[gz(dayP)].join('、')}`, TAIJI[gz(dayP)]);
scanZhi('驿马', `${dayGroup}局（日支${dayZhi}）马在${YIMA[dayGroup]}`, [YIMA[dayGroup]]);
scanZhi('咸池（桃花）', `${dayGroup}局（日支${dayZhi}）桃花在${TAOHUA[dayGroup]}`, [TAOHUA[dayGroup]]);
scanZhi('华盖', `${dayGroup}局（日支${dayZhi}）华盖在${HUAGAI[dayGroup]}`, [HUAGAI[dayGroup]]);
scanZhi('将星', `${dayGroup}局（日支${dayZhi}）将在${JIANGXING[dayGroup]}`, [JIANGXING[dayGroup]]);
scanZhi('劫煞', `${dayGroup}局（日支${dayZhi}）劫在${JIESHA[dayGroup]}`, [JIESHA[dayGroup]]);
scanZhi('亡神', `${dayGroup}局（日支${dayZhi}）亡在${WANGSHEN[dayGroup]}`, [WANGSHEN[dayGroup]]);
scanZhi('孤辰', `${fangZu(zhi(yearP))}局（年支${zhi(yearP)}）孤在${GUCHE[fangZu(zhi(yearP))][0]}`, [GUCHE[fangZu(zhi(yearP))][0]]);
scanZhi('寡宿', `${fangZu(zhi(yearP))}局（年支${zhi(yearP)}）寡在${GUCHE[fangZu(zhi(yearP))][1]}`, [GUCHE[fangZu(zhi(yearP))][1]]);
scanZhi('红鸾', `年支${zhi(yearP)} → ${HONGLUAN[zhi(yearP)]}`, [HONGLUAN[zhi(yearP)]]);
const chong = (z) => ZHI[(ZHI.indexOf(z) + 6) % 12];
scanZhi('天喜', `年支${zhi(yearP)} → 红鸾对宫 ${chong(HONGLUAN[zhi(yearP)])}`, [chong(HONGLUAN[zhi(yearP)])]);

// 天德/月德：天德含四维（坤申/辛乾/艮寅/巽巳）与地支（亥），需同时匹配四柱天干与地支
const ganHits = (name, 查法, wanted) => {
  const f = pillars.map((p, i) => wanted.includes(gz(p)) ? { 柱: ['年', '月', '日', '时'][i], 干: gz(p) } : null).filter(Boolean);
  push(name, 查法, f);
};
const tiandeSpec = TIUDE[zhi(monthP)];
const tiandeTokens = [...tiandeSpec];
const tiandeFound = [];
pillars.forEach((p, i) => {
  const col = ['年', '月', '日', '时'][i];
  if (tiandeTokens.includes(gz(p))) tiandeFound.push({ 柱: col, 干: gz(p) });
  if (tiandeTokens.includes(zhi(p))) tiandeFound.push({ 柱: col, 支: zhi(p) });
});
push('天德贵人', `月支${zhi(monthP)} → ${tiandeSpec}（见干或见支）`, tiandeFound);
ganHits('月德贵人', `月支${zhi(monthP)} → ${YUEDE[zhi(monthP)]}`, [YUEDE[zhi(monthP)]]);

// 三奇（年月日 / 月日时 顺排）
for (const [k, seq] of Object.entries(SANQI)) {
  const gans = pillars.map(gz);
  const ok = gans.join('').includes(seq.join(''));
  push(k, `${seq.join('→')} 顺排`, ok ? [{ 干: gans.join('') }] : [], { 说明: '本引擎按「年月日时」相邻顺排判定，隔位不作数' });
}

// 日柱类 + 年柱类
push('魁罡', `日柱 ${dayP}`, KUIGANG.includes(dayP) ? [{ 日柱: dayP }] : []);
push('阴差阳错', `日柱 ${dayP}`, YINCHAYANGCUO.includes(dayP) ? [{ 日柱: dayP }] : []);
push('十灵日', `日柱 ${dayP}`, SHILING.includes(dayP) ? [{ 日柱: dayP }] : []);
const jiaChou = ['乙丑', '乙未', '辛丑', '辛未'];
push('年柱备注', `年柱 ${yearP}（供流派复核）`, [], { 说明: `本柱是否乙/辛坐丑未：${jiaChou.includes(yearP) ? '是' : '否'}` });

// 历法层：旬空 / 纳音 / 十二长生（lunar-typescript 或本脚本表格）
let xunKong = null, nayin = null;
// 专业模式：干支已知，旬空与纳音可直接查 lunar-typescript 的表（与历法模式同源）
if (get('pillars')) {
  const GAN = '甲乙丙丁戊己庚辛壬癸';
  const idx60 = (gz) => { for (let k = 0; k < 60; k++) if (k % 10 === GAN.indexOf(gz[0]) && k % 12 === ZHI.indexOf(gz[1])) return k; return -1; };
  const xi = Math.floor(idx60(dayP) / 10);
  xunKong = { 日旬: LunarUtil.XUN[xi], 旬空: LunarUtil.XUN_KONG[xi], 来源: 'lunar-typescript（按日柱推旬）' };
  nayin = { 年: LunarUtil.NAYIN[yearP], 月: LunarUtil.NAYIN[monthP], 日: LunarUtil.NAYIN[dayP], 时: LunarUtil.NAYIN[timeP], 来源: 'lunar-typescript（按干支查表）' };
}
if (!get('pillars')) {
  const l = Solar.fromYmdHms(+get('year'), +get('month'), +get('day'), +get('hour'), +get('minute'), 0).getLunar();
  const ec = l.getEightChar();
  xunKong = { 日旬: l.getDayXun(), 旬空: l.getDayXunKong(), 来源: 'lunar-typescript' };
  nayin = { 年: ec.getYearNaYin(), 月: ec.getMonthNaYin(), 日: ec.getDayNaYin(), 时: ec.getTimeNaYin(), 来源: 'lunar-typescript' };
}
const changShengTable = pillars.map((p, i) => ({ 柱: ['年', '月', '日', '时'][i], 干支: p, 长生: changSheng(gz(dayP), zhi(p)) }));

// ── 关系层（合冲刑害破） ──────────────────────────────────
const HE6 = { 子: '丑', 丑: '子', 寅: '亥', 亥: '寅', 卯: '戌', 戌: '卯', 辰: '酉', 酉: '辰', 巳: '申', 申: '巳', 午: '未', 未: '午' };
const CHONG = { 子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅', 卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳' };
const HAI = { 子: '未', 未: '子', 丑: '午', 午: '丑', 寅: '巳', 巳: '寅', 卯: '辰', 辰: '卯', 申: '亥', 亥: '申', 酉: '戌', 戌: '酉' };
const PO = { 子: '酉', 酉: '子', 卯: '午', 午: '卯', 辰: '丑', 丑: '辰', 未: '戌', 戌: '未', 寅: '亥', 亥: '寅', 巳: '申', 申: '巳' };
const XING = { 寅: ['巳', '申'], 巳: ['申', '寅'], 申: ['寅', '巳'], 丑: ['戌', '未'], 戌: ['未', '丑'], 未: ['丑', '戌'], 子: ['卯'], 卯: ['子'], 辰: ['辰'], 午: ['午'], 酉: ['酉'], 亥: ['亥'] };
function relations(a, b) {
  const r = [];
  if (a === b) r.push('同支');
  if (HE6[a] === b) r.push('六合');
  if (CHONG[a] === b) r.push('六冲');
  if (HAI[a] === b) r.push('六害');
  if (PO[a] === b) r.push('相破');
  if ((XING[a] || []).includes(b)) r.push(a === b ? '自刑' : '相刑');
  return r;
}
function taiSui(natalZhi, yearZhi) {
  const out = [];
  if (natalZhi === yearZhi) out.push('值太岁');
  if (CHONG[natalZhi] === yearZhi) out.push('冲太岁（岁破）');
  if (HAI[natalZhi] === yearZhi) out.push('害太岁');
  if (PO[natalZhi] === yearZhi) out.push('破太岁');
  if ((XING[natalZhi] || []).includes(yearZhi)) out.push(natalZhi === yearZhi ? '自刑太岁' : '刑太岁');
  return out;
}
// 针对外来干支（流年/大运）的神煞命中：复用本命同一批表
const BYZHI = { 驿马: YIMA, 咸池桃花: TAOHUA, 华盖: HUAGAI, 将星: JIANGXING, 劫煞: JIESHA, 亡神: WANGSHEN };
function hitsFrom(tg, dz) {
  const g = group(dz);
  const list = [];
  if ((TIANYI[tg] || []).includes(dz)) list.push('天乙贵人');
  if (WENCHANG[tg] === dz) list.push('文昌贵人');
  if (LU[tg] === dz) list.push('建禄');
  if (YANGREN[tg] === dz) list.push('羊刃');
  if ((TAIJI[tg] || []).includes(dz)) list.push('太极贵人');
  if (g) for (const [name, tbl] of Object.entries(BYZHI)) if (tbl[g] === dz) list.push(name);   // 驿马桃花等以运支自身三合局起
  return list;
}
const YEAR_ZHI = zhi(yearP);
function luckLayer(label, tg, dz, extra = {}) {
  const rel = allZhi.map((nz, i) => ({ 柱: ['年', '月', '日', '时'][i], 本命支: nz, 关系: relations(nz, dz) })).filter((x) => x.关系.length);
  return { 柱: label, 干支: tg + dz, 太岁关系: taiSui(YEAR_ZHI, dz), 引动本命: rel, 命中神煞: hitsFrom(tg, dz), ...extra };
}

// ── 流年 / 大运 ──────────────────────────────────────────
let 流年 = null, 大运 = null;
const targetYear = get('target-year') || (get('target') ? get('target').slice(0, 4) : null);
if (targetYear && !/^\d{4}$/.test(String(targetYear))) fail(`--target-year 必须是四位公元年（如 2026），收到 ${targetYear}`);
if (targetYear) {
  // 流年以立春为界；取该年中段定干支，避免正月前的交界歧义
  const tl = Solar.fromYmd(Number(targetYear), 6, 1).getLunar();
  const tgz = tl.getYearInGanZhiByLiChun();
  流年 = luckLayer(`${targetYear} 流年`, tgz[0], tgz[1], { 口径: `立春为界，取 ${targetYear}-06-01 定年干支；年初立春前出生者另算前一年` });
}
if (get('dayun-list')) {
  // 专业模式：大运序列由上游八字引擎给出，本脚本只负责逐运查表，绝不自己起运
  大运 = get('dayun-list').split(',').map((raw) => {
    const [gz2, ages = ''] = raw.trim().split('@');
    if (!/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(gz2)) fail(`--dayun-list 干支不合法：${gz2}`);
    const [a, b] = ages.split('-');
    return luckLayer(`${a || '?'}–${b || '?'} 岁`, gz2[0], gz2[1], { 起运岁: a ? +a : null, 止运岁: b ? +b : null, 来源: '上游八字引擎提供的大运序列' });
  });
}
if (has('dayun') && !get('dayun-list')) {
  if (get('pillars')) fail('专业模式下大运须用 --dayun-list=己巳@9-18,庚午@19-28（起运由八字引擎算，本脚本不重复起运）；或用生辰模式 --dayun');
  const gRaw = String(get('gender') || '').trim();
  if (gRaw && !['male', 'female', 'M', 'F', 'm', 'f', '男', '女'].includes(gRaw)) fail(`--gender 只能是 male/female（或 M/F/男/女），收到 ${gRaw}`);
  const l = Solar.fromYmdHms(+get('year'), +get('month'), +get('day'), +get('hour'), +get('minute'), 0).getLunar();
  const gnum = /^(m|male|男)$/i.test(gRaw) ? 1 : 0;   // lunar-typescript：1 男，0 女
  const yun = l.getEightChar().getYun(gnum);
  大运 = yun.getDaYun().slice(1).map((d) => {
    const gz2 = d.getGanZhi();
    return luckLayer(`第 ${d.getStartAge()}–${d.getEndAge()} 运`, gz2[0], gz2[1], { 起运年: d.getStartYear(), 止运年: d.getEndYear(), 起运岁: d.getStartAge(), 止运岁: d.getEndAge() });
  });
}

const out = {
  system: 'shensha',
  schema_version: 1,
  engine: { name: 'shensha/scripts/shensha.mjs', lang: 'node', calendar_lib: 'lunar-typescript', ruleset: 'shensha-tongxing-v1' },
  calculation_status: 'complete',
  inputs: { 四柱: pillars.join(' '), 性别: gender, 口径: calendarNote },
  神煞: hits.filter((h) => h.命中.length),
  流年, 大运,
  全部查表: hits.map((h) => ({ 神煞: h.神煞, 查法: h.查法, 命中: h.命中.length ? h.命中 : '不现' })),
  旬空: xunKong, 纳音: nayin, 十二长生: changShengTable,
  口径与流派: [
    '神煞以日干、日支为主查法（年干查法在部分流派并行，本引擎只出日干日支口径，除非表里明写年支）。',
    '天乙贵人存在「甲戊庚牛羊」与「甲戊兼牛羊、六辛逢马虎/辛逢马虎」等版本差异；本表取甲戊庚→丑未、辛→午寅。',
    '天德表含四维（坤申/辛乾/艮寅/巽巳），本引擎同时匹配天干与地支出现。',
    '神煞是辅助标签，不得覆盖格局、旺衰、大运的判定；引用时请注明所用表格版本 ruleset。',
  ],
  未计算: ['天医、勾绞、攀鞍等表外神煞', '流年神煞' + (流年 ? '（本次已算）' : '（未给 --target-year）'), '大运神煞' + (大运 ? '（本次已算）' : '（未给 --dayun / --dayun-list）'), '紫微神煞（另属紫微盘）', '真太阳时校正'],
};
const json = JSON.stringify(out, null, 1);
if (get('out')) { fs.mkdirSync(path.dirname(path.resolve(get('out'))), { recursive: true }); fs.writeFileSync(path.resolve(get('out')), json, 'utf8'); console.error('written: ' + get('out')); }
else console.log(json);
