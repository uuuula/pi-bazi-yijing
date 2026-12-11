# 运势 K 线数据契约

```json
{
  "timeline": [
    { "year": 2026, "open": 55, "close": 62, "high": 68, "low": 51, "isPeak": false }
  ]
}
```

| 字段 | 类型 | 约束 |
|---|---|---|
| `year` / `label` | string \| number | 每行唯一，用作横轴标签 |
| `open` / `close` / `high` / `low` | number | 0–100 的**相对强度分**；high ≥ max(open,close)，low ≤ min(open,close) |
| `isPeak` | boolean | 只标在引擎确认的转折年（大运交接、用神受冲克之年） |

- 约定长度：`timeline` 100 条（与 `validate_analysis_result.py` 一致）。
- 四个价位是**模型给的强度分**，不是命理事实；JSON 应带 `isModelEstimate: true`。
- 校验：`python "$SUITE_DIR/.pi/skills/bazi/scripts/validate_analysis_result.py" 流年K线数据.json --birth-year 2000`
- 渲染：`node "$SKILL_DIR/scripts/deliver.mjs" --md=... --kline=流年K线数据.json --formats=html,pdf`
