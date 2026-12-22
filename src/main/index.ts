import { join } from 'node:path'
import { app, BrowserWindow, ipcMain } from 'electron'
import { initDatabase, type MealBoxDb } from '@infrastructure/db'
import { createRepositories } from '@infrastructure/createRepositories'
import type { Repositories } from '@application/repositories'
import { getSettings } from '@application/settings'
import { APP_NAME, APP_SLOGAN } from '@shared/constants'
import { IPC } from '@shared/ipc'
import type { AppInfo } from '@shared/types'
import { loadEnvFile } from './env'

let db: MealBoxDb | null = null
let repos: Repositories | null = null
let databasePath = ''

function resolveDatabasePath(): string {
  const fromEnv = process.env.MEALBOX_DB_PATH || process.env.DB_PATH
  if (fromEnv && fromEnv.trim() !== '') {
    return fromEnv.trim()
  }
  return join(app.getPath('userData'), 'mealbox.db')
}

function readSkin(): AppInfo['skin'] {
  if (!repos) return 'warm_sun'
  return getSettings(repos.settings).skin
}

function registerIpcHandlers(): void {
  ipcMain.handle(IPC.APP_INFO, (): AppInfo => {
    return {
      name: APP_NAME,
      slogan: APP_SLOGAN,
      version: app.getVersion(),
      dbPath: databasePath,
      skin: readSkin()
    }
  })
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    show: false,
    title: `${APP_NAME}（MealBox）`,
    backgroundColor: '#fff7ec',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  window.once('ready-to-show', () => {
    window.show()
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    void window.loadURL(devUrl)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  const appPath = app.getAppPath()
  loadEnvFile(appPath)
  const databaseDir = join(appPath, 'database')
  databasePath = resolveDatabasePath()
  const result = initDatabase({ dbPath: databasePath, databaseDir })
  db = result.db
  repos = createRepositories(db)

  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  if (db) {
    db.close()
    db = null
  }
})
