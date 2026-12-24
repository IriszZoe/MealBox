import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, screen } from 'electron'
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
import { wasteItem, wasteExpired } from '@application/wasteItem'
import { getInventory, getAlerts, upsertItem, toggleFavorite } from '@application/inventory'
import {
  getShoppingList,
  restockShoppingItem,
  cancelPendingShopping,
  addMissingToShopping
} from '@application/shopping'
import { getOperationLogs, getUndoPreview, getLastMealSeed } from '@application/logs'
import { getStats } from '@application/stats'
import { updateSettings } from '@application/updateSettings'
import { resetDemoData } from '@application/resetDemoData'
import { AppError, ErrorCodes, friendlyMessage } from '@shared/errors'
import { SCENES, WASTE_REASONS, APP_NAME, APP_SLOGAN, SKIN_BACKGROUNDS } from '@shared/constants'
import { IPC } from '@shared/ipc'
import type {
  AppInfo,
  IpcResult,
  RecommendMealInput,
  UpdateSettingsInput
} from '@shared/types'
import { loadEnvFile } from './env'

// WSLg 下 Electron 默认走 XWayland，只拿到 1440x810 逻辑分辨率再被 2 倍拉伸导致界面发虚；
// Ozone 平台在进入主进程 JS 前就已确定，必须在启动参数里带 --ozone-platform=wayland，
// 因此检测到 Wayland 会话且尚未带该参数时，自动带参数重启自身一次
const waylandFlag = '--ozone-platform=wayland'
// 原生 Wayland 下 Chromium 会按 24*缩放倍率加载光标（200% 时为 48px），比 WSLg 自带光标大；
// 统一按 10 加载，在 200% 缩放下得到约 20px 的紧凑光标
const cursorSize = process.env.MEALBOX_CURSOR_SIZE?.trim() || '10'
// 应用自带暖色光标主题（build/cursors/mealbox），通过 XCURSOR_THEME / XCURSOR_PATH 让 Chromium 加载
const cursorTheme = 'mealbox'
const cursorThemeRoot = app.isPackaged
  ? join(process.resourcesPath, 'cursors')
  : join(app.getAppPath(), 'build', 'cursors')
const cursorThemePath = `${cursorThemeRoot}:/usr/share/icons:/usr/share/pixmaps`
const waylandEnvApplied =
  process.env.XCURSOR_SIZE === cursorSize &&
  process.env.WAYLAND_CURSOR_SIZE === cursorSize &&
  process.env.XCURSOR_THEME === cursorTheme &&
  process.env.XCURSOR_PATH === cursorThemePath
const needWaylandRelaunch =
  process.platform === 'linux' &&
  Boolean(process.env.WAYLAND_DISPLAY) &&
  (!process.argv.includes(waylandFlag) || !waylandEnvApplied) &&
  process.env.MEALBOX_DISABLE_WAYLAND !== '1'

// 原生 Wayland 下启用客户端窗口装饰，避免 WSLg 下窗口无法正常显示
app.commandLine.appendSwitch('enable-features', 'WaylandWindowDecorations')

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
  const sceneTags = (Array.isArray(record['sceneTags'])
    ? (record['sceneTags'] as unknown[]).filter((tag): tag is string => typeof tag === 'string')
    : []
  ).filter((tag) => SCENES.includes(tag as (typeof SCENES)[number]))
  const calories = record['caloriesPerUnit']
  const minQty = record['minQuantity']
  const quantity = record['quantity']
  if (typeof quantity !== 'number' || typeof minQty !== 'number') {
    throw new AppError(ErrorCodes.INVALID_ARGUMENT, '数量字段必须是数字')
  }
  if (
    calories !== null &&
    calories !== undefined &&
    calories !== '' &&
    (typeof calories !== 'number' || !Number.isFinite(calories) || calories < 0)
  ) {
    throw new AppError(ErrorCodes.INVALID_ARGUMENT, '卡路里必须是非负数')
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

function readLang(): AppInfo['lang'] {
  if (!repos) return 'zh'
  return getSettings(repos.settings).lang
}

/** 应用图标：开发态读项目 build/icon.png，打包态由 extraResources 复制到 resources/icon.png */
function resolveAppIcon(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'icon.png')
    : join(app.getAppPath(), 'build/icon.png')
}

