# 开饭盲盒（MealBox）

> 今天吃什么，开一盒就知道。

开饭盲盒是一个本地桌面餐桌决策与库存管理工具：根据现有食材库存推荐可执行的正餐并给出推荐理由；正餐确认后，再按零食库存生成餐后随机搭配；水果有独立盲盒入口；所有消耗写入操作日志并支持撤销回滚。

## 功能一览

- **正餐盲盒**：选场景（早餐 / 午餐 / 晚餐 / 追剧 / 加班 / 待客 / 随便）→ 具体场景优先在带该标签的可做菜谱里推荐（无匹配才回退全部），并按得分权重 + seed 加权随机抽取首选；同一场景本轮内不重复展示，全部看过后自动开启新一轮 → 查看推荐理由、卡路里合计、所需食材与做后余量、文字做法 → 换一批（显示已看 / 剩余候选数）/ 今天不想吃（会话级排除）/ 确认做菜扣库存；页面下方“差一点能做”列出缺料菜谱，已加入补货的显示“已在补货清单”。
- **餐后彩蛋**：正餐确认后可选抽零食 / 水果组合（不强制），支持换一批、确认吃掉、关闭。
- **水果盲盒**：独立入口随时抽一个水果，临期与偏爱优先、换一批不重复；结果卡显示剩余库存与候选数，可确认吃掉，也可直接在结果卡损耗。
- **库存管理**：食材 / 零食 / 水果三分类；状态筛选 chips（已过期 / 今天到期 / 临期 / 低库存）、搜索名称或场景标签、排序（临期优先 / 名称 / 数量）、一键损耗全部过期（确认，可撤销）；新增 / 编辑（含场景标签）、状态标签、偏爱星标、损耗弹窗。
- **补货清单**：待补货 / 已完成两个 Tab；来源区分“缺料 / 低库存”；「已买到，入库（+建议量）」同时加库存、置完成并写可撤销的 `restock` 日志，「取消」删除待补货建议；已完成不物理删除。
- **操作记录与撤销**：正餐 / 彩蛋 / 水果 / 损耗 / 补货入库统一写日志；类型筛选、只看可撤销、展开详情（物品前后数量、场景、seed、原因、卡路里）；顶栏“撤销最近一次”显示最近摘要并回滚库存与补货变更，当前打开的页面即时刷新。
- **统计报表**：独立导航页，滚动 7 / 30 天聚合正餐 / 彩蛋 / 水果 / 损耗 / 补货入库次数、日均卡路里、最常做的菜 Top 5、消耗食材 Top 5、损耗原因、场景分布与每日卡路里 SVG 趋势。
- **提醒**：顶栏 🔔 徽章统计仍有库存的过期 / 今天到期 / 临期 / 低库存数量，点击进入库存页；应用内提醒，不发系统通知。
- **餐桌皮肤**：暖阳厨房 / 清新餐桌 / 深夜食堂三套暖色系，顶栏皮肤徽章与设置页均可即时切换并持久化；窗口启动底色跟随皮肤。
- **中英文切换**：顶栏语言下拉切换中文 / English 并持久化 `settings.lang`；界面文案、错误提示与固定理由模板本地化（菜谱 / 物品名等内容保持原文），重启后保留。
- **固定随机种子**：填入后同输入同结果（便于演示复现），留空则每次随机并把 seed 记入推荐结果与操作日志；设置页显示上次抽取 seed，支持一键填入 / 复制。
- **内置演示数据**：34 个物品、18 个组合（12 个菜谱 + 6 个零食 / 水果组合）及预埋的临期、过期、缺货、低库存场景；“重新导入演示数据”可从设置页恢复。
- **WSLg 适配**：自动切原生 Wayland（`--ozone-platform=wayland`）、无边框窗口 + 应用内自绘标题栏、内置暖色光标主题与统一光标大小、失焦 / 最小化恢复输入。

## 技术栈

| 层 | 技术 |
|---|---|
| 桌面容器 | Electron 45（主进程 / preload / 渲染进程） |
| 界面 | React 19 + TypeScript |
| 构建 | electron-vite（Vite） |
| 数据库 | SQLite + better-sqlite3（主进程独占访问） |
| 检查与测试 | ESLint、TypeScript、Vitest、Playwright（Electron 模式） |
| 打包 | electron-builder（Linux `dir` 目标） |

## 目录结构（简）

