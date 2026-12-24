# 开饭盲盒（MealBox）业务规则

> 版本：v0.1（第二课时）
> 本文档与 `docs/requirements.md` 第 4 节对应，作为 domain / application 实现的规则依据与测试验收基准。

## 1. 通用规则

### 1.1 时钟

- 所有“现在”由注入时钟提供（`Clock` 接口），测试可固定时间。
- 过期 / 临期 / 7 天去重 / 3 天降级均基于该时钟计算。

### 1.2 随机

- `settings.fixed_seed` 有值就用它；否则每次抽取生成并记录 seed。
- 空值语义：`fixed_seed` **trim 后非空**才算“有值”；空字符串 `''`、`NULL`、键缺失三种情况等价，均表示“未设置”（实现时统一按 trim 后判空处理，不区分表示形式）。
- 同 seed + 同输入 + 同排序 = 同结果。
- seed 随推荐结果返回，并写入 `operation_logs.payload_json`。

### 1.3 错误码

- 错误码集中放 `src/shared/errors.ts`，UI 展示友好文案。
- 至少包括：`EXPIRED_ITEM`、`NO_UNDOABLE`、`INSUFFICIENT_STOCK`、`ITEM_NOT_FOUND`、`INVALID_CATEGORY` 等。

## 2. 正餐推荐

1. **候选过滤**：`combos.type='recipe'`，`combo_items` 全部满足 `inventory.quantity >= required_qty`，且所有 required item 未过期。
2. **7 天去重**：只在确认做菜 `confirmMeal` 时写 `operation_logs(op_type='meal')`。推荐前取最近 7 天滚动窗口（168 小时，不是自然周）内 `op_type='meal' AND undone=0` 的 `combo_id` 作为排除集。撤销该正餐后 `undone=1`，不再计入排除。
3. **降级链**：排除 7 天 → 若候选为空，放宽排除 3 天 → 若还空，不排除并返回 `repeatFallback=true`，界面提示“本周菜谱基本吃过了，这次可能重复”。理由中体现“7 天内没重复 / 最近 3 天没重复 / 本周已吃过，按库存重新推荐”。
4. **场景优先 + 打分**：
   - 场景优先：选早餐 / 午餐 / 晚餐 / 追剧 / 加班 / 待客时，先在去重降级后的候选里筛选带该场景标签的菜谱；只要有一条匹配就只在匹配菜谱里推荐；一条匹配都没有时回退全部候选（不写场景理由）；`scene='随便'` 不筛选。
   - 临期食材加分：`expire_date <= now+3天` 且库存 > 0；
   - 偏爱食材加分：每个一次；
   - 场景标签匹配加分 10 分：`scene='随便'` 不加；
   - 库存充足度归一化加分；
   - 7 天规则是过滤层，不是排序层。
5. **加权随机首选**：候选按得分降序排好后，用权重 `1 + sqrt(score)` 与 seed 哈希加权抽取首选并移到首位（高分更容易被抽到，但不保证每次都是最高分）；同 seed 同输入结果稳定，每次“今天吃什么”生成新 seed 会让首选在候选间变化；“换一批”传入已展示 `combo_id` 排除后重新抽取，全展示完提示换完了。
6. **输出**：`comboId`、`name`、`reason[]`、`calories` 合计、`stepsText`。理由必须对应实际加分 / 过滤事实，不编造。
7. **缺料菜谱**：单独查“差一点能做”列表，展示缺什么缺多少，可加入 `shopping_list(reason='missing_for_recipe')`；不参与可做推荐。
8. **卡路里**：各 `combo_items.required_qty × items.calories_per_unit` 求和，展示整数；不单独折算功能。

## 3. 过期与临期

