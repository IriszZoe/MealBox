import { AppError, ErrorCodes } from '@shared/errors'
import type { ConfirmFruitInput, ConfirmFruitResult } from '@shared/types'
import { checkFruitConsumable, computeLowStockSuggestions } from '@domain/consume'
import { roundQty } from '@domain/types'
import { normalizeSeed } from '@domain/random'
import { buildOperationPayload } from '@domain/undoPayload'
import type { Clock, Repositories } from './repositories'

/** 水果确认吃掉（需求 4.4）：校验 → 扣 1 → 低库存进补货 → 写 fruit 日志 */
export function confirmFruit(
  deps: { repos: Repositories; clock: Clock },
  input: ConfirmFruitInput
): ConfirmFruitResult {
  const { repos, clock } = deps
  const item = repos.items.listItems().find((entry) => entry.id === input.itemId)
  if (!item) throw new AppError(ErrorCodes.ITEM_NOT_FOUND)
  const stock = repos.inventory.getStock(input.itemId)
  const check = checkFruitConsumable(item, stock, clock.now())
  if (!check.ok) throw new AppError(check.code)
  const current = stock!

  return repos.transaction.run(() => {
    const createdAt = clock.now().toISOString()
    const beforeQty = current.quantity
    const afterQty = roundQty(beforeQty - 1)
    repos.inventory.applyQuantities([{ itemId: item.id, quantity: afterQty }])

    const lowStock = computeLowStockSuggestions([
      { itemId: item.id, quantity: afterQty, minQuantity: current.minQuantity }
    ]).map((suggestion) => ({ ...suggestion, itemName: item.name }))
    const shoppingChanges = lowStock.map((entry) =>
      repos.shopping.upsertPending(entry.itemId, entry.suggestedQty, 'low_stock')
    )

    const payload = buildOperationPayload({
      opType: 'fruit',
      seed: normalizeSeed(input.seed ?? null),
      scene: null,
      note: null,
      items: [{ itemId: item.id, beforeQty, afterQty }],
      shopping: shoppingChanges
    })
    repos.logs.add({ opType: 'fruit', comboId: null, itemId: item.id, payloadJson: payload, createdAt })

    return { itemId: item.id, name: item.name, beforeQty, afterQty, lowStock }
  })
}
