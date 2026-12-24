# 开饭盲盒（MealBox）决策记录

> 版本：v0.1（第一课时初稿）
> 记录方式：随开发过程随时补充，每条注明背景、决定、取舍。

## 1. 技术栈与架构

### 1.1 为什么选 Electron + React + TypeScript + SQLite，不用 PySide6

- 背景：项目是本地桌面应用，需要数据库、界面、自动化测试和打包。
- 决定：Electron + React + TypeScript + SQLite（主进程 better-sqlite3）+ ESLint + Vitest + Playwright Electron + electron-builder。
- 理由：
  - AI 在 Web / TS 生态生成质量高，开发效率高。
  - Playwright 支持 Electron E2E，可验证从启动到核心流程的真实路径。
  - Vitest 对 AI 生成的测试友好，速度快、配置简单。
  - 主进程独占 SQLite，安全边界清楚，渲染进程不直接访问数据库。
- 取舍：打包体积大、内存占用高于原生方案，作为已知代价接受。

### 1.2 为什么主进程独占 SQLite、IPC 按用例设计

- 背景：Electron 的渲染进程不应直接读写本地数据库。
- 决定：SQLite 只在主进程通过 better-sqlite3 访问；IPC 按“用例级 API”设计，不按表开通道；`src/shared/ipc.ts` 定义 `MealBoxApi`，preload 通过 contextBridge 暴露白名单 `window.mealbox`。
- 理由：业务边界清晰，渲染进程权限最小化，用例变更时入口集中、便于测试。
- 约定：每新增一个用例，同步更新 `shared/ipc.ts`、preload、main handler、renderer 调用。

### 1.3 为什么菜谱和零食包共用 `combos`，水果盲盒直接抽 item

- 菜谱（`recipe`）、零食包（`snack_pack`）、水果拼盘（`fruit_pack`）结构相同：都是若干物品的组合，都需要卡路里合计与确认消耗流程，因此共用 `combos` + `combo_items`，用 `type` 区分。
- 水果盲盒直接抽单个水果（item），不建 combo，避免为单个物品制造无意义的组合记录。

### 1.4 为什么 7 天去重采用滚动窗口 + 降级链

- 采用 168 小时滚动窗口而非自然周，避免周一/周日边界造成体验不一致。
- 只在 `confirmMeal` 写日志，避免“推荐了但没做”影响去重。
- 候选为空时依次放宽到 3 天、再不排除并返回 `repeatFallback=true`，保证用户永远能得到可执行的推荐，同时通过理由和界面提示告知重复情况。
- 修正（课时 5 收尾）：降级链只在**存在可做菜谱但被去重排除**时触发；库存本身无可做菜谱（全部缺料 / 过期）时直接返回空推荐、`repeatFallback=false`，由界面引导去看“差一点能做”列表，不误报“本周已吃过”。

### 1.5 为什么过期禁止消耗、损耗单独走 `waste`

- 过期食品安全优先，已过期物品不能进入正餐、餐后彩蛋、水果盲盒；只能通过损耗清理，且损耗可撤销，保证误操作可回滚。
- 当天到期允许消耗但强提示，兼顾不浪费与安全。

### 1.6 为什么皮肤做暖色系

- 三套皮肤（暖阳厨房、清新餐桌、深夜食堂）均为暖色系，避免纯黑冷色深色反色削弱食物主题的食欲感。

### 1.7 为什么不做的功能

- 不做登录 / 注册 / 权限 / 多用户：本地单机工具，无多用户场景。
- 不做实时联网菜谱：离线桌面应用，避免网络依赖和第三方 API；写入未来工作。
- 不做营养追踪、每日摄入目标、多维营养分析：超出“今天吃什么”的决策范围，避免范围膨胀。
- 不做一日三餐自动规划、讨厌食物黑名单、自动学习口味、权重滑块：保持规则透明可解释。
- 不做多批次库存：一个 item 对应一条 inventory，简化模型与撤销逻辑。

### 1.8 为什么功能折算按保守口径 6 分计

