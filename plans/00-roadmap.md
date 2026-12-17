# MealBox 开发路线图（10 课时）

> 每个课时至少一个 Git commit；文档与测试跟功能同步推进。

| 课时 | 目标 | 产出 |
|---|---|---|
| 1 | 需求、验收标准、范围外、git init | `docs/requirements.md`、`docs/decisions.md` 初稿 |
| 2 | 架构、数据库、分层约定 | `docs/architecture.md`、`docs/database.md`、`docs/layers.md` |
| 3 | Electron 骨架、ESLint、Vitest、Playwright 冒烟、SQLite 初始化（建表 + 初版 seed） | 可启动空应用、lint/test 命令、`database/schema.sql`、`database/seed.sql`、`src/infrastructure/db.ts` |
| 4 | domain 推荐 / 抽取 / 卡路里 / 临期纯函数 + 单测 | `src/domain/` + Vitest 单测 |
| 5 | repository、事务与演示数据校验（schema/seed 已在课时 3 初版落地，本课时按业务补全） | `src/infrastructure/` repositories、repository/事务测试 |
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
