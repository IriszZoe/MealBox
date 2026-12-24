# 开饭盲盒（MealBox）Review 记录（课时 9）

> 审查基线：提交 `d3d71be`（原生 Wayland + 无边框自绘标题栏重构）+ 本文件同批的修复与文档提交。
> 审查范围：`src/` 全部分层、`tests/`、`database/*.sql`、`docs/`、构建与打包配置。
> 审查方式：逐层通读代码并对照 `docs/requirements.md`、`docs/rules.md`、`docs/layers.md`；运行 `npm run lint`、`npm run typecheck`、`npm test`、`npm run test:e2e`；在 WSLg 原生 Wayland 实测窗口按钮；空库执行 SQL；打包版启动探测；按 README 在空目录从零试跑。另引入一轮外部 AI review 的 7 条窗口建议，逐条核验后决定吸收或否决。

## 1. 外部 review 建议逐条结论

| # | 建议 | 结论 | 处理 / 证据 |
|---|---|---|---|
| 1 | 启动底色固定 `#fff7ec`，深色皮肤启动会闪暖米色 | 吸收 | `src/main/index.ts` 新增 `SKIN_BACKGROUND` 映射（与 `styles.css` 各皮肤 `--bg` 一致），`createWindow` 用 `readSkin()` 取底色 |
| 2 | WSLg 下 `maximize()` 可能仍被忽略，需要 `setBounds(workArea)` 兜底 | 实测后否决“需要兜底” | WSLg 原生 Wayland 实测：点击最大化后 bounds 从 `(170,55,1100×700)` 变为 `(0,0,1440×762)`、`isMaximized()=true`；点还原后回到原 bounds。未加兜底；已用 E2E“自绘标题栏”用例固化 |
| 3 | Wayland 重启用 `stdio: 'ignore'` 后立即 `app.exit(0)`，子进程启动失败会导致应用直接消失 | 吸收 | 抽出 `relaunchWithWayland()`：捕获同步异常、挂 `error` 监听、检查 `child.pid`；未启动成功则不退出当前进程，继续按默认方式启动 |
| 4 | 移除了 `center: true`，Weston 可能把窗口放到左上角 | 吸收 | 加回 `center: true`；实测初始 bounds `(170,55,1100×700)`，在 1440×810 屏幕上居中 |
| 5 | 无边框窗口边缘拖拽改大小需实测；确认按钮被 `no-drag` 覆盖 | 部分吸收 | `.window-controls` 已设置 `-webkit-app-region: no-drag` 覆盖三个按钮，E2E 实点全部可用；**边缘拖拽改大小 / 拖标题栏移动仍需人工确认**（见第 5 节） |
| 6 | `scheduleRepaint` 定时器只在 `closed` 清理会累积；`.vscode/` 未忽略 | 吸收 | 每次 `scheduleRepaint` 先 `clearRepaintTimers()`；`.gitignore` 增加 `.vscode/` |
| 7 | README 占位、决策文档记录窗口决策、窗口控制无单测 | 吸收 | README 补全运行说明 / 环境变量 / SQL 导入 / 演示入口 / 评分证据索引；`docs/decisions.md` 1.16 原已记录窗口策略，本轮补充底色 / 居中 / 定时器 / 重启降级，并新增 1.17 与第 2、3 节；E2E 增加标题栏按钮真实状态用例 |

## 2. 本轮自查发现并修复的问题

对照 `docs/requirements.md` 逐条走查页面与用例，发现 6 处真实缺口并全部修复、补测试：

