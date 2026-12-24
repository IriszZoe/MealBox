# 开饭盲盒（MealBox）架构选型

> 版本：v0.1（第二课时）
> 相关文档：`docs/decisions.md`、`docs/layers.md`、`docs/database.md`

## 1. 技术栈

| 层 | 技术 | 用途 |
|---|---|---|
| 桌面容器 | Electron | 本地桌面应用窗口、主进程、IPC |
| 界面 | React + TypeScript | 渲染进程页面与组件 |
| 构建 | Vite（electron-vite 或等价脚本） | 渲染进程与主进程打包、开发热更新 |
| 数据库 | SQLite + better-sqlite3 | 本地单文件数据库，主进程独占访问 |
| 静态检查 | ESLint + TypeScript 规则 | 检查代码约定与类型问题 |
| 单元测试 | Vitest | domain 纯函数与 infrastructure 仓库测试 |
| E2E 测试 | Playwright（Electron 模式） | 启动应用并验证核心流程 |
| 打包 | electron-builder | 生成可分发的桌面应用包 |

## 2. 为什么选这套架构

1. **AI 生成质量高**：Web / TypeScript 生态素材丰富，AI 生成 React、TS、SQL 代码的准确率高。
2. **测试工具链成熟**：Vitest 对 AI 生成的测试友好；Playwright 原生支持 Electron 自动化，可以验证从启动到核心流程的真实路径。
3. **安全边界清晰**：SQLite 只在主进程通过 better-sqlite3 访问，渲染进程通过 preload 暴露的白名单 API 调用 IPC，不直接接触文件系统和数据库。
4. **本地桌面形态**：离线可用、无需服务器、无需登录，符合“本地餐桌决策工具”的定位。
5. **可交付**：electron-builder 可以打包为 Linux 可执行程序（WSL 桌面），配合 README 的环境说明即可运行。

## 3. 进程模型与分层

```mermaid
flowchart TD
    R[renderer 渲染进程<br/>React 页面/组件] -->|window.mealbox 白名单 API| P[preload 预加载脚本]
    P -->|contextBridge + ipcRenderer.invoke| M[main 主进程<br/>IPC handler 转发]
    M --> A[application 应用层<br/>用例编排 + repository 接口]
    A --> D[domain 领域层<br/>纯 TS 规则]
    I[infrastructure 基础设施层<br/>better-sqlite3 / 迁移 / seed / repositories] -->|实现接口| A
    M -->|注入| I
    S[shared 共享层<br/>类型 / 常量 / 错误码 / IPC 契约] -.-> R
    S -.-> M
    S -.-> P
```

- **依赖方向**：`renderer → preload → main → application → domain`；`infrastructure` 实现 `application` 定义的 repository 接口，由 `main` 注入。
- **domain**：纯 TypeScript，不 import Electron、SQLite、React、Node 文件系统。
- **application**：用例编排（recommendMeal、confirmMeal、recommendSnack、confirmSnack、pickFruit、confirmFruit、wasteItem、undoLast 等），定义 repository 接口。
- **infrastructure**：better-sqlite3 实现、迁移、seed、repositories。
- **main**：Electron 主进程，IPC handler 只做转发与参数校验，不写业务逻辑。
- **preload**：`contextBridge` 暴露 `window.mealbox`，只暴露白名单 API。
- **renderer**：React 页面/组件，只调 preload API。
- **shared**：类型、常量、错误码、IPC 接口定义。

## 4. IPC 设计

- 按“用例级 API”设计，不按数据表开通道。
- `src/shared/ipc.ts` 定义 `MealBoxApi` 与通道常量；`preload` 暴露 `window.mealbox`。
- 当前实际暴露的用例级通道（与 `src/shared/ipc.ts` 的 `IPC` / `MealBoxApi` 一致）：

```
getAppInfo, getInventory, upsertItem, toggleFavorite,
recommendMeal（响应内含 almostReady 缺料列表）, confirmMeal,
recommendSnack, confirmSnack,
pickFruit, confirmFruit,
wasteItem,
getShoppingList, markShoppingDone, addMissingToShopping,
getOperationLogs, hasUndoable, undoLast,
getSettings, updateSettings, resetDemoData,
minimizeWindow, toggleMaximizeWindow, closeWindow, isWindowMaximized
```

