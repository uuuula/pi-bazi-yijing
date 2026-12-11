/**
 * theme.mjs —— 报告主题（纯 CSS 变量，无外部依赖、无网络字体）
 *
 * 四套主题共用同一套结构：墨青（默认，墨蓝+宣纸）、夜读（深色）、宣纸（仿古）、
 * 现代（商务无衬线）。切换主题只换 CSS 变量，不动 HTML 结构——改版比手写 PDF 坐标快得多。
 */

export const THEMES = {
  墨青: {
    label: '墨青',
    vars: {
      '--bg': '#f6f4ef', '--fg': '#1e2b33', '--muted': '#5d6f78',
      '--accent': '#1c5c63', '--accent-soft': '#d7e6e6',
      '--line': '#c9c2b4', '--panel': '#fbfaf6',
      '--title-font': '"Songti SC","SimSun","Noto Serif CJK SC",serif',
      '--body-font': '"Songti SC","SimSun","Noto Serif CJK SC",serif',
    },
  },
  夜读: {
    label: '夜读',
    vars: {
      '--bg': '#12161a', '--fg': '#dfe6ea', '--muted': '#8b9aa4',
      '--accent': '#6fb3b8', '--accent-soft': '#1d2a2e',
      '--line': '#2b363c', '--panel': '#171d22',
      '--title-font': '"Songti SC","Noto Serif CJK SC",serif',
      '--body-font': '"Songti SC","Noto Serif CJK SC",serif',
    },
  },
  宣纸: {
    label: '宣纸',
    vars: {
      '--bg': '#f3eadb', '--fg': '#3a2f22', '--muted': '#7a6a54',
      '--accent': '#8a4b2a', '--accent-soft': '#e8dcc6',
      '--line': '#cdbb9c', '--panel': '#f8f2e6',
      '--title-font': '"Kaiti SC","STKaiti","KaiTi","Noto Serif CJK SC",serif',
      '--body-font': '"Kaiti SC","STKaiti","KaiTi","Noto Serif CJK SC",serif',
    },
  },
  现代: {
    label: '现代',
    vars: {
      '--bg': '#ffffff', '--fg': '#1a1d21', '--muted': '#6b7280',
      '--accent': '#2563eb', '--accent-soft': '#e8efff',
      '--line': '#e5e7eb', '--panel': '#f9fafb',
      '--title-font': '"PingFang SC","Microsoft YaHei","Helvetica Neue",sans-serif',
      '--body-font': '"PingFang SC","Microsoft YaHei","Helvetica Neue",sans-serif',
    },
  },
};

const SIZES = {
  A4: { page: 'A4', width: '186mm', font: '10.5pt', lh: '1.75' },
  A5: { page: 'A5', width: '128mm', font: '9.5pt', lh: '1.68' },
  mobile: { page: 'A5', width: '100%', font: '11pt', lh: '1.8' },
};

export const themeNames = Object.keys(THEMES);

/** 生成完整 CSS：变量 + 排版 + 打印规则 */
export function buildCss(theme = '墨青', size = 'A4') {
  const t = THEMES[theme] || THEMES.墨青;
  const s = SIZES[size] || SIZES.A4;
  const vars = Object.entries(t.vars).map(([k, v]) => `  ${k}: ${v};`).join('\n');
  return `:root{\n${vars}\n  --page-width: ${s.width};\n}
*{box-sizing:border-box}
html{background:var(--bg);color:var(--fg)}
body{margin:0;padding:0;background:var(--bg);color:var(--fg);
  font-family:var(--body-font);font-size:${s.font};line-height:${s.lh};
  -webkit-font-smoothing:antialiased}
.wrap{max-width:var(--page-width);margin:0 auto;padding:14mm 10mm 18mm}
h1,h2,h3,h4{font-family:var(--title-font);line-height:1.35;margin:1.6em 0 .6em;font-weight:600}
h1{font-size:1.85em;margin-top:.2em;border-bottom:2px solid var(--accent);padding-bottom:.35em}
h2{font-size:1.35em;color:var(--accent);border-left:4px solid var(--accent);padding-left:.5em}
h3{font-size:1.12em}
p{margin:.7em 0}
a{color:var(--accent);text-decoration:none;border-bottom:1px dotted var(--accent)}
hr{border:0;border-top:1px solid var(--line);margin:2em 0}
blockquote{margin:1em 0;padding:.6em 1em;border-left:3px solid var(--line);
  background:var(--panel);color:var(--muted);font-size:.95em}
code{background:var(--accent-soft);padding:.12em .35em;border-radius:3px;
  font-family:"SFMono-Regular",Consolas,"Liberation Mono",monospace;font-size:.9em}
pre{background:var(--panel);border:1px solid var(--line);border-radius:6px;
  padding:.8em 1em;overflow-x:auto}
pre code{background:none;padding:0}
table{width:100%;border-collapse:collapse;margin:1em 0;font-size:.94em;
  background:var(--panel);table-layout:auto}
th,td{border:1px solid var(--line);padding:.45em .6em;text-align:left;vertical-align:top}
th{background:var(--accent-soft);color:var(--fg);font-weight:600;white-space:nowrap}
tr:nth-child(even) td{background:color-mix(in srgb, var(--panel) 88%, var(--bg))}
ul,ol{margin:.7em 0 .7em 0;padding-left:1.5em}
li{margin:.25em 0}
.meta{color:var(--muted);font-size:.88em;margin:.2em 0 1.2em}
.disclaimer{margin-top:3em;padding-top:1em;border-top:1px solid var(--line);
  color:var(--muted);font-size:.85em}
@page{size:${s.page};margin:12mm}
@media print{
  html,body{background:#fff}
  .wrap{max-width:none;padding:0}
  h1,h2,h3{break-after:avoid}
  table,pre,blockquote{break-inside:avoid}
  a{color:inherit;border:0}
}
@media (max-width:520px){
  .wrap{padding:10mm 6mm}
  table{font-size:.9em}
  th,td{padding:.35em .45em}
}`;
}

