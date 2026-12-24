import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { initDatabase } from '@infrastructure/db'
import { createRepositories, systemClock } from '@infrastructure/createRepositories'
import type { Repositories } from '@application/repositories'
import { recommendMeal } from '@application/recommendMeal'

const databaseDir = resolve(import.meta.dirname, '../../database')
const tempDirs: string[] = []

function makeRepos(): Repositories {
  const dir = mkdtempSync(join(tmpdir(), 'mealbox-rec-'))
  tempDirs.push(dir)
  const { db } = initDatabase({ dbPath: join(dir, 'test.db'), databaseDir })
  return createRepositories(db, systemClock)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('recommendMeal 用例', () => {
  it('演示数据下给出推荐，DTO 不暴露内部打分', () => {
    const repos = makeRepos()
    const response = recommendMeal({ repos, clock: systemClock }, { scene: '随便' })
    expect(response.result.recommendations.length).toBeGreaterThan(0)
    for (const rec of response.result.recommendations) {
      expect(rec.reason[0]).toBe('库存满足')
      expect(rec.reason[rec.reason.length - 1]).toBe('7 天内没重复')
      expect(rec.calories).toBeGreaterThan(0)
      expect(Object.prototype.hasOwnProperty.call(rec, 'score')).toBe(false)
      expect(Object.prototype.hasOwnProperty.call(rec, 'missingItems')).toBe(false)
    }
    expect(response.result.repeatFallback).toBe(false)
    expect(response.result.seed).not.toBe('')
  })

  it('fixedSeed 设置后同输入结果完全一致（同 seed 同结果）', () => {
    const repos = makeRepos()
    repos.settings.set('fixed_seed', 'demo-42')
    const first = recommendMeal({ repos, clock: systemClock }, { scene: '早餐' })
    const second = recommendMeal({ repos, clock: systemClock }, { scene: '早餐' })
    expect(first.result).toEqual(second.result)
    expect(first.result.seed).toBe('demo-42')
  })

  it('场景匹配进入理由', () => {
    const repos = makeRepos()
    const response = recommendMeal({ repos, clock: systemClock }, { scene: '早餐' })
    const sandwich = response.result.recommendations.find((rec) => rec.comboId === 9)
    expect(sandwich?.reason).toContain('符合“早餐”场景')
  })

  it('场景优先：早餐 / 追剧只在带对应场景标签的菜谱中推荐', () => {
    const repos = makeRepos()
    const breakfast = recommendMeal({ repos, clock: systemClock }, { scene: '早餐' })
    const breakfastIds = breakfast.result.recommendations.map((rec) => rec.comboId)
    expect(breakfastIds.length).toBeGreaterThan(0)
    expect(breakfastIds.every((id) => id === 9 || id === 10)).toBe(true)

    const binge = recommendMeal({ repos, clock: systemClock }, { scene: '追剧' })
    const bingeIds = binge.result.recommendations.map((rec) => rec.comboId)
    expect(bingeIds.length).toBeGreaterThan(0)
    expect(bingeIds.every((id) => [1, 3, 4, 6].includes(id))).toBe(true)

    const lunch = recommendMeal({ repos, clock: systemClock }, { scene: '午餐' })
    const lunchIds = lunch.result.recommendations.map((rec) => rec.comboId)
    expect(lunchIds.length).toBeGreaterThan(0)
    expect(lunchIds.every((id) => [1, 2, 3, 4, 6, 9, 10, 11].includes(id))).toBe(true)

    const dinner = recommendMeal({ repos, clock: systemClock }, { scene: '晚餐' })
    const dinnerIds = dinner.result.recommendations.map((rec) => rec.comboId)
    expect(dinnerIds.length).toBeGreaterThan(0)
    expect(dinnerIds.every((id) => [1, 3, 5, 6, 7, 8, 10, 12].includes(id))).toBe(true)
  })

  it('7 天内确认过的菜谱被排除（推荐前查询 meal 日志）', () => {
    const repos = makeRepos()
    const first = recommendMeal({ repos, clock: systemClock }, { scene: '随便' })
    const topId = first.result.recommendations[0].comboId

    repos.logs.add({
      opType: 'meal',
      comboId: topId,
      itemId: null,
      payloadJson: '{}',
      createdAt: new Date().toISOString()
    })

    const second = recommendMeal({ repos, clock: systemClock }, { scene: '随便' })
    expect(second.result.recommendations.map((rec) => rec.comboId)).not.toContain(topId)
    // 撤销（undone=1）后恢复候选
    const log = repos.logs.getLatestActive()
    repos.logs.markUndone(log!.id)
    const third = recommendMeal({ repos, clock: systemClock }, { scene: '随便' })
    expect(third.result.recommendations.map((rec) => rec.comboId)).toContain(topId)
  })

  it('换一批排除已展示，全部展示完提示换完了', () => {
    const repos = makeRepos()
    const first = recommendMeal({ repos, clock: systemClock }, { scene: '随便' })
    const shownIds = first.result.recommendations.map((rec) => rec.comboId)

    const next = recommendMeal({ repos, clock: systemClock }, { scene: '随便', excludedComboIds: shownIds.slice(0, 1) })
    expect(next.result.recommendations.map((rec) => rec.comboId)).not.toContain(shownIds[0])
    expect(next.result.refreshExhausted).toBe(false)

    const exhausted = recommendMeal({ repos, clock: systemClock }, { scene: '随便', excludedComboIds: shownIds })
    expect(exhausted.result.recommendations).toEqual([])
    expect(exhausted.result.refreshExhausted).toBe(true)
    expect(exhausted.result.repeatFallback).toBe(false)
  })

  it('全部菜谱 7 天内吃过时返回 repeatFallback', () => {
    const repos = makeRepos()
    const base = recommendMeal({ repos, clock: systemClock }, { scene: '随便' })
    const allSatisfiable = base.result.recommendations.map((rec) => rec.comboId)
    expect(allSatisfiable.length).toBeGreaterThanOrEqual(5)

    for (const comboId of allSatisfiable) {
      repos.logs.add({
        opType: 'meal',
        comboId,
        itemId: null,
        payloadJson: '{}',
        createdAt: new Date().toISOString()
      })
    }
    const result = recommendMeal({ repos, clock: systemClock }, { scene: '随便' })
    expect(result.result.repeatFallback).toBe(true)
    expect(result.result.dedupNote).toBe('本周已吃过，按库存重新推荐')
    expect(result.result.recommendations.map((rec) => rec.comboId).sort((a, b) => a - b)).toEqual(
      [...allSatisfiable].sort((a, b) => a - b)
    )
  })

  it('缺料列表给出缺什么缺多少，过期食材单独提示', () => {
    const repos = makeRepos()
    const response = recommendMeal({ repos, clock: systemClock }, { scene: '随便' })
    const ids = response.almostReady.map((entry) => entry.comboId)

    // 虾仁缺货 → 虾仁炒蛋缺虾仁 1 个
    const shrimpEgg = response.almostReady.find((entry) => entry.comboId === 8)
    expect(shrimpEgg?.missing).toEqual([{ itemId: 10, itemName: '虾仁', missingQty: 1 }])
    // 黄瓜已过期 → 鸡胸肉沙拉 / 黄瓜拌鸡丝 只提示过期，不算缺料
    const expiredEntries = response.almostReady.filter((entry) => entry.expired.length > 0)
    expect(expiredEntries.map((entry) => entry.comboId).sort((a, b) => a - b)).toEqual([2, 11])
    for (const entry of expiredEntries) {
      expect(entry.expired).toEqual([{ itemId: 15, itemName: '黄瓜' }])
      expect(entry.missing).toEqual([])
    }
    expect(ids.length).toBeGreaterThanOrEqual(3)
  })

  it('库存清空后返回空推荐且不误报 repeatFallback', () => {
    const repos = makeRepos()
    repos.inventory.applyQuantities(
      repos.inventory.listStock().map((line) => ({ itemId: line.itemId, quantity: 0 }))
    )
    const response = recommendMeal({ repos, clock: systemClock }, { scene: '随便' })
    expect(response.result.recommendations).toEqual([])
    expect(response.result.repeatFallback).toBe(false)
    expect(response.almostReady.length).toBeGreaterThan(0)
  })

  it('推荐卡包含“所需食材与做后余量”与已看 / 剩余候选计数', () => {
    const repos = makeRepos()
    const first = recommendMeal({ repos, clock: systemClock }, { scene: '随便' })
    const rec = first.result.recommendations[0]
    expect(rec.ingredients.length).toBeGreaterThan(0)
    for (const item of rec.ingredients) {
      expect(item.requiredQty).toBeGreaterThan(0)
      expect(item.afterQty).toBe(
        Math.round((item.currentQty - item.requiredQty) * 100) / 100
      )
      expect(item.name).not.toBe('')
    }
    expect(first.result.candidateCount).toBeGreaterThanOrEqual(first.result.remainingCount)
    expect(first.result.remainingCount).toBeGreaterThanOrEqual(1)

    const shown = first.result.recommendations.map((entry) => entry.comboId)
    const next = recommendMeal({ repos, clock: systemClock }, { scene: '随便', excludedComboIds: shown })
    expect(next.result.remainingCount).toBe(first.result.remainingCount - shown.length)
  })
})
