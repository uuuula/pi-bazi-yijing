---
name: baogao
description: 把已经算好的盘面与解读做成交付文件。用户要求出 PDF、单页海报、手机版、打印版、长图分享卡、运势 K 线图，或要把 解读.md 排成好看的报告时使用。四套主题（墨青/夜读/宣纸/现代）与 A4/A5/mobile 三种版式。只做排版与导出，不计算任何命理事实。
license: MIT
compatibility: Node.js >= 18；导出 PDF 需本机 Chrome 或 Edge（headless 打印），无浏览器时只出 HTML
---

# 输出与交付

**排版不改内容，但会检查结构**：交付前若 `解读.md` 缺「一句话结论」小节，`deliver.mjs` 会提示；报告结构默认按 `../paipan/references/report-style.md`（两版制 / 结论先行 / 三条人话理由 / 信心 / 体系隔离 / 不写实现细节）。


**本技能不产生命理事实。** 输入永远是别的技能算好的 JSON 与写好的 Markdown；它只负责排版、导出、命名。

## 默认口径（先记住这一句）

**默认：墨青主题 + A4 + 只出 HTML，一条命令一份文件。** 不给 `--theme/--size/--formats` 就是这个结果：

```bash
node "$SKILL_DIR/scripts/deliver.mjs" --md=<案>/解读.md --json=<案>/数据/排盘.json --out=<案>
# → <案>/报告-墨青-A4.html
```

换主题、换版式、出 PDF、出海报，全部要**显式加参数**（见下）。这样默认产物永远可预测、不堆文件。

## 命令

```bash
# ① 默认：墨青 / A4 / HTML（最常用，无需任何口径参数）
node "$SKILL_DIR/scripts/deliver.mjs" --md=案例/占事/20260101-示例/解读.md \
  --json=案例/占事/20260101-示例/数据/排盘.json --out=案例/占事/20260101-示例

# ② 指定产物名（六爻报告 / 梅花报告 / 奇门报告 / 合婚报告 / 起名报告 / 流年K线）
node "$SKILL_DIR/scripts/deliver.mjs" --md=解读.md --out=<案> --kind=六爻报告

# ③ 单页海报（默认产物名「占事海报」，仍墨青 A4 HTML）
node "$SKILL_DIR/scripts/deliver.mjs" --md=解读.md --out=<案> --layout=poster

# ④ 以下都要显式加参数，属于可选
node ... --formats=html,pdf        # 出 PDF（需 Chrome/Edge）
node ... --theme=宣纸 --size=A5     # 换主题/版式（四主题 × A4/A5/mobile）
node ... --kline=流年K线数据.json         # 内联运势 K 线
node "$SKILL_DIR/scripts/deliver.mjs" --list-themes   # 看可用主题与产物名
```

## 产物矩阵

| 产物 | 命令要点 | 说明 |
|---|---|---|
| 单文件 HTML | `--formats=html` | 内联 CSS/JS-free，无外链、无 CDN，离线可开 |
| PDF | `--formats=html,pdf` | 走 Chrome/Edge headless；`@page` 尺寸随 `--size` |
| 手机版 | `--size=mobile` | 窄栏 + 大字号，A5 页面便于分享 |
| 打印版 | `--size=A4`（默认） | 12mm 页边距，表格与代码块不跨页断行 |
| 运势 K 线 | `--kline=流年K线数据.json` | 内联 SVG，红涨绿跌，标出 `isPeak` |
| 单页海报（任何 md） | `--layout=poster` | A4 竖版紧凑版式，一页装下要点；参数见下节 |
| 综合印证海报（命盘） | `render.js` + `templates/report-zonghe-poster.html` | 四柱 + 紫微十二宫 + 六维 + 大运流年的结构化海报，需 `命盘.json` 与 `analysis.json`，见 `references/poster.md` |

## 主题与版式

| 主题 | 气质 | 适用 |
|---|---|---|
| 墨青 | 墨蓝 + 宣纸底，衬线 | 默认，通用报告 |
| 宣纸 | 仿古米色 + 楷体 | 传统命理、给长辈看 |
| 夜读 | 深色，低对比 | 手机夜间阅读 |
| 现代 | 白底无衬线 + 蓝 | 商务/研报体 |