function requireRepos(): Repositories {
  if (!repos) throw new Error('应用尚未完成初始化')
  return repos
}

/** 写操作统一信封：AppError 转错误码 + 友好文案，未知异常记录日志后原样抛出 */
function wrap<T>(work: () => T): IpcResult<T> {
  try {
    return { ok: true, data: work() }
  } catch (err) {
    if (err instanceof AppError) {
      return { ok: false, code: err.code, message: friendlyMessage(err.code) }
    }
    console.error('IPC 操作失败（未知异常）：', err)
    throw err
  }
}

const MAX_EXCLUDED_IDS = 500

function sanitizeExcluded(raw: unknown): number[] {
  const ids = Array.isArray(raw) ? raw.filter((id): id is number => Number.isInteger(id)) : []
  return ids.slice(0, MAX_EXCLUDED_IDS)
}

function registerIpcHandlers(clock: Clock): void {
  ipcMain.handle(IPC.APP_INFO, (): AppInfo => {
    return {
      name: APP_NAME,
      slogan: APP_SLOGAN,
      version: app.getVersion(),
      dbPath: databasePath,
      skin: readSkin(),
      lastSeed: repos ? getLastMealSeed(repos) : null,
      lang: readLang()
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

  ipcMain.handle(IPC.WASTE_EXPIRED, () =>
    wrap(() => wasteExpired({ repos: requireRepos(), clock }))
  )

  ipcMain.handle(IPC.INVENTORY_ALERTS, () => getAlerts({ repos: requireRepos(), clock }))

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

  ipcMain.handle(IPC.SHOPPING_RESTOCK, (_event, id: unknown) =>
    wrap(() => {
      if (!Number.isInteger(id)) {
        throw new AppError(ErrorCodes.INVALID_ARGUMENT, 'id 必须是整数')
      }
      return restockShoppingItem({ repos: requireRepos(), clock }, id as number)
    })
  )

  ipcMain.handle(IPC.SHOPPING_CANCEL, (_event, id: unknown) =>
    wrap(() => {
      if (!Number.isInteger(id)) {
        throw new AppError(ErrorCodes.INVALID_ARGUMENT, 'id 必须是整数')
      }
      cancelPendingShopping(requireRepos(), id as number)
      return null
    })
  )

  ipcMain.handle(IPC.SHOPPING_ADD_MISSING, (_event, comboId: unknown) =>
    wrap(() => {
      if (!Number.isInteger(comboId)) {
        throw new AppError(ErrorCodes.INVALID_ARGUMENT, 'comboId 必须是整数')
      }
      return addMissingToShopping({ repos: requireRepos(), clock }, comboId as number)
    })
  )

  ipcMain.handle(IPC.LOGS_LIST, (_event, includeUndone: unknown) =>
    getOperationLogs({ repos: requireRepos(), clock }, includeUndone === true)
  )

  ipcMain.handle(IPC.LOGS_UNDO_PREVIEW, () => getUndoPreview(requireRepos()))

  ipcMain.handle(IPC.STATS_GET, (_event, days: unknown) =>
    getStats({ repos: requireRepos(), clock }, { days: days === 30 ? 30 : 7 })
  )

  ipcMain.handle(IPC.SETTINGS_GET, () => getSettings(requireRepos().settings))

  ipcMain.handle(IPC.SETTINGS_UPDATE, (_event, input: unknown) =>
    wrap(() => {
      const skin = readStringField(input, 'skin', '')
      // 字段缺失（null）表示不修改；传空串是合法的“清除固定种子”（需求 4.1 空值语义）
      const fixedSeed = readStringField(input, 'fixedSeed', null)
      const lang = readStringField(input, 'lang', '')
      updateSettings(requireRepos(), {
        skin: typeof skin === 'string' && skin !== '' ? (skin as UpdateSettingsInput['skin']) : undefined,
        fixedSeed: fixedSeed === null ? undefined : fixedSeed,
        lang: typeof lang === 'string' && lang !== '' ? (lang as UpdateSettingsInput['lang']) : undefined
      })
      return null
    })
  )

  ipcMain.handle(IPC.DEMO_RESET, () => wrap(() => {
    resetDemoData(requireRepos())
    return null
  }))

  ipcMain.handle(IPC.CLIPBOARD_WRITE, (_event, text: unknown) => {
    if (typeof text === 'string') clipboard.writeText(text)
  })

  // 无边框窗口的自绘标题栏控制
  ipcMain.handle(IPC.WINDOW_MINIMIZE, (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })

  ipcMain.handle(IPC.WINDOW_TOGGLE_MAXIMIZE, (event): boolean => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return false
    if (window.isFullScreen()) {
      window.setFullScreen(false)
      return false
    }
    if (window.isMaximized()) {
      window.unmaximize()
      return false
    }
    window.maximize()
    return true
  })

  ipcMain.handle(IPC.WINDOW_CLOSE, (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })

  ipcMain.handle(IPC.WINDOW_IS_MAXIMIZED, (event): boolean => {
    const window = BrowserWindow.fromWebContents(event.sender)
    return Boolean(window && (window.isMaximized() || window.isFullScreen()))
  })
}

function createWindow(): void {
  // WSLg 下默认菜单栏会被错位渲染（画到窗口外），应用内已有完整操作入口，直接去掉菜单栏
  Menu.setApplicationMenu(null)
  // 使用适中尺寸的普通窗口（与全屏区分开），按屏幕可用区域做上限保护
  const workArea = screen.getPrimaryDisplay().workAreaSize
  const width = Math.min(1100, workArea.width)
  const height = Math.min(700, workArea.height)
  const window = new BrowserWindow({
    width,
    height,
    minWidth: Math.min(900, workArea.width),
    minHeight: Math.min(600, workArea.height),
    center: true,
    frame: false,
    show: false,
    title: `${APP_NAME}（MealBox）`,
    icon: resolveAppIcon(),
    backgroundColor: SKIN_BACKGROUNDS[readSkin()],
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  const notifyMaximized = (): void => {
    if (!window.isDestroyed()) {
      window.webContents.send(IPC.WINDOW_MAXIMIZED_CHANGED, window.isMaximized() || window.isFullScreen())
    }
  }
  window.on('maximize', notifyMaximized)
  window.on('unmaximize', notifyMaximized)
  window.on('enter-full-screen', notifyMaximized)
  window.on('leave-full-screen', notifyMaximized)

  // WSLg 的 Wayland 合成器（Weston）在窗口失焦时若客户端只 ack 了 deactivated configure
  // 却没有提交新帧，下一次激活配置会被判定为“状态没变”而不再下发，导致点其他软件再回来
  // 界面收不到任何输入。失焦/聚焦时向渲染层发送活动状态触发真实视觉变化，并在稍后再强制
  // 重绘几次，确保 deactivated 状态一定被提交，下一次激活就能正常下发。
  let repaintTimers: ReturnType<typeof setTimeout>[] = []
  const clearRepaintTimers = (): void => {
    for (const timer of repaintTimers) clearTimeout(timer)
    repaintTimers = []
  }
  const scheduleRepaint = (delays: number[]): void => {
    // 新一轮调度覆盖上一轮未触发的重绘，避免连续失焦/聚焦时定时器累积
    clearRepaintTimers()
    for (const delay of delays) {
      const timer = setTimeout(() => {
        if (window.isDestroyed()) return
        window.webContents.invalidate()
      }, delay)
      repaintTimers.push(timer)
    }
  }
  const sendWindowActivity = (active: boolean): void => {
    if (window.isDestroyed()) return
    window.webContents.send(IPC.WINDOW_ACTIVITY_CHANGED, active)
  }
  window.on('focus', () => {
    // WSLg Wayland 下通过 Electron minimize() 最小化后，经任务栏/Alt+Tab 恢复时
    // 合成器不会把窗口重新激活，Electron 内部仍停留在 minimized 状态导致整个界面收不到输入；
    // 重新聚焦时若仍标记为最小化，主动 restore() 一次以恢复输入状态
    if (!window.isDestroyed() && window.isMinimized()) {
      window.restore()
    }
    sendWindowActivity(true)
    scheduleRepaint([0, 100, 300])
  })
  window.on('blur', () => {
    sendWindowActivity(false)
    scheduleRepaint([0, 150, 500])
  })
  window.on('minimize', () => {
    sendWindowActivity(false)
    scheduleRepaint([0, 150, 500])
  })
  window.on('restore', () => {
    if (!window.isDestroyed() && window.isMinimized()) {
      window.restore()
    }
    sendWindowActivity(true)
    scheduleRepaint([0, 100, 300])
  })
  window.on('show', () => {
    if (!window.isDestroyed() && window.isMinimized()) {
      window.restore()
    }
    sendWindowActivity(true)
  })
  window.on('closed', clearRepaintTimers)

  window.once('ready-to-show', () => {
    window.show()
  })
  // 原生 Wayland 下 ready-to-show 偶发不触发，页面加载完成后兜底显示
  window.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      if (!window.isDestroyed() && !window.isVisible()) window.show()
    }, 150)
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    void window.loadURL(devUrl)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// 以原生 Wayland 重启自身。子进程未能启动或启动后立即退出时返回 false，
// 由调用方继续用当前进程启动，避免直接退出导致应用“消失”
const WAYLAND_RELAUNCH_GRACE_MS = 1500

function waitForChildAlive(child: ReturnType<typeof spawn>): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (alive: boolean): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      child.off('exit', onExit)
      resolve(alive)
    }
    const onExit = (code: number | null, signal: NodeJS.Signals | null): void => {
      console.warn(
        `原生 Wayland 子进程提前退出（code=${code ?? 'null'}, signal=${signal ?? 'null'}），改用默认模式启动`
      )
      finish(false)
    }
    const timer = setTimeout(() => finish(true), WAYLAND_RELAUNCH_GRACE_MS)
    child.once('exit', onExit)
  })
}

