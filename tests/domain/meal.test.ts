import { describe, expect, it } from 'vitest'
import { DEDUP_NOTES, recommendMealCombos, getAlmostReadyCombos } from '@domain/meal'
import { HOUR, NOW, isoAt, makeCombo, makeItem, makeStock } from './fixtures'

const items = [
  makeItem(1, '鸡蛋', 'ingredient', 70),
  makeItem(2, '番茄', 'ingredient', 30),
  makeItem(3, '土豆', 'ingredient', 80),
  makeItem(4, '青椒', 'ingredient', 20),
  makeItem(5, '面条', 'ingredient', 280),
  makeItem(6, '牛肉', 'ingredient', 250)
]

const combos = [
  makeCombo(101, '番茄炒蛋', 'recipe', ['随便', '待客'], [
    [1, 2],
    [2, 2]
  ], '1. 炒蛋。\n2. 炒番茄。\n3. 混合。'),
  makeCombo(102, '青椒土豆丝', 'recipe', ['随便'], [
    [3, 1],
    [4, 1]
  ]),
  makeCombo(103, '番茄牛肉面', 'recipe', ['待客'], [
    [2, 2],
    [5, 1],
    [6, 1]
  ])
]

const defaultInventory = [
  makeStock(1, 6, 6),
  makeStock(2, 3, 1),
  makeStock(3, 5, 20),
  makeStock(4, 3, 4),
  makeStock(5, 2, 180),
  makeStock(6, 2, 10)
]

const SEED = 'test-seed'

function recommend(overrides: Partial<Parameters<typeof recommendMealCombos>[0]> = {}) {
  return recommendMealCombos({
    combos,
    items,
    inventory: defaultInventory,
    favorites: [],
    scene: '随便',
    now: NOW,
    seed: SEED,
    recentMeals: [],
    ...overrides
  })
}

describe('正餐推荐：候选过滤与输出', () => {
  it('库存满足的菜谱全部可推荐，理由含“库存满足”与去重说明', () => {
    const result = recommend()
    expect(result.dedupLevel).toBe('week')
    expect(result.repeatFallback).toBe(false)
    expect(result.recommendations.map((r) => r.comboId).sort((a, b) => a - b)).toEqual([101, 102, 103])
    for (const rec of result.recommendations) {
      expect(rec.reason[0]).toBe('库存满足')
      expect(rec.reason[rec.reason.length - 1]).toBe(DEDUP_NOTES.week)
      expect(rec).not.toHaveProperty('missingItems')
    }
  })

  it('卡路里合计 = 各 item 卡路里 × 数量求和', () => {
    const result = recommend()
    const tomatoEgg = result.recommendations.find((r) => r.comboId === 101)
    expect(tomatoEgg?.calories).toBe(2 * 70 + 2 * 30)
    expect(tomatoEgg?.stepsText).toContain('炒蛋')
  })

  it('库存完全无可做菜谱时返回空推荐且不误报 repeatFallback', () => {
    const inventory = defaultInventory.map((line) => ({ ...line, quantity: 0 }))
    const result = recommend({ inventory })
    expect(result.recommendations).toEqual([])
    expect(result.repeatFallback).toBe(false)
    expect(result.dedupLevel).toBe('week')

    // 全部过期同样不进入降级链
    const expired = defaultInventory.map((line) => ({ ...line, expireDate: '2026-06-09' }))
    const expiredResult = recommend({ inventory: expired })
    expect(expiredResult.recommendations).toEqual([])
    expect(expiredResult.repeatFallback).toBe(false)

    // 缺料列表仍然给出“差一点能做”的引导
    const almost = getAlmostReadyCombos({ combos, items, inventory, favorites: [], now: NOW })
    expect(almost).toHaveLength(3)
  })

  it('缺料菜谱不进可做候选，进缺料列表', () => {
    const inventory = defaultInventory.map((line) =>
      line.itemId === 3 ? { ...line, quantity: 0 } : line.itemId === 6 ? { ...line, quantity: 0.5 } : line
    )
    const result = recommend({ inventory })
    expect(result.recommendations.map((r) => r.comboId)).toEqual([101])

    const almost = getAlmostReadyCombos({ combos, items, inventory, favorites: [], now: NOW })
    expect(almost.map((entry) => entry.comboId).sort((a, b) => a - b)).toEqual([102, 103])
    const potatoEntry = almost.find((entry) => entry.comboId === 102)
    expect(potatoEntry?.missing).toEqual([{ itemId: 3, itemName: '土豆', missingQty: 1 }])
    const beefEntry = almost.find((entry) => entry.comboId === 103)
    expect(beefEntry?.missing).toEqual([{ itemId: 6, itemName: '牛肉', missingQty: 0.5 }])
    expect(beefEntry?.expired).toEqual([])
  })
})