- main → renderer 的推送事件：`window:maximizedChanged`、`window:activityChanged`，preload 以 `onWindowMaximizedChange` / `onWindowActivityChange` 订阅并返回 cleanup。

- 每新增一个用例，同步更新 `shared/ipc.ts`、preload、main handler、renderer 调用，不最后补。

## 5. 数据流示例：正餐盲盒

1. 渲染进程读取场景并点击“今天吃什么” → `window.mealbox.recommendMeal({ scene, excludeComboIds })`。
2. 主进程 IPC handler 转发到 `application.recommendMeal`。
3. 应用层从 repository 取库存、菜谱、偏爱、最近日志，调用 `domain` 的候选过滤、7 天去重、降级链、打分排序、seed 打乱。
4. 返回推荐结果（comboId、name、reason[]、calories、stepsText、missingItems[]、seed 等）。
5. 用户确认做菜 → `confirmMeal(comboId)`，应用层在事务内扣库存、更新补货清单、写 operation_logs，返回结果。
6. UI 刷新库存、日志并弹出餐后彩蛋卡片。

## 6. 局限与取舍

| 局限 | 说明 / 应对 |
|---|---|
| 打包体积大 | Electron 包含 Chromium 与 Node 运行时，安装包体积明显大于原生应用；接受该代价换取开发效率和测试工具链 |
| 内存占用较高 | 桌面单机工具可接受；不常驻后台 |
| 原生模块编译 | better-sqlite3 为 native 模块，需匹配 Electron ABI；优先使用预编译二进制，失败时再安装 VS C++ 生成工具 |
| 单机单用户 | 不做登录、权限、多用户和云同步；数据只在本地 SQLite 文件 |
| 离线 | 不做实时联网菜谱；未来工作记录在 `docs/decisions.md` |
| SQLite 并发弱 | 单进程独占访问，适合本地桌面应用；不面向高并发 |

## 7. 目录结构（规划）

```
MealBox/
├─ .env                      # 本地演示配置（DB_PATH 等），随代码提交
├─ .gitignore
├─ README.md
├─ package.json
├─ package-lock.json
├─ electron.vite.config.ts  # 主进程 / preload / renderer 构建配置
├─ eslint.config.mjs
├─ vitest.config.mts
├─ playwright.config.ts
├─ tsconfig.json
├─ tsconfig.node.json
├─ tsconfig.web.json
├─ database/
│  ├─ schema.sql             # 建表语句 + 索引
│  └─ seed.sql               # 演示数据
├─ docs/
│  ├─ requirements.md
│  ├─ architecture.md
│  ├─ database.md
│  ├─ layers.md
│  ├─ rules.md
│  ├─ dogfood.md
│  ├─ decisions.md
│  ├─ review.md
│  ├─ qa.md
│  └─ checklist.md
├─ plans/
│  └─ 00-roadmap.md
├─ src/
│  ├─ shared/                # 类型、常量、错误码、IPC 契约
│  ├─ domain/                # 纯 TS 规则
│  ├─ application/           # 用例编排 + repository 接口
│  ├─ infrastructure/        # better-sqlite3、迁移、seed、repositories
│  ├─ main/                  # Electron 主进程、IPC handler
│  ├─ preload/               # contextBridge 白名单 API
│  └─ renderer/              # React 页面/组件
└─ tests/
   ├─ domain/                # Vitest 单元测试
   ├─ infrastructure/        # 临时 SQLite 仓库/事务测试
   └─ e2e/                   # Playwright Electron E2E
```

## 8. 部署与交付

- 目标平台：WSL（Ubuntu + WSLg）桌面。
- 打包：electron-builder 生成 Linux 可执行程序（WSL 桌面）；压缩包内保留 `.git`、`.env`、SQL、文档与锁文件，不提交 `node_modules` 与构建产物。WSL 环境与 Electron 运行库准备方式在 README 说明（见 `docs/decisions.md` 1.10、1.11）。
- 交付材料：项目代码与 Git 历史、`database/schema.sql` 与 `database/seed.sql`、`.env`、`README.md`（含 WSL 运行说明与评分证据索引）、`docs/` 全部文档，以及第 21 章问答文档 `docs/qa.md`（交付前完成，其中的事实需能被代码、Git 历史与 docs 印证）。
- 还原：空库执行 `database/schema.sql` 与 `database/seed.sql` 即可得到演示数据；README 写清导入方式。
