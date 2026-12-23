import { AppError, ErrorCodes } from '@shared/errors'
import type { WasteItemInput, WasteResult } from '@shared/types'
import { checkWasteAmount, computeLowStockSuggestions } from '@domain/consume'
import { roundQty } from '@domain/types'
import { buildOperationPayload } from '@domain/undoPayload'
import type { Clock, Repositories } from './repositories'

/**
 * 损耗（需求 4.6）：数量默认 1 可部分或全部，不超过库存；
 * 过期物品只能走损耗通道；写 waste 日志（含原因 / 备注）；低库存进补货；可撤销。
 */
export function wasteItem(
  deps: { repos: Repositories; clock: Clock },
  input: WasteItemInput
): WasteResult {
  const { repos, clock } = deps
  const item = repos.items.listItems().find((entry) => entry.id === input.itemId)
  if (!item) throw new AppError(ErrorCodes.ITEM_NOT_FOUND)
  const stock = repos.inventory.getStock(input.itemId)
  const check = checkWasteAmount(stock, input.quantity)
  if (!check.ok) throw new AppError(check.code)
  const current = stock!

  return repos.transaction.run(() => {
    const createdAt = clock.now().toISOString()
    const beforeQty = current.quantity
    const afterQty = roundQty(beforeQty - input.quantity)
    repos.inventory.applyQuantities([{ itemId: item.id, quantity: afterQty }])

    const lowStock = computeLowStockSuggestions([
      { itemId: item.id, quantity: afterQty, minQuantity: current.minQuantity }
    ]).map((suggestion) => ({ ...suggestion, itemName: item.name }))
    const shoppingChanges = lowStock.map((entry) =>
      repos.shopping.upsertPending(entry.itemId, entry.suggestedQty, 'low_stock')
    )

    const payload = buildOperationPayload({
      opType: 'waste',
      seed: null,
      scene: null,
      note: input.note ?? null,
      reason: input.reason,
      items: [{ itemId: item.id, beforeQty, afterQty }],
      shopping: shoppingChanges
    })
    repos.logs.add({
      opType: 'waste',
      comboId: null,
      itemId: item.id,
      payloadJson: payload,
      createdAt
    })

    return { itemId: item.id, name: item.name, quantity: input.quantity, lowStock }
  })
}
