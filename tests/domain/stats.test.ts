import { describe, expect, it } from 'vitest'
import type { OpType } from '@shared/constants'
import type { OperationPayload } from '@domain/undoPayload'
import { aggregateStats, caloriesOfLog, type StatsLogEntry } from '@domain/stats'

const NOW = new Date(2026, 11, 24, 12, 0, 0)

function makeLog(
  id: number,
  opType: OpType,
  createdAt: string,
  options: {
    comboId?: number | null
    itemId?: number | null
    undone?: boolean
    scene?: string | null
    reason?: string | null
    items?: OperationPayload['items']
  } = {}
): StatsLogEntry {
  return {
    id,
    opType,
    comboId: options.comboId ?? null,
    itemId: options.itemId ?? null,
    createdAt,
    undone: options.undone ?? false,
    payload: {
      opType,
      seed: null,
      scene: options.scene ?? null,
      note: null,
      reason: options.reason ?? null,
      items: options.items ?? [],
      shopping: []
    }
  }
}

const at = (hoursAgo: number): string => new Date(NOW.getTime() - hoursAgo * 3600 * 1000).toISOString()

const calories = new Map<number, number | null>([
  [2, 70],
  [3, 20],
  [30, 90],
  [10, null]
])

describe('domain/stats', () => {
  it('caloriesOfLog 仅统计 meal / snack / fruit，waste / restock 为 0', () => {
    const meal = makeLog(1, 'meal', at(0), {
      items: [{ itemId: 2, beforeQty: 6, afterQty: 4 }]
    })
    expect(caloriesOfLog(meal, calories)).toBe(140)
    const fruit = makeLog(2, 'fruit', at(0), {
      items: [{ itemId: 30, beforeQty: 2, afterQty: 1 }]
    })
    expect(caloriesOfLog(fruit, calories)).toBe(90)
    const waste = makeLog(3, 'waste', at(0), {
      items: [{ itemId: 22, beforeQty: 2, afterQty: 0 }]
    })
    expect(caloriesOfLog(waste, calories)).toBe(0)
    const restock = makeLog(4, 'restock', at(0), {
      items: [{ itemId: 3, beforeQty: 0, afterQty: 2 }]
    })
    expect(caloriesOfLog(restock, calories)).toBe(0)
  })

  it('滚动 7 天窗口聚合次数、Top 列表、损耗、场景与每日卡路里', () => {
    const logs: StatsLogEntry[] = [
      makeLog(1, 'meal', at(1), {
        comboId: 1,
        scene: '早餐',
        items: [{ itemId: 2, beforeQty: 6, afterQty: 4 }]
      }),
      makeLog(2, 'meal', at(25), {
        comboId: 2,
        scene: '加班',
        items: [{ itemId: 2, beforeQty: 4, afterQty: 2 }]
      }),
      makeLog(3, 'fruit', at(30), {
        itemId: 30,
        items: [{ itemId: 30, beforeQty: 2, afterQty: 1 }]
      }),
      makeLog(4, 'waste', at(50), {
        itemId: 22,
        reason: '过期',
        items: [{ itemId: 22, beforeQty: 2, afterQty: 0 }]
      }),
      makeLog(5, 'waste', at(2), {
        reason: '过期',
        items: [
          { itemId: 22, beforeQty: 1, afterQty: 0 },
          { itemId: 23, beforeQty: 2, afterQty: 0 }
        ]
      }),
      makeLog(6, 'restock', at(3), {
        itemId: 10,
        items: [{ itemId: 10, beforeQty: 0, afterQty: 2 }]
      }),
      makeLog(7, 'meal', at(4), {
        comboId: 3,
        undone: true,
        items: [{ itemId: 2, beforeQty: 2, afterQty: 0 }]
      }),
      makeLog(8, 'meal', at(24 * 10), {
        comboId: 2,
        scene: '加班',
        items: [{ itemId: 2, beforeQty: 2, afterQty: 0 }]
      })
    ]

    const stats = aggregateStats(logs, calories, NOW, 7)
    expect(stats.mealCount).toBe(2) // undone 与 10 天前的都被排除
    expect(stats.snackCount).toBe(0)
    expect(stats.fruitCount).toBe(1)
    expect(stats.wasteCount).toBe(2)
    expect(stats.restockCount).toBe(1)
    expect(stats.totalCalories).toBe(2 * 70 + 2 * 70 + 90)
    expect(stats.comboCounts).toEqual([
      { comboId: 1, count: 1 },
      { comboId: 2, count: 1 }
    ])
    expect(stats.consumedItems).toEqual([
      { itemId: 2, quantity: 4 },
      { itemId: 30, quantity: 1 }
    ])
    expect(stats.waste).toEqual({
      count: 2,
      quantity: 5,
      reasons: [{ reason: '过期', count: 2 }]
    })
    expect(stats.scenes).toEqual([
      { scene: '加班', count: 1 },
      { scene: '早餐', count: 1 }
    ])
    expect(stats.daily).toHaveLength(7)
    const today = stats.daily[6]
    expect(today.date).toBe('2026-12-24')
    expect(today.calories).toBe(140)
    expect(stats.daily.reduce((acc, point) => acc + point.calories, 0)).toBe(stats.totalCalories)
  })

  it('近 30 天窗口包含更早记录且每日序列为 30 个点', () => {
    const logs = [
      makeLog(1, 'meal', at(24 * 10), {
        comboId: 2,
        items: [{ itemId: 2, beforeQty: 2, afterQty: 0 }]
      })
    ]
    const stats7 = aggregateStats(logs, calories, NOW, 7)
    expect(stats7.mealCount).toBe(0)
    const stats30 = aggregateStats(logs, calories, NOW, 30)
    expect(stats30.mealCount).toBe(1)
    expect(stats30.daily).toHaveLength(30)
    const expectedDate = new Date(NOW.getTime() - 24 * 10 * 3600 * 1000)
    const pad = (value: number): string => String(value).padStart(2, '0')
    const localDate = `${expectedDate.getFullYear()}-${pad(expectedDate.getMonth() + 1)}-${pad(expectedDate.getDate())}`
    expect(stats30.daily.find((point) => point.date === localDate)?.calories).toBe(140)
  })
})
