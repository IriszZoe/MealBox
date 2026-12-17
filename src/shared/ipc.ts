import type { AppInfo } from './types'

export const IPC = {
  APP_INFO: 'app:info'
} as const

export interface MealBoxApi {
  getAppInfo(): Promise<AppInfo>
}
