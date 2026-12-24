import type { ComboType, ItemCategory, Lang, OpType, Scene, SkinId, WasteReason } from './constants'

export interface AppInfo {
  name: string
  slogan: string
  version: string
  dbPath: string
  skin: SkinId
  /** 最近一条正餐日志记录的抽取 seed（无则 null），方便设置页复现 */
  lastSeed: string | null
  lang: Lang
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
  lang: Lang
}

/** 正餐 / 彩蛋推荐卡的所需食材与做后余量 */
export interface MealIngredientView {
  itemId: number
  name: string
  unit: string | null
  requiredQty: number
  currentQty: number
  afterQty: number
  expiryStatus: ExpiryStatusView
}

/** 正餐推荐卡（IPC 输出，不含内部打分） */
export interface MealRecommendationView {
  comboId: number
  name: string
  reason: string[]
  calories: number
  stepsText: string | null
  ingredients: MealIngredientView[]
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
  /** 去重降级后、排除已看之前的候选总数（用于换一批的已看 / 剩余计数） */
  candidateCount: number
  /** 排除已看后剩余可展示候选数（含当前条） */
  remainingCount: number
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
  scene: Scene | null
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

/* ===== 课时 8：水果盲盒 / 损耗 / 库存 / 补货 / 日志 / 设置 ===== */

export interface FruitPickView {
  itemId: number
  name: string
  icon: string | null
  calories: number
  reason: string[]
  /** 当前库存剩余量（用于结果卡展示） */
  remainingQty: number
  unit: string | null
}

export interface PickFruitInput {
  /** “换一批”传入已展示的 item_id 列表 */
  excludedItemIds?: number[]
}

export interface PickFruitResponse {
  picks: FruitPickView[]
  exhausted: boolean
  seed: string
  /** 当前满足条件的水果候选总数（用于剩余候选提示） */
  candidateCount: number
}

export interface ConfirmFruitInput {
  itemId: number
  seed?: string | null
}

export interface ConfirmFruitResult {
  itemId: number
  name: string
  beforeQty: number
  afterQty: number
  lowStock: LowStockView[]
}

export interface WasteItemInput {
  itemId: number
  quantity: number
  /** 坏掉 / 过期 / 其他 */
  reason: WasteReason
  note?: string | null
}

export interface WasteResult {
  itemId: number
  name: string
  quantity: number
  lowStock: LowStockView[]
}

/** 一键损耗全部过期：一次事务写一条多物品 waste 日志，可撤销 */
export interface WasteExpiredResult {
  count: number
  names: string[]
  lowStock: LowStockView[]
}

/** 顶栏提醒徽章：已过期 / 今天到期 / 临期 / 低库存（只含仍有库存的物品名） */
export interface AlertsView {
  expired: string[]
  today: string[]
  nearExpiry: string[]
  lowStock: string[]
  total: number
}

export type ExpiryStatusView = 'expired' | 'today' | 'near' | 'ok' | null

export interface InventoryRowView extends InventoryItem {
  expiryStatus: ExpiryStatusView
  lowStock: boolean
}

export interface UpsertItemInput {
  /** 有 id 为编辑，无 id 为新增 */
  id?: number
  name: string
  category: ItemCategory
  unit: string | null
  icon: string | null
  caloriesPerUnit: number | null
  sceneTags: string[]
  quantity: number
  expireDate: string | null
  minQuantity: number
}

export interface ShoppingListResponse {
  pending: ShoppingItem[]
  done: ShoppingItem[]
}

export interface RestockResult {
  shoppingId: number
  itemId: number
  itemName: string
  quantityAdded: number
  logId: number
}

export interface AddMissingToShoppingResult {
  comboId: number
  added: MissingItemView[]
}

export interface OperationLogItemView {
  itemId: number
  name: string
  beforeQty: number
  afterQty: number
}

export interface OperationLogDetail {
  items: OperationLogItemView[]
  scene: string | null
  seed: string | null
  reason: string | null
  totalCalories: number
}

export interface OperationLogView {
  id: number
  opType: OpType
  summary: string
  note: string | null
  createdAt: string
  undone: boolean
  detail: OperationLogDetail | null
}

/** 顶栏撤销摘要：最近一条未撤销日志的 id、类型与摘要（不提供任选一条撤销） */
export interface UndoPreview {
  logId: number
  opType: OpType
  summary: string
}

export type StatsRange = 7 | 30

export interface StatsOverview {
  mealCount: number
  snackCount: number
  fruitCount: number
  wasteCount: number
  restockCount: number
  totalCalories: number
  dailyAverageCalories: number
}

export interface StatsTopCombo {
  comboId: number
  name: string
  count: number
}

export interface StatsTopItem {
  itemId: number
  name: string
  quantity: number
}

export interface StatsWaste {
  count: number
  quantity: number
  reasons: Array<{ reason: string; count: number }>
}

export interface StatsDailyPoint {
  date: string
  calories: number
}

export interface StatsView {
  days: StatsRange
  overview: StatsOverview
  topCombos: StatsTopCombo[]
  topConsumedItems: StatsTopItem[]
  waste: StatsWaste
  scenes: Array<{ scene: string; count: number }>
  daily: StatsDailyPoint[]
}

export interface UpdateSettingsInput {
  skin?: SkinId
  fixedSeed?: string
  lang?: Lang
}
