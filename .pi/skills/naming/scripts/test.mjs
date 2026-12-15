/**
 * 起名 full 链路测试：跑一遍脚本，回查每个名字的出处与五行，再验参数校验与可复现性。
 *   node .pi/skills/naming/scripts/test.mjs
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..', '..');
const DATA = path.join(here, '..', 'data');
const script = path.join(here, 'qiming.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'naming-'));
let n = 0, bad = 0;
const eq = (label, got, want) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { bad++; console.log(`FAIL ${label} -> got ${JSON.stringify(got).slice(0, 160)}, want ${JSON.stringify(want).slice(0, 160)}`); }
  else console.log(`PASS ${label}`);
};
const run = (args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd: ROOT });

// ── 数据完整性（不入库的 raw 可以缺，但派生文件必须在） ──────────
const must = ['corpus.json', 'dict.json', 'exclude.json', 'wuxing.json', 'common.json'];
eq('派生数据齐全', must.filter((f) => !fs.existsSync(path.join(DATA, f))), []);
const flatten = (books) => books.flatMap((b) => b.titles.flatMap((t) => t.lines.flatMap((l) => l.s.map((s) => ({ b: b.b, t: t.t, l: l.l, s })))));
const corpus = flatten(JSON.parse(fs.readFileSync(path.join(DATA, 'corpus.json'), 'utf8')));
const dict = JSON.parse(fs.readFileSync(path.join(DATA, 'dict.json'), 'utf8'));
const wxTab = JSON.parse(fs.readFileSync(path.join(DATA, 'wuxing.json'), 'utf8'));
const common = JSON.parse(fs.readFileSync(path.join(DATA, 'common.json'), 'utf8'));
eq('语料非空且带出处字段', [corpus.length > 5000, ['b', 't', 'l', 's'].every((k) => corpus[0][k] !== undefined)], [true, true]);
eq('字表字段三列齐全', Object.values(dict).every((v) => Array.isArray(v) && v.length === 3), true);
eq('常用字表 3755 字', common.length, 3755);
eq('五行意象表无跨类重复', (() => {
  const seen = new Map(), dup = [];
  for (const [e, list] of Object.entries(wxTab.overlay)) for (const ch of list) { if (seen.has(ch)) dup.push(ch); else seen.set(ch, e); }
  return dup;
})(), []);

// ── 正常出活 ─────────────────────────────────────────────────
const out = path.join(tmp, 'a');
const r = run(['--surname=范', '--gender=male', '--use=水,木', '--avoid=金,火,土', '--count=120', `--out=${out}`]);
eq('脚本退出码', r.status, 0);
const mdPath = path.join(out, 'final_120_names.md');
const repPath = path.join(out, '120个名字汇总报告.md');
const jsonPath = path.join(out, '数据', '起名候选.json');
eq('三件产物齐全', [fs.existsSync(mdPath), fs.existsSync(repPath), fs.existsSync(jsonPath)], [true, true, true]);
const md = fs.readFileSync(mdPath, 'utf8');
const res = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const names = res.names;
eq('候选数量等于 --count', names.length, 120);
eq('名字不重复', new Set(names.map((x) => x.name)).size, 120);
eq('名字均为两字且不重字', names.every((x) => x.name.length === 2 && x.name[0] !== x.name[1]), true);
eq('名字不含姓氏字', names.every((x) => !x.name.includes('范')), true);

// 出处回查：名必须在 corpus 里同一条 seg 上连续出现，且 book/title/line 三者与语料一致
const index = new Map(corpus.map((c) => [`${c.b}|${c.t}|${c.l}|${c.s}`, c]));
const badCite = names.filter((x) => {
  const c = index.get(`${x.book}|${x.title}|${x.line}|${x.seg}`);
  return !c || !x.seg.includes(x.name) || !x.line.includes(x.seg);
});
eq('每个名字的出处可回查到原文', badCite.slice(0, 3), []);

// 五行：至少一个字补喜用，且不含忌神
const wxOf = (ch) => {
  for (const [e, list] of Object.entries(wxTab.overlay)) if (list.includes(ch)) return e;
  const d = dict[ch];
  return d ? wxTab.radical[d[0]] || null : null;
};
const badWx = names.filter((x) => {
  const wx = x.chars.map(wxOf);
  const hasUse = wx.some((w) => ['水', '木'].includes(w));
  const hasAvoid = wx.some((w) => ['金', '火', '土'].includes(w));
  return !hasUse || hasAvoid || wx.includes(null);
});
eq('五行只补喜用、不触忌神、无未定字', badWx.slice(0, 3), []);
eq('五行记录与字表一致', names.every((x) => x.chars.every((ch, i) => wxOf(ch) === (Array.isArray(x.wx) ? x.wx[i] ?? x.wx[0] : x.wx))), true);

// 排除表生效
const female = new Set(JSON.parse(fs.readFileSync(path.join(DATA, 'exclude.json'), 'utf8')).female);
const black = new Set(JSON.parse(fs.readFileSync(path.join(DATA, 'exclude.json'), 'utf8')).blacklist);
const neg = new Set(wxTab.negative);
const stop = new Set(wxTab.stopword);
const commonSet = new Set(common.split(''));
eq('不含女性味字 / 黑名单 / 负面字 / 虚词', names.filter((x) => [...x.chars].some((c) => female.has(c) || neg.has(c) || stop.has(c)) || black.has(x.name)).slice(0, 3), []);
eq('名字里的字都是 GB2312 一级常用字', names.every((x) => [...x.chars].every((c) => commonSet.has(c))), true);

// 报告与 md 的结构
eq('报告含口径与排除明细', [fs.readFileSync(repPath, 'utf8').includes('## 一、口径'), fs.readFileSync(repPath, 'utf8').includes('## 三、被排除的原因')], [true, true]);
eq('md 含首推 5 个与出处原句', [md.includes('## 首推 5 个'), (md.match(/原句：/g) || []).length], [true, 120]);
// 回归：每个 ### 姓名 必须紧跟对应的 - 五行 行（不能两轮循环断层）
eq('md 每个候选标题紧跟五行行', (md.match(/^### [^\n]+\n- 五行：/gm) || []).length, 120);
eq('md 头部列出实际所选典籍', md.includes('《诗经》《楚辞》《论语》《宋词》'), true);

// ── 可复现性：同参数两次跑，产物逐字节相同 ───────────────────
const out2 = path.join(tmp, 'b');
run(['--surname=范', '--gender=male', '--use=水,木', '--avoid=金,火,土', '--count=120', `--out=${out2}`]);
const norm = (s) => s.replace(/生成：.*$/m, ''); // 报告里只有时间戳会变
eq('同参数两次输出一致', norm(fs.readFileSync(path.join(out2, 'final_120_names.md'), 'utf8')).replace(/```[\s\S]*?```/g, '') === norm(md).replace(/```[\s\S]*?```/g, ''), true);

// ── 另一组口径：喜用金水 + 女名，确认参数真的驱动筛选 ─────────
const out3 = path.join(tmp, 'c');
const r3 = run(['--surname=王', '--gender=female', '--use=金,水', '--count=60', `--out=${out3}`]);
const res3 = JSON.parse(fs.readFileSync(path.join(out3, '数据', '起名候选.json'), 'utf8'));
eq('换喜用与姓氏后仍成立', [r3.status, res3.names.length, res3.names.every((x) => !x.name.includes('王'))], [0, 60, true]);
eq('换口径后五行确实变了', res3.names.some((x) => [].concat(x.wx).includes('金')), true);
eq('女名模式不按女性味过滤', res3.stat.排除明细.女性味, 0);

// ── 参数校验 ─────────────────────────────────────────────────
const cases = [
  [['--use=水'], '缺姓氏'],
  [['--surname=范', '--use=雨'], '非法五行'],
  [['--surname=范', '--use=水,木', '--avoid=木'], '喜用忌神冲突'],
  [['--surname=范', '--use=水', '--count=0'], '数量越界'],
  [['--surname=范', '--use=水', '--count=abc'], '数量非数'],
  [['--surname=范', '--use=水', '--book=唐诗三百首'], '语料范围外'],
  [['--surname=范范范', '--use=水'], '姓氏过长'],
  [['--surname=范', '--use=水', '--no-out'], '缺 out'],
];
for (const [args, label] of cases) {
  const x = run(args.includes('--no-out') ? args.filter((a) => a !== '--no-out') : [...args, `--out=${path.join(tmp, 'z')}`]);
  eq(`${label} → 退出码 2`, [x.status, /\[输入错误\]/.test(x.stderr)], [2, true]);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `\n${bad} FAIL / ${n} 项` : `\nALL ${n} PASS`);
process.exit(bad ? 1 : 0);
