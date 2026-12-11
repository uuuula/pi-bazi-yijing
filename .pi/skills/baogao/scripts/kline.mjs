/**
 * kline.mjs —— 运势 K 线（OHLC）→ 内联 SVG，零依赖
 *
 * 输入结构（见 bazi/references/kline.md 与 skills/bazi/references/schools/project-contracts.md）：
 *   { timeline: [{ year|label, open, close, high, low, isPeak? }] }
 * 或直接给数组。
 * 产出：可直接嵌进 HTML 的 <svg> 字符串；不写文件时由 deliver.mjs 内联。
 */

export function normalize(json) {
  const rows = Array.isArray(json) ? json : (json && json.timeline) || [];
  return rows.map((r, i) => {
    const open = Number(r.open), close = Number(r.close);
    const high = Number.isFinite(+r.high) ? +r.high : Math.max(open, close);
    const low = Number.isFinite(+r.low) ? +r.low : Math.min(open, close);
    return {
      label: String(r.year ?? r.label ?? r.date ?? i + 1),
      open, close, high, low,
      peak: !!(r.isPeak ?? r.peak),
    };
  }).filter((r) => [r.open, r.close, r.high, r.low].every(Number.isFinite));
}

export function klineSvg(json, opts = {}) {
  const rows = normalize(json);
  if (!rows.length) return '<p class="muted">（K 线数据为空或字段不合契约，未绘制）</p>';

  const W = opts.width || 960, H = opts.height || 320;
  const pad = { l: 42, r: 16, t: 18, b: 42 };
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const max = Math.max(...rows.map((r) => r.high));
  const min = Math.min(...rows.map((r) => r.low));
  const span = max - min || 1;
  const y = (v) => pad.t + ih - ((v - min) / span) * ih;
  const bw = Math.max(2, Math.floor((iw / rows.length) * 0.62));
  const step = iw / rows.length;
  const cx = (i) => pad.l + step * (i + 0.5);

  const body = rows.map((r, i) => {
    const up = r.close >= r.open;
    const color = up ? '#c0392b' : '#1f7a5a';        // 中式配色：红涨绿跌
    const top = y(Math.max(r.open, r.close));
    const bot = y(Math.min(r.open, r.close));
    const h = Math.max(1, bot - top);
    const x = cx(i);
    const cls = r.peak ? ' data-peak="1"' : '';
    return `<g${cls}>
      <line x1="${x.toFixed(1)}" y1="${y(r.high).toFixed(1)}" x2="${x.toFixed(1)}" y2="${y(r.low).toFixed(1)}" stroke="${color}" stroke-width="1"/>
      <rect x="${(x - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" fill="${up ? color : '#fff'}" stroke="${color}" stroke-width="1"/>
      ${r.peak ? `<circle cx="${x.toFixed(1)}" cy="${(y(r.high) - 6).toFixed(1)}" r="2.6" fill="currentColor" opacity=".75"/>` : ''}
    </g>`;
  }).join('');

  const tick = (v) => `<line x1="${pad.l}" y1="${y(v).toFixed(1)}" x2="${W - pad.r}" y2="${y(v).toFixed(1)}" stroke="currentColor" opacity=".18" stroke-dasharray="3 3"/>
    <text x="${pad.l - 6}" y="${(y(v) + 3).toFixed(1)}" font-size="10" text-anchor="end" fill="currentColor" opacity=".65">${v}</text>`;

  const labels = rows.map((r, i) => (i % Math.ceil(rows.length / 12) === 0
    ? `<text x="${cx(i).toFixed(1)}" y="${H - pad.b + 16}" font-size="10" text-anchor="middle" fill="currentColor" opacity=".6">${r.label}</text>`
    : '')).join('');

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="运势 K 线" style="max-width:100%;height:auto">
  <g font-family="inherit">${[min, (min + max) / 2, max].map((v) => tick(Math.round(v))).join('')}${body}${labels}</g>
</svg>`;
}