import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launchApp, type ElectronApp } from './helpers'

let tempDir = ''
let electronApp: ElectronApp

test.beforeAll(async () => {
  tempDir = mkdtempSync(join(tmpdir(), 'mealbox-e2e-'))
  electronApp = await launchApp(join(tempDir, 'e2e.db'))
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

test('顶栏皮肤徽章：点击即可切换皮肤并与设置页同步', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  const toggle = window.locator('.skin-picker-toggle')
  await expect(toggle).toContainText('暖阳厨房')

  await toggle.click()
  await window.getByRole('menuitemradio', { name: '清新餐桌' }).click()
  await expect(window.locator('.app')).toHaveAttribute('data-skin', 'fresh_table')
  await expect(toggle).toContainText('清新餐桌')
  await expect(window.getByRole('status')).toContainText('皮肤已切换为清新餐桌')

  // 设置页按钮选中态跟随顶栏切换；再在设置页视角用顶栏切回暖阳厨房
  await window.getByRole('button', { name: '设置' }).click()
  await expect(
    window.locator('.settings-page').getByRole('button', { name: '清新餐桌' })
  ).toHaveClass(/active/)
  await toggle.click()
  await window.getByRole('menuitemradio', { name: '暖阳厨房' }).click()
  await expect(window.locator('.app')).toHaveAttribute('data-skin', 'warm_sun')
  await expect(
    window.locator('.settings-page').getByRole('button', { name: '暖阳厨房' })
  ).toHaveClass(/active/)
  await expect(toggle).toContainText('暖阳厨房')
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

test('设置：固定种子保存后可被清空', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  await window.getByRole('button', { name: '设置' }).click()
  await window.locator('.settings-advanced > summary').click()
  await window.locator('.settings-page .seed-input').fill('demo-seed-1')
  await window.locator('.settings-page').getByRole('button', { name: '保存' }).click()
  await expect(window.getByRole('status')).toContainText('已保存固定种子')

  // 切走再回来会重新挂载并从数据库读取设置，确认不是只改了本地输入框
  await window.getByRole('button', { name: '正餐盲盒' }).click()
  await window.getByRole('button', { name: '设置' }).click()
  await window.locator('.settings-advanced > summary').click()
  await expect(window.locator('.settings-page .seed-input')).toHaveValue('demo-seed-1')

  await window.locator('.settings-page .seed-input').fill('')
  await window.locator('.settings-page').getByRole('button', { name: '保存' }).click()
  await expect(window.getByRole('status')).toContainText('已清除固定种子')

  await window.getByRole('button', { name: '正餐盲盒' }).click()
  await window.getByRole('button', { name: '设置' }).click()
  await window.locator('.settings-advanced > summary').click()
  await expect(window.locator('.settings-page .seed-input')).toHaveValue('')
})

test('差一点能做：加入补货清单、已买到入库并撤销', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  await window.getByRole('button', { name: '正餐盲盒' }).click()
  await window.getByRole('button', { name: '今天吃什么' }).click()

  const almost = window.getByRole('region', { name: '差一点能做' })
  // 需求 4.3：过期食材单独提示“已过期，请损耗”，不算缺料也不显示加入补货按钮
  // 黄瓜拌鸡丝只用过期黄瓜 + 鸡胸肉，前序用例不会消耗这两样，断言不受随机推荐影响
  const expiredRow = almost.locator('.almost-item', { hasText: '黄瓜拌鸡丝' })
  await expect(expiredRow).toContainText('黄瓜已过期，请损耗')
  await expect(expiredRow.getByRole('button', { name: '加入补货清单' })).toHaveCount(0)

  const shrimpRow = almost.locator('.almost-item', { hasText: '虾仁炒蛋' })
  await expect(shrimpRow).toContainText('缺 虾仁 × 1')
  await shrimpRow.getByRole('button', { name: '加入补货清单' }).click()
  await expect(window.getByRole('status')).toContainText('已加入补货清单')

  await window.locator('.nav').getByRole('button', { name: '补货清单' }).click()
  const pendingRow = window.locator('.almost-item', { hasText: '虾仁' })
  await expect(pendingRow).toContainText('来源：缺料')
  await pendingRow.getByRole('button', { name: /已买到，入库/ }).click()
  await expect(window.getByRole('status')).toContainText('已入库 虾仁 +1')

  await window.locator('.scene-row').getByRole('button', { name: /已完成/ }).click()
  await expect(window.locator('.almost-item', { hasText: '虾仁' })).toContainText('已完成')

  // 撤销入库：补货行回到待补货、库存回退，操作摘要显示补货入库
  await expect(window.locator('.undo-sub')).toContainText('补货入库 虾仁')
  await window.getByRole('button', { name: '撤销最近一次' }).click()
  await expect(window.getByRole('status')).toContainText('已撤销最近一次操作')
  await window.locator('.scene-row').getByRole('button', { name: /待补货/ }).click()
  await expect(window.locator('.almost-item', { hasText: '虾仁' })).toContainText('来源：缺料')
})

test('操作记录：在当前页使用顶栏撤销后状态即时刷新', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  await window.getByRole('button', { name: '水果盲盒' }).click()
  await window.getByRole('button', { name: '抽个水果' }).click()
  const card = window.getByRole('region', { name: '水果卡' })
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: '确认吃掉' }).click()
  await expect(window.getByRole('status')).toContainText('已扣库存')

  await window.getByRole('button', { name: '操作记录' }).click()
  const firstRow = window.locator('.logs-list .almost-item').first()
  await expect(firstRow).toContainText('可撤销')
  await window.getByRole('button', { name: '撤销最近一次' }).click()
  await expect(window.getByRole('status')).toContainText('已撤销最近一次操作')
  // 不离开操作记录页，列表状态应即时刷新为“已撤销”
  await expect(firstRow).toContainText('已撤销')
})

