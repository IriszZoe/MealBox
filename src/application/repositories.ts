import type { ComboType, OpType } from '@shared/constants'
import type { InventoryItem, OperationLog, ShoppingItem } from '@shared/types'
import type { DomainCombo, DomainStockLine } from '@domain/types'
import type { PayloadShoppingChange } from '@domain/undoPayload'

/**
 * 事务边界：写用例（confirmMeal / undoLast 等）在 application 层编排多个
 * repository 操作时，用 TransactionRunner 包裹；infrastructure 负责落到
 * better-sqlite3 的 db.transaction（支持嵌套 savepoint）。
 */
export interface TransactionRunner {
  run<T>(work: () => T): T
}

export interface InventoryRepository {
  /** domain 推荐输入用库存行 */
  listStock(): DomainStockLine[]
  getStock(itemId: number): DomainStockLine | null
  /** 事务内扣减 / 恢复库存并刷新 updated_at */
  applyQuantities(changes: Array<{ itemId: number; quantity: number }>): void
  /** 库存管理页展示行（item + inventory + favorite 组装） */
  listInventory(): InventoryItem[]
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
  /** 指定 ISO 时刻之后 undone=0 的 meal 日志 combo_id（7 天去重排除集） */
  listMealComboIdsSince(sinceIso: string): number[]
  /** 最近一条未撤销日志（撤销最近一次的入口） */
  getLatestActive(): OperationLog | null
  markUndone(logId: number): void
}

export interface ShoppingListRepository {
  /**
   * 同 item 已有 pending 更新建议数量，不重复插入（需求 4.4）。
   * 返回撤销恢复所需旧状态；existed=false 表示本次新增（撤销时应删除该行）。
   */
  upsertPending(
    itemId: number,
    suggestedQty: number,
    reason: 'low_stock' | 'missing_for_recipe'
  ): PayloadShoppingChange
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

export interface Repositories {
  transaction: TransactionRunner
  inventory: InventoryRepository
  combos: ComboRepository
  logs: LogRepository
  shopping: ShoppingListRepository
  settings: SettingsRepository
  favorites: FavoriteRepository
}
