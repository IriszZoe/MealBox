# 开饭盲盒（MealBox）数据库设计

> 版本：v0.1（第二课时）
> 数据库：SQLite（better-sqlite3，主进程独占访问），连接时开启 `PRAGMA foreign_keys = ON`。
> 迁移：`PRAGMA user_version = 2`；v1 → v2 在 `src/infrastructure/db.ts` 的 `migrateFromV1` 中重建 `operation_logs` 表以允许 `op_type='restock'`（保留原数据与自增 id），见决策 1.20。

## 1. 设计原则

- 单文件 SQLite，本地存储，无服务器。
- 共 8 张表，命名使用 snake_case，主键为 `INTEGER PRIMARY KEY AUTOINCREMENT`（复合主键除外）。
- 所有时间由注入时钟生成，便于测试固定时间。格式约定：`expire_date` 为 date-only 的 `YYYY-MM-DD`（按本地日期比较）；其余时间戳统一 ISO 8601 UTC（`2026-01-01T00:00:00.000Z` 或 `strftime('%Y-%m-%dT%H:%M:%SZ','now')`），保证字典序与时间序一致。
- seed 中的相对过期日用 `date('now','localtime', ...)` 生成，与应用本地时钟的“今天”对齐，避免 `date('now')`（UTC）在凌晨差一天。
- 一个 `items` 对应一条 `inventory`（单批次库存，不做多批次）。
- 菜谱、零食包、水果拼盘共用 `combos` + `combo_items`，用 `combos.type` 区分。
- 所有消耗 / 损耗写入 `operation_logs`，不物理删除日志，撤销只标记 `undone = 1`。
- `shopping_list` 标记完成不物理删除；同一 item 已有 pending 时更新建议数量，不重复插入。

## 2. 表结构

### 2.1 items（物品基础表）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | INTEGER | PK AUTOINCREMENT | 物品 ID |
| name | TEXT | NOT NULL | 物品名称 |
| category | TEXT | NOT NULL | `ingredient` / `snack` / `fruit` |
| unit | TEXT |  | 单位（个、克、份等） |
| icon | TEXT |  | emoji 图标 |
| calories_per_unit | REAL |  | 每单位卡路里 |
| scene_tags | TEXT |  | JSON 数组，场景标签 |
| created_at | TEXT | NOT NULL | 创建时间 |

检查约束：`category IN ('ingredient','snack','fruit')`。

### 2.2 inventory（库存表）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | INTEGER | PK AUTOINCREMENT | 库存记录 ID |
| item_id | INTEGER | UNIQUE NOT NULL → items.id | 一个物品对应一条库存 |
| quantity | REAL | NOT NULL DEFAULT 0 | 当前数量 |
| expire_date | TEXT | 可空 | ISO 日期（YYYY-MM-DD），可空 |
| min_quantity | REAL | NOT NULL DEFAULT 0 | 最低库存阈值 |
| updated_at | TEXT | NOT NULL | 更新时间 |

### 2.3 combos（组合表：菜谱 / 零食包 / 水果拼盘）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | INTEGER | PK AUTOINCREMENT | 组合 ID |
| name | TEXT | NOT NULL | 名称 |
| type | TEXT | NOT NULL | `recipe` / `snack_pack` / `fruit_pack` |
| description | TEXT |  | 描述 |
| scene_tags | TEXT |  | JSON 数组，场景标签 |
| steps_text | TEXT |  | 文字做法（3～5 步，可 JSON 数组或换行分隔） |
| created_at | TEXT | NOT NULL | 创建时间 |

检查约束：`type IN ('recipe','snack_pack','fruit_pack')`。
卡路里不单独存储，由 `combo_items × items.calories_per_unit` 动态合计（展示取整数）。

### 2.4 combo_items（组合明细表）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| combo_id | INTEGER | → combos.id，复合主键 | 组合 ID |
| item_id | INTEGER | → items.id，复合主键 | 物品 ID |
| required_qty | REAL | NOT NULL | 所需数量 |

主键：`(combo_id, item_id)`。

### 2.5 shopping_list（补货清单表）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | INTEGER | PK AUTOINCREMENT | 补货记录 ID |
| item_id | INTEGER | NOT NULL → items.id | 物品 ID |
| suggested_qty | REAL | NOT NULL | 建议补货数量 |
| status | TEXT | NOT NULL DEFAULT 'pending' | `pending` / `done` |
| reason | TEXT | NOT NULL | `missing_for_recipe` / `low_stock` |
| created_at | TEXT | NOT NULL | 创建时间 |
| updated_at | TEXT | NOT NULL | 更新时间 |

