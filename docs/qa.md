# 开饭盲盒（MealBox）问答文档

> 课时 10 整理。以下回答中的事实均能由代码、Git 历史、测试与 `docs/` 中的对应文档印证；运行命令见 `README.md`。

## 一、项目与范围

**Q1：一句话介绍项目？**

开饭盲盒是本地桌面餐桌决策与库存管理工具：按现有食材库存推荐可执行的正餐并给出理由；正餐确认后可选抽餐后零食 / 水果组合；水果有独立盲盒入口；所有消耗与损耗写操作日志并支持撤销回滚。定位与验收标准见 `docs/requirements.md`。

**Q2：哪些功能明确不做？为什么？**

不做登录 / 权限 / 多用户、联网菜谱、营养追踪与每日目标、支付 / 扫码 / 通知、自动三餐规划、无限撤销栈 UI、讨厌食物黑名单 / 权重滑块、多批次库存、菜谱 JSON 导入。理由与取舍见 `docs/decisions.md` 1.7：保持“本地单机、规则透明、今天吃什么”的范围。

**Q3：功能折算为什么是 10 分？**

当前口径：核心 2×2（正餐盲盒完整闭环 2、统计报表 2）+ 延伸 6×1（餐后彩蛋、水果盲盒、操作记录与撤销、餐桌皮肤、自动提醒、中英文界面切换），合计 10 分。初稿曾按保守口径 6 分计（`docs/decisions.md` 1.8）；后续增强新增统计报表、自动提醒、i18n（`plans/01-功能增强方案.md`），`docs/requirements.md` 第 3 节已同步。临期优先仍属于内容完整性，不单独折算。

## 二、运行与环境

**Q4：怎么从零把项目跑起来？**

见 `README.md`：WSL2（Ubuntu）+ WSLg 桌面，Node.js LTS + npm；`npm ci --ignore-scripts` 安装依赖，按“Electron 二进制与运行库准备”把 Electron 45.8.1 的 Linux 二进制放入 `node_modules/electron/dist/` 并补 `path.txt` 与 `libnss*`/`libasound` 等 `.so`；然后 `npm run dev` 或 `npm run build && npm start`。已验证空目录按该流程可以完成依赖安装、检查、测试与打包。

**Q5：为什么 `npm ci` 要加 `--ignore-scripts`？better-sqlite3 不需要编译吗？**

`better-sqlite3` v13 自带 N-API 预编译产物（`node_modules/better-sqlite3/prebuilds/linux-x64.node`），Node 与 Electron 通用，不需要 `node-gyp` / `make`；跳过脚本同时避免 Electron postinstall 联网下载二进制，改为手动放置（原因与命令见 `docs/decisions.md` 1.10 与 README）。

**Q6：数据库放在哪？怎么导入或还原 SQL？**

默认在 `app.getPath('userData')/mealbox.db`，可用 `.env` 的 `DB_PATH` 或环境变量 `MEALBOX_DB_PATH` / `DB_PATH` 覆盖（优先级见 `src/main/index.ts` 的 `resolveDatabasePath`）。首次启动空库会自动执行 `database/schema.sql` 与 `database/seed.sql`；手动导入方式见 README 的“数据库与 SQL 导入”（有 `sqlite3` 用命令行，否则用 Node + better-sqlite3 一行命令）。已验证空库导入得到 34 个物品、18 个组合、49 条组合明细等，见 `docs/review.md` 第 4 节。

**Q7：WSLg 下窗口为什么有这么多特殊处理？有哪些环境变量？**

WSLg 默认 XWayland 只暴露 1440×810 逻辑分辨率再被 2 倍拉伸导致发虚；原生 Wayland 下系统标题栏只显示关闭按钮且是一条带 × 的白条，光标按 24×缩放倍率过大，Weston 在失焦 / 最小化恢复时还有 configure 不提交导致无输入的问题。处理方式（详见 `docs/decisions.md` 1.16 与 `src/main/index.ts`）：检测到 `WAYLAND_DISPLAY` 且未带 `--ozone-platform=wayland` 时带参数重启自身一次；无边框窗口 + 自绘标题栏（最小化 / 最大化还原 / 关闭）；失焦 / 聚焦 / 最小化切换活动状态并多点 `invalidate()` 强制提交帧；恢复时若仍标记最小化则 `restore()`。光标使用应用内置的 `mealbox` 暖色主题（奶油白箭头 / 手型 / 文本 + 深棕描边、暖红禁止光标，`scripts/build-cursors.py` 从 Adwaita 形状重新上色生成 `build/cursors/mealbox/`），主进程通过 `XCURSOR_THEME` 与 `XCURSOR_PATH` 加载，无需系统级安装。环境变量：`MEALBOX_DISABLE_WAYLAND=1` 禁用重启、`MEALBOX_SCALE_FACTOR` 指定缩放倍率、`MEALBOX_CURSOR_SIZE`（默认 10）控制光标大小、`MEALBOX_DB_PATH` / `DB_PATH` 指定数据库。`docs/review.md` 记录了原生 Wayland 下 `maximize()` / 最小化的实测结果。

