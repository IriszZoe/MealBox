import { describe, expect, it } from 'vitest'
import { recommendSnackCombos } from '@domain/meal'
import { pickFruits } from '@domain/pick'
import { NOW, makeCombo, makeItem, makeStock } from './fixtures'

describe('餐后彩蛋（零食包 / 水果拼盘）', () => {
  const items = [
    makeItem(19, '薯片', 'snack', 150),
    makeItem(22, '酸奶', 'snack', 100),
    makeItem(2, '番茄', 'ingredient', 30)
  ]
  const combos = [
    makeCombo(201, '追剧零食包', 'snack_pack', ['追剧'], [[19, 1]]),
    makeCombo(202, '早餐轻食包', 'snack_pack', ['早餐'], [[22, 1]]),
    makeCombo(203, '番茄炒蛋', 'recipe', ['随便'], [[2, 2]])
  ]
  const inventory = [makeStock(19, 2, 30), makeStock(22, 2, 1)]

  it('临期优先排序，理由含临期说明', () => {
    const result = recommendSnackCombos({ combos, items, inventory, favorites: [], scene: '随便', now: NOW, seed: 's' })
    expect(result.recommendations[0].comboId).toBe(202)
    expect(result.recommendations[0].reason).toContain('含临期食材：酸奶')
  })

  it('场景标签匹配加分', () => {
    const result = recommendSnackCombos({ combos, items, inventory, favorites: [], scene: '追剧', now: NOW, seed: 's' })
    const dramaPack = result.recommendations.find((r) => r.comboId === 201)
    expect(dramaPack?.reason).toContain('符合“追剧”场景')
    expect(dramaPack?.score).toBe(10)
  })

  it('菜谱类型不进彩蛋候选；换一批排除后重排，全部排除提示换完了', () => {
    const base = { combos, items, inventory, favorites: [], scene: '随便' as const, now: NOW, seed: 's' }
    const result = recommendSnackCombos(base)
    expect(result.recommendations.map((r) => r.comboId).sort((a, b) => a - b)).toEqual([201, 202])

    const next = recommendSnackCombos({ ...base, excludedComboIds: [201] })
    expect(next.recommendations.map((r) => r.comboId)).toEqual([202])
    expect(next.refreshExhausted).toBe(false)

    const exhausted = recommendSnackCombos({ ...base, excludedComboIds: [201, 202] })
    expect(exhausted.recommendations).toEqual([])
    expect(exhausted.refreshExhausted).toBe(true)
  })

  it('同 seed 同输入结果稳定', () => {
    const base = { combos, items, inventory, favorites: [], scene: '随便' as const, now: NOW, seed: 's' }
    expect(recommendSnackCombos(base)).toEqual(recommendSnackCombos(base))
  })
})

describe('水果盲盒', () => {
  const items = [
    makeItem(11, '苹果', 'fruit', 80, '🍎'),
    makeItem(12, '香蕉', 'fruit', 90, '🍌'),
    makeItem(13, '猕猴桃', 'fruit', 55, '🥝'),
    makeItem(14, '草莓', 'fruit', 35, '🍓')
  ]
  const inventory = [
    makeStock(11, 3, 5),
    makeStock(12, 2, 1),
    makeStock(13, 2, -1),
    makeStock(14, 0, 2)
  ]

  it('过期与缺货水果不被抽取，临期与偏爱加分进入理由', () => {
    const inventoryWithHalf = [
      ...inventory,
      makeStock(14, 0.5, 2) // 草莓补回 0.5，仍不足最小消耗单位 1（决策 1.13）
    ]
    const result = pickFruits({ items, inventory: inventoryWithHalf, favorites: [12], now: NOW, seed: 's' })
    expect(result.picks.map((p) => p.itemId).sort((a, b) => a - b)).toEqual([11, 12])
    expect(result.exhausted).toBe(false)

    const banana = result.picks.find((p) => p.itemId === 12)
    expect(banana?.score).toBe(30 + 20)
    expect(banana?.reason).toContain('临期优先，尽快吃掉')
    expect(banana?.reason).toContain('你标记了喜欢香蕉')
    expect(banana?.calories).toBe(90)
    expect(banana?.icon).toBe('🍌')

    const apple = result.picks.find((p) => p.itemId === 11)
    expect(apple?.reason).toEqual(['随机抽取'])
    expect(apple?.score).toBe(0)
  })

  it('取消偏爱后理由不再出现偏好', () => {
    const result = pickFruits({ items, inventory, favorites: [], now: NOW, seed: 's' })
    const banana = result.picks.find((p) => p.itemId === 12)
    expect(banana?.score).toBe(30)
    expect(banana?.reason.join('')).not.toContain('喜欢')
  })

  it('同 seed 同输入结果稳定；换一批不重复，抽完提示', () => {
    const base = { items, inventory, favorites: [12], now: NOW, seed: 's' }
    expect(pickFruits(base)).toEqual(pickFruits(base))

    const next = pickFruits({ ...base, excludedItemIds: [12] })
    expect(next.picks.map((p) => p.itemId)).toEqual([11])
    expect(next.exhausted).toBe(false)

    const exhausted = pickFruits({ ...base, excludedItemIds: [11, 12] })
    expect(exhausted.picks).toEqual([])
    expect(exhausted.exhausted).toBe(true)
  })
})
