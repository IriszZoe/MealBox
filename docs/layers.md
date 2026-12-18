# 开饭盲盒（MealBox）分层约定

> 版本：v0.1（第二课时）
> 本文件约定各层管什么、不管什么，以及依赖方向。代码按本约定分层，ESLint 规则辅助检查越界引用。

## 1. 依赖方向

```
renderer → preload → main → application → domain
infrastructure 实现 application 的 repository 接口，由 main 注入
shared 可被各层引用（仅类型、常量、错误码、IPC 契约）
```

禁止反向依赖：
- `domain` 不得 import Electron、better-sqlite3、React、Node 文件系统或其他层。
- `application` 不得 import Electron、better-sqlite3、React，也不得直接拼 SQL。
- `renderer` 不得 import `main` / `application` / `infrastructure` / `domain` / better-sqlite3。
- `preload` 不得包含业务逻辑。

## 2. 各层职责

### 2.1 shared（`src/shared/`）

- 放共享类型、常量、错误码、IPC 接口定义（`ipc.ts`、`errors.ts`、`types.ts`、`constants.ts`）。
- 不写业务逻辑，不访问数据库。
- `MealBoxApi` 在此定义，preload 与 renderer 共享类型。

### 2.2 domain（`src/domain/`）

- 纯 TypeScript，无 I/O、无副作用（随机由传入 seed 决定，时间由注入时钟传入）。
- 放：推荐 / 抽取评分与排序、7 天去重与降级链、临期 / 过期判定、卡路里合计、消耗校验、撤销 payload 生成与解析、库存充足度计算等。
- 只通过参数接收数据，返回计算结果，不读写数据库。

### 2.3 application（`src/application/`）

- 用例编排：`recommendMeal`、`confirmMeal`、`recommendSnack`、`confirmSnack`、`pickFruit`、`confirmFruit`、`wasteItem`、`undoLast` 等。
- 定义 repository 接口（如 `InventoryRepository`、`ComboRepository`、`LogRepository`、`ShoppingRepository`、`SettingsRepository`、`FavoriteRepository`）。
- 一个用例一个文件，简单直接，不引入多余抽象。
- 不直接访问 SQLite，不依赖 Electron。

### 2.4 infrastructure（`src/infrastructure/`）

- 实现 application 定义的 repository 接口。
- 放 better-sqlite3 连接、迁移、seed、各 repository 实现。
- 事务边界在 repository / 用例协调处控制；`confirmMeal` 等写操作必须事务化。
- 把 SQLite 错误转换为 `shared/errors.ts` 中定义的错误码。

### 2.5 main（`src/main/`）

- Electron 主进程入口、窗口创建、应用生命周期。
- IPC handler 只做转发：解析参数 → 调用 application 用例 → 返回结果或错误；不写业务逻辑。
- 注入基础设施依赖（数据库、时钟、repository）。
- 不自己拼 SQL。

### 2.6 preload（`src/preload/`）

- 通过 `contextBridge.exposeInMainWorld('mealbox', api)` 暴露白名单 API。
- API 与 `shared/ipc.ts` 的 `MealBoxApi` 一一对应，只做 `ipcRenderer.invoke` 转发。
- 不暴露 Node.js 能力。

### 2.7 renderer（`src/renderer/`）

- React 页面与组件：正餐盲盒（首页）、水果盲盒、库存管理、补货清单、操作记录、设置。
- 只调用 `window.mealbox` 暴露的 API；不直接访问 SQLite 或文件系统。
- 展示友好文案；不编造推荐理由。

## 3. 用例与 IPC 同步约定

每新增一个用例，必须同步更新：
1. `src/shared/ipc.ts` 的 `MealBoxApi` 与通道常量；
2. `src/preload/` 的暴露方法；
3. `src/main/` 的 IPC handler；
4. `src/renderer/` 的调用与界面。

## 4. 错误处理约定

- 错误码集中定义在 `src/shared/errors.ts`（例如 `EXPIRED_ITEM`、`NO_UNDOABLE`）。
- 主进程捕获应用层抛出的错误，返回结构化结果；UI 根据错误码展示友好文案。
- 过期物品确认消耗必须返回 `EXPIRED_ITEM` 且不扣库存。

## 5. 测试约定

| 层 | 测试方式 |
|---|---|
| domain | Vitest 纯函数单测，固定时钟与 seed |
| application | Vitest + 内存 / 临时 repository |
| infrastructure | Vitest + 临时 SQLite 文件测试事务与回滚 |
| renderer / E2E | Playwright Electron 冒烟与核心流程 |

## 6. ESLint 分层检查

- 使用 `no-restricted-imports` 按目录覆盖规则限制越界引用：
  - `src/domain/**` 禁止 import `electron`、`better-sqlite3`、`react`、`react-dom`、Node 内置 I/O 模块（`node:*`、`fs`、`fs/promises`、`path`、`os`、`child_process`、`net`、`http`、`https`）、其他层（`../application/*`、`../infrastructure/*`、`../main/*`、`../preload/*`、`../renderer/*` 及对应 `@application/*`、`@infrastructure/*` 等别名）。
  - `src/application/**` 禁止 import `electron`、`better-sqlite3`、`react`、`react-dom`、Node 内置 I/O 模块、`../infrastructure/*`、`../main/*`、`../preload/*`、`../renderer/*` 及对应别名。
  - `src/renderer/**` 禁止 import `electron`、`better-sqlite3`、`../main/*`、`../preload/*`、`../application/*`、`../infrastructure/*`、`../domain/*` 及 `@main/*`、`@preload/*`、`@application/*`、`@infrastructure/*`、`@domain/*` 别名。
  - `src/preload/**` 禁止 import application / infrastructure / domain / renderer（含别名）。
  - `src/main/**` 禁止 import renderer / preload（含别名）。
- 局限：`no-restricted-imports` 的通配模式只能匹配相对或别名路径的字面量，无法拦截刻意绕远的相对路径（如 `../../main`）或动态 `import()`；这类情况依靠本约定 + Review 人工抽查。
- `npm run lint` 必须通过。
