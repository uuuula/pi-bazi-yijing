# 旧版 PDF 脚本的取舍记录

2026-12 之前，PDF 由 4 份 reportlab 脚本各自手写坐标（A5 运势、A4 分析、手机版、白话版 3 主题）。问题：同一套版式改一次要动 4 处、主题无法复用、中文字体每次都要重新注册。

现统一为 **HTML → PDF**（Chrome/Edge headless 打印）：

| 旧实现 | 现在 | 说明 |
|---|---|---|
| A5 运势 PDF（reportlab） | `deliver.mjs --size=A5 --theme=宣纸` | 版式等价；旧脚本在 `归档/` |
| A4 分析 PDF（reportlab） | `deliver.mjs --size=A4 --theme=现代` | 同上 |
| 3 主题白话版（make_pdf/make_html） | `theme.mjs` 的墨青/夜读/宣纸 | 配色已移植为 CSS 变量 |
| 水墨海报（render.js + 模板） | 保留 | 海报是特殊版式，模板化收益高于重写 |

**代价**：PDF 需要本机有 Chrome/Edge。无浏览器环境只用 `--formats=html`，由用户自行打印。
