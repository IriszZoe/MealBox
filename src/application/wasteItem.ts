import { AppError, ErrorCodes } from '@shared/errors'
import type { LowStockView, WasteExpiredResult, WasteItemInput, WasteResult } from '@shared/types'
import { checkWasteAmount, computeLowStockSuggestions } from '@domain/consume'
import { isExpired } from '@domain/time'
import { roundQty } from '@domain/types'
import { buildOperationPayload, type PayloadItemDelta, type PayloadShoppingChange } from '@domain/undoPayload'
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

/**
 * 一键损耗全部过期（Phase 1 增强）：事务内按当前时钟重新筛选仍有库存的过期物品，
 * 全部清零并写一条多物品 waste 日志（item_id=null，reason='过期'），可由 undoLast 整体撤销。
 */
export function wasteExpired(deps: { repos: Repositories; clock: Clock }): WasteExpiredResult {
  const { repos, clock } = deps
  return repos.transaction.run(() => {
    const now = clock.now()
    const itemsById = new Map(repos.items.listItems().map((item) => [item.id, item]))
    const expiredRows = repos.inventory
      .listStock()
      .filter((stock) => stock.quantity > 0 && isExpired(stock.expireDate, now))
    if (expiredRows.length === 0) return { count: 0, names: [], lowStock: [] }

    const createdAt = now.toISOString()
    const deltas: PayloadItemDelta[] = []
    const shoppingChanges: PayloadShoppingChange[] = []
    const lowStock: LowStockView[] = []
    const quantityChanges: Array<{ itemId: number; quantity: number }> = []
    const names: string[] = []

    for (const stock of expiredRows) {
      const item = itemsById.get(stock.itemId)
      if (!item) continue
      const beforeQty = stock.quantity
      const afterQty = 0
      quantityChanges.push({ itemId: item.id, quantity: afterQty })
      deltas.push({ itemId: item.id, beforeQty, afterQty })
      names.push(item.name)
      const suggestions = computeLowStockSuggestions([
        { itemId: item.id, quantity: afterQty, minQuantity: stock.minQuantity }
      ]).map((suggestion) => ({ ...suggestion, itemName: item.name }))
      for (const suggestion of suggestions) {
        shoppingChanges.push(
          repos.shopping.upsertPending(suggestion.itemId, suggestion.suggestedQty, 'low_stock')
        )
        lowStock.push(suggestion)
      }
    }
    if (deltas.length === 0) return { count: 0, names: [], lowStock: [] }

    repos.inventory.applyQuantities(quantityChanges)
    const payload = buildOperationPayload({
      opType: 'waste',
      seed: null,
      scene: null,
      note: '一键损耗全部过期库存',
      reason: '过期',
      items: deltas,
      shopping: shoppingChanges
    })
    repos.logs.add({
      opType: 'waste',
      comboId: null,
      itemId: null,
      payloadJson: payload,
      createdAt
    })

    return { count: deltas.length, names, lowStock }
  })
}