约束：`status IN ('pending','done')`，`reason IN ('missing_for_recipe','low_stock')`。
同一 item 已有 pending 时更新建议数量，不重复插入；“已买到，入库”在事务中加库存并置 done（写 restock 日志，可撤销）；“取消”删除 pending 行（不写日志）；已完成不物理删除。

### 2.6 operation_logs（操作日志表）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | INTEGER | PK AUTOINCREMENT | 日志 ID |
| op_type | TEXT | NOT NULL | `meal` / `snack` / `fruit` / `waste` / `restock` |
| combo_id | INTEGER | 可空 → combos.id | 正餐 / 零食组合 ID |
| item_id | INTEGER | 可空 → items.id | 水果 / 损耗 / 补货入库物品 ID（批量损耗为 NULL） |
| payload_json | TEXT | NOT NULL | 撤销 payload（JSON） |
| created_at | TEXT | NOT NULL | 创建时间 |
| undone | INTEGER | NOT NULL DEFAULT 0 | 0 未撤销，1 已撤销 |

约束：`op_type IN ('meal','snack','fruit','waste','restock')`，`undone IN (0,1)`。
`restock` 为补货入库日志（`item_id` 为入库物品）；批量损耗过期时 `waste` 日志 `item_id = NULL`、payload `items` 含多个物品。
不物理删除日志，只标记 undone。

`payload_json` 记录：
- 消耗 / 损耗前各 item 的 quantity；
- 本次数量；
- 本次新增 / 更新的 `shopping_list` 记录 id、旧状态 / 旧数量 / 旧建议量；
- 随机种子（`seed`）、场景 / 原因等可追溯信息；
- 备注（损耗备注）。

### 2.7 settings（设置表）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| key | TEXT | PK | 设置键 |
| value | TEXT |  | 设置值 |

至少支持键：`skin`（暖阳厨房 / 清新餐桌 / 深夜食堂）、`fixed_seed`（固定随机种子，可空）、`last_scene`（上次场景）、`lang`（界面语言 `zh` / `en`，缺省 `zh`）。

### 2.8 favorite_items（偏爱表）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| item_id | INTEGER | PK → items.id | 物品 ID |
| weight | INTEGER | NOT NULL DEFAULT 1 | 权重（当前固定 1） |
| created_at | TEXT | NOT NULL | 标记时间 |

单机全局偏好，不做多用户；标记 / 取消即时生效；偏好只影响排序 / 抽取权重和推荐理由，不改变消耗、撤销、临期逻辑；偏好物品缺货时只显示标记，不参与推荐。

## 3. 索引

| 索引 | 所在表 | 用途 |
|---|---|---|
| idx_inventory_expire | inventory(expire_date) | 临期 / 过期查询 |
| idx_combos_type | combos(type) | 按类型筛选菜谱 / 零食包 |
| idx_operation_logs_created | operation_logs(created_at) | 取最近一条日志 / 7 天去重 |
| idx_shopping_list_status | shopping_list(status) | 补货清单待补货查询 |
| ux_shopping_list_pending_item | shopping_list(item_id) WHERE status='pending'（部分唯一） | 同一物品最多一条待补货记录，代码去重之外的数据库兜底 |

主键、唯一约束与关键外键自动建索引。

## 4. 演示数据规模

- 食材：15～20 个
- 水果：5～8 个
- 零食：8～12 个
- 菜谱：10～12 个，每个 3～5 步文字做法 + 可计算的卡路里
- 零食包 / 水果拼盘：5～8 个
- 演示库存能触发临期和补货
- 预设 2～3 个偏爱食物

`database/seed.sql` 头部注释记录了预埋的演示场景：

- 临期：鸡胸肉、番茄、青菜、豆腐、酸奶、牛奶、蓝莓等（今天 ～ 今天 + 3 天）
- 已过期：黄瓜（id 15）、猕猴桃（id 34）——用于演示过期食材不可推荐、过期水果不被抽取，只能走损耗
- 缺货 / 缺料：虾仁（id 10）、草莓（id 32）库存为 0——用于演示“差一点能做”与补货
- 低库存：土豆（id 5，`quantity 1 < min 2`）——用于演示库存页“低库存”标签
- 不设登录演示账号

## 5. 导出与还原

- `database/schema.sql`：建表语句 + 索引 + `PRAGMA foreign_keys = ON`。
- `database/seed.sql`：演示数据（INSERT 语句）。
- 空数据库还原方式：使用项目脚本或 `sqlite3` 依次执行 `schema.sql`、`seed.sql`（README 详述）；应用启动时也可以自动建表并在空库时导入演示数据。
- DBeaver 的 MySQL 转储提示仅为课程示例，本项目为 SQLite，不依赖该工具。