/**
 * 海报版式：单页 A4 竖版，紧凑字号 + 两栏正文。
 * 只做视觉压缩，不删改正文；内容过多时如实出 2 页，由调用方提示。
 */
export function buildPosterCss(theme = '墨青', size = 'A4', cols = 1) {
  const t = THEMES[theme] || THEMES.墨青;
  const s = SIZES[size] || SIZES.A4;
  const portrait = size === 'A4' ? 'A4' : s.page;
  const vars = Object.entries(t.vars).map(([k, v]) => `  ${k}: ${v};`).join('\n');
  return `:root{
${vars}
  --page-width: ${portrait === 'A5' ? '128mm' : '190mm'};
}
*{box-sizing:border-box}
html{background:var(--bg);color:var(--fg)}
body{margin:0;background:var(--bg);color:var(--fg);
  font-family:var(--body-font);font-size:9.2pt;line-height:1.6;
  -webkit-font-smoothing:antialiased}
.wrap{max-width:var(--page-width);margin:0 auto;padding:6mm 4mm;min-height:100vh;display:flex;flex-direction:column}
.poster-head{border-bottom:2px solid var(--accent);padding-bottom:2.5mm;margin-bottom:3mm;flex:0 0 auto}
.poster-head h1{font-family:var(--title-font);font-size:2.1em;line-height:1.2;margin:0 0 1mm;
  color:var(--accent);letter-spacing:.02em}
.poster-head .meta{margin:0;font-size:.86em;color:var(--muted)}
.poster-body{column-count:${cols};column-gap:7mm;${cols > 1 ? 'column-rule:1px solid var(--line);' : ''}flex:1 1 auto}
h1{font-size:1.5em;margin:.4em 0 .3em}
h2{font-size:1.12em;color:var(--accent);margin:.8em 0 .3em;
  border-left:3px solid var(--accent);padding-left:.4em;
  break-after:avoid;-webkit-column-break-after:avoid}
h3{font-size:1em;margin:.6em 0 .2em}
p{margin:.35em 0}
ul,ol{margin:.35em 0;padding-left:1.2em}
li{margin:.12em 0}
blockquote{margin:.5em 0;padding:.35em .6em;border-left:2px solid var(--accent);
  background:var(--panel);color:var(--muted);font-size:.94em}
table{width:100%;border-collapse:collapse;margin:.5em 0;font-size:.9em;
  break-inside:avoid;-webkit-column-break-inside:avoid;page-break-inside:avoid}
tr,thead,tbody{break-inside:avoid;-webkit-column-break-inside:avoid}
th,td{border:1px solid var(--line);padding:.25em .4em;vertical-align:top}
th{background:var(--accent-soft);white-space:nowrap}
code{background:var(--accent-soft);padding:.05em .25em;border-radius:2px;font-size:.92em}
pre{background:var(--panel);border:1px solid var(--line);padding:.4em;overflow:hidden;font-size:.9em}
.meta{color:var(--muted);font-size:.85em}
.disclaimer{margin-top:2mm;padding-top:1.5mm;border-top:1px solid var(--line);
  color:var(--muted);font-size:.76em;break-inside:avoid}
.trunc{color:var(--muted);font-size:.8em;font-style:italic}
@page{size:${portrait};margin:8mm}
@media print{
  html,body{background:#fff}
  .wrap{max-width:none;padding:0}
  table,pre,blockquote,figure{break-inside:avoid}
  a{color:inherit;border:0}
}`;
}