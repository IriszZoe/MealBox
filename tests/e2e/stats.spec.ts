import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launchApp } from './helpers'

test('统计页：概览、Top 列表与 7/30 天趋势', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'mealbox-e2e-stats-'))
  const dbPath = join(tempDir, 'stats.db')
  const app = await launchApp(dbPath)
  try {
    const window = await app.firstWindow()
    await window.waitForLoadState('domcontentloaded')

    await window.locator('.nav').getByRole('button', { name: '统计' }).click()
    const overview = window.getByRole('region', { name: '统计概览' })
    await expect(overview).toBeVisible()
    await expect(
      overview.locator('.stat-card', { hasText: '正餐' }).locator('.stat-value')
    ).toHaveText('0')
    await expect(
      window.getByRole('region', { name: '每日卡路里趋势' }).getByRole('img', { name: '每日卡路里折线图' })
    ).toBeVisible()

    // 记录一顿正餐后再看统计
    await window.locator('.nav').getByRole('button', { name: '正餐盲盒' }).click()
    await window.getByRole('button', { name: '今天吃什么' }).click()
    const card = window.getByRole('region', { name: '推荐卡' })
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: '确认做菜' }).click()
    await expect(window.getByRole('status')).toContainText('已扣库存')

    await window.locator('.nav').getByRole('button', { name: '统计' }).click()
    await expect(
      window.getByRole('region', { name: '统计概览' }).locator('.stat-card', { hasText: '正餐' }).locator('.stat-value')
    ).toHaveText('1')
    await expect(
      window.getByRole('region', { name: '最常做的菜' }).locator('.stats-rank-list li')
    ).toHaveCount(1)
    await expect(
      window.getByRole('region', { name: '消耗最多的食材' }).locator('.stats-rank-list li').first()
    ).toBeVisible()

    // 切到近 30 天
    await window.getByRole('group', { name: '统计时间范围' }).getByRole('button', { name: '近 30 天' }).click()
    await expect(window.getByRole('region', { name: '每日卡路里趋势' })).toContainText('最近 30 天')
  } finally {
    await app.close().catch(() => undefined)
    rmSync(tempDir, { recursive: true, force: true })
  }
})