test('水果盲盒：结果卡可直接损耗并撤销', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  await window.getByRole('button', { name: '水果盲盒' }).click()
  await window.getByRole('button', { name: '抽个水果' }).click()
  const card = window.getByRole('region', { name: '水果卡' })
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: '损耗' }).click()

  const dialog = window.getByRole('dialog', { name: '损耗弹窗' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: '确认损耗' }).click()
  await expect(window.getByRole('status')).toContainText('已损耗')

  await window.getByRole('button', { name: '撤销最近一次' }).click()
  await expect(window.getByRole('status')).toContainText('已撤销最近一次操作')
})

test('库存管理：新增物品（含场景标签）并编辑', async () => {
  const window = await electronApp.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  await window.getByRole('button', { name: '库存管理' }).click()
  await window.getByRole('button', { name: '新增物品' }).click()

  const dialog = window.getByRole('dialog', { name: '物品表单' })
  await expect(dialog).toBeVisible()
  await dialog.locator('.form-row:has(> span:text-is("名称")) input').fill('测试燕麦')
  await dialog.locator('.form-row:has(> span:text-is("图标")) input').fill('🥣')
  await dialog.locator('.form-row:has(> span:text-is("单位")) input').fill('份')
  await dialog.locator('.form-row:has(> span:text-is("数量")) input').fill('2')
  await dialog.locator('.form-row:has(> span:text-is("最低库存")) input').fill('1')
  await dialog
    .locator('.form-row:has(> span:text-is("场景标签"))')
    .getByRole('button', { name: '早餐' })
    .click()
  await dialog.getByRole('button', { name: '保存' }).click()
  await expect(window.getByRole('status')).toContainText('已新增物品')

  const row = window.locator('.inventory-table tbody tr', { hasText: '测试燕麦' })
  await expect(row).toContainText('2 份')
  await row.getByRole('button', { name: '编辑' }).click()

  const editDialog = window.getByRole('dialog', { name: '物品表单' })
  await expect(
    editDialog
      .locator('.form-row:has(> span:text-is("场景标签"))')
      .getByRole('button', { name: '早餐' })
  ).toHaveClass(/active/)
  await editDialog.locator('.form-row:has(> span:text-is("数量")) input').fill('5')
  await editDialog.getByRole('button', { name: '保存' }).click()
  await expect(window.getByRole('status')).toContainText('已保存修改')
  await expect(row).toContainText('5 份')
})
