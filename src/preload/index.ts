import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type MealBoxApi } from '@shared/ipc'

const api: MealBoxApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC.APP_INFO),
  recommendMeal: (input) => ipcRenderer.invoke(IPC.MEAL_RECOMMEND, input),
  confirmMeal: (input) => ipcRenderer.invoke(IPC.MEAL_CONFIRM, input),
  undoLast: () => ipcRenderer.invoke(IPC.LOG_UNDO),
  recommendSnack: (input) => ipcRenderer.invoke(IPC.SNACK_RECOMMEND, input),
  confirmSnack: (input) => ipcRenderer.invoke(IPC.SNACK_CONFIRM, input)
}

contextBridge.exposeInMainWorld('mealbox', api)
