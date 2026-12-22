import { addDays, toLocalDateStr } from '@domain/time'
import type { DomainCombo, DomainItemInfo, DomainStockLine } from '@domain/types'

/** 固定时钟：本地 2026-06-10 12:00 */
export const NOW = new Date(2026, 5, 10, 12, 0, 0)

/** 相对 NOW 的本地 date-only 字符串，offset 为天数（可负） */
export function dateAt(offsetDays: number): string {
  return addDays(toLocalDateStr(NOW), offsetDays)
}

/** 相对 NOW 的 ISO 8601 UTC 时间戳，offsetMs 为毫秒偏移（可负） */
export function isoAt(offsetMs: number): string {
  return new Date(NOW.getTime() + offsetMs).toISOString()
}

export const HOUR = 3600 * 1000

export function makeItem(
  id: number,
  name: string,
  category: DomainItemInfo['category'],
  caloriesPerUnit: number | null,
  icon: string | null = null
): DomainItemInfo {
  return { id, name, category, caloriesPerUnit, icon }
}

export function makeStock(
  itemId: number,
  quantity: number,
  expireOffsetDays: number | null,
  minQuantity = 0
): DomainStockLine {
  return {
    itemId,
    quantity,
    expireDate: expireOffsetDays === null ? null : dateAt(expireOffsetDays),
    minQuantity
  }
}

export function makeCombo(
  id: number,
  name: string,
  type: DomainCombo['type'],
  sceneTags: string[],
  items: Array<[itemId: number, requiredQty: number]>,
  stepsText: string | null = null
): DomainCombo {
  return {
    id,
    name,
    type,
    sceneTags,
    stepsText,
    items: items.map(([itemId, requiredQty]) => ({ itemId, requiredQty }))
  }
}