## 三、架构与数据

**Q8：为什么选 Electron + React + TypeScript + SQLite？**

AI 在 Web / TS 生态生成质量高；Playwright 原生支持 Electron E2E；Vitest 轻量；better-sqlite3 单文件本地存储；主进程独占 SQLite、preload 白名单暴露 API，安全边界清晰。取舍（体积、内存、原生模块）见 `docs/decisions.md` 1.1 与 `docs/architecture.md` 第 2、6 节。

**Q9：分层约定是什么？怎么防止越界引用？**

依赖方向：`renderer → preload → main → application → domain`，`infrastructure` 实现 `application` 的 repository 接口并由 `main` 注入，`shared` 仅放类型 / 常量 / 错误码 / IPC 契约。`docs/layers.md` 规定各层职责；`eslint.config.mjs` 用 `no-restricted-imports` 禁止 domain / application 引用 Electron、SQLite、React、Node I/O 等，禁止 renderer / preload / main 反向引用。局限（绕远相对路径、动态 import 需人工抽查）也写在 `layers.md` 第 6 节。

**Q10：新增一个用例要改哪些地方？错误怎么返回？**

按 `docs/layers.md` 第 3 节同步五处：`shared/ipc.ts`（通道 + `MealBoxApi`）、`shared/types.ts`（如需新类型）、`preload/index.ts`、`main/index.ts` 的 IPC handler、renderer 调用。写操作统一用 `wrap` 转 `IpcResult` 信封（`AppError` → 错误码 + 友好文案，见 `src/shared/errors.ts`）；读操作正常返回、异常 reject 由页面兜底。课时 9 的 `addMissingToShopping` 就是按此流程新增的。

**Q11：为什么菜谱、零食包、水果拼盘共用 `combos`，水果盲盒却直接抽 item？**

三者结构相同（若干物品 + 数量）且都需要卡路里合计与确认消耗，共用 `combos` + `combo_items` 用 `type` 区分；水果盲盒抽单个水果，建 combo 没有意义。见 `docs/decisions.md` 1.3 与 `docs/database.md` 2.3 / 2.4。

**Q12：数据库如何区分“全新库”与“用户清空的库”？**

`schema.sql` 末尾写 `PRAGMA user_version = 1`；`src/infrastructure/db.ts` 在执行 schema 前读取 `user_version`，只有 `user_version=0` 且 `items` 为空才导入 seed。避免用户合法删光物品后被误判为空库重置。见 `docs/decisions.md` 1.14 与 `tests/infrastructure/db.test.ts`。

## 四、业务规则

**Q13：正餐推荐怎么排序？7 天去重和降级链是什么？**

候选过滤：`type='recipe'` 且所有用料库存满足且未过期。7 天去重：取最近 168 小时（滚动窗口，不是自然周）内 `op_type='meal' AND undone=0` 的菜谱作为排除集，只在 `confirmMeal` 写日志。排除后为空则放宽到 3 天，仍为空则不排除并返回 `repeatFallback=true` 与界面提示。打分：临期 30/食材、偏爱 20/食材、场景 10、库存充足度最高 10，同分用 seed 打乱保证可复现。“换一批”按已展示 id 累积排除，全部展示完提示换完。实现见 `src/domain/meal.ts`、`src/application/recommendMeal.ts`，测试见 `tests/domain/meal.test.ts`、`tests/application/recommendMeal.test.ts`。

**Q14：临期、当天到期、过期分别怎么处理？**

临期：`今天 <= expire_date <= 今天 + 3 天`，推荐 / 抽取加分并写理由，库存页标“临期”；当天到期允许消耗但强提示“今天到期”；次日算已过期，候选排除，确认消耗返回 `EXPIRED_ITEM` 不扣库存，过期库存只能走损耗；“差一点能做”里过期物品单独提示“已过期，请损耗”，不算缺料，也不会被加入补货清单（`addMissingToShopping` 只取 `entry.missing`）。见 `docs/rules.md` 第 3 节、`src/domain/time.ts`、`src/domain/internal.ts`。