- 背景：最初框架写“保底折算合计 6”，但逐项列出核心 2 + 5 项延伸正好是 7；`docs/requirements.md` 初稿曾写成 7。
- 决定：统一按保守口径 **6 分**计：正餐盲盒完整闭环 2 + 餐后彩蛋 1 + 水果盲盒 1 + 操作记录与撤销 1 + 餐桌皮肤切换 1；临期优先作为推荐 / 库存规则的内容完整性，不单独折算。
- 理由：临期优先依附于推荐、抽取和库存展示，边界不如其他延伸功能清晰；宁可保守计 6，不虚报折算。
- 影响：`docs/requirements.md` 第 3 节与本条保持一致；后续若课程对延伸功能有明确口径，再统一调整两处文字。

### 1.9 时间格式、seed 空值与演示数据约定

- 时间格式：`expire_date` 为 date-only `YYYY-MM-DD`，按本地日期比较；其余时间戳统一 ISO 8601 UTC。最初 `seed.sql` 混用了 `datetime('now')`（空格格式）与 ISO `T` 格式，字典序会错乱，且 `date('now')` 为 UTC 会与本地时钟差一天，已统一修正。
- seed 固定种子：`fixed_seed` trim 后非空才视为有值，`''` / `NULL` / 缺失等价表示“未设置”。
- 演示数据故意预埋：黄瓜、猕猴桃已过期（用于演示过期不可推荐 / 抽取只能损耗），虾仁、草莓缺货（用于演示“差一点能做”与补货），土豆 `quantity 1 < min 2`（用于演示低库存标签）。详见 `database/seed.sql` 头部注释与 `docs/database.md` 第 4 节。
- 打包配置：`electron-builder` 的 `build.files` 加入 `.env`，保证打包版启动时 `loadEnvFile` 能读取本地演示配置；.env 随代码提交、内容仅限本地演示配置。

### 1.10 为什么把项目与开发运行环境统一到 WSL

- 背景：项目最初位于 Windows 盘的 `/mnt/d/YYT/MealBox`，依赖在 Windows 侧安装，导致 WSL 中缺少 Linux 原生绑定（rolldown、Electron），且跨文件系统 I/O 极慢（一次 ESLint 需数分钟）。
- 决定：项目整体迁移到 Linux 文件系统 `~/MealBox`，WSL 承担开发、构建、单测与 E2E（借助 WSLg 运行 Electron 窗口）；`node_modules` 直接安装在项目目录内。Electron Linux 二进制手动获取，运行所需的 `libnss3`/`libnspr4`/`libasound` 等 `*.so*` 放入 `electron/dist/`，利用 Electron 自带 RPATH `$ORIGIN` 加载，不依赖 sudo 或额外环境变量。
- 理由：Linux 原生依赖与源码路径一致，Lint 从数分钟降到数秒，单测/E2E 可在 WSL 内直接验证，且不再依赖 `/mnt/d` 符号链接技巧。
- 影响：`npm ci` 在 WSL 中使用 `--ignore-scripts`（本机无 make，better-sqlite3 走预编译），Electron 二进制与运行库需按上述方式准备；这些属于开发环境配置，不改变项目代码；交付目标平台随后在 1.11 调整为 WSL。

### 1.11 为什么交付目标平台从 Windows 改为 WSL

- 背景：开发、构建、单测与 E2E 已全部在 WSL（Ubuntu + WSLg）完成并验证，Windows 侧缺少打包与运行验证环境。
- 决定：交付目标平台改为 WSL（Ubuntu + WSLg）桌面，`electron-builder` 打包配置由 `win` 调整为 `linux`；README 写明 WSL 环境要求、Electron 运行库准备与启动步骤。
- 理由：交付环境与已验证的开发测试环境一致，避免 Windows 侧未验证的打包与原生模块风险。
- 取舍：使用者需在 WSL 桌面环境运行；WSLg 与 Electron 运行库准备方式由 README 说明（见 1.10）。

### 1.12 补货清单的跨来源合并策略（数量取 max、来源保留原值）

