import type { OpType } from '@shared/constants'
import type { OperationPayload } from '@domain/undoPayload'
import { addDays, toLocalDateStr } from '@domain/time'
import { roundQty } from '@domain/types'

/** 统计输入：已完成 payload 解析的日志 */
export interface StatsLogEntry {
  id: number
  opType: OpType
  comboId: number | null
  itemId: number | null
  createdAt: string
  undone: boolean
  payload: OperationPayload
}

export interface StatsAggregate {
  mealCount: number
  snackCount: number
  fruitCount: number
  wasteCount: number
  restockCount: number
  totalCalories: number
  daily: Array<{ date: string; calories: number }>
  comboCounts: Array<{ comboId: number; count: number }>
  consumedItems: Array<{ itemId: number; quantity: number }>
  waste: {
    count: number
    quantity: number
    reasons: Array<{ reason: string; count: number }>
  }
  scenes: Array<{ scene: string; count: number }>
}

/** 单条日志的消耗卡路里：仅 meal / snack / fruit 计，损耗 / 补货入库为 0 */
export function caloriesOfLog(
  entry: StatsLogEntry,
  caloriesByItem: Map<number, number | null>
): number {
  if (entry.opType === 'waste' || entry.opType === 'restock') return 0
  let total = 0
  for (const delta of entry.payload.items) {
    const calories = caloriesByItem.get(delta.itemId)
    if (calories === null || calories === undefined) continue
    const used = delta.beforeQty - delta.afterQty
    if (used > 0) total += used * calories
  }
  return total
}

/**
 * 统计聚合（滚动 days 天窗口，排除 undone=1 与窗口外日志）：
 * 次数、每日卡路里（按本地日期分桶）、菜谱 / 食材 / 场景 / 损耗原因计数（按数量降序）。
 */
export function aggregateStats(
  logs: StatsLogEntry[],
  caloriesByItem: Map<number, number | null>,
  now: Date,
  days: number
): StatsAggregate {
  const cutoff = now.getTime() - days * 24 * 60 * 60 * 1000
  const today = toLocalDateStr(now)
  const dates: string[] = []
  for (let i = days - 1; i >= 0; i -= 1) dates.push(addDays(today, -i))
  const caloriesByDate = new Map<string, number>(dates.map((date) => [date, 0]))

  let mealCount = 0
  let snackCount = 0
  let fruitCount = 0
  let wasteCount = 0
  let restockCount = 0
  let totalCalories = 0
  let wasteQuantity = 0
  const comboCounter = new Map<number, number>()
  const itemCounter = new Map<number, number>()
  const wasteReasonCounter = new Map<string, number>()
  const sceneCounter = new Map<string, number>()

  for (const log of logs) {
    if (log.undone) continue
    const time = new Date(log.createdAt).getTime()
    if (Number.isNaN(time) || time < cutoff) continue

    if (log.opType === 'meal') mealCount += 1
    else if (log.opType === 'snack') snackCount += 1
    else if (log.opType === 'fruit') fruitCount += 1
    else if (log.opType === 'waste') wasteCount += 1
    else if (log.opType === 'restock') restockCount += 1

    if (log.opType === 'meal') {
      if (log.comboId !== null) {
        comboCounter.set(log.comboId, (comboCounter.get(log.comboId) ?? 0) + 1)
      }
      if (log.payload.scene !== null) {
        sceneCounter.set(log.payload.scene, (sceneCounter.get(log.payload.scene) ?? 0) + 1)
      }
    }
    if (log.opType === 'meal' || log.opType === 'snack' || log.opType === 'fruit') {
      for (const delta of log.payload.items) {
        const used = roundQty(delta.beforeQty - delta.afterQty)
        if (used > 0) {
          itemCounter.set(delta.itemId, roundQty((itemCounter.get(delta.itemId) ?? 0) + used))
        }
      }
    }
    if (log.opType === 'waste') {
      for (const delta of log.payload.items) {
        const qty = roundQty(delta.beforeQty - delta.afterQty)
        if (qty > 0) wasteQuantity = roundQty(wasteQuantity + qty)
      }
      const reason = log.payload.reason ?? '其他'
      wasteReasonCounter.set(reason, (wasteReasonCounter.get(reason) ?? 0) + 1)
    }

    const calories = caloriesOfLog(log, caloriesByItem)
    totalCalories += calories
    const logDate = toLocalDateStr(new Date(log.createdAt))
    if (caloriesByDate.has(logDate)) {
      caloriesByDate.set(logDate, (caloriesByDate.get(logDate) ?? 0) + calories)
    }
  }

  const comboCounts = [...comboCounter.entries()]
    .map(([comboId, count]) => ({ comboId, count }))
    .sort((a, b) => b.count - a.count || a.comboId - b.comboId)
  const consumedItems = [...itemCounter.entries()]
    .map(([itemId, quantity]) => ({ itemId, quantity }))
    .sort((a, b) => b.quantity - a.quantity || a.itemId - b.itemId)
  const wasteReasons = [...wasteReasonCounter.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason, 'zh'))
  const scenes = [...sceneCounter.entries()]
    .map(([scene, count]) => ({ scene, count }))
    .sort((a, b) => b.count - a.count || a.scene.localeCompare(b.scene, 'zh'))
  const daily = dates.map((date) => ({
    date,
    calories: roundQty(caloriesByDate.get(date) ?? 0)
  }))

  return {
    mealCount,
    snackCount,
    fruitCount,
    wasteCount,
    restockCount,
    totalCalories: roundQty(totalCalories),
    daily,
    comboCounts,
    consumedItems,
    waste: { count: wasteCount, quantity: wasteQuantity, reasons: wasteReasons },
    scenes
  }
}