**Q15：确认做菜 / 水果 / 损耗与撤销如何保证一致？**

写操作在 `repos.transaction.run` 内完成：扣库存 → 低库存进补货（`upsertPending` 合并）→ 生成 payload → 写 `operation_logs`。`payload_json` 记录每种物品消耗前后数量、本次新增 / 更新的补货行（id、是否已存在、旧建议量）等。`undoLast` 只取最近一条 `undone=0` 日志，逆序恢复库存、恢复旧建议量或删除本次新增的补货行、置 `undone=1`；撤销后该正餐不再计入 7 天去重。实现见 `src/application/consume.ts`、`wasteItem.ts`、`undoLast.ts`、`src/domain/undoPayload.ts`，测试见 `tests/application/consume.test.ts`、`tests/domain/undoPayload.test.ts`。

**Q16：补货清单同一物品重复触发怎么合并？**

同 item 已有 `pending` 行时更新建议数量并保留原 `reason`，数量取 `max(旧值, 新值)`，不重复插入；撤销时只恢复旧建议数量。跨来源（缺料 / 低库存）相遇时避免互相覆盖导致采购不足。见 `docs/decisions.md` 1.12 与 `src/infrastructure/shoppingRepository.ts`。

**Q17：“差一点能做”加入补货是怎么实现的？**

`MealPage` 每个缺料菜谱行的“加入补货清单”按钮（仅 `missing.length > 0` 时显示）调用 `window.mealbox.addMissingToShopping(comboId)` → `shopping:addMissing` → `src/application/shopping.ts` 的 `addMissingToShopping`：按当前库存重新计算该菜谱缺料，在事务内逐个 `upsertPending(itemId, missingQty, 'missing_for_recipe')`，不写操作日志（需求只要求消耗 / 损耗写日志），返回本次加入的缺料列表。课时 9 之前该按钮是禁用占位，本轮补全，见 `docs/review.md` 第 2 节、`docs/decisions.md` 1.17、`tests/application/shopping.test.ts`。

**Q18：餐后彩蛋和水果盲盒有什么区别？**

彩蛋是 `combos` 里的 `snack_pack` / `fruit_pack`，正餐确认后可选触发、可关闭不扣库存，不受 7 天正餐去重限制，确认写 `op_type='snack'`；水果盲盒直接抽单个水果（`items.category='fruit'`），独立入口随时可抽，临期 → 偏爱 → seed 随机，确认写 `op_type='fruit'`，且水果页结果卡可直接损耗。见 `docs/rules.md` 第 7、8 节。

**Q19：损耗有什么规则？**

入口在库存页每行与水果盲盒结果卡；数量默认 1、可部分或全部、不可超过库存，原因可选坏掉 / 过期 / 其他（默认坏掉）、备注可选；事务扣库存、低库存进补货、写 `op_type='waste'` 日志（含原因与备注）；不影响 7 天去重；可撤销。见 `src/application/wasteItem.ts`、`src/renderer/src/components/WasteDialog.tsx`。

**Q20：偏爱机制如何影响推荐，取消后会恢复吗？**

`favorite_items` 单机全局表，库存页星标即时切换；推荐 / 抽取时每个偏爱食材加 20 分并在理由显示“含你偏爱的XX”；取消后无加分、理由不再出现；不改变消耗、撤销、临期逻辑；缺货时只显示标记不参与推荐。见 `src/domain/meal.ts`、`src/domain/pick.ts`、`docs/rules.md` 第 9 节。

**Q21：固定随机种子的空值语义是什么？课时 9 修了什么？**

`fixed_seed` trim 后非空才算有值，空串 / `NULL` / 缺失等价为未设置；有值时推荐与日志使用同一 seed，同输入同结果。课时 9 修复了一个缺陷：main 的 `SETTINGS_UPDATE` 曾把空串过滤成“未传”，导致设置页清空固定种子不生效；现在缺失（`null`）才不更新，空串会传给 `updateSettings` 清除。测试：`tests/application/settings.test.ts` 与 E2E“设置：固定种子保存后可被清空”，记录见 `docs/review.md`。

**Q22：皮肤为什么都是暖色系？启动底色怎么跟皮肤一致？**

