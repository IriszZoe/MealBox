import { join } from 'node:path'
import { _electron as electron } from '@playwright/test'

export type ElectronApp = Awaited<ReturnType<typeof electron.launch>>

/** 启动独立 Electron 实例：用于需要自管数据库生命周期的 E2E（持久化、重置演示数据等） */
export function launchApp(dbPath: string): Promise<ElectronApp> {
  const cursorSize = process.env.MEALBOX_CURSOR_SIZE?.trim() || '12'
  const cursorThemePath = `${join(process.cwd(), 'build', 'cursors')}:/usr/share/icons:/usr/share/pixmaps`
  return electron.launch({
    args: [...(process.env.WAYLAND_DISPLAY ? ['--ozone-platform=wayland'] : []), '.'],
    env: {
      ...process.env,
      XCURSOR_SIZE: cursorSize,
      WAYLAND_CURSOR_SIZE: cursorSize,
      XCURSOR_THEME: 'mealbox',
      XCURSOR_PATH: cursorThemePath,
      MEALBOX_DB_PATH: dbPath
    }
  })
}
