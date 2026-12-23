import { join } from 'node:path'
import { app, BrowserWindow, ipcMain } from 'electron'
import { initDatabase, type MealBoxDb } from '@infrastructure/db'
import { createRepositories, systemClock } from '@infrastructure/createRepositories'
import type { Clock, Repositories } from '@application/repositories'
import { getSettings } from '@application/settings'
import { recommendMeal } from '@application/recommendMeal'
import { confirmMeal } from '@application/confirmMeal'
import { confirmSnack } from '@application/confirmSnack'
import { recommendSnack } from '@application/recommendSnack'
import { undoLast } from '@application/undoLast'
import { AppError, ErrorCodes, friendlyMessage } from '@shared/errors'
import { SCENES, APP_NAME, APP_SLOGAN } from '@shared/constants'
import { IPC } from '@shared/ipc'
import type {
  AppInfo,
  IpcResult,
  RecommendMealInput
} from '@shared/types'
import { loadEnvFile } from './env'

let db: MealBoxDb | null = null
let repos: Repositories | null = null
let databasePath = ''

function readIntField(input: unknown, field: string): number {
  const value =
    typeof input === 'object' && input !== null && field in input
      ? (input as Record<string, unknown>)[field]
      : undefined
  if (!Number.isInteger(value)) {
    throw new AppError(ErrorCodes.INVALID_ARGUMENT, `${field} 必须是整数`)
  }
  return value as number
}

function sanitizeComboInput(input: unknown): { comboId: number } {
  return { comboId: readIntField(input, 'comboId') }
}

function readSeed(input: unknown): string | null {
  const value =
    typeof input === 'object' && input !== null && 'seed' in input
      ? (input as Record<string, unknown>).seed
      : null
  return typeof value === 'string' ? value : null
}

function readScene(input: unknown): RecommendMealInput['scene'] | null {
  const value =
    typeof input === 'object' && input !== null && 'scene' in input
      ? (input as Record<string, unknown>).scene
      : null
  return typeof value === 'string' && SCENES.includes(value as never)
    ? (value as RecommendMealInput['scene'])
    : null
}

function readExcluded(input: unknown): unknown {
  return typeof input === 'object' && input !== null && 'excludedComboIds' in input
    ? (input as Record<string, unknown>).excludedComboIds
    : []
}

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

function requireRepos(): Repositories {
  if (!repos) throw new Error('应用尚未完成初始化')
  return repos
}

/** 写操作统一信封：AppError 转错误码 + 友好文案，未知异常原样抛出 */
function wrap<T>(work: () => T): IpcResult<T> {
  try {
    return { ok: true, data: work() }
  } catch (err) {
    if (err instanceof AppError) {
      return { ok: false, code: err.code, message: friendlyMessage(err.code) }
    }
    throw err
  }
}

function sanitizeExcluded(raw: unknown): number[] {
  return Array.isArray(raw) ? raw.filter((id): id is number => Number.isInteger(id)) : []
}

function registerIpcHandlers(clock: Clock): void {
  ipcMain.handle(IPC.APP_INFO, (): AppInfo => {
    return {
      name: APP_NAME,
      slogan: APP_SLOGAN,
      version: app.getVersion(),
      dbPath: databasePath,
      skin: readSkin()
    }
  })

  // IPC handler 只做参数校验与转发（docs/layers.md 2.5），用例逻辑在 application
  ipcMain.handle(IPC.MEAL_RECOMMEND, (_event, input: unknown) => {
    const data = requireRepos()
    const scene: RecommendMealInput['scene'] =
      typeof input === 'object' && input !== null && 'scene' in input &&
      SCENES.includes((input as { scene: unknown }).scene as never)
        ? (input as { scene: RecommendMealInput['scene'] }).scene
        : '随便'
    const rawExcluded =
      typeof input === 'object' && input !== null && 'excludedComboIds' in input
        ? (input as { excludedComboIds: unknown }).excludedComboIds
        : []
    return recommendMeal({ repos: data, clock }, { scene, excludedComboIds: sanitizeExcluded(rawExcluded) })
  })

  ipcMain.handle(IPC.MEAL_CONFIRM, (_event, input: unknown) =>
    wrap(() => {
      const { comboId } = sanitizeComboInput(input)
      const seed = readSeed(input)
      const scene = readScene(input)
      return confirmMeal({ repos: requireRepos(), clock }, { comboId, seed, scene })
    })
  )

  ipcMain.handle(IPC.LOG_UNDO, () =>
    wrap(() => undoLast({ repos: requireRepos(), clock }))
  )

  ipcMain.handle(IPC.SNACK_RECOMMEND, (_event, input: unknown) =>
    recommendSnack({ repos: requireRepos(), clock }, { excludedComboIds: sanitizeExcluded(readExcluded(input)) })
  )

  ipcMain.handle(IPC.SNACK_CONFIRM, (_event, input: unknown) =>
    wrap(() => {
      const { comboId } = sanitizeComboInput(input)
      const seed = readSeed(input)
      return confirmSnack({ repos: requireRepos(), clock }, { comboId, seed, scene: null })
    })
  )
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

  registerIpcHandlers(systemClock)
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
