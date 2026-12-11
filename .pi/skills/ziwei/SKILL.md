---
name: ziwei
description: 紫微斗数排盘与解读。用户给出阳历/农历生辰与性别，问紫微命盘、十二宫、主星辅星、四化、大限流年，或要求与八字交叉印证时使用。排星由确定性引擎按中州派十八星 + 飞化规则给出，本技能只解释已确认的星曜与宫位。
license: MIT
compatibility: Node.js >= 18；引擎在 .pi/engines/bazi-ts
---

# 紫微斗数

**报告写作默认规范**见 `../paipan/references/report-style.md`：默认出两版（结论版给当事人 / 推演版给术者）、结论先行、术语带白话解释；**一篇报告只讲一个体系**，不引用别的体系与别的报告；**不写脚本名/路径/引擎版本**这类实现细节。以下所有输出默认按它写。


**铁律：星曜与宫位由代码排，不得手排。**

## 排盘

```bash
# 只取紫微层
node "$SUITE_DIR/.pi/skills/paipan/scripts/paipan.mjs" --system=ziwei \
  --year=2000 --month=1 --day=1 --hour=12 --minute=0 --gender=male --case=案例/占事/20260101-示例

# 八字 + 紫微（交叉印正常用）
node "$SUITE_DIR/.pi/skills/paipan/scripts/paipan.mjs" --system=bazi-ziwei \
  --year=2000 --month=1 --day=1 --hour=12 --minute=0 --gender=male --case=案例/占事/20260101-示例
```

`$SUITE_DIR` = 含 `.pi/engines` 的目录。也可直接调引擎：

```bash
node "$SUITE_DIR/.pi/engines/bazi-ts/calculator/dist/run-chart.js" \
  --year=2000 --month=1 --day=1 --hour=12 --minute=0 --gender=male --output=命盘.json
```

## 输出结构

`ziwei.{birthInfo, lunarDate, siZhu, yinYang, mingGongIndex, shenGongIndex, wuXingJu, gongs}`

- `mingGongIndex` / `shenGongIndex` — 命宫、身宫索引（不是名字，要查 `gongs` 才知道是哪一宫）
- `wuXingJu` — 五行局（决定大限起运岁）
- `gongs[]` — 十二宫，每宫含主星、辅星、四化、杂曜

## 解读规则

1. 先定命宫与身宫，再定三方四正（命、财、官、迁 + 对宫）。
2. 四化（禄权科忌）看生年四化与大限四化**分开**陈述，不得混为一谈。
3. 星曜亮度（庙旺平陷）以引擎给的为准；引擎未给的不要凭记忆补。
4. 三法并用时有分歧要并列：`prompts/ziwei-prompt.md` 给了三合派 / 飞星派 / 现代解读三套口径，**不得把三派结论揉成一段**。
5. 与八字交叉印证时，两盘分别写结论，再写「一致处 / 冲突处」，冲突时以可核对的事实（四柱、星曜位置）为准，不强行调和。

## 参考资料

| 文件 | 用途 |
|---|---|
| `prompts/ziwei-prompt.md` | 三派解读提示词（三合 / 飞星 / 现代） |
| `references/palaces.md` | 十二宫、三方四正、四化读法、五行局与大限起运 |
| `../bazi/prompts/zonghe-poster.md` | 八字 × 紫微 交叉印证的结构化 schema |

## 边界

- 本引擎排**中州派十八星 + 飞化**，不含流派可选切换；换成别的流派（如钦天四化）需要另接引擎，不得在本盘上改星。
- 大限起运岁由五行局决定（水二局 2 岁起 …），以引擎的 `wuXingJu` 为准。
- 不做流月流日到时刻的定量推断。
- 性别影响大限顺逆（阳男阴女顺行），必须确认性别，缺性别就不排大限。

## 测试

紫微排序随八字引擎一起被测：`node "$SUITE_DIR/.pi/skills/paipan/scripts/test.mjs"`（含 ziwei 链路）。

## 免责

传统术数的文化性解释，不构成医疗、法律、投资或职业决策依据。