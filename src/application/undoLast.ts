import { AppError, ErrorCodes } from '@shared/errors'
import type { UndoResult } from '@shared/types'
import { parseOperationPayload } from '@domain/undoPayload'
import type { Clock, Repositories } from './repositories'

/**
 * 撤销最近一次操作（需求 4.5）：只允许撤销最近一条 undone=0 的日志；
 * 事务内按 payload 逆序恢复库存、恢复 / 删除本次新增或更新的补货行，置 undone=1。
 */
export function undoLast(deps: { repos: Repositories; clock: Clock }): UndoResult {
  const { repos } = deps
  const log = repos.logs.getLatestActive()
  if (!log) throw new AppError(ErrorCodes.NO_UNDOABLE)
  const payload = parseOperationPayload(log.payloadJson)

  repos.transaction.run(() => {
    // 逆序恢复各 item 消耗前数量
    for (const delta of [...payload.items].reverse()) {
      repos.inventory.applyQuantities([{ itemId: delta.itemId, quantity: delta.beforeQty }])
    }
    // 逆序恢复补货行：本次更新过的恢复旧建议数量，本次新增的删除
    for (const change of [...payload.shopping].reverse()) {
      if (change.existed) {
        repos.shopping.restorePending(change.id, change.oldSuggestedQty ?? 1)
      } else {
        repos.shopping.remove(change.id)
      }
    }
    repos.logs.markUndone(log.id)
  })

  return { logId: log.id, opType: log.opType }
}
