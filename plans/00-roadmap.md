# MealBox 开发路线图（10 课时）

> 每个课时至少一个 Git commit；文档与测试跟功能同步推进。
>
> 剩余排期优先级：先保证正餐盲盒核心闭环（推荐 → 确认做菜扣库存/补货/日志 → 撤销）及其 domain / application / infrastructure 自动化测试，再补餐后彩蛋、水果盲盒、损耗、皮肤等延伸功能与界面打磨；E2E、Review 与交付放最后。

| 课时 | 目标 | 产出 |
|---|---|---|
| 1 | 需求、验收标准、范围外、git init | `docs/requirements.md`、`docs/decisions.md` 初稿 |
| 2 | 架构、数据库、分层约定 | `docs/architecture.md`、`docs/database.md`、`docs/layers.md` |
| 3 | Electron 骨架、ESLint、Vitest、Playwright 冒烟、SQLite 初始化（建表 + 初版 seed） | 可启动空应用、lint/test 命令、`database/schema.sql`、`database/seed.sql`、`src/infrastructure/db.ts` |
| 4 | domain 推荐 / 抽取 / 卡路里 / 临期纯函数 + 单测 | `src/domain/` + Vitest 单测 |
| 5 | repository、事务与演示数据校验（schema/seed 已在课时 3 初版落地，本课时按业务补全；顺带把 `main/index.ts` 的 `readSkin()` 直接 SQL 替换为 settings repository + 用例） | `src/infrastructure/` repositories、repository/事务测试 |
| 6 | 正餐盲盒用例 + IPC + 界面：场景、推荐、理由、卡路里、做法、缺料；同步补对应自动化测试 | 首页可用、推荐测试通过 |
| 7 | 确认做菜、扣库存、补货、日志、撤销；餐后彩蛋；同步补事务与撤销测试 | 完整正餐闭环 + 核心闭环自动化测试通过 |
| 8 | 水果盲盒、损耗、库存页、偏爱、皮肤、操作记录；Dogfood | `docs/dogfood.md` + 补充测试 |
| 9 | 补 E2E、Review、修回归、导出 SQL、README（含 WSL 运行与导入说明）、打包（WSL 桌面）、空目录试跑 | `docs/review.md`、`README.md`、交付包 |
| 10 | 机动、问答文档整理、最终检查 | `docs/qa.md`、交付检查清单 |

## 状态

- [x] 课时 0：与需求方确认范围与遗漏
- [x] 课时 1：需求与决策初稿
- [x] 课时 2：架构与数据库文档
- [x] 课时 3：项目骨架与工具链
- [x] 课时 4：domain 纯逻辑
- [x] 课时 5：数据层 repository 与事务
- [x] 课时 6：正餐盲盒界面
- [x] 课时 7：消耗、撤销与餐后彩蛋
- [x] 课时 8：其余功能与 Dogfood
- [x] 课时 9：测试、Review、交付
- [x] 课时 10：收尾与问答素材

> 后续增强方案（提醒 / 统计 / i18n / 补货闭环等）见 `plans/01-功能增强方案.md`。

## 测试覆盖落点（对照 `docs/requirements.md` 第 7 节）

| 覆盖项 | 落点课时 | 测试层 |
|---|---|---|
| 库存满足可推荐 / 缺料不进候选进缺料列表、卡路里合计、临期加分与理由、偏爱加分与取消、7 天去重 / 撤销恢复 / 3 天降级 / repeatFallback、同 seed 稳定 / 换一批不重复、过期排除 | 课时 4 | domain 单测 |
| 确认做菜扣库存 / 低库存进补货 / 写 meal 日志、撤销恢复库存与补货清单、过期返回 `EXPIRED_ITEM` 不扣库存、损耗扣库存写 waste 日志、损耗不影响 7 天去重、当天到期允许消耗 | 课时 5 | infrastructure / application 测试（临时 SQLite 事务） |
| 水果盲盒偏好 / 临期 / 换一批 / 确认扣库存、水果盲盒不受损耗影响、零食彩蛋不受 7 天限制与撤销一致 | 课时 6～8（随功能实现） | application / infrastructure 测试 + E2E |
| E2E 演示路径（启动→正餐→彩蛋→水果→损耗→撤销→记录→皮肤→重启皮肤仍生效） | 课时 9 | Playwright Electron |

> 环境备注：项目与开发运行环境已统一到 WSL（Ubuntu + WSLg），项目位于 `~/MealBox`（Linux 文件系统），依赖在同目录 `node_modules`。`npm ci` 在 WSL 中使用 `--ignore-scripts`（本机无 make，better-sqlite3 直接走预编译 `linux-x64.node`）；Electron Linux 二进制手动获取后，把运行所需的 `libnss3`/`libnspr4`/`libasound` 等 `*.so*` 放入 `electron/dist/`，借助 Electron 自带 RPATH `$ORIGIN` 直接加载，无需 sudo 或额外 `LD_LIBRARY_PATH`。WSL 下 `npm run lint`、`npm run typecheck`、`npm test`、`npm run test:e2e` 均已通过；交付目标平台同为 WSL（Ubuntu + WSLg）桌面（见 `docs/decisions.md` 1.11）。