- 背景：需求 4.4 规定“同 item 已有 pending 更新建议数量，不重复插入”，但没定义缺料（`missing_for_recipe`）与低库存（`low_stock`）两个来源相遇时的行为。若直接覆盖数量，会出现“缺料建议补 5 个被低库存建议覆盖成 1 个”，导致采购不足且来源失真。
- 决定：`upsertPending` 遇到已有 pending 行时，建议数量取 `max(旧值, 新值)`，`reason` 保留原值不变；撤销恢复只恢复旧建议数量。
- 理由：两个来源的建议量都是各自口径下的真实需求，取 max 不会少买；来源保留首个触发原因，避免撤销语义复杂化（payload 无需记录旧 reason）。
- 取舍：可能保留一个偏大的建议量（宁多勿少），符合补货场景的用户利益。

### 1.13 水果按最小单位 1 消耗（库存不足 1 不可抽取 / 确认）

- 背景：需求 4.7 写候选“库存 > 0”，但确认吃掉固定扣 1；若库存为 0.5 会扣成负库存。
- 决定：水果盲盒候选与 `confirmFruit` 校验统一要求 `quantity >= 1`；`0 < quantity < 1` 的物品不进候选、确认返回 `INSUFFICIENT_STOCK`。
- 理由：水果按个 / 盒整单位消耗，负库存无业务意义；需求“扣 1”隐含最小可消耗单位为 1。
- 影响：演示数据与 schema 的 `CHECK (quantity >= 0)` 共同保证不会出现负库存；schema 层另加 `required_qty > 0`、`suggested_qty > 0` 约束兜底。

### 1.14 用 `PRAGMA user_version` 区分全新库与被清空的库

- 背景：原来以 `items` 表为空判断是否导入演示数据；若用户合法删光全部物品，下次启动会被误判为空库，`seed.sql` 的 `DELETE` 语句会把设置、操作记录、补货清单一并重置。
- 决定：`schema.sql` 末尾写入 `PRAGMA user_version = 1`；`initDatabase` 在执行 schema 前读取 `user_version`，仅当 `user_version=0`（全新库）且物品为空时才导入演示数据。设置页的“重新导入演示数据”（课时 8）是唯一允许破坏性重灌的入口。
- 理由：数据库元数据不受用户数据增删影响，天然区分“从未初始化”与“被清空”；后续 schema 变更沿用 user_version 做迁移。

### 1.15 为什么把 Git 提交身份从占位改为 GitHub 账号

- 背景：课时 1 起仓库本地身份为 `MealBox Developer <dev@mealbox.local>`（占位），GitHub 不会将其关联到任何账号，提交无头像、不计入个人贡献图。
- 决定：课时 5 收尾后把仓库本地身份改为 `IriszZoe <201030566+IriszZoe@users.noreply.github.com>`（GitHub noreply 邮箱，归属本人账号且不暴露真实邮箱），自课时 6 的提交起生效。
- 说明：历史提交（Initial commit 的 `Iris`、课时 1~5 的 `MealBox Developer`）为同一人不同阶段的本地配置，不重写历史；本条记录作为 Git 历史中作者名不一致的统一解释。

### 1.16 为什么在 WSLg 下改用原生 Wayland 并恢复普通窗口尺寸

