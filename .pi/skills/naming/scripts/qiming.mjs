#!/usr/bin/env node
/**
 * 起名 full 模式：从《诗经》《楚辞》语料里批量筛 500 个带出处的候选名
 *
 *   node .pi/skills/naming/scripts/qiming.mjs --surname=范 --gender=male \
 *        --use=水,木 --avoid=金,火,土 --count=500 --out=案例/占事/20261211-张小某-起名
 *
 * 事实边界（重要）：
 *   - 出处、原句只来自 data/corpus.json（诗经/楚辞原文，MIT 语料，未做任何改写）
 *   - 名必须能在原句里按顺序连续出现，脚本会回查，查不到的不进结果
 *   - 字义不给（本套件没有字典释义层），只给五行与音形指标；释义由模型写时不得编造引文
 *   - 五行取值只认 data/wuxing.json（意象表 + 部首简表），表外字记「未定」并排除
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(here, '..', 'data');
const die = (msg) => { console.error(`[输入错误] ${msg}`); process.exit(2); };

// ── 参数 ──────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const get = (k, d = '') => {
  const hit = argv.find((a) => a.startsWith(`--${k}=`));
  return hit ? hit.slice(k.length + 3) : d;
};
const has = (k) => argv.includes(`--${k}`);

const surname = get('surname');
if (!surname) die('缺 --surname=姓氏');
if (!/^[\u4e00-\u9fff]{1,2}$/.test(surname)) die(`--surname 只收 1–2 个汉字，收到「${surname}」`);

const gender = get('gender', 'male');
if (!['male', 'female', 'M', 'F', '男', '女'].includes(gender)) die(`--gender 只收 male/female（或 M/F/男/女），收到「${gender}」`);
const isFemale = /^(f|female|女)$/i.test(gender);

const WX = ['水', '木', '金', '火', '土'];
const parseWx = (s) => String(s).split(/[,，]/).map((x) => x.trim()).filter(Boolean);
const use = parseWx(get('use'));
if (!use.length) die('缺 --use=喜用五行，例：--use=水,木');
for (const x of use) if (!WX.includes(x)) die(`--use 里有非法五行「${x}」，只收 ${WX.join('/')}`);
const avoid = parseWx(get('avoid'));
for (const x of avoid) if (!WX.includes(x)) die(`--avoid 里有非法五行「${x}」，只收 ${WX.join('/')}`);
for (const x of avoid) if (use.includes(x)) die(`「${x}」同时出现在喜用与忌神里，先定口径`);

const count = Number(get('count', '500'));
if (!Number.isInteger(count) || count < 1 || count > 2000) die(`--count 收 1–2000 的整数，收到「${get('count')}」`);

const BOOKS = ['诗经', '楚辞', '论语', '宋词', '全唐诗'];
const books = parseWx(get('book', '诗经,楚辞,论语,宋词'));
for (const b of books) if (!BOOKS.includes(b)) die(`--book 只收 ${BOOKS.join('/')}（本套件语料范围），收到「${b}」`);
const W = { 诗经: 9, 楚辞: 8, 论语: 7, 全唐诗: 7, 宋词: 6 }; // 出处权重：诗骚最稳，词次之

if (!get('out')) die('缺 --out=输出目录');
const outDir = path.resolve(get('out'));

// ── 数据 ──────────────────────────────────────────────────────
const loadOptional = (f) => (fs.existsSync(path.join(DATA, f)) ? JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')) : []);
const load = (f) => {
  const p = path.join(DATA, f);
  if (!fs.existsSync(p)) throw new Error(`缺 ${path.relative(process.cwd(), p)}：先跑 node .pi/skills/naming/scripts/build-data.mjs`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
};
// corpus.json 是压缩结构 {b,titles:[{t,lines:[{l,s:[…]}]}]}，这里摊平回「一条分句一行」
const flatten = (books) => books.flatMap((b) => b.titles.flatMap((t) => t.lines.flatMap((l) => l.s.map((s) => ({ b: b.b, t: t.t, l: l.l, s })))));
const corpus = flatten([...load('corpus.json'), ...loadOptional('corpus-tang.json')]);
const dict = load('dict.json');
const exclude = load('exclude.json');
const wxTab = load('wuxing.json');
const common = new Set(load('common.json').split('')); // GB2312 一级常用字 3755 个

// 字 → 五行（意象表优先，再退部首）；冲突按 水木火土金 的固定顺序取第一个，保证可复现
const imagery = new Set(); // 「意象字」：人工整理的宜名字表（data/wuxing.json 的 overlay）
for (const e of WX) for (const ch of wxTab.overlay[e] || []) imagery.add(ch);
const wxOf = (ch) => {
  for (const e of WX) if ((wxTab.overlay[e] || []).includes(ch)) return e;
  const d = dict[ch];
  if (!d) return null;
  return wxTab.radical[d[0]] || null;
};

const female = new Set(exclude.female);
const blacklist = new Set(exclude.blacklist);
const negative = new Set(wxTab.negative || []);
const stopword = new Set(wxTab.stopword || []); // 虚词功能字：之乎者也、不无莫未…
const surnameChars = new Set([...surname]);

const toneOfChar = (ch) => (dict[ch] ? dict[ch][2] : null);
const strokeOf = (ch) => (dict[ch] ? dict[ch][1] : 0);
const surnameTone = toneOfChar(surname[0]);

// ── 1) 切候选名：原句分句内按顺序连续取 2 字 ─────────────────
const seen = new Map(); // name → 最优候选
let raw = 0;
const why = { 非汉字: 0, 生僻字: 0, 字表外: 0, 五行未定: 0, 含忌神: 0, 不补喜用: 0, 女性味: 0, 负面字: 0, 虚词: 0, 无意象字: 0, 整名黑名单: 0, 重字: 0, 撞姓: 0, 笔画失衡: 0 };
const drop = (k) => { why[k]++; };

for (const item of corpus) {
  if (!books.includes(item.b)) continue;
  const seg = item.s;
  for (let i = 0; i + 1 < seg.length; i++) {
    const a = seg[i], b = seg[i + 1];
    if (!/^[\u4e00-\u9fff]$/.test(a) || !/^[\u4e00-\u9fff]$/.test(b)) { drop('非汉字'); continue; }
    raw++;
    const name = a + b;
    if (a === b) { drop('重字'); continue; }
    if (surnameChars.has(a) || surnameChars.has(b)) { drop('撞姓'); continue; }
    if (!dict[a] || !dict[b]) { drop('字表外'); continue; }
    if (!common.has(a) || !common.has(b)) { drop('生僻字'); continue; }
    if (stopword.has(a) || stopword.has(b)) { drop('虚词'); continue; }
    if (!isFemale && (female.has(a) || female.has(b))) { drop('女性味'); continue; }
    if (negative.has(a) || negative.has(b)) { drop('负面字'); continue; }
    if (blacklist.has(name)) { drop('整名黑名单'); continue; }
    const wa = wxOf(a), wb = wxOf(b);
    if (!wa || !wb) { drop('五行未定'); continue; }
    if (avoid.includes(wa) || avoid.includes(wb)) { drop('含忌神'); continue; }
    if (!use.includes(wa) && !use.includes(wb)) { drop('不补喜用'); continue; }
    const sa = strokeOf(a), sb = strokeOf(b);
    if (sa > 22 || sb > 22 || Math.abs(sa - sb) > 12) { drop('笔画失衡'); continue; }

    // ── 2) 打分 ──
    const ta = toneOfChar(a), tb = toneOfChar(b);
    let score = 50;
    score += use.includes(wa) && use.includes(wb) ? 22 : 10;      // 双补 > 单补
    score += W[item.b] || 5;                                      // 出处权重
    score += Math.abs(sa - sb) <= 4 ? 5 : Math.abs(sa - sb) <= 8 ? 2 : 0;
    score += sa <= 12 && sb <= 12 ? 3 : 0;                         // 常用字优先，少生僻
    const img = (imagery.has(a) ? 1 : 0) + (imagery.has(b) ? 1 : 0);
    if (img === 0) { drop('无意象字'); continue; }                 // 两个字都不在宜名字表里 → 不收（防「该秉」「帘角」这类硬拼）
    score += img === 2 ? 12 : 5;                                   // 意象字（宜名字表）加成
    const tones = [surnameTone, ta, tb].filter((x) => x !== null);
    score += new Set(tones).size === tones.length ? 4 : 0;          // 三字不同调更顺口
    if (ta !== null && tb !== null && ta === tb) score -= 3;       // 双字同调扣分
    if (item.l.length <= 14) score += 2;                           // 原句短，好引用

    const prev = seen.get(name);
    if (!prev || score > prev.score) {
      const wxs = wa === wb ? wa : [wa, wb];
      seen.set(name, { name, chars: [a, b], wx: wxs, use: use.includes(wa) && use.includes(wb) ? '双补' : '单补', score, tones: [ta, tb], strokes: [sa, sb], book: item.b, title: item.t, line: item.l, seg: item.s });
    }
  }
}

const all = [...seen.values()].sort((x, y) => y.score - x.score || x.name.localeCompare(y.name, 'zh'));
const picked = all.slice(0, count);
const top = picked.slice(0, 5);

// ── 3) 回查：名必须在原句分句里连续出现（自查，防语料被改坏） ──
for (const n of picked) {
  if (!n.seg.includes(n.name)) throw new Error(`内部错误：${n.name} 在「${n.seg}」里不连续`);
}

// ── 4) 输出 ───────────────────────────────────────────────────
fs.mkdirSync(path.join(outDir, '数据'), { recursive: true });

const stat = {
  生成时间: new Date().toISOString().slice(0, 19).replace('T', ' '),
  姓氏: surname, 性别: isFemale ? '女' : '男',
  喜用五行: use, 忌神: avoid, 语料范围: books,
  候选总数: all.length, 输出数量: picked.length, 原始切片: raw,
  排除明细: why,
  五行组合: picked.reduce((m, n) => { const k = [...new Set([].concat(n.wx))].sort().join(''); m[k] = (m[k] || 0) + 1; return m; }, {}),
  出处分布: picked.reduce((m, n) => { m[n.book] = (m[n.book] || 0) + 1; return m; }, {}),
  字表版本: wxTab.version,
};

const lines = [];
lines.push(`# ${surname}姓${stat.性别}孩 · 候选名 ${picked.length} 个（八字喜用 ${use.join('、')}）`);
lines.push('');
lines.push(`> 出处只取自${books.map((b) => `《${b}》`).join('')}原文（本地语料 ${corpus.length} 个分句）；五行按 \`data/wuxing.json\`（意象表 + 部首简表）取值，表外字已排除。`);
lines.push(`> 生成：\`node .pi/skills/naming/scripts/qiming.mjs --surname=${surname} --gender=${isFemale ? 'female' : 'male'} --use=${use.join(',')} --count=${count}\``);
lines.push('');
lines.push('## 首推 5 个');
lines.push('');
for (const n of top) {
  lines.push(`- **${surname}${n.name}**（${[...new Set([].concat(n.wx))].join('+')}，${n.use}）—— 《${n.book}·${n.title}》「${n.line}」`);
}
lines.push('');
lines.push('## 全部候选');
lines.push('');
for (const n of picked) {
  lines.push(`### ${surname}${n.name}`);
  lines.push(`- 五行：${[...new Set([].concat(n.wx))].join('+')}（${n.use}）；笔画 ${n.strokes.join('+')}；声调 ${n.tones.map((t) => t === null ? '?' : t).join('-')}`);
  lines.push(`- 出处：《${n.book}·${n.title}》`);
  lines.push(`- 原句：${n.line}`);
  lines.push('');
}

const report = [];
report.push(`# ${surname}姓${stat.性别}孩 · ${picked.length} 个候选名汇总报告`);
report.push('');
report.push('## 一、口径');
report.push('');
report.push(`- 喜用五行：${use.join('、')}${avoid.length ? `；忌神：${avoid.join('、')}` : ''}`);
report.push(`- 语料：${books.join('、')}（${corpus.length} 个分句，仅取连续 2 字组合）`);
report.push(`- 五行取法：先用意象表，再退部首简表；两表都查不到的字记「未定」并排除（不是全字库五行字典）`);
report.push('');
report.push('## 二、结果分布');
report.push('');
report.push('| 项 | 数值 |');
report.push('|---|---|');
report.push(`| 原始切片 | ${raw} |`);
report.push(`| 去重后可用候选 | ${all.length} |`);
report.push(`| 本次输出 | ${picked.length} |`);
for (const [k, v] of Object.entries(stat.出处分布)) report.push(`| 出处·${k} | ${v} |`);
for (const [k, v] of Object.entries(stat.五行组合)) report.push(`| 五行组合·${k} | ${v} |`);
report.push('');
report.push('## 三、被排除的原因');
report.push('');
report.push('| 原因 | 次数 |');
report.push('|---|---|');
for (const [k, v] of Object.entries(why)) report.push(`| ${k} | ${v} |`);
report.push('');
report.push('## 四、未做的事（别当成已做）');
report.push('');
report.push('- 没有给字义解释：本套件无字典释义层，释义要人工或另有数据源，写的时候不许编造。');
report.push('- 没有查重名率、没有查户籍生僻字库：这两项只能靠当地公安字库与经验判断。');
report.push('- 五行只覆盖语料里出现过、且表内可判的字；生僻字与表外字已直接排除，所以不是「全字库最优解」。');

fs.writeFileSync(path.join(outDir, `final_${count}_names.md`), lines.join('\n'));
fs.writeFileSync(path.join(outDir, `${count}个名字汇总报告.md`), report.join('\n'));
fs.writeFileSync(path.join(outDir, '数据', '起名候选.json'), JSON.stringify({ stat, names: picked }, null, 2));

console.log(`候选 ${all.length} 个（原始切片 ${raw}），输出 ${picked.length} 个`);
console.log(`written: ${path.join(outDir, `final_${count}_names.md`)}`);
console.log(`written: ${path.join(outDir, `${count}个名字汇总报告.md`)}`);
console.log(`written: ${path.join(outDir, '数据', '起名候选.json')}`);
console.log(`首推：${top.map((n) => surname + n.name).join('、')}`);