```
MealBox/
├─ .env                      # 本地演示配置（DB_PATH 等）
├─ database/
│  ├─ schema.sql             # 建表 + 索引 + PRAGMA user_version = 2
│  └─ seed.sql               # 演示数据（可重复导入）
├─ docs/                     # 需求、架构、分层、数据库、规则、决策、Dogfood、Review、QA
├─ plans/00-roadmap.md       # 10 课时路线图与测试覆盖落点
├─ src/
│  ├─ shared/                # 类型、常量、错误码、IPC 契约
│  ├─ domain/                # 纯 TS 业务规则（推荐 / 抽取 / 消耗 / 撤销 payload）
│  ├─ application/           # 用例编排与 repository 接口
│  ├─ infrastructure/        # better-sqlite3 仓储、事务、初始化
│  ├─ main/                  # Electron 主进程、窗口与 IPC handler
│  ├─ preload/               # contextBridge 白名单 window.mealbox
│  └─ renderer/              # React 页面与样式
└─ tests/
   ├─ domain/                # Vitest 纯函数单测
   ├─ application/           # Vitest 用例测试（临时 SQLite）
   ├─ infrastructure/        # Vitest 事务 / 仓储测试
   └─ e2e/                   # Playwright Electron 端到端测试
```

## 环境要求

- **系统**：WSL2（Ubuntu）+ WSLg 桌面会话；开发与验证环境为 WSL 图形桌面（`WAYLAND_DISPLAY` 或 `DISPLAY` 可用）。
- **Node.js / npm**：已验证 Node.js v22（LTS）+ npm 10。
- **图形依赖**：Electron 运行库见下文“Electron 二进制与运行库准备”。
- **无需登录**：本地单机工具，不设账号，也没有演示账号，打开即可使用。

## 安装依赖

```bash
cd ~/MealBox
npm ci --ignore-scripts
```

- `better-sqlite3` v13 自带 N-API 预编译产物（`node_modules/better-sqlite3/prebuilds/linux-x64.node`），Node 与 Electron 通用，无需 `node-gyp` / `make` 重新编译。
- `--ignore-scripts` 同时避免了 Electron 的 postinstall 访问 GitHub 下载二进制；Electron 二进制按下一节手动准备。

### Electron 二进制与运行库准备

Electron 的 npm 包不包含可执行文件本体，需要把对应版本（当前 `electron@45.8.1`）的 Linux 二进制与运行库放到 `node_modules/electron/dist/`：

1. 获取 `electron-v45.8.1-linux-x64.zip`（来源为 electron/electron GitHub Releases，或复用已有环境准备好的目录），解压内容放入 `node_modules/electron/dist/`，确认 `node_modules/electron/dist/electron` 可执行。
2. 写入路径标记：
   ```bash
   printf 'electron' > node_modules/electron/path.txt
   ```
3. 准备运行库：把 `libnss3.so`、`libnspr4.so`、`libnssutil3.so`、`libnssckbi.so`、`libsmime3.so`、`libssl3.so`、`libplc4.so`、`libplds4.so`、`libfreebl3.so`、`libfreeblpriv3.so`、`libsoftokn3.so`、`libasound.so.2`（含对应 `.so.*` 版本文件）放入 `node_modules/electron/dist/`。这些文件可从 Ubuntu 对应 deb 包中提取，或从已准备好的环境复制。
4. 验证：
   ```bash
   ldd node_modules/electron/dist/electron | grep 'not found'   # 应无输出
   ```

Electron 二进制带有 `$ORIGIN` RPATH，会直接从同目录加载这些 `.so`，无需 `sudo`、`apt` 或 `LD_LIBRARY_PATH`。`node_modules/` 已在 `.gitignore` 中，以上准备不会进入版本库。

## 启动应用

```bash
npm run dev                  # 开发模式（electron-vite dev）
npm run build && npm start   # 构建后预览
```

启动后应用会自动在用户数据目录创建 `mealbox.db`，全新空库会自动执行 `database/schema.sql` 与 `database/seed.sql`。打包版启动方式：

```bash
npm run package
./release/linux-unpacked/mealbox
```

> 在 WSLg 下首次启动会自动检测 `WAYLAND_DISPLAY`，并以 `--ozone-platform=wayland` 重启自身一次以启用原生 Wayland 渲染；E2E 与已带该参数启动的场景不会重复重启。设置 `MEALBOX_DISABLE_WAYLAND=1` 可禁用该行为。

### WSLg 任务栏图标

应用内置餐桌主题图标（源文件 `build/icon.svg`，多尺寸 PNG 在 `build/icons/`），打包版窗口会设置该图标（XWayland / X11 下直接通过窗口图标生效）。