| # | 问题 | 需求依据 | 修复 | 覆盖测试 |
|---|---|---|---|---|
| 1 | “差一点能做”的“加入补货清单”按钮是 `disabled` 占位（提示“下一课时实现”） | 4.2.7、5.1 缺料菜谱可加入补货清单 | 新增 `addMissingToShopping` 用例（按 comboId 用当前库存重算缺料，过期不算缺料，`upsertPending` 合并策略不变）；同步 `shared/types.ts`、`shared/ipc.ts`（`shopping:addMissing`）、preload、main handler、`MealPage` 按钮；仅存在缺料时显示按钮 | `tests/application/shopping.test.ts` 4 条；E2E“差一点能做：加入补货清单并在补货页标记完成” |
| 2 | 设置页清空固定种子点击保存后，数据库里旧种子仍在（main handler 把空串当“未传”） | 4.1 空值语义、5.6 固定随机种子可空 | `SETTINGS_UPDATE` 区分字段缺失（`null`，不更新）与空串（传给 `updateSettings` 清除）；renderer 调用不变 | E2E“设置：固定种子保存后可被清空”（切走再回设置页重新读取值） |
| 3 | 停留在库存 / 补货 / 操作记录页时点顶栏“撤销最近一次”，当前页数据不刷新 | 5.5 撤销后刷新库存、补货、记录状态 | `App.tsx` 维护 `dataVersion`，撤销成功后递增并作为 `refreshToken` 传给 `InventoryPage`、`ShoppingPage`、`LogsPage`，触发重载；`LogsPage` 加载加 `cancelled` 清理 | E2E“操作记录：在当前页使用顶栏撤销后状态即时刷新” |
| 4 | “重新导入演示数据”后 App 皮肤变回暖阳，但设置页本地皮肤按钮选中状态仍停在旧皮肤 | 5.6 重置演示数据 | 重置成功后 `setSkin('warm_sun')` 与 `onSkinChanged('warm_sun')` 同步 | E2E“设置：重新导入演示数据后恢复默认皮肤与初始库存” |
| 5 | 库存新增 / 编辑表单缺少“场景标签”字段 | 5.3 表单字段包含场景标签 | `ItemForm` 增加场景 chips（追剧 / 加班 / 早餐 / 待客；不提供“随便”作为可选项，旧数据已存在的“随便”原样保留），样式局部收敛在弹窗内 | E2E“库存管理：新增物品（含场景标签）并编辑”（含重开编辑验证标签保留） |
| 6 | 水果盲盒结果卡只有换一批 / 确认吃掉，缺“损耗”入口 | 5.2、4.6 损耗入口在库存页和水果页 | `FruitPage` 结果卡增加“损耗”按钮，读取当前库存行后复用 `WasteDialog`；损耗完成后重新抽取（是否还能抽到以库存为准） | E2E“水果盲盒：结果卡可直接损耗并撤销” |

另同步更新过时文档：`docs/architecture.md` 的 IPC 用例列表改为与 `src/shared/ipc.ts` 一致（注明 `almostReady` 随 `recommendMeal` 返回、新增 `addMissingToShopping` 与窗口控制通道）；`docs/decisions.md` 补充 1.17 并填写第 2、3 节；新增本文件与 `docs/qa.md`。

## 3. 分层与契约核对

- **依赖方向**：ESLint `no-restricted-imports` 通过；未发现 `domain` / `application` 引用 Electron、SQLite、React 或 Node I/O，`renderer` 只通过 `window.mealbox` 访问主进程，`preload` 无业务逻辑，`main` handler 只做参数校验与用例转发。
- **跨层契约**：新增 `addMissingToShopping` 按约定同步了 `shared/types.ts` → `shared/ipc.ts` → `preload/index.ts` → `main/index.ts` → `renderer/pages/MealPage.tsx` 五处；事件订阅 `onWindowMaximizedChange` / `onWindowActivityChange` 均提供 cleanup，`App.tsx` 卸载时调用。
- **错误处理**：写操作统一走 `IpcResult` 信封（`AppError` 转错误码 + 友好文案），读操作由页面 `try/catch` 兜底；`addMissingToShopping` 未知组合抛 `COMBO_NOT_FOUND`、非法 comboId 抛 `INVALID_ARGUMENT`。
- **时间与随机**：新增用例通过注入 `clock.now()` 计算过期 / 缺料；推荐与日志继续使用注入时钟与 seed。

