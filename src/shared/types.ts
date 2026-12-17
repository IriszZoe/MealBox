import type { ComboType, ItemCategory, OpType, Scene, SkinId } from './constants'

export interface AppInfo {
  name: string
  slogan: string
  version: string
  dbPath: string
  skin: SkinId
}

export interface Item {
  id: number
  name: string
  category: ItemCategory
  unit: string | null
  icon: string | null
  caloriesPerUnit: number
  sceneTags: string[]
  createdAt: string
}

export interface InventoryItem extends Item {
  quantity: number
  expireDate: string | null
  minQuantity: number
  updatedAt: string
  favorite: boolean
}

export interface Combo {
  id: number
  name: string
  type: ComboType
  description: string | null
  sceneTags: string[]
  stepsText: string | null
  createdAt: string
}

export interface ComboItem {
  comboId: number
  itemId: number
  requiredQty: number
}

export interface ShoppingItem {
  id: number
  itemId: number
  itemName: string
  icon: string | null
  unit: string | null
  suggestedQty: number
  status: 'pending' | 'done'
  reason: 'missing_for_recipe' | 'low_stock'
  createdAt: string
  updatedAt: string
}

export interface OperationLog {
  id: number
  opType: OpType
  comboId: number | null
  itemId: number | null
  summary: string
  payloadJson: string
  createdAt: string
  undone: boolean
}

export interface Settings {
  skin: SkinId
  fixedSeed: string
  lastScene: Scene
}
