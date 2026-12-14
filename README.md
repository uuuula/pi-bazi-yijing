# pi-bazi-yijing · 八字命理与易学技能包

一套给 [Pi](https://pi.dev) 用的中文术数技能包：**11 个技能 + 3 个确定性引擎**。
覆盖八字、紫微斗数、六爻纳甲、梅花易数、奇门遁甲、神煞、周易经文、起名、风水与报告交付。

**核心原则：代码算盘面事实，AI 只解读。**
四柱、星曜、纳甲、九宫、爻位、神煞全部由脚本算出；模型不许手算，也不许凭记忆补经文。

## 它解决什么问题

让 AI 谈命理时**先有可核对的盘**，再谈解释：

- 排盘有 623 项自动断言守着（四柱/纳甲/九宫/爻题/神煞逐项校验，两套独立引擎互校）。
- 引经文只引引擎给的字段，查不到就是 `null`，不会编造。
- 每个结论都能指回盘面字段；没算的项（应期定量、墓库细分、卦身…）明确写「未计算」。
- 一次占事留四件套：`数据/卦盘.json`（引擎原样）+ `盘面.html`（核对用）+ `解读.md`（解读）+ `复盘.md`（事后复盘）。

## 11 个技能

| 技能 | 做什么 | 有算法 |
|---|---|---|
| `paipan` | 统一排盘入口：7 条链路出同一份 JSON + 单文件 HTML 盘面；体系路由表 | 调度器（不自算） |
| `bazi` | 八字四柱、十神、格局旺衰调候、大运流年、合盘、多流派会诊、K 线研报 | 有（双引擎） |
| `ziwei` | 紫微十二宫、主星、四化、大限；三合/飞星/现代三法 | 有 |
| `liuyao` | 六爻纳甲起卦断卦（纳甲/六亲/世应/伏神/旬空/应期）+ 梅花时间卦 | 有 |
| `qimen` | 奇门遁甲时家：九宫八门、值符值使、格局、择时方位（拆补/符头） | 有 |
| `shensha` | 神煞、空亡、纳音、十二长生、流年太岁、大运引动的查表层 | 有（纯查表） |
| `yijing-classics` | 64 卦卦辞 + 384 爻辞、八宫纳甲速查表、引文规范 | 文本层 |
| `baogao` | 报告交付：HTML/PDF/手机版/海报/K 线图，四套主题 | 排版层 |
| `naming` | 按八字喜用 + 典籍出处筛名（快速版 / 500 名批量版） | 规程层 |
| `zeri` | 择日择时（建除/黄黑道/二十八宿/宜忌/冲煞 + 固定规则表） | 有（查表 + 规则打分） |
| `fengshui` | 风水概念、流派差异、判断清单 | 框架（无排算） |

## 三个引擎

| 引擎 | 语言 | 职责 | 许可证 |
|---|---|---|---|
| `bazi-ts` | TypeScript | 八字 + 紫微（时钟时间口径），enrichBazi 补全层 | MIT |
| `bazi-solar` | Python | 八字（真太阳时/经纬度口径），离线地名表 | MIT（本套件自有） |
| `qimen-node` | Node | 时家奇门（第三方 MIT 引擎封装） | MIT |

八字两条链路的差别只有**时间口径**，四柱结果已互校一致；报告里必须写明用了哪条。

## 快速开始

```bash
git clone <本仓库> && cd <仓库>
npm install                       # 装 Node 依赖（历法 + 奇门引擎）
# 可选：真太阳时链路
python -m venv .pi/engines/bazi-solar/.venv
.pi/engines/bazi-solar/.venv/Scripts/python -m pip install -r .pi/engines/bazi-solar/requirements.txt

npm test                          # 21 项全技能体检（11 个技能各跑一条真实链路 + 脱敏扫描）
npm run test:paipan               # 45 项排盘冒烟（含 Python 真太阳时链路）
npm run test:all                  # 623 项全量断言
```

作为 **Pi 包**安装：

```bash
pi install git:github.com/<owner>/pi-bazi-yijing
# 或本地：pi install ./pi-bazi-yijing
```

装好后在 Pi 里直接说需求即可（`/skill:paipan` 可强制调用）：

```text
"帮我看这个生辰的八字格局和今年流年：1990-06-15 08:30，男，杭州"
"算一卦，问这个 offer 能不能签下来"        → 六爻，会让你报六个数或给起卦时刻
"把这份分析做成 A5 的 PDF，宣纸主题"        → baogao
```

详细安装、跨平台注意事项、故障排查见 **[INSTALL.md](INSTALL.md)**。

## 目录结构

```
.
├── .pi/
│   ├── skills/            11 个技能（SKILL.md + scripts + references）
│   ├── engines/           3 个引擎（无 SKILL.md，不被 Pi 当作技能加载）
│   └── lib/paths.mjs      唯一的路径解析器
├── scripts/               postinstall / package（构建可发布目录）
├── package.json           Pi 包清单（pi.skills 指向 .pi/skills）
├── THIRD_PARTY.md         第三方许可证清单（全部可再分发）
└── 案例/                  每次占事与命例的产物（默认不入库）
```

## 版本库

```bash
git status        # 应干净：案例/ 与 release/ 全在忽略里
git log --oneline
```

- **入库**：`.pi/`（技能+引擎）、`scripts/`、文档、`案例/README.md` 与三个 `.gitkeep`
- **不入库**：`案例/*/*`（真实姓名与生辰）、`release/`、`node_modules/`、`.venv/`、`验证报告.md`、`*.pdf`
- 换行由 `.gitattributes` 统一：源码与文档 LF，`.bat/.ps1/.vbs` CRLF，二进制不转换
- 上游引擎自带的 git 历史已改名为 `.pi/engines/bazi-ts/.git-upstream/`（保留供核对，不入库）

## 边界（重要）

- **不做**：大六壬、太乙、阴盘奇门的排盘；择日的自动择吉；流月流日到时辰的定量推断。
- 遇到没算的项会说「未计算」，而不是编一个答案。
- 真太阳时未计均时差（equation of time），误差通常在 ±4 分钟内；节气交接时刻的分钟级判定也不做。
- 神煞存在流派异表，输出会并列标注；神煞不覆盖格局与旺衰结论。

## 许可证

本套件代码与文档为 **MIT**。随包分发的引擎、地名表与经文适用各自许可证（含 CC BY 4.0 与 CC BY-SA 4.0），详见 [THIRD_PARTY.md](THIRD_PARTY.md)。

## 免责

本项目为传统术数的文化研究与工具实现。所有输出不构成医疗、法律、投资或职业决策建议；请勿据此替代专业判断。