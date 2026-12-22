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

/** 正餐推荐卡（IPC 输出，不含内部打分） */
export interface MealRecommendationView {
  comboId: number
  name: string
  reason: string[]
  calories: number
  stepsText: string | null
}

export interface RecommendMealResult {
  recommendations: MealRecommendationView[]
  /** 去重说明文案：7 天内没重复 / 最近 3 天没重复 / 本周已吃过，按库存重新推荐 */
  dedupNote: string
  repeatFallback: boolean
  /** “换一批”把当前候选全部展示完 */
  refreshExhausted: boolean
  /** 本次随机种子（fixedSeed 或现场生成），随日志记录 */
  seed: string
}

export interface MissingItemView {
  itemId: number
  itemName: string
  missingQty: number
}

export interface ExpiredItemView {
  itemId: number
  itemName: string
}

export interface AlmostReadyView {
  comboId: number
  name: string
  missing: MissingItemView[]
  expired: ExpiredItemView[]
}

export interface RecommendMealResponse {
  result: RecommendMealResult
  almostReady: AlmostReadyView[]
}

export interface RecommendMealInput {
  scene: Scene
  /** “换一批”传入已展示的 combo_id 列表 */
  excludedComboIds?: number[]
}

/** IPC 写操作统一信封：业务错误返回错误码 + 友好文案，UI 不接触原始异常 */
export type IpcResult<T> = { ok: true; data: T } | { ok: false; code: string; message: string }

export interface ConfirmConsumeInput {
  comboId: number
  /** 推荐时返回并记录进日志 payload 的随机种子 */
  seed?: string | null
  /** 正餐确认时写回 settings.last_scene */
  scene?: Scene | null
}

export interface ConsumedItemView {
  itemId: number
  name: string
  beforeQty: number
  afterQty: number
  unit: string | null
}

export interface LowStockView {
  itemId: number
  itemName: string
  suggestedQty: number
}

export interface ConfirmConsumeResult {
  comboId: number
  name: string
  consumed: ConsumedItemView[]
  lowStock: LowStockView[]
  seed: string | null
  scene: string | null
}

export interface UndoResult {
  logId: number
  opType: OpType
}

export interface RecommendSnackInput {
  excludedComboIds?: number[]
}

export interface RecommendSnackResponse {
  recommendations: MealRecommendationView[]
  refreshExhausted: boolean
  seed: string
}
