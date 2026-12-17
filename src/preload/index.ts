import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type MealBoxApi } from '@shared/ipc'

const api: MealBoxApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC.APP_INFO)
}

contextBridge.exposeInMainWorld('mealbox', api)
