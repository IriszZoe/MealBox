import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { initDatabase } from '@infrastructure/db'
import { createRepositories, systemClock } from '@infrastructure/createRepositories'
import type { Repositories } from '@application/repositories'
import { getStats } from '@application/stats'
import { confirmMeal } from '@application/confirmMeal'
import { wasteItem } from '@application/wasteItem'
import { undoLast } from '@application/undoLast'
import { addMissingToShopping, restockShoppingItem, getShoppingList } from '@application/shopping'

const databaseDir = resolve(import.meta.dirname, '../../database')
const tempDirs: string[] = []

function makeRepos(): Repositories {
  const dir = mkdtempSync(join(tmpdir(), 'mealbox-stats-'))
  tempDirs.push(dir)
  const { db } = initDatabase({ dbPath: join(dir, 'test.db'), databaseDir })
  return createRepositories(db, systemClock, databaseDir)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('getStats 用例', () => {
  it('空日志时返回零值与 7 天序列', () => {
    const repos = makeRepos()
    const stats = getStats({ repos, clock: systemClock }, {})
    expect(stats.days).toBe(7)
    expect(stats.overview).toMatchObject({
      mealCount: 0,
      snackCount: 0,
      fruitCount: 0,
      wasteCount: 0,
      restockCount: 0,
      totalCalories: 0,
      dailyAverageCalories: 0
    })
    expect(stats.topCombos).toEqual([])
    expect(stats.daily).toHaveLength(7)
    expect(stats.daily.every((point) => point.calories === 0)).toBe(true)
  })

  it('确认做菜 / 损耗 / 补货入库聚合后，撤销实时反映', () => {
    const repos = makeRepos()
    confirmMeal({ repos, clock: systemClock }, { comboId: 1, seed: null, scene: '早餐' })
    wasteItem({ repos, clock: systemClock }, { itemId: 30, quantity: 1, reason: '过期' })
    addMissingToShopping({ repos, clock: systemClock }, 8)
    const pendingRow = getShoppingList(repos).pending[0]
    restockShoppingItem({ repos, clock: systemClock }, pendingRow.id)

    const stats = getStats({ repos, clock: systemClock }, { days: 7 })
    expect(stats.overview.mealCount).toBe(1)
    expect(stats.overview.wasteCount).toBe(1)
    expect(stats.overview.restockCount).toBe(1)
    expect(stats.overview.totalCalories).toBeGreaterThan(0)
    expect(stats.topCombos[0]).toMatchObject({ name: '番茄炒蛋', count: 1 })
    expect(stats.topConsumedItems.map((item) => item.name)).toEqual(
      expect.arrayContaining(['鸡蛋', '番茄'])
    )
    // 补货入库不算消耗
    expect(stats.topConsumedItems.map((item) => item.name)).not.toContain('虾仁')
    expect(stats.waste).toMatchObject({ count: 1, quantity: 1 })
    expect(stats.waste.reasons).toEqual([{ reason: '过期', count: 1 }])
    expect(stats.scenes).toEqual([{ scene: '早餐', count: 1 }])
    expect(stats.daily).toHaveLength(7)
    expect(stats.daily.reduce((acc, point) => acc + point.calories, 0)).toBe(
      stats.overview.totalCalories
    )

    undoLast({ repos, clock: systemClock }) // 撤销补货入库
    const afterUndo = getStats({ repos, clock: systemClock }, { days: 30 })
    expect(afterUndo.days).toBe(30)
    expect(afterUndo.overview.restockCount).toBe(0)
    expect(afterUndo.overview.mealCount).toBe(1)
    expect(afterUndo.daily).toHaveLength(30)
  })
})
