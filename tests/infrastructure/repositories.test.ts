import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { initDatabase } from '@infrastructure/db'
import { createRepositories } from '@infrastructure/createRepositories'
import type { Clock, Repositories } from '@application/repositories'
import { addDays, toLocalDateStr } from '@domain/time'

const databaseDir = resolve(import.meta.dirname, '../../database')
const tempDirs: string[] = []

/** 固定时钟：2026-06-10T12:00:00Z */
const FIXED_CLOCK: Clock = { now: () => new Date('2026-06-10T12:00:00.000Z') }

function makeRepos(clock?: Clock): Repositories {
  const dir = mkdtempSync(join(tmpdir(), 'mealbox-repos-'))
  tempDirs.push(dir)
  const { db } = initDatabase({ dbPath: join(dir, 'test.db'), databaseDir })
  return createRepositories(db, clock)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('items repository', () => {
  it('listItems 返回 domain 输入用物品信息，保留卡路里字段', () => {
    const repos = makeRepos()
    const items = repos.items.listItems()
    expect(items).toHaveLength(34)
    const egg = items.find((item) => item.id === 2)
    expect(egg).toMatchObject({ name: '鸡蛋', category: 'ingredient', caloriesPerUnit: 70, icon: '🥚' })
    expect(repos.items.listItems().every((item) => typeof item.name === 'string')).toBe(true)
  })
})

describe('settings repository', () => {
  it('读取 seed 默认值并可写入回读', () => {
    const repos = makeRepos()
    expect(repos.settings.get('skin')).toBe('warm_sun')
    expect(repos.settings.get('fixed_seed')).toBe('')
    expect(repos.settings.get('missing_key')).toBeNull()

    repos.settings.set('skin', 'fresh_table')
    repos.settings.set('fixed_seed', ' demo ')
    expect(repos.settings.get('skin')).toBe('fresh_table')
    expect(repos.settings.get('fixed_seed')).toBe(' demo ')
  })
})

describe('inventory repository', () => {
  it('listStock 返回全部库存行，getStock 按 item 读取', () => {
    const repos = makeRepos()
    const stock = repos.inventory.listStock()
    expect(stock).toHaveLength(34)
    const egg = repos.inventory.getStock(2)
    expect(egg).toEqual({ itemId: 2, quantity: 6, expireDate: expect.any(String), minQuantity: 3 })
    expect(repos.inventory.getStock(999)).toBeNull()
  })

  it('applyQuantities 扣减库存并刷新 updated_at', () => {
    const repos = makeRepos()
    const before = repos.inventory.getStock(2)
    repos.inventory.applyQuantities([{ itemId: 2, quantity: 3 }])
    const after = repos.inventory.getStock(2)
    expect(after?.quantity).toBe(3)
    expect(after?.minQuantity).toBe(before?.minQuantity)
  })

  it('时间戳来自注入时钟，不受 SQL now 影响', () => {
    const repos = makeRepos(FIXED_CLOCK)
    repos.inventory.applyQuantities([{ itemId: 2, quantity: 3 }])
    const inventoryRow = repos.inventory.listInventory().find((row) => row.id === 2)
    expect(inventoryRow?.updatedAt).toBe('2026-06-10T12:00:00.000Z')

    const entry = repos.shopping.upsertPending(5, 1, 'low_stock')
    const pending = repos.shopping.listByStatus('pending').find((row) => row.id === entry.id)
    expect(pending?.createdAt).toBe('2026-06-10T12:00:00.000Z')
    expect(pending?.updatedAt).toBe('2026-06-10T12:00:00.000Z')

    repos.favorites.toggleFavorite(7)
    expect(repos.inventory.listInventory().find((row) => row.id === 7)?.favorite).toBe(true)
  })

  it('listInventory 组装 item + inventory + favorite', () => {
    const repos = makeRepos()
    const rows = repos.inventory.listInventory()
    expect(rows).toHaveLength(34)
    const egg = rows.find((row) => row.id === 2)
    expect(egg).toMatchObject({
      name: '鸡蛋',
      category: 'ingredient',
      caloriesPerUnit: 70,
      sceneTags: ['早餐', '加班', '待客'],
      quantity: 6,
      favorite: true
    })
    const potato = rows.find((row) => row.id === 5)
    expect(potato?.favorite).toBe(false)
  })
})

describe('combo repository', () => {
  it('listByType 按类型过滤并装配用料', () => {
    const repos = makeRepos()
    const recipes = repos.combos.listByType('recipe')
    expect(recipes).toHaveLength(12)
    const tomatoEgg = recipes.find((combo) => combo.id === 1)
    expect(tomatoEgg?.name).toBe('番茄炒蛋')
    expect(tomatoEgg?.sceneTags).toEqual(['随便', '待客', '加班', '追剧', '午餐', '晚餐'])
    expect(tomatoEgg?.stepsText).toContain('番茄切块')
    expect(tomatoEgg?.stepsText).toContain('\n')
    expect(tomatoEgg?.stepsText).not.toContain('\\n')
    expect(tomatoEgg?.items).toEqual([
      { itemId: 2, requiredQty: 2 },
      { itemId: 3, requiredQty: 2 }
    ])
    expect(repos.combos.listByType('snack_pack')).toHaveLength(4)
    expect(repos.combos.listByType('fruit_pack')).toHaveLength(2)
  })

  it('getWithItems 不存在返回 null', () => {
    const repos = makeRepos()
    expect(repos.combos.getWithItems(1)?.name).toBe('番茄炒蛋')
    expect(repos.combos.getWithItems(999)).toBeNull()
  })
})

describe('shopping list repository', () => {
  it('upsertPending 首次新增，重复调用更新建议数量不重复插入', () => {
    const repos = makeRepos()
    const first = repos.shopping.upsertPending(5, 1, 'low_stock')
    expect(first).toEqual({ id: first.id, existed: false, oldStatus: null, oldSuggestedQty: null })

    const second = repos.shopping.upsertPending(5, 2, 'low_stock')
    expect(second.existed).toBe(true)
    expect(second.id).toBe(first.id)
    expect(second.oldStatus).toBe('pending')
    expect(second.oldSuggestedQty).toBe(1)

    expect(repos.shopping.listByStatus('pending')).toHaveLength(1)
    expect(repos.shopping.listByStatus('pending')[0]).toMatchObject({ itemId: 5, suggestedQty: 2, reason: 'low_stock' })
  })

  it('跨来源合并取 max 且 reason 保留原值（决策 1.12）', () => {
    const repos = makeRepos()
    // 先缺料建议 5，再低库存建议 1 → 数量保持 5，来源仍是缺料
    repos.shopping.upsertPending(10, 5, 'missing_for_recipe')
    repos.shopping.upsertPending(10, 1, 'low_stock')
    let row = repos.shopping.listByStatus('pending')[0]
    expect(row).toMatchObject({ itemId: 10, suggestedQty: 5, reason: 'missing_for_recipe' })

    // 反向：先低库存 3，再缺料 5 → 数量 5，来源仍是低库存
    repos.shopping.upsertPending(19, 3, 'low_stock')
    repos.shopping.upsertPending(19, 5, 'missing_for_recipe')
    row = repos.shopping.listByStatus('pending').find((item) => item.itemId === 19)!
    expect(row).toMatchObject({ itemId: 19, suggestedQty: 5, reason: 'low_stock' })
  })

  it('restorePending / remove 支撑撤销恢复', () => {
    const repos = makeRepos()
    const updated = repos.shopping.upsertPending(5, 2, 'low_stock') // 第二次 upsert，oldSuggestedQty=1
    repos.shopping.restorePending(updated.id, updated.oldSuggestedQty ?? 1, 'pending')
    expect(repos.shopping.listByStatus('pending')[0].suggestedQty).toBe(1)

    const inserted = repos.shopping.upsertPending(19, 2, 'low_stock')
    expect(inserted.existed).toBe(false)
    repos.shopping.remove(inserted.id)
    expect(repos.shopping.listByStatus('pending').some((item) => item.itemId === 19)).toBe(false)
  })

  it('markDone 移入已完成，不物理删除', () => {
    const repos = makeRepos()
    const entry = repos.shopping.upsertPending(27, 1, 'low_stock')
    repos.shopping.markDone(entry.id)
    expect(repos.shopping.listByStatus('pending')).toHaveLength(0)
    const done = repos.shopping.listByStatus('done')
    expect(done).toHaveLength(1)
    expect(done[0]).toMatchObject({ id: entry.id, status: 'done', itemName: '牛奶' })
  })

  it('不同 item 各自独立 pending 行', () => {
    const repos = makeRepos()
    repos.shopping.upsertPending(5, 1, 'low_stock')
    repos.shopping.upsertPending(19, 2, 'missing_for_recipe')
    const pending = repos.shopping.listByStatus('pending')
    expect(pending.map((row) => row.itemId).sort((a, b) => a - b)).toEqual([5, 19])
  })
})

describe('log repository', () => {
  it('add 写入日志并返回，getLatestActive 取最新未撤销', () => {
    const repos = makeRepos()
    const first = repos.logs.add({
      opType: 'meal',
      comboId: 1,
      itemId: null,
      payloadJson: '{"items":[]}',
      createdAt: '2026-06-10T12:00:00.000Z'
    })
    const second = repos.logs.add({
      opType: 'fruit',
      comboId: null,
      itemId: 12,
      payloadJson: '{"items":[]}',
      createdAt: '2026-06-10T13:00:00.000Z'
    })
    expect(first.id).toBeLessThan(second.id)
    expect(repos.logs.getLatestActive()?.id).toBe(second.id)
  })

  it('listMealLogs 返回全部 meal 日志（含 undone），去重过滤交给 domain', () => {
    const repos = makeRepos()
    repos.logs.add({ opType: 'meal', comboId: 1, itemId: null, payloadJson: '{}', createdAt: '2026-06-10T12:00:00.000Z' })
    repos.logs.add({ opType: 'meal', comboId: 2, itemId: null, payloadJson: '{}', createdAt: '2026-05-01T12:00:00.000Z' })
    repos.logs.add({ opType: 'snack', comboId: 3, itemId: null, payloadJson: '{}', createdAt: '2026-06-10T12:00:00.000Z' })
    repos.logs.add({ opType: 'meal', comboId: 4, itemId: null, payloadJson: '{}', createdAt: '2026-06-10T12:00:00.000Z' })
    repos.logs.markUndone(4)

    const logs = repos.logs.listMealLogs()
    expect(logs).toHaveLength(3)
    expect(logs.map((log) => log.comboId).sort((a, b) => a - b)).toEqual([1, 2, 4])
    expect(logs.find((log) => log.comboId === 4)?.undone).toBe(true)
    expect(logs.find((log) => log.comboId === 1)?.createdAt).toBe('2026-06-10T12:00:00.000Z')
  })

  it('markUndone 后 getLatestActive 回退到上一条', () => {
    const repos = makeRepos()
    const first = repos.logs.add({ opType: 'meal', comboId: 1, itemId: null, payloadJson: '{}', createdAt: '2026-06-10T12:00:00.000Z' })
    const second = repos.logs.add({ opType: 'fruit', comboId: null, itemId: 12, payloadJson: '{}', createdAt: '2026-06-10T13:00:00.000Z' })
    repos.logs.markUndone(second.id)
    expect(repos.logs.getLatestActive()?.id).toBe(first.id)
  })
})

describe('favorite repository', () => {
  it('seed 预置 3 个偏爱，toggle 可切换', () => {
    const repos = makeRepos()
    expect(repos.favorites.listFavoriteIds()).toEqual([2, 20, 30])

    expect(repos.favorites.toggleFavorite(5)).toBe(true)
    expect(repos.favorites.listFavoriteIds()).toEqual([2, 5, 20, 30])

    expect(repos.favorites.toggleFavorite(5)).toBe(false)
    expect(repos.favorites.listFavoriteIds()).toEqual([2, 20, 30])
  })
})

describe('事务', () => {
  it('事务内多步写入全部生效', () => {
    const repos = makeRepos()
    repos.transaction.run(() => {
      repos.inventory.applyQuantities([{ itemId: 2, quantity: 1 }])
      repos.shopping.upsertPending(2, 2, 'low_stock')
      repos.logs.add({ opType: 'meal', comboId: 1, itemId: null, payloadJson: '{}', createdAt: '2026-06-10T12:00:00.000Z' })
    })
    expect(repos.inventory.getStock(2)?.quantity).toBe(1)
    expect(repos.shopping.listByStatus('pending')).toHaveLength(1)
    expect(repos.logs.getLatestActive()?.opType).toBe('meal')
  })

  it('事务内抛错全部回滚', () => {
    const repos = makeRepos()
    const before = repos.inventory.getStock(2)?.quantity
    expect(() =>
      repos.transaction.run(() => {
        repos.inventory.applyQuantities([{ itemId: 2, quantity: 1 }])
        repos.shopping.upsertPending(2, 2, 'low_stock')
        throw new Error('boom')
      })
    ).toThrowError('boom')
    expect(repos.inventory.getStock(2)?.quantity).toBe(before)
    expect(repos.shopping.listByStatus('pending')).toHaveLength(0)
    expect(repos.logs.getLatestActive()).toBeNull()
  })
})

describe('演示数据校验', () => {
  it('各表规模符合 docs/database.md 第 4 节', () => {
    const repos = makeRepos()
    expect(repos.inventory.listInventory()).toHaveLength(34)
    expect(repos.combos.listByType('recipe')).toHaveLength(12)
    expect(repos.combos.listByType('snack_pack')).toHaveLength(4)
    expect(repos.combos.listByType('fruit_pack')).toHaveLength(2)
    expect(repos.favorites.listFavoriteIds()).toEqual([2, 20, 30])
    expect(repos.settings.get('skin')).toBe('warm_sun')
    expect(repos.settings.get('fixed_seed')).toBe('')
    expect(repos.settings.get('last_scene')).toBe('随便')
  })

  it('预埋场景：临期 / 过期 / 缺货 / 低库存', () => {
    const repos = makeRepos()
    const today = toLocalDateStr(new Date())
    const stockById = new Map(repos.inventory.listStock().map((line) => [line.itemId, line]))

    // 临期：鸡胸肉(id 1) 今天+2 天
    expect(stockById.get(1)?.expireDate).toBe(addDays(today, 2))
    // 已过期：黄瓜(id 15)、猕猴桃(id 34) 昨天
    expect(stockById.get(15)?.expireDate).toBe(addDays(today, -1))
    expect(stockById.get(34)?.expireDate).toBe(addDays(today, -1))
    // 缺货：虾仁(id 10)、草莓(id 32) quantity = 0
    expect(stockById.get(10)?.quantity).toBe(0)
    expect(stockById.get(32)?.quantity).toBe(0)
    // 低库存：土豆(id 5) quantity 1 < min 2
    expect(stockById.get(5)).toMatchObject({ quantity: 1, minQuantity: 2 })
  })

  it('每个菜谱用料 2~5 个且引用有效物品', () => {
    const repos = makeRepos()
    const itemIds = new Set(repos.inventory.listInventory().map((row) => row.id))
    for (const combo of repos.combos.listByType('recipe')) {
      expect(combo.items.length).toBeGreaterThanOrEqual(2)
      expect(combo.items.length).toBeLessThanOrEqual(5)
      for (const line of combo.items) {
        expect(itemIds.has(line.itemId)).toBe(true)
        expect(line.requiredQty).toBeGreaterThan(0)
      }
    }
  })

  it('schema CHECK 约束拒绝负库存与非正数量', () => {
    // 与底层 db 关联：通过 initDatabase 重建一个库验证约束
    const dir = mkdtempSync(join(tmpdir(), 'mealbox-check-'))
    tempDirs.push(dir)
    const { db } = initDatabase({ dbPath: join(dir, 'check.db'), databaseDir })
    expect(() =>
      db.prepare('UPDATE inventory SET quantity = ? WHERE item_id = 2').run(-1)
    ).toThrowError()
    expect(() =>
      db.prepare('INSERT INTO shopping_list (item_id, suggested_qty, status, reason, created_at, updated_at) VALUES (2, 0, ?, ?, ?, ?)').run('pending', 'low_stock', '2026-06-10T00:00:00Z', '2026-06-10T00:00:00Z')
    ).toThrowError()
    expect(() =>
      db.prepare('INSERT INTO combo_items (combo_id, item_id, required_qty) VALUES (1, 6, 0)').run()
    ).toThrowError()
  })
})
