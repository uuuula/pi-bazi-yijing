/**
 * 神煞层校验：与 dzcmemory 的 TS 引擎互校十二长生 / 纳音 / 旬空，并检查表格自身不变量。
 *   node .pi/skills/shensha/scripts/test.mjs
 */
import { execFileSync, spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { baziTsDist } from '../../../lib/paths.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, 'shensha.mjs');
const calc = baziTsDist('run-chart.js', here);

let n = 0, bad = 0;
const eq = (label, got, want) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { bad++; console.log(`FAIL ${label} -> got ${JSON.stringify(got).slice(0, 160)} want ${JSON.stringify(want).slice(0, 160)}`); }
  else console.log(`PASS ${label}`);
};
const run = (args) => JSON.parse(execFileSync(process.execPath, [script, ...args], { encoding: 'utf8' }));

// 1) 与 TS 引擎互校（同一生日，两套独立实现）
const BIRTHS = [[1989, 4, 9, 17, 40, 'female'], [2000, 1, 1, 12, 0, 'male'], [1975, 8, 23, 3, 15, 'male'], [2026, 12, 10, 9, 30, 'female']];
for (const [y, mo, d, h, mi, g] of BIRTHS) {
  const out = execFileSync(process.execPath, [calc, `--year=${y}`, `--month=${mo}`, `--day=${d}`, `--hour=${h}`, `--minute=${mi}`, `--gender=${g}`], { encoding: 'utf8', cwd: path.dirname(calc) });
  const ts = JSON.parse(out.slice(out.indexOf('{\n'), out.lastIndexOf('}') + 1));
  const mine = run([`--year=${y}`, `--month=${mo}`, `--day=${d}`, `--hour=${h}`, `--minute=${mi}`, `--gender=${g}`].filter((a) => a !== '--year'));
  eq(`${y}-${mo}-${d} 四柱与 TS 引擎一致`, mine.inputs['四柱'],
    [ts.bazi.siZhu.year, ts.bazi.siZhu.month, ts.bazi.siZhu.day, ts.bazi.siZhu.hour].map((x) => x.gan + x.zhi).join(' '));
  eq(`${y}-${mo}-${d} 十二长生一致`, mine.十二长生.map((x) => x.长生), ['year', 'month', 'day', 'hour'].map((k) => ts.bazi.zhangSheng[k]));
  eq(`${y}-${mo}-${d} 纳音一致`, Object.values(mine.纳音).filter((v) => v !== 'lunar-typescript'),
    ['year', 'month', 'day', 'hour'].map((k) => ts.bazi.naYin[k]));
}

// 2) 专业模式（只给四柱）也能查表，且与历法模式一致
const pro = run(['--pillars=己巳,戊辰,己亥,癸酉']);
const born = run([`--year=1989`, `--month=4`, `--day=9`, `--hour=17`, `--minute=40`]);
eq('专业模式命中神煞与历法模式一致', pro.神煞.map((x) => x.神煞), born.神煞.map((x) => x.神煞));
eq('专业模式仍给旬空/纳音（查表）', [pro.旬空.旬空, pro.纳音.日], ['辰巳', '平地木']);
eq('专业模式纳音年柱', pro.纳音.年, '大林木');
eq('专业模式标注口径', pro.inputs['口径'].startsWith('专业模式'), true);