## 4. 自动化与实测结果

| 项目 | 结果 |
|---|---|
| `npm run lint` | 通过 |
| `npm run typecheck` | 通过（node + web 两个 tsconfig） |
| `npm test` | 15 个测试文件、134 条用例全部通过（新增 `tests/application/shopping.test.ts` 4 条；皮肤底色 CSS 一致性 1 条；第三次 review 新增撤销冲突 / 补货状态恢复 / 库存校验等 5 条） |
| `npm run test:e2e` | 16 条全部通过：`tests/e2e/smoke.spec.ts` 14 条 + `tests/e2e/persistence.spec.ts` 1 条 + `tests/e2e/reset.spec.ts` 1 条（首轮交付时为 smoke 14 条，二次 review 拆出重置用例，交付走查又补顶栏皮肤切换用例，见第 7 节） |
| SQL 空库还原 | 空库执行 `database/schema.sql` + `database/seed.sql`：`items 34 / inventory 34 / combos 18 / combo_items 49 / favorite_items 3 / settings 3 / shopping_list 0 / operation_logs 0`，`user_version=1` |
| 打包 | `npm run package` 生成 `release/linux-unpacked/mealbox`（约 316 MB），无需联网下载 Electron 或 `make`（`electronDist` 指向本地 + `npmRebuild: false`） |
| 打包版启动探测 | Playwright 启动打包二进制：应用名“开饭盲盒”、版本 `0.1.0`、`skin=warm_sun`、库存 34 条（内置 `database/` 从 app.asar 读取成功），库存表格可见 |
| 空目录试跑 | 复制项目（排除 `node_modules` / `out` / `release` / `data` / `.git` / 测试产物）到 `/tmp/mealbox-trial`，按 README 执行 `npm ci --ignore-scripts`、准备 Electron 二进制与 `path.txt`、`ldd` 无缺失后，依次 `typecheck`、`lint`、`npm test`（首轮 128 条）、`npm run test:e2e`（首轮 15 条）、`npm run package` 全部通过（二次 review 后本地复跑见第 7 节） |

WSLg 原生 Wayland 窗口实测记录（自绘标题栏与 8 节 E2E 用例来源）：

- 初始：`bounds=(170,55,1100×700)`，`isMaximized=false`，按钮 aria-label“最大化”。
- 点最大化：`bounds=(0,0,1440×762)`，`isMaximized=true`，按钮切为“还原”。
- 点还原：`bounds=(170,55,1100×700)`，`isMaximized=false`，按钮回“最大化”。
- 点最小化：`isMinimized=true`、`isVisible=false`；主进程恢复后 `isMinimized=false`、`isVisible=true`。

## 5. 遗留风险与人工确认项

- **窗口边缘拖拽改大小 / 拖标题栏移动**：自动化不模拟指针拖拽窗口边缘，需在 WSLg 桌面人工拖动确认一次（按钮点击、最大化 / 还原 / 最小化已由 E2E 覆盖）。
- **`npm run dev` 下 Wayland 首次重启**：重启出的子进程脱离 `electron-vite` 管理（继承 `ELECTRON_RENDERER_URL`，界面可加载但 HMR 行为可能不同）；交互演示建议用 `npm run build && npm start` 或打包版。
- **打包目标**：当前 `linux.target` 为 `dir`，未产出 AppImage / deb；打包版仅在当前 WSLg 环境验证启动。
- **环境准备**：Electron 二进制与 `.so` 运行库依赖按 README 手工准备一次；当前离线环境访问 npm registry 正常，但访问 GitHub Releases 可能受限（本机 Electron 二进制为预置）。
- **非 WSLg 平台**：`center`、原生 Wayland 重启等仅在 Linux / WSLg 路径验证，macOS / Windows 未在本次交付范围。

## 6. 结论

