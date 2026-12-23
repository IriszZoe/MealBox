import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, Menu } from 'electron'
import { initDatabase, type MealBoxDb } from '@infrastructure/db'
import { createRepositories, systemClock } from '@infrastructure/createRepositories'
import type { Clock, Repositories } from '@application/repositories'
import { getSettings } from '@application/settings'
import { recommendMeal } from '@application/recommendMeal'
import { confirmMeal } from '@application/confirmMeal'
import { confirmSnack } from '@application/confirmSnack'
import { recommendSnack } from '@application/recommendSnack'
import { undoLast } from '@application/undoLast'
import { pickFruit } from '@application/pickFruit'
import { confirmFruit } from '@application/confirmFruit'
import { wasteItem } from '@application/wasteItem'
import { getInventory, upsertItem, toggleFavorite } from '@application/inventory'
import { getShoppingList, markShoppingDone } from '@application/shopping'
import { getOperationLogs, hasUndoable } from '@application/logs'
import { updateSettings } from '@application/updateSettings'
import { resetDemoData } from '@application/resetDemoData'
import { AppError, ErrorCodes, friendlyMessage } from '@shared/errors'
import { SCENES, WASTE_REASONS, APP_NAME, APP_SLOGAN } from '@shared/constants'
import { IPC } from '@shared/ipc'
import type {
  AppInfo,
  IpcResult,
  RecommendMealInput,
  UpdateSettingsInput
} from '@shared/types'
import { loadEnvFile } from './env'

// WSLg 下 Windows 显示缩放 > 100% 时，应用按 1 倍渲染再被拉伸会发虚；
// 设置 MEALBOX_SCALE_FACTOR（如 2）让应用按对应倍率原生渲染（须在 app ready 前设置）
const scaleEnv = process.env.MEALBOX_SCALE_FACTOR
if (scaleEnv && /^\d+(\.\d+)?$/.test(scaleEnv.trim()) && Number(scaleEnv) >= 1) {
  app.commandLine.appendSwitch('force-device-scale-factor', scaleEnv.trim())
}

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

function readExcluded(input: unknown, field: string): unknown {
  return typeof input === 'object' && input !== null && field in input
    ? (input as Record<string, unknown>)[field]
    : []
}

function readNumberField(input: unknown, field: string): number {
  const value =
    typeof input === 'object' && input !== null && field in input
      ? (input as Record<string, unknown>)[field]
      : undefined
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new AppError(ErrorCodes.INVALID_ARGUMENT, `${field} 必须是数字`)
  }
  return value
}

function readStringField(input: unknown, field: string, fallback: string | null): string | null {
  const value =
    typeof input === 'object' && input !== null && field in input
      ? (input as Record<string, unknown>)[field]
      : fallback
  return typeof value === 'string' ? value : fallback
}

