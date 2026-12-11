/**
 * postinstall —— 把根 node_modules 里的引擎依赖「告诉」引擎目录，避免用户手动进子目录安装。
 *
 * 做法：本套件的 paths.mjs 会按顺序找 node_modules：
 *   .pi/engines/bazi-ts/calculator/node_modules  →  .pi/engines/qimen-node/node_modules  →  <root>/node_modules
 * 所以只要根安装成功，脚本自然能找到；这里只做一次体检并打印后续步骤。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const need = ['lunar-typescript', 'qimen-dunjia', '@spensercai/qimen-wasm'];
const missing = need.filter((n) => !fs.existsSync(path.join(root, 'node_modules', ...n.split('/'), 'package.json')));

console.log('\n[pi-bazi-yijing] 安装完成。');
if (missing.length) {
  console.warn('  缺少依赖：' + missing.join(', ') + '\n  请在套件根执行：npm install --no-audit --no-fund');
} else {
  console.log('  Node 依赖就绪（lunar-typescript / qimen-dunjia / qimen-wasm）。');
}
if (!fs.existsSync(path.join(root, '.pi/skills/paipan/scripts/paipan.mjs'))) {
  console.warn('  未找到技能目录，可能是从 npm 包安装但 files 白名单不全。');
}
console.log('  可选：真太阳时链路需要 Python');
console.log('    python -m venv .pi/engines/bazi-solar/.venv');
console.log('    .pi/engines/bazi-solar/.venv/Scripts/python -m pip install -r .pi/engines/bazi-solar/requirements.txt');
console.log('  自检：npm test\n');