需求 4.x / 5.x 的功能点、UI 交互、错误处理与文档约定已对齐；跨层契约同步完整，静态检查、153 条单元测试、20 条 E2E、SQL 还原、schema v1→v2 迁移、打包版启动与空目录试跑全部通过。除第 5 节列出的人工确认项与平台限制外，无阻塞交付的问题。

## 7. 二次 Review 跟进（交付后复查）

二次 review 提出的建议及处理：

| 建议 | 结论 | 处理 / 证据 |
|---|---|---|
| Wayland 重启子进程成功启动后立刻崩溃时父进程已退出，仍会“消失” | 吸收 | `relaunchWithWayland` 改为等待最多 1.5s 观察子进程 `exit`；提前退出则打印提示并继续当前进程启动。已实测普通启动：父进程正常退出，带 `--ozone-platform=wayland` 的子进程与渲染进程正常运行 |
| `smoke.spec.ts` 最后一条重置演示数据用例有隐式顺序耦合 | 吸收 | 拆到独立 `tests/e2e/reset.spec.ts`（自建临时库与 app 实例，先改皮肤并新增物品再重置，断言皮肤与库存还原）；`launchApp` 抽到 `tests/e2e/helpers.ts` 供 persistence / reset 共用；smoke 余 13 条仍共享演示库，修改 seed 需同步检查（已记录于 `docs/decisions.md` 1.18） |
| 皮肤底色映射与 CSS 双份维护有漂移风险 | 吸收 | `SKIN_BACKGROUNDS` 移入 `src/shared/constants.ts`，`tests/application/settings.test.ts` 解析 `styles.css` 逐皮肤比对 `--bg` |
| 需求 4.3 的“已过期，请损耗”提示是否缺失 | 核对后无需改代码 | `MealPage.tsx` 原本已渲染 `{itemName}已过期，请损耗`；本轮在 E2E“差一点能做”用例补充断言（黄瓜拌鸡丝行含过期提示且不显示加入补货按钮） |
| 水果部分损耗后被临时排除到换一批 | 吸收 | `FruitPage` 损耗后重新抽取不再手动排除当前水果，是否还能抽到以库存为准（全损耗到 0 时后端自然不进候选） |
| `SETTINGS_UPDATE` 非字符串字段静默当缺失；E2E 依赖原生 `confirm()` | 接受现状 | 调用来自受控 preload，类型宽松可接受；原生 confirm 若将来改为自定义弹窗需同步调整 E2E（记录备查） |

二次 review 后复跑结果：`npm run lint`、`npm run typecheck`、`npm test`（129 条）、`npm run test:e2e`（15 条：smoke 13 + persistence 1 + reset 1）、`npm run package` 均通过；普通启动（不带 ozone 参数）实测父进程正常退出、原生 Wayland 子进程正常运行。

交付走查补充：①顶栏“皮肤：xxx”徽章改为可点击下拉切换（与设置页共用 `skin` 状态并持久化，新增 E2E“顶栏皮肤徽章：点击即可切换皮肤并与设置页同步”）；②深夜食堂皮肤下过期行 / 过期标签 / 今天到期标签 / 错误提示条改为皮肤语义色变量，修复浅粉底配浅色文字看不清的问题（记录见 `docs/dogfood.md`）。当前单元测试 153 条，E2E 20 条（smoke 14 + persistence 1 + reset 1 + inventory 1 + stats 1 + enhancements 1 + i18n 1）。

## 8. 第三次 Review 跟进（交付后复查）

按“正确性优先、顺带一致性”的口径处理，采用与暂缓项如下：