在原生 Wayland 下，WSLg 的 `app_list_monitor_thread` 只监听 `/usr/share/applications`（以及 snap 目录），不扫描 `~/.local/share/applications`；任务栏图标按窗口 `app_id` 匹配桌面入口文件名（当前 `app_id` 为 `mealbox`，因此入口必须是 `mealbox.desktop`）。需要以 root 安装系统级桌面入口与图标：

```bash
sudo bash scripts/install-wslg-entry.sh
```

脚本会写入 `/usr/share/applications/mealbox.desktop`、各尺寸 `/usr/share/icons/hicolor/*/apps/mealbox.png` 与 `/usr/share/pixmaps/mealbox.png`。WSLg 会监听 `/usr/share/applications` 变更并加载图标；如任务栏未立即刷新，关闭后重新打开 MealBox 窗口即可。

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `DB_PATH` | 空（`.env` 中预置） | 数据库文件路径；非空时优先于用户数据目录默认路径 |
| `MEALBOX_DB_PATH` | 未设置 | 数据库文件路径，优先级高于 `DB_PATH`（E2E 用临时库即通过它） |
| `MEALBOX_DISABLE_WAYLAND` | 未设置 | 设为 `1` 时禁用自动以原生 Wayland 重启（排查窗口问题时可用） |
| `MEALBOX_SCALE_FACTOR` | 未设置 | 例如 `2`；设置 `force-device-scale-factor` 让高分屏按对应倍率原生渲染 |
| `MEALBOX_CURSOR_SIZE` | `10` | 启动时设置 `XCURSOR_SIZE` / `WAYLAND_CURSOR_SIZE`，让 WSLg 200% 缩放下光标保持约 20px |

`.env` 只在进程环境变量缺失时补值（不覆盖已存在的环境变量）。

## 数据库与 SQL 导入

- `database/schema.sql`：8 张表 + 4 个索引 + `PRAGMA user_version = 2`；用 `user_version` 区分“全新空库”与“被用户清空的库”，避免误重置（`docs/decisions.md` 1.14）；v1 → v2 启动时自动重建 `operation_logs` 以允许 `op_type='restock'`（`docs/database.md`、`docs/decisions.md` 1.20）。
- `database/seed.sql`：演示数据，开头会清空业务表并重插（可重复导入，运行时会同步重置 `settings` 与 `sqlite_sequence`）。
- 已从空库验证：执行两份 SQL 后得到 `items 34 / inventory 34 / combos 18 / combo_items 49 / favorite_items 3 / settings 3 / shopping_list 0 / operation_logs 0`。

手动导入方式（任选其一）：

```bash
# 系统装有 sqlite3 命令行时
sqlite3 data/mealbox.db < database/schema.sql
sqlite3 data/mealbox.db < database/seed.sql

# 没有 sqlite3 命令行时，使用项目已安装的 better-sqlite3
node -e "const fs=require('fs');const Database=require('better-sqlite3');const db=new Database('data/mealbox.db');db.pragma('foreign_keys=ON');db.exec(fs.readFileSync('database/schema.sql','utf8'));db.exec(fs.readFileSync('database/seed.sql','utf8'));db.close()"
```

要让应用使用指定数据库文件，将 `DB_PATH` 写入 `.env` 或启动前设置 `MEALBOX_DB_PATH`（建议绝对路径）。应用启动时若目标库 `user_version=0` 且物品表为空，也会自动导入演示数据。

## 常用命令

| 命令 | 说明 |
|---|---|
| `npm run lint` | ESLint 检查（含分层 import 限制：`src/domain` / `src/application` / `src/renderer` 等） |
| `npm run typecheck` | `tsc --noEmit` 检查 node 侧与 web 侧两个工程 |
| `npm test` | Vitest 单元测试：18 个测试文件、157 条用例（domain / application / infrastructure） |
| `npm run test:e2e` | 先构建再运行 Playwright Electron 端到端测试：7 个 spec、20 条（smoke 14 + persistence 1 + reset 1 + inventory 1 + stats 1 + enhancements 1 + i18n 1），需要 WSLg 图形会话 |
| `npm run package` | 构建并打包 Linux 解包目录到 `release/linux-unpacked/mealbox`；`build` 配置了 `electronDist` 指向本地 `node_modules/electron/dist` 且 `npmRebuild: false`，不依赖网络下载 Electron，也不需要 `make` |
| `npm run dist` | 同 `electron-builder`（当前 `linux.target` 为 `dir`，输出与 `package` 相同的解包目录） |