- 当天到期允许消耗，但强提示“今天到期，尽快使用”；次日算已过期。
- 临期定义：`今天 <= expire_date <= 今天+3天`。
- 已过期物品不能用于正餐、餐后彩蛋、水果盲盒消耗，推荐 / 抽取候选直接排除；过期库存只能走损耗通道。
- 确认消耗遇到过期返回 `EXPIRED_ITEM`，不扣库存。
- 缺料列表中若有过期库存，单独提示“已过期，请损耗”，不算缺料。

## 4. 消耗

### 4.1 正餐 `confirmMeal(comboId)`

- 重新校验库存满足且未过期。
- 事务内扣减 `combo_items` 对应 `inventory.quantity`，更新 `updated_at`。
- 检查每个被扣 item 是否 `quantity < min_quantity`，是则 upsert `shopping_list(reason='low_stock', status='pending')`，建议补货量 = `min_quantity - quantity`，至少 1，向上取整。
- 写 `operation_logs(op_type='meal', combo_id, payload_json, undone=0)`。
- 返回消耗结果、新库存、补货变化。

### 4.2 水果 `confirmFruit(itemId)`

- 校验 `category='fruit'`、库存 > 0、未过期。
- 扣 1；低库存进补货；写 `op_type='fruit'`；payload 同正餐。

### 4.3 餐后彩蛋 `confirmSnack(comboId)`

- 同正餐逻辑，`op_type='snack'`，不参与 7 天正餐去重。

### 4.4 补货清单

- 同 item 已有 pending 更新建议数量，不重复插入。
- 标记完成不物理删除。

## 5. 撤销

- 只允许撤销最近一条 `undone=0` 的日志；没有返回 `NO_UNDOABLE`。
- 事务内按 payload 逆序恢复各 item 消耗前 quantity，恢复 / 删除本次新增或更新的 `shopping_list` 到旧状态，置 `operation_logs.undone=1`。
- 撤销正餐后该菜不再计入 7 天去重；零食 / 水果同理恢复库存。
- UI 只暴露“撤销最近一次”，底层允许继续撤销更早未撤销日志，但 UI 不提供任选一条撤销。

## 6. 损耗

- 入口在库存页每个物品和水果页，支持食材 / 零食 / 水果。
- 损耗数量默认 1，可部分或全部；原因可选“坏掉 / 过期 / 其他”，默认“坏掉”，备注可选。
- 校验数量不超过库存；事务扣库存，写 `operation_logs(op_type='waste', item_id, payload_json)`。
- 低库存进补货；不影响 7 天正餐去重；可撤销。
- 损耗不单独折算功能。

## 7. 水果盲盒

- 独立入口，随时可抽，不强制餐后，不强制每餐配水果。
- 候选：`items.category='fruit'` 且库存 > 0 且未过期。
- 排序：临期优先 → 偏爱加分 → 同分 seed 随机。
- 换一批排除已展示，抽完提示。
- 输出 item、理由、卡路里；确认走 `confirmFruit`。
- 水果盲盒直接抽 item，不建 combo。

## 8. 餐后彩蛋

- 正餐确认后可选弹窗 / 轻卡片，不强制。
- 候选：`combos.type IN ('snack_pack','fruit_pack')` 且库存满足且未过期。
- 排序：临期优先 → 偏爱加分 → 场景标签 → 同分 seed 随机；不受 7 天正餐去重限制。
- 可换一批、确认吃掉、关闭；关闭不扣库存。确认写 `op_type='snack'`。

## 9. 偏爱

- `favorite_items` 单机全局；库存页星标切换，即时生效。
- 推荐 / 抽取时偏好加分并在理由中显示“含你偏爱的XX / 你标记了喜欢XX”；取消后排序恢复，理由不再出现偏好。
- 不是强制，不改变库存 / 撤销 / 临期逻辑；偏好物品缺货时只显示标记，不参与推荐。

## 10. 皮肤

- 餐桌皮肤：暖阳厨房、清新餐桌、深夜食堂，三套暖色系；不做纯黑冷色深色反色。
- 设置持久化到 `settings`；理由写入 `docs/decisions.md`：避免削弱食物主题的食欲感。
