import type { AddMissingToShoppingResult, ShoppingListResponse } from '@shared/types'
import { AppError, ErrorCodes } from '@shared/errors'
import { getAlmostReadyCombos } from '@domain/meal'
import type { Clock, Repositories } from './repositories'

/** 补货清单页（需求 5.4）：待补货 / 已完成两个列表 */
export function getShoppingList(repos: Repositories): ShoppingListResponse {
  return {
    pending: repos.shopping.listByStatus('pending'),
    done: repos.shopping.listByStatus('done')
  }
}

/** 标记完成（不物理删除） */
export function markShoppingDone(repos: Repositories, id: number): void {
  repos.shopping.markDone(id)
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
