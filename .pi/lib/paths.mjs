/**
 * paths.mjs —— 本套件唯一的路径解析器
 *
 * 布局（发布版与开发版一致）：
 *   <root>/.pi/skills/<技能>/         技能（SKILL.md + scripts + references）
 *   <root>/.pi/engines/bazi-ts/       TS 八字紫微引擎
 *   <root>/.pi/engines/bazi-solar/    Python 真太阳时八字引擎
 *   <root>/.pi/engines/qimen-node/    奇门第三方引擎的封装目录
 *   <root>/node_modules/              也可以把依赖装在套件根（发布版推荐）
 *
 * 为什么要有它：脚本散在各技能目录里，过去每个脚本各写一遍「向上找 8 层」的猜测逻辑，
 * 搬目录就集体失效。现在只认一条规则：**包含 .pi/engines 的目录就是套件根**。
 *
 * 可用环境变量：
 *   BAZI_HOME  强制指定套件根（脚本被别处调用时用）
 *   NODE_PATH  常规 Node 模块搜索路径，最后兜底
 */
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

/** 从 start 逐层向上找满足 predicate 的目录；找不到返回 null */
export function findUp(start, predicate, maxDepth = 12) {
  let d = path.resolve(start);
  for (let i = 0; i < maxDepth; i++) {
    if (predicate(d)) return d;
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return null;
}

/** 套件根：包含 .pi/engines 的目录。BAZI_HOME 可覆盖。 */
export function repoRoot(start = process.cwd()) {
  if (process.env.BAZI_HOME) return path.resolve(process.env.BAZI_HOME);
  const hit = findUp(start, (d) => fs.existsSync(path.join(d, '.pi', 'engines')));
  if (!hit) throw new Error(`找不到含 .pi/engines 的套件根（从 ${start} 向上找）；可设 BAZI_HOME 指定`);
  return hit;
}

/** 引擎目录：engine('bazi-ts') */
export function engine(name, start = process.cwd()) {
  const p = path.join(repoRoot(start), '.pi', 'engines', name);
  if (!fs.existsSync(p)) throw new Error(`缺少引擎目录 ${p}（依赖不入库，见 INSTALL.md 的安装步骤）`);
  return p;
}

/** 技能目录：skill('bazi') */
export function skill(name, start = process.cwd()) {
  return path.join(repoRoot(start), '.pi', 'skills', name);
}

/** 候选 node_modules 目录（按优先级） */
export function moduleDirs(start = process.cwd()) {
  const root = repoRoot(start);
  return [
    path.join(root, '.pi', 'engines', 'bazi-ts', 'calculator', 'node_modules'),
    path.join(root, '.pi', 'engines', 'qimen-node', 'node_modules'),
    path.join(root, 'node_modules'),
    ...(process.env.NODE_PATH ? process.env.NODE_PATH.split(path.delimiter).filter(Boolean) : []),
  ].filter((d, i, a) => a.indexOf(d) === i && fs.existsSync(d));
}

/** 定位某个 npm 包的实际目录；找不到抛错 */
export function pkgDir(name, start = process.cwd()) {
  for (const base of moduleDirs(start)) {
    const p = path.join(base, ...name.split('/'));
    if (fs.existsSync(path.join(p, 'package.json'))) return p;
  }
  throw new Error(`找不到 npm 包 ${name}：请在套件根跑 npm install，或在 engines/bazi-ts/calculator 跑 npm install`);
}

/** 加载 lunar-typescript（返回 { Solar, Lunar, LunarUtil, ... }） */
export function loadLunar(start = process.cwd()) {
  let dir;
  try {
    dir = path.dirname(pkgDir('lunar-typescript', start));
  } catch {
    dieMissing('lunar-typescript');
  }
  const require = createRequire(path.join(dir, 'noop.js'));
  return require('lunar-typescript');
}

/**
 * 缺 npm 依赖时的统一提示：告诉用户「装什么、在哪装」，而不是抛一段栈。
 * 不改退出码语义：输入错误仍是 2，这里是环境问题，用 3。
 */
function dieMissing(pkg) {
  const root = repoRoot(process.cwd());
  console.error(`✗ 缺少 npm 依赖：${pkg}`);
  console.error('  在套件根目录执行一次：');
  console.error(`    cd "${root}" && npm install --no-audit --no-fund`);
  console.error('  国内网络慢可加： --registry=https://registry.npmmirror.com');
  console.error('  或把依赖装到 .pi/engines/bazi-ts/calculator/ 或 .pi/engines/qimen-node/（paths.mjs 会按序查找）');
  process.exit(3);
}

/** 奇门引擎的入口文件与版本信息 */
export function qimenEngine(start = process.cwd()) {
  let dir;
  try {
    dir = pkgDir('qimen-dunjia', start);
  } catch {
    dieMissing('qimen-dunjia');
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  return { dir, entry: path.join(dir, pkg.main || 'index.js'), version: pkg.version, license: pkg.license };
}

/** Python 八字引擎（真太阳时）+ 解释器：优先 .venv，其次 BAZI_PYTHON，最后系统 python */
export function baziSolar(start = process.cwd()) {
  const root = repoRoot(start);
  const candidates = ['bazi-solar'].map((n) => path.join(root, '.pi', 'engines', n))
    .filter((d) => fs.existsSync(d));
  if (!candidates.length) throw new Error('缺少 Python 八字引擎（.pi/engines/bazi-solar）');
  const dir = candidates[0];
  const pyCands = [
    path.join(dir, '.venv', 'Scripts', 'python.exe'),
    path.join(dir, '.venv', 'bin', 'python'),
    ...(process.env.BAZI_PYTHON ? [process.env.BAZI_PYTHON] : []),
  ];
  const python = pyCands.find((p) => fs.existsSync(p)) || null;
  return { dir, python: python || (process.platform === 'win32' ? 'python' : 'python3') };
}

/** TS 八字引擎的 dist 入口 */
export function baziTsDist(file, start = process.cwd()) {
  const p = path.join(engine('bazi-ts', start), 'calculator', 'dist', file);
  if (!fs.existsSync(p)) throw new Error(`缺少 ${p}：请在 engines/bazi-ts/calculator 跑 npx tsc`);
  return p;
}