- 背景：WSLg 中 Electron 默认走 XWayland，X11 只暴露 1440×810 逻辑分辨率，Windows 200% 缩放下画面被 2 倍拉伸导致整体发虚；同时窗口管理器在缩放/全屏时会留下未重绘的空白区域。
- 决定：检测到 Wayland 会话（`WAYLAND_DISPLAY`）时，若启动参数没有 `--ozone-platform=wayland`，主进程带该参数重启自身一次（并用 `WaylandWindowDecorations` 启用客户端装饰）；默认窗口恢复为 1100×700 左右的普通尺寸（按屏幕可用区域钳制），不再用 `setBounds` 强制铺满全屏。由于原生 Wayland 窗口在 WSLg 下系统标题栏只显示关闭按钮且是一条带 × 的白色横条，改用无边框窗口（`frame: false`）+ 应用内自绘标题栏，提供最小化 / 最大化（还原）/ 关闭三个按钮与拖动区域。原生 Wayland 下 Chromium 会按系统光标尺寸 × 缩放倍率加载过大的光标，启动时显式设置 `XCURSOR_SIZE=10`（可用 `MEALBOX_CURSOR_SIZE` 覆盖）得到紧凑的光标大小，并使用内置 `mealbox` 暖色光标主题。WSLg 的 Weston 在窗口失焦时若客户端只 ack 了 deactivated configure 而未提交新帧，会丢弃下一次激活配置，表现为点击其他软件再回来界面无响应；主进程在失焦/最小化/恢复/聚焦时向渲染层发送活动状态，标题栏窗口按钮同步淡入淡出一个短暂过渡以产生真实视觉变化，并在多个延迟点调用 `webContents.invalidate()` 强制提交帧，确保 deactivated 状态被提交、下一次激活能正常下发。另：通过 Electron `minimize()` 最小化后经任务栏/Alt+Tab 恢复时，WSLg 合成器不会重新激活窗口，Electron 内部仍停留在 `isMinimized()=true` 状态导致界面完全收不到点击；主进程在 `focus`/`restore`/`show` 事件里检测到仍标记为最小化时主动调用 `window.restore()`，即可恢复输入。窗口 `backgroundColor` 按当前皮肤映射为 `styles.css` 的 `--bg`，避免深色皮肤启动时先闪暖米色；`center: true` 恢复普通窗口居中（此前的留缝问题来自铺满策略，与居中无关）；重绘调度每次先清理上一轮未触发的定时器，避免连续失焦/聚焦时累积。若原生 Wayland 重启子进程未能启动，则不会退出当前进程，而是继续以默认方式启动，避免应用直接“消失”。
- 理由：Ozone 平台在进入主进程 JS 前就已确定，只在 JS 里 `appendSwitch` 会造成浏览器进程 X11 / GPU 进程 Wayland 的混合状态（窗口空白），必须在启动参数层面切到原生 Wayland，才能拿到真实的 `scaleFactor=2` 与 2880×1620 物理分辨率，文字图标清晰；普通窗口与最大化/全屏也恢复语义区分。
- 取舍：WSLg 下首次启动多一次进程重启；已带该参数的启动方式（包括 E2E）不会重复重启；非 Wayland 环境仍按原 X11 行为运行。

### 1.17 课时 9 Review 补漏与打包配置

- 背景：课时 9 对照需求走查发现 6 处实现缺口：①“差一点能做”的“加入补货清单”按钮是禁用占位（需求 4.2.7、5.1）；②设置页清空固定种子不生效（main handler 把空串当“未传”）；③顶栏撤销后当前打开的库存 / 补货 / 操作记录页不刷新（需求 5.5）；④“重新导入演示数据”后设置页皮肤按钮选中状态不同步；⑤库存新增 / 编辑表单缺“场景标签”字段（需求 5.3）；⑥水果页缺“损耗”入口（需求 5.2、4.6）。同时 `npm run package` 在无 `make` 的 WSL 环境会因 electron-builder 触发 better-sqlite3 重编译而失败。
- 决定：
  - 新增 application 用例 `addMissingToShopping` 与通道 `shopping:addMissing`（shared / preload / main / renderer 同步）：按 `comboId` 在当前库存下重新计算缺料，只取非过期缺料，事务内逐个 `upsertPending(itemId, missingQty, 'missing_for_recipe')`，复用 1.12 的合并策略，走 `IpcResult` 信封；renderer 仅在 `missing.length > 0` 时显示按钮。
  - `main` 的 `SETTINGS_UPDATE` 用 `null` 表示字段缺失不更新，空串原样传给 `updateSettings` 以清除固定种子。
  - `App` 维护 `dataVersion`，撤销成功后递增并作为 `refreshToken` 传给库存 / 补货 / 操作记录页触发重载；操作记录页加载加 `cancelled` 清理。
  - 重置演示数据后设置页同步 `setSkin('warm_sun')`。
  - 库存表单用场景 chips（追剧 / 加班 / 早餐 / 待客）编辑 `sceneTags`，不提供“随便”（评分逻辑对“随便”不加分，旧数据已有的“随便”保留）；水果结果卡复用 `WasteDialog`，损耗后重抽并排除刚损耗的物品。
  - `package.json` 的 `build` 增加 `electronDist: node_modules/electron/dist` 与 `npmRebuild: false`：使用本地已准备的 Electron 二进制离线打包，跳过 native 重编译（better-sqlite3 为 N-API 预编译，Node / Electron 通用）。
