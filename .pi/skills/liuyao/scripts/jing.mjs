/**
 * 经文层查表：把 排盘引擎的卦画（六爻 bits，初爻在前）映射到《周易》卦辞 / 爻辞。
 *
 *   数据来自 .pi/skills/yijing-classics/references/zhouyi-64.json（维基文库抓取，
 *   由 build_zhouyi.py 生成、test_zhouyi.mjs 与卦画逐爻互校）。
 *   本模块不内嵌任何经文文本，也不做「模型记忆补全」：查不到就返回 null。
 *
 * 自举说明：短名 → 卦画 的关系不另写表，而是直接读 JSON 里的爻题（初九=阳、六二=阴…）
 * 反推，因此表与经文永远同源；爻题写错会被 yijing-classics 的 test_zhouyi.mjs 挡下。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const CAND = [
  path.resolve(here, '../../yijing-classics/references/zhouyi-64.json'),
  path.resolve(here, '../../../yijing-classics/references/zhouyi-64.json'),
];
const FILE = CAND.find((p) => fs.existsSync(p));

let byBits = null, meta = null, missing = null;
if (!FILE) {
  missing = '未找到 zhouyi-64.json，先跑 python .pi/skills/yijing-classics/scripts/build_zhouyi.py';
} else {
  const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  meta = { source: data.source, edition: data.edition, license: data.license, retrieved_at: data.retrieved_at, file: path.relative(path.resolve(here, '../../..'), FILE) };
  byBits = new Map();
  for (const g of data.gua) {
    const keys = Object.keys(g.爻辞).filter((k) => !k.startsWith('用'));
    if (keys.length !== 6) continue;
    // 爻题按位排序（用 POS 不可靠时用文档顺序：JSON 已按 初→上 生成）
    const ORD = ['初', '二', '三', '四', '五', '上'];
    const sorted = ORD.map((p) => keys.find((k) => k.startsWith(p)) || keys[ORD.indexOf(p)]);
    const bits = sorted.map((k) => (k && k.includes('九') ? 1 : 0));
    byBits.set(bits.join(''), {
      卦名: g.卦名, 序: g.序, 卦辞: g.卦辞,
      爻: sorted.map((k, i) => ({ 位: i + 1, 爻题: k, 爻辞: g.爻辞[k] || '' })),
      用: Object.keys(g.爻辞).filter((k) => k.startsWith('用')).map((k) => ({ 爻题: k, 爻辞: g.爻辞[k] })),
      页面: g.url,
    });
  }
}

/** 六爻 bits（初爻在前，1=阳）→ 经文；查不到返回 null */
export function jingOf(bits) {
  if (!byBits) return null;
  return byBits.get(bits.map((b) => (b ? 1 : 0)).join('')) || null;
}
export const jingMeta = () => (meta ? { ...meta, status: 'loaded', count: byBits.size } : { status: 'missing', note: missing });
export const jingReady = () => !!byBits;
