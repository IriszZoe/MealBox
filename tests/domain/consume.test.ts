import { describe, expect, it } from 'vitest'
import { ErrorCodes } from '@shared/errors'
import { checkComboConsumable, checkFruitConsumable, computeLowStockSuggestions } from '@domain/consume'
import { NOW, makeCombo, makeItem, makeStock } from './fixtures'

describe('组合消耗校验', () => {
  const items = [
    makeItem(1, '鸡蛋', 'ingredient', 70),
    makeItem(2, '番茄', 'ingredient', 30)
  ]
  const combo = makeCombo(101, '番茄炒蛋', 'recipe', [], [
    [1, 2],
    [2, 2]
  ])

  it('库存满足且未过期 → 可消耗', () => {
    const inventory = [makeStock(1, 6, 6), makeStock(2, 3, 1)]
    expect(checkComboConsumable(combo, items, inventory, NOW)).toEqual({ ok: true })
  })

  it('库存不足 → INSUFFICIENT_STOCK', () => {
    const inventory = [makeStock(1, 6, 6), makeStock(2, 1, 1)]
    expect(checkComboConsumable(combo, items, inventory, NOW)).toEqual({
      ok: false,
      code: ErrorCodes.INSUFFICIENT_STOCK
    })
  })

  it('无库存记录按 0 处理 → INSUFFICIENT_STOCK', () => {
    const inventory = [makeStock(1, 6, 6)]
    expect(checkComboConsumable(combo, items, inventory, NOW)).toEqual({
      ok: false,
      code: ErrorCodes.INSUFFICIENT_STOCK
    })
  })

  it('过期食材 → EXPIRED_ITEM，即使库存充足', () => {
    const inventory = [makeStock(1, 6, 6), makeStock(2, 3, -1)]
    expect(checkComboConsumable(combo, items, inventory, NOW)).toEqual({
      ok: false,
      code: ErrorCodes.EXPIRED_ITEM
    })
  })

  it('当天到期允许消耗', () => {
    const inventory = [makeStock(1, 6, 6), makeStock(2, 3, 0)]
    expect(checkComboConsumable(combo, items, inventory, NOW)).toEqual({ ok: true })
  })

  it('物品不存在 → ITEM_NOT_FOUND', () => {
    const combo = makeCombo(102, '幽灵菜', 'recipe', [], [[999, 1]])
    const inventory = [makeStock(1, 6, 6), makeStock(2, 3, 1)]
    expect(checkComboConsumable(combo, items, inventory, NOW)).toEqual({
      ok: false,
      code: ErrorCodes.ITEM_NOT_FOUND
    })
  })
})

describe('水果消耗校验', () => {
  const apple = makeItem(11, '苹果', 'fruit', 80)
  const egg = makeItem(1, '鸡蛋', 'ingredient', 70)

  it('水果库存充足且未过期 → 可消耗', () => {
    expect(checkFruitConsumable(apple, makeStock(11, 3, 5), NOW)).toEqual({ ok: true })
  })

  it('非水果分类 → INVALID_CATEGORY', () => {
    expect(checkFruitConsumable(egg, makeStock(1, 3, 5), NOW)).toEqual({
      ok: false,
      code: ErrorCodes.INVALID_CATEGORY
    })
  })

  it('库存为 0、不足 1 或无库存记录 → INSUFFICIENT_STOCK', () => {
    expect(checkFruitConsumable(apple, makeStock(11, 0, 5), NOW)).toEqual({
      ok: false,
      code: ErrorCodes.INSUFFICIENT_STOCK
    })
    // 0 < quantity < 1：按个扣 1 会扣成负库存，同样拒绝（决策 1.13）
    expect(checkFruitConsumable(apple, makeStock(11, 0.5, 5), NOW)).toEqual({
      ok: false,
      code: ErrorCodes.INSUFFICIENT_STOCK
    })
    expect(checkFruitConsumable(apple, null, NOW)).toEqual({
      ok: false,
      code: ErrorCodes.INSUFFICIENT_STOCK
    })
  })

  it('过期水果 → EXPIRED_ITEM；当天到期允许消耗', () => {
    expect(checkFruitConsumable(apple, makeStock(11, 3, -1), NOW)).toEqual({
      ok: false,
      code: ErrorCodes.EXPIRED_ITEM
    })
    expect(checkFruitConsumable(apple, makeStock(11, 3, 0), NOW)).toEqual({ ok: true })
  })
})

describe('低库存补货建议', () => {
  it('quantity < min_quantity 时建议补货，至少 1 并向上取整', () => {
    expect(
      computeLowStockSuggestions([
        { itemId: 1, quantity: 1, minQuantity: 2 },
        { itemId: 2, quantity: 0, minQuantity: 2.5 },
        { itemId: 3, quantity: 0.3, minQuantity: 1 }
      ])
    ).toEqual([
      { itemId: 1, suggestedQty: 1 },
      { itemId: 2, suggestedQty: 3 },
      { itemId: 3, suggestedQty: 1 }
    ])
  })

  it('浮点误差先归一化再取整，不多算 1', () => {
    // 1.1 - 0.1 = 1.0000000000000002，不归一化会 ceil 成 2
    expect(computeLowStockSuggestions([{ itemId: 4, quantity: 0.1, minQuantity: 1.1 }])).toEqual([
      { itemId: 4, suggestedQty: 1 }
    ])
  })

  it('库存达标不进补货', () => {
    expect(
      computeLowStockSuggestions([
        { itemId: 1, quantity: 2, minQuantity: 2 },
        { itemId: 2, quantity: 2.3, minQuantity: 2 },
        { itemId: 3, quantity: 5, minQuantity: 0 }
      ])
    ).toEqual([])
  })
})
