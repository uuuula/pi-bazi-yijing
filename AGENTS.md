# Repository Guidelines

## 1. 项目概览

一套给 **Pi** 用的中文术数技能包（同时是一个 Pi package）：**11 个技能 + 3 个确定性引擎**。

覆盖：八字、紫微斗数、六爻纳甲、梅花易数、奇门遁甲、神煞查表、《周易》经文、起名、风水、报告交付。

**唯一铁律：代码算盘面事实，AI 只解读。**
四柱、星曜、纳甲、九宫、爻位、神煞、卦辞全部由脚本算出；模型不得手算，也不得凭记忆补经文或补字段。

```mermaid
flowchart LR
  A[用户输入<br/>生辰 / 六个数 / 时刻] --> B[技能 SKILL.md<br/>按 description 路由]
  B --> C[引擎脚本<br/>.pi/engines + skills/*/scripts]
  C --> D[结构化 JSON<br/>卦盘.json / 排盘.json]
  D --> E[盘面.html<br/>事实核对用]
  D --> F[AI 解读<br/>解读.md]
  F --> G[baogao<br/>HTML / PDF / 海报 / K线]
```

## 2. 架构

三层解耦：

- **计算层**（`.pi/engines/` + 各技能 `scripts/`）：只产出事实，不做吉凶判断，每个引擎都有黄金测试。
- **解读层**（`SKILL.md` + `references/`）：把「已知事实 → 结论」的规则写清楚，包括流派分歧与「不得混用」的边界。
- **交付层**（`baogao`）：只消费 JSON/MD，做排版与导出，不产生任何命理事实。

技能与引擎**目录分离**：`.pi/skills/<技能>/` 有 `SKILL.md`（pi 加载）；`.pi/engines/<引擎>/` 没有 `SKILL.md`（pi 忽略，纯代码）。

## 3. 目录结构

```
八字命理/                                  ← 套件根（= Pi 包根，含 package.json 的 pi.skills）
├── .pi/                                   ← 代码：11 技能 + 3 引擎 + lib（随包发布）
│   ├── lib/paths.mjs                      # 唯一路径解析器：找引擎、找 npm 依赖、定位技能
│   ├── lib/check-input.mjs                # 统一输入校验：日期/性别/参数越界一律友好报错
│   ├── engines/
│   │   ├── bazi-ts/                       # 八字+紫微（TS，MIT，vendor 自 dzcmemory，含 .git 与 NOTICE）
│   │   ├── bazi-solar/                    # 八字真太阳时（Python，本套件自有 MIT）：chart.py + places-cn.json
│   │   └── qimen-node/                    # 奇门依赖声明（引擎本体来自 npm）
│   └── skills/                             # 11 个技能（SKILL.md + scripts + references + prompts + templates）
├── scripts/{postinstall,package,verify}.mjs # 安装体检 / 构建 release/（含敏感扫描）/ 全技能体检（npm test）
├── .cache/                                ← 抓取缓存（全部可重建，不入库、不发布）
│   ├── yijing-classics/wikisource/        # 经文原文底本（build_zhouyi.py 续跑用）
│   └── naming/raw/                        # 起名语料原文 ~37 MB（build-data.mjs 用）
├── 案例/                                   ← 数据：所有占断产物（个人数据，整目录不入库）
│   ├── 占事/                               # 事：YYYYMMDD-[真名-]事由/
│   ├── 命例/                               # 人：YYYYMMDD-真名/
│   └── 宅例/                               # 宅：YYYYMMDD-宅名/
│        └── 每个案子三层：<案>/*.md（正文）+ <案>/交付/（html·pdf）+ <案>/数据/（引擎 JSON）
├── release/                               ← 产物：npm run package 的输出（可发布目录）
├── 归档/                                   ← 历史备份与个人笔记（不入库、不参与运行）
└── [根目录只留 7 个入口文件]              # README / INSTALL / AGENTS / THIRD_PARTY / LICENSE / package.json / 技能使用说明
```

## 4. 开发命令

