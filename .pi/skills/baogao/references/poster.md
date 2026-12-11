# 单页海报（八字 × 紫微 交叉印证）

用途：把一张盘的「四柱 + 紫微要点 + 3–5 条结论」压成一页 A4 竖版，适合打印或分享。

## 三种做法

0. **`deliver.mjs --layout=poster`（任何 解读.md 都能用，占事首选）**：把现成的 `解读.md` 压成 A4 单页海报，两栏紧凑版式，标题升到海报头，免责声明贴底。
   ```bash
   node "$SUITE_DIR/.pi/skills/baogao/scripts/deliver.mjs" \
     --md=案例/占事/<日期>-<主题>/解读.md --json=案例/占事/<日期>-<主题>/排盘.json \
     --out=案例/占事/<日期>-<主题>/交付 --formats=html,pdf --layout=poster
# 产物：交付/占事海报-墨青-A4.pdf
   ```
   篇幅用 `--poster-max`（默认 2400 字）控制，单栏用 `--poster-cols=1`。这是「报告瘦身」的自动化版。

1. **模板填充（内置模板，命盘专用）**：`templates/report-zonghe-poster.html` 已恢复，水墨「综合印证」体，含四柱、五行条、紫微十二宫、六维对照、大运/流年、终局。
   ```bash
   node "$SUITE_DIR/.pi/engines/bazi-ts/calculator/dist/run-chart.js \
     --year=1990 --month=6 --day=15 --hour=9 --minute=30 --gender=male > 命盘.json
   node "$SUITE_DIR/.pi/engines/bazi-ts/calculator/dist/render.js \
     --chart=命盘.json --analysis=analysis.json \
     --template="$SKILL_DIR/templates/report-zonghe-poster.html" --output=交付/综合印证-墨青-A4.html
   ```
   - `analysis.json` 结构见 `../../bazi/prompts/zonghe-poster.md`（由 AI 按 schema 输出，不是随便写）。
   - 占位符由 `render.js` 的 `chartToFlat`/`analysisToFlat` 提供；未匹配的占位符会被替换成 `-`，所以**字段名写错不会报错，只会变 `-`**，出图后要抽查。
   - 适用：八字 + 紫微的**命盘**。六爻/奇门占事没有 `命盘.json`，用第 0 种。
   ```bash
   node "$SUITE_DIR/.pi/engines/bazi-ts/calculator/dist/render.js" \
     --chart=命盘.json --analysis=analysis.json \
     --template="$SKILL_DIR/templates/report-zonghe-poster.html" --output=poster.html
   ```
2. **报告瘦身（旧法）**：`deliver.mjs --size=A5 --theme=宣纸` 把小篇幅 `解读.md` 排成一页。篇幅稍长就会分页，不如第 0 种省心。

## 内容取舍

一页放得下的只有：姓名/性别/公历农历、四柱、五行局/命宫身宫、3–5 条主结论、1 条免责。
**不要**把大运流年表塞进海报——那是报告的内容。

## 排版规矩

- 正文字号不小于 9pt，标题层级不超过 3 级。
- 颜色只用主题变量，不引入新色。
- 图片一律内联（SVG 或 data URI），保证单文件离线可开。