// 3) 表格不变量
const HE = ['申子辰', '寅午戌', '巳酉丑', '亥卯未'];
const TBL = { YIMA: '寅申亥巳', TAOHUA: '卯午子酉', HUAGAI: '辰戌丑未', JIANGXING: '子午卯酉', JIESHA: '巳亥寅申', WANGSHEN: '亥巳申寅' };
for (const [name, seq] of Object.entries(TBL)) {
  const arr = seq.split('');
  const distinct = HE.every((g, i) => arr[i] && HE.filter((x2) => x2.includes(arr[i])).length === 1);
  eq(`${name} 表：四局所落之支互不重复`, new Set(arr).size, 4);
  eq(`${name} 表：所落之支属于他局`, distinct, true);
}
// 三合族（驿马/桃花/华盖/将星/劫煞/亡神）同局六支互不相同
const fam = { 申子辰: ['寅', '酉', '辰', '子', '巳', '亥'], 寅午戌: ['申', '卯', '戌', '午', '亥', '巳'], 巳酉丑: ['亥', '午', '丑', '酉', '寅', '申'], 亥卯未: ['巳', '子', '未', '卯', '申', '寅'] };
for (const [g, l] of Object.entries(fam)) eq(`三合族 ${g} 六煞支互不重复`, new Set(l).size, 6);
// 禄刃相邻（甲禄寅刃卯 …）
const LU = { 甲: '寅', 乙: '卯', 丙: '巳', 丁: '午', 戊: '巳', 己: '午', 庚: '申', 辛: '酉', 壬: '亥', 癸: '子' };
const REN = { 甲: '卯', 乙: '寅', 丙: '午', 丁: '巳', 戊: '午', 己: '巳', 庚: '酉', 辛: '申', 壬: '子', 癸: '亥' };
const Z = '子丑寅卯辰巳午未申酉戌亥';
eq('阳干：刃在禄后一位', ['甲', '丙', '戊', '庚', '壬'].every((k) => Z[(Z.indexOf(LU[k]) + 1) % 12] === REN[k]), true);
eq('阴干：刃在禄前一位', ['乙', '丁', '己', '辛', '癸'].every((k) => Z[(Z.indexOf(LU[k]) + 11) % 12] === REN[k]), true);

// 4) 已知命例断言
const a = run(['--pillars=甲子,丙寅,甲子,丙寅']);
const names = a.神煞.map((x) => x.神煞);
eq('甲日：天乙贵人在丑未（本命不现）', names.includes('天乙贵人'), false);
eq('寅月月德=丙，月与时干丙命中', a.神煞.find((x) => x.神煞 === '月德贵人').命中.map((m) => m.柱), ['月', '时']);
eq('丙年→红鸾在酉(本命不现)', !!a.神煞.find((x) => x.神煞 === '红鸾'), false);
// 甲子年 → 亥子丑方：孤在寅（命中月/时支寅），寡在戌（不现）
eq('子年方局：孤辰在寅命中、寡宿不现', [a.神煞.find((x) => x.神煞 === '孤辰')?.命中.map((m) => m.柱), !!a.神煞.find((x) => x.神煞 === '寡宿')], [['月', '时'], false]);
eq('天干三奇 甲戊庚 顺排被识别', run(['--pillars=甲子,戊辰,庚午,甲申']).神煞.some((x) => x.神煞 === '天上三奇'), true);
eq('魁罡日识别', run(['--pillars=庚辰,辛巳,庚辰,壬午']).神煞.some((x) => x.神煞 === '魁罡'), true);
eq('非魁罡日不误报（壬辰作年柱不算）', run(['--pillars=壬辰,癸巳,甲午,乙未']).神煞.some((x) => x.神煞 === '魁罡'), false);
eq('阴差阳错日识别', run(['--pillars=丙子,丁丑,丙子,戊子']).神煞.some((x) => x.神煞 === '阴差阳错'), true);
eq('神煞一律带查法说明', a.全部查表.every((x) => x.查法 && x.神煞), true);
eq('不现之神煞不出现在「神煞」里', a.神煞.every((x) => x.命中.length > 0), true);

// 4b) 回归：日支三合局六煞（驿马/桃花/华盖/将星/劫煞/亡神）不得为 undefined，且须真实命中
const sanheChart = run(['--pillars=己巳,戊辰,己亥,癸酉']); // 日支亥（亥卯未局）→ 驿马巳(年)、桃花子、华盖未、将星卯、劫煞申、亡神寅
eq('全部查表不含 undefined', sanheChart.全部查表.some((x) => String(x.查法).includes('undefined')), false);
eq('亥日见巳年命中驿马', sanheChart.神煞.find((x) => x.神煞 === '驿马')?.命中.map((m) => m.柱), ['年']);
// 申子辰局（日支子）：马寅、桃花酉、华盖辰、将星子、劫煞巳、亡神亥
const zizu = run(['--pillars=戊寅,庚辰,甲子,丁卯']);
eq('子日见寅/辰/子命中驿马/华盖/将星',
  ['驿马', '华盖', '将星'].every((k) => zizu.神煞.some((x) => x.神煞 === k)), true);