三套皮肤（暖阳厨房、清新餐桌、深夜食堂）均暖色系，避免纯黑冷色削弱食欲感（`docs/decisions.md` 1.6）。皮肤持久化在 `settings`；main 的 `SKIN_BACKGROUNDS` 与 `styles.css` 中 `.app` 的 `--bg` 一一对应，`createWindow` 用 `readSkin()` 取启动底色，避免深色皮肤启动时先闪暖米色。顶栏“皮肤：xxx”徽章与设置页共用同一份皮肤状态，点击徽章展开下拉菜单即可切换并持久化。过期行、过期 / 今天到期标签与错误提示使用皮肤语义变量（`--danger-*` / `--today-*`），深夜食堂为暗红棕底配浅色文字，避免亮底浅字看不清。

## 五、测试、Review 与打包

**Q23：自动化测试怎么分布？各有多少条？**

- Vitest（`tests/domain`、`tests/application`、`tests/infrastructure`）：18 个文件 157 条用例，覆盖推荐 / 抽取 / 卡路里 / 临期 / 撤销 payload / 统计聚合纯函数，事务与仓储（临时 SQLite，含 schema v1→v2 迁移），推荐 / 消耗 / 彩蛋 / 水果 / 损耗 / 批量损耗过期 / 设置 / 补货入库与取消 / 统计 / 日志详情与撤销摘要 / 推荐食材余量与候选计数 / 水果剩余库存 / 上次 seed / i18n 字典与本地化（zh/en key 一致、错误码映射、理由与摘要模板）等。
- Playwright Electron E2E（`tests/e2e`）：20 条、7 个 spec。`smoke.spec.ts` 14 条覆盖启动、正餐推荐 / 换一批 / 确认 + 彩蛋 + 撤销、水果抽取 / 确认 / 损耗、库存损耗与新增编辑（场景标签）、皮肤（设置页与顶栏徽章）、标题栏按钮、固定种子、加入补货 / 已买到入库与撤销、操作记录页内撤销即时刷新；`persistence.spec.ts` 1 条验证重启持久化；`reset.spec.ts` 1 条验证重新导入演示数据；`inventory.spec.ts` 1 条覆盖提醒徽章、库存筛选搜索排序、一键损耗过期并撤销；`stats.spec.ts` 1 条覆盖统计页 7/30 天；`enhancements.spec.ts` 1 条覆盖 Phase 4 增强；`i18n.spec.ts` 1 条覆盖中英文切换与重启持久化。
- 另有 lint、typecheck、SQL 空库还原、打包版启动探测、空目录试跑（见 `docs/review.md` 第 4、7 节）。

**Q24：课时 9 的 review 发现了什么？**

两部分：外部 AI review 的 7 条窗口建议（吸收启动底色、`center`、Wayland 重启降级、定时器清理、`.vscode` 忽略、文档与 E2E；实测否决“需要 `setBounds` 兜底”的猜测）；自查 6 处需求缺口（加入补货占位、清空固定种子、撤销后当前页刷新、重置后皮肤状态、库存场景标签、水果页损耗入口），均已修复并补测试。后续二次 review 又补了 Wayland 重启子进程早期退出守护、重置演示数据用例拆为独立 spec、皮肤底色与 CSS 一致性单测、过期提示 E2E 断言，详见 `docs/review.md` 第 7 节。

**Q25：怎么打包？空目录试跑结论是什么？**

`npm run package` 用 electron-builder 打成 `release/linux-unpacked/mealbox`（Linux dir 目标）。`package.json` 的 `build` 配置了 `electronDist: node_modules/electron/dist` 与 `npmRebuild: false`，不联网下载 Electron、也不需要 `make`（better-sqlite3 为 N-API 预编译）。打包版经启动探测可正常读取内置 `database/` 并载入 34 条演示库存。空目录试跑：按 README 复制项目后 `npm ci --ignore-scripts` + 准备 Electron，依次通过 typecheck / lint / 128 条单测 / 15 条 E2E / 打包（见 `docs/review.md` 第 4 节）；二次 review 后本地复跑 129 条单测与 15 条 E2E，第三次 review 修复后为 134 条单测与 16 条 E2E（见 `docs/review.md` 第 7、8 节）；Phase 1～5 后续增强后为 157 条单测与 20 条 E2E（第 9 节）。

## 六、交付与评分

**Q26：评分证据索引在哪？**

`README.md` 的“评分证据索引”表按 10 分折算（核心 4 + 延伸 6）逐项列出对应源码、测试与 E2E 用例；功能细节见 `docs/requirements.md`、`docs/rules.md`；架构与决策见 `docs/architecture.md`、`docs/layers.md`、`docs/database.md`、`docs/decisions.md`；过程材料见 `docs/dogfood.md`、`docs/review.md` 与 Git 历史（课时 0～9 的 `feat:` / `fix:` / `refactor:` / `docs:` 提交）。

