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

export interface MealBoxApi {
  getAppInfo(): Promise<AppInfo>
  recommendMeal(input: RecommendMealInput): Promise<RecommendMealResponse>
  confirmMeal(input: ConfirmConsumeInput): Promise<IpcResult<ConfirmConsumeResult>>
  undoLast(): Promise<IpcResult<UndoResult>>
  recommendSnack(input: RecommendSnackInput): Promise<RecommendSnackResponse>
  confirmSnack(input: ConfirmConsumeInput): Promise<IpcResult<ConfirmConsumeResult>>
}
