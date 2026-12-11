/**
 * 奇门三方定局对照矩阵（报告工具，不做流派对错判断）
 *   node .pi/skills/qimen-dunjia/scripts/verify.mjs
 *
 * 对照对象：
 *   A 主引擎 拆补法（节气交接时刻切元）
 *   B 主引擎 符头法（日柱旬首定元，含超神接气）
 *   C Rust 引擎 @spensercai/qimen-wasm（时家·符头定元·转盘）
 *
 * 唯一硬性判定：阳遁/阴遁的归属。三家都按「冬至后阳遁、夏至后阴遁」，
 * 若 A 与 C 的阴阳遁不同，说明某一家的历法或定局实现出错 → FAIL。
 * 局数/三元差异属于流派口径，只统计，不判失败。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { qimenEngine, pkgDir } from '../../../lib/paths.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const QM = qimenEngine(here);
const url = (p) => new URL('file:///' + p.replace(/\\/g, '/'));
const qm = await import(url(QM.entry));
const WASM = pkgDir('@spensercai/qimen-wasm', here);
const wasm = await import(url(path.join(WASM, 'qimen_wasm.js')));
wasm.initSync({ module: fs.readFileSync(path.join(WASM, 'qimen_wasm_bg.wasm')) });

const pad = (n) => String(n).padStart(2, '0');
const YUAN = { upper: '上元', middle: '中元', lower: '下元' };
const CASES = [];
for (const [y, mo, list] of [
  [2026, 12, [1, 5, 8, 10, 15, 21, 22, 25, 31]], [2026, 6, [5, 10, 15, 20, 21, 25, 30]],
  [2024, 2, [2, 4, 6, 10, 19]], [2026, 3, [5, 15, 20, 25]], [2026, 9, [7, 15, 22, 23]],
  [1719, 8, [5, 8, 12, 20]], [2026, 1, [1, 5, 17, 20]],
]) for (const d of list) CASES.push([y, mo, d, 9]);

let n = 0, dunBad = 0, agreeAll = 0, agreeFutou = 0;
const lines = [];
for (const [y, mo, d, h] of CASES) {
  const dt = `${y}${pad(mo)}${pad(d)}${pad(h)}`;
  const A = qm.chartToObject(qm.generateChartByDatetime(dt, { 定局法: '拆補' }));
  const B = qm.chartToObject(qm.generateChartByDatetime(dt, { 定局法: '符頭' }));
  const C = wasm.calculate({ year: y, month: mo, day: d, hour: h, minute: 0 });
  const cDun = C.dun === 'yang' ? '陽' : '陰';
  n++;
  if (A['陰陽'] !== cDun) dunBad++;
  const juC = `${cDun}${C.ju}`;
  if (A['局數'] === C.ju && A['陰陽'] === cDun) agreeAll++;
  if (B['局數'] === C.ju && B['陰陽'] === cDun) agreeFutou++;
  lines.push(`${y}-${pad(mo)}-${pad(d)}  ${B['日柱']}  拆补 ${A['節氣']}${A['三元']}${A['陰陽']}${A['局數']}  符头 ${B['節氣']}${B['三元']}${B['陰陽']}${B['局數']}  Rust ${YUAN[C.yuan]}${juC}  ${A['陰陽'] === cDun ? '' : '⚠阴阳遁不一致'}`);
}
console.log('日期(UTC+8)      日柱  拆补定局              符头定局              Rust定局        备注');
lines.forEach((l) => console.log(l));
console.log(`\n样本 ${n}：阴阳遁冲突 ${dunBad}；拆补==Rust ${agreeAll}；符头==Rust ${agreeFutou}。`);
console.log('解读：Rust 引擎按节气交接日切节气、按日柱旬首定元，故介于本仓库两法之间；');
console.log('      流派口径分歧不判失败，写报告时只需显式声明用了哪一法（ruleset 字段）。');
process.exit(dunBad ? 1 : 0);
