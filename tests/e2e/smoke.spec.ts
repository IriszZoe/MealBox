import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'

let tempDir = ''
let electronApp: Awaited<ReturnType<typeof electron.launch>>

test.beforeAll(async () => {
  tempDir = mkdtempSync(join(tmpdir(), 'mealbox-e2e-'))
  electronApp = await electron.launch({
    args: ['.'],
    env: {
      ...process.env,
      MEALBOX_DB_PATH: join(tempDir, 'e2e.db')
    }
  })
})

test.afterAll(async () => {
  await electronApp.close()
  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true })
  }
})

test('启动后显示项目名、slogan 与左侧导航', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')

  await expect(window).toHaveTitle(/开饭盲盒/)
  await expect(window.getByText('今天吃什么，开一盒就知道。')).toBeVisible()

  for (const label of ['正餐盲盒', '水果盲盒', '库存管理', '补货清单', '操作记录', '设置']) {
    await expect(window.getByRole('button', { name: label })).toBeVisible()
  }

  await window.getByRole('button', { name: '库存管理' }).click()
  await expect(window.getByRole('heading', { name: '库存管理' })).toBeVisible()
})
