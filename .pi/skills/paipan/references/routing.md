# 体系路由与流派边界（原 yijing-master 主规程）

> 本文件由旧技能文件迁入（2026-12-11 架构重组）。路径已于 2026-12-12 按当前 `.pi/skills` + `.pi/engines` 结构逐条校对。
> 旧技能名 `bazi-ziwei` / `meihua-yishu` / `gaoxin492-bazi-skill` / `xuemian168-bazi-skill` / `qimen-dunjia` **已不存在**，对应关系见表下注。

# 易学总入口

## 工作流程

1. 判断用户是在做经典研究、术数学习、起卦排盘，还是现实决策咨询。
2. 识别用户明确指定的术数体系；未指定时，先询问最关键的一个问题，不擅自替用户选体系。
3. 读取对应专项 Skill 的 `SKILL.md` 和所需参考资料。
4. 区分用户提供的数据、程序计算结果、经典原文、传统解释和模型推断。
5. 如果没有可用计算器或输入不完整，明确说明缺失项，不伪造排盘。
6. 输出时注明采用的流派、起卦方法、时间地点/时区假设和计算来源。
7. 将重大现实决定与占卜结论分开；不得把占卜包装成确定预测。
8. 实际占事要落盘：`占事/YYYYMMDD-主题/` 下 `卦盘.json`（引擎输出，不手改）+ `解读.md` + `复盘.md`（事后复盘），详见 `references/record-format.md`。

## 路由（本仓库实际可用能力）

| 用户问题 | 去哪里 | 有算法吗 |
|---|---|---|
| 《周易》原文、卦义、经传、注疏、引文 | `yijing-classics` 技能 | 文本规范 |
| 梅花易数、数字起卦、体用互变 | `liuyao` 技能，`scripts/cast.mjs --method=time`（同一引擎） | 有（仅先天数取卦） |
| 六爻、纳甲、六亲、世应、六神、伏神、旬空 | `liuyao` 技能（`.pi/skills/liuyao/scripts/cast.mjs`） | **有，含黄金测试** |
| 阳宅、阴宅、八宅、玄空飞星 | `fengshui` 技能 | 无，只做框架 |
| 四柱、十神、格局、大运流年（钟表时间） | `.pi/engines/bazi-ts/calculator`（TS 引擎），入口 `paipan --system=bazi\|bazi-ziwei` | **有；`bazi` 技能只解读不自算** |
| 四柱（真太阳时 / 经纬度校正） | `.pi/engines/bazi-solar`（Python，自有 MIT），入口 `paipan --system=bazi-solar` | **有** |
| 紫微十二宫、主星、四化 | `.pi/engines/bazi-ts/calculator/yiqi-core/ziwei-standard.ts`，入口 `paipan --system=ziwei` | **有，勿手填星曜** |
| 神煞、空亡、纳音、十二长生、流年太岁 | `shensha` 技能（`.pi/skills/shensha/scripts/shensha.mjs`） | **有，只查表不推断** |
| 奇门遁甲（时家） | `qimen` 技能（`.pi/skills/qimen/scripts/cast.mjs`，拆补/符头两法，引擎为 npm `qimen-dunjia`） | **有，含 36 项黄金测试 + 双引擎对照** |
| 大六壬、太乙、阴盘奇门、年/月家奇门 | 无排盘引擎，仅概念讨论 | 无 |
| 玄空飞星择日、九星择日 | 无排算引擎（风水只到框架） | 无 |
| 择日择时（挑日子、避开哪些日、建除黄黑道、日课宜忌） | `zeri` 技能（`.pi/skills/zeri/scripts/zeri.mjs`）；规则出处 `zeri/references/rules.md` | **有，含 39 项测试；按日，不含时辰** |
| 合婚 | `bazi` 技能 `scripts/hepan.mjs` + `references/hepan.md` | 有（跨盘关系 + 调候互补） |
| 时辰吉凶、择时胜负、方位 | `qimen` 技能（时家奇门） | 有；**别用 `zeri` 的日课表冒充** |

