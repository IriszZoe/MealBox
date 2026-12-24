import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ErrorCodes } from '@shared/errors'
import { initDatabase } from '@infrastructure/db'
import { createRepositories, systemClock } from '@infrastructure/createRepositories'
import type { Repositories } from '@application/repositories'
import { addMissingToShopping, cancelPendingShopping, getShoppingList, restockShoppingItem } from '@application/shopping'
import { undoLast } from '@application/undoLast'

const databaseDir = resolve(import.meta.dirname, '../../database')
const tempDirs: string[] = []

function makeRepos(): Repositories {
  const dir = mkdtempSync(join(tmpdir(), 'mealbox-shopping-'))
  tempDirs.push(dir)
  const { db } = initDatabase({ dbPath: join(dir, 'test.db'), databaseDir })
  return createRepositories(db, systemClock, databaseDir)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('addMissingToShopping 用例', () => {
  it('把“差一点能做”的缺料加入补货清单，来源为缺料', () => {
    const repos = makeRepos()
    // 虾仁炒蛋（combo 8）：虾仁库存 0，缺 1
    const result = addMissingToShopping({ repos, clock: systemClock }, 8)
    expect(result).toEqual({
      comboId: 8,
      added: [{ itemId: 10, itemName: '虾仁', missingQty: 1 }]
    })
    const pending = getShoppingList(repos).pending
    expect(pending).toHaveLength(1)
    expect(pending[0]).toMatchObject({
      itemId: 10,
      itemName: '虾仁',
      suggestedQty: 1,
      reason: 'missing_for_recipe'
    })
  })

  it('重复加入不产生重复行；与已有低库存 pending 合并取较大数量并保留原来源', () => {
    const repos = makeRepos()
    repos.shopping.upsertPending(10, 3, 'low_stock')
    addMissingToShopping({ repos, clock: systemClock }, 8)
    const afterFirst = getShoppingList(repos).pending
    expect(afterFirst).toHaveLength(1)
    expect(afterFirst[0]).toMatchObject({ itemId: 10, suggestedQty: 3, reason: 'low_stock' })

    addMissingToShopping({ repos, clock: systemClock }, 8)
    expect(getShoppingList(repos).pending).toHaveLength(1)
  })

  it('过期不算缺料、可做菜谱不加入、未知菜谱报 COMBO_NOT_FOUND', () => {
    const repos = makeRepos()
    // 黄瓜拌鸡丝（combo 11）：仅黄瓜过期，missing 为空
    expect(addMissingToShopping({ repos, clock: systemClock }, 11)).toEqual({ comboId: 11, added: [] })
    // 番茄炒蛋（combo 1）库存满足
    expect(addMissingToShopping({ repos, clock: systemClock }, 1)).toEqual({ comboId: 1, added: [] })
    expect(getShoppingList(repos).pending).toHaveLength(0)
    expect(() => addMissingToShopping({ repos, clock: systemClock }, 999)).toThrowError(
      ErrorCodes.COMBO_NOT_FOUND
    )
  })

  it('加入补货不写操作日志', () => {
    const repos = makeRepos()
    addMissingToShopping({ repos, clock: systemClock }, 8)
    expect(repos.logs.getLatestActive()).toBeNull()
    expect(getShoppingList(repos).pending).toHaveLength(1)
  })
})

describe('restockShoppingItem / cancelPendingShopping 用例', () => {
  it('已买到入库：事务加库存、置完成、写 restock 日志，撤销恢复库存与 pending', () => {
    const repos = makeRepos()
    addMissingToShopping({ repos, clock: systemClock }, 8)
    const row = getShoppingList(repos).pending[0]
    expect(repos.inventory.getStock(row.itemId)?.quantity).toBe(0)

    const result = restockShoppingItem({ repos, clock: systemClock }, row.id)
    expect(result).toMatchObject({ itemId: row.itemId, itemName: '虾仁', quantityAdded: 1 })
    expect(repos.inventory.getStock(row.itemId)?.quantity).toBe(1)
    const list = getShoppingList(repos)
    expect(list.pending).toHaveLength(0)
    expect(list.done[0]).toMatchObject({ id: row.id, itemId: 10, status: 'done' })
    const log = repos.logs.getLatestActive()
    expect(log?.opType).toBe('restock')

    undoLast({ repos, clock: systemClock })
    expect(repos.inventory.getStock(row.itemId)?.quantity).toBe(0)
    expect(getShoppingList(repos).pending[0]).toMatchObject({
      id: row.id,
      itemId: 10,
      suggestedQty: 1,
      status: 'pending'
    })
    expect(getShoppingList(repos).done).toHaveLength(0)
    expect(repos.logs.getLatestActive()).toBeNull()
  })

  it('取消待补货：删除 pending 行、不改库存、不写日志', () => {
    const repos = makeRepos()
    addMissingToShopping({ repos, clock: systemClock }, 8)
    const row = getShoppingList(repos).pending[0]
    const beforeQty = repos.inventory.getStock(row.itemId)?.quantity
    cancelPendingShopping(repos, row.id)
    expect(getShoppingList(repos).pending).toHaveLength(0)
    expect(repos.inventory.getStock(row.itemId)?.quantity).toBe(beforeQty)
    expect(repos.logs.getLatestActive()).toBeNull()
  })

  it('记录不存在或已完成时抛 SHOPPING_NOT_FOUND', () => {
    const repos = makeRepos()
    expect(() => restockShoppingItem({ repos, clock: systemClock }, 9999)).toThrowError(
      ErrorCodes.SHOPPING_NOT_FOUND
    )
    expect(() => cancelPendingShopping(repos, 9999)).toThrowError(ErrorCodes.SHOPPING_NOT_FOUND)
    addMissingToShopping({ repos, clock: systemClock }, 8)
    const row = getShoppingList(repos).pending[0]
    restockShoppingItem({ repos, clock: systemClock }, row.id)
    expect(() => restockShoppingItem({ repos, clock: systemClock }, row.id)).toThrowError(
      ErrorCodes.SHOPPING_NOT_FOUND
    )
    expect(() => cancelPendingShopping(repos, row.id)).toThrowError(ErrorCodes.SHOPPING_NOT_FOUND)
  })
})