**Q27：交付前还有哪些人工确认项或已知限制？**

- 窗口边缘拖拽改大小、拖拽标题栏移动窗口需在 WSLg 桌面人工确认（自动化只覆盖标题栏按钮与窗口状态）。
- `npm run dev` 下首次 Wayland 重启子进程脱离 electron-vite 管理，HMR 行为可能不同；演示建议用构建产物或打包版。
- 打包目标为 `dir`，未产出 AppImage / deb。
- Electron 二进制与 `.so` 运行库不随仓库提交，换环境需按 README 准备一次。
- 其余已知取舍（不做登录、联网菜谱、多批次库存等）见 `docs/decisions.md` 1.7；后续增强的边界：补货「取消」不可撤销、多语言只翻译界面框架/错误码/固定模板（菜谱名、物品名、做法等业务内容保持原文）、快捷“吃掉 1 份”与导出备份 / 打开目录暂缓（`docs/decisions.md` 1.20、1.21）。

**Q28：如何完整演示一遍？**

按 README“推荐演示路径”：正餐盲盒选场景 → 今天吃什么 → 查看所需食材与做后余量 / 换一批 / 今天不想吃 / 加入补货清单 → 确认做菜 → 彩蛋（来一个 / 不用了）→ 水果盲盒抽 / 换 / 确认吃掉 / 损耗 → 库存管理分类、状态标签、筛选 chips / 搜索 / 排序、新增编辑、星标、损耗、一键损耗全部过期 → 补货清单「已买到，入库（+建议量）」或「取消」，可撤销 → 顶栏提醒徽章与撤销摘要 → 操作记录筛选 / 展开详情 → 统计页看 7/30 天汇总 → 顶栏切换皮肤与语言 → 设置页上次 seed 填入 / 复制、固定种子、重新导入演示数据 → 重启应用验证皮肤、语言与库存保留。预埋数据：过期黄瓜与猕猴桃、缺货虾仁与草莓、低库存土豆、临期鸡胸肉 / 番茄 / 青菜 / 豆腐 / 酸奶 / 牛奶 / 蓝莓、偏爱鸡蛋 / 巧克力 / 香蕉。

## 七、后续增强（Phase 1～5）

**Q29：顶栏提醒徽章和库存页筛选怎么配合？**

`getAlerts` 只读库存，统计仍有库存的已过期 / 今天到期 / 临期 / 低库存物品名，顶栏显示 🔔 数量徽章（点击进入库存页）；库存页复用同一状态提供 chips（已过期 / 今天到期 / 临期 / 低库存）筛选、名称/场景标签搜索、排序（默认临期优先）与“一键损耗全部过期（N）”。提醒只做应用内徽章，不发系统通知、不弹启动 Toast（决策 1.20）。测试：`tests/application/fruit.test.ts` 的 `getAlerts`、`wasteExpired` 用例；E2E `tests/e2e/inventory.spec.ts`。

**Q30：补货入库为什么需要 schema v2 迁移？怎么保证旧库不丢数据？**

原 `operation_logs.op_type` 的 CHECK 只允许 `meal/snack/fruit/waste`，入库若要写日志可撤销就需要新增 `restock`；SQLite 无法直接修改 CHECK，只能重建表。`database/schema.sql` 将 `user_version` 升到 2，`src/infrastructure/db.ts` 的 `migrateFromV1` 在旧库（`user_version=1`）上建新表 → 复制全部行（保留 id）→ 删旧表 → 改名 → 重建索引，再执行 schema；高于当前版本的库直接报错。测试 `tests/infrastructure/db.test.ts` 用 v1 表结构建库、init 后断言旧日志保留且可插入 `restock`。

**Q31：已买到入库和取消的语义、撤销怎么工作？**

入库 `restockShoppingItem` 在事务内校验 pending 行、库存加建议量、置 done，并写 `operand_logs(op_type='restock', item_id)`，payload 记录库存前后数量与补货行旧状态（`existed=true, oldStatus='pending', oldSuggestedQty`）；`undoLast` 复用现有逻辑：校验当前库存等于 afterQty 后恢复 beforeQty，并把补货行恢复为 pending（`restorePending`），置 `undone=1`。取消 `cancelPendingShopping` 仅删除 pending 行，不改库存、不写日志、不可撤销。若入库后再撤销更早的消耗且涉及同一物品，会因库存已被改过触发 `UNDO_CONFLICT`（1.19 的保护）。见 `src/application/shopping.ts` 与 `tests/application/shopping.test.ts`。

