# bazi-solar：Python 八字引擎（真太阳时口径）

本套件自有实现（MIT），位于 `.pi/engines/bazi-solar/`。只用 MIT 的 `lunar-python` 做历法，
出生地走离线地名表（GeoNames，CC BY 4.0）。

## 为什么单独立一个引擎

八字有两条口径：

| 口径 | 引擎 | 差异 |
|---|---|---|
| 钟表时间 | `bazi-ts`（TS） | 直接用出生地的钟表时间；不做经度校正 |
| **真太阳时** | `bazi-solar`（Python） | 按出生地经度校正到当地真太阳时，再定时辰 |

同一个生辰，若出生地经度偏离 120°E 较多（如乌鲁木齐 87°E，差 132 分钟），两条口径可能落在**不同时辰**，日柱、时柱都会变。报告里必须写明用了哪条。

## 命令行

```bash
PY=.pi/engines/bazi-solar/.venv/Scripts/python.exe      # 类 Unix：.venv/bin/python

$PY .pi/engines/bazi-solar/chart.py --json \
  '{"year":1989,"month":4,"day":9,"hour":17,"minute":40,"gender":"F","birth_place":"四平市"}'

# 直接给经纬度（地名不在表内时）
$PY .../chart.py --json '{"year":1989,"month":4,"day":9,"hour":17,"minute":40,"gender":"F","latitude":43.16,"longitude":124.38}'

# 美化 / 写文件
$PY .../chart.py --pretty '{...}'
$PY .../chart.py --json '{...}' --out=命盘.json
```

## 参数

| 键 | 必需 | 说明 |
|---|---|---|
| `year` `month` `day` | ✅ | 公历日期 |
| `hour` `minute` | 建议 | 缺省按 0 时处理，真太阳时校正后可能跨时辰，务必给准 |
| `gender` | ✅ | `M`/`F`，中文「男」「女」也识别 |
| `birth_place` | 与经纬度二选一 | 优先查离线表；命中后 `location_source` 为 `gazetteer-geonames` |
| `latitude` `longitude` | 与地名二选一 | 直接指定，`location_source` 为 `user-supplied` |
| `standard_longitude` | 可选 | 时区基准经线，默认 `120`（东八区）。非中国时区请自行给出 |

## 输出结构

```
input_confirmed    原始时间 / 校正后时间 / 偏移分钟 / 坐标 / 基准经线 / 地名来源 / 性别
lunar_date         农历年月日与文本
original_chart     year|month|day|hour_pillar（干支、五行、阴阳、十神、藏干及其十神、纳音、十二长生）
                   ri_zhu_* 日主三属性；xing_chong_he_hui 四支关系；na_yin / zhang_sheng 四柱汇总
life_cycle         起运岁、起运日期、大运列表（干支 / 起止岁 / 起止年）
未计算              均时差、海拔影响、节气交接的分钟级判定、流月流日定量
```

所有字段都由 `lunar-python` 与上述校正算出；**本引擎不做任何吉凶判断**。

## 真太阳时的实现细节

```
校正分钟 = (出生地经度 - 时区基准经度) × 4
校正后时间 = 钟表时间 + 校正分钟
```

- **未计均时差**（equation of time，真太阳时与平太阳时之差，全年在 −14 ~ +16 分钟之间波动）。
  若需要更精确，请另行说明，并把它作为独立的修正项，不要与本校正混为一谈。
- 子时交界（23:00–01:00）经校正后可能跨日，输出里同时给出原始时间与校正后时间，便于核对。

## 地名表的维护

```bash
python .pi/engines/bazi-solar/build_gazetteer.py cities500.zip   # 重建 places-cn.json
```

- 数据源 GeoNames `cities500`（CC BY 4.0），约 16000 条中国地名、37603 个别名。
- 同名城市取人口最大者；跨省市名建议写「省+市」。
- 表里没有的地名会报错并提示改用经纬度——**不会猜坐标**。

## 依赖

```bash
python -m venv .pi/engines/bazi-solar/.venv
.venv/Scripts/python.exe -m pip install -r requirements.txt   # 只有 lunar-python
```
