import type { OpType } from '@shared/constants'
import { AppError, ErrorCodes } from '@shared/errors'

/** 消耗 / 损耗的单个物品数量变化（撤销时按 beforeQty 恢复） */
export interface PayloadItemDelta {
  itemId: number
  beforeQty: number
  afterQty: number
}

/** 本次新增 / 更新的 shopping_list 记录旧状态（撤销时恢复到旧状态） */
export interface PayloadShoppingChange {
  id: number
  existed: boolean
  oldStatus: 'pending' | 'done' | null
  oldSuggestedQty: number | null
}

/** operation_logs.payload_json 的结构（docs/database.md 2.6） */
export interface OperationPayload {
  opType: OpType
  seed: string | null
  scene: string | null
  note: string | null
  /** 损耗原因（坏掉 / 过期 / 其他），仅 opType='waste' 时记录 */
  reason?: string | null
  items: PayloadItemDelta[]
  shopping: PayloadShoppingChange[]
}

export function buildOperationPayload(payload: OperationPayload): string {
  return JSON.stringify(payload)
}

export function parseOperationPayload(json: string): OperationPayload {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    throw new AppError(ErrorCodes.INVALID_ARGUMENT, '操作日志 payload 不是合法 JSON')
  }
  if (!isOperationPayload(data)) {
    throw new AppError(ErrorCodes.INVALID_ARGUMENT, '操作日志 payload 结构不正确')
  }
  return data
}

function isOperationPayload(value: unknown): value is OperationPayload {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  if (typeof v.opType !== 'string') return false
  if (
    v.seed !== null && typeof v.seed !== 'string'
  ) return false
  if (
    v.scene !== null && typeof v.scene !== 'string'
  ) return false
  if (
    v.note !== null && typeof v.note !== 'string'
  ) return false
  if (
    v.reason !== undefined && v.reason !== null && typeof v.reason !== 'string'
  ) return false
  if (!Array.isArray(v.items) || !v.items.every(isItemDelta)) return false
  if (!Array.isArray(v.shopping) || !v.shopping.every(isShoppingChange)) return false
  return true
}

function isItemDelta(value: unknown): value is PayloadItemDelta {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return typeof v.itemId === 'number' && typeof v.beforeQty === 'number' && typeof v.afterQty === 'number'
}

function isShoppingChange(value: unknown): value is PayloadShoppingChange {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  if (typeof v.id !== 'number' || typeof v.existed !== 'boolean') return false
  if (v.oldStatus !== null && v.oldStatus !== 'pending' && v.oldStatus !== 'done') return false
  if (v.oldSuggestedQty !== null && typeof v.oldSuggestedQty !== 'number') return false
  return true
}
