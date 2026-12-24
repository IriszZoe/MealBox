import type {
  AddMissingToShoppingResult,
  RestockResult,
  ShoppingListResponse
} from '@shared/types'
import { AppError, ErrorCodes } from '@shared/errors'
import { getAlmostReadyCombos } from '@domain/meal'
import { roundQty } from '@domain/types'
import { buildOperationPayload, type PayloadShoppingChange } from '@domain/undoPayload'
import type { Clock, Repositories } from './repositories'

/** 补货清单页（需求 5.4）：待补货 / 已完成两个列表 */
export function getShoppingList(repos: Repositories): ShoppingListResponse {
  return {
    pending: repos.shopping.listByStatus('pending'),
    done: repos.shopping.listByStatus('done')
  }
}

/**
 * 已买到：入库 + 标记完成 + 写 restock 日志（可撤销）。
 * 事务内校验 pending 行、库存加建议量、置 done；payload 记录库存前后数量与补货行旧状态，
 * undoLast 会恢复库存并把补货行回到 pending。
 */
export function restockShoppingItem(
  deps: { repos: Repositories; clock: Clock },
  id: number
): RestockResult {
  const { repos, clock } = deps
  return repos.transaction.run(() => {
    const row = repos.shopping.listByStatus('pending').find((entry) => entry.id === id)
    if (!row) throw new AppError(ErrorCodes.SHOPPING_NOT_FOUND)
    const stock = repos.inventory.getStock(row.itemId)
    if (!stock) throw new AppError(ErrorCodes.ITEM_NOT_FOUND)

    const createdAt = clock.now().toISOString()
    const beforeQty = stock.quantity
    const afterQty = roundQty(beforeQty + row.suggestedQty)
    repos.inventory.applyQuantities([{ itemId: row.itemId, quantity: afterQty }])
    repos.shopping.markDone(row.id)

    const shoppingChanges: PayloadShoppingChange[] = [
      { id: row.id, existed: true, oldStatus: 'pending', oldSuggestedQty: row.suggestedQty }
    ]
    const payload = buildOperationPayload({
      opType: 'restock',
      seed: null,
      scene: null,
      note: null,
      items: [{ itemId: row.itemId, beforeQty, afterQty }],
      shopping: shoppingChanges
    })
    const log = repos.logs.add({
      opType: 'restock',
      comboId: null,
      itemId: row.itemId,
      payloadJson: payload,
      createdAt
    })
    return {
      shoppingId: row.id,
      itemId: row.itemId,
      itemName: row.itemName,
      quantityAdded: row.suggestedQty,
      logId: log.id
    }
  })
}

/** 取消待补货：仅删除 pending 行，不改库存、不写操作日志（不可撤销，决策 1.20） */
export function cancelPendingShopping(repos: Repositories, id: number): void {
  const row = repos.shopping.listByStatus('pending').find((entry) => entry.id === id)
  if (!row) throw new AppError(ErrorCodes.SHOPPING_NOT_FOUND)
  repos.shopping.remove(row.id)
}

/**
 * “差一点能做”菜谱的缺料加入补货清单（需求 4.2 / 5.1）：
 * 按当前库存重新计算该菜谱的缺料（过期物品不算缺料，不加入），
 * 以 reason='missing_for_recipe' 写入；同 item 已有 pending 时沿用 1.12 的合并策略
 * （数量取 max、来源保留原值）。
 */
export function addMissingToShopping(
  deps: { repos: Repositories; clock: Clock },
  comboId: number
): AddMissingToShoppingResult {
  const { repos, clock } = deps
  const combos = repos.combos.listByType('recipe')
  if (!combos.some((combo) => combo.id === comboId)) {
    throw new AppError(ErrorCodes.COMBO_NOT_FOUND)
  }
  const entry = getAlmostReadyCombos({
    combos,
    items: repos.items.listItems(),
    inventory: repos.inventory.listStock(),
    favorites: [],
    now: clock.now()
  }).find((candidate) => candidate.comboId === comboId)
  const missing = entry?.missing ?? []
  if (missing.length === 0) return { comboId, added: [] }

  const added = repos.transaction.run(() => {
    for (const item of missing) {
      repos.shopping.upsertPending(item.itemId, item.missingQty, 'missing_for_recipe')
    }
    return missing
  })
  return { comboId, added }
}
