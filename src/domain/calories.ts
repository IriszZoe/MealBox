import { AppError, ErrorCodes } from '@shared/errors'
import type { ComboLine, DomainItemInfo } from './types'

/** 卡路里 = 各 combo_items.required_qty × items.calories_per_unit 求和，展示取整数 */
export function computeComboCalories(lines: ComboLine[], itemsById: Map<number, DomainItemInfo>): number {
  let total = 0
  for (const line of lines) {
    const item = itemsById.get(line.itemId)
    if (!item) {
      throw new AppError(ErrorCodes.ITEM_NOT_FOUND, `物品 ${line.itemId} 不存在，无法计算卡路里`)
    }
    total += line.requiredQty * (item.caloriesPerUnit ?? 0)
  }
  return Math.round(total)
}

/** 单个物品按单位数折算卡路里（水果盲盒按吃 1 个计） */
export function computeItemCalories(perUnit: number | null, qty: number): number {
  return Math.round((perUnit ?? 0) * qty)
}