- 取舍：加入补货不写操作日志、不可撤销（需求只要求消耗 / 损耗写日志），只新增或合并 `pending` 行，可由“标记完成”流转；缺料数量以后端当前库存重算为准，避免前端数据过期。
- 理由：缺口全部来自需求与实现的落差，修复后需求 4.x / 5.x 条目与界面 / 用例一一对应；打包配置让 `npm run package` 在交付环境可离线执行，并已通过空目录试跑验证（见 `docs/review.md`）。

### 1.18 二次 Review 的窗口重启守护与 E2E 解耦

- 背景：课时 9 交付后二次 review 指出：`relaunchWithWayland` 只覆盖 spawn 失败，未覆盖子进程成功启动后立刻崩溃退出；`smoke.spec.ts` 最后一条“重新导入演示数据”存在隐式顺序耦合；`SKIN_BACKGROUNDS` 与 `styles.css` 双份维护可能漂移；水果部分损耗后会临时排除该水果直到换一批。
- 决定：`relaunchWithWayland` 改为异步等待 1.5 秒观察子进程是否提前退出（`exit` 事件），提前退出则原进程继续以默认模式启动；重置演示数据 E2E 拆到独立 `tests/e2e/reset.spec.ts`（共享 `tests/e2e/helpers.ts` 启动函数）；皮肤底色映射移入 `src/shared/constants.ts` 的 `SKIN_BACKGROUNDS`，`tests/application/settings.test.ts` 解析 `styles.css` 逐皮肤比对 `--bg`；MealPage 原有“已过期，请损耗”渲染保持不动并在 E2E 补充断言；水果损耗后重新抽取不再手动排除当前水果，是否还能抽到以库存为准。
- 理由：覆盖子进程“启动后秒退”这一最后会导致应用消失的路径；消除 E2E 对用例顺序的依赖；用单测锁住 CSS 与主进程底色一致。
- 取舍：首次原生 Wayland 启动父进程多驻留约 1.5 秒后才退出（子进程窗口已在此期间拉起，不影响界面出现）；`smoke.spec.ts` 其余用例仍共享同一演示库与初始库存约定，修改 seed 时需同步检查；`SETTINGS_UPDATE` 对非字符串字段按缺失处理、E2E 对原生 confirm 的处理方式保留。

### 1.19 第三次 Review 的库存事务、撤销一致性与信封统一

- 背景：外部 review 指出：`upsertItem` 未事务化且编辑不存在的物品会静默返回；撤销补货行不恢复 `status`（`oldStatus` 形同虚设）；`toggleFavorite` 对不存在物品抛原生 SQLite 异常；撤销会覆盖消费之后的手工库存修改；`markShoppingDone` 未走 `IpcResult` 信封；`caloriesPerUnit` / `sceneTags` 缺校验；`shopping_list` 待补货唯一性只靠代码；启动初始化失败无提示。
- 决定：
  - `upsertItem` 在 application 层用 `repos.transaction.run` 包裹 items + inventory 两表写入；repository 编辑路径 `UPDATE` 影响 0 行时抛 `ITEM_NOT_FOUND`。
  - 新增错误码 `UNDO_CONFLICT`：`undoLast` 在事务内校验每个 item 当前数量仍等于 payload 的 `afterQty`（库存编辑不写日志），不一致则拒绝撤销，避免覆盖手工修改；UI 展示友好文案“库存在这之后被修改过，无法撤销该操作”。
  - `restorePending` 增加 `status` 参数并恢复 `oldStatus`：撤销时本次更新过的补货行恢复到旧数量与旧状态（例如被“标记完成”后会回到 pending）；本次新增的行仍按“撤销=删除”处理，因此该行若在撤销前被标记完成会被删除——标记完成不写日志、不参与撤销，已知边界记录备查（1.17 边界延伸）。
  - `toggleFavorite` 校验物品存在，否则抛 `ITEM_NOT_FOUND`；`upsertItem` 校验 `caloriesPerUnit` 非负有限并把 `sceneTags` 过滤到合法场景；main 的 `parseUpsertItem` 同步同样校验。
  - `markShoppingDone` 与其它写操作一致走 `IpcResult` 信封（返回 null），renderer 按 `res.ok` 处理；设置页 `selectSkin` 补 try/catch；操作记录页未撤销日志区分“可撤销 / 不可撤销”（仅最新一条可撤销）。
  - `shopping_list` 增加 `(item_id) WHERE status='pending'` 部分唯一索引，作为代码去重之外的数据库兜底。
  - `app.whenReady` 初始化链补 `.catch`，失败时 `dialog.showErrorBox` 提示并输出错误日志。
