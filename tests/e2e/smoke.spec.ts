import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'

let tempDir = ''
let electronApp: Awaited<ReturnType<typeof electron.launch>>

test.beforeAll(async () => {
  tempDir = mkdtempSync(join(tmpdir(), 'mealbox-e2e-'))
  const cursorSize = process.env.MEALBOX_CURSOR_SIZE?.trim() || '16'
  electronApp = await electron.launch({
    args: [...(process.env.WAYLAND_DISPLAY ? ['--ozone-platform=wayland'] : []), '.'],
    env: {
      ...process.env,
      XCURSOR_SIZE: cursorSize,
      WAYLAND_CURSOR_SIZE: cursorSize,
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
  await expect(window.getByRole('button', { name: '新增物品' })).toBeVisible()
  await expect(window.locator('.inventory-table')).toBeVisible()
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

test('水果盲盒：抽取、确认吃掉并撤销', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  await window.getByRole('button', { name: '水果盲盒' }).click()
  await window.getByRole('button', { name: '抽个水果' }).click()

  const card = window.getByRole('region', { name: '水果卡' })
  await expect(card).toBeVisible()
  await expect(card.locator('.calorie-badge')).toContainText('kcal')

  await card.getByRole('button', { name: '确认吃掉' }).click()
  await expect(window.getByRole('status')).toContainText('已扣库存')

  await window.getByRole('button', { name: '撤销最近一次' }).click()
  await expect(window.getByRole('status')).toContainText('已撤销最近一次操作')
})

test('库存管理：状态标签、损耗并撤销', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  await window.getByRole('button', { name: '库存管理' }).click()
  await expect(window.locator('.inventory-table')).toBeVisible()
  // 演示数据预埋的过期黄瓜与临期鸡胸肉标签
  await expect(window.locator('.inventory-table .expired-tag').first()).toBeVisible()

  // 损耗一行：切到水果 Tab，找到香蕉行点损耗，默认数量 1 确认
  await window.locator('.inventory-page').getByRole('button', { name: '水果', exact: true }).click()
  const bananaRow = window.locator('.inventory-table tbody tr', { hasText: '香蕉' })
  await bananaRow.getByRole('button', { name: '损耗' }).click()
  const dialog = window.getByRole('dialog', { name: '损耗弹窗' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: '确认损耗' }).click()
  await expect(window.getByRole('status')).toContainText('已损耗 香蕉')

  await window.getByRole('button', { name: '撤销最近一次' }).click()
  await expect(window.getByRole('status')).toContainText('已撤销最近一次操作')
})

test('设置：切换皮肤即时生效', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  await window.getByRole('button', { name: '设置' }).click()

  await window.locator('.settings-page').getByRole('button', { name: '清新餐桌' }).click()
  await expect(window.locator('.app')).toHaveAttribute('data-skin', 'fresh_table')

  await window.locator('.settings-page').getByRole('button', { name: '暖阳厨房' }).click()
  await expect(window.locator('.app')).toHaveAttribute('data-skin', 'warm_sun')
})

test('自绘标题栏：最小化 / 最大化还原 / 关闭按钮可用', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  const bar = window.locator('.window-bar')
  await expect(bar.getByRole('button', { name: '最小化' })).toBeVisible()
  await expect(bar.getByRole('button', { name: '关闭' })).toBeVisible()

  // 最大化后窗口真实进入最大化，按钮切为“还原”；再点恢复原状
  await bar.getByRole('button', { name: '最大化' }).click()
  await expect(bar.getByRole('button', { name: '还原' })).toBeVisible()
  await expect
    .poll(() =>
      electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isMaximized() ?? false)
    )
    .toBe(true)

  await bar.getByRole('button', { name: '还原' }).click()
  await expect(bar.getByRole('button', { name: '最大化' })).toBeVisible()
  await expect
    .poll(() =>
      electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isMaximized() ?? false)
    )
    .toBe(false)

  // 最小化后主进程进入最小化状态；由主进程恢复，避免影响应用收尾
  await bar.getByRole('button', { name: '最小化' }).click()
  await expect
    .poll(() =>
      electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isMinimized() ?? false)
    )
    .toBe(true)
  await electronApp.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    w?.restore()
    w?.show()
  })
  await expect
    .poll(() =>
      electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isMinimized() ?? true)
    )
    .toBe(false)
})
