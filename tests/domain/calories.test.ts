import { describe, expect, it } from 'vitest'
import { computeComboCalories, computeItemCalories } from '@domain/calories'
import { makeCombo, makeItem } from './fixtures'

const items = [
  makeItem(1, '鸡蛋', 'ingredient', 70),
  makeItem(2, '番茄', 'ingredient', 30),
  makeItem(3, '神秘食材', 'ingredient', null)
]

describe('卡路里合计', () => {
  it('各 item 卡路里 × 数量求和', () => {
    const combo = makeCombo(1, '番茄炒蛋', 'recipe', [], [
      [1, 2],
      [2, 2]
    ])
    const itemsById = new Map(items.map((item) => [item.id, item]))
    expect(computeComboCalories(combo.items, itemsById)).toBe(2 * 70 + 2 * 30)
  })

  it('结果取整数', () => {
    const combo = makeCombo(2, '半份菜', 'recipe', [], [[1, 0.25]])
    const itemsById = new Map(items.map((item) => [item.id, item]))
    expect(computeComboCalories(combo.items, itemsById)).toBe(Math.round(70 * 0.25))
  })

  it('卡路里为空的物品按 0 计', () => {
    const combo = makeCombo(3, '未知热量', 'recipe', [], [[3, 2]])
    const itemsById = new Map(items.map((item) => [item.id, item]))
    expect(computeComboCalories(combo.items, itemsById)).toBe(0)
  })

  it('单个物品按单位折算', () => {
    expect(computeItemCalories(90, 1)).toBe(90)
    expect(computeItemCalories(null, 3)).toBe(0)
  })
})
