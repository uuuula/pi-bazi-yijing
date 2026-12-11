/**
 * 六十四卦速查表生成器：逐卦调用 cast.mjs（代码算事实），输出 Markdown。
 *   node .pi/skills/liuyao/scripts/gua-table.mjs > .pi/skills/yijing-classics/references/64-gua.md
 * 表内 卦名/八宫/世爻/卦体 全部来自排盘引擎，不手写，避免手抄错行。
 */
import { execFileSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const cast = path.join(here, 'cast.mjs');
const TRI = { 乾: [1, 1, 1], 兑: [1, 1, 0], 离: [1, 0, 1], 震: [1, 0, 0], 巽: [0, 1, 1], 坎: [0, 1, 0], 艮: [0, 0, 1], 坤: [0, 0, 0] };
const rows = [];
for (const up of Object.keys(TRI)) for (const low of Object.keys(TRI)) {
  const lines = [...TRI[low], ...TRI[up]].map((b) => (b ? 7 : 8)).join(',');
  const d = JSON.parse(execFileSync(process.execPath, [cast, '--method=coins', '--at=2026-01-01T12:00', `--lines=${lines}`], { encoding: 'utf8' }));
  rows.push({ 序: d.本卦.八宫序, 卦名: d.本卦.卦名, 上卦: up, 下卦: low, 八宫: d.本卦.八宫, 宫五行: d.本卦.宫五行, 世爻: d.本卦.世爻位, 卦体: d.本卦.卦体, 六爻: d.六爻.map((r) => r.爻辰).reverse().join(' ') });
}
const byGong = {};
rows.forEach((r) => (byGong[r.八宫] = byGong[r.八宫] || []).push(r));
const SEQ = ['乾', '坎', '艮', '震', '巽', '离', '坤', '兑'];
const SEQORDER = ['本宫卦', '一世卦', '二世卦', '三世卦', '四世卦', '五世卦', '游魂卦', '归魂卦'];
console.log('# 六十四卦速查表（八宫序列，代码生成）');
console.log('');
console.log('> 由 `node .pi/skills/liuyao/scripts/gua-table.mjs` 调用 `cast.mjs` 生成，勿手改。');
console.log('> 世爻位：本宫卦=6，一至五世卦=1..5，游魂=4，归魂=3；应爻=世爻隔三位。');
console.log('');
for (const g of SEQ) {
  console.log(`## ${g}宫（${byGong[g][0].宫五行}）`);
  console.log('');
  console.log('| 宫序 | 卦名 | 上/下卦 | 世爻 | 卦体 | 六爻纳甲（上→初） |');
  console.log('|---|---|---|---|---|---|');
  byGong[g].sort((a, b) => SEQORDER.indexOf(a.序) - SEQORDER.indexOf(b.序));
  byGong[g].forEach((r) => console.log(`| ${r.序} | ${r.卦名} | ${r.上卦}/${r.下卦} | ${r.世爻} | ${r.卦体 || ''} | ${r.六爻} |`));
  console.log('');
}