describe('正餐推荐：临期与偏爱打分', () => {
  it('临期食材使菜谱排序靠前，理由含临期说明', () => {
    const result = recommend()
    // 番茄 +1 天临期 → 101 / 103 各 +30，排在无临期的 102 之前
    const top2 = result.recommendations.slice(0, 2).map((r) => r.comboId).sort((a, b) => a - b)
    expect(top2).toEqual([101, 103])
    expect(result.recommendations[2].comboId).toBe(102)
    const tomatoEgg = result.recommendations.find((r) => r.comboId === 101)
    expect(tomatoEgg?.reason).toContain('含临期食材：番茄')
    expect(tomatoEgg?.score).toBe(30 + 3)
  })

  it('不临期时理由不出现临期说明', () => {
    const inventory = defaultInventory.map((line) =>
      line.itemId === 2 ? { ...line, expireDate: null } : line
    )
    const result = recommend({ inventory })
    const tomatoEgg = result.recommendations.find((r) => r.comboId === 101)
    expect(tomatoEgg?.reason.join('')).not.toContain('临期')
    expect(tomatoEgg?.score).toBe(3)
  })

  it('偏好食材加分并进入理由；取消偏好后排序恢复、理由消失', () => {
    const withFavorite = recommend({ favorites: [1] })
    const favored = withFavorite.recommendations[0]
    expect(favored.comboId).toBe(101)
    expect(favored.reason).toContain('含你偏爱的鸡蛋')

    const withoutFavorite = recommend()
    const tomatoEgg = withoutFavorite.recommendations.find((r) => r.comboId === 101)
    const beefNoodle = withoutFavorite.recommendations.find((r) => r.comboId === 103)
    expect(tomatoEgg?.score).toBe(beefNoodle?.score)
    for (const rec of withoutFavorite.recommendations) {
      expect(rec.reason.join('')).not.toContain('偏爱')
    }
  })

  it('场景匹配加分；“随便”场景不加', () => {
    const guest = recommend({ scene: '待客' })
    const tomatoEgg = guest.recommendations.find((r) => r.comboId === 101)
    expect(tomatoEgg?.reason).toContain('符合“待客”场景')
    expect(tomatoEgg?.score).toBe(30 + 3 + 10)

    const anyScene = recommend({ scene: '随便' })
    for (const rec of anyScene.recommendations) {
      expect(rec.reason.join('')).not.toContain('场景')
    }
  })
})

describe('正餐推荐：场景优先与加权随机', () => {
  it('非“随便”场景优先只推荐带该场景标签的菜谱', () => {
    const guest = recommend({ scene: '待客' })
    expect(guest.recommendations.map((r) => r.comboId).sort((a, b) => a - b)).toEqual([101, 103])
    for (const rec of guest.recommendations) {
      expect(rec.reason).toContain('符合“待客”场景')
    }
  })

  it('场景没有匹配菜谱时回退全部候选且不加场景理由', () => {
    const breakfast = recommend({ scene: '早餐' })
    expect(breakfast.recommendations.map((r) => r.comboId).sort((a, b) => a - b)).toEqual([
      101, 102, 103
    ])
    for (const rec of breakfast.recommendations) {
      expect(rec.reason.join('')).not.toContain('场景')
    }
  })

  it('同 seed 结果稳定；不同 seed 首选可变', () => {
    const firsts = new Set<number>()
    for (let index = 0; index < 20; index += 1) {
      firsts.add(recommend({ seed: `seed-${index}` }).recommendations[0].comboId)
    }
    expect(firsts.size).toBeGreaterThan(1)
    expect(recommend({ seed: 'stable' })).toEqual(recommend({ seed: 'stable' }))
  })
})