```bash
cd "$SUITE_DIR"        # 含 .pi/engines 的目录；也可 export BAZI_HOME=...

# ── 依赖（node_modules / .venv 不入库）──
npm install --no-audit --no-fund
python -m venv .pi/engines/bazi-solar/.venv
.pi/engines/bazi-solar/.venv/Scripts/python.exe -m pip install -q \
  -i https://pypi.tuna.tsinghua.edu.cn/simple -r .pi/engines/bazi-solar/requirements.txt

# ── 测试（改动后必跑）──
npm test                 # 21 项全技能体检（= npm run verify）
npm run test:paipan      # 46 项排盘冒烟（原来的 npm test）：7 条链路 JSON+HTML 冒烟 + 输入校验（含 Python）
npm run verify             # 21 项全技能体检（11 技能链路 + SKILL.md 引用 + 入库脱敏扫描）
npm run test:all         # 641 项：28+40+326+75+15+29+39+43+46

# ── 排盘 ──
node .pi/skills/paipan/scripts/paipan.mjs --list
node .pi/skills/paipan/scripts/paipan.mjs --system=bazi-ziwei --year=2000 --month=1 --day=1 --hour=12 --minute=0 --gender=male --target-year=2026 --dayun --case=案例/占事/20260101-示例
node .pi/skills/paipan/scripts/paipan.mjs --system=bazi-solar --year=1989 --month=4 --day=9 --hour=17 --minute=40 --gender=F --place=四平市 --case=案例/占事/20260101-示例
node .pi/skills/paipan/scripts/paipan.mjs --system=liuyao --method=coins --at=2026-01-01T09:30 --lines=9,8,7,6,7,8 --question="某事" --case=案例/占事/20260101-示例
node .pi/skills/paipan/scripts/paipan.mjs --system=qimen --at=2026-01-01T09:30 --method=拆补 --question="某事" --case=案例/占事/20260101-示例

# ── 择日（日课）──
node .pi/skills/zeri/scripts/zeri.mjs --from=2027-03-01 --to=2027-03-10 --event=签约 --use=水,木 \
  --birth=案例/命例/19900101-张某/命盘.json --out=案例/占事/20261211-示例

# ── 起名 full（500 候选，带出处）──
node .pi/skills/naming/scripts/qiming.mjs --surname=范 --gender=male --use=水,木 --avoid=金,火,土 \
  --count=500 --out=案例/占事/20261211-示例

# ── 引擎/技能直调 ──
node .pi/skills/liuyao/scripts/cast.mjs --method=time --at=2026-01-01T00:42 --question="某事" --out=案例/占事/x/卦盘.json
node .pi/skills/shensha/scripts/shensha.mjs --pillars=己巳,戊辰,己亥,癸酉 --target-year=2026 --dayun-list=己巳@9-18
node .pi/skills/qimen/scripts/cast.mjs --at=2026-01-01T09:30 --method=符头
.pi/engines/bazi-ts/calculator/dist/run-chart.js --year=2000 --month=1 --day=1 --hour=12 --minute=0 --gender=male
.pi/engines/bazi-solar/.venv/Scripts/python.exe .pi/engines/bazi-solar/chart.py --json '{"year":1989,"month":4,"day":9,"hour":17,"minute":40,"gender":"F","birth_place":"四平市"}'

# ── 交付 ──
node .pi/skills/baogao/scripts/deliver.mjs --md=案例/占事/x/解读.md --json=案例/占事/x/数据/排盘.json \
  --out=案例/占事/x                       # 默认：墨青 A4 HTML；加 --audience=client|master 出两版
node .pi/skills/baogao/scripts/deliver.mjs --list-themes

# ── 发布 ──
node scripts/package.mjs      # 构建 release/，并做敏感内容扫描（个人生辰、本机路径）
```

六爻输入顺序**初爻→上爻**：6=老阴(动) 7=少阳 8=少阴 9=老阳(动)。

**落盘规范见 `.pi/skills/paipan/references/record-format.md`**：命与事分区、三类交付件中文命名（六爻报告/占事海报/综合印证）、跨体系案子「盘归命例、事归占事」、临时文件必须放系统临时目录。

## 5. 代码约定

- **语言分工**：Node（历法/六爻/奇门/交付）为主，Python 只用于真太阳时引擎与经文抓取/校验。
- **路径**：所有脚本一律 `import { repoRoot, loadLunar, qimenEngine, baziSolar } from '../../../lib/paths.mjs'`，**不要再写自己的向上查找逻辑**。目录搬家只改 `paths.mjs`。
- **错误处理**：引擎缺依赖时报「装什么、在哪装」，不吞异常；paipan 对 Python 链路失败给出安装提示后 `exit(3)`。
- **数据流**：计算 → JSON → 解读 → 交付，方向不可逆。交付层不得反算事实。
- **SKILL.md**：只写「触发 / 输入 / 命令 / 产物 / 边界 / 未计算 / 测试 / 免责」；长方法论进 `references/`，做到按需加载。
- **frontmatter**：`name`（小写连字符）+ `description`（≤1024 字符，写清「做什么 + 何时用」）+ 可选 `license` / `compatibility`。
- **文化框架**：所有输出带免责声明（传统文化解释，不作医疗/法律/投资/职业建议）。