| 建议 | 结论 | 处理 |
|---|---|---|
| `upsertItem` 缺事务、编辑不存在物品静默返回 | 吸收 | application 层 `transaction.run` 包裹；repository 编辑路径 `UPDATE` 0 行时抛 `ITEM_NOT_FOUND`（补单测） |
| 撤销不恢复补货行 `status` | 吸收 | `restorePending` 增加 `status` 参数，撤销恢复旧建议数量与旧状态；本次新增行的“标记完成后被撤销=删除”边界写入 `docs/decisions.md` 1.19（补“补货标记完成后撤销恢复 pending”单测） |
| `toggleFavorite` 对不存在物品抛原生 SQLite 异常 | 吸收 | application 校验物品存在，抛 `ITEM_NOT_FOUND`（补单测） |
| 撤销覆盖消费后的手工库存修改 | 吸收 | 新增 `UNDO_CONFLICT`：`undoLast` 事务内校验当前数量仍等于 `afterQty`，不一致拒绝撤销（补单测，需求 4.5 已同步） |
| `markShoppingDone` 信封不一致、设置页缺少 try/catch | 吸收 | `markShoppingDone` 改走 `IpcResult<null>`，renderer 按 `res.ok` 处理；`SettingsPage.selectSkin` 补 try/catch |
| `caloriesPerUnit` / `sceneTags` 校验缺口 | 吸收 | application 与 main `parseUpsertItem` 同步校验卡路里非负有限、场景标签过滤到合法集合（补单测） |
| 数据库兜底 | 部分吸收 | `shopping_list` 增加 `(item_id) WHERE status='pending'` 部分唯一索引；日志时间窗口过滤、迁移分支暂缓（见下方暂缓项） |
| 渲染层小问题 | 部分吸收 | `InventoryPage.reload` 加卸载取消标记；`ItemForm` 新增默认分类跟随当前 Tab；`WasteDialog` 数量 `step="any"` 支持小数；`LogsPage` 未撤销日志区分“可撤销 / 不可撤销” |
| 启动失败无提示 | 吸收 | `app.whenReady` 链补 `.catch`，`dialog.showErrorBox` 提示并输出错误日志 |
| 校验读在事务外（6）、渲染层请求竞态（9 其余）、E2E 每用例独立库（11）、main 拆模块与 CSP 收紧（13 其余） | 暂缓 | 单进程同步 better-sqlite3 下无并发竞态；渲染层竞态仅影响快速连点旧响应，风险低；smoke 共享演示库的耦合已在 `decisions.md` 1.18 记录且 reset 用例已拆出——均作为后续迭代项 |

第三次 review 后复跑结果：`npm run lint`、`npm run typecheck`、`npm test`（134 条）、`npm run test:e2e`（16 条）、`npm run package` 均通过。


## 9. 后续增强（Phase 1～5）实现与走查

按 `plans/01-功能增强方案.md` 分 5 个阶段落地（每阶段独立 `feat:` 提交）：

1. **Phase 1**：`getAlerts` + 顶栏提醒徽章、库存页状态 chips / 搜索 / 排序（默认临期优先）、一键损耗全部过期（确认弹窗、单条多物品 `waste` 日志可撤销）、`getUndoPreview` 撤销摘要（不加确认弹窗）。
2. **Phase 2**：`operation_logs.op_type` 增加 `restock`，schema 升至 v2 并实现 v1 旧库重建迁移（单测覆盖）；补货「已买到，入库（+建议量）」事务写库存 + 置 done + 可撤销日志，另加「取消」删除 pending。
3. **Phase 3**：统计报表页（`domain/stats.ts` + `application/stats.ts` + 只读 `stats:get`）：滚动 7 / 30 天概览、Top 5 菜谱 / 食材、损耗与场景、每日卡路里 SVG 趋势；`undone=1` 与窗口外不计。
4. **Phase 4**：操作记录类型筛选 / 只看可撤销 / 展开详情；推荐卡所需食材与做后余量、换一批已看 / 剩余计数、缺料“已在补货清单”、会话级“今天不想吃”；水果剩余库存与候选数；设置页上次 seed 填入 / 复制（clipboard IPC）。
5. **Phase 5**：`shared/i18n.ts` 字典 + `settings.lang` 持久化 + 顶栏语言下拉；全界面文案、错误码、固定理由与日志摘要模板本地化（菜谱 / 物品名等内容数据保持原文，见 `docs/decisions.md` 1.21）；重置演示数据恢复中文。

