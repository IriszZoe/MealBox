import type { PickFruitInput, PickFruitResponse } from '@shared/types'
import { pickFruits } from '@domain/pick'
import { normalizeSeed } from '@domain/random'
import type { Clock, Repositories } from './repositories'
import { getSettings } from './settings'
import { generateSeed } from './recommendMeal'

/** 水果盲盒抽取（需求 4.7）：候选 = fruit 且库存 ≥ 1 且未过期；临期 → 偏爱 → seed 随机 */
export function pickFruit(
  deps: { repos: Repositories; clock: Clock },
  input: PickFruitInput
): PickFruitResponse {
  const { repos, clock } = deps
  const settings = getSettings(repos.settings)
  const seed = normalizeSeed(settings.fixedSeed) ?? generateSeed()

  const items = repos.items.listItems()
  const inventory = repos.inventory.listStock()
  const itemsById = new Map(items.map((item) => [item.id, item]))
  const stockByItem = new Map(inventory.map((line) => [line.itemId, line]))
  const result = pickFruits({
    items,
    inventory,
    favorites: repos.favorites.listFavoriteIds(),
    now: clock.now(),
    seed,
    excludedItemIds: input.excludedItemIds
  })

  return {
    picks: result.picks.map((pick) => ({
      itemId: pick.itemId,
      name: pick.name,
      icon: pick.icon,
      calories: pick.calories,
      reason: pick.reason,
      remainingQty: stockByItem.get(pick.itemId)?.quantity ?? 0,
      unit: itemsById.get(pick.itemId)?.unit ?? null
    })),
    exhausted: result.exhausted,
    seed,
    candidateCount: result.candidateCount
  }
}