- 取舍：撤销冲突采用“拒绝而非覆盖”策略，代价是库存被编辑后需先自行处理再撤销；库存编辑（upsertItem）仍不写操作日志，因此不参与撤销（避免撤销链复杂化）。

### 1.20 后续增强（Phase 1～5）的口径与取舍

- 背景：交付后用一轮“补完整闭环、减少误操作、库存日常维护”的走查（`plans/01-功能增强方案.md`）新增提醒、统计、i18n 与一批体验增强，折算由 6 提升至 10。
- 决定：
  - **提醒**：只做应用内顶栏徽章（只统计仍有库存的过期 / 今天到期 / 临期 / 低库存）+ 库存页筛选 chips，不发系统通知、不弹启动 Toast。
  - **库存页**：新增状态 chips、名称/场景标签搜索、排序（默认临期优先）、一键损耗全部过期（确认弹窗；事务内重算过期并写一条多物品 `waste` 日志，可撤销）。
  - **撤销摘要**：`hasUndoable` 改为 `getUndoPreview` 返回最近一条未撤销日志的摘要，按钮显示摘要 + tooltip；不加二次确认弹窗，保留需求 4.5 的“一键撤销”。
  - **补货闭环**：待补货行改为「已买到，入库（+建议量）」+「取消」；入库在事务内加库存、置 done、写 `op_type='restock'` 日志（可撤销：恢复库存并把补货行回到 pending）；取消仅删除 pending 行、不写日志、不可撤销。原「标记完成」合并进入库动作。
  - **schema v2**：`operation_logs.op_type` CHECK 增加 `restock`，`user_version` 升到 2；`initDatabase` 在旧 v1 库上重建 `operation_logs`（保留数据与自增 id）再执行 schema，并拒绝高于当前版本的库；补迁移单测。
  - **操作记录**：类型筛选、只看可撤销、展开详情（物品前后数量、场景、seed、原因、卡路里合计）；仍只允许撤销最近一条未撤销日志。
  - **正餐/水果/设置**：推荐卡展示所需食材与做后余量、换一批已看/剩余计数、缺料“已在补货清单”、会话级“今天不想吃”（不落库、不触碰 1.7 黑名单决策）；水果卡显示剩余库存与候选数；设置页显示上次抽取 seed 并支持填入 / 复制（主进程 clipboard IPC）。
  - **统计报表**：独立导航页，只读 `operation_logs`，滚动 7 / 30 天窗口、`undone=1` 不计；展示概览、Top 5 菜谱/食材、损耗与场景、每日卡路里 SVG 趋势；不替代首页正餐盲盒。
  - **暂缓**：快捷“吃掉 1 份”（需新增 consume 语义与 op_type）、导出备份 / 打开数据库目录（涉及 Electron dialog/shell 与 WSLg 验证）、多语言翻译业务内容数据。
- 理由：所有增强复用现有事务 / 撤销 / 信封 / 分层约定；新写操作走 `IpcResult` 并配单测与 E2E；统计与提醒强化“统计展示 / 自动提醒”折算项，且不突破 1.7 已排除边界。

### 1.21 中英文界面切换（i18n）的边界

