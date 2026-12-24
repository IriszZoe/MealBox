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
  wasteExpired: () => ipcRenderer.invoke(IPC.WASTE_EXPIRED),
  getInventory: () => ipcRenderer.invoke(IPC.INVENTORY_LIST),
  getAlerts: () => ipcRenderer.invoke(IPC.INVENTORY_ALERTS),
  upsertItem: (input) => ipcRenderer.invoke(IPC.ITEM_UPSERT, input),
  toggleFavorite: (itemId) => ipcRenderer.invoke(IPC.FAVORITE_TOGGLE, itemId),
  getShoppingList: () => ipcRenderer.invoke(IPC.SHOPPING_LIST),
  restockShoppingItem: (id) => ipcRenderer.invoke(IPC.SHOPPING_RESTOCK, id),
  cancelShoppingItem: (id) => ipcRenderer.invoke(IPC.SHOPPING_CANCEL, id),
  addMissingToShopping: (comboId) => ipcRenderer.invoke(IPC.SHOPPING_ADD_MISSING, comboId),
  getOperationLogs: (includeUndone) => ipcRenderer.invoke(IPC.LOGS_LIST, includeUndone),
  getUndoPreview: () => ipcRenderer.invoke(IPC.LOGS_UNDO_PREVIEW),
  getStats: (days) => ipcRenderer.invoke(IPC.STATS_GET, days),
  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
  updateSettings: (input) => ipcRenderer.invoke(IPC.SETTINGS_UPDATE, input),
  resetDemoData: () => ipcRenderer.invoke(IPC.DEMO_RESET),
  copyText: (text) => ipcRenderer.invoke(IPC.CLIPBOARD_WRITE, text),
  minimizeWindow: () => ipcRenderer.invoke(IPC.WINDOW_MINIMIZE),
  toggleMaximizeWindow: () => ipcRenderer.invoke(IPC.WINDOW_TOGGLE_MAXIMIZE),
  closeWindow: () => ipcRenderer.invoke(IPC.WINDOW_CLOSE),
  isWindowMaximized: () => ipcRenderer.invoke(IPC.WINDOW_IS_MAXIMIZED),
  onWindowMaximizedChange: (callback) => {
    const listener = (_event: unknown, maximized: boolean): void => callback(maximized)
    ipcRenderer.on(IPC.WINDOW_MAXIMIZED_CHANGED, listener)
    return () => {
      ipcRenderer.removeListener(IPC.WINDOW_MAXIMIZED_CHANGED, listener)
    }
  },
  onWindowActivityChange: (callback) => {
    const listener = (_event: unknown, active: boolean): void => callback(active)
    ipcRenderer.on(IPC.WINDOW_ACTIVITY_CHANGED, listener)
    return () => {
      ipcRenderer.removeListener(IPC.WINDOW_ACTIVITY_CHANGED, listener)
    }
  }
}

contextBridge.exposeInMainWorld('mealbox', api)
