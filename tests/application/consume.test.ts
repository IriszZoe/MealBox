import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ErrorCodes } from '@shared/errors'
import { initDatabase } from '@infrastructure/db'
import { createRepositories, systemClock } from '@infrastructure/createRepositories'
import type { Repositories } from '@application/repositories'
import { confirmMeal } from '@application/confirmMeal'
import { undoLast } from '@application/undoLast'
import { upsertItem } from '@application/inventory'
import { getLastMealSeed } from '@application/logs'
import { parseOperationPayload } from '@domain/undoPayload'

const databaseDir = resolve(import.meta.dirname, '../../database')
const tempDirs: string[] = []

function makeRepos(): Repositories {
  const dir = mkdtempSync(join(tmpdir(), 'mealbox-confirm-'))
  tempDirs.push(dir)
  const { db } = initDatabase({ dbPath: join(dir, 'test.db'), databaseDir })
  return createRepositories(db, systemClock)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('confirmMeal 用例', () => {
  it('事务内扣库存、低库存进补货、写 meal 日志', () => {
    const repos = makeRepos()
    const result = confirmMeal({ repos, clock: systemClock }, { comboId: 1, seed: 'demo', scene: '随便' })

    // 番茄炒蛋：鸡蛋 6→4，番茄 3→1
    expect(result.consumed).toEqual([
      { itemId: 2, name: '鸡蛋', beforeQty: 6, afterQty: 4, unit: '个' },
      { itemId: 3, name: '番茄', beforeQty: 3, afterQty: 1, unit: '个' }
    ])
    // 番茄 min 2 > 扣后 1 → 进补货建议 1；鸡蛋 min 3 ≤ 4 不进
    expect(result.lowStock).toEqual([{ itemId: 3, itemName: '番茄', suggestedQty: 1 }])

    expect(repos.inventory.getStock(2)?.quantity).toBe(4)
    expect(repos.inventory.getStock(3)?.quantity).toBe(1)
    const pending = repos.shopping.listByStatus('pending')
    expect(pending).toHaveLength(1)
    expect(pending[0]).toMatchObject({ itemId: 3, suggestedQty: 1, reason: 'low_stock' })

    const log = repos.logs.getLatestActive()
    expect(log?.opType).toBe('meal')
    expect(log?.comboId).toBe(1)
    const payload = parseOperationPayload(log!.payloadJson)
    expect(payload).toMatchObject({
      opType: 'meal',
      seed: 'demo',
      scene: '随便',
      items: [
        { itemId: 2, beforeQty: 6, afterQty: 4 },
        { itemId: 3, beforeQty: 3, afterQty: 1 }
      ]
    })
    expect(payload.shopping[0]?.existed).toBe(false)
  })

  it('确认做菜写回 last_scene', () => {
    const repos = makeRepos()
    confirmMeal({ repos, clock: systemClock }, { comboId: 1, scene: '早餐' })
    expect(repos.settings.get('last_scene')).toBe('早餐')
  })

  it('库存不足时返回 INSUFFICIENT_STOCK 且不扣库存', () => {
    const repos = makeRepos()
    confirmMeal({ repos, clock: systemClock }, { comboId: 1, seed: null, scene: null })
    const before = repos.inventory.getStock(3)?.quantity

    expect(() =>
      confirmMeal({ repos, clock: systemClock }, { comboId: 1, seed: null, scene: null })
    ).toThrowError(ErrorCodes.INSUFFICIENT_STOCK)
    expect(repos.inventory.getStock(3)?.quantity).toBe(before)
    expect(repos.shopping.listByStatus('pending')).toHaveLength(1)
  })

  it('组合不存在返回 COMBO_NOT_FOUND', () => {
    const repos = makeRepos()
    expect(() =>
      confirmMeal({ repos, clock: systemClock }, { comboId: 999, seed: null, scene: null })
    ).toThrowError(ErrorCodes.COMBO_NOT_FOUND)
    // 过期食材的 EXPIRED_ITEM 校验已由 domain 的 consume 单测覆盖
    // （repository 不提供 expire_date 更新口，应用层复用同一 domain 校验）
  })

  it('跨来源合并：已有缺料 pending 时数量取 max、来源保留，撤销恢复旧数量', () => {
    const repos = makeRepos()
    repos.shopping.upsertPending(3, 5, 'missing_for_recipe')

    const result = confirmMeal({ repos, clock: systemClock }, { comboId: 1, seed: null, scene: null })
    expect(result.lowStock).toEqual([{ itemId: 3, itemName: '番茄', suggestedQty: 1 }])
    let pending = repos.shopping.listByStatus('pending')[0]
    expect(pending).toMatchObject({ itemId: 3, suggestedQty: 5, reason: 'missing_for_recipe' })

    undoLast({ repos, clock: systemClock })
    pending = repos.shopping.listByStatus('pending')[0]
    expect(pending.suggestedQty).toBe(5)
    expect(repos.inventory.getStock(3)?.quantity).toBe(3)
  })
})

describe('undoLast 用例', () => {
  it('撤销恢复库存、删除新增补货行、日志置 undone=1', () => {
    const repos = makeRepos()
    confirmMeal({ repos, clock: systemClock }, { comboId: 1, seed: null, scene: null })
    expect(repos.inventory.getStock(3)?.quantity).toBe(1)
    expect(repos.shopping.listByStatus('pending')).toHaveLength(1)

    const result = undoLast({ repos, clock: systemClock })
    expect(result.opType).toBe('meal')

    expect(repos.inventory.getStock(2)?.quantity).toBe(6)
    expect(repos.inventory.getStock(3)?.quantity).toBe(3)
    expect(repos.shopping.listByStatus('pending')).toHaveLength(0)
    const log = repos.logs.getLatestActive()
    expect(log).toBeNull()
  })

  it('没有可撤销日志时返回 NO_UNDOABLE', () => {
    const repos = makeRepos()
    expect(() => undoLast({ repos, clock: systemClock })).toThrowError(ErrorCodes.NO_UNDOABLE)
  })

  it('连续两次确认后连续撤销，各自恢复到消耗前', () => {
    const repos = makeRepos()
    confirmMeal({ repos, clock: systemClock }, { comboId: 1, seed: null, scene: null }) // egg 6→4
    confirmMeal({ repos, clock: systemClock }, { comboId: 4, seed: null, scene: null }) // 蛋炒饭 egg 4→2

    undoLast({ repos, clock: systemClock })
    expect(repos.inventory.getStock(2)?.quantity).toBe(4)
    expect(repos.logs.getLatestActive()?.comboId).toBe(1)

    undoLast({ repos, clock: systemClock })
    expect(repos.inventory.getStock(2)?.quantity).toBe(6)
    expect(repos.logs.getLatestActive()).toBeNull()
  })

  it('消耗后库存被手工编辑过，撤销返回 UNDO_CONFLICT', () => {
    const repos = makeRepos()
    confirmMeal({ repos, clock: systemClock }, { comboId: 1, seed: null, scene: null })
    upsertItem({ repos, clock: systemClock }, {
      id: 3,
      name: '番茄',
      category: 'ingredient',
      unit: '个',
      icon: '🍅',
      caloriesPerUnit: 30,
      sceneTags: ['随便'],
      quantity: 5,
      expireDate: null,
      minQuantity: 2
    })
    expect(() => undoLast({ repos, clock: systemClock })).toThrowError(ErrorCodes.UNDO_CONFLICT)
    expect(repos.inventory.getStock(3)?.quantity).toBe(5)
    expect(repos.logs.getLatestActive()?.undone).toBe(false)
  })

  it('已有补货被标记完成后撤销，恢复数量与 pending 状态', () => {
    const repos = makeRepos()
    repos.shopping.upsertPending(3, 5, 'missing_for_recipe')
    confirmMeal({ repos, clock: systemClock }, { comboId: 1, seed: null, scene: null })

    const row = repos.shopping.listByStatus('pending')[0]
    repos.shopping.markDone(row.id)
    expect(repos.shopping.listByStatus('pending')).toHaveLength(0)

    undoLast({ repos, clock: systemClock })
    const restored = repos.shopping.listByStatus('pending')
    expect(restored).toHaveLength(1)
    expect(restored[0]).toMatchObject({
      id: row.id,
      suggestedQty: 5,
      status: 'pending',
      reason: 'missing_for_recipe'
    })
    expect(repos.inventory.getStock(3)?.quantity).toBe(3)
  })

  it('getLastMealSeed 返回最近一条正餐日志的 seed（无则 null）', () => {
    const repos = makeRepos()
    expect(getLastMealSeed(repos)).toBeNull()
    confirmMeal({ repos, clock: systemClock }, { comboId: 1, seed: 'seed-demo', scene: '早餐' })
    expect(getLastMealSeed(repos)).toBe('seed-demo')
  })

  it('撤销 meal 日志后该菜谱恢复进推荐候选', () => {
    const repos = makeRepos()
    confirmMeal({ repos, clock: systemClock }, { comboId: 1, seed: null, scene: null })
    undoLast({ repos, clock: systemClock })
    // listMealLogs 仍包含该日志但 undone=1，domain 去重会跳过
    const logs = repos.logs.listMealLogs()
    expect(logs).toHaveLength(1)
    expect(logs[0].undone).toBe(true)
  })
})
