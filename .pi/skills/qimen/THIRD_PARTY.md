# 第三方依赖与许可证清单（奇门遁甲技能）

安装方式：`calculator/package.json` 声明精确版本，`npm install --ignore-scripts`（不跑安装脚本），
`node_modules/` 不入库，丢失时重装即可。本技能只在本地调用，不分发第三方源码副本。

| 包 | 版本 | 许可证 | 上游仓库 | 用途 | 引入日期 |
|---|---|---|---|---|---|
| `qimen-dunjia` | 3.1.0 | MIT | github.com/arc119226/qimen_dunjia | 主排盘引擎（拆补/符头、格局、旬空） | 2026-12-10 |
| `lunar-javascript` | 1.7.x | MIT | github.com/6tail/lunar-javascript | 干支/节气历法层（作者 6tail） | 2026-12-10 |
| `@spensercai/qimen-wasm` | 0.2.1 | MIT | github.com/SpenserCai/qimen-rs | 交叉校验用第二引擎（Rust→wasm），不参与出盘 | 2026-12-10 |

## 接入前审查记录

- 许可证：三包均为 MIT，LICENSE 文件随包存在，允许本地/商用与再分发（须保留版权声明）。
- 依赖面：`qimen-dunjia` 只依赖 `lunar-javascript`；`qimen-wasm` 是单文件 wasm，无 JS 依赖。
- 安装脚本：全部 `--ignore-scripts` 安装，未执行任何 postinstall。
- 规则自陈：主引擎导出 `時間基準` / `曆法基準` / `定局法`，并把旺衰的诸家分歧并列（`VIGOR_READINGS_NOT_ADOPTED`），符合本仓库「流派口径必须显式」的要求。
- 算法复核：地盘排布、节气局数表、1719 立秋正授锚点已用独立实现复算通过（见 `scripts/test.mjs`）。

## 明确未采纳的项目

| 项目 | 原因 |
|---|---|
| 吉时雨（chxb/jishiyu） | AGPL-3.0，且为前端应用而非可调用 API；不复制其源码与资料 |
| muyen/meihua-yishu | CC BY-NC-SA 4.0，禁商用 + 传染性署名，代码与文本都不引入；梅花时间卦已自研 |
| 6yao-skills（world-fortune） | 许可证未确认，只作工作流参考，不安装 |
| kinqimen | GPL-3.0-only，不引入 |