describe('正餐推荐：7 天去重与降级链', () => {
  it('7 天内确认过的菜谱被排除（168 小时滚动窗口）', () => {
    const result = recommend({
      recentMeals: [{ comboId: 101, createdAt: isoAt(-24 * HOUR), undone: false }]
    })
    expect(result.recommendations.map((r) => r.comboId).sort((a, b) => a - b)).toEqual([102, 103])
    expect(result.dedupLevel).toBe('week')
  })

  it('边界：正好 168 小时前的日志仍排除，再早一小时不排除', () => {
    const atBoundary = recommend({
      recentMeals: [{ comboId: 101, createdAt: isoAt(-168 * HOUR), undone: false }]
    })
    expect(atBoundary.recommendations.map((r) => r.comboId)).not.toContain(101)

    const earlier = recommend({
      recentMeals: [{ comboId: 101, createdAt: isoAt(-169 * HOUR), undone: false }]
    })
    expect(earlier.recommendations.map((r) => r.comboId)).toContain(101)
  })

  it('撤销该正餐（undone=1）后不再计入排除', () => {
    const result = recommend({
      recentMeals: [{ comboId: 101, createdAt: isoAt(-24 * HOUR), undone: true }]
    })
    expect(result.recommendations.map((r) => r.comboId)).toContain(101)
  })

  it('全吃过时降级 3 天排除，理由体现“最近 3 天没重复”', () => {
    const recentMeals = combos.map((combo) => ({
      comboId: combo.id,
      createdAt: isoAt(-100 * HOUR),
      undone: false
    }))
    const result = recommend({ recentMeals })
    expect(result.dedupLevel).toBe('three_days')
    expect(result.repeatFallback).toBe(false)
    expect(result.recommendations.map((r) => r.comboId).sort((a, b) => a - b)).toEqual([101, 102, 103])
    for (const rec of result.recommendations) {
      expect(rec.reason[rec.reason.length - 1]).toBe(DEDUP_NOTES.three_days)
    }
  })

  it('3 天内也全吃过时返回 repeatFallback', () => {
    const recentMeals = combos.map((combo) => ({
      comboId: combo.id,
      createdAt: isoAt(-24 * HOUR),
      undone: false
    }))
    const result = recommend({ recentMeals })
    expect(result.dedupLevel).toBe('fallback')
    expect(result.repeatFallback).toBe(true)
    expect(result.recommendations.map((r) => r.comboId).sort((a, b) => a - b)).toEqual([101, 102, 103])
    for (const rec of result.recommendations) {
      expect(rec.reason[rec.reason.length - 1]).toBe(DEDUP_NOTES.fallback)
    }
  })
})

describe('正餐推荐：seed 稳定与换一批', () => {
  it('同 seed 同输入结果稳定', () => {
    expect(recommend()).toEqual(recommend())
  })

  it('换一批传入已展示 combo_id 过滤后重排', () => {
    const first = recommend()
    const shown = first.recommendations.map((r) => r.comboId)
    // 同分的 101 / 103 顺序由 seed tiebreak 决定，但“排除已展示后剩最后一个”是确定的
    const next = recommend({ excludedComboIds: shown.slice(0, 2) })
    expect(next.recommendations.map((r) => r.comboId)).toEqual([102])
    expect(next.refreshExhausted).toBe(false)
  })

  it('全展示完时提示换完了', () => {
    const result = recommend({ excludedComboIds: [101, 102, 103] })
    expect(result.recommendations).toEqual([])
    expect(result.refreshExhausted).toBe(true)
  })
})

describe('正餐推荐：过期排除', () => {
  it('已过期食材的菜谱不可推荐，只进缺料列表的过期提示', () => {
    const inventory = defaultInventory.map((line) =>
      line.itemId === 2 ? { ...line, expireDate: '2026-06-09' } : line
    )
    const result = recommend({ inventory })
    expect(result.recommendations.map((r) => r.comboId)).toEqual([102])

    const almost = getAlmostReadyCombos({ combos, items, inventory, favorites: [], now: NOW })
    const tomatoEgg = almost.find((entry) => entry.comboId === 101)
    expect(tomatoEgg?.expired).toEqual([{ itemId: 2, itemName: '番茄' }])
    expect(tomatoEgg?.missing).toEqual([])
    const beefNoodle = almost.find((entry) => entry.comboId === 103)
    expect(beefNoodle?.expired).toEqual([{ itemId: 2, itemName: '番茄' }])
  })

  it('当天到期的食材仍可推荐（临期强提示由 UI 呈现）', () => {
    const inventory = defaultInventory.map((line) =>
      line.itemId === 2 ? { ...line, expireDate: '2026-06-10' } : line
    )
    const result = recommend({ inventory })
    expect(result.recommendations.map((r) => r.comboId).sort((a, b) => a - b)).toEqual([101, 102, 103])
    expect(result.recommendations.find((r) => r.comboId === 101)?.reason).toContain('含临期食材：番茄')
  })

  it('零食包 / 水果拼盘不参与正餐推荐', () => {
    const mixed = [
      ...combos,
      makeCombo(201, '追剧零食包', 'snack_pack', ['追剧'], [[1, 1]]),
      makeCombo(202, '清爽水果盘', 'fruit_pack', ['随便'], [[2, 1]])
    ]
    const result = recommend({ combos: mixed })
    expect(result.recommendations.map((r) => r.comboId).sort((a, b) => a - b)).toEqual([101, 102, 103])
  })
})
