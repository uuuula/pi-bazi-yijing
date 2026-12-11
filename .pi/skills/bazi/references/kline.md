# K 线式运势 JSON：生成与校验

用途：把「流年/大运」表达成可画的 K 线（开盘/最高/最低/收盘 + 是否峰值），便于出走势图。
契约与字段定义见本地 deep-read 资料 `schools/project-contracts.md`；文体与结构建议见 `schools/report-generation.md`。
> 这两份属第三方流派资料，**不随发布包分发**；发布版里没有这两个文件，此时以本文件下文与 `kline-schema.md` 为准，不要假装读过。

## 生成规则

1. 大运、流年干支只取引擎输出（`bazi.dayun` / 流年由 `shensha --target-year` 给出），不自行推。
2. 每条 K 线对应一个时间单位（通常 1 年），`timeline` 固定 100 条。
3. `open/close/high/low` 是**模型给的相对强度分**（0–100），不是命理事实；必须在 JSON 里注明 `isModelEstimate: true`。
4. `isPeak` 只能标在引擎确认的转折年（大运交接、用神受冲克之年），不得凭感觉标注。

## 校验

```bash
python "$SKILL_DIR/scripts/validate_analysis_result.py" result.json --birth-year 2000
```

校验项：`timeline` 为数组且 100 条；OHLC 在 0–100 且 high ≥ max(open,close)、low ≤ min(open,close)；`isPeak` 布尔；`health` / `family` 为对象；涨跌与 open/close 一致。任一项不符即报错——报错说明结构错了，不要绕过。

## 边界

K 线是**可视化约定**，不是预测精度的承诺；不得用「K 线形态」反推命理结论（因果方向只有一个：命盘 → 强度分 → 图）。