改主题只改 CSS 变量（`scripts/theme.mjs`），不动 HTML 结构。**这也是为什么不再手写 PDF 坐标**：加一套配色只需十几行。

## 海报模式（`--layout=poster`）

- 版式：A4 竖版，标题升到海报头，正文两栏（`--poster-cols=1` 单栏），免责声明自动贴底。
- 篇幅：默认保留 2400 字（两栏约一页）；超出部分**透明截断**并在末尾注明「完整正文见报告」，不改写、不删结论。
- 调参：`--poster-max=1800|3000|0`（0 = 不截断，会自然分页）、`--poster-cols=1|2`。
- 命名：默认 `占事海报-<主题>-<版式>.{html,pdf}`，与 `六爻报告-<主题>-<版式>` 区分开（想换前缀用 `--kind=`）。
- 判断是否真的一页：`--formats=pdf` 生成后看页数；两栏 2400 字、单栏 1700 字是经验值，表格/代码多时会更早溢出。

## 路径脱敏（默认开）

交付件里不该出现本机绝对路径与用户名：`deliver.mjs` 会把套件根目录替换成 `$SUITE_DIR/`、`C:\Users\<用户名>` 替换成 `C:\Users\***`、临时目录替换成 `$TMP`。只替换路径片段，不动正文任何命理内容；需要原样保留时加 `--no-redact`。

## 命名与落盘

统一规则见 `../paipan/references/record-format.md`，这里只列与交付相关的部分：

- 默认落点 **`<案>/交付/`**（正文 md 与 `数据/` 留在案件根；`--flat` 可退回旧行为）；**全中文前缀**：
  - `报告` 类 → `--kind=六爻报告`（或 梅花报告 / 奇门报告 / 八字报告 / 紫微报告）→ `<案>/交付/六爻报告-墨青-A4.pdf`
  - 占事海报（`--layout=poster`）→ 默认 `占事海报` → `<案>/交付/占事海报-墨青-A4.pdf`
  - 命盘综合印证海报（`render.js` + 模板）→ `综合印证-<变体>-<主题>-<版式>` → `命例/…/交付/综合印证-流年2026-墨青-A4.pdf`
  - 合婚 / 起名 / K 线 → `合婚报告` / `起名报告` / `流年K线`
- `deliver.mjs` 默认就按这个规则命名（`--out=<案>/交付` 即可）；要自定义用 `--name=xxx`（禁空格与 `\ / : * ? " < > |`）。
- `解读.md` 是正文，`盘面.html` 是事实核对，两者都不是交付件，别混。
- **案件根只放结果**（交付件 + `analysis*.md`）；`命盘.json`、`analysis.json`、截图一律进 `数据/`。
- 中间产物（临时 SVG、抓取的图片、试排的盘）用系统临时目录，收尾删干净；工作区不许留 `_tmp*`、`_p1.png` 这类。

## 边界

- 缺 `解读.md` 就不出报告——本技能不会替你写解读。
- 不下结论、不补字段、不改数字；`排盘.json` 里的 `未计算` 原样保留在报告里。
- 不引用外部字体与图片（离线优先）；需要插图时用内联 SVG。
- PDF 是「打印」的结果，不是「排版引擎」的结果：复杂分栏、跨页页眉页脚不支持，别指望它做杂志版。
- K 线是强度分的可视化约定，不是预测精度的承诺；不得用图形形态反推命理结论。

## 测试

```bash
node "$SKILL_DIR/scripts/test.mjs"     # 41 项：默认口径 / 两版制 / 四主题出页 / 海报截断 / 参数校验 / 路径脱敏
```

客户版（`--audience=client`）另有**必填 7 节 + 900–2500 字**的软校验，见 `../paipan/references/report-style.md` 零之二节。

## 免责

交付件末页固定带免责声明（`deliver.mjs` 自动追加），内容为传统术数的文化性解释，不构成医疗、法律、投资或职业决策依据。