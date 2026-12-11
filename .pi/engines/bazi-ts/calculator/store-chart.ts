// 命盘本地存档 — save / load / list / delete
//
// 用法:
//   node dist/store-chart.js save --name 张三 --slug zhangsan --data-file chart.json --memo "同事"
//   node dist/store-chart.js load --slug zhangsan
//   node dist/store-chart.js list
//   node dist/store-chart.js delete --slug zhangsan
//
// 存档目录: $BAZI_PROFILE_DIR 或 ~/.bazi-ziwei/profiles

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

function parseArgs(): { command: string; args: Record<string, string> } {
  const argv = process.argv.slice(2);
  let command: string | undefined;
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const m = token.match(/^--([^=]+)(?:=(.*))?$/);
    if (m) {
      if (m[2] !== undefined) {
        args[m[1]] = m[2];
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
        args[m[1]] = argv[++i];
      } else {
        args[m[1]] = 'true';
      }
      continue;
    }
    if (command === undefined) command = token;
  }
  return { command: command ?? 'list', args };
}

export function profileDir(): string {
  const override = process.env.BAZI_PROFILE_DIR;
  if (override && override.trim() !== '') return path.resolve(override);
  return path.join(os.homedir(), '.bazi-ziwei', 'profiles');
}

function assertSlug(slug: string | undefined): string {
  if (!slug || !/^[A-Za-z0-9_-]+$/.test(slug)) {
    throw new Error('缺少或非法的 --slug（只允许字母、数字、下划线和连字符）');
  }
  return slug;
}

function fileFor(slug: string): string {
  return path.join(profileDir(), `${slug}.json`);
}

function readChart(args: Record<string, string>): any {
  if (args['data-file']) {
    return JSON.parse(fs.readFileSync(path.resolve(args['data-file']), 'utf-8'));
  }
  if (args['data']) {
    return JSON.parse(args['data']);
  }
  const stdin = fs.readFileSync(0, 'utf-8');
  if (stdin.trim() === '') throw new Error('没有命盘数据：请给 --data-file=chart.json 或从 stdin 传入');
  return JSON.parse(stdin);
}

function summarize(chart: any): string {
  const s = chart?.bazi?.siZhu;
  if (!s) return '';
  return ['year', 'month', 'day', 'hour'].map(k => `${s[k]?.gan ?? ''}${s[k]?.zhi ?? ''}`).join(' ');
}

function main(): void {
  const { command, args } = parseArgs();
  const dir = profileDir();

  if (command === 'save') {
    const slug = assertSlug(args.slug);
    const chart = readChart(args);
    fs.mkdirSync(dir, { recursive: true });
    const record = {
      slug,
      name: args.name ?? slug,
      memo: args.memo ?? '',
      savedAt: new Date().toISOString(),
      pillars: summarize(chart),
      chart,
    };
    const target = fileFor(slug);
    fs.writeFileSync(target, JSON.stringify(record, null, 2), 'utf-8');
    process.stderr.write(`已保存：${record.name}（${slug}）→ ${target}\n`);
    process.stdout.write(`${JSON.stringify({ ok: true, slug, path: target })}\n`);
    return;
  }

  if (command === 'load') {
    const slug = assertSlug(args.slug);
    const target = fileFor(slug);
    if (!fs.existsSync(target)) {
      process.stderr.write(`没有找到命盘：${slug}（目录 ${dir}）\n`);
      process.exit(2);
    }
    const record = JSON.parse(fs.readFileSync(target, 'utf-8'));
    process.stderr.write(
      `读取：${record.name}（${record.slug}） ${record.pillars} 存于 ${record.savedAt}`
      + `${record.memo ? ` 备注：${record.memo}` : ''}\n`,
    );
    process.stdout.write(`${JSON.stringify(record.chart, null, 2)}\n`);
    return;
  }

  if (command === 'list') {
    if (!fs.existsSync(dir)) {
      process.stdout.write(`（暂无存档，目录 ${dir}）\n`);
      return;
    }
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort();
    if (files.length === 0) {
      process.stdout.write(`（暂无存档，目录 ${dir}）\n`);
      return;
    }
    process.stdout.write(`存档目录：${dir}\n`);
    process.stdout.write(`${'slug'.padEnd(18)}${'姓名'.padEnd(12)}${'四柱'.padEnd(12)}保存时间\n`);
    for (const file of files) {
      try {
        const record = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8'));
        process.stdout.write(
          `${String(record.slug ?? file.replace(/\.json$/, '')).padEnd(18)}`
          + `${String(record.name ?? '').padEnd(12)}${String(record.pillars ?? '').padEnd(12)}`
          + `${String(record.savedAt ?? '')}${record.memo ? `  # ${record.memo}` : ''}\n`,
        );
      } catch {
        process.stdout.write(`${file}  （读取失败）\n`);
      }
    }
    return;
  }

  if (command === 'delete') {
    const slug = assertSlug(args.slug);
    const target = fileFor(slug);
    if (!fs.existsSync(target)) {
      process.stderr.write(`没有找到命盘：${slug}\n`);
      process.exit(2);
    }
    fs.unlinkSync(target);
    process.stdout.write(`${JSON.stringify({ ok: true, deleted: slug })}\n`);
    return;
  }

  process.stderr.write(`未知命令：${command}（可用：save / load / list / delete）\n`);
  process.exit(1);
}

main();
