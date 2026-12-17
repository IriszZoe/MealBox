/// <reference types="vite/client" />
import type { MealBoxApi } from '@shared/ipc'

declare global {
  interface Window {
    mealbox: MealBoxApi
  }
}

export {}
