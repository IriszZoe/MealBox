import type { StatsRange, StatsView } from '@shared/types'
import { parseOperationPayload } from '@domain/undoPayload'
import { aggregateStats, type StatsLogEntry } from '@domain/stats'
import type { Clock, Repositories } from './repositories'

/**
 * 统计报表（Phase 3）：只读 operation_logs 聚合，滚动 7 / 30 天，undone=1 不计。
 * payload 解析失败的日志跳过，不让整页崩。
 */
export function getStats(
  deps: { repos: Repositories; clock: Clock },
  input: { days?: number }
): StatsView {
  const { repos, clock } = deps
  const days: StatsRange = input.days === 30 ? 30 : 7
  const now = clock.now()

  const items = repos.items.listItems()
  const itemNames = new Map(items.map((item) => [item.id, item.name]))
  const caloriesByItem = new Map(items.map((item) => [item.id, item.caloriesPerUnit]))
  const combos = [
    ...repos.combos.listByType('recipe'),
    ...repos.combos.listByType('snack_pack'),
    ...repos.combos.listByType('fruit_pack')
  ]
  const comboNames = new Map(combos.map((combo) => [combo.id, combo.name]))

  const entries: StatsLogEntry[] = []
  for (const log of repos.logs.listLogs()) {
    try {
      entries.push({
        id: log.id,
        opType: log.opType,
        comboId: log.comboId,
        itemId: log.itemId,
        createdAt: log.createdAt,
        undone: log.undone,
        payload: parseOperationPayload(log.payloadJson)
      })
    } catch {
      // 跳过损坏 payload 的日志
    }
  }

  const agg = aggregateStats(entries, caloriesByItem, now, days)
  return {
    days,
    overview: {
      mealCount: agg.mealCount,
      snackCount: agg.snackCount,
      fruitCount: agg.fruitCount,
      wasteCount: agg.wasteCount,
      restockCount: agg.restockCount,
      totalCalories: agg.totalCalories,
      dailyAverageCalories: Math.round(agg.totalCalories / days)
    },
    topCombos: agg.comboCounts.slice(0, 5).map((entry) => ({
      comboId: entry.comboId,
      name: comboNames.get(entry.comboId) ?? `组合#${entry.comboId}`,
      count: entry.count
    })),
    topConsumedItems: agg.consumedItems.slice(0, 5).map((entry) => ({
      itemId: entry.itemId,
      name: itemNames.get(entry.itemId) ?? `物品#${entry.itemId}`,
      quantity: entry.quantity
    })),
    waste: agg.waste,
    scenes: agg.scenes,
    daily: agg.daily
  }
}
