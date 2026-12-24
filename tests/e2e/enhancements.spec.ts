import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launchApp } from './helpers'

test('Phase 4 增强：推荐食材余量、补货状态、水果库存、记录详情与上次 seed', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'mealbox-e2e-enhance-'))
  const dbPath = join(tempDir, 'enhance.db')
  const app = await launchApp(dbPath)
  try {
    const window = await app.firstWindow()
    await window.waitForLoadState('domcontentloaded')

    // 正餐页：推荐卡食材余量、换一批计数、今天不想吃
    await window.locator('.nav').getByRole('button', { name: '正餐盲盒' }).click()
    await window.getByRole('button', { name: '今天吃什么' }).click()
    const card = window.getByRole('region', { name: '推荐卡' })
    await expect(card).toBeVisible()
    await expect(card).toContainText('已看 1 道，换一批还可看')
    await card.getByText('所需食材与做后余量').click()
    await expect(card.locator('.ingredient-list li').first()).toBeVisible()
    await card.getByRole('button', { name: '今天不想吃' }).click()
    await expect(card).toBeVisible()

    // 差一点能做：加入补货清单后显示“已在补货清单”
    const almost = window.getByRole('region', { name: '差一点能做' })
    const shrimpRow = almost.locator('.almost-item', { hasText: '虾仁炒蛋' })
    await shrimpRow.getByRole('button', { name: '加入补货清单' }).click()
    await expect(window.getByRole('status')).toContainText('已加入补货清单')
    await expect(shrimpRow).toContainText('已在补货清单')
    await expect(shrimpRow.getByRole('button', { name: '加入补货清单' })).toHaveCount(0)

    // 确认做菜产生一条正餐日志
    await card.getByRole('button', { name: '确认做菜' }).click()
    await expect(window.getByRole('status')).toContainText('已扣库存')

    // 水果页：剩余库存与候选计数
    await window.locator('.nav').getByRole('button', { name: '水果盲盒' }).click()
    await window.getByRole('button', { name: '抽个水果' }).click()
    const fruitCard = window.getByRole('region', { name: '水果卡' })
    await expect(fruitCard).toBeVisible()
    await expect(fruitCard).toContainText('剩余库存')
    await expect(fruitCard).toContainText('换一批还可看')

    // 操作记录：展开详情、类型筛选、只看可撤销
    await window.locator('.nav').getByRole('button', { name: '操作记录' }).click()
    const rows = window.locator('.logs-list .almost-item')
    await expect(rows).toHaveCount(1)
    await rows.first().getByRole('button', { name: '详情' }).click()
    await expect(rows.first().locator('.log-detail-panel')).toBeVisible()
    await expect(rows.first().locator('.log-items li').first()).toBeVisible()
    await expect(rows.first().locator('.detail-chips, .log-detail-panel .reason-chips')).toContainText(
      'seed：'
    )

    const filterRow = window.locator('.logs-page .scene-row')
    await filterRow.getByRole('button', { name: '损耗', exact: true }).click()
    await expect(window.getByText('没有符合筛选条件的记录。')).toBeVisible()
    await filterRow.getByRole('button', { name: '全部', exact: true }).click()
    await expect(rows.first()).toBeVisible()
    await window.getByLabel('只看可撤销').check()
    await expect(rows).toHaveCount(1)

    // 设置页：上次抽取 seed 填入与复制（seed 与演示数据在折叠的“演示与复现”区）
    await window.locator('.nav').getByRole('button', { name: '设置' }).click()
    await window.locator('.settings-advanced > summary').click()
    const seedCode = window.locator('.last-seed-row code')
    await expect(seedCode).toBeVisible()
    const lastSeed = (await seedCode.textContent())?.trim() ?? ''
    expect(lastSeed).not.toBe('')
    await window.getByRole('button', { name: '填入' }).click()
    await expect(window.locator('.settings-page .seed-input')).toHaveValue(lastSeed)
    await window.getByRole('button', { name: '复制' }).click()
    await expect(window.getByRole('status')).toContainText('已复制上次抽取的 seed')
  } finally {
    await app.close().catch(() => undefined)
    rmSync(tempDir, { recursive: true, force: true })
  }
})