## 演示入口与演示数据

**预埋场景**（`database/seed.sql` 头部注释）：

- 已过期：黄瓜（id 15）、猕猴桃（id 34）——演示过期食材不可推荐 / 过期水果不被抽取，只能走损耗。
- 缺货 / 缺料：虾仁（id 10）、草莓（id 32）——演示“差一点能做”（如虾仁炒蛋）与补货。
- 低库存：土豆（id 5，`quantity 1 < min 2`）。
- 临期：鸡胸肉、番茄、青菜、豆腐、酸奶、牛奶、蓝莓等（今天 ~ 今天 + 3 天）。
- 预置偏爱：鸡蛋、巧克力、香蕉。

**推荐演示路径**：

1. 正餐盲盒选场景 → 点“今天吃什么”：查看推荐卡的理由 chips、卡路里合计、展开“所需食材与做后余量”“查看做法”；点“换一批”换到不同菜谱并查看已看 / 剩余计数，点“今天不想吃”会话级排除当前菜；到“差一点能做”里找到虾仁炒蛋，点“加入补货清单”，按钮变为“已在补货清单”。
2. 点“确认做菜” → 查看 Toast“已扣库存” → 餐后彩蛋卡片可选“来一个”或“不用了”（不强制）。
3. 水果盲盒：点“抽个水果”（香蕉因临期 + 偏爱排前；过期猕猴桃与缺货草莓不会出现）→ 查看剩余库存与候选数，选“换一批”/“确认吃掉”/“损耗”。
4. 库存管理：三个分类 Tab、状态筛选 chips / 搜索 / 排序、过期行高亮、临期 / 低库存标签；试一次新增 / 编辑物品（含场景标签）、点星标切换偏爱、损耗弹窗（默认数量 1、原因“坏掉”、可写备注）、一键损耗全部过期并撤销。
5. 补货清单：查看“待补货”（含来源：缺料 / 低库存）→ 点“已买到，入库（+建议量）”看库存增加与已完成 Tab（或点“取消”删除待补货）→ 顶栏撤销可恢复库存与待补货状态。
6. 顶栏提醒徽章查看临期 / 低库存数量并点击进库存页；点“撤销最近一次”（按钮上显示最近一条摘要）：Toast 提示库存已恢复，当前页 / 操作记录状态即时变为“已撤销”。
7. 操作记录页：按类型筛选、勾选“只看可撤销”、展开“详情”查看物品前后数量、场景、seed、原因与卡路里。
8. 统计页：切换近 7 天 / 近 30 天，查看概览卡、Top 5、损耗与场景分布、每日卡路里折线图。
9. 顶栏点击皮肤徽章 / 语言下拉可切换三套皮肤与中文 / English（设置页皮肤按钮同步）；设置页可填固定种子并保存（切走再回到设置页仍保留），查看上次 seed 并一键填入 / 复制，清空种子后恢复随机；点“重新导入演示数据”确认后皮肤、语言与库存恢复初始状态。关闭并重新启动应用，皮肤、语言与新增 / 修改的库存仍保留。

## 评分证据索引

