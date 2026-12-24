import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'

type ElectronApp = Awaited<ReturnType<typeof electron.launch>>

function launchApp(dbPath: string): Promise<ElectronApp> {
  const cursorSize = process.env.MEALBOX_CURSOR_SIZE?.trim() || '16'
  return electron.launch({
    args: [...(process.env.WAYLAND_DISPLAY ? ['--ozone-platform=wayland'] : []), '.'],
    env: {
      ...process.env,
      XCURSOR_SIZE: cursorSize,
      WAYLAND_CURSOR_SIZE: cursorSize,
      MEALBOX_DB_PATH: dbPath
    }
  })
}

test('重启后皮肤与新增库存仍生效', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'mealbox-e2e-persist-'))
  const dbPath = join(tempDir, 'persistence.db')
  let firstApp: ElectronApp | undefined
  let secondApp: ElectronApp | undefined
  try {
    // 第一次启动：切到深夜食堂并新增一个物品
    firstApp = await launchApp(dbPath)
    const firstWindow = await firstApp.firstWindow()
    await firstWindow.waitForLoadState('domcontentloaded')
    await firstWindow.getByRole('button', { name: '设置' }).click()
    await firstWindow.locator('.settings-page').getByRole('button', { name: '深夜食堂' }).click()
    await expect(firstWindow.locator('.app')).toHaveAttribute('data-skin', 'night_diner')

    await firstWindow.getByRole('button', { name: '库存管理' }).click()
    await firstWindow.getByRole('button', { name: '新增物品' }).click()
    const dialog = firstWindow.getByRole('dialog', { name: '物品表单' })
    await dialog.locator('.form-row:has(> span:text-is("名称")) input').fill('重启燕麦')
    await dialog.getByRole('button', { name: '保存' }).click()
    await expect(firstWindow.getByRole('status')).toContainText('已新增物品')
    await firstApp.close()
    firstApp = undefined

    // 第二次启动：同一数据库，皮肤与库存数据都应保留
    secondApp = await launchApp(dbPath)
    const secondWindow = await secondApp.firstWindow()
    await secondWindow.waitForLoadState('domcontentloaded')
    await expect(secondWindow.locator('.app')).toHaveAttribute('data-skin', 'night_diner')
    await secondWindow.getByRole('button', { name: '库存管理' }).click()
    await expect(
      secondWindow.locator('.inventory-table tbody tr', { hasText: '重启燕麦' })
    ).toBeVisible()
    await secondApp.close()
    secondApp = undefined
  } finally {
    await firstApp?.close().catch(() => undefined)
    await secondApp?.close().catch(() => undefined)
    rmSync(tempDir, { recursive: true, force: true })
  }
})
