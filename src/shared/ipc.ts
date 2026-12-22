import type { AppInfo, RecommendMealInput, RecommendMealResponse } from './types'

export const IPC = {
  APP_INFO: 'app:info',
  MEAL_RECOMMEND: 'meal:recommend'
} as const

export interface MealBoxApi {
  getAppInfo(): Promise<AppInfo>
  recommendMeal(input: RecommendMealInput): Promise<RecommendMealResponse>
}