- 决定：自研极简字典放在 `src/shared/i18n.ts`（不引第三方库），默认中文，`settings.lang` 持久化，顶栏语言下拉即时切换；`AppInfo` 增加 `lang` 与 `lastSeed` 供启动同步和设置页复用。
- 翻译范围：界面框架、导航、按钮、表单、提示 Toast、错误码文案（`errorText` 按 code 映射本地字典，未知 code 回退后端 message）、固定理由模板（`localizeReason`）与日志摘要固定词（`localizeLogSummary`）；场景 / 皮肤 / 分类 / 损耗原因的显示标签翻译，但存储值保持中文。
- 不翻译：菜谱名、物品名、做法步骤、备注、seed 等业务数据与用户内容；设置页关于行的命令提示保持原样。
- 取舍：共享层放字典便于 `tests/application/i18n.test.ts` 校验 zh/en key 集合一致与错误码映射齐全；组件通过模块级 `t()` 读取当前语言（App 在渲染前同步 `setCurrentLang`），避免为每个回调增加 lang 依赖；重置演示数据时同步恢复中文。

### 1.22 第四轮外部 Review 的吸收边界

- 吸收正确性修复：确认做菜后把当前菜计入排除集并把 `refreshToken` 传给正餐 / 水果页；推荐请求序号守卫与切场景作废旧请求；语言模块状态只在状态更新处同步（不在 render 期写）；库存 / 补货失败改为内联错误 + 重试；库存 chips 按当前分类计数；`WasteDialog` 重入守卫；`shared/format.ts` 统一 `formatQty`；`wrap()` 未知异常打日志、`before-quit` 关闭保护、`sanitizeExcluded` 上限 500；移除恒为空的 `missingItems`；补齐日志行 / 统计 tooltip / 英文排序残留。
- 维持 / 暂缓：读接口失败仍走 rejection（`shared/ipc.ts` 已有契约注释）；main 与组件拆分、表单数字草稿、全量 a11y、`isolate:false`、AppImage/deb、CSP 按环境收紧暂缓，记录见 `docs/review.md` 第 10 节。

### 1.23 场景优先与加权随机（改善“场景无区别 / 总是同一道菜”）

- 背景：反馈选追剧 / 加班 / 早餐 / 待客后推荐没有区别、多次点“今天吃什么”总是同一道菜。原因是场景标签原先仅 +10 分，临期 +30 / 偏爱 +20 经常压过场景分；且推荐严格取最高分第一，随机只用于同分。
- 决定：
  - 非“随便”场景优先过滤：去重降级后，只要存在带该场景标签的可做候选，就只在这些候选里推荐；一条匹配都没有时回退全部候选，不编造场景理由。
  - 首选改为得分权重（`1 + sqrt(score)`）+ seed 的确定性加权随机：高分更容易被抽到，但不保证每次都是最高分；同 seed 稳定、换 seed 可变；`换一批` 仍通过 `excludedComboIds` 去重。
  - 演示数据为 5 个通用菜谱补充场景标签（追剧 / 加班 / 待客 / 早餐），让各场景有 2 个以上可做候选；已有旧库可通过设置页“重新导入演示数据”刷新标签。
- 取舍：`recommendations` 首位不再严格等于最高分，但打分与理由仍真实对应加分事实（权重影响概率而非伪装分数）；`docs/rules.md`、`docs/requirements.md`、`tests/domain/meal.test.ts`、`tests/application/recommendMeal.test.ts` 同步更新。

### 1.24 新增午餐 / 晚餐场景与本轮不重复抽取

