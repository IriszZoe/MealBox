import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launchApp } from './helpers'

test('重新导入演示数据后恢复默认皮肤并清掉新增物品', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'mealbox-e2e-reset-'))
  const dbPath = join(tempDir, 'reset.db')
  const app = await launchApp(dbPath)
  try {
    const window = await app.firstWindow()
    await window.waitForLoadState('domcontentloaded')

    // 先改皮肤并新增物品，重置后都应还原
    await window.getByRole('button', { name: '设置' }).click()
    await window.locator('.settings-page').getByRole('button', { name: '深夜食堂' }).click()
    await expect(window.locator('.app')).toHaveAttribute('data-skin', 'night_diner')

    await window.getByRole('button', { name: '库存管理' }).click()
    await window.getByRole('button', { name: '新增物品' }).click()
    const dialog = window.getByRole('dialog', { name: '物品表单' })
    await dialog.locator('.form-row:has(> span:text-is("名称")) input').fill('重置前物品')
    await dialog.getByRole('button', { name: '保存' }).click()
    await expect(window.getByRole('status')).toContainText('已新增物品')

    await window.getByRole('button', { name: '设置' }).click()
    await window.locator('.settings-advanced > summary').click()
    window.once('dialog', (dialogEvent) => void dialogEvent.accept())
    await window.locator('.settings-page').getByRole('button', { name: '重新导入演示数据' }).click()
    await expect(window.getByRole('status')).toContainText('已重新导入演示数据')
    await expect(window.locator('.app')).toHaveAttribute('data-skin', 'warm_sun')
    await expect(
      window.locator('.settings-page').getByRole('button', { name: '暖阳厨房' })
    ).toHaveClass(/active/)

    await window.getByRole('button', { name: '库存管理' }).click()
    await expect(window.locator('.inventory-table tbody tr', { hasText: '重置前物品' })).toHaveCount(0)
    await expect(window.locator('.inventory-table tbody tr', { hasText: '鸡胸肉' })).toBeVisible()
  } finally {
    await app.close().catch(() => undefined)
    rmSync(tempDir, { recursive: true, force: true })
  }
})