// 4c) 回归：天德贵人含四维/地支（卯→坤申、巳→辛乾、午→亥、酉→艮寅、子→巽巳）需同时匹配干支
eq('卯月见申支命中天德贵人', run(['--pillars=甲申,丁卯,甲子,丙寅']).神煞.find((x) => x.神煞 === '天德贵人')?.命中.map((m) => m.柱 + (m.支 || m.干)), ['年申']);
eq('巳月见辛干命中天德贵人', run(['--pillars=辛未,癸巳,甲子,丙寅']).神煞.find((x) => x.神煞 === '天德贵人')?.命中.map((m) => m.柱 + (m.支 || m.干)), ['年辛']);
eq('午月见亥支命中天德贵人', run(['--pillars=乙亥,壬午,甲子,丙寅']).神煞.find((x) => x.神煞 === '天德贵人')?.命中.map((m) => m.柱 + (m.支 || m.干)), ['年亥']);
eq('酉月见寅支命中天德贵人', run(['--pillars=甲寅,癸酉,甲子,丙寅']).神煞.find((x) => x.神煞 === '天德贵人')?.命中.map((m) => m.柱 + (m.支 || m.干)), ['年寅', '时寅']);
eq('子月见巳支命中天德贵人', run(['--pillars=己巳,丙子,甲子,丙寅']).神煞.find((x) => x.神煞 === '天德贵人')?.命中.map((m) => m.柱 + (m.支 || m.干)), ['年巳']);

// 4d) 回归：生辰模式中文性别 --gender=男 与 --gender=male 大运一致
const dyEn = run(['--year=2000', '--month=1', '--day=1', '--hour=12', '--minute=0', '--gender=male', '--dayun']);
const dyCn = run(['--year=2000', '--month=1', '--day=1', '--hour=12', '--minute=0', '--gender=男', '--dayun']);
eq('--gender=男 与 --gender=male 大运一致', dyCn.大运.map((x) => x.干支), dyEn.大运.map((x) => x.干支));

// 5) 非法输入
let threw = false;
try { run(['--pillars=甲子,乙丑,丙寅']); } catch { threw = true; }
eq('三柱被拒绝', threw, true);
threw = false;
try { run(['--pillars=甲子,乙丑,丙X,丁卯']); } catch { threw = true; }
eq('非法干支被拒绝', threw, true);

// 6) 流年 / 大运层
const ln = run(['--pillars=甲子,丙寅,甲子,丙寅', '--target-year=2026']);
eq('2026 流年干支', ln.流年.干支, '丙午');
eq('子年生人 2026 冲太岁（岁破）', ln.流年.太岁关系, ['冲太岁（岁破）']);
eq('午年生人 2026 值太岁 + 午午自刑', run(['--pillars=庚午,癸未,甲子,丙寅', '--target-year=2026']).流年.太岁关系, ['值太岁', '自刑太岁']);
eq('丑年生人 2026 害太岁', run(['--pillars=乙丑,戊寅,甲子,丙寅', '--target-year=2026']).流年.太岁关系, ['害太岁']);
eq('卯年生人 2026 破太岁', run(['--pillars=丁卯,壬寅,甲子,丙寅', '--target-year=2026']).流年.太岁关系, ['破太岁']);
eq('2027 流年干支', ln.流年 ? run(['--pillars=甲子,丙寅,甲子,丙寅', '--target-year=2027']).流年.干支 : '', '丁未');
eq('未年 2027 华盖自局', run(['--pillars=甲子,丙寅,甲子,丙寅', '--target-year=2027']).流年.命中神煞.includes('华盖'), true);
eq('流年层带口径说明', String(ln.流年.口径).includes('立春'), true);
eq('专业模式 --dayun 被拒绝', (() => { try { run(['--pillars=甲子,丙寅,甲子,丙寅', '--dayun']); return false; } catch { return true; } })(), true);

