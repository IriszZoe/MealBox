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

test('正餐盲盒：点今天吃什么得到推荐卡与理由', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  await window.getByRole('button', { name: '库存管理' }).click()
  await window.getByRole('button', { name: '正餐盲盒' }).click()

  await window.getByRole('button', { name: '今天吃什么' }).click()

  const card = window.getByRole('region', { name: '推荐卡' })
  await expect(card).toBeVisible()
  await expect(card.locator('.calorie-badge')).toContainText('kcal')
  await expect(card.locator('.reason-chip').first()).toBeVisible()
  await expect(card.getByRole('button', { name: '换一批' })).toBeEnabled()
  await expect(window.getByRole('region', { name: '差一点能做' })).toBeVisible()
})

test('正餐盲盒：换一批切换推荐且不重复', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  // 不依赖上一用例停留的页面，自己导航到正餐盲盒
  await window.getByRole('button', { name: '库存管理' }).click()
  await window.getByRole('button', { name: '正餐盲盒' }).click()
  await window.getByRole('button', { name: '今天吃什么' }).click()
  await expect(window.getByRole('region', { name: '推荐卡' })).toBeVisible()
  const firstName = await window.locator('.recommend-name').textContent()

  await window.getByRole('button', { name: '换一批' }).click()
  const card = window.getByRole('region', { name: '推荐卡' })
  await expect(card).toBeVisible()
  await expect(window.locator('.recommend-name')).not.toHaveText(firstName ?? '')
})

test('正餐盲盒：确认做菜扣库存弹彩蛋，彩蛋可换一批与确认吃掉，可撤销', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  await window.getByRole('button', { name: '库存管理' }).click()
  await window.getByRole('button', { name: '正餐盲盒' }).click()
  await window.getByRole('button', { name: '今天吃什么' }).click()
  await expect(window.getByRole('region', { name: '推荐卡' })).toBeVisible()

  await window.getByRole('button', { name: '确认做菜' }).click()
  await expect(window.getByRole('status')).toContainText('已扣库存')
  await expect(window.getByText('要不要来个餐后彩蛋？')).toBeVisible()

  await window.getByRole('button', { name: '来一个' }).click()
  const eggCard = window.getByRole('region', { name: '彩蛋推荐' })
  await expect(eggCard).toBeVisible()
  const firstSnack = await window.locator('.egg-card .recommend-name').textContent()

  await eggCard.getByRole('button', { name: '换一批' }).click()
  await expect(eggCard).toBeVisible()
  await expect(window.locator('.egg-card .recommend-name')).not.toHaveText(firstSnack ?? '')

  await eggCard.getByRole('button', { name: '确认吃掉' }).click()
  await expect(window.getByRole('status')).toContainText('已扣库存，享受你的彩蛋吧')
  await expect(window.getByRole('region', { name: '彩蛋推荐' })).toBeHidden()

  await window.getByRole('button', { name: '撤销最近一次' }).click()
  await expect(window.getByRole('status')).toContainText('已撤销最近一次操作')
})
