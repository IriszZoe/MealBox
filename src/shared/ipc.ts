import type {
  AppInfo,
  ConfirmConsumeInput,
  ConfirmConsumeResult,
  IpcResult,
  RecommendMealInput,
  RecommendMealResponse,
  RecommendSnackInput,
  RecommendSnackResponse,
  UndoResult
} from './types'

export const IPC = {
  APP_INFO: 'app:info',
  MEAL_RECOMMEND: 'meal:recommend',
  MEAL_CONFIRM: 'meal:confirm',
  LOG_UNDO: 'log:undo',
  SNACK_RECOMMEND: 'snack:recommend',
  SNACK_CONFIRM: 'snack:confirm'
} as const

/**
 * IPC 错误约定：写操作（confirm / undo）统一走 IpcResult 信封，
 * AppError 在 main 边界转为 { ok:false, code, message }；读操作（recommend）
 * 正常返回数据、异常时 reject，由 renderer 的 try/catch 兜底。
 */
export interface MealBoxApi {
  getAppInfo(): Promise<AppInfo>
  recommendMeal(input: RecommendMealInput): Promise<RecommendMealResponse>
  confirmMeal(input: ConfirmConsumeInput): Promise<IpcResult<ConfirmConsumeResult>>
  undoLast(): Promise<IpcResult<UndoResult>>
  recommendSnack(input: RecommendSnackInput): Promise<RecommendSnackResponse>
  confirmSnack(input: ConfirmConsumeInput): Promise<IpcResult<ConfirmConsumeResult>>
}
