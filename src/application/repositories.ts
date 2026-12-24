import type { ComboType, OpType } from '@shared/constants'
import type { InventoryItem, OperationLog, ShoppingItem } from '@shared/types'
import type { DomainCombo, DomainItemInfo, DomainStockLine, MealLogLine } from '@domain/types'
import type { PayloadShoppingChange } from '@domain/undoPayload'

/**
 * 注入时钟（docs/rules.md 1.1：所有“现在”由注入时钟提供）。
 * main 进程注入真实时钟，测试注入固定时钟。
 */
export interface Clock {
  now(): Date
}

/** 事务边界：写用例（confirmMeal / undoLast 等）在 application 层编排多个
 * repository 操作时，用 TransactionRunner 包裹；infrastructure 负责落到
 * better-sqlite3 的 db.transaction（支持嵌套 savepoint）。
 */
export interface TransactionRunner {
  run<T>(work: () => T): T
}

export interface ItemRepository {
  /** domain 推荐 / 抽取输入用物品信息（保留 caloriesPerUnit 的 null 语义） */
  listItems(): DomainItemInfo[]
}

export interface InventoryRepository {
  /** domain 推荐输入用库存行 */
  listStock(): DomainStockLine[]
  getStock(itemId: number): DomainStockLine | null
  /** 事务内扣减 / 恢复库存并刷新 updated_at */
  applyQuantities(changes: Array<{ itemId: number; quantity: number }>): void
  /** 库存管理页展示行（item + inventory + favorite 组装） */
  listInventory(): InventoryItem[]
  /**
   * 新增（不含 id）或编辑（含 id）物品及其库存：事务内写 items + inventory 两表。
   * 返回物品 id。
   */
  upsertItem(input: {
    id: number | null
    name: string
    category: InventoryItem['category']
    unit: string | null
    icon: string | null
    caloriesPerUnit: number | null
    sceneTags: string[]
    quantity: number
    expireDate: string | null
    minQuantity: number
  }): number
}

export interface ComboRepository {
  listByType(type: ComboType): DomainCombo[]
  getWithItems(comboId: number): DomainCombo | null
}

export interface LogRepository {
  add(entry: {
    opType: OpType
    comboId: number | null
    itemId: number | null
    payloadJson: string
    createdAt: string
  }): OperationLog
  /**
   * 全部 meal 日志（含 undone 标记）。7 天 / 3 天窗口与 undone 过滤完全由
   * domain 的 collectDedupIds 负责，repository 不做一半留一半。
   */
  listMealLogs(): MealLogLine[]
  /** 全部操作日志，按 id 倒序（操作记录页展示用） */
  listLogs(): OperationLog[]
  /** 最近一条未撤销日志（撤销最近一次的入口） */
  getLatestActive(): OperationLog | null
  markUndone(logId: number): void
}

export interface ShoppingListRepository {
  /**
   * 同 item 已有 pending 更新建议数量，不重复插入（需求 4.4）。
   * 合并策略见 docs/decisions.md 1.12：数量取 max，reason 保留原值，
   * 避免跨来源（缺料 / 低库存）互相覆盖造成建议补货量失真。
   * 返回撤销恢复所需旧状态；existed=false 表示本次新增（撤销时应删除该行）。
   */
  upsertPending(
    itemId: number,
    suggestedQty: number,
    reason: 'low_stock' | 'missing_for_recipe'
  ): PayloadShoppingChange
  /** 撤销：把本次更新过的 pending 行恢复到旧建议数量与旧状态 */
  restorePending(id: number, suggestedQty: number, status: 'pending' | 'done'): void
  /** 撤销：删除本次新增的行 */
  remove(id: number): void
  listByStatus(status: 'pending' | 'done'): ShoppingItem[]
  markDone(id: number): void
}

export interface SettingsRepository {
  get(key: string): string | null
  set(key: string, value: string): void
}

export interface FavoriteRepository {
  listFavoriteIds(): number[]
  /** 切换偏爱标记，返回切换后是否为偏爱 */
  toggleFavorite(itemId: number): boolean
}

export interface DemoDataRepository {
  /** 清空并重新导入演示数据（仅设置页“重新导入演示数据”显式触发，决策 1.14） */
  reset(): void
}

export interface Repositories {
  transaction: TransactionRunner
  items: ItemRepository
  inventory: InventoryRepository
  combos: ComboRepository
  logs: LogRepository
  shopping: ShoppingListRepository
  settings: SettingsRepository
  favorites: FavoriteRepository
  demo: DemoDataRepository
}