最终验证：`npm run lint`、`npm run typecheck`、`npm test`（18 个文件 153 条）、`npm run test:e2e`（7 个 spec 20 条：smoke 14 + persistence 1 + reset 1 + inventory 1 + stats 1 + enhancements 1 + i18n 1）、`npm run package` 全部通过。折算 6 → 10（核心 4：正餐闭环、统计报表；延伸 6：彩蛋、水果、撤销、皮肤、自动提醒、多语言）。暂缓项（快捷单份消耗、导出备份 / 打开数据库目录、业务内容翻译）记录在 `plans/01-功能增强方案.md` 与 `docs/decisions.md` 1.20。

## 10. 第四轮外部 Review 吸收项（未提交前记录）

两份外部 AI review 均确认现有检查通过（lint / typecheck / 153 单测 / 20 E2E）且无阻塞问题。按“正确性优先、低成本顺手修”吸收，大重构继续暂缓：

| 建议 | 结论 | 处理 |
|---|---|---|
| 确认做菜后排除集漏掉当前菜 | 吸收 | `confirm` 成功后把 `current.comboId` 计入 `shownIds` 再刷新推荐，避免 `repeatFallback` 时立刻重推同一道；同时刷新补货 pending 状态 |
| 加载中切场景产生错位推荐 / 错误场景入日志 | 吸收 | `fetchRecommend` 增加请求序号守卫（丢弃过期响应，loading 只在最新请求结束）；`selectScene` 作废进行中的请求并清理 loading |
| 顶栏撤销后正餐页 / 水果页不刷新 | 吸收 | `App` 把 `refreshToken={dataVersion}` 传给 `MealPage` / `FruitPage`，撤销后重算当前推荐 / 水果剩余库存，并刷新补货 pending |
| render 阶段修改模块级语言状态 | 吸收 | 去除 App 渲染体中的 `setCurrentLang(lang)`；改为 `applyLang`（切换语言 / 重置 / 启动读 AppInfo）同步更新语言与模块状态 |
| 读失败展示误导性空态 | 吸收 | `InventoryPage` / `ShoppingPage` 改为内联错误 + 重试按钮（不再显示空态）；`StatsPage` 切换 7/30 天时先清旧数据并显示加载态 |
| 库存 chips 计数与分类不一致 | 吸收 | chips 计数改为当前分类内统计；批量损耗仍为全局过期库存（按钮显示全局可损耗数量） |
| `WasteDialog` 双击重入 / 卸载后 setState / 浮点展示 | 吸收 | 增加 submitting ref 守卫；数量展示改用共享 `formatQty` |
| `formatQty` 五份重复实现 | 吸收 | 抽到 `src/shared/format.ts`，各页面与 `application/logs.ts` 统一引用 |
| `wrap()` 未知异常无日志 | 吸收 | 非 AppError 先 `console.error` 再抛 |
| `before-quit` 中 `db.close()` 无保护 | 吸收 | try/catch 记录错误后仍置空 db |
| `sanitizeExcluded` 无长度上限 | 吸收 | 截断到 500 |
| `MealRecommendation.missingItems` 恒为空 | 吸收 | 从领域接口 / 映射与测试中移除 |
| i18n 小残留（日志全角冒号、统计 tooltip kcal 硬编码、英文排序 locale） | 吸收 | 增加 `logs.itemLine` / `stats.chartPoint` 字典键；名称排序按当前语言 locale |
| 读接口错误契约不一致 | 维持现状 | `shared/ipc.ts` 契约注释已明确“写操作走 IpcResult 信封，读操作失败走 rejection 由 renderer try/catch 兜底”，不扩大改动 |
| main 拆模块 / 组件拆分 / 表单数字草稿 / 全量 a11y / `isolate: false` / 打包 AppImage / CSP 收紧 | 暂缓 | 属重构或打包增强，当前课程交付不阻塞，记录备查 |