- 背景：用户反馈缺少午餐 / 晚餐场景，且连续点“今天吃什么”仍容易重复同一道菜。原因是前端每次“今天吃什么”都把已看列表清空，后端只做加权随机而不记得本轮已展示过的菜，概率上高分菜容易连续抽中。
- 决定：
  - `SCENES` 增加 `午餐`、`晚餐`（成 `早餐 / 午餐 / 晚餐 / 追剧 / 加班 / 待客 / 随便`），i18n 场景标签同步；演示菜谱补充对应标签（午餐偏快捷 / 轻食、晚餐偏正餐 / 热菜），旧库可在设置页“重新导入演示数据”刷新。
  - 正餐页维护本轮已展示集合 `shownIds`（包含当前卡片）：`fetchRecommend` 展示新菜时加入集合；`今天吃什么` / `换一批` / `确认做菜` 后都把已看集合作为 `excludedComboIds` 传给后端，不再清空历史；当上一轮只剩当前最后一道（`remainingCount <= 1` 或 `refreshExhausted`）时，再点自动清空集合重新开始新一轮。
  - “今天不想吃”仍做会话级永久排除；撤销后刷新推荐仍走同一套排除逻辑。
- 理由：本轮内不重复能明显减少“点几下都一样”的体感；一轮看完自动重置避免卡在“候选都展示完了”；固定 seed 仍可在同一轮内稳定复现。

## 2. AI 生成与人工审查

> 开发过程中持续记录：AI 生成了什么、我如何审查、运行并修改。

- 生成方式：各课时由 AI 按 `docs/requirements.md`、`docs/rules.md`、`docs/layers.md` 生成 domain / application / infrastructure / main / preload / renderer 代码与对应 Vitest / Playwright 测试；提交前人工审阅决定取舍。
- 审查方式：逐课时对照需求与规则核对边界（7 天去重只在 `confirmMeal` 写日志、过期只能损耗、补货合并取 max、固定种子空值语义、事务与撤销 payload 等）；每课时结束做 AI / 人工 review，将问题整理为 `fix:` / `refactor:` 提交（如 `83f5174`、`1ad4962`、`95b330b`、`f3c7582`、`a917ccc`）。
- 课时 9 两轮审查：
  - 外部 AI review 提出 7 条窗口建议：人工核验后吸收启动底色跟随皮肤、`center: true`、Wayland 重启失败降级、重绘定时器清理、`.vscode/` 忽略、决策文档补充与标题栏 E2E；对“WSLg 下 `maximize()` 可能无效”做了实测，确认原生 Wayland 下生效（bounds 实测记录见 `docs/review.md`），未加 `setBounds` 兜底；dev 模式重启与边缘拖拽 resize 列为已知限制 / 人工确认项。
  - 自查发现 6 处需求缺口（加入补货占位、清空固定种子、撤销后当前页刷新、重置后皮肤状态、库存场景标签、水果页损耗入口），全部修复并补测试，详见 `docs/review.md` 与 1.17。
- 审查结果：`npm run lint`、`npm run typecheck`、`npm test`（157 条）、`npm run test:e2e`（20 条）全部通过；SQL 空库还原、schema v1→v2 迁移测试、打包版启动探测与空目录试跑均通过（`docs/review.md` 第 4、7、8、9 节）。

## 3. Dogfood 发现的问题与改进

> 自己试用后记录不顺手的地方及修改。

- 课时 8 走查记录见 `docs/dogfood.md`：彩蛋“换一批”逐条累积排除、确认做菜 / 确认吃掉防抖、顶栏撤销按钮接入 `hasUndoable` 实现禁用态。
- 课时 9 代码 review 与 E2E 走查补充：
  - “差一点能做”的“加入补货清单”此前只是禁用占位，补成可用功能并在补货页可标记完成。
  - 设置页清空固定种子后实际仍沿用旧种子，已修正并补 E2E 验证重新读取设置后的值。
  - 停留在操作记录 / 库存 / 补货页时点顶栏撤销，页面数据不刷新，现通过 `dataVersion` 联动刷新。
  - “重新导入演示数据”后设置页皮肤选中状态不同步，已修正。
  - 库存表单缺场景标签、水果结果卡缺损耗入口，按需求补齐。
  - WSLg 窗口体验问题（XWayland 发虚、失焦后无响应、最小化恢复无输入、系统标题栏异常、光标过大）在 `d3d71be` 与 `42e28ef` 中修复，决策见 1.16。

## 4. 未来工作

- 实时联网菜谱（在线菜谱搜索与导入）
- 本地菜谱 JSON 导入（列为机动，不虚报功能折算）
- 多批次库存与保质期管理
- 多用户与云同步
