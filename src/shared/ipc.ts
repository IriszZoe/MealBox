import type {
  AddMissingToShoppingResult,
  AlertsView,
  AppInfo,
  ConfirmConsumeInput,
  ConfirmConsumeResult,
  ConfirmFruitInput,
  ConfirmFruitResult,
  IpcResult,
  InventoryRowView,
  OperationLogView,
  PickFruitInput,
  PickFruitResponse,
  RecommendMealInput,
  RecommendMealResponse,
  RecommendSnackInput,
  RecommendSnackResponse,
  RestockResult,
  ShoppingListResponse,
  StatsView,
  UndoPreview,
  UndoResult,
  UpdateSettingsInput,
  UpsertItemInput,
  WasteExpiredResult,
  WasteItemInput,
  WasteResult,
  Settings
} from './types'

export const IPC = {
  APP_INFO: 'app:info',
  MEAL_RECOMMEND: 'meal:recommend',
  MEAL_CONFIRM: 'meal:confirm',
  LOG_UNDO: 'log:undo',
  SNACK_RECOMMEND: 'snack:recommend',
  SNACK_CONFIRM: 'snack:confirm',
  FRUIT_PICK: 'fruit:pick',
  FRUIT_CONFIRM: 'fruit:confirm',
  WASTE_ITEM: 'waste:item',
  WASTE_EXPIRED: 'waste:expired',
  INVENTORY_LIST: 'inventory:list',
  INVENTORY_ALERTS: 'inventory:alerts',
  ITEM_UPSERT: 'item:upsert',
  FAVORITE_TOGGLE: 'favorite:toggle',
  SHOPPING_LIST: 'shopping:list',
  SHOPPING_RESTOCK: 'shopping:restock',
  SHOPPING_CANCEL: 'shopping:cancel',
  SHOPPING_ADD_MISSING: 'shopping:addMissing',
  LOGS_LIST: 'logs:list',
  LOGS_UNDO_PREVIEW: 'logs:undoPreview',
  STATS_GET: 'stats:get',
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  DEMO_RESET: 'demo:reset',
  CLIPBOARD_WRITE: 'clipboard:write',
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_TOGGLE_MAXIMIZE: 'window:toggleMaximize',
  WINDOW_CLOSE: 'window:close',
  WINDOW_IS_MAXIMIZED: 'window:isMaximized',
  WINDOW_MAXIMIZED_CHANGED: 'window:maximizedChanged',
  WINDOW_ACTIVITY_CHANGED: 'window:activityChanged'
} as const

/**
 * IPC 错误约定：写操作（confirm / undo / upsert / waste / settings）统一走 IpcResult 信封，
 * AppError 在 main 边界转为 { ok:false, code, message }；读操作（recommend / list）
 * 正常返回数据、异常时 reject，由 renderer 的 try/catch 兜底。
 */
export interface MealBoxApi {
  getAppInfo(): Promise<AppInfo>
  recommendMeal(input: RecommendMealInput): Promise<RecommendMealResponse>
  confirmMeal(input: ConfirmConsumeInput): Promise<IpcResult<ConfirmConsumeResult>>
  undoLast(): Promise<IpcResult<UndoResult>>
  recommendSnack(input: RecommendSnackInput): Promise<RecommendSnackResponse>
  confirmSnack(input: ConfirmConsumeInput): Promise<IpcResult<ConfirmConsumeResult>>
  pickFruit(input: PickFruitInput): Promise<PickFruitResponse>
  confirmFruit(input: ConfirmFruitInput): Promise<IpcResult<ConfirmFruitResult>>
  wasteItem(input: WasteItemInput): Promise<IpcResult<WasteResult>>
  wasteExpired(): Promise<IpcResult<WasteExpiredResult>>
  getInventory(): Promise<InventoryRowView[]>
  getAlerts(): Promise<AlertsView>
  upsertItem(input: UpsertItemInput): Promise<IpcResult<{ itemId: number }>>
  toggleFavorite(itemId: number): Promise<IpcResult<{ favorite: boolean }>>
  getShoppingList(): Promise<ShoppingListResponse>
  restockShoppingItem(id: number): Promise<IpcResult<RestockResult>>
  cancelShoppingItem(id: number): Promise<IpcResult<null>>
  addMissingToShopping(comboId: number): Promise<IpcResult<AddMissingToShoppingResult>>
  getOperationLogs(includeUndone: boolean): Promise<OperationLogView[]>
  getUndoPreview(): Promise<UndoPreview | null>
  getStats(days?: number): Promise<StatsView>
  getSettings(): Promise<Settings>
  updateSettings(input: UpdateSettingsInput): Promise<IpcResult<null>>
  resetDemoData(): Promise<IpcResult<null>>
  copyText(text: string): Promise<void>
  minimizeWindow(): Promise<void>
  toggleMaximizeWindow(): Promise<boolean>
  closeWindow(): Promise<void>
  isWindowMaximized(): Promise<boolean>
  onWindowMaximizedChange(callback: (maximized: boolean) => void): () => void
  onWindowActivityChange(callback: (active: boolean) => void): () => void
}