// 7) 大运与 dzcmemory 引擎互校
{
  const out = execFileSync(process.execPath, [calc, '--year=1989', '--month=4', '--day=9', '--hour=17', '--minute=40', '--gender=female'], { encoding: 'utf8', cwd: path.dirname(calc) });
  const ts = JSON.parse(out.slice(out.indexOf('{\n'), out.lastIndexOf('}') + 1));
  const mine = run(['--year=1989', '--month=4', '--day=9', '--hour=17', '--minute=40', '--gender=female', '--dayun']);
  eq('大运干支序列与 TS 引擎一致', mine.大运.map((x) => x.干支), ts.bazi.dayun.map((x) => x.ganZhi.gan + x.ganZhi.zhi));
  eq('大运起运岁与 TS 引擎一致', mine.大运.map((x) => x.起运岁), ts.bazi.dayun.map((x) => x.startAge));
  eq('每运都带太岁/引动/神煞三项', mine.大运.every((x) => ['太岁关系', '引动本命', '命中神煞'].every((k) => x[k] !== undefined)), true);
}

// 7b) 专业模式用 --dayun-list（上游给运程，本脚本只查表）
{
  const dl = run(['--pillars=己巳,戊辰,己亥,癸酉', '--dayun-list=己巳@9-18,庚午@19-28,辛未@29-38']);
  eq('dayun-list 条数', dl.大运.length, 3);
  eq('dayun-list 干支', dl.大运.map((x) => x.干支), ['己巳', '庚午', '辛未']);
  eq('dayun-list 起运岁', dl.大运.map((x) => x.起运岁), [9, 19, 29]);
  eq('dayun-list 首运羊刃（己干刃巳）', dl.大运[0].命中神煞, ['羊刃']);
  eq('dayun-list 首运冲日支亥', dl.大运[0].引动本命.map((x) => `${x.柱}${x.本命支}:${x.关系.join('/')}`), ['年巳:同支', '日亥:六冲']);
  eq('dayun-list 来源标注', dl.大运[0].来源.includes('上游'), true);
  eq('非法 dayun-list 干支被拒', (() => { try { run(['--pillars=己巳,戊辰,己亥,癸酉', '--dayun-list=己X@9']); return false; } catch { return true; } })(), true);
  const born = run(['--year=1989', '--month=4', '--day=9', '--hour=17', '--minute=40', '--gender=female', '--dayun-list=己巳@9-18,庚午@19-28,辛未@29-38']);
  eq('两种模式给同一大运结果一致', born.大运.map((x) => x.命中神煞), dl.大运.map((x) => x.命中神煞));
}

// 8) 太岁关系：子午冲、丑午害、卯午破、午午值
const pairs = [['甲子', '午', '冲太岁（岁破）'], ['乙丑', '午', '害太岁'], ['丁卯', '午', '破太岁'], ['庚午', '午', '值太岁'], ['癸未', '午', '破太岁?']];
for (const [yp, yzhi, want] of pairs.slice(0, 4)) {
  const got = run([`--pillars=${yp},丙寅,甲子,丙寅`, '--target-year=2026']).流年.太岁关系;
  eq(`年支${yp[1]} 见 2026 午 → ${want}`, got.includes(want), true);
}
// 三刑：寅年见 2026 午 无刑；巳年见 寅/申 才刑，这里验证自刑支（辰午酉亥）见流年午不作自刑
eq('辰年见午不犯太岁', run(['--pillars=壬辰,丙寅,甲子,丙寅', '--target-year=2026']).流年.太岁关系, []);
eq('酉年见午不犯太岁', run(['--pillars=癸酉,丙寅,甲子,丙寅', '--target-year=2026']).流年.太岁关系, []);

// 9) 输入校验：非要静默算出「abc 流年 → 庚申」那种假数据
const badCli = (args) => {
  const p = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  return { code: p.status, err: String(p.stderr || '') };
};
const s1 = badCli(['--pillars=甲子,乙丑,丙寅,丁卯', '--target-year=abc']);
eq('target-year=abc 被拒，不产出假流年', [s1.code, /四位公元年/.test(s1.err)], [2, true]);
const s2 = badCli(['--pillars=甲子,乙丑,丙寅,丁卯', '--dayun-list=XX@1-10']);
eq('非法大运干支被拒', [s2.code, /干支不合法/.test(s2.err)], [2, true]);
eq('合法 target-year 正常回流年', run(['--pillars=甲子,乙丑,丙寅,丁卯', '--target-year=2026']).流年.柱, '2026 流年');

console.log(bad ? `\n${bad}/${n} FAILED` : `\nALL ${n} PASS`);
process.exit(bad ? 1 : 0);
