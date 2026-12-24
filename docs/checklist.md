# 开饭盲盒（MealBox）交付检查清单

> 对照任务书《大作业》《项目交付》逐项核对，所有事实均可由代码、Git 历史、`docs/` 与测试印证。
> 生成日期：2026-12-24；仓库状态：`main` 分支已推送 GitHub，工作区干净。

## 1. 五项基本要求（不计入功能数量）

| 要求 | 落实情况 | 证据 |
|---|---|---|
| 架构选型 | 能说清楚为什么选这套架构 | `docs/architecture.md`（技术栈、进程模型、局限与取舍）、`docs/decisions.md` 1.1 / 1.2（为什么 Electron + React + TS + SQLite、为什么主进程独占 SQLite 按用例开 IPC） |
| 数据库设计 | 实际用数据库存取业务数据 | SQLite + better-sqlite3（主进程独占）；8 张表 + 4 个索引见 `docs/database.md`、`database/schema.sql`；演示数据 `database/seed.sql`；所有库存 / 日志 / 补货 / 设置读写都落库 |
| 程序分层 | 约定各层管什么，代码按约定分层 | `docs/layers.md`；代码目录 `src/{shared,domain,application,infrastructure,main,preload,renderer}`；`eslint.config.mjs` 用 `no-restricted-imports` 强制依赖方向 |
| Lint 静态检查 | 工具检查项目代码约定 | ESLint 10 + TypeScript（`npm run lint`、`npm run typecheck` 均通过），分层越界引用由规则拦截 |
| 自动化测试 | 可反复运行的测试验证核心功能 | Vitest 单测 18 个文件、153 条（domain / application / infrastructure，含临时 SQLite 事务、schema v1→v2 迁移、i18n 字典一致）；Playwright Electron E2E 7 个 spec、20 条（覆盖启动→正餐→彩蛋→水果→损耗→撤销→记录→皮肤→提醒/库存筛选→统计→增强→中英文→重启持久化）；`npm test` / `npm run test:e2e` 全部通过 |

## 2. 功能折算（合计 10 个，≥ 3 达标）

| 功能 | 折算 | 证据（详见 `README.md`“评分证据索引”） |
|---|---:|---|
| 正餐盲盒完整闭环（核心） | 2 | `src/application/recommendMeal.ts`、`confirmMeal.ts`、`consume.ts`、`undoLast.ts`；对应单测与 E2E |
| 统计报表（核心） | 2 | `src/domain/stats.ts`、`src/application/stats.ts`、`StatsPage.tsx`；`tests/domain/stats.test.ts`、`tests/application/stats.test.ts`、E2E `stats.spec.ts` |
| 餐后彩蛋（延伸） | 1 | `recommendSnack.ts` / `confirmSnack.ts` + 单测 + E2E |
| 水果盲盒（延伸） | 1 | `pickFruit.ts` / `confirmFruit.ts` + 单测 + E2E |
| 操作记录与撤销（延伸） | 1 | `logs.ts` / `undoLast.ts` + `undoPayload` + 详情与撤销摘要 + 单测 + E2E |
| 主题 / 皮肤切换（延伸） | 1 | `styles.css` 三套暖色皮肤 + 顶栏皮肤下拉 + 单测 + E2E |
| 自动提醒（延伸） | 1 | `getAlerts` + 顶栏提醒徽章 + 库存页筛选 chips / 批量损耗过期 + 单测 + E2E |
| 中英文界面切换（延伸） | 1 | `src/shared/i18n.ts` + `settings.lang` + 顶栏语言下拉 + 单测 `i18n.test.ts` + E2E `i18n.spec.ts` |

- 非 Web 桌面项目（Electron），按任务书“非 Web 项目按完成度加 0～5 分”口径交付。
- 内容完整性（不单独折算）：库存管理、卡路里合计、文字做法、缺料与补货、补货入库/取消、损耗与批量损耗、偏爱标记、临期优先、搜索排序、推荐食材余量、候选计数、会话级“今天不想吃”、上次 seed 复用。

