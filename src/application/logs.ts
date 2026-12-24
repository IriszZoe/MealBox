import type {
  OperationLog,
  OperationLogDetail,
  OperationLogView,
  UndoPreview
} from '@shared/types'
import type { DomainCombo, DomainItemInfo } from '@domain/types'
import { parseOperationPayload } from '@domain/undoPayload'
import { roundQty } from '@domain/types'
import type { Clock, Repositories } from './repositories'

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : String(Math.round(qty * 100) / 100)
}

interface LogLookups {
  itemsById: Map<number, DomainItemInfo>
  combosById: Map<number, DomainCombo>
}

function buildLookups(repos: Repositories): LogLookups {
  const itemsById = new Map(repos.items.listItems().map((item) => [item.id, item]))
  const combosById = new Map(
    [...repos.combos.listByType('recipe'), ...repos.combos.listByType('snack_pack'), ...repos.combos.listByType('fruit_pack')]
      .map((combo) => [combo.id, combo])
  )
  return { itemsById, combosById }
}

/** 按 payload 与 combo / item 名生成日志摘要与详情（不编造）；解析失败保留兜底摘要 */
function describeLog(
  log: OperationLog,
  lookups: LogLookups
): { summary: string; note: string | null; detail: OperationLogDetail | null } {
  let summary = `操作#${log.id}`
  let note: string | null = null
  let detail: OperationLogDetail | null = null
  try {
    const payload = parseOperationPayload(log.payloadJson)
    note = payload.note ?? null
    const itemsDetail = payload.items.map((delta) => ({
      itemId: delta.itemId,
      name: lookups.itemsById.get(delta.itemId)?.name ?? `#${delta.itemId}`,
      beforeQty: delta.beforeQty,
      afterQty: delta.afterQty
    }))
    let totalCalories = 0
    if (log.opType === 'meal' || log.opType === 'snack' || log.opType === 'fruit') {
      for (const delta of payload.items) {
        const item = lookups.itemsById.get(delta.itemId)
        if (!item || item.caloriesPerUnit === null || item.caloriesPerUnit === undefined) continue
        const used = delta.beforeQty - delta.afterQty
        if (used > 0) totalCalories += used * item.caloriesPerUnit
      }
    }
    detail = {
      items: itemsDetail,
      scene: payload.scene,
      seed: payload.seed,
      reason: payload.reason ?? null,
      totalCalories: roundQty(totalCalories)
    }
    const movedQty = payload.items.reduce(
      (acc, delta) =>
        acc + (log.opType === 'restock' ? delta.afterQty - delta.beforeQty : delta.beforeQty - delta.afterQty),
      0
    )
    if (log.opType === 'meal' || log.opType === 'snack') {
      const combo = log.comboId !== null ? lookups.combosById.get(log.comboId) : null
      summary = combo ? combo.name : `组合#${log.comboId}`
    } else if (log.opType === 'fruit') {
      const item = log.itemId !== null ? lookups.itemsById.get(log.itemId) : null
      summary = item ? `吃掉 ${item.name}` : `物品#${log.itemId}`
    } else if (log.opType === 'restock') {
      const item = log.itemId !== null ? lookups.itemsById.get(log.itemId) : null
      summary = item
        ? `补货入库 ${item.name} ×${formatQty(roundQty(movedQty))}`
        : `补货入库 #${log.itemId}`
    } else {
      const reason = payload.reason ? `（${payload.reason}）` : ''
      if (log.itemId !== null) {
        const item = lookups.itemsById.get(log.itemId)
        summary = item
          ? `损耗 ${item.name} ×${formatQty(roundQty(movedQty))}${reason}`
          : `损耗 #${log.itemId}${reason}`
      } else {
        const names = itemsDetail.map((item) => item.name)
        summary =
          names.length > 0
            ? `损耗 ${names.length} 件：${names.slice(0, 3).join('、')}${names.length > 3 ? ' 等' : ''}${reason}`
            : `损耗 #${log.id}${reason}`
      }
    }
  } catch {
    // payload 解析失败时保留兜底摘要，不让整页崩掉
  }
  return { summary, note, detail }
}

/**
 * 操作记录页（需求 5.5）：类型 + 时间 + 摘要 + 状态（可撤销 / 已撤销）+ 展开详情。
 * 摘要由 payload 与 combo / item 名生成，不编造。
 */
export function getOperationLogs(
  deps: { repos: Repositories; clock: Clock },
  includeUndone: boolean
): OperationLogView[] {
  const { repos } = deps
  const lookups = buildLookups(repos)
  const views: OperationLogView[] = []
  for (const log of repos.logs.listLogs()) {
    if (!includeUndone && log.undone) continue
    const { summary, note, detail } = describeLog(log, lookups)
    views.push({
      id: log.id,
      opType: log.opType,
      summary,
      note,
      createdAt: log.createdAt,
      undone: log.undone,
      detail
    })
  }
  return views
}

/** 顶栏撤销按钮：最近一条未撤销日志的摘要；没有时返回 null */
export function getUndoPreview(repos: Repositories): UndoPreview | null {
  const log = repos.logs.getLatestActive()
  if (!log) return null
  const { summary } = describeLog(log, buildLookups(repos))
  return { logId: log.id, opType: log.opType, summary }
}

/** 最近一条正餐日志的 seed（不论是否撤销），供设置页一键填入复现 */
export function getLastMealSeed(repos: Repositories): string | null {
  for (const log of repos.logs.listLogs()) {
    if (log.opType !== 'meal') continue
    try {
      const payload = parseOperationPayload(log.payloadJson)
      return payload.seed
    } catch {
      // 跳过损坏 payload 的日志
    }
  }
  return null
}
