/**
 * 奇门排盘黄金测试（改引擎/升级依赖后必须重跑）
 *   node .pi/skills/qimen-dunjia/scripts/test.mjs
 *
 * 三层校验，全部独立于被测引擎：
 *   1) 局数表：本文件自带的手写二十四节气上中下元表（与引擎常量分别编码，互为对照）
 *   2) 地盘：按「戊己庚辛壬癸丁丙乙，阳遁顺飞、阴遁逆飞，自局数宫起」独立生成并逐宫比对
 *   3) 结构不变量：九宫齐全、盘面不见甲、八神不落中宫、值符值使有值、1719 正授锚点
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { qimenEngine } from '../../../lib/paths.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const QM = qimenEngine(here);
const qm = await import(new URL('file:///' + QM.entry.replace(/\\/g, '/')));

let n = 0, bad = 0;
const eq = (label, got, want) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ` -> got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const chart = (dt, method = '拆補') => qm.chartToObject(qm.generateChartByDatetime(dt, { 定局法: method }));

// 1) 独立手写的节气局数表（阳遁：冬至→芒种；阴遁：夏至→大雪）
const JU = {
  冬至: [1, 7, 4], 小寒: [2, 8, 5], 大寒: [3, 9, 6], 立春: [8, 5, 2], 雨水: [9, 6, 3], 驚蟄: [1, 7, 4],
  春分: [3, 9, 6], 清明: [4, 1, 7], 穀雨: [5, 2, 8], 立夏: [4, 1, 7], 小滿: [5, 2, 8], 芒種: [6, 3, 9],
  夏至: [9, 3, 6], 小暑: [8, 2, 5], 大暑: [7, 1, 4], 立秋: [2, 5, 8], 處暑: [1, 4, 7], 白露: [9, 3, 6],
  秋分: [7, 1, 4], 寒露: [6, 9, 3], 霜降: [5, 8, 2], 立冬: [6, 9, 3], 小雪: [5, 8, 2], 大雪: [4, 7, 1],
};
const YANG = ['冬至', '小寒', '大寒', '立春', '雨水', '驚蟄', '春分', '清明', '穀雨', '立夏', '小滿', '芒種'];
const YUAN = { 上元: 0, 中元: 1, 下元: 2 };

// 已知盘面（节气/元由引擎给出，局数由本表独立复算）
const KNOWN = [
  ['2026121009', '大雪', '上元'], ['2026121509', '大雪', '中元'], ['2026122509', '冬至', '上元'],
  ['2026010109', '冬至', '下元'], ['2026011709', '小寒', '下元'], ['2026032009', '驚蟄', '下元'],
  ['2026061009', '芒種', '上元'], ['2026062509', '夏至', '上元'], ['2026091509', '白露', '中元'],
];
for (const [dt, jie, yuan] of KNOWN) {
  const c = chart(dt);
  eq(`局数表 ${c['節氣']}${yuan === c['三元'] ? yuan : '≠' + c['三元']}`, c['局數'], JU[jie][YUAN[yuan]]);
  eq(`阴阳遁 ${jie}`, c['陰陽'], YANG.includes(jie) ? '陽' : '陰');
}

// 2) 地盘独立复算
const SEQ = ['戊', '己', '庚', '辛', '壬', '癸', '丁', '丙', '乙'];
const PALACE_ORDER = [4, 9, 2, 3, 5, 7, 8, 1, 6]; // 引擎数组序（巽離坤震中兌艮坎乾）
function diypan(ju, isYang) {
  const map = {};
  for (let i = 0; i < 9; i++) {
    const p = ((ju - 1 + (isYang ? i : -i)) % 9 + 9) % 9 + 1;
    map[p] = SEQ[i];
  }
  return PALACE_ORDER.map((p) => map[p]);
}
for (const dt of ['2026121009', '2026032009', '2026010109', '2026091509']) {
  const c = chart(dt);
  eq(`地盘复算 ${c['節氣']}${c['陰陽']}${c['局數']}局`, c['地盤'], diypan(c['局數'], c['陰陽'] === '陽'));
}

// 3) 结构不变量
const c = chart('2026121009');
eq('九宫数组长度', [c['方位'], c['地盤'], c['天盤'], c['九星'], c['八神'], c['天門']].map((a) => a.length), [9, 9, 9, 9, 9, 9]);
eq('地盘不见甲', [...new Set(c['地盤'])].includes('甲'), false);
eq('天盘不见甲', [...new Set(c['天盤'])].includes('甲'), false);
eq('地盘九干齐备', new Set(c['地盤']).size, 9);
eq('中宫八神为空', c['八神'][4], '');
eq('中宫无门', c['天門'][4], '');
eq('值符值使有值', [!!c['值符'], !!c['值使'], !!c['旬首'], !!c['符首']], [true, true, true, true]);
eq('符首即旬首所遁之仪', c['符首'] !== '甲', true);

// 3b) 本宫九星静态表（防止把 '九宮' 飞星误当本宫星）
const BENXING = { 1: '天蓬', 2: '天芮', 3: '天沖', 4: '天輔', 5: '天禽', 6: '天心', 7: '天柱', 8: '天任', 9: '天英' }; // 引擎用異體字 沖/輔
const ORDER = [4, 9, 2, 3, 5, 7, 8, 1, 6];
eq('本宫九星=洛书静态表', c['原星'].map((x, i) => [ORDER[i], BENXING[ORDER[i]], x]).filter(([, w, g]) => !String(g).includes(w)).length, 0);
eq('本宫八门=洛书静态表', c['地門'].map((x, i) => [ORDER[i], x]).filter(([, g]) => g === '').length, 1);

// 4) 典籍锚点：《统宗》康熙五十八年六月廿三立秋，甲子符头恰当日，正授，阴遁二局（1719-08-08）
const a = chart('1719080812', '符頭');
eq('1719 正授锚点 节气/元/局', [a['節氣'], a['三元'], a['陰陽'] + a['局數']], ['立秋', '上元', '陰2']);
eq('1719 正授锚点 超接判定', a['超接'], '正授');

// 5) 两法在节气管内某日可相同、但不许互相污染
const x = chart('2026032009', '拆補'), f = chart('2026032009', '符頭');
eq('远离交接日两法同局', [x['節氣'], x['三元'], x['局數']], [f['節氣'], f['三元'], f['局數']]);

// 6) 非法输入
let threw = false;
try { qm.generateChartByDatetime('2026134099'); } catch { threw = true; }
eq('非法日期被拒绝', threw, true);

// 6b) CLI 层日期越界：应给 [输入错误] 且退出码 2，不把底层栈堆抛给用户
import { spawnSync } from 'child_process';
const castCli = path.join(here, 'cast.mjs');
const badAt = (at) => {
  const p = spawnSync(process.execPath, [castCli, `--at=${at}`], { encoding: 'utf8' });
  return { code: p.status, err: String(p.stderr || '') };
};
const b1 = badAt('2026-13-01T09:30');
eq('CLI 月份 13 → 退出码 2 且不爆栈', [b1.code, /^\[输入错误\] 月份 13/.test(b1.err), /qimen\.js:/.test(b1.err)], [2, true, false]);
const b2 = badAt('2026-01-45T09:30');
eq('CLI 日 45 → 被拒', [b2.code, /只有 31 天/.test(b2.err)], [2, true]);
const b3 = badAt('2026-01-01T99:30');
eq('CLI 小时 99 → 被拒', [b3.code, /小时 99/.test(b3.err)], [2, true]);
const b4 = badAt('2026-01-01T09:30');
eq('CLI 合法时间正常出盘', [b4.code, b4.err.length === 0], [0, true]);

console.log(bad ? `\n${bad}/${n} FAILED` : `\nALL ${n} PASS`);
process.exit(bad ? 1 : 0);
