/**
 * 六爻排盘引擎黄金测试（仅标准库，可反复跑）
 *   node .pi/skills/liuyao/scripts/test.mjs
 * 断言来源：八卦结构性自检 + 已人工核对的盘面（山水蒙一案的时间卦回归）。
 */
import { execFileSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const cast = path.join(here, 'cast.mjs');
let n = 0, bad = 0;
const run = (args) => JSON.parse(execFileSync(process.execPath, [cast, ...args], { encoding: 'utf8' }));
const eq = (label, got, want) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ` -> got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

// 1. 时间卦回归：与 2026-12-08 某案已核对盘面一致
const t = run(['--method=time', '--at=2026-12-08T11:21', '--question=regress']);
eq('时间卦 本卦/互卦/变卦', [t.本卦.卦名, t.互卦.卦名, t.变卦.卦名], ['山水蒙', '地雷复', '地水师']);
eq('时间卦 世爻位', t.本卦.世爻位, 4);
eq('时间卦 纳甲六爻(初→上)', t.六爻.map((r) => r.爻辰), ['戊寅', '戊辰', '戊午', '丙戌', '丙子', '丙寅']);
eq('时间卦 六亲', t.六爻.map((r) => r.六亲), ['父母', '子孙', '兄弟', '子孙', '官鬼', '父母']);
eq('时间卦 世应', t.六爻.map((r) => r.世应), ['应', '', '', '世', '', '']);
eq('时间卦 四柱', t.起卦时间.四柱, { 年: '丙午', 月: '庚子', 日: '丙辰', 时: '甲午' });
eq('时间卦 旬空', t.旬空, '子丑');

// 2. 摇卦：多动能 + 变爻
const c = run(['--method=coins', '--at=2026-12-10T09:30', '--lines=9,8,7,6,7,8']);
eq('摇卦 本卦→变卦', [c.本卦.卦名, c.变卦.卦名], ['水火既济', '泽山咸']);
eq('摇卦 动爻', c.变卦.动爻, [1, 4]);
eq('摇卦 错卦/综卦', [c.错卦.卦名, c.综卦.卦名], ['火水未济', '火水未济']);
eq('摇卦 变爻填充', c.六爻.filter((r) => r.动爻).map((r) => r.变爻), ['丙辰', '丁亥']);

// 3. 兑/巽 撞车回归（原表 兑 误写 [0,1,1] 与 巽 重复）
const d = run(['--method=coins', '--at=2026-12-10T09:30', '--lines=7,7,8,7,7,8']);
eq('兑为泽 卦名/八宫/世', [d.本卦.卦名, d.本卦.八宫, d.本卦.世爻位], ['兑为泽', '兑', 6]);
eq('兑为泽 纳甲', d.六爻.map((r) => r.爻辰), ['丁巳', '丁卯', '丁丑', '丁亥', '丁酉', '丁未']);

// 4. 六冲/六合卦（按纳支位置推导）
eq('乾为天=六冲卦', run(['--method=coins', '--at=2026-01-01T12:00', '--lines=7,7,7,7,7,7']).本卦.卦体, '六冲卦');
eq('地天泰=六合卦', run(['--method=coins', '--at=2026-01-01T12:00', '--lines=7,7,7,8,8,8']).本卦.卦体, '六合卦');

// 5. 非法输入必须报错退出（且必须是友好提示，不是底层爆栈）
let threw = false;
try { run(['--method=coins', '--at=2026-01-01T12:00', '--lines=7,7,7,7,7,5']); } catch { threw = true; }
eq('非法爻值被拒绝', threw, true);

// 5b. 日期越界：应给 [输入错误] 提示并以退出码 2 结束
const badDate = (args) => {
  try { execFileSync(process.execPath, [cast, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); return { code: 0, msg: '' }; }
  catch (e) { return { code: e.status, msg: String(e.stderr || '') }; }
};
const d13 = badDate(['--method=time', '--at=2026-13-45T99:99']);
eq('月份越界被拒绝且不爆栈', [d13.code, /^\[输入错误\] 月份 13/.test(d13.msg), /at .*cast\.mjs/.test(d13.msg)], [2, true, false]);
const dFeb = badDate(['--method=time', '--at=2026-02-30T09:30']);
eq('2月30日被拒绝', [dFeb.code, /只有 28 天/.test(dFeb.msg)], [2, true]);
const dHour = badDate(['--method=coins', '--at=2026-01-01T25:00', '--lines=7,7,7,7,7,7']);
eq('小时越界被拒绝', [dHour.code, /小时 25/.test(dHour.msg)], [2, true]);
// 正例：闰年 2月29 合法
eq('2024-02-29 合法', run(['--method=time', '--at=2024-02-29T12:00']).起卦时间.四柱.日.length, 2);

// 6) 经文层（维基文库抓取件）
const j = t.经文 || {};
eq('经文来源已加载', j.来源 && j.来源.status, 'loaded');
eq('经文覆盖 64 卦', j.来源 && j.来源.count, 64);
eq('本卦经文=蒙', [j.本卦 && j.本卦.经文卦名, j.本卦 && j.本卦.序], ['蒙', 4]);
eq('蒙卦辞起首', (j.本卦.卦辞 || '').slice(0, 3), '蒙：亨');
eq('动爻爻辞', j.当动之爻, [{ 位: 6, 爻题: '上九', 爻辞: '擊蒙，不利為寇，利禦寇。' }]);
eq('变卦经文=师', j.变卦 && j.变卦.经文卦名, '师');
eq('爻数=6', j.本卦.爻.length, 6);
eq('爻题与卦画同阴阳(蒙)', j.本卦.爻.map((a) => a.爻题), ['初六', '九二', '六三', '六四', '六五', '上九']);

console.log(bad ? `\n${bad}/${n} FAILED` : `\nALL ${n} PASS`);
process.exit(bad ? 1 : 0);
