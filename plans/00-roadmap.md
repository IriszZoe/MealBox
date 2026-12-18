# MealBox 开发路线图（10 课时）

> 每个课时至少一个 Git commit；文档与测试跟功能同步推进。

| 课时 | 目标 | 产出 |
|---|---|---|
| 1 | 需求、验收标准、范围外、git init | `docs/requirements.md`、`docs/decisions.md` 初稿 |
| 2 | 架构、数据库、分层约定 | `docs/architecture.md`、`docs/database.md`、`docs/layers.md` |
| 3 | Electron 骨架、ESLint、Vitest、Playwright 冒烟、SQLite 初始化（建表 + 初版 seed） | 可启动空应用、lint/test 命令、`database/schema.sql`、`database/seed.sql`、`src/infrastructure/db.ts` |
| 4 | domain 推荐 / 抽取 / 卡路里 / 临期纯函数 + 单测 | `src/domain/` + Vitest 单测 |
| 5 | repository、事务与演示数据校验（schema/seed 已在课时 3 初版落地，本课时按业务补全；顺带把 `main/index.ts` 的 `readSkin()` 直接 SQL 替换为 settings repository + 用例） | `src/infrastructure/` repositories、repository/事务测试 |
| 6 | 正餐盲盒 IPC + UI：场景、推荐、理由、卡路里、做法、缺料 | 首页可用 |
| 7 | 确认做菜、扣库存、补货、日志、撤销；餐后彩蛋 | 完整正餐闭环 |
| 8 | 水果盲盒、损耗、库存页、偏爱、皮肤、操作记录；Dogfood | `docs/dogfood.md` + 补充测试 |
| 9 | 补 E2E、Review、修回归、导出 SQL、README、打包、空目录试跑 | `docs/review.md`、`README.md`、交付包 |
| 10 | 机动、问答素材整理、最终检查 | 问答文档素材、交付检查清单 |

## 状态

- [x] 课时 0：与需求方确认范围与遗漏
- [x] 课时 1：需求与决策初稿
- [x] 课时 2：架构与数据库文档
- [x] 课时 3：项目骨架与工具链
- [ ] 课时 4：domain 纯逻辑
- [ ] 课时 5：数据层 repository 与事务
- [ ] 课时 6：正餐盲盒界面
- [ ] 课时 7：消耗、撤销与餐后彩蛋
- [ ] 课时 8：其余功能与 Dogfood
- [ ] 课时 9：测试、Review、交付
- [ ] 课时 10：收尾与问答素材

## 测试覆盖落点（对照 `docs/requirements.md` 第 7 节）

| 覆盖项 | 落点课时 | 测试层 |
|---|---|---|
| 库存满足可推荐 / 缺料不进候选进缺料列表、卡路里合计、临期加分与理由、偏爱加分与取消、7 天去重 / 撤销恢复 / 3 天降级 / repeatFallback、同 seed 稳定 / 换一批不重复、过期排除 | 课时 4 | domain 单测 |
| 确认做菜扣库存 / 低库存进补货 / 写 meal 日志、撤销恢复库存与补货清单、过期返回 `EXPIRED_ITEM` 不扣库存、损耗扣库存写 waste 日志、损耗不影响 7 天去重、当天到期允许消耗 | 课时 5 | infrastructure / application 测试（临时 SQLite 事务） |
| 水果盲盒偏好 / 临期 / 换一批 / 确认扣库存、水果盲盒不受损耗影响、零食彩蛋不受 7 天限制与撤销一致 | 课时 6～8（随功能实现） | application / infrastructure 测试 + E2E |
| E2E 演示路径（启动→正餐→彩蛋→水果→损耗→撤销→记录→皮肤→重启皮肤仍生效） | 课时 9 | Playwright Electron |

> 环境备注：开发与运行已统一到 WSL（Ubuntu + WSLg）。依赖装在 Linux 文件系统 `~/mealbox-env/node_modules`，项目内的 `node_modules` 为指向它的符号链接（避免 `/mnt/d` 跨文件系统 I/O 极慢，也绕开 WSL 与 Windows 二进制不兼容）；`npm ci` 使用 `--ignore-scripts`，better-sqlite3 直接走预编译 `linux-x64.node`，Electron Linux 二进制手动下载解压；Electron 运行所需 `libnss3`/`libnspr4`/`libasound` 解压在 `~/.local/electron-libs`，通过 `~/.bashrc` 的 `LD_LIBRARY_PATH` 注入（无需 sudo）。WSL 下 `npm run lint`、`npm run typecheck`、`npm test`、`npm run test:e2e` 均已通过。