async function relaunchWithWayland(): Promise<boolean> {
  try {
    const child = spawn(process.execPath, [waylandFlag, ...process.argv.slice(1)], {
      detached: true,
      stdio: 'ignore',
      env: {
        ...process.env,
        XCURSOR_SIZE: cursorSize,
        WAYLAND_CURSOR_SIZE: cursorSize,
        XCURSOR_THEME: cursorTheme,
        XCURSOR_PATH: cursorThemePath
      }
    })
    // 启动失败时 spawn 会异步触发 error，需挂监听避免未捕获异常
    child.on('error', () => undefined)
    if (child.pid === undefined) {
      child.unref()
      return false
    }
    child.unref()
    // 成功 spawn 后仍需观察一个短暂窗口：若子进程立刻崩溃退出（如环境拒绝 ozone 参数），
    // 父进程不能已经 exit，否则用户只会看到应用“消失”
    return await waitForChildAlive(child)
  } catch {
    return false
  }
}

app.whenReady().then(async () => {
  if (needWaylandRelaunch && (await relaunchWithWayland())) {
    app.exit(0)
    return
  }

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
}).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  console.error('应用初始化失败：', error)
  dialog.showErrorBox('开饭盲盒启动失败', message)
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  if (db) {
    try {
      db.close()
    } catch (error) {
      console.error('关闭数据库失败：', error)
    }
    db = null
  }
})
