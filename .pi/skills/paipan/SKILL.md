---
name: paipan
description: 统一排盘入口与事实盘面。用户要求「排盘 / 起盘 / 看盘 / 出一张命盘或卦盘 / 生成排盘网页」，或需要一次拿到八字、紫微、六爻、梅花、奇门的同一份 JSON + 单文件 HTML 时使用。本技能只调度各体系的确定性引擎（不自算），并输出可双击离线查看的盘面。也可作为体系路由表：不确定该用六爻还是奇门、八字该走钟表时间还是真太阳时，先读这里。
license: MIT
compatibility: Node.js >= 18；真太阳时链路需 Python >= 3.9；引擎依赖见 INSTALL.md
---

# 统一排盘入口

**文字输出默认规范**见 `references/report-style.md`：结论先行、说人话、有命盘补紫微旁证。盘面 HTML 属事实页，不做解读。


一条命令出「同一份 JSON 信封 + 单文件 HTML 盘面」，覆盖 7 条链路。本技能**自己不排盘**，只调度 `engines/` 下的确定性引擎，并统一字段与口径。

## 命令

```bash
# 看全部体系与必需参数
node "$SKILL_DIR/scripts/paipan.mjs" --list

# 八字 + 紫微（TS 引擎，钟表时间），带流年与大运神煞，一次写 JSON + 盘面.html
node "$SKILL_DIR/scripts/paipan.mjs" --system=bazi-ziwei \
  --year=2000 --month=1 --day=1 --hour=12 --minute=0 --gender=male \
  --target-year=2026 --dayun --case=案例/占事/20260101-示例

# 八字（Python 引擎，真太阳时 / 经纬度校正）
node "$SKILL_DIR/scripts/paipan.mjs" --system=bazi-solar \
  --year=2000 --month=1 --day=1 --hour=12 --minute=0 --gender=M --place=北京 --case=案例/占事/20260101-示例

# 六爻摇卦（顺序 初爻→上爻；6=老阴动 7=少阳 8=少阴 9=老阳动）
node "$SKILL_DIR/scripts/paipan.mjs" --system=liuyao --method=coins \
  --at=2026-01-01T09:30 --lines=9,8,7,6,7,8 --question="某事" --case=案例/占事/20260101-示例

# 梅花时间卦 / 奇门时家盘
node "$SKILL_DIR/scripts/paipan.mjs" --system=meihua --at=2026-01-01T11:21 --question="某事" --case=案例/占事/20260101-示例
node "$SKILL_DIR/scripts/paipan.mjs" --system=qimen  --at=2026-01-01T09:30 --method=拆补 --question="某事" --case=案例/占事/20260101-示例
```

`--case=DIR` 一次写 `排盘.json` + `盘面.html`；也可 `--out=x.json --html=x.html`。

## 体系与口径

| `--system` | 算法来源 | 必需参数 | 历法口径 |
|---|---|---|---|
| `bazi-ziwei` | `engines/bazi-ts`（Yiqi 核心 + enrichBazi） | year month day hour minute gender | 钟表时间，**不做真太阳时** |
| `bazi` / `ziwei` | 同上，只取单层 | 同上 | 同上 |
| `bazi-solar` | `engines/bazi-solar`（`bazi-py` 为旧别名） | year month day hour minute gender place | **真太阳时**（离线地名表经纬度） |
| `liuyao` | `skills/liuyao/scripts/cast.mjs` | at；coins 另需 lines | 东八区历法，无真太阳时 |
| `meihua` | 同上（method=time） | at | 同上 |
| `qimen` | `skills/qimen/scripts/cast.mjs`（第三方 MIT 引擎） | at；method=拆补\|符头 | 拆补为默认 |

## 体系路由（不确定时看这张表）

| 问题 | 去哪里 | 有算法吗 |
|---|---|---|
| 四柱、十神、格局、大运流年 | `bazi`（排盘可走本技能） | 有 |
| 紫微十二宫、四化、大限 | `ziwei` | 有 |
| 神煞、空亡、纳音、十二长生、流年太岁 | `shensha` | 有（纯查表） |
| 六爻纳甲、用神、世应、旬空 | `liuyao` | 有 |
| 梅花易数、体用互变 | `liuyao`（时间卦 mode） | 部分（起卦有，体用靠规则） |
| 奇门九宫、八门、值符值使、择时方位 | `qimen` | 有 |
| 《周易》原文、卦义、注疏、引文核对 | `yijing-classics` | 文本层 |
| 风水、八宅、玄空飞星 | `fengshui` | 无，只做概念 |
| 择日、黄道黑道、建除十二神、通书宜忌 | `zeri` | 有（按日查表与固定打分） |
| 起名（按喜用五行与典籍出处筛选） | `naming` | 有（确定性语料筛选） |
| 出 PDF / 海报 / 长图 / K 线图 | `baogao` | 排版层 |
| 大六壬、太乙、阴盘奇门 | 无排盘引擎 | 无 |

## 产物与落盘

```
案例/占事/YYYYMMDD-主题/   # 一事一占（六爻/梅花/奇门）
案例/命例/YYYYMMDD-主题/   # 一人一命（八字/紫微/神煞）
├── 数据/
│   ├── 卦盘.json / 排盘.json  # 引擎原样输出，禁止手改
│   └── 盘面.html              # 离线双击可看的事实盘面（不是报告）
├── 解读.md                # 解读正文
├── 复盘.md                  # 应验复盘
└── 交付/六爻报告-墨青-A4.pdf    # 交付件，可重建（中文产物名）
```

命名规范（目录、固定文件名、重占序号、交付件命名、检查清单）见 `references/record-format.md`；
JSON 字段定义见 `references/output-schema.json`。

## 边界（必须遵守）

- **盘面 HTML ≠ 报告**。盘面用于核对事实，报告是 md。
- 引擎没给的字段一律渲染为「未计算」，不得用记忆补。
- `bazi-ziwei`（钟表时间）与 `bazi-solar`（真太阳时）是两条链路，报告里必须写明用了哪条，不得混用同一张盘。
- 奇门 `拆补` 与 `符头` 是**两张不同的盘**，输出带 `ruleset` 字段，解读时不得互借星门。
- 方法论底线见 `references/methodology-boundaries.md`：梅花体用不得套六爻纳甲；八字十神不得用于奇门格局；不同历法/时区不得混在同一盘。

## 测试

```bash
node "$SKILL_DIR/scripts/test.mjs"          # 41 项（7 条链路，不起 Python 引擎）
node "$SKILL_DIR/scripts/test.mjs" --all    # 46 项（含 bazi-solar 真太阳时链路）
```

## 免责

传统术数的文化性解释，不构成医疗、法律、投资或职业决策依据。