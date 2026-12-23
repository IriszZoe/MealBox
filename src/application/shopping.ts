import type { ShoppingListResponse } from '@shared/types'
import type { Repositories } from './repositories'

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
