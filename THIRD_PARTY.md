# THIRD_PARTY — 第三方组件与许可证清单

本套件自有代码与文档为 MIT。随包分发的第三方内容如下。**发布前请勿移除署名文件**。

## 运行时依赖（npm，MIT）

| 组件 | 版本 | 许可证 | 用途 | 位置 |
|---|---|---|---|---|
| `lunar-typescript` | ^1.8.6 | MIT | 历法、干支、节气、大运起运、六爻时间卦取数 | `node_modules`（npm 安装） |
| `qimen-dunjia` | 3.1.0 | MIT | 时家奇门排盘（拆补/符头）、格局判定（带《奇門法竅》出处） | 同上 |
| `@spensercai/qimen-wasm` | 0.2.1 | MIT | 奇门定局三方对照（Rust/WASM），仅测试用 | 同上（devDependency 亦可） |

## 随包分发的引擎

| 组件 | 许可证 | 说明 |
|---|---|---|
| `.pi/engines/bazi-ts/`（八字 + 紫微） | MIT，© 2026 dzcmemory-web | 原始 `LICENSE` 与 `NOTICE` 保留在目录内。含 Yiqi 核心与 enrichBazi 补全层 |
| `.pi/engines/bazi-solar/`（真太阳时八字） | MIT（本套件自有） | 仅依赖 MIT 的 `lunar-python`；地名表见下 |
| `.pi/engines/qimen-node/`（奇门封装） | MIT | 只是 `package.json` 与依赖声明，引擎本体在 npm |

## 数据与文本

| 内容 | 许可证 | 署名要求 |
|---|---|---|
| `places-cn.json`（离线地名表） | **CC BY 4.0**，© GeoNames (geonames.org) | 来源 https://download.geonames.org/export/dump/cities500.zip；再分发须保留署名与许可证 |
| `.pi/skills/yijing-classics/references/zhouyi-64.{json,md}`（64 卦卦辞 + 384 爻辞） | **CC BY-SA 4.0**，来自维基文库 | 再分发须署名 + 相同方式共享；文件头部保留了来源与抓取时间 |
| `.pi/skills/bazi/templates/report-zonghe-poster.html` | MIT（随 bazi-ts 提供） | — |
| `.pi/skills/naming/data/**`（诗经 / 楚辞 / 论语 / 宋词 分句语料，字表派生） | 原文公有领域（先秦至宋）；语料整理取自 chinese-poetry/chinese-poetry（MIT）；字表取自 pwxcoo/chinese-xinhua（MIT） | 再分发须保留两处 MIT 署名；`build-data.mjs` 可原样重建 |
| `skills/paipan/references/{routing,methodology-boundaries,record-format,output-schema}`、`skills/liuyao/references/casting.md` | MIT，© 2026 Pi Yijing Suite contributors | 衍生自上游骨架包（MIT），已按新结构改写；许可证原文保留在 `skills/paipan/references/LICENSE-pi-yijing-suite` |

## 全部组件均可再分发

本套件随包分发的第三方内容全部使用宽松许可证（MIT / Apache-2.0 / CC BY / CC BY-SA），
均可再分发，条件是**保留署名与许可证**（见上两节）。原先排除的两项已按上游许可证放行：

| 内容 | 上游 | 许可证 | 署名与条件 |
|---|---|---|---|
| `.pi/skills/bazi/references/schools/`（多流派角色卡、项目契约、择日与合盘规则等） | `github.com/xuemian168/bazi-skill` | **Apache-2.0**（上游仓库标注） | 再分发须保留本声明与许可证全文：https://www.apache.org/licenses/LICENSE-2.0 ；文件已被本套件改写（路径、结构），原样保留处未改动论点 |
| 同上目录中的 Python 引擎历史说明 `engines-py-unlicensed.md` | `github.com/gaoxin492/bazi-skill` | 按上游作者授权视为 **MIT**（仓库未挂 license 文件，已获准使用） | 仅作文档参考；对应脚本已于 2026-12-11 移除，能力由自有 `bazi-solar` 覆盖 |

`scripts/package.mjs` 不再排除 `skills/bazi/references/schools/`，只保留
`engines/bazi-py/`（目录已删除）这一条历史例外；构建时仍做一次敏感内容扫描（个人生辰、本机绝对路径）。

> 维护提示：若日后上游许可证标识发生变化（如改为更严格条款），只需在 `THIRD_PARTY.md` 与本表更新，
> 并在 `package.mjs` 的 `EXCLUDE_DIRS` 里加回对应目录即可，无需改代码。

## 未采纳的开源项目（记录理由）

| 项目 | 许可证 | 未采纳原因 |
|---|---|---|
| 吉时雨（qimen） | AGPL-3.0 | AGPL 与 MIT 分发不兼容 |
| muyen/meihua-yishu | CC BY-NC-SA | 禁止商业使用，与 MIT 冲突 |
| 6yao-skills | 无许可证 | 不可再分发 |
| axbug/8Char-H5、Humoonruc/auto-divination | 许可证矛盾 / 无 | 仅参考字段清单，未拷代码与数据 |

## 免责

本项目为传统术数的文化研究与工具实现，不构成医疗、法律、投资或职业决策建议。