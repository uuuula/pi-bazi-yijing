/**
 * deliver.mjs —— 把「已算好的盘 + 已写好的解读」做成交付文件
 *
 * 只做排版与导出，不计算任何命理事实。
 *
 * 用法：
 *   默认行为（推荐）：墨青 + A4 + 只出 HTML，一条命令一份文件
 *   node deliver.mjs --md=<案>/解读.md --json=<案>/数据/排盘.json --out=<案>
 *     → <案>/报告-墨青-A4.html
 *
 *   要换口径才加参数：--theme / --size / --formats / --kind / --layout / --name
 *   node deliver.mjs --md=解读.md --json=排盘.json --out=占事/x --formats=html,pdf --theme=墨青 --size=A4
 *   node deliver.mjs --md=解读.md --kline=流年K线数据.json          # 带 K 线（默认墨青 A4 HTML）
 *   node deliver.mjs --list-themes
 *
 * PDF 依赖本机 Chrome/Edge（headless 打印）。没有浏览器时只出 HTML，不报错。
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { execFileSync } from 'child_process';
import { pathToFileURL, fileURLToPath } from 'url';
import { buildCss, buildPosterCss, themeNames, THEMES } from './theme.mjs';
import { mdToHtml, esc } from './markdown.mjs';
import { klineSvg } from './kline.mjs';
import { repoRoot } from '../../../lib/paths.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

const argv = process.argv.slice(2);
const get = (k, d = null) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const has = (k) => argv.includes(`--${k}`);

if (has('list-themes')) {
  console.log('可用主题：' + themeNames.join(' / '));
  console.log('字号：A4 / A5 / mobile');
  console.log('版式：report（完整报告，默认） / poster（单页海报，紧凑两栏）');
  console.log('产物名：--kind=六爻报告|紫微报告|八字紫微综合|合婚报告|起名报告|占事海报|流年K线（默认随版式）');
  process.exit(0);
}

const mdPath = get('md');
const jsonPath = get('json');
const klinePath = get('kline');
const outArg = get('out');
// 默认只出「墨青 + A4 + HTML」一份；换主题/版式/格式都得显式给参数
const theme = get('theme', '墨青');
const size = get('size', 'A4');
const title = get('title');
const name = get('name');
const layout = get('layout', 'report');
// 海报默认留 2400 字（A4 两栏约一页的量）；--poster-max=0 表示不截断
const posterMaxArg = get('poster-max');
const posterMax = posterMaxArg === null ? 2400 : Number(posterMaxArg);
const posterCols = get('poster-cols') ? Number(get('poster-cols')) : 2;  // 默认两栏：A4 一页能装约 2400 字；单栏约 1700 字
const kind = get('kind') || (layout === 'poster' ? '占事海报' : '报告');
// 两版制：client=给占事人的结论版，master=给算命师的推演版；不给则不分版
const audience = get('audience');
const AUD = { client: '结论版', master: '推演版' };
if (audience && !AUD[audience]) { console.error('--audience 只能是 client（结论版）或 master（推演版）'); process.exit(2); }  // 默认两栏：A4 一页能装约 2400 字；单栏约 1700 字

if (!mdPath || !fs.existsSync(mdPath)) {
  console.error('缺少 --md=分析文件（Markdown）'); process.exit(2);
}
if (name && /[\\/:*?"<>|\s]/.test(name)) {
  console.error('--name 不能含空格或 \\ / : * ? " < > | 等字符'); process.exit(2);
}
if (kind && /[\\/:*?"<>|\s]/.test(kind)) { console.error('--kind 不能含空格或 \\ / : * ? " < > | 等字符'); process.exit(2); }
if (!THEMES[theme]) { console.error(`未知主题 ${theme}，可用：${themeNames.join(' / ')}`); process.exit(2); }
if (!['report', 'poster'].includes(layout)) { console.error(`--layout 只能是 report 或 poster，收到 ${layout}`); process.exit(2); }
if (!Number.isFinite(posterMax) || posterMax < 0) { console.error('--poster-max 只接受 ≥0 的整数（0 = 不截断）'); process.exit(2); }
if (![1, 2].includes(posterCols)) { console.error('--poster-cols 只能是 1 或 2（默认 2）'); process.exit(2); }

const formats = (get('formats', 'html'))   // 默认只出 HTML，要 PDF 才写 --formats=html,pdf
  .split(',').map((s) => s.trim()).filter(Boolean);
const outDir = outArg && !/\.html?$/i.test(outArg) ? outArg : (outArg ? path.dirname(outArg) : path.dirname(mdPath));
fs.mkdirSync(outDir, { recursive: true });

const mdRaw = fs.readFileSync(mdPath, 'utf8');

// —— 路径脱敏（默认开启）：交付件里不该出现本机绝对路径与用户名 ——
// 只替换路径片段，不改动任何命理内容；--no-redact 可关闭。
const redact = !has('no-redact');
let redactCount = 0;
function redactPaths(text) {
  if (!redact) return text;
  let suiteRoot = null;
  try { suiteRoot = repoRoot(here); } catch {}
  const roots = [...new Set([suiteRoot, process.cwd(), suiteRoot ? path.resolve(suiteRoot, '..') : null])].filter(Boolean);
  let out = text;
  for (const r of roots) {
    const esc = r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(esc.replace(/\\\\/g, '[/\\\\]') + '[/\\\\]?', 'g');
    out = out.replace(re, () => { redactCount++; return '$SUITE_DIR/'; });
  }
  out = out.replace(/[A-Za-z]:[\\/]Users[\\/][^\\/\s"'\)\]]+/g, () => { redactCount++; return 'C:\\Users\\***'; });
  out = out.replace(/\/(?:home|Users)\/[^\/\s"'\)\]]+\/AppData\/[A-Za-z]+\/[^\s"'\)\]]+/g, () => { redactCount++; return '$TMP'; });
  return out;
}
const md = redactPaths(mdRaw);

// —— 元信息：从 排盘.json 抽口径，绝不自己算 ——
let meta = null;
if (jsonPath && fs.existsSync(jsonPath)) {
  try {
    const j = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    meta = {
      system: j.system || j.data?.system,
      engine: j.engine?.name || j.engine_name,
      ruleset: j.engine?.ruleset || j.ruleset,
      status: j.calculation_status,
      notes: Array.isArray(j.notes) ? j.notes : [],
    };
  } catch (e) { console.error('[deliver] 附带的 JSON 解析失败，忽略：' + e.message); }
}

// —— 标题：优先 --title，其次 md 的第一个 H1 ——
const h1 = (md.match(/^#\s+(.+)$/m) || [])[1];
const docTitle = title || (h1 ? h1.trim() : path.basename(mdPath, '.md'));

// —— K 线（可选）：只内联，不落单独文件 ——
let chart = '';
if (klinePath && fs.existsSync(klinePath)) {
  try { chart = klineSvg(JSON.parse(fs.readFileSync(klinePath, 'utf8'))); }
  catch (e) { console.error('[deliver] K 线数据解析失败，跳过：' + e.message); }
}

// 结论版（--audience=client）不印引擎名/ruleset/calculation_status 等内部实现细节
const metaLine = meta
  ? (audience === 'client'
    ? (meta.system ? `<div class="meta">体系：${esc(meta.system)}</div>` : '')
    : `<div class="meta">体系：${esc(meta.system || '-')}　引擎：${esc(meta.engine || '-')}　口径：${esc(meta.ruleset || '-')}　状态：${esc(meta.status || '-')}</div>`)
  : '';
// 海报空间紧，只留体系/口径/状态（引擎全名留给报告）；结论版同样隐藏 ruleset/status
const posterMetaLine = meta
  ? (audience === 'client'
    ? (meta.system ? `<div class="meta">${esc(meta.system)}</div>` : '')
    : `<div class="meta">${esc(meta.system || '-')} · ${esc(meta.ruleset || '-')} · ${esc(meta.status || '-')}</div>`)
  : '';

// —— 海报版式：只做视觉压缩与透明截断，不改写正文、不删结论 ——
let bodyMd = md;
let truncated = false;
if (layout === 'poster') {
  bodyMd = bodyMd.replace(/^#\s+.+\r?\n?/m, '');          // H1 已升到海报头
  if (posterMax && bodyMd.length > posterMax) {
    bodyMd = bodyMd.slice(0, posterMax).replace(/\n[^\n]*$/, '') + '\n\n> （海报已按字数上限截断，完整正文见报告）\n';
    truncated = true;
  }
}

const html = `<!DOCTYPE html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(docTitle)}</title>
<style>${layout === 'poster' ? buildPosterCss(theme, size, posterCols) : buildCss(theme, size)}</style>
</head><body><div class="wrap">
${layout === 'poster'
  ? `<header class="poster-head"><h1>${esc(docTitle)}</h1>${posterMetaLine}</header>\n<div class="poster-body">${mdToHtml(bodyMd)}`
  : `${metaLine}\n${mdToHtml(bodyMd)}`}
${chart ? `<h2>运势 K 线</h2>${chart}<p class="meta">K 线为强度分的可视化约定，不是命理事实。</p>` : ''}
${meta?.notes?.length && layout !== 'poster' ? `<h2>计算口径与说明</h2><ul>${meta.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
${layout === 'poster' ? '</div>' : ''}
<div class="disclaimer">本文为传统术数的文化性解释，不构成医疗、法律、投资或职业决策依据。生成时间：${new Date().toLocaleString('zh-CN')}。</div>
</div></body></html>`;

// 命名规范：交付/<name>.{html,pdf}，name 默认 report-<主题>-<版式>
// 见 skills/paipan/references/record-format.md 第五节
// —— 结构检查（软提示，不改内容）：按 paipan/references/report-style.md ——
const warnings = [];
if (/^#\s/m.test(md) && !/##\s*一句话结论/.test(md)) {
  warnings.push('缺「## 一句话结论」小节：默认要求结论先行（见 paipan/references/report-style.md）');
}
if (/(一定会|必然会成|绝对会|百分百|百分之百)/.test(md)) {
  warnings.push('出现绝对化措辞（一定会/必然）：改成「倾向/大概率」并标信心');
}
// 体系隔离：只查显式的跨体系引用句式（特征词法假阳性太高，不用）
const CROSS = /(六爻|梅花|奇门|紫微|八字)[^。\n]{0,6}(报告|那边|这一侧|来说|盘)|另一法|另一份报告|见[^。\n]{0,10}报告-|两套规则|不互相加总/;
const titleLine = (md.match(/^#\s+(.+)$/m) || [])[1] || '';
const mySys = ['六爻', '梅花', '奇门', '紫微', '八字'].find((k) => titleLine.includes(k))
  || ['六爻', '梅花', '奇门', '紫微', '八字'].find((k) => md.includes(k));
const bodyNoSelf = mySys ? md.replace(new RegExp(mySys, 'g'), '本体系') : md;
if (CROSS.test(bodyNoSelf)) {
  warnings.push('出现跨体系/跨报告的引用：一篇报告只讲一个体系，别的体系另出一份');
}
// 不写实现细节
if (/(--method=|ruleset|calculation_status|scripts\/[a-z]+\.mjs|数据\/[a-z-]+\.json|\.pi\/)/.test(md)) {
  warnings.push('出现脚本名/参数/路径/ruleset 这类实现细节：报告只写读者能重算的起卦信息');
}
if (audience === 'client' && /\|\s*爻位\s*\||\|\s*宫\s*\|\s*天盘/.test(md)) {
  warnings.push('结论版里贴了完整盘面表：结论版只引关键位置，全盘留给推演版');
}
if (audience === 'master' && !/(取用神|用神取法|体用判定|取用)/.test(md)) {
  warnings.push('推演版缺「取用神/体用判定」一节：术者需要看为什么这样取');
}
if (audience === 'master' && !/(若判错|若结果|若实际|若相反|若结论相反)/.test(md)) {
  warnings.push('推演版缺「若结果相反先改哪条」：这是复盘校准的关键');
}
// 客户版是「决策单」，不是推演版的删减版：必填 5 个可用节（见 report-style.md 第零之二节）
if (audience === 'client') {
  const need = [
    [/时间窗|什么时候|何时|应期|节奏/, '缺「时间窗」：读者要知道大概什么时候看结果'],
    [/该做|建议做|可以主动|三件事|行动/, '缺「现在该做的几件事」：客户版必须给可执行动作'],
    [/如果不成|若不成|备选|退路|次优|另一条路/, '缺「如果不成走哪条」：只给判定不给退路的报告等于没交付'],
    [/如果.{0,6}(反过来|相反|不对)|判断反了|反向信号|若.{0,4}通过/, '缺「什么信号说明判断反了」：让读者能校准'],
    [/信心/, '缺「信心」等级：判定与信心要分开写'],
  ];
  for (const [re, msg] of need) if (!re.test(md)) warnings.push(msg);
  const chars = md.replace(/\s/g, '').length;
  if (chars < 800) warnings.push(`客户版正文只有 ${chars} 字（规范下限约 900 字）：判定之外要给时间窗、行动、备选、反转信号`);
  if (chars > 3000) warnings.push(`客户版正文 ${chars} 字偏长（上限约 2500 字）：把推演细节移到推演版`);
}

if (warnings.length) {
  console.error('[deliver] 结构提示（不影响生成，建议按 report-style.md 补）：');
  for (const w of warnings) console.error('  · ' + w);
}

// 产物落点：<案>/交付/（正文 md 与 数据/ 留在案件根）；--flat 退回旧行为；若 --out 本身已以「交付」结尾则不重复嵌套
const deliverDir = (argv.includes('--flat') || path.basename(path.resolve(outDir)) === '交付')
  ? outDir
  : path.join(outDir, '交付');
const base = outArg && /\.html?$/i.test(outArg)
  ? outArg.replace(/\.html?$/i, '')
  : path.join(deliverDir, get('name') || `${kind}${audience ? '-' + AUD[audience] : ''}-${theme}-${size}`);
if (!(outArg && /\.html?$/i.test(outArg))) fs.mkdirSync(deliverDir, { recursive: true });
const htmlFile = `${base}.html`;
fs.writeFileSync(htmlFile, html, 'utf8');
console.log('html: ' + htmlFile);

// —— PDF：Chrome/Edge headless 打印 ——
function findBrowser() {
  const cands = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return cands.find((p) => { try { return fs.existsSync(p) && fs.statSync(p).isFile(); } catch { return false; } });
}

if (formats.includes('pdf')) {
  const browser = findBrowser();
  if (!browser) {
    console.error('pdf: 跳过 —— 未找到 Chrome/Edge。可设 CHROME_PATH 指向浏览器可执行文件，或用 --formats=html 后在浏览器里「打印为 PDF」。');
  } else {
    const pdfFile = `${base}.pdf`;
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'deliver-profile-'));
    try {
      execFileSync(browser, [
        '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
        '--no-pdf-header-footer', `--user-data-dir=${profile}`,
        `--print-to-pdf=${path.resolve(pdfFile)}`,
        pathToFileURL(path.resolve(htmlFile)).href,
      ], { stdio: 'pipe', timeout: 90_000 });
      const ok = fs.existsSync(pdfFile) && fs.statSync(pdfFile).size > 1000;
      console.log((ok ? 'pdf: ' : 'pdf 失败: ') + pdfFile);
    } catch (e) {
      console.error('pdf 失败：' + String(e.message).split('\n')[0]);
    } finally {
      try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
    }
  }
}

if (theme === '墨青' && size === 'A4' && formats.length === 1 && formats[0] === 'html') console.log('[deliver] 默认口径：墨青 / A4 / 只出 HTML（要换主题或出 PDF 再显式加参数）');
console.log(`[deliver] ${kind} / 主题 ${theme} / 版式 ${size}${truncated ? ` / 正文截断至 ${posterMax} 字` : ''}；只排版，未计算任何命理事实。`);
if (layout === 'poster') console.log(`[deliver] 海报：${posterCols} 栏 / 上限 ${posterMax || '不限'} 字；溢出会自然分页，可用 --poster-max 与 --poster-cols 调整。`);