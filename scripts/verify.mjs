#!/usr/bin/env node
/**
 * 全技能功能自检：每个技能跑一条真实链路，外加 SKILL.md 引用完整性检查。
 *   node scripts/verify.mjs            # 默认不跑 Python 链路（bazi-solar 若没建 venv 会 SKIP）
 *   node scripts/verify.mjs --all      # 连 bazi-solar 一起（需要 .venv）
 *
 * 与各技能自带 test.mjs 的分工：
 *   test.mjs  = 单个引擎的回归断言（细节、边界、互校）
 *   verify.mjs = 「11 个技能现在还能不能用」的一页体检表（快、看得懂、给非开发者看）
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-'));
const withAll = process.argv.includes('--all');
let n = 0, bad = 0, skip = 0;
const rows = [];

const node = (script, args, timeout = 120000) => spawnSync(process.execPath, [path.join(ROOT, script), ...args], { encoding: 'utf8', cwd: ROOT, timeout });
const check = (skill, label, fn) => {
  n++;
  try {
    const r = fn();
    if (r && r.skip) { skip++; rows.push([skill, label, 'SKIP', r.why || '']); console.log(`SKIP ${skill} · ${label}（${r.why}）`); return; }
    if (r && r.ok === false) { bad++; rows.push([skill, label, 'FAIL', r.why || '']); console.log(`FAIL ${skill} · ${label} -> ${r.why}`); return; }
    rows.push([skill, label, 'PASS', r && r.note ? r.note : '']);
    console.log(`PASS ${skill} · ${label}${r && r.note ? `（${r.note}）` : ''}`);
  } catch (e) {
    bad++; rows.push([skill, label, 'FAIL', String(e.message).slice(0, 120)]);
    console.log(`FAIL ${skill} · ${label} -> ${String(e.message).slice(0, 200)}`);
  }
};
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

// ── 1. SKILL.md 元数据与引用完整性 ───────────────────────────
const skills = fs.readdirSync(path.join(ROOT, '.pi/skills'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
check('全部技能', 'SKILL.md 存在且 frontmatter 合法', () => {
  const bads = [];
  for (const s of skills) {
    const p = path.join(ROOT, '.pi/skills', s, 'SKILL.md');
    if (!fs.existsSync(p)) { bads.push(`${s}: 缺 SKILL.md`); continue; }
    const t = fs.readFileSync(p, 'utf8');
    if (!t.startsWith('---')) { bads.push(`${s}: 无 frontmatter`); continue; }
    const fm = t.slice(3, t.indexOf('\n---', 3));
    const name = (fm.match(/^name:\s*(.+)$/m) || [])[1];
    const desc = (fm.match(/^description:\s*([\s\S]*?)(?=\n[a-z-]+:|\n?$)/m) || [])[1];
    if (name !== s) bads.push(`${s}: name=${name} 与目录名不符`);
    if (!desc || desc.trim().length < 20) bads.push(`${s}: description 过短`);
    if (desc && desc.length > 1024) bads.push(`${s}: description ${desc.length} 超 1024`);
    if (t.includes('\r\n')) bads.push(`${s}: 含 CRLF`);
  }
  return bads.length ? { ok: false, why: bads.join('；') } : { note: `${skills.length} 个技能` };
});

check('全部技能', 'SKILL.md 里引用的 .pi 路径都存在', () => {
  const missing = [];
  for (const s of skills) {
    const t = fs.readFileSync(path.join(ROOT, '.pi/skills', s, 'SKILL.md'), 'utf8');
    for (const m of t.matchAll(/(?:`|\(|\s)(\.pi\/[A-Za-z0-9_./\u4e00-\u9fff{},*-]+)/g)) {
      const raw = m[1].replace(/[`),，。]$/, '');
      if (/[{}*]/.test(raw) || raw.endsWith('/')) continue;
      const p = path.join(ROOT, raw);
      if (!fs.existsSync(p)) missing.push(`${s}: ${raw}`);
    }
  }
  return missing.length ? { ok: false, why: missing.slice(0, 6).join('；') } : { note: '无悬空路径' };
});

// ── 2. paipan 七条链路 ───────────────────────────────────────
const outJson = path.join(tmp, 'p.json'), outHtml = path.join(tmp, 'p.html');
const chains = [
  ['bazi-ziwei', ['--system=bazi-ziwei', '--year=2000', '--month=1', '--day=1', '--hour=12', '--minute=0', '--gender=male']],
  ['bazi', ['--system=bazi', '--year=1989', '--month=4', '--day=9', '--hour=17', '--minute=40', '--gender=female', '--target-year=2027', '--dayun']],
  ['ziwei', ['--system=ziwei', '--year=1989', '--month=4', '--day=9', '--hour=17', '--minute=40', '--gender=female']],
  ['liuyao', ['--system=liuyao', '--at=2026-12-11T00:42', '--method=coins', '--lines=8,7,8,6,7,7', '--question=体检']],
  ['meihua', ['--system=meihua', '--at=2026-12-08T11:21', '--question=体检']],
  ['qimen', ['--system=qimen', '--at=2026-12-11T00:42', '--question=体检']],
];
for (const [name, args] of chains) {
  check('paipan', `链路 ${name}`, () => {
    const r = node('.pi/skills/paipan/scripts/paipan.mjs', [...args, `--out=${outJson}`, `--html=${outHtml}`]);
    if (r.status !== 0) return { ok: false, why: (r.stderr || '').split('\n')[0] };
    const j = readJson(outJson);
    const html = fs.readFileSync(outHtml, 'utf8');
    const okHtml = html.includes('不作为医疗、法律、投资') && !/\[object Object\]|>undefined</.test(html);
    return j.calculation_status === 'complete' && j.system === name && okHtml
      ? {} : { ok: false, why: `status=${j.calculation_status} system=${j.system} html=${okHtml}` };
  });
}

// ── 3. 各技能主入口 ─────────────────────────────────────────
check('liuyao', 'cast.mjs 时间卦', () => {
  const o = path.join(tmp, 'g.json');
  const r = node('.pi/skills/liuyao/scripts/cast.mjs', ['--method=time', '--at=2026-12-11T00:42', '--question=体检', `--out=${o}`]);
  if (r.status !== 0) return { ok: false, why: r.stderr.split('\n')[0] };
  const j = readJson(o);
  const gua = j['本卦']?.['卦名'] || '';
  const yao = Object.keys(j['六爻'] || {}).length;
  return gua && yao === 6 ? { note: `${gua}，${yao} 爻` } : { ok: false, why: `本卦=${gua} 爻=${yao}` };
});

check('qimen', 'cast.mjs 符头定局', () => {
  const o = path.join(tmp, 'q.json');
  const r = node('.pi/skills/qimen/scripts/cast.mjs', ['--at=2026-12-11T00:42', '--method=符头', `--out=${o}`]);
  if (r.status !== 0) return { ok: false, why: r.stderr.split('\n')[0] };
  const j = readJson(o);
  const dj = j.定局;
  return dj?.局数
    ? { note: `${dj.阴遁阳遁}遁${dj.局数}局（${dj.节气}${dj.三元}）` }
    : { ok: false, why: '输出缺定局字段' };
});

check('shensha', '本命 + 流年 + 大运', () => {
  const r = node('.pi/skills/shensha/scripts/shensha.mjs', ['--pillars=己巳,戊辰,己亥,癸酉', '--target-year=2026', '--dayun-list=己巳@9-18']);
  if (r.status !== 0) return { ok: false, why: r.stderr.split('\n')[0] };
  const j = JSON.parse(r.stdout);
  void j;
  const t = r.stdout;
  return t.includes('神煞') && t.includes('2026') ? {} : { ok: false, why: '输出缺流年字段' };
});

// 案例是个人数据（不入库）：本地有就顺手验一条合婚，没有就 SKIP，不写死姓名
const findCharts = () => {
  const dir = path.join(ROOT, '案例/命例');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).map((d) => path.join(dir, d, '数据', '命盘.json')).filter((p) => fs.existsSync(p)).slice(0, 2);
};
check('bazi', 'hepan.mjs 合婚', () => {
  const [chartA, chartB] = findCharts();
  const o = path.join(tmp, 'hepan.json');
  const args = chartA && chartB
    ? [`--a=${chartA}`, `--b=${chartB}`, `--out=${o}`]
    : ['--a-pillars=乙丑,戊寅,庚寅,丁丑', '--b-pillars=甲子,丙寅,乙丑,戊寅', `--out=${o}`];
  const r = node('.pi/skills/bazi/scripts/hepan.mjs', args);
  if (r.status !== 0) return { ok: false, why: r.stderr.split('\n')[0] };
  const j = readJson(o);
  const ganN = j.data?.跨盘天干?.合计 ?? (j.data?.跨盘天干?.明细 || []).length;
  const zhiN = j.data?.跨盘地支?.合计 ?? (j.data?.跨盘地支?.明细 || []).length;
  return { note: `跨盘天干 ${ganN} 处 / 地支 ${zhiN} 处` };
});

check('naming', 'qiming.mjs 出 30 个带出处候选', () => {
  const d = path.join(tmp, 'ming');
  const r = node('.pi/skills/naming/scripts/qiming.mjs', ['--surname=范', '--gender=male', '--use=水,木', '--count=30', `--out=${d}`]);
  if (r.status !== 0) return { ok: false, why: r.stderr.split('\n')[0] };
  const j = readJson(path.join(d, '数据', '起名候选.json'));
  return j.names.length === 30 && j.names.every((x) => x.title && x.line) ? {} : { ok: false, why: '候选缺出处' };
});

check('zeri', 'zeri.mjs 出 7 天日课', () => {
  const d = path.join(tmp, 'ze');
  const r = node('.pi/skills/zeri/scripts/zeri.mjs', ['--from=2027-03-01', '--to=2027-03-07', '--event=签约', `--out=${d}`]);
  if (r.status !== 0) return { ok: false, why: r.stderr.split('\n')[0] };
  const j = readJson(path.join(d, '数据', '择日.json'));
  return j.data.days.length === 7 ? { note: `Top ${j.data.top[0]}` } : { ok: false, why: '天数不符' };
});

check('baogao', 'deliver.mjs 出 HTML', () => {
  const md = path.join(tmp, '解读.md');
  fs.writeFileSync(md, '# 体检报告\n\n## 结论\n\n盘面正常。\n\n> 传统文化解释，不作为医疗、法律、投资建议。\n');
  const srcs = findCharts().map((p) => path.join(path.dirname(p), '排盘.json')).filter((p) => fs.existsSync(p));
  const jp = srcs[0] || path.join(tmp, 'p.json');
  const d = path.join(tmp, 'bg');
  fs.mkdirSync(d, { recursive: true });
  const r = node('.pi/skills/baogao/scripts/deliver.mjs', [`--md=${md}`, `--json=${jp}`, `--out=${d}`, '--formats=html']);
  if (r.status !== 0) return { ok: false, why: (r.stderr || r.stdout).split('\n').slice(-2).join(' ') };
  const dd = path.join(d, '交付');
  const html = (fs.existsSync(dd) ? fs.readdirSync(dd) : []).filter((f) => f.endsWith('.html'));
  return html.length ? { note: html[0] } : { ok: false, why: '没出 html' };
});

check('baogao', '--list-themes 四主题', () => {
  const r = node('.pi/skills/baogao/scripts/deliver.mjs', ['--list-themes']);
  const t = r.stdout;
  return ['墨青', '宣纸', '夜读', '现代'].every((x) => t.includes(x)) ? {} : { ok: false, why: '主题不全' };
});

check('yijing-classics', '经文数据 64 卦 / 386 爻', () => {
  const p = path.join(ROOT, '.pi/skills/yijing-classics/references/zhouyi-64.json');
  const guas = readJson(p).gua;
  const yao = guas.reduce((s, g) => s + Object.keys(g['爻辞'] || {}).length, 0);
  return guas.length === 64 && yao >= 384 ? { note: `${guas.length} 卦 / ${yao} 条爻辞` } : { ok: false, why: `卦 ${guas.length} 爻 ${yao}` };
});

check('fengshui', '框架文档齐备', () => {
  const dir = path.join(ROOT, '.pi/skills/fengshui/references');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
  return files.length ? { note: files.join(' / ') } : { ok: false, why: 'references 为空' };
});

check('ziwei', '紫微十二宫与四化在盘面里', () => {
  const r = node('.pi/skills/paipan/scripts/paipan.mjs', ['--system=ziwei', '--year=1985', '--month=2', '--day=20', '--hour=9', '--minute=0', '--gender=male', `--out=${path.join(tmp, 'z.json')}`, `--html=${path.join(tmp, 'z.html')}`]);
  const html = fs.readFileSync(path.join(tmp, 'z.html'), 'utf8');
  return r.status === 0 && html.includes('十二宫') && /四化/.test(html) ? {} : { ok: false, why: '盘面缺宫位/四化' };
});

if (withAll) {
  check('bazi', 'bazi-solar 真太阳时链路（Python）', () => {
    const r = node('.pi/skills/paipan/scripts/paipan.mjs', ['--system=bazi-solar', '--year=1989', '--month=4', '--day=9', '--hour=17', '--minute=40', '--gender=F', '--place=四平市', `--out=${path.join(tmp, 's.json')}`, `--html=${path.join(tmp, 's.html')}`]);
    if (r.status === 3) return { skip: true, why: '未建 Python venv' };
    if (r.status !== 0) return { ok: false, why: r.stderr.split('\n')[0] };
    const j = readJson(path.join(tmp, 's.json'));
    const oc = j.data.original_chart; // bazi-solar 用英文柱名字段
    const p = ['year_pillar', 'month_pillar', 'day_pillar', 'hour_pillar']
      .map((k) => oc[k].tian_gan.value + oc[k].di_zhi.value).join(' ');
    const g = j.data.input_confirmed?.gender || j.data.gender;
    if (!g || !/^F|female|女$/i.test(String(g))) return { ok: false, why: `传 --gender=F 但引擎性别=${g}` };
    return { note: p };
  });
}

// ── 3b. 入库脱敏：.pi/sensitive-terms.txt 里的真实姓名/生日/机构不得出现在 git 跟踪文件里 ──
check('repo', '入库文件无个人数据', () => {
  const termFile = path.join(ROOT, '.pi/sensitive-terms.txt');
  if (!fs.existsSync(termFile)) return { skip: true, why: '无本机脱敏表 .pi/sensitive-terms.txt' };
  const terms = fs.readFileSync(termFile, 'utf8').split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#'));
  if (!terms.length) return { skip: true, why: '脱敏表为空' };
  let files = [];
  try {
    files = spawnSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).stdout.split('\0').filter(Boolean);
  } catch { return { skip: true, why: '不在 git 仓库内' }; }
  const hits = [];
  for (const rel of files) {
    let buf;
    try { buf = fs.readFileSync(path.join(ROOT, rel)); } catch { continue; }
    if (buf.length > 4 * 1024 * 1024) continue;
    const txt = buf.toString('utf8');
    for (const t of terms) if (txt.includes(t)) hits.push(`${rel} ← ${t}`);
  }
  if (hits.length) return { ok: false, why: `命中 ${hits.length} 处个人数据：\n    ${hits.slice(0, 8).join('\n    ')}` };
  return { note: `${files.length} 个入库文件 / ${terms.length} 个敏感词` };
});

// ── 4. 一页汇总 ─────────────────────────────────────────────
const bySkill = {};
for (const [s, , st] of rows) { bySkill[s] = bySkill[s] || { PASS: 0, FAIL: 0, SKIP: 0 }; bySkill[s][st]++; }
console.log('\n── 汇总 ─────────────────────────────────────────');
for (const [s, v] of Object.entries(bySkill)) console.log(`${s.padEnd(16)} PASS ${v.PASS}${v.SKIP ? `  SKIP ${v.SKIP}` : ''}${v.FAIL ? `  FAIL ${v.FAIL}` : ''}`);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n共 ${n} 项：PASS ${n - bad - skip} / SKIP ${skip} / FAIL ${bad}`);
process.exit(bad ? 1 : 0);
