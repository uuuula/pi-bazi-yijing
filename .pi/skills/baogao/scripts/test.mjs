/**
 * baogao 交付层测试（只测排版，不测命理事实）
 *   node .pi/skills/baogao/scripts/test.mjs
 *
 * 守什么：
 *   1) 四个主题 × report 模式都能出 HTML，带标题与免责声明
 *   2) poster 模式：两栏 CSS、poster-* 命名、超长正文透明截断并注明
 *   3) 参数校验：未知主题 / 未知 layout / 非法 poster-max 一律退出码 2
 *   4) 路径脱敏：交付件里不出现本机绝对路径与用户名
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, 'deliver.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baogao-'));

let n = 0, bad = 0;
const eq = (label, got, want) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ` -> got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const run = (args) => {
  const p = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  return { code: p.status, out: String(p.stdout || ''), err: String(p.stderr || '') };
};

const md = path.join(tmp, 'a.md');
const longBody = Array.from({ length: 60 }, (_, i) => `第 ${i + 1} 段：境由心生，心随境转，这一段只为凑字数验证截断行为。`).join('\n\n');
fs.writeFileSync(md, `# 测试盘面\n\n## 1. 输入与假设\n\n- 项：值\n\n## 2. 分析\n\n${longBody}\n`, 'utf8');

// 0) 默认口径：不给任何参数时，只出「墨青 A4 HTML」一份
const d0 = path.join(tmp, 'default');
const r0 = run([`--md=${md}`, `--out=${d0}`]);
const dir0 = path.join(d0, '交付');
const files0 = fs.existsSync(dir0) ? fs.readdirSync(dir0) : [];
eq('默认只出 1 个文件（在 <案>/交付/）', [r0.code, files0.length, fs.existsSync(path.join(d0, '报告-墨青-A4.html'))], [0, 1, false]);
eq('默认文件是 报告-墨青-A4.html', files0[0], '报告-墨青-A4.html');
eq('默认不出 PDF', files0.some((f) => f.endsWith('.pdf')), false);
eq('默认日志说明口径', /默认口径/.test((r0.err || '') + (r0.out || '')), true);

// 0b) 结构提示（按 report-style.md）
const noLead = path.join(tmp, 'nolead.md');
fs.writeFileSync(noLead, '# 测试\n\n正文没有结论小节。\n', 'utf8');
const rn = run([`--md=${noLead}`, `--out=${path.join(tmp, 'n1')}`]);
eq('缺一句话结论 → 软提示', [/结构提示/.test(rn.err), /一句话结论/.test(rn.err)], [true, true]);
const withLead = path.join(tmp, 'withlead.md');
fs.writeFileSync(withLead, '# 测试\n\n## 一句话结论\n\n**能成。**\n\n## 1. 依据\n\n正文。\n', 'utf8');
const rw = run([`--md=${withLead}`, `--out=${path.join(tmp, 'n2')}`]);
eq('有一句话结论 → 不提示', /结构提示/.test(rw.err), false);
const crossMd = path.join(tmp, 'cross.md');
fs.writeFileSync(crossMd, '# 六爻报告\n\n## 一句话结论\n\n**不成。**\n\n紫微那边也这么说。\n', 'utf8');
const rc = run([`--md=${crossMd}`, `--out=${path.join(tmp, 'c9')}`]);
eq('跨体系引用 → 软提示', /跨体系/.test(rc.err), true);
const implMd = path.join(tmp, 'impl.md');
fs.writeFileSync(implMd, '# 六爻报告\n\n## 一句话结论\n\n**不成。**\n\n引擎 ruleset 为 three-coin-v1。\n', 'utf8');
const ri = run([`--md=${implMd}`, `--out=${path.join(tmp, 'c10')}`]);
eq('写实现细节 → 软提示', /实现细节/.test(ri.err), true);

const absMd = path.join(tmp, 'abs.md');
fs.writeFileSync(absMd, '# 测试\n\n## 一句话结论\n\n**一定会成。**\n', 'utf8');
const ra = run([`--md=${absMd}`, `--out=${path.join(tmp, 'n3')}`]);
eq('绝对化措辞 → 软提示', /绝对化/.test(ra.err), true);

// 0c) 两版制：--audience
const sampleJson = path.join(tmp, 'pan.json');
fs.writeFileSync(sampleJson, JSON.stringify({
  system: 'liuyao', calculation_status: 'complete',
  engine: { name: 'liuyao/scripts/cast.mjs', ruleset: 'three-coin-v1' },
}), 'utf8');
const cdir = path.join(tmp, 'c1');
run([`--md=${withLead}`, `--json=${sampleJson}`, `--out=${cdir}`, '--audience=client', '--kind=六爻报告']);
const cHtmlPath = path.join(cdir, '交付', '六爻报告-结论版-墨青-A4.html');
eq('--audience=client → 结论版命名', fs.existsSync(cHtmlPath), true);
const cHtml = fs.existsSync(cHtmlPath) ? fs.readFileSync(cHtmlPath, 'utf8') : '';
eq('--audience=client 头部隐藏引擎与 ruleset 细节', [cHtml.includes('three-coin-v1'), cHtml.includes('cast.mjs')], [false, false]);
// 防嵌套：--out 已以「交付」结尾时不生成 交付/交付/
const nestedBase = path.join(tmp, 'nest', '交付');
run([`--md=${withLead}`, `--out=${nestedBase}`, '--kind=六爻报告']);
eq('--out=<案>/交付 不重复嵌套 交付/交付/', [fs.existsSync(path.join(nestedBase, '六爻报告-墨青-A4.html')), fs.existsSync(path.join(nestedBase, '交付'))], [true, false]);
const mdir = path.join(tmp, 'm1');
run([`--md=${withLead}`, `--json=${sampleJson}`, `--out=${mdir}`, '--audience=master', '--kind=六爻报告']);
eq('--audience=master → 推演版命名', fs.existsSync(path.join(mdir, '交付', '六爻报告-推演版-墨青-A4.html')), true);
eq('--audience 非法值被拒', run([`--md=${withLead}`, '--out=' + tmp, '--audience=xx']).code, 2);
const mv = run([`--md=${withLead}`, `--out=${path.join(tmp, 'm2')}`, '--audience=master']);
eq('推演版缺取用神/复核 → 提示', [/取用神/.test(mv.err), /若结果相反|若判错/.test(mv.err)], [true, true]);

// 1) 四主题 report
for (const theme of ['墨青', '夜读', '宣纸', '现代']) {
  const out = path.join(tmp, 'r-' + theme);
  const r = run([`--md=${md}`, `--out=${out}`, '--formats=html', `--theme=${theme}`]);
  const f = path.join(out, '交付', `报告-${theme}-A4.html`);
  const html = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  eq(`report/${theme} 出文件 + 标题 + 免责`, [r.code, html.includes('测试盘面'), html.includes('不构成医疗、法律、投资或职业决策依据')], [0, true, true]);
}

// 2) poster：两栏 CSS、命名、截断注明
const pout = path.join(tmp, 'p1');
const pr = run([`--md=${md}`, `--out=${pout}`, '--formats=html', '--layout=poster', '--poster-max=400']);
const pf = path.join(pout, '交付', '占事海报-墨青-A4.html');
const ph = fs.existsSync(pf) ? fs.readFileSync(pf, 'utf8') : '';
eq('poster 出文件 + 占事海报- 命名', [pr.code, fs.existsSync(pf)], [0, true]);
eq('poster 用两栏版式 CSS', ph.includes('column-count:2'), true);
eq('poster 有海报头 + 标题不再重复正文', [ph.includes('poster-head'), ph.includes('poster-body')], [true, true]);
eq('poster 超长正文透明截断并注明', ph.includes('海报已按字数上限截断'), true);
eq('poster 免责声明仍在页', ph.includes('不构成医疗、法律、投资或职业决策依据'), true);
eq('poster 未截断时不加截断说明', (() => {
  const o2 = path.join(tmp, 'p2');
  run([`--md=${md}`, `--out=${o2}`, '--formats=html', '--layout=poster', '--poster-max=0']);
  const h2 = fs.readFileSync(path.join(o2, '交付', '占事海报-墨青-A4.html'), 'utf8');
  return h2.includes('海报已按字数上限截断');
})(), false);

// 2b) --kind 指定中文产物名
const pout2 = path.join(tmp, 'p1b');
run([`--md=${md}`, `--out=${pout2}`, '--formats=html', '--kind=六爻报告']);
eq('--kind=六爻报告 生效', fs.existsSync(path.join(pout2, '交付', '六爻报告-墨青-A4.html')), true);
eq('--kind 含空格被拒', run([`--md=${md}`, '--out=' + tmp, '--kind=六爻 报告']).code, 2);

// 3) 单栏开关
const o3 = path.join(tmp, 'p3');
run([`--md=${md}`, `--out=${o3}`, '--formats=html', '--layout=poster', '--poster-cols=1']);
eq('--poster-cols=1 切单栏', fs.readFileSync(path.join(o3, '交付', '占事海报-墨青-A4.html'), 'utf8').includes('column-count:1'), true);

// 4) 参数校验
eq('未知主题 → 退出码 2', run([`--md=${md}`, '--out=' + tmp, '--theme=不存在']).code, 2);
eq('未知 layout → 退出码 2', run([`--md=${md}`, '--out=' + tmp, '--layout=xx']).code, 2);
eq('非法 poster-max → 退出码 2', run([`--md=${md}`, '--out=' + tmp, '--layout=poster', '--poster-max=-5']).code, 2);
eq('非法 poster-cols → 退出码 2', run([`--md=${md}`, '--out=' + tmp, '--layout=poster', '--poster-cols=3']).code, 2);
eq('缺 --md → 退出码 2', run(['--out=' + tmp]).code, 2);
eq('--name 含空格 → 退出码 2', run([`--md=${md}`, '--out=' + tmp, '--name=a b']).code, 2);

// 5) 路径脱敏：正文里的本机路径要变成 $SUITE_DIR，用户名要打码
const md2 = path.join(tmp, 'b.md');
const cwdSlash = process.cwd().replace(/\\/g, '/');
fs.writeFileSync(md2, `# 脱敏测试\n\n\`\`\`\ncd "${cwdSlash}"\ncd "C:\\Users\\someone\\Documents"\n\`\`\`\n`, 'utf8');
const o4 = path.join(tmp, 'p4');
run([`--md=${md2}`, `--out=${o4}`, '--formats=html', '--layout=poster']);
const h4 = fs.readFileSync(path.join(o4, '交付', '占事海报-墨青-A4.html'), 'utf8');
eq('套件根路径 → $SUITE_DIR', [h4.includes('$SUITE_DIR'), h4.includes(cwdSlash)], [true, false]);
eq('Windows 用户名打码', [h4.includes('Users\\***'), h4.includes('someone')], [true, false]);
const o5 = path.join(tmp, 'p5');
run([`--md=${md2}`, `--out=${o5}`, '--formats=html', '--layout=poster', '--no-redact']);
eq('--no-redact 保留原路径', fs.readFileSync(path.join(o5, '交付', '占事海报-墨青-A4.html'), 'utf8').includes(cwdSlash), true);

// ── 6) 综合印证海报模板（render.js + templates/report-zonghe-poster.html）──
//    守两件事：模板存在；模板里的占位符全部能被 render.js 填上（不留 {{ }} 或 '-' 空壳）
import { baziTsDist } from '../../../lib/paths.mjs';
const hereTpl = path.join(here, '..', 'templates', 'report-zonghe-poster.html');
eq('海报模板存在', fs.existsSync(hereTpl), true);

const tplDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poster-'));
try {
  const chartOut = spawnSync(process.execPath, [baziTsDist('run-chart.js', here),
    '--year=2000', '--month=1', '--day=1', '--hour=12', '--minute=0', '--gender=male'], { encoding: 'utf8' });
  const raw = String(chartOut.stdout || '');
  const js = raw.slice(raw.indexOf('{\n'), raw.lastIndexOf('}') + 1);
  fs.writeFileSync(path.join(tplDir, '命盘.json'), js, 'utf8');

  const sample = {
    meta: { archetype_name: '样例标题', axis_oneliner: '一句话主轴' },
    axes: { bazi_main: '八字主轴', ziwei_main: '紫微主轴' },
    consistency: '同向印证',
    strengths: [{ title: 'a', desc: 'b' }, { title: 'c', desc: 'd' }, { title: 'e', desc: 'f' }],
    weaknesses: [{ title: 'g', desc: 'h' }, { title: 'i', desc: 'j' }, { title: 'k', desc: 'l' }],
    section_01: { text: '印证段落', word_count: 4 },
    section_02: { conclusion: '阶段结论' },
    dim: Object.fromEntries(['career', 'wealth', 'marriage', 'children', 'family', 'health']
      .map((k) => [k, { bazi: 'b', ziwei: 'z', verdict: '🟢 同向', verdict_class: 'verdict-yes', fused: 'f' }])),
    conflicts: [{ point: 'p', bazi: 'b', ziwei: 'z', impact: '中', impact_class: 'mid', advice: 'a' }],
    final: {
      life_axis: '终局主轴',
      nodes: [{ age: '20', year: '2020', event: 'e' }],
      risks: [{ range: '20-22', desc: 'r' }],
      leverage: [{ title: 'l', desc: 'd' }],
      advice: ['a1', 'a2', 'a3', 'a4'],
    },
    confidence: { bazi_level: '高', bazi_score: '1', ziwei_level: '中', ziwei_score: '2',
      consistency_level: '高', consistency_score: '3', stability_level: '中', stability_score: '4', note: 'n' },
  };
  fs.writeFileSync(path.join(tplDir, 'analysis.json'), JSON.stringify(sample), 'utf8');

  const rendered = spawnSync(process.execPath, [baziTsDist('render.js', here),
    `--chart=${path.join(tplDir, '命盘.json')}`,
    `--analysis=${path.join(tplDir, 'analysis.json')}`,
    `--template=${hereTpl}`,
    `--output=${path.join(tplDir, 'out.html')}`], { encoding: 'utf8' });
  const html = fs.existsSync(path.join(tplDir, 'out.html')) ? fs.readFileSync(path.join(tplDir, 'out.html'), 'utf8') : '';
  eq('海报模板渲染成功', rendered.status, 0);
  eq('模板占位符全部填充（无 {{ }}）', html.includes('{{'), false);
  eq('渲染结果无 undefined/null', [html.includes('>undefined<'), html.includes('>null<')], [false, false]);
  // 原版模板用 p-gong 作宫格类名；数量为 12 说明十二宫都渲染出来了
  eq('十二宫全部落位', (html.match(/class="p-gong"/g) || []).length, 12);
  eq('四柱与标题落位', [html.includes('样例标题'), html.includes('终局主轴')], [true, true]);
} finally {
  fs.rmSync(tplDir, { recursive: true, force: true });
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `\n${bad}/${n} FAILED` : `\nALL ${n} PASS`);
process.exit(bad ? 1 : 0);
