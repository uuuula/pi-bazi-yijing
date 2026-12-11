#!/usr/bin/env node
/**
 * 构建起名语料与字表（离线可重复执行）
 *
 *   node .pi/skills/naming/scripts/build-data.mjs               # 诗经+楚辞+论语+宋词（约 10 MB 下载）
 *   node .pi/skills/naming/scripts/build-data.mjs --with=tang    # 再加全唐诗（+25 MB，产物 local 用，不入库）
 *   node .pi/skills/naming/scripts/build-data.mjs --offline      # 只用 .cache/naming/raw/ 里的原始文件
 *
 * 输入（下载到 <套件根>/.cache/naming/raw/，不入库）：
 *   shijing.json / chuci.json / lunyu.json / ci.song.N.json / poet.tang.N.json
 *   word.json  新华字典 16142 字，只取 部首/笔画/拼音
 *   全部来自 chinese-poetry/chinese-poetry 与 pwxcoo/chinese-xinhua（均 MIT）
 *
 * 输出（入库）：
 *   data/corpus.json     诗句切分：{b:书, t:篇名, l:原句, s:分句}
 *   data/corpus-tang.json 全唐诗增量（--with=tang 时才生成，不入库）
 *   data/dict.json       字表：{字: [部首, 笔画, 声调]}（只收语料里出现的字）
 *   data/exclude.json    排除表：女性味字 / 整名黑名单（从 references/full.md 抽，避免两处维护）
 *
 * 为什么不入库原始 JSON：word.json 27 MB、全唐诗 26 MB，而起名只要「分句 + 部首笔画声调」。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(here, '..', 'data');
const ROOT = path.resolve(here, '..', '..', '..', '..'); // scripts → naming → skills → .pi → 套件根
const RAW = path.join(ROOT, '.cache', 'naming', 'raw');
const offline = process.argv.includes('--offline');
const withTang = process.argv.includes('--with=tang');

const GH = 'https://raw.githubusercontent.com/chinese-poetry/chinese-poetry/master';
const FIXED = {
  'shijing.json': `${GH}/%E8%AF%97%E7%BB%8F/shijing.json`,
  'chuci.json': `${GH}/%E6%A5%9A%E8%BE%9E/chuci.json`,
  'lunyu.json': `${GH}/%E8%AE%BA%E8%AF%AD/lunyu.json`,
  'ci.song.0.json': `${GH}/%E5%AE%8B%E8%AF%8D/ci.song.0.json`,
  'word.json': 'https://raw.githubusercontent.com/pwxcoo/chinese-xinhua/master/data/word.json',
};

fs.mkdirSync(RAW, { recursive: true });

async function download(url, name) {
  const p = path.join(RAW, name);
  if (fs.existsSync(p) && fs.statSync(p).size > 1024) return p;
  if (offline) throw new Error(`--offline 但缺少 ${name}；先联网跑一次本脚本`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`下载 ${name} 失败：HTTP ${res.status}`);
  fs.writeFileSync(p, Buffer.from(await res.arrayBuffer()));
  return p;
}

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const PUNCT = /[，。！？；：、,.!?;:\s（）()「」『』“”‘’…—《》0-9A-Za-z]+/;
const splitSeg = (line) => line.split(PUNCT).filter((s) => s.length >= 2);

/** 把「一条分句一行」的扁平数组聚合成 {b,t,lines:[{l,s:[…]}]}，体积约省 2/3 */
function compact(flat) {
  const byBook = new Map();
  for (const it of flat) {
    if (!byBook.has(it.b)) byBook.set(it.b, new Map());
    const byTitle = byBook.get(it.b);
    if (!byTitle.has(it.t)) byTitle.set(it.t, new Map());
    const byLine = byTitle.get(it.t);
    if (!byLine.has(it.l)) byLine.set(it.l, new Set());
    byLine.get(it.l).add(it.s);
  }
  return [...byBook].map(([b, titles]) => ({
    b,
    titles: [...titles].map(([t, lines]) => ({ t, lines: [...lines].map(([l, segs]) => ({ l, s: [...segs] })) })),
  }));
}

// ── 语料 ─────────────────────────────────────────────────────
function fromShijing(p) {
  const out = [];
  for (const s of p) for (const l of s.content) for (const g of splitSeg(l)) out.push({ b: '诗经', t: `${s.section}·${s.title}`, l, s: g });
  return out;
}
function fromChuci(p) {
  const out = [];
  for (const s of p) {
    const t = `${s.section ? s.section + '·' : ''}${s.title}${s.author ? `（${s.author}）` : ''}`;
    for (const l of s.content) for (const g of splitSeg(l)) out.push({ b: '楚辞', t, l, s: g });
  }
  return out;
}
function fromLunyu(p) {
  const out = [];
  for (const c of p) for (const l of c.paragraphs) for (const g of splitSeg(l)) out.push({ b: '论语', t: c.chapter, l, s: g });
  return out;
}
function fromSongCi(p) {
  const out = [];
  for (const c of p) {
    if (!c.paragraphs) continue;
    const t = `${c.rhythmic || '宋词'}${c.author ? `（${c.author}）` : ''}`;
    for (const l of c.paragraphs) for (const g of splitSeg(l)) out.push({ b: '宋词', t, l, s: g });
  }
  return out;
}
function fromTang(p) {
  const out = [];
  for (const poem of p) {
    if (!poem.paragraphs) continue;
    const t = `${poem.title || '无题'}${poem.author ? `（${poem.author}）` : ''}`;
    for (const l of poem.paragraphs) for (const g of splitSeg(l)) out.push({ b: '全唐诗', t, l, s: g });
  }
  return out;
}