| 评分项 | 折算 | 主要证据 |
|---|---:|---|
| 正餐盲盒完整闭环 | 2 | `src/application/recommendMeal.ts`、`confirmMeal.ts`、`consume.ts`、`undoLast.ts`；`src/domain/meal.ts`、`consume.ts`、`calories.ts`；`tests/application/recommendMeal.test.ts`、`tests/application/consume.test.ts`、`tests/domain/meal.test.ts`；E2E `tests/e2e/smoke.spec.ts` 正餐用例 |
| 统计报表 | 2 | `src/domain/stats.ts`、`src/application/stats.ts`、`src/renderer/src/pages/StatsPage.tsx`；`tests/domain/stats.test.ts`、`tests/application/stats.test.ts`；E2E `tests/e2e/stats.spec.ts` |
| 餐后彩蛋 | 1 | `src/application/recommendSnack.ts`、`confirmSnack.ts`；`tests/application/snack.test.ts`；E2E“正餐盲盒：确认做菜扣库存弹彩蛋，彩蛋可换一批与确认吃掉，可撤销” |
| 水果盲盒 | 1 | `src/application/pickFruit.ts`、`confirmFruit.ts`；`tests/application/fruit.test.ts`；E2E“水果盲盒：抽取、确认吃掉并撤销”“水果盲盒：结果卡可直接损耗并撤销” |
| 操作记录与撤销 | 1 | `src/application/logs.ts`、`undoLast.ts`；`src/domain/undoPayload.ts`；`tests/application/consume.test.ts`、`fruit.test.ts`；E2E“操作记录：在当前页使用顶栏撤销后状态即时刷新” |
| 餐桌皮肤切换 | 1 | `src/renderer/src/styles.css`、`src/main/index.ts`（`SKIN_BACKGROUNDS`）、`src/renderer/src/App.tsx`（顶栏皮肤下拉）；`tests/application/settings.test.ts`；E2E“设置：切换皮肤即时生效”“顶栏皮肤徽章：点击即可切换皮肤并与设置页同步”“重启后皮肤与新增库存仍生效” |
| 自动提醒 | 1 | `src/application/inventory.ts`（`getAlerts`）、`src/renderer/src/App.tsx`（顶栏 🔔 徽章）、`InventoryPage.tsx`（状态 chips / 搜索 / 排序 / 一键损耗过期）；`tests/application/fruit.test.ts`；E2E `tests/e2e/inventory.spec.ts` |
| 中英文界面切换（i18n） | 1 | `src/shared/i18n.ts`、`src/application/settings.ts`（`lang`）、`src/renderer/src/App.tsx`（顶栏语言下拉）；`tests/application/i18n.test.ts`、`settings.test.ts`；E2E `tests/e2e/i18n.spec.ts` |
| 内容完整性（不单独折算） | — | 库存管理 / 补货 / 入库与取消 / 批量损耗过期（`inventory.ts`、`shopping.ts`、`wasteItem.ts`、`tests/application/shopping.test.ts`、`fruit.test.ts`）；卡路里合计（`domain/calories.ts` + 单测）；文字做法与缺料（`domain/meal.ts`、`getAlmostReadyCombos`）；临期优先与过期只能损耗（`domain/time.ts`、`rules.md` 第 3 节）；偏爱（`favoriteRepository.ts`、`tests/domain/meal.test.ts`）；损耗（`wasteItem.ts`、E2E 损耗用例）；记录详情（`logs.ts`、`tests/application/fruit.test.ts`）；正餐食材余量 / 候选计数 / 会话不想吃、水果剩余库存、设置上次 seed（`tests/e2e/enhancements.spec.ts`） |
| 工程与交付 | — | `docs/requirements.md`、`architecture.md`、`layers.md`、`database.md`、`rules.md`、`decisions.md`、`dogfood.md`、`review.md`、`qa.md`、`checklist.md`、`plans/01-功能增强方案.md`；Git 历史 45+ 次提交；`npm run lint` / `typecheck` / `test`（157）/ `test:e2e`（20）；`database/*.sql`；本 README |
## 文档索引

- 需求与验收：`docs/requirements.md`、`docs/rules.md`
- 架构与分层：`docs/architecture.md`、`docs/layers.md`
- 数据库：`docs/database.md`
- 决策记录：`docs/decisions.md`
- Dogfood 记录：`docs/dogfood.md`
- 课时 9 Review：`docs/review.md`
- 问答文档：`docs/qa.md`
- 交付检查清单：`docs/checklist.md`
- 路线图：`plans/00-roadmap.md`
- 后续功能增强方案：`plans/01-功能增强方案.md`

## 已知限制与交付备注

- 窗口边缘拖拽改变大小、拖拽标题栏移动窗口需要在 WSLg 桌面手动确认（自动化只覆盖了标题栏按钮与窗口状态）。
- `npm run dev` 下首次触发的原生 Wayland 重启子进程会脱离 `electron-vite` 管理（继承 `ELECTRON_RENDERER_URL`，界面能加载但 HMR 行为可能不同）；做交互演示时可直接运行 `npm run build && npm start` 或打包版。
- 打包目标为 Linux `dir`（`release/linux-unpacked/`），未生成 AppImage / deb 安装包。
- Electron 二进制与 `.so` 运行库不随仓库提交，换环境时按“Electron 二进制与运行库准备”完成一次准备。
- 其他已知取舍见 `docs/decisions.md`（如不做登录 / 联网菜谱 / 多批次库存等）与 `docs/review.md` 的遗留风险。
- 后续增强边界：补货「取消」不写日志、不可撤销；多语言仅翻译界面框架 / 错误码 / 固定模板，菜谱名、物品名、做法步骤等业务内容保持原文；快捷“吃掉 1 份”与导出备份 / 打开数据库目录暂缓（`docs/decisions.md` 1.20、1.21）。