## 6. 关键文件

| 文件 | 用途 |
|---|---|
| `.pi/lib/paths.mjs` | **唯一路径解析器**；新增引擎/依赖时改这里 |
| `.pi/lib/check-input.mjs` | **统一输入校验**；新增入口一律过这里，别再让引擎栈堆暴露给用户 |
| `.pi/skills/paipan/scripts/paipan.mjs` | 统一排盘入口（7 条链路，输出同一 JSON 信封） |
| `.pi/skills/paipan/scripts/render.mjs` | 事实盘面渲染（单文件 HTML，无外链） |
| `.pi/skills/paipan/references/routing.md` | 体系路由表与流派边界（原 yijing-master） |
| `.pi/skills/paipan/references/record-format.md` | **落盘命名规范**：命与事分区、真名命名、三类交付件、临时文件 |
| `.pi/skills/paipan/references/profile-template.md` | **个人信息台账模板**：字段固定、缺项写法、隐私分级 |
| `.pi/skills/paipan/references/report-style.md` | **报告写作默认规范**：两版制 + 客户版必填 7 节（判定/形状/时间窗/三件事/退路/反转信号/边界）+ 一篇只讲一个体系 + 不写实现细节 |
| `.pi/skills/liuyao/scripts/cast.mjs` | 六爻/梅花主引擎（纳甲/世应/伏神/旬空/经文） |
| `.pi/skills/liuyao/references/reading.md` | 断卦规则（用神/旺衰/应期/梅花体用/误判清单） |
| `.pi/skills/qimen/scripts/cast.mjs` | 奇门封装（拆补/符头，格局带《奇門法竅》出处） |
| `.pi/skills/shensha/scripts/shensha.mjs` | 神煞查表层（含流年太岁与大运引动） |
| `.pi/skills/zeri/scripts/zeri.mjs` | **择日引擎**：逐日干支/建除/黄黑道/值宿/宜忌/冲煞 + 固定规则打分（按日，不含时辰） |
| `.pi/skills/zeri/references/rules.md` | 择日规则出处与加减分表（改口径只动这里，同步 test.mjs） |
| `.pi/skills/naming/scripts/qiming.mjs` | **起名 full 引擎**：语料切名 + 五行筛选 + 出处回查 + 打分（不写释义） |
| `.pi/skills/naming/data/wuxing.json` | 五行取值表：意象字表 + 73 部首简表 + 负面字/虚词表（改口径只动这里） |
| `.pi/skills/naming/data/{corpus,dict,common,exclude}.json` | 语料分句 / 字表（部首·笔画·声调）/ GB2312 一级常用字 / 排除表（由 `build-data.mjs` 生成） |
| `.pi/skills/baogao/scripts/deliver.mjs` | 报告交付（HTML/PDF，四主题三版式） |
| `.pi/skills/baogao/scripts/theme.mjs` | 主题 CSS 变量（改配色只动这里） |
| `.pi/engines/bazi-ts/calculator/run-chart.ts` | TS 八字紫微入口（也支持 `--isLunar` `--leapMonth` `--birthPlace/--longitude` 真太阳时、`--pretty` 终端彩盘） |
| `.pi/engines/bazi-ts/calculator/store-chart.ts` | 命盘本地存档（save/load/list/delete，`$BAZI_PROFILE_DIR` 或 `~/.bazi-ziwei/profiles`） |
| `.pi/engines/bazi-ts/calculator/bazi-enrich/tables.ts` | 藏干、穷通宝鉴 120 格等主数据 |
| `.pi/engines/bazi-solar/chart.py` | 真太阳时八字（自有 MIT 实现） |
| `.pi/engines/bazi-solar/places-cn.json` | 离线地名表（GeoNames CC BY 4.0） |
| `.pi/skills/yijing-classics/references/zhouyi-64.json` | 64 卦卦辞 + 384(+2) 爻辞（CC BY-SA） |
| `scripts/package.mjs` | 构建 `release/` + 敏感内容扫描 |
| `THIRD_PARTY.md` | 第三方许可证清单：全部组件均可再分发（MIT / Apache-2.0 / CC BY） |
| `技能使用说明.md` | 面向使用者的技能说明（11 技能 / 命令 / 边界） |

