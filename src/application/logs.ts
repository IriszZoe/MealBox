import type { OperationLogView } from '@shared/types'
import { parseOperationPayload } from '@domain/undoPayload'
import { roundQty } from '@domain/types'
import type { Clock, Repositories } from './repositories'

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : String(Math.round(qty * 100) / 100)
}

/**
 * 操作记录页（需求 5.5）：类型 + 时间 + 摘要 + 状态（可撤销 / 已撤销）。
 * 摘要由 payload 与 combo / item 名生成，不编造。
 */
export function getOperationLogs(
  deps: { repos: Repositories; clock: Clock },
  includeUndone: boolean
): OperationLogView[] {
  const { repos } = deps
  const itemsById = new Map(repos.items.listItems().map((item) => [item.id, item]))
  const combosById = new Map(
    [...repos.combos.listByType('recipe'), ...repos.combos.listByType('snack_pack'), ...repos.combos.listByType('fruit_pack')]
      .map((combo) => [combo.id, combo])
  )

  const views: OperationLogView[] = []
  for (const log of repos.logs.listLogs()) {
    if (!includeUndone && log.undone) continue
    let summary = `操作#${log.id}`
    let note: string | null = null
    try {
      const payload = parseOperationPayload(log.payloadJson)
      note = payload.note ?? null
      const wastedQty = payload.items.reduce((acc, delta) => acc + (delta.beforeQty - delta.afterQty), 0)
      if (log.opType === 'meal' || log.opType === 'snack') {
        const combo = log.comboId !== null ? combosById.get(log.comboId) : null
        summary = combo ? combo.name : `组合#${log.comboId}`
      } else if (log.opType === 'fruit') {
        const item = log.itemId !== null ? itemsById.get(log.itemId) : null
        summary = item ? `吃掉 ${item.name}` : `物品#${log.itemId}`
      } else {
        const item = log.itemId !== null ? itemsById.get(log.itemId) : null
        const reason = payload.reason ? `（${payload.reason}）` : ''
        summary = item
          ? `损耗 ${item.name} ×${formatQty(roundQty(wastedQty))}${reason}`
          : `损耗 #${log.itemId}${reason}`
      }
    } catch {
      // payload 解析失败时保留兜底摘要，不让整页崩掉
    }
    views.push({
      id: log.id,
      opType: log.opType,
      summary,
      note,
      createdAt: log.createdAt,
      undone: log.undone
    })
  }
  return views
}

/** 顶栏撤销按钮的禁用态：是否有未撤销日志 */
export function hasUndoable(repos: Repositories): boolean {
  return repos.logs.getLatestActive() !== null
}
