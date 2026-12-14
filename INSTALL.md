# 安装与运行环境

适用：Windows / macOS / Linux。Node 必需，Python 与浏览器可选（按需）。

## 0. 按能力查依赖（先看这张表）

**不是一个技能一套环境**：一套根目录 + 一个 venv 就覆盖全部，只有个别能力要多装一件。

| 你要用的能力 | 需要装什么 | 缺了会怎样 |
|---|---|---|
| 六爻 · 梅花 · 奇门 · 神煞 · 合婚 · 经文 | Node ≥18 + `npm install` | 直接失败，脚本会报「装什么、在哪装」 |
| 八字（钟表时间）· 紫微 · 终端彩盘 · 命盘存档 | 同上 | 同上 |
| 八字（真太阳时，Python 引擎） | 额外 Python ≥3.9 + venv + `lunar-python` | 只这一条链降级 SKIP；其余照跑 |
| 八字（真太阳时，不经 Python） | 无额外依赖，用 `--longitude` 交给 TS 引擎 | — |
| 报告/海报导出 PDF | 额外 Chrome 或 Edge | 只出 HTML，手动「打印为 PDF」 |
| 运势 K 线 | 无（内联 SVG） | — |
| 起名 full（批量抓取） | 可选网络 | 退化成本地词库，或标「无出处」 |
| 经文重建 / K 线严格校验 | 额外 Python | 已有 `zhouyi-64.json`，日常不需要 |

一句话：**只有 4 类外部件** —— Node、Python（仅真太阳时）、浏览器（仅 PDF）、npm 包。

### 两个常见的坑

1. **Linux 没中文字体** → PDF 里中文变豆腐块。装一个即可：
   `sudo apt install fonts-noto-cjk`（Debian/Ubuntu）或 `sudo dnf install google-noto-sans-cjk-fonts`。
2. **`npm test` / `npm run test:paipan` 里出现 SKIP** → 表示本机没建 Python venv，属预期降级，不是失败；装完 venv 重跑即为 PASS。

## 1. 前置要求

| 依赖 | 版本 | 是否必需 | 用途 |
|---|---|---|---|
| Node.js | ≥ 18（建议 20/22 LTS） | **必需** | 全部 JavaScript 脚本、历法、奇门 |
| Python | ≥ 3.9 | 可选 | 真太阳时八字、经文重建、K 线校验 |
| Chrome 或 Edge | 任意近版 | 可选 | 报告导出 PDF（headless 打印） |
| Pi | 1.8+ | 运行时 | 加载技能（只读 `SKILL.md`，脚本按需执行） |

> 不需要为每个技能单独建环境：pi 只把 `SKILL.md` 读进上下文，脚本都是同一套根目录下的 Node/Python 文件，
> 依赖由 `.pi/lib/paths.mjs` 统一查找。一套环境覆盖全部 11 个技能。

## 2. 安装 Node 依赖

在套件根目录执行一次：

```bash
npm install --no-audit --no-fund
```

这会把三个依赖装到根 `node_modules`：`lunar-typescript`、`qimen-dunjia`、`@spensercai/qimen-wasm`。
脚本通过 `.pi/lib/paths.mjs` 依次在以下位置找依赖，任一命中即可：

1. `.pi/engines/bazi-ts/calculator/node_modules`
2. `.pi/engines/qimen-node/node_modules`
3. `<套件根>/node_modules`  ← 推荐（`npm install` 的结果）

> 中国网络环境若 npm 慢：`npm install --registry=https://registry.npmmirror.com`

## 3. 安装 Python 环境（仅真太阳时链路）

```bash
# Windows
python -m venv .pi/engines/bazi-solar/.venv
.pi/engines/bazi-solar/.venv/Scripts/python.exe -m pip install -r .pi/engines/bazi-solar/requirements.txt

# macOS / Linux
python3 -m venv .pi/engines/bazi-solar/.venv
.pi/engines/bazi-solar/.venv/bin/python -m pip install -r .pi/engines/bazi-solar/requirements.txt
```

依赖只有 `lunar-python`（MIT）。若 pypi 访问慢，加镜像：

```bash
-i https://pypi.tuna.tsinghua.edu.cn/simple
```

不装 Python 也能用：`--system=bazi-ziwei`（时钟时间）不需要 Python，只有 `--system=bazi-solar`（真太阳时）需要。

