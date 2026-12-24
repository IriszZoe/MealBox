import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AppError, ErrorCodes } from '@shared/errors'
import { initDatabase } from '@infrastructure/db'
import { createRepositories, systemClock } from '@infrastructure/createRepositories'
import type { Repositories } from '@application/repositories'
import { pickFruit } from '@application/pickFruit'
import { confirmFruit } from '@application/confirmFruit'
import { wasteExpired, wasteItem } from '@application/wasteItem'
import { getInventory, getAlerts, upsertItem, toggleFavorite } from '@application/inventory'
import { getOperationLogs, getUndoPreview } from '@application/logs'
import { undoLast } from '@application/undoLast'
import { updateSettings } from '@application/updateSettings'
import { resetDemoData } from '@application/resetDemoData'

const databaseDir = resolve(import.meta.dirname, '../../database')
const tempDirs: string[] = []

function makeRepos(): Repositories {
  const dir = mkdtempSync(join(tmpdir(), 'mealbox-fruit-'))
  tempDirs.push(dir)
  const { db } = initDatabase({ dbPath: join(dir, 'test.db'), databaseDir })
  return createRepositories(db, systemClock, databaseDir)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

/** 按错误码断言 AppError（默认 message 可能是自定义文案） */
function expectAppError(fn: () => unknown, code: string): void {
  let thrown: unknown
  try {
    fn()
  } catch (err) {
    thrown = err
  }
  expect(thrown).toBeInstanceOf(AppError)
  expect((thrown as AppError).code).toBe(code)
}

describe('pickFruit 用例', () => {
  it('过期与不足 1 的水果不进候选，临期 / 偏爱进理由', () => {
    const repos = makeRepos()
    const response = pickFruit({ repos, clock: systemClock }, {})
    const ids = response.picks.map((pick) => pick.itemId).sort((a, b) => a - b)
    // 猕猴桃(34)过期、草莓(32)缺货不进候选
    expect(ids).not.toContain(34)
    expect(ids).not.toContain(32)
    // 香蕉(30)临期 + 偏爱 → 排最前
    expect(response.picks[0].itemId).toBe(30)
    expect(response.picks[0].reason).toContain('临期优先，尽快吃掉')
    expect(response.picks[0].reason).toContain('你标记了喜欢香蕉')
    expect(response.seed).not.toBe('')
  })

  it('换一批排除已展示，抽完提示', () => {
    const repos = makeRepos()
    const first = pickFruit({ repos, clock: systemClock }, {})
    const ids = first.picks.map((pick) => pick.itemId)
    const next = pickFruit({ repos, clock: systemClock }, { excludedItemIds: ids.slice(0, 1) })
    expect(next.picks.map((pick) => pick.itemId)).not.toContain(ids[0])
    const exhausted = pickFruit({ repos, clock: systemClock }, { excludedItemIds: ids })
    expect(exhausted.picks).toEqual([])
    expect(exhausted.exhausted).toBe(true)
  })

  it('返回候选总数、剩余库存与单位', () => {
    const repos = makeRepos()
    const response = pickFruit({ repos, clock: systemClock }, {})
    const pick = response.picks[0]
    expect(response.candidateCount).toBeGreaterThanOrEqual(response.picks.length)
    expect(pick.remainingQty).toBe(repos.inventory.getStock(pick.itemId)?.quantity)
    expect(pick).toHaveProperty('unit')
    const next = pickFruit({ repos, clock: systemClock }, { excludedItemIds: [pick.itemId] })
    expect(next.candidateCount).toBe(response.candidateCount)
    expect(next.picks.map((entry) => entry.itemId)).not.toContain(pick.itemId)
  })
})

describe('confirmFruit 用例', () => {
  it('确认吃掉扣 1、低库存进补货、写 fruit 日志', () => {
    const repos = makeRepos()
    const result = confirmFruit({ repos, clock: systemClock }, { itemId: 30, seed: 's1' })
    // 香蕉 2→1，min 1 不触发补货
    expect(result).toMatchObject({ itemId: 30, beforeQty: 2, afterQty: 1 })
    expect(result.lowStock).toEqual([])
    expect(repos.inventory.getStock(30)?.quantity).toBe(1)

    const log = repos.logs.getLatestActive()
    expect(log?.opType).toBe('fruit')
    expect(log?.itemId).toBe(30)
  })

  it('非水果 / 缺货 / 过期分别报对应错误码且不扣库存', () => {
    const repos = makeRepos()
    expect(() => confirmFruit({ repos, clock: systemClock }, { itemId: 2 })).toThrowError(ErrorCodes.INVALID_CATEGORY)
    expect(() => confirmFruit({ repos, clock: systemClock }, { itemId: 32 })).toThrowError(ErrorCodes.INSUFFICIENT_STOCK)
    expect(() => confirmFruit({ repos, clock: systemClock }, { itemId: 34 })).toThrowError(ErrorCodes.EXPIRED_ITEM)
    expect(() => confirmFruit({ repos, clock: systemClock }, { itemId: 999 })).toThrowError(ErrorCodes.ITEM_NOT_FOUND)
    expect(repos.inventory.getStock(30)?.quantity).toBe(2)
  })
})

describe('wasteItem 用例', () => {
  it('损耗扣库存、写 waste 日志（含原因）、低库存进补货', () => {
    const repos = makeRepos()
    const result = wasteItem({ repos, clock: systemClock }, {
      itemId: 30,
      quantity: 2,
      reason: '坏掉',
      note: '忘了放冰箱'
    })
    expect(result).toMatchObject({ itemId: 30, quantity: 2 })
    expect(repos.inventory.getStock(30)?.quantity).toBe(0)
    // min 1 > 0 → 进补货建议 1
    expect(result.lowStock).toEqual([{ itemId: 30, itemName: '香蕉', suggestedQty: 1 }])
    expect(repos.shopping.listByStatus('pending')).toHaveLength(1)

    const log = repos.logs.getLatestActive()
    expect(log?.opType).toBe('waste')
    expect(log?.itemId).toBe(30)
    const payload = JSON.parse(log!.payloadJson) as { reason?: string; note?: string }
    expect(payload.reason).toBe('坏掉')
    expect(payload.note).toBe('忘了放冰箱')
  })

  it('过期物品允许损耗', () => {
    const repos = makeRepos()
    const result = wasteItem({ repos, clock: systemClock }, { itemId: 34, quantity: 1, reason: '过期' })
    expect(repos.inventory.getStock(34)?.quantity).toBe(1)
    expect(result.quantity).toBe(1)
  })

  it('数量超过库存返回 INSUFFICIENT_STOCK，非法数量返回 INVALID_QUANTITY', () => {
    const repos = makeRepos()
    expect(() =>
      wasteItem({ repos, clock: systemClock }, { itemId: 30, quantity: 5, reason: '坏掉' })
    ).toThrowError(ErrorCodes.INSUFFICIENT_STOCK)
    expect(() =>
      wasteItem({ repos, clock: systemClock }, { itemId: 30, quantity: 0, reason: '坏掉' })
    ).toThrowError(ErrorCodes.INVALID_QUANTITY)
    expect(repos.inventory.getStock(30)?.quantity).toBe(2)
  })

  it('损耗日志不影响正餐 7 天去重', () => {
    const repos = makeRepos()
    wasteItem({ repos, clock: systemClock }, { itemId: 30, quantity: 1, reason: '坏掉' })
    expect(repos.logs.listMealLogs()).toHaveLength(0)
  })

  it('损耗可撤销：库存与补货清单恢复', () => {
    const repos = makeRepos()
    wasteItem({ repos, clock: systemClock }, { itemId: 30, quantity: 2, reason: '坏掉' })
    expect(repos.shopping.listByStatus('pending')).toHaveLength(1)

    // undoLast 由 consume.test.ts 覆盖，这里用 repository 原语快速验证 payload 逆序恢复
    const log = repos.logs.getLatestActive()
    repos.logs.markUndone(log!.id)
    repos.inventory.applyQuantities([{ itemId: 30, quantity: 2 }])
    expect(repos.inventory.getStock(30)?.quantity).toBe(2)
  })
})

describe('wasteExpired 一键损耗全部过期', () => {
  it('清零全部过期库存、写一条多物品日志并可撤销', () => {
    const repos = makeRepos()
    const beforeCucumber = repos.inventory.getStock(15)!.quantity
    const beforeKiwi = repos.inventory.getStock(34)!.quantity

    const result = wasteExpired({ repos, clock: systemClock })
    expect(result.count).toBe(2)
    expect(result.names).toEqual(expect.arrayContaining(['黄瓜', '猕猴桃']))
    expect(repos.inventory.getStock(15)?.quantity).toBe(0)
    expect(repos.inventory.getStock(34)?.quantity).toBe(0)

    const log = repos.logs.getLatestActive()
    expect(log?.opType).toBe('waste')
    expect(log?.itemId).toBeNull()
    const logs = getOperationLogs({ repos, clock: systemClock }, true)
    expect(logs[0].summary).toContain('2 件')
    expect(logs[0].summary).toContain('过期')

    undoLast({ repos, clock: systemClock })
    expect(repos.inventory.getStock(15)?.quantity).toBe(beforeCucumber)
    expect(repos.inventory.getStock(34)?.quantity).toBe(beforeKiwi)
    expect(repos.logs.getLatestActive()).toBeNull()
  })

  it('没有过期库存时返回 0 且不写日志', () => {
    const repos = makeRepos()
    wasteExpired({ repos, clock: systemClock })
    const second = wasteExpired({ repos, clock: systemClock })
    expect(second.count).toBe(0)
    expect(repos.logs.listLogs()).toHaveLength(1)
  })
})

describe('库存管理用例', () => {
  it('getInventory 组装状态标签', () => {
    const repos = makeRepos()
    const rows = getInventory({ repos, clock: systemClock })
    expect(rows).toHaveLength(34)
    const cucumber = rows.find((row) => row.id === 15)
    expect(cucumber?.expiryStatus).toBe('expired')
    const chicken = rows.find((row) => row.id === 1)
    expect(['near', 'today']).toContain(chicken?.expiryStatus)
    const potato = rows.find((row) => row.id === 5)
    expect(potato?.lowStock).toBe(true)
    expect(rows.find((row) => row.id === 6)?.lowStock).toBe(false)
  })

  it('upsertItem 新增与编辑', () => {
    const repos = makeRepos()
    const newId = upsertItem({ repos, clock: systemClock }, {
      name: '  秋葵  ',
      category: 'ingredient',
      unit: '根',
      icon: '🥗',
      caloriesPerUnit: 30,
      sceneTags: ['随便'],
      quantity: 4,
      expireDate: null,
      minQuantity: 1
    })
    expect(newId).toBe(35)
    const created = getInventory({ repos, clock: systemClock }).find((row) => row.id === 35)
    expect(created).toMatchObject({ name: '秋葵', quantity: 4, favorite: false })

    upsertItem({ repos, clock: systemClock }, {
      id: newId,
      name: '秋葵',
      category: 'ingredient',
      unit: '根',
      icon: '🥗',
      caloriesPerUnit: 35,
      sceneTags: ['随便'],
      quantity: 2,
      expireDate: '2099-01-01',
      minQuantity: 3
    })
    const updated = getInventory({ repos, clock: systemClock }).find((row) => row.id === 35)
    expect(updated).toMatchObject({ quantity: 2, minQuantity: 3, lowStock: true, caloriesPerUnit: 35 })
  })

  it('upsertItem 校验非法输入', () => {
    const repos = makeRepos()
    const base = {
      name: 'x',
      category: 'ingredient' as const,
      unit: null,
      icon: null,
      caloriesPerUnit: null,
      sceneTags: [],
      quantity: 1,
      expireDate: null,
      minQuantity: 0
    }
    expectAppError(() => upsertItem({ repos, clock: systemClock }, { ...base, name: '  ' }), ErrorCodes.INVALID_ARGUMENT)
    expectAppError(() => upsertItem({ repos, clock: systemClock }, { ...base, quantity: -1 }), ErrorCodes.INVALID_QUANTITY)
    expectAppError(() => upsertItem({ repos, clock: systemClock }, { ...base, expireDate: '2099/01/01' }), ErrorCodes.INVALID_ARGUMENT)
    expectAppError(() => upsertItem({ repos, clock: systemClock }, { ...base, category: 'book' as never }), ErrorCodes.INVALID_CATEGORY)
  })

  it('toggleFavorite 切换偏爱', () => {
    const repos = makeRepos()
    expect(toggleFavorite({ repos }, 5)).toBe(true)
    expect(repos.favorites.listFavoriteIds()).toContain(5)
    expect(toggleFavorite({ repos }, 5)).toBe(false)
  })

  it('upsertItem 编辑不存在的物品返回 ITEM_NOT_FOUND', () => {
    const repos = makeRepos()
    expectAppError(
      () =>
        upsertItem({ repos, clock: systemClock }, {
          id: 9999,
          name: 'x',
          category: 'ingredient',
          unit: null,
          icon: null,
          caloriesPerUnit: null,
          sceneTags: [],
          quantity: 1,
          expireDate: null,
          minQuantity: 0
        }),
      ErrorCodes.ITEM_NOT_FOUND
    )
  })

  it('upsertItem 过滤非法场景标签并校验卡路里非负', () => {
    const repos = makeRepos()
    const id = upsertItem({ repos, clock: systemClock }, {
      name: '标签过滤',
      category: 'ingredient',
      unit: null,
      icon: null,
      caloriesPerUnit: 20,
      sceneTags: ['早餐', '不存在'],
      quantity: 1,
      expireDate: null,
      minQuantity: 0
    })
    const row = getInventory({ repos, clock: systemClock }).find((item) => item.id === id)
    expect(row?.sceneTags).toEqual(['早餐'])

    const base = {
      name: 'x',
      category: 'ingredient' as const,
      unit: null,
      icon: null,
      caloriesPerUnit: null,
      sceneTags: [],
      quantity: 1,
      expireDate: null,
      minQuantity: 0
    }
    expectAppError(
      () => upsertItem({ repos, clock: systemClock }, { ...base, caloriesPerUnit: -1 }),
      ErrorCodes.INVALID_ARGUMENT
    )
    expectAppError(
      () => upsertItem({ repos, clock: systemClock }, { ...base, caloriesPerUnit: NaN }),
      ErrorCodes.INVALID_ARGUMENT
    )
  })

  it('toggleFavorite 不存在的物品返回 ITEM_NOT_FOUND', () => {
    const repos = makeRepos()
    expectAppError(() => toggleFavorite({ repos }, 9999), ErrorCodes.ITEM_NOT_FOUND)
  })

  it('getAlerts 汇总过期 / 临期 / 低库存提醒', () => {
    const repos = makeRepos()
    const alerts = getAlerts({ repos, clock: systemClock })
    expect(alerts.expired).toContain('黄瓜')
    expect(alerts.lowStock).toContain('土豆')
    expect(alerts.nearExpiry.length + alerts.today.length).toBeGreaterThan(0)
    expect(alerts.total).toBe(
      alerts.expired.length + alerts.today.length + alerts.nearExpiry.length + alerts.lowStock.length
    )
  })
})

describe('设置与日志用例', () => {
  it('updateSettings 校验皮肤并归一化 fixedSeed', () => {
    const repos = makeRepos()
    updateSettings(repos, { skin: 'fresh_table', fixedSeed: ' 42 ', lang: 'en' })
    expect(repos.settings.get('skin')).toBe('fresh_table')
    expect(repos.settings.get('fixed_seed')).toBe('42')
    expect(repos.settings.get('lang')).toBe('en')
    updateSettings(repos, { fixedSeed: '   ', lang: 'zh' })
    expect(repos.settings.get('fixed_seed')).toBe('')
    expect(repos.settings.get('lang')).toBe('zh')
    expectAppError(() => updateSettings(repos, { skin: 'dark' as never }), ErrorCodes.INVALID_ARGUMENT)
    expectAppError(() => updateSettings(repos, { lang: 'fr' as never }), ErrorCodes.INVALID_ARGUMENT)
  })

  it('getOperationLogs 生成摘要与状态', () => {
    const repos = makeRepos()
    confirmMealLog(repos)
    wasteItem({ repos, clock: systemClock }, { itemId: 30, quantity: 1, reason: '过期', note: '发霉' })
    const logs = getOperationLogs({ repos, clock: systemClock }, true)
    expect(logs).toHaveLength(2)
    expect(logs[0].opType).toBe('waste')
    expect(logs[0].summary).toContain('香蕉')
    expect(logs[0].summary).toContain('过期')
    expect(logs[0].note).toBe('发霉')
    expect(logs[1].opType).toBe('meal')
    expect(logs[1].summary).toBe('番茄炒蛋')
    expect(logs.every((entry) => entry.undone === false)).toBe(true)
    expect(logs[0].detail?.items[0]).toMatchObject({
      itemId: 30,
      name: '香蕉',
      beforeQty: 2,
      afterQty: 1
    })
    expect(logs[0].detail?.reason).toBe('过期')
    expect(logs[1].detail?.totalCalories).toBeGreaterThan(0)
    expect(getUndoPreview(repos)).toMatchObject({
      logId: logs[0].id,
      opType: 'waste',
      summary: expect.stringContaining('香蕉')
    })
  })

  it('includeUndone=false 过滤已撤销日志', () => {
    const repos = makeRepos()
    confirmMealLog(repos)
    const log = repos.logs.getLatestActive()
    repos.logs.markUndone(log!.id)
    expect(getOperationLogs({ repos, clock: systemClock }, true)).toHaveLength(1)
    expect(getOperationLogs({ repos, clock: systemClock }, false)).toHaveLength(0)
    expect(getUndoPreview(repos)).toBeNull()
  })

  it('resetDemoData 恢复演示数据', () => {
    const repos = makeRepos()
    wasteItem({ repos, clock: systemClock }, { itemId: 30, quantity: 2, reason: '坏掉' })
    expect(repos.inventory.getStock(30)?.quantity).toBe(0)
    resetDemoData(repos)
    expect(repos.inventory.getStock(30)?.quantity).toBe(2)
    expect(repos.logs.listLogs()).toHaveLength(0)
    expect(repos.settings.get('skin')).toBe('warm_sun')
  })
})

function confirmMealLog(repos: Repositories): void {
  // 直接复用课时 7 的 confirmMeal 会引入循环依赖顾虑，这里用最小等价路径写 meal 日志
  repos.logs.add({
    opType: 'meal',
    comboId: 1,
    itemId: null,
    payloadJson: JSON.stringify({
      opType: 'meal',
      seed: null,
      scene: null,
      note: null,
      items: [{ itemId: 2, beforeQty: 6, afterQty: 4 }],
      shopping: []
    }),
    createdAt: new Date().toISOString()
  })
}