**Q32：统计报表的口径是什么？**

只读 `operation_logs`：窗口为滚动 7 / 30 天（`now - days*24h`），排除 `undone=1` 与窗口外；payload 解析失败跳过。概览统计正餐 / 彩蛋 / 水果 / 损耗 / 补货入库次数、总卡路里与日均卡路里（总卡路里 / 天数）；Top 5 菜谱按 meal 日志计数，消耗食材只累计 meal/snack/fruit 的 `before-after`（损耗与入库不算消耗）；损耗单列次数、总量、原因分布；场景分布来自 meal payload 的 scene；每日卡路里按本地日期分桶。统计页是独立导航页，不替代首页（`src/domain/stats.ts`、`src/application/stats.ts`、`tests/domain/stats.test.ts`、`tests/application/stats.test.ts`、E2E `stats.spec.ts`）。

**Q33：中英文切换（i18n）的范围和实现取舍？**

自研字典位于 `src/shared/i18n.ts`（`zh` / `en` 同 key 集合，`tests/application/i18n.test.ts` 校验一致性与无空值），默认中文，`settings.lang` 持久化（`AppInfo.lang` 启动同步），顶栏语言下拉即时切换。界面框架、导航、按钮、表单、Toast、错误码文案（`errorText` 按 `ErrorCodes` 映射，未知 code 回退后端 message）、后端固定理由模板（`localizeReason`）与日志摘要固定词（`localizeLogSummary`）翻译；场景/皮肤/分类/损耗原因显示标签翻译但存储值保持中文；菜谱名、物品名、做法步骤、备注、seed 等内容数据保持原文。不引第三方库，组件用 `t()` 读取当前语言；重置演示数据时恢复中文。见 `docs/decisions.md` 1.21 与 E2E `i18n.spec.ts`。

**Q34：后续增强后的自动化测试与折算是什么？**

单测 18 个文件 157 条（新增 `stats.test.ts`×2、`i18n.test.ts` 及原有用例扩充），E2E 7 个 spec 20 条（新增 `inventory.spec.ts`、`stats.spec.ts`、`enhancements.spec.ts`、`i18n.spec.ts`）；折算由 6 提升到 10：正餐闭环 2 + 统计报表 2 + 彩蛋 1 + 水果 1 + 撤销 1 + 皮肤 1 + 自动提醒 1 + 多语言 1。`npm run lint` / `npm run typecheck` / `npm test` / `npm run test:e2e` / `npm run package` 均通过。

**Q35：为什么现在切换场景推荐会不一样？多次点“今天吃什么”也不会总是同一道？**

原先场景只是 +10 分弱加分，常被临期 +30 / 偏爱 +20 压过；且只取最高分第一。现在改为：① 非“随便”场景优先过滤——去重降级后只要有带该场景标签的可做菜谱，就只在其中推荐，没有匹配才回退全部；② 候选按得分降序后，以 `1 + sqrt(score)` 为权重结合 seed 做确定性加权随机抽取首选（同 seed 可复现，新 seed 可换菜，换一批排除已展示）；③ 演示数据给通用菜谱补充了场景标签（追剧 / 加班 / 待客 / 早餐），旧库可在设置页“重新导入演示数据”刷新。见 `docs/decisions.md` 1.23、`docs/rules.md` 第 2 节、`tests/domain/meal.test.ts`、`tests/application/recommendMeal.test.ts`。

**Q36：新增的午餐 / 晚餐场景和“本轮不重复抽取”是怎么做的？**

`SCENES` 增加 `午餐`、`晚餐`（早餐 / 午餐 / 晚餐 / 追剧 / 加班 / 待客 / 随便），演示菜谱补充对应标签（午餐偏快捷轻食，晚餐偏正餐热菜）；已有旧库可在设置页「演示与复现 → 重新导入演示数据」刷新标签。正餐页维护本轮已展示集合 `shownIds`（含当前卡）：展示新菜时加入，`今天吃什么` / `换一批` / `确认做菜` 都把已看集合作为 `excludedComboIds` 传给后端，本轮内不会再重复；当剩余候选只剩当前最后一道时再点会自动清空集合并开始新一轮；“今天不想吃”继续做会话级永久排除。见 `docs/decisions.md` 1.24 与 `src/renderer/src/pages/MealPage.tsx`。