## 3. 开发流程十条的体现（评分口径）

| 流程 | 证据 |
|---|---|
| 1 讨论需求、定方向、验收标准 | `docs/requirements.md`（v0.1 初稿起随功能演进） |
| 2 数据建模与数据库设计 | `docs/database.md`、`database/schema.sql`、`database/seed.sql` |
| 3 确定架构、选技术方案 | `docs/architecture.md`、`docs/decisions.md` |
| 4 Git 管理版本 | 提交历史 40+ 次，按 `feat:` / `fix:` / `refactor:` / `docs:` / `chore:` 分主题提交 |
| 5 分层约定 | `docs/layers.md` + ESLint 规则 |
| 6 ESLint 检查约定 | `eslint.config.mjs`，`npm run lint` 通过 |
| 7 docs 记共识、plans 排进度 | `docs/`（requirements / architecture / database / layers / rules / decisions / dogfood / review / qa）、`plans/00-roadmap.md` |
| 8 Dogfood 试用改进 | `docs/dogfood.md`（三批走查记录：功能走查、交付前补充、图标 / 皮肤 / 光标等反馈） |
| 9 单测 / E2E 验证新功能与回归 | 153 条单测 + 20 条 E2E；三次 review 与 Phase 1～5 增强均带测试与回归 |
| 10 Review，换模型换会话 | 三次 review：`docs/review.md` 第 1、2、7、8 节（外部 AI review 逐条结论 + 自查修复 + 实测证据） |

## 4. 交付物清单（《项目交付》逐项）

- [x] **项目代码与 Git 历史**：源码、`package.json` + `package-lock.json`、Lint / Vitest / Playwright 配置、`tests/` 全部在仓库；压缩包内保留 `.git/`。
- [x] **数据库导出**：`database/schema.sql`（建表 + 索引 + `PRAGMA user_version=2`，v1→v2 迁移见 `src/infrastructure/db.ts` 与 `docs/database.md`）与 `database/seed.sql`（演示数据，可重复导入）；已验证空库执行得到 items 34 / inventory 34 / combos 18 / combo_items 49 / favorite_items 3 / settings 3。
- [x] **环境配置**：`.env` 已随代码提交（未被 `.gitignore` 忽略），只含本地演示配置 `DB_PATH=`（留空即用默认路径）。
- [x] **运行说明**：`README.md` 写清 WSLg 环境要求、依赖安装、Electron 二进制与运行库准备、SQL 导入、启动、Lint / 测试 / 打包命令、演示入口与预埋场景；应用为本地单机工具，无需登录、无演示账号。
- [x] **压缩包**：`MealBox-交付.zip`（含 `.git`，不含 `node_modules/`、`out/`、`release/`、`data/`、测试产物等忽略项）。
- [x] **无敏感信息**：全仓扫描无账号密码 / 密钥 / token（`.env` 仅 `DB_PATH=`）。
- [x] **问答文档**：`docs/qa.md`（34 问，覆盖运行、架构、业务规则、测试、Review、后续增强、交付与评分证据）。

## 5. 试跑与遗留人工项

- 已由本机按 `README.md` 步骤做过空目录试跑（`npm ci --ignore-scripts` + 准备 Electron → typecheck / lint / 单测 / E2E / 打包）；Phase 1～5 增强后本地复跑 153 条单测、20 条 E2E 与打包均通过，交付包 `MealBox-交付.zip` 已按最新代码重新生成。
- 任务书建议“请一位没参与开发的同学照说明试跑一次”：压缩包与 README 已备好，解压到空目录按说明执行即可。
- 窗口拖拽类操作（拖标题栏移动、拖边缘改大小）依赖真实鼠标，自动化不覆盖，需人工确认一次（其余窗口控制已由 E2E 覆盖，见 `docs/review.md` 第 5 节）。
