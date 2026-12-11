// 已排好的命盘 JSON → 彩色终端盘
//
// 用法:
//   node dist/dump-pretty.js --input=chart.json
//   node dist/dump-pretty.js --input=chart.json --color=always
//   或 cat chart.json | node dist/dump-pretty.js

import * as fs from 'fs';
import { renderPretty, shouldColorize } from './pretty';

function parseArgs(): Record<string, string> {
  const argv = process.argv.slice(2);
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const m = token.match(/^--([^=]+)(?:=(.*))?$/);
    if (!m) continue;
    if (m[2] !== undefined) {
      args[m[1]] = m[2];
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      args[m[1]] = argv[++i];
    } else {
      args[m[1]] = 'true';
    }
  }
  return args;
}

function main(): void {
  const args = parseArgs();
  const raw = args.input
    ? fs.readFileSync(args.input, 'utf-8')
    : fs.readFileSync(0, 'utf-8');
  if (raw.trim() === '') {
    console.error('没有输入：请给 --input=chart.json 或从 stdin 传入');
    process.exit(1);
  }
  const chart = JSON.parse(raw);
  process.stdout.write(`${renderPretty(chart, { color: shouldColorize(args.color) })}\n`);
}

main();