// ── 字表 ─────────────────────────────────────────────────────
const TONE_MARK = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', v: 'ǖǘǚǜ' };
const TONE_OF = (() => {
  const m = new Map();
  for (const [base, marks] of Object.entries(TONE_MARK)) [...marks].forEach((ch, i) => m.set(ch, [base, String(i + 1)]));
  return m;
})();
function toneOf(pinyin) {
  const first = String(pinyin || '').split(/[,;、\s]/)[0];
  for (const ch of first) if (TONE_OF.has(ch)) return Number(TONE_OF.get(ch)[1]);
  return first ? 0 : null;
}
function buildDict(chars, words) {
  const out = {};
  for (const w of words) {
    const ch = w.word;
    if (!chars.has(ch) || out[ch]) continue;
    out[ch] = [w.radicals || '', Number(w.strokes) || 0, toneOf(w.pinyin)];
  }
  return out;
}

// ── 排除表：从 references/full.md 抽 ─────────────────────────
function buildExclude(refPath) {
  const md = fs.readFileSync(refPath, 'utf8');
  const grab = (label) => {
    const m = md.match(new RegExp(label + '[^\\n]*\\r?\\n+```\\r?\\n([\\s\\S]*?)```'));
    if (!m) throw new Error(`references/full.md 里找不到「${label}」的代码块`);
    return m[1];
  };
  return {
    female: [...new Set(grab('女性化/柔美字').replace(/[^\u4e00-\u9fff]/g, ''))],
    blacklist: [...new Set(grab('完整名字黑名单').split(/\s+/).filter((x) => /^[\u4e00-\u9fff]{2,3}$/.test(x)))],
  };
}

// ── 主流程 ───────────────────────────────────────────────────
await download(FIXED['shijing.json'], 'shijing.json');
await download(FIXED['chuci.json'], 'chuci.json');
await download(FIXED['lunyu.json'], 'lunyu.json');
await download(FIXED['word.json'], 'word.json');

// 宋词：24 个分片（先问 API 要文件名，失败则退化为只取第 0 片）
let ciFiles = ['ci.song.0.json'];
try {
  const res = await fetch(`${GH.replace('/master', '')}/contents/%E5%AE%8B%E8%AF%8D`, { redirect: 'follow' });
  if (res.ok) {
    const list = await res.json();
    ciFiles = list.filter((x) => x.name.startsWith('ci.song.') && x.name.endsWith('.json')).map((x) => x.name);
  }
} catch { /* 离线或限流：保留第 0 片 */ }
for (const f of ciFiles) await download(`${GH}/%E5%AE%8B%E8%AF%8D/${f}`, f);

let tangFiles = [];
if (withTang) {
  const res = await fetch(`${GH.replace('/master', '')}/contents/%E5%85%A8%E5%94%90%E8%AF%97`, { redirect: 'follow' });
  if (!res.ok) throw new Error('取全唐诗文件列表失败（限流？稍后重试或去掉 --with=tang）');
  const list = await res.json();
  tangFiles = list.filter((x) => x.name.startsWith('poet.tang.') && x.name.endsWith('.json')).map((x) => x.name);
  for (const f of tangFiles) await download(`${GH}/%E5%85%A8%E5%94%90%E8%AF%97/${f}`, f);
}

const flatCorpus = [
  ...fromShijing(readJson(path.join(RAW, 'shijing.json'))),
  ...fromChuci(readJson(path.join(RAW, 'chuci.json'))),
  ...fromLunyu(readJson(path.join(RAW, 'lunyu.json'))),
  ...ciFiles.flatMap((f) => (fs.existsSync(path.join(RAW, f)) ? fromSongCi(readJson(path.join(RAW, f))) : [])),
];
const flatTang = tangFiles.flatMap((f) => fromTang(readJson(path.join(RAW, f))));
const corpus = compact(flatCorpus);
const tangCorpus = compact(flatTang);

const all = [...flatCorpus, ...flatTang];
const chars = new Set();
for (const L of all) for (const ch of L.s) chars.add(ch);
const dict = buildDict(chars, readJson(path.join(RAW, 'word.json')));
const exclude = buildExclude(path.join(here, '..', 'references', 'full.md'));

fs.writeFileSync(path.join(DATA, 'corpus.json'), JSON.stringify(corpus));
if (tangCorpus.length) fs.writeFileSync(path.join(DATA, 'corpus-tang.json'), JSON.stringify(tangCorpus));
fs.writeFileSync(path.join(DATA, 'dict.json'), JSON.stringify(dict));
fs.writeFileSync(path.join(DATA, 'exclude.json'), JSON.stringify(exclude));

const kb = (f) => (fs.statSync(path.join(DATA, f)).size / 1024 / 1024).toFixed(2) + ' MB';
const count = (nodes) => nodes.reduce((s, b) => s + b.titles.reduce((x, t) => x + t.lines.reduce((y, l) => y + l.s.length, 0), 0), 0);
console.log(`语料 ${count(corpus)} 分句 → corpus.json ${kb('corpus.json')}（${corpus.map((b) => `${b.b} ${count([b])}`).join(' / ')}）`);
if (tangCorpus.length) console.log(`全唐诗增量 ${count(tangCorpus)} 分句 → corpus-tang.json ${kb('corpus-tang.json')}（不入库）`);
console.log(`字表 ${Object.keys(dict).length} 字（语料字种 ${chars.size}，字典未收 ${chars.size - Object.keys(dict).length}）→ dict.json ${kb('dict.json')}`);
console.log(`排除表 女性味字 ${exclude.female.length} / 整名黑名单 ${exclude.blacklist.length}`);
