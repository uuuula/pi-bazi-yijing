/**
 * 经文层校验：Wikisource 抓来的 64 卦 / 384(+2) 爻题，必须与排盘引擎的卦画结构逐爻同阴阳。
 *   node .pi/skills/yijing-classics/scripts/test_zhouyi.mjs
 *
 * 跨源互校：文本爻题（初九=底爻阳）来自维基文库，卦画来自 liuyao 引擎的八卦 bits + 八宫结构表。
 * 任一侧写错（例如曾出现的 兑 与 巽 bits 撞车）都会在这里暴露。
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.resolve(here, '..');
const data = JSON.parse(fs.readFileSync(path.join(SKILL, 'references', 'zhouyi-64.json'), 'utf8'));
const cast = path.resolve(here, '../../liuyao/scripts/cast.mjs');

const TRI = { 乾: [1, 1, 1], 兑: [1, 1, 0], 离: [1, 0, 1], 震: [1, 0, 0], 巽: [0, 1, 1], 坎: [0, 1, 0], 艮: [0, 0, 1], 坤: [0, 0, 0] };
const SYM = { 天: '乾', 泽: '兑', 火: '离', 雷: '震', 风: '巽', 水: '坎', 山: '艮', 地: '坤' };

// 短名 → 通行本全卦名（引擎 STRUCT 用的写法）
const FULL = {
  乾: '乾为天', 坤: '坤为地', 屯: '水雷屯', 蒙: '山水蒙', 需: '水天需', 讼: '天水讼', 师: '地水师',
  比: '水地比', 小畜: '风天小畜', 履: '天泽履', 泰: '地天泰', 否: '天地否', 同人: '天火同人',
  大有: '火天大有', 谦: '地山谦', 豫: '雷地豫', 随: '泽雷随', 蛊: '山风蛊', 临: '地泽临', 观: '风地观',
  噬嗑: '火雷噬嗑', 贲: '山火贲', 剥: '山地剥', 复: '地雷复', 无妄: '天雷无妄', 大畜: '山天大畜',
  颐: '山雷颐', 大过: '泽风大过', 坎: '坎为水', 离: '离为火', 咸: '泽山咸', 恒: '雷风恒',
  遁: '天山遁', 大壮: '雷天大壮', 晋: '火地晋', 明夷: '地火明夷', 家人: '风火家人', 睽: '火泽睽',
  蹇: '水山蹇', 解: '雷水解', 损: '山泽损', 益: '风雷益', 夬: '泽天夬', 姤: '天风姤', 萃: '泽地萃',
  升: '地风升', 困: '泽水困', 井: '水风井', 革: '泽火革', 鼎: '火风鼎', 震: '震为雷', 艮: '艮为山',
  渐: '风山渐', 归妹: '雷泽归妹', 丰: '雷火丰', 旅: '火山旅', 巽: '巽为风', 兑: '兑为泽',
  涣: '风水涣', 节: '水泽节', 中孚: '风泽中孚', 小过: '雷山小过', 既济: '水火既济', 未济: '火水未济',
};

let n = 0, bad = 0;
const eq = (label, got, want) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { bad++; console.log(`FAIL ${label} -> got ${JSON.stringify(got).slice(0, 180)}, want ${JSON.stringify(want).slice(0, 180)}`); }
};

function bitsOf(fullName) {
  const pure = fullName.match(/^([乾坤震巽坎离艮兑])为/);     // 八纯卦
  if (pure) return [...TRI[pure[1]], ...TRI[pure[1]]];
  const up = SYM[fullName[0]], low = SYM[fullName[1]];
  if (!up || !low) return null;
  return [...TRI[low], ...TRI[up]];                          // 卦名 = 上X下Y
}

// 引擎侧的 64 卦名集合（不写死，从排盘脚本反查）
const engineNames = new Set();
for (const up of Object.keys(TRI)) for (const low of Object.keys(TRI)) {
  const lines = [...TRI[low], ...TRI[up]].map((b) => (b ? 7 : 8)).join(',');
  const d = JSON.parse(execFileSync(process.execPath, [cast, '--method=coins', '--at=2026-01-01T12:00', `--lines=${lines}`], { encoding: 'utf8' }));
  engineNames.add(d.本卦.卦名);
}

eq('抓到卦数', data.count, 64);
eq('通行本序（前5）', data.gua.slice(0, 5).map((g) => g.卦名), ['乾', '坤', '屯', '蒙', '需']);
eq('通行本序（末两卦）', data.gua.slice(-2).map((g) => [g.序, g.卦名]), [[63, '既济'], [64, '未济']]);

let yaoTotal = 0;
for (const g of data.gua) {
  const full = FULL[g.卦名];
  eq(`${g.卦名} 全卦名在引擎 64 卦表内`, engineNames.has(full), true);
  const bits = bitsOf(full);
  if (!bits) { eq(`${g.卦名} 可由卦名反推卦画`, false, true); continue; }
  const want = bits.map((b, i) => i === 0 ? '初' + (b ? '九' : '六') : i === 5 ? '上' + (b ? '九' : '六') : (b ? '九' : '六') + '二三四五'[i - 1]);
  // 实际爻题按文档出现顺序取（不用 want 反查，否则等于自证）
  const got = Object.keys(g.爻辞).filter((k) => !k.startsWith('用'));
  eq(`${g.卦名} 爻题与卦画同阴阳`, got, want);
  eq(`${g.卦名} 六爻齐备`, got.every(Boolean), true);
  if (g.卦名 === '乾') eq('乾 有用九', Object.keys(g.爻辞).includes('用九'), true);
  if (g.卦名 === '坤') eq('坤 有用六', Object.keys(g.爻辞).includes('用六'), true);
  eq(`${g.卦名} 卦辞长度合理且未混入传文`, g.卦辞.length > 1 && g.卦辞.length <= 45 && !/子曰|彖曰|象曰|初九/.test(g.卦辞), true);
  const all = [g.卦辞, ...Object.values(g.爻辞)].join('');
  eq(`${g.卦名} 无 wikitext/HTML 残留`, /<|>|\{\{|\[\[|-\{|style=/.test(all), false);
  yaoTotal += Object.keys(g.爻辞).length;
}
eq('乾坤两卦之外都是六爻', yaoTotal, 384 + 2);

console.log(bad ? `\n${bad}/${n} FAILED —— 先修解析，不要引用 zhouyi-64.md 出原文` : `\nALL ${n} PASS（64 卦 / ${yaoTotal} 爻题与卦画逐爻对齐）`);
process.exit(bad ? 1 : 0);
