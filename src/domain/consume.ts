import { ErrorCodes } from '@shared/errors'
import type { ErrorCode } from '@shared/errors'
import { isExpired } from './time'
import type { DomainCombo, DomainItemInfo, DomainStockLine } from './types'
import { roundQty } from './types'

export type ConsumptionCheck = { ok: true } | { ok: false; code: ErrorCode }

/**
 * 正餐 / 零食组合消耗校验：物品存在 → 未过期 → 库存满足。
 * 过期优先于库存不足返回（过期物品不能用于消耗，只能走损耗通道）。
 */
export function checkComboConsumable(
  combo: DomainCombo,
  items: DomainItemInfo[],
  inventory: DomainStockLine[],
  now: Date
): ConsumptionCheck {
  const itemsById = new Map(items.map((item) => [item.id, item]))
  const stockByItem = new Map(inventory.map((line) => [line.itemId, line]))
  for (const line of combo.items) {
    if (!itemsById.has(line.itemId)) return { ok: false, code: ErrorCodes.ITEM_NOT_FOUND }
    const stock = stockByItem.get(line.itemId)
    if (isExpired(stock?.expireDate ?? null, now)) return { ok: false, code: ErrorCodes.EXPIRED_ITEM }
    if (!stock || stock.quantity < line.requiredQty) {
      return { ok: false, code: ErrorCodes.INSUFFICIENT_STOCK }
    }
  }
  return { ok: true }
}

/** 水果消耗校验：category='fruit' → 未过期 → 库存 >= 1（按个扣 1，决策 1.13；当天到期允许消耗） */
export function checkFruitConsumable(
  item: DomainItemInfo,
  stock: DomainStockLine | null,
  now: Date
): ConsumptionCheck {
  if (item.category !== 'fruit') return { ok: false, code: ErrorCodes.INVALID_CATEGORY }
  if (isExpired(stock?.expireDate ?? null, now)) return { ok: false, code: ErrorCodes.EXPIRED_ITEM }
  if (!stock || stock.quantity < 1) return { ok: false, code: ErrorCodes.INSUFFICIENT_STOCK }
  return { ok: true }
}

/**
 * 损耗数量校验（需求 4.6）：数量 > 0 且不超过当前库存；
 * 过期物品允许损耗（过期库存只能走损耗通道），当天到期与临期同样允许。
 */
export function checkWasteAmount(stock: DomainStockLine | null, amount: number): ConsumptionCheck {
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, code: ErrorCodes.INVALID_QUANTITY }
  if (!stock || amount > stock.quantity) return { ok: false, code: ErrorCodes.INSUFFICIENT_STOCK }
  return { ok: true }
}

export interface LowStockSuggestion {
  itemId: number
  suggestedQty: number
}

/**
 * 低库存进补货：quantity < min_quantity 时建议补货量 = min_quantity - quantity，
 * 至少 1，向上取整。
 */
export function computeLowStockSuggestions(
  lines: Array<Pick<DomainStockLine, 'itemId' | 'quantity' | 'minQuantity'>>
): LowStockSuggestion[] {
  const suggestions: LowStockSuggestion[] = []
  for (const line of lines) {
    if (line.quantity < line.minQuantity) {
      // 先归一化浮点误差再向上取整，避免 1.1 - 0.1 = 1.0000000000000002 这类误差多算 1
      const gap = roundQty(line.minQuantity - line.quantity)
      suggestions.push({
        itemId: line.itemId,
        suggestedQty: Math.max(1, Math.ceil(gap))
      })
    }
  }
  return suggestions
}
