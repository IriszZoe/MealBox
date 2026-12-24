import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launchApp } from './helpers'

test('提醒徽章、库存筛选搜索与一键损耗过期（可撤销）', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'mealbox-e2e-inventory-'))
  const dbPath = join(tempDir, 'inventory.db')
  const app = await launchApp(dbPath)
  try {
    const window = await app.firstWindow()
    await window.waitForLoadState('domcontentloaded')

    // 顶栏提醒徽章：seed 有已过期 / 临期 / 低库存物品，总数大于 0，点击进入库存页
    const badge = window.locator('.alert-badge')
    await expect(badge).toHaveClass(/has-alerts/)
    await expect(window.locator('.alert-count')).toHaveText(/^[1-9]\d*$/)
    await badge.click()
    const alertPanel = window.locator('.alert-panel')
    await expect(alertPanel).toBeVisible()
    await expect(alertPanel).toContainText('已过期')
    await expect(alertPanel).toContainText('黄瓜')
    await alertPanel.getByRole('button', { name: '查看库存' }).click()
    await expect(window.locator('.inventory-table')).toBeVisible()

    // 状态 chips：已过期筛选只显示过期行，再点一次清除
    const expiredChip = window.locator('.alert-chips').getByRole('button', { name: /已过期 \d+/ })
    await expiredChip.click()
    const rows = window.locator('.inventory-table tbody tr')
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('黄瓜')
    await expiredChip.click()
    await expect(rows.nth(1)).toBeVisible()

    // 低库存筛选
    const lowStockChip = window.locator('.alert-chips').getByRole('button', { name: /低库存 \d+/ })
    await lowStockChip.click()
    await expect(window.locator('.inventory-table tbody tr', { hasText: '土豆' })).toBeVisible()
    await lowStockChip.click()

    // 搜索名称 / 场景标签
    const search = window.getByRole('searchbox', { name: '搜索库存' })
    await search.fill('黄瓜')
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('黄瓜')
    await search.fill('')
    await expect(rows.first()).not.toHaveText('')

    // 排序切换可用
    await window.getByLabel('排序方式').selectOption('name')
    await expect(window.getByLabel('排序方式')).toHaveValue('name')

    // 一键损耗全部过期：确认弹窗 → 写一条可撤销日志 → 撤销恢复库存
    window.once('dialog', (dialog) => void dialog.accept())
    await window.getByRole('button', { name: /一键损耗全部过期/ }).click()
    await expect(window.getByRole('status')).toContainText('已损耗 2 件过期物品')

    const cucumberRow = window.locator('.inventory-table tbody tr', { hasText: '黄瓜' })
    await expect(cucumberRow).toContainText('0 根')

    const undoButton = window.getByRole('button', { name: '撤销最近一次' })
    await expect(window.locator('.undo-sub')).toContainText('损耗 2 件')
    await undoButton.click()
    await expect(window.getByRole('status')).toContainText('已撤销最近一次操作')
    await expect(cucumberRow).toContainText('1 根')
  } finally {
    await app.close().catch(() => undefined)
    rmSync(tempDir, { recursive: true, force: true })
  }
})
