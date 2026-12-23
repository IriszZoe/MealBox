import { AppError, ErrorCodes } from '@shared/errors'
import type { Scene } from '@shared/constants'
import type { ConfirmConsumeResult } from '@shared/types'
import { computeLowStockSuggestions, checkComboConsumable } from '@domain/consume'
import { roundQty } from '@domain/types'
import { buildOperationPayload } from '@domain/undoPayload'
import type { Clock, Repositories } from './repositories'

/**
 * 正餐 / 餐后彩蛋共用的组合消耗（需求 4.4）：
 * 重新校验（未过期 → 库存满足）→ 事务内扣库存 → 低库存进补货 → 写日志 payload。
 */
export function confirmComboConsume(
  deps: { repos: Repositories; clock: Clock },
  input: { comboId: number; opType: 'meal' | 'snack'; seed: string | null; scene: Scene | null }
): ConfirmConsumeResult {
  const { repos, clock } = deps
  const combo = repos.combos.getWithItems(input.comboId)
  if (!combo) throw new AppError(ErrorCodes.COMBO_NOT_FOUND)

  const items = repos.items.listItems()
  const itemsById = new Map(items.map((item) => [item.id, item]))
  const inventory = repos.inventory.listStock()
  const stockById = new Map(inventory.map((line) => [line.itemId, line]))

  const check = checkComboConsumable(combo, items, inventory, clock.now())
  if (!check.ok) throw new AppError(check.code)

  return repos.transaction.run(() => {
    // 事务内所有表的时间戳统一由同一个 clock 实例生成
    const createdAt = clock.now().toISOString()

    const consumed = []
    const deltas: Array<{ itemId: number; quantity: number }> = []
    for (const line of combo.items) {
      const stock = stockById.get(line.itemId)
      const item = itemsById.get(line.itemId)
      if (!stock || !item) throw new AppError(ErrorCodes.ITEM_NOT_FOUND)
      const beforeQty = stock.quantity
      const afterQty = roundQty(beforeQty - line.requiredQty)
      consumed.push({
        itemId: line.itemId,
        name: item.name,
        beforeQty,
        afterQty,
        unit: item.unit ?? null
      })
      deltas.push({ itemId: line.itemId, quantity: afterQty })
    }
    repos.inventory.applyQuantities(deltas)

    // 低库存进补货：直接复用扣减后的数量（deltas），避免二次重算漂移
    const afterQtyByItem = new Map(deltas.map((delta) => [delta.itemId, delta.quantity]))
    const lowStock = computeLowStockSuggestions(
      combo.items.map((line) => ({
        itemId: line.itemId,
        quantity: afterQtyByItem.get(line.itemId) ?? 0,
        minQuantity: stockById.get(line.itemId)?.minQuantity ?? 0
      }))
    ).map((suggestion) => ({
      ...suggestion,
      itemName: itemsById.get(suggestion.itemId)?.name ?? `#${suggestion.itemId}`
    }))
    const shoppingChanges = lowStock.map((entry) =>
      repos.shopping.upsertPending(entry.itemId, entry.suggestedQty, 'low_stock')
    )

    const payload = buildOperationPayload({
      opType: input.opType,
      seed: input.seed,
      scene: input.scene,
      note: null,
      items: consumed.map((entry) => ({
        itemId: entry.itemId,
        beforeQty: entry.beforeQty,
        afterQty: entry.afterQty
      })),
      shopping: shoppingChanges
    })
    repos.logs.add({
      opType: input.opType,
      comboId: combo.id,
      itemId: null,
      payloadJson: payload,
      createdAt
    })

    // 正餐确认写回上次场景（设置页展示用）
    if (input.opType === 'meal' && input.scene !== null) {
      repos.settings.set('last_scene', input.scene)
    }

    return {
      comboId: combo.id,
      name: combo.name,
      consumed,
      lowStock,
      seed: input.seed,
      scene: input.scene
    }
  })
}
