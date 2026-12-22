import type { ComboType, ItemCategory } from '@shared/constants'

/** domain 层使用的物品基础信息（由 application 层从 repository 组装传入） */
export interface DomainItemInfo {
  id: number
  name: string
  category: ItemCategory
  caloriesPerUnit: number | null
  icon?: string | null
  unit?: string | null
}

/** 组合的一行用料 */
export interface ComboLine {
  itemId: number
  requiredQty: number
}

/** domain 层使用的组合（菜谱 / 零食包 / 水果拼盘），items 为展开后的用料 */
export interface DomainCombo {
  id: number
  name: string
  type: ComboType
  sceneTags: string[]
  stepsText: string | null
  items: ComboLine[]
}

/** domain 层使用的库存行 */
export interface DomainStockLine {
  itemId: number
  quantity: number
  expireDate: string | null
  minQuantity: number
}

/** 正餐操作日志（用于 7 天去重），createdAt 为 ISO 8601 UTC 字符串 */
export interface MealLogLine {
  comboId: number
  createdAt: string
  undone: boolean
}

/** 缺料条目 */
export interface MissingItem {
  itemId: number
  itemName: string
  missingQty: number
}

/** 过期食材条目（缺料列表中单独提示“已过期，请损耗”，不算缺料） */
export interface ExpiredItemEntry {
  itemId: number
  itemName: string
}

/** 数量保留两位小数，避免浮点误差污染展示与比较 */
export function roundQty(value: number): number {
  return Math.round(value * 100) / 100
}
