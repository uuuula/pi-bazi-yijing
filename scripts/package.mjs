/**
 * package.mjs —— 构建可发布目录 release/
 *
 * 只拷贝「可再分发」的内容：
 *   - 本套件自有代码与文档（MIT）
 *   - MIT 的引擎：bazi-ts（dzcmemory，MIT）、bazi-solar（自有）、qimen-node（MIT 第三方）
 *   - 离线地名表（GeoNames，CC-BY 4.0，含署名）
 *   - 经文（维基文库，CC BY-SA 4.0，含署名）
 * 明确排除：
 *   - （无：schools/ 已按上游 Apache-2.0 放行，见 THIRD_PARTY.md）
 *   - 个人数据、会话、案例、依赖目录
 *
 * 并做一次敏感信息扫描：命中真实生辰/姓名/本机路径就报错退出。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'release');

const INCLUDE = [
  '.pi/skills', '.pi/engines/bazi-ts', '.pi/engines/bazi-solar', '.pi/engines/qimen-node', '.pi/lib',
  'scripts', 'README.md', 'INSTALL.md', 'THIRD_PARTY.md', 'LICENSE', 'package.json',
];
const EXCLUDE_DIRS = new Set([
  'node_modules', '.venv', '__pycache__', '.git', 'cache',
  '.pi/engines/bazi-py',
  '.cache', // 抓取缓存总入口（wikitext / 起名语料原文），可重建
]);
// 单文件排除：本地构建的增量语料（体积大且可重建）
const EXCLUDE_FILES = new Set(['.pi/skills/naming/data/corpus-tang.json']);
const EXCLUDE_EXT = new Set(['.pyc', '.log', '.pdf', '.zip', '.png', '.jpg']);
const KEEP_PNG = new Set(['.pi/engines/bazi-ts/docs/jietu.png']);
// 扫描器自身含匹配模式，跳过以避免自命中
const SKIP_SCAN = new Set(['scripts/package.mjs']);

const SENSITIVE = [
  { re: /D:[\\/](OneDrive|huawei)/i, why: '本机绝对路径' },
  { re: /1985-02-(18|20)/, why: '个人生日（1985-02-18/20）' },
  { re: /爸爸妈妈宝宝基本信息|宝宝命理分析|妈妈2027|爸爸2026|爸爸北京面试/, why: '个人文档名' },
];
// 联动本机 .pi/sensitive-terms.txt（与 scripts/verify.mjs 同源），避免发布包漏扫个人词条
const termFile = path.join(root, '.pi/sensitive-terms.txt');
const EXTRA_TERMS = fs.existsSync(termFile)
  ? fs.readFileSync(termFile, 'utf8').split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#'))
  : [];

let copied = 0, skipped = 0, bytes = 0;
const hits = [];

function rel(p) { return path.relative(root, p).replace(/\\/g, '/'); }

function walk(src) {
  const st = fs.statSync(src);
  const r = rel(src);
  if (st.isDirectory()) {
    if (EXCLUDE_DIRS.has(r) || EXCLUDE_DIRS.has(path.basename(src))) { skipped++; return; }
    for (const name of fs.readdirSync(src)) walk(path.join(src, name));
    return;
  }
  if (EXCLUDE_FILES.has(r)) { skipped++; return; }
  const ext = path.extname(src).toLowerCase();
  if (EXCLUDE_EXT.has(ext) && !KEEP_PNG.has(r)) { skipped++; return; }
  const dst = path.join(out, r);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  copied++; bytes += st.size;
  // 只扫文本
  if (!SKIP_SCAN.has(r) && /\.(md|json|mjs|js|py|ts|txt|html|yml|yaml)$/i.test(src)) {
    const text = fs.readFileSync(src, 'utf8');
    for (const { re, why } of SENSITIVE) if (re.test(text)) hits.push(`${r} → ${why}`);
    for (const t of EXTRA_TERMS) if (text.includes(t)) hits.push(`${r} → 命中 sensitive-terms.txt（${t}）`);
  }
}

fs.rmSync(out, { recursive: true, force: true });
for (const item of INCLUDE) {
  const p = path.join(root, item);
  if (!fs.existsSync(p)) { console.warn('  跳过不存在的条目：' + item); continue; }
  walk(p);
}

// 补一份 README 指向安装步骤已在根 README 中；release 里加个空占事目录模板
fs.mkdirSync(path.join(out, '案例'), { recursive: true });
fs.writeFileSync(path.join(out, '案例', 'README.md'),
  '# 案例\n\n按对象分三层：占事（事）/ 命例（人）/ 宅例（宅）。\n每个案子：交付件与解读.md 在案件根，引擎输出与中间件在 `数据/`（卦盘.json / 排盘.json / 命盘.json / 盘面.html）。\n本目录默认不入版本库。\n', 'utf8');

console.log(`\nrelease/ 生成完成：${copied} 个文件，${(bytes / 1048576).toFixed(1)} MB（跳过 ${skipped} 项）`);
if (hits.length) {
  console.error('\n✗ 敏感内容扫描命中，请处理后重新打包：');
  for (const h of hits) console.error('  - ' + h);
  process.exit(1);
}
console.log('✓ 敏感内容扫描通过（无个人生辰、无本机绝对路径）');