## 7. 测试与 QA

| 套件 | 断言数 | 守什么 |
|---|---|---|
| `.pi/skills/liuyao/scripts/test.mjs` | 28 | 时间卦回归、含兑之卦、六冲六合、非法输入、日期越界友好报错、经文层 |
| `.pi/skills/qimen/scripts/test.mjs` | 40 | 地盘独立复算、手写局数表、1719 立秋正授锚点、CLI 输入校验 |
| `.pi/skills/qimen/scripts/verify.mjs` | 37 样本 | 与 Rust/WASM 引擎三方定局对照，阴阳遁冲突必须为 0 |
| `.pi/skills/yijing-classics/scripts/test_zhouyi.mjs` | 326 | 爻题 ↔ 卦画逐爻互校 |
| `.pi/skills/shensha/scripts/test.mjs` | 75 | 查表不变量、太岁五种关系、大运、与 TS 引擎互校、流年参数校验 |
| `.pi/skills/bazi/scripts/test.mjs` | 15 | 合盘十神/天干合/地支三刑名称、全量不截断、兼容 TS 与 bazi-solar 命盘 JSON、参数校验 |
| `.pi/skills/naming/scripts/test.mjs` | 29 | 语料/字表完整性、出处可回查、五行只补喜用、排除表生效、可复现、参数校验 |
| `scripts/verify.mjs` | 21 | 11 技能各一条真实链路 + SKILL.md 元数据/悬空路径 + 入库脱敏扫描（`npm test` 走这条） |
| `.pi/skills/zeri/scripts/test.mjs` | 39 | 逐日事实与 lunar-typescript 互校、建除判定式复算、每张固定规则表必须命中、分数合成、三娘煞只对婚嫁 |
| `.pi/skills/baogao/scripts/test.mjs` | 43 | 默认口径、两版制、结构提示、四主题出页、poster 截断、参数校验、路径脱敏、海报模板 |
| `.pi/skills/fengshui/`（文档型，无脚本） | — | 无断言：`npm run verify` 只查 references 齐备；解读质量不设自动断言 |
| `.pi/skills/paipan/scripts/test.mjs` | 41 / 46(`--all`) | 7 条链路 JSON+HTML 冒烟 + 输入校验、缺依赖提示、`--case` 绝对路径、默认起卦方式、闰月换算 |

**验证哲学**：盘面由代码产出，测试断言的是「结构不变量 + 与第二套独立实现一致」，不是对拍某个标准答案。

## 8. 发布规则（重要）

1. `npm run package` 会构建 `release/` 并扫描敏感内容（个人生辰、本机绝对路径）。**扫描不过不许发布。**
2. **第三方内容一律可再分发**（见 `THIRD_PARTY.md`）：`schools/` 已按上游 Apache-2.0 随包分发；
   原 `engines/bazi-py` 已于 2026-12-11 删除，能力由自有的 `bazi-solar` 覆盖。
3. 分发第三方内容必须保留署名：`engines/bazi-ts/{LICENSE,NOTICE}`、GeoNames（CC BY 4.0）、维基文库（CC BY-SA 4.0）。
4. 个人数据（真实生辰、命盘、案例、PDF、`.pi/sessions/`）**不入库、不发布**，统一在 `案例/`（`.gitignore` 整层排除）与 `.gitignore` 里隔离。

## 9. 运行时

- Node ≥ 18（开发环境实测 v26）；Python ≥ 3.9（实测 3.13.15，bazi-solar 的 .venv 建在其上）。
- `numpy<2` **不要**再用：Python 3.15 无 wheel，且本套件不直接依赖 numpy。
- pip 直连 pypi.org 常超时，用清华镜像；npm 可用 npmmirror。
- 到 `nominatim.openstreetmap.org`、`zh.wikipedia.org` 不通：出生地走离线地名表，经文走本地已抓取的 JSON。
- PDF 导出依赖本机 Chrome/Edge（headless 打印），无浏览器时用 `--formats=html` 后手动打印。