## 4. 装载到 Pi

三种方式任选：

```bash
# A. 作为 Pi 包（推荐，技能+引擎一起装）
pi install git:github.com/<owner>/pi-bazi-yijing
pi install ./pi-bazi-yijing            # 本地目录

# B. 项目级：把本目录当作工作目录，Pi 自动发现 .pi/skills/
cd pi-bazi-yijing && pi

# C. 手动指定技能目录（写进 .pi/settings.json 或用户 settings）
{ "skills": ["../pi-bazi-yijing/.pi/skills"] }
```

装完在 Pi 里 `/reload`，然后试 `/skill:paipan --list` 看是否加载成功。

## 5. 自检

```bash
npm test           # 21 项全技能体检：11 个技能各一条真实链路 + SKILL.md 引用 + 入库脱敏检查
npm run test:paipan # 45 项：7 条链路 JSON+HTML 冒烟 + 输入校验（含 Python 引擎）
npm run test:all   # 623 项：六爻28 + 奇门40 + 经文326 + 神煞75 + 起名29 + 择日39 + 交付41 + 排盘45
```

全绿说明环境完好。单项也可以跑：

```bash
node .pi/skills/liuyao/scripts/test.mjs
node .pi/skills/qimen/scripts/test.mjs
node .pi/skills/yijing-classics/scripts/test_zhouyi.mjs
node .pi/skills/shensha/scripts/test.mjs
node .pi/skills/naming/scripts/test.mjs
node .pi/skills/zeri/scripts/test.mjs
node .pi/skills/paipan/scripts/test.mjs --all
```

## 6. 离线地名表（可选维护）

`--system=bazi-solar --place=城市名` 依赖 `.pi/engines/bazi-solar/places-cn.json`
（GeoNames cities500 构建，CC BY 4.0，约 2 MB，37603 个别名，含港澳台）。

- 表里没有的地名会**明确报错**，不会猜坐标。此时可改传经纬度：
  `{"latitude":43.16,"longitude":124.38,"standard_longitude":120}`
- 需要更新表时（约 14 MB 下载，构建后仅 2 MB）：

```bash
curl -O https://download.geonames.org/export/dump/cities500.zip
python .pi/engines/bazi-solar/build_gazetteer.py cities500.zip
```

## 7. 跨平台注意

| 事项 | 说明 |
|---|---|
| Python 路径 | Windows 用 `.venv/Scripts/python.exe`，类 Unix 用 `.venv/bin/python`；脚本会自动探测 |
| 路径分隔符 | 脚本内部一律用 `path.join`，文档示例用 `/` 也可在 Windows 的 Git Bash 下运行 |
| PDF 导出 | 自动探测 Chrome/Edge 常见安装路径；装在别处时设 `CHROME_PATH=/path/to/chrome` |
| 中文字体 | PDF 用系统字体（宋体/楷体/苹方）；Linux 无中文字体时先装 `fonts-noto-cjk` |
| 编码 | 所有文件 UTF-8；Windows 控制台若乱码执行 `chcp 65001` |

## 8. 故障排查

| 症状 | 原因与处理 |
|---|---|
| `找不到含 .pi/engines 的套件根` | 脚本被移出了套件目录。设 `BAZI_HOME=/path/to/suite`，或把技能装回套件内 |
| `找不到 npm 包 lunar-typescript` | 没跑 `npm install`；或在 `engines/bazi-ts/calculator` 下装也行 |
| `缺少 dist/run-chart.js` | TS 引擎未编译：`cd .pi/engines/bazi-ts/calculator && npx tsc` |
| `无法解析出生地` | 地名不在离线表内。给更标准的地名，或直接传经纬度 |
| `pdf: 跳过 —— 未找到 Chrome/Edge` | 设 `CHROME_PATH`，或只用 `--formats=html` 后在浏览器里手动打印 |
| 技能没被加载 | `/reload`；检查 frontmatter 的 `name`/`description` 是否齐全 |
| 奇门结果与别家不一致 | 先确认是**拆补**还是**符头**（`ruleset` 字段），两者是两张盘 |

## 9. 不想装依赖时

- 六爻/梅花需要 `lunar-typescript`（历法），无法省略。
- 八字（时钟时间）同理。
- 只有报告排版（`baogao`）是纯 Node 标准库，可以单独用。
- 经文、64 卦速查表是静态文件，直接读即可。