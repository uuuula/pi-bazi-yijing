---
name: bazi
description: 八字四柱的事实与解读。用户给出阳历/农历生辰、性别、出生城市，问命盘、十神、藏干、格局、旺衰、调候、大运流年、喜用神、合盘合婚，或要做多流派会诊与命理研报时使用。排盘由两个确定性引擎给出（TS 钟表时间 / Python 真太阳时），本技能只解释已确认的事实。
license: MIT
compatibility: Node.js >= 18；真太阳时链路需 Python >= 3.9 与 engines/bazi-solar/.venv
---

# 八字（四柱）

**报告写作默认规范**见 `../paipan/references/report-style.md`：默认出两版（结论版给当事人 / 推演版给术者）、结论先行、术语带白话解释；**一篇报告只讲一个体系**，不引用别的体系与别的报告；**不写脚本名/路径/引擎版本**这类实现细节。以下所有输出默认按它写。


**铁律：排盘用代码，解读才用 AI。** 不得手写干支、十神、藏干、大运。

## 第一步：排盘（二选一，口径不同，必须交代用了哪个）

```bash
# A. 钟表时间（TS 引擎，同时可出紫微）
node "$SUITE_DIR/.pi/skills/paipan/scripts/paipan.mjs" --system=bazi-ziwei \
  --year=2000 --month=1 --day=1 --hour=12 --minute=0 --gender=male \
  --target-year=2026 --dayun --case=案例/占事/20260101-示例

# B. 真太阳时（Python 引擎，按出生地经纬度校正，支持离线地名表）
node "$SUITE_DIR/.pi/skills/paipan/scripts/paipan.mjs" --system=bazi-solar \
  --year=2000 --month=1 --day=1 --hour=12 --minute=0 --gender=M --place=北京 --case=案例/占事/20260101-示例
```

- `$SUITE_DIR` = 含 `.pi/engines` 的目录（本套件根）。脚本自己会解析引擎位置，cwd 不限。
- 两个引擎对同一生辰的四柱已互校一致；差异只在**时间口径**（是否做真太阳时）。
- `birth_place` 先查离线地名表（`engines/bazi-solar/places-cn.json`，GeoNames CC-BY），命中不联网；表里没有的地名会明确报错，不要编坐标。

## 输出结构（读这些字段，别自己推）

- `bazi.siZhu.{year,month,day,hour}` — 四柱干支
- `bazi.shiShen / cangGan / zhangSheng / naYin / dayMaster`
- `bazi.dayun` + `bazi.dayunStart` — 大运序列与起运
- `bazi.enrichment` — 格局、旺衰、调候（穷通宝鉴 120 格查表）、地支关系、整柱
- `排盘.json` 的 `data.神煞层` — 由 `shensha` 引擎查表所得（20+ 神煞、旬空、纳音、长生、流年太岁、大运引动）

## 解读规则

1. 先看日主与月令，定旺衰；再看格局与用神；调候只作为修正，不覆盖格局。
2. 大运/流年只引用引擎给的干支与起运岁，不自行推运。
3. 神煞（天乙、文昌、驿马、桃花…）**不得覆盖**格局与旺衰结论；存在流派异表时并列说明。
4. 合盘：两人各跑一张盘，先用 `scripts/hepan.mjs` 算跨盘关系事实，再按 `references/hepan.md` 的清单看日主、用神、地支关系，不用单盘结论套双人。
5. 文体与深度按用户需要选择：`references/reading.md`（子平 + 新派）、`references/schools-overview.md`（流派速览与会诊规矩）。

## 参考资料（按需读，不要一次全读）

| 文件 | 用途 |
|---|---|
| `references/engines-ts.md` | TS 引擎（钟表时间）调用、字段、海报渲染、失败模式 |
| `references/engines-solar.md` | Python 引擎（真太阳时）参数、字段、真太阳时实现、地名表维护 |
| `references/reading.md` | 子平 + 新派断法提示词（原 bazi-prompt） |
| `references/schools-overview.md` | **流派速览与会诊规矩**（自带，随包分发） |
| `references/schools/` | 16+ 流派角色卡与主理官编排（已按 Apache-2.0 随包分发） |
| `references/kline.md` | K 线运势 JSON 的生成与校验流程 |
| `prompts/bazi-prompt.md` | 单盘断法提示词（可直接喂给模型） |
| `prompts/zonghe-poster.md` | 八字 × 紫微 交叉印证海报的 JSON schema |

## 脚本

```bash
# 合婚/合盘跨盘关系计算（兼容 TS 与 bazi-solar 命盘 JSON，也支持 --a-pillars/--b-pillars）
node "$SKILL_DIR/scripts/hepan.mjs" --a=案例/命例/A/数据/排盘.json --b=案例/命例/B/数据/排盘.json --out=案例/占事/示例/数据/合婚盘.json

# 合盘黄金测试
node "$SKILL_DIR/scripts/test.mjs"

# K 线运势 JSON 校验（100 条 timeline、OHLC 边界、isPeak 等）
python "$SKILL_DIR/scripts/validate_analysis_result.py" analysis-result.json --birth-year 2000
```

## 边界（必须承认没算的）

- 本套件**不做**：紫微以外的西洋占星、流月流日精确到时辰的定量规则（按日择吉请走 `zeri` 技能，时辰择时请走 `qimen` 技能）。
- 神煞、空亡、纳音只来自 `shensha` 引擎输出；引擎没给就写「未计算」。
- 出生地不明 → 不许猜经纬度；要么改用钟表时间链路，要么让用户补城市。
- 子时交界（23:00–01:00）、节气交接日、跨日，必须在结论里标风险。

## 免责

传统术数的文化性解释，不构成医疗、法律、投资或职业决策依据。命理不能替代专业判断。