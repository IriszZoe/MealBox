import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type MealBoxApi } from '@shared/ipc'

const api: MealBoxApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC.APP_INFO),
  recommendMeal: (input) => ipcRenderer.invoke(IPC.MEAL_RECOMMEND, input),
  confirmMeal: (input) => ipcRenderer.invoke(IPC.MEAL_CONFIRM, input),
  undoLast: () => ipcRenderer.invoke(IPC.LOG_UNDO),
  recommendSnack: (input) => ipcRenderer.invoke(IPC.SNACK_RECOMMEND, input),
  confirmSnack: (input) => ipcRenderer.invoke(IPC.SNACK_CONFIRM, input),
  pickFruit: (input) => ipcRenderer.invoke(IPC.FRUIT_PICK, input),
  confirmFruit: (input) => ipcRenderer.invoke(IPC.FRUIT_CONFIRM, input),
  wasteItem: (input) => ipcRenderer.invoke(IPC.WASTE_ITEM, input),
  getInventory: () => ipcRenderer.invoke(IPC.INVENTORY_LIST),
  upsertItem: (input) => ipcRenderer.invoke(IPC.ITEM_UPSERT, input),
  toggleFavorite: (itemId) => ipcRenderer.invoke(IPC.FAVORITE_TOGGLE, itemId),
  getShoppingList: () => ipcRenderer.invoke(IPC.SHOPPING_LIST),
  markShoppingDone: (id) => ipcRenderer.invoke(IPC.SHOPPING_MARK_DONE, id),
  getOperationLogs: (includeUndone) => ipcRenderer.invoke(IPC.LOGS_LIST, includeUndone),
  hasUndoable: () => ipcRenderer.invoke(IPC.LOGS_HAS_UNDOABLE),
  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
  updateSettings: (input) => ipcRenderer.invoke(IPC.SETTINGS_UPDATE, input),
  resetDemoData: () => ipcRenderer.invoke(IPC.DEMO_RESET)
}

contextBridge.exposeInMainWorld('mealbox', api)
