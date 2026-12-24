import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launchApp, type ElectronApp } from './helpers'

test('中英文切换：界面文案切换并持久化', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'mealbox-e2e-i18n-'))
  const dbPath = join(tempDir, 'i18n.db')
  let app: ElectronApp = await launchApp(dbPath)
  try {
    let window = await app.firstWindow()
    await window.waitForLoadState('domcontentloaded')
    await expect(window.locator('.nav').getByRole('button', { name: '正餐盲盒' })).toBeVisible()

    await window.locator('.lang-picker-toggle').click()
    await window.getByRole('menuitemradio', { name: 'English' }).click()
    await expect(window.locator('.nav').getByRole('button', { name: 'Meal Box' })).toBeVisible()
    await expect(window.getByRole('button', { name: 'Undo last' })).toBeVisible()

    await window.locator('.nav').getByRole('button', { name: 'Settings' }).click()
    await expect(window.locator('.settings-page h3').first()).toHaveText('Table skin')
    await expect(
      window.locator('.settings-page').getByRole('button', { name: 'Warm Kitchen', exact: true })
    ).toBeVisible()
    await expect(window.locator('.settings-advanced > summary')).toContainText(
      'Demo & reproducibility'
    )
    await window.locator('.settings-advanced > summary').click()
    await expect(window.getByRole('button', { name: 'Re-import demo data' })).toBeVisible()

    await window.locator('.nav').getByRole('button', { name: 'Stats' }).click()
    await expect(window.getByRole('region', { name: 'Overview' })).toBeVisible()

    // 重启后语言持久化
    await app.close()
    app = await launchApp(dbPath)
    window = await app.firstWindow()
    await window.waitForLoadState('domcontentloaded')
    await expect(window.locator('.nav').getByRole('button', { name: 'Meal Box' })).toBeVisible()

    // 切回中文
    await window.locator('.lang-picker-toggle').click()
    await window.getByRole('menuitemradio', { name: '中文' }).click()
    await expect(window.locator('.nav').getByRole('button', { name: '正餐盲盒' })).toBeVisible()
  } finally {
    await app.close().catch(() => undefined)
    rmSync(tempDir, { recursive: true, force: true })
  }
})