function parseUpsertItem(input: unknown): Parameters<typeof upsertItem>[1] {
  const record = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const rawId = record['id']
  const category = readStringField(input, 'category', '')
  const expireDate = readStringField(input, 'expireDate', null)
  const sceneTags = Array.isArray(record['sceneTags'])
    ? (record['sceneTags'] as unknown[]).filter((tag): tag is string => typeof tag === 'string')
    : []
  const calories = record['caloriesPerUnit']
  const minQty = record['minQuantity']
  const quantity = record['quantity']
  if (typeof quantity !== 'number' || typeof minQty !== 'number') {
    throw new AppError(ErrorCodes.INVALID_ARGUMENT, '数量字段必须是数字')
  }
  return {
    id: typeof rawId === 'number' && Number.isInteger(rawId) ? rawId : undefined,
    name: readStringField(input, 'name', '') ?? '',
    category: category as Parameters<typeof upsertItem>[1]['category'],
    unit: readStringField(input, 'unit', null),
    icon: readStringField(input, 'icon', null),
    caloriesPerUnit: typeof calories === 'number' ? calories : null,
    sceneTags,
    quantity,
    expireDate: expireDate === '' ? null : expireDate,
    minQuantity: minQty
  }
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
    recommendSnack({ repos: requireRepos(), clock }, {
      excludedComboIds: sanitizeExcluded(readExcluded(input, 'excludedComboIds'))
    })
  )

  ipcMain.handle(IPC.SNACK_CONFIRM, (_event, input: unknown) =>
    wrap(() => {
      const { comboId } = sanitizeComboInput(input)
      const seed = readSeed(input)
      return confirmSnack({ repos: requireRepos(), clock }, { comboId, seed, scene: null })
    })
  )

  ipcMain.handle(IPC.FRUIT_PICK, (_event, input: unknown) =>
    pickFruit({ repos: requireRepos(), clock }, {
      excludedItemIds: sanitizeExcluded(readExcluded(input, 'excludedItemIds'))
    })
  )

  ipcMain.handle(IPC.FRUIT_CONFIRM, (_event, input: unknown) =>
    wrap(() =>
      confirmFruit({ repos: requireRepos(), clock }, {
        itemId: readIntField(input, 'itemId'),
        seed: readSeed(input)
      })
    )
  )

  ipcMain.handle(IPC.WASTE_ITEM, (_event, input: unknown) =>
    wrap(() => {
      const rawReason = readStringField(input, 'reason', '坏掉')
      return wasteItem({ repos: requireRepos(), clock }, {
        itemId: readIntField(input, 'itemId'),
        quantity: readNumberField(input, 'quantity'),
        reason: WASTE_REASONS.includes(rawReason as never)
          ? (rawReason as (typeof WASTE_REASONS)[number])
          : '坏掉',
        note: readStringField(input, 'note', null)
      })
    })
  )

  ipcMain.handle(IPC.INVENTORY_LIST, () => getInventory({ repos: requireRepos(), clock }))

  ipcMain.handle(IPC.ITEM_UPSERT, (_event, input: unknown) =>
    wrap(() => ({ itemId: upsertItem({ repos: requireRepos(), clock }, parseUpsertItem(input)) }))
  )

  ipcMain.handle(IPC.FAVORITE_TOGGLE, (_event, itemId: unknown) =>
    wrap(() => {
      if (!Number.isInteger(itemId)) {
        throw new AppError(ErrorCodes.INVALID_ARGUMENT, 'itemId 必须是整数')
      }
      return { favorite: toggleFavorite({ repos: requireRepos() }, itemId as number) }
    })
  )

  ipcMain.handle(IPC.SHOPPING_LIST, () => getShoppingList(requireRepos()))

  ipcMain.handle(IPC.SHOPPING_MARK_DONE, (_event, id: unknown) => {
    if (!Number.isInteger(id)) {
      throw new AppError(ErrorCodes.INVALID_ARGUMENT, 'id 必须是整数')
    }
    markShoppingDone(requireRepos(), id as number)
  })

  ipcMain.handle(IPC.LOGS_LIST, (_event, includeUndone: unknown) =>
    getOperationLogs({ repos: requireRepos(), clock }, includeUndone === true)
  )

  ipcMain.handle(IPC.LOGS_HAS_UNDOABLE, () => hasUndoable(requireRepos()))

  ipcMain.handle(IPC.SETTINGS_GET, () => getSettings(requireRepos().settings))

  ipcMain.handle(IPC.SETTINGS_UPDATE, (_event, input: unknown) =>
    wrap(() => {
      const skin = readStringField(input, 'skin', '')
      const fixedSeed = readStringField(input, 'fixedSeed', '')
      updateSettings(requireRepos(), {
        skin: typeof skin === 'string' && skin !== '' ? (skin as UpdateSettingsInput['skin']) : undefined,
        fixedSeed: typeof fixedSeed === 'string' && fixedSeed !== '' ? fixedSeed : undefined
      })
      return null
    })
  )

  ipcMain.handle(IPC.DEMO_RESET, () => wrap(() => {
    resetDemoData(requireRepos())
    return null
  }))
}

function createWindow(): void {
  // WSLg Wayland 下默认菜单栏会被 server-side decorations 错位渲染（画到窗口外），
  // 应用内已有完整操作入口，直接去掉菜单栏
  Menu.setApplicationMenu(null)
  // WSLg 下 workArea 的单位口径不可靠（物理 / 逻辑像素不确定），
  // 因此用固定适中尺寸：scale-factor=2 时为 2200x1400 物理像素，
  // 在 2880x1620 屏幕上是正常悬浮窗而非满屏；用户可自由调整大小
  const window = new BrowserWindow({
    width: 1100,
    height: 700,
    minWidth: 900,
    minHeight: 600,
    center: true,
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
  repos = createRepositories(db, systemClock, databaseDir)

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