**旧名对照**（供检索历史记录用）：`bazi-ziwei` → `.pi/engines/bazi-ts`；`gaoxin492-bazi-skill` → `.pi/engines/bazi-solar`（2026-12-11 起自写替代）；`xuemian168-bazi-skill` → `.pi/skills/bazi/references/schools/`（仅本地资料）；`qimen-dunjia` → `qimen` 技能 + npm 引擎；`meihua-yishu` → `liuyao` 技能的时间卦模式。

**不要**把技能装到用户级目录（`~/.pi/agent/skills/`）与本套件并存：曾经出现同名 `qimen-dunjia` 冲突，pi 只保留先发现的那个，结果读到的是空框架。
本套件已把技能与引擎分家（`.pi/skills` ↔ `.pi/engines`），技能名也改成短名（`qimen`、`shensha`），不存在重名问题；但**同一套件不要装两份**。

## 六爻 / 梅花时间卦的真实引擎

```bash
cd "$SUITE_DIR"
node .pi/skills/liuyao/scripts/cast.mjs --method=coins --at=2026-12-10T09:30 --lines=9,8,7,6,7,8 --question="某事" --out=案例/占事/20261210-某事/卦盘.json
node .pi/skills/liuyao/scripts/cast.mjs --method=time  --at=2026-12-08T11:21 --question="某事"
node .pi/skills/liuyao/scripts/test.mjs     # 28 项黄金断言，改引擎必跑
```

一个脚本同时覆盖梅花时间卦取数与六爻摇卦（多个动爻），输出纳甲/六亲/世应/六神/月日建旺衰/旬空/月破/暗动/日合/三合局/伏神/错综互变。依赖 `.pi/engines/bazi-ts/calculator` 里的 `lunar-typescript`（经 `.pi/lib/paths.mjs` 的 `loadLunar()` 定位，别写自己的查找逻辑）。

注意：早期版本的八卦表曾把 兑 写成与 巽 重叠（`[0,1,1]`），导致含兑之卦报错或误标为巽；现行 `cast.mjs` 已修正为 `[1,1,0]`，并有八卦去重自检 + 回归测试。

## 想一次出齐多个盘面 / 要网页版盘面

用 `paipan` 入口（`.pi/skills/paipan/`）：`--system=bazi-ziwei|bazi|ziwei|bazi-solar|liuyao|meihua|qimen`，
`--case=占事/日期-主题` 会同时写 `排盘.json` 与单文件 `盘面.html`（离线双击可看，不起服务）。
它只是调度各体系引擎 + 渲染，不自己算任何东西。

## 参考资料

- 方法论边界：`references/methodology-boundaries.md`
- 每次占事的落盘与复盘规范：`references/record-format.md`（`案例/占事/<日期>-<主题>/{卦盘.json,解读.md,复盘.md}`）
- 结果 JSON 结构（字段定义）：`references/output-schema.json`
- 六十四卦八宫/世应/纳甲速查表（代码生成）：`../yijing-classics/references/64-gua.md`

## 统一报告格式

### 1. 输入与假设
记录问题、起卦/排盘方式、时间、时区、地点（仅在该体系确实需要时）及缺失信息。

### 2. 计算结果
原样展示计算引擎输出。不得手工改写关键数据。

### 3. 规则依据
说明所采用的流派与规则；对存在争议的规则标注不同说法。

### 4. 经典依据
引用经文时区分原文与注释，给出篇名/卦名/爻位；无法核实时不要使用引号冒充原文。

### 5. 分析
先逐项解释，再综合；明确哪些是传统象数解释，哪些是模型推断。

### 6. 限制
说明不确定性，不承诺应验，不替代医疗、法律、投资或其他专业判断。

## 严禁事项

- 不得把梅花体用规则直接套到六爻纳甲。
- 不得把八字十神规则用于奇门格局判断。
- 不得把不同历法、真太阳时和时区设定混在同一张盘里。
- 不得在没有计算结果时编造干支、卦名、纳甲、星曜或宫位。
- 不得把传统术数解释描述为经科学验证的预测能力。
