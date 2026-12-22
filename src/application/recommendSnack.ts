import type { RecommendSnackInput, RecommendSnackResponse } from '@shared/types'
import { recommendSnackCombos } from '@domain/meal'
import { normalizeSeed } from '@domain/random'
import type { Clock, Repositories } from './repositories'
import { getSettings } from './settings'
import { generateSeed } from './recommendMeal'

/**
 * 餐后彩蛋推荐（需求 4.8）：snack_pack / fruit_pack，库存满足且未过期；
 * 临期 → 偏爱 → 场景 → seed 随机；不受 7 天正餐去重限制。
 */
export function recommendSnack(
  deps: { repos: Repositories; clock: Clock },
  input: RecommendSnackInput
): RecommendSnackResponse {
  const { repos, clock } = deps
  const settings = getSettings(repos.settings)
  const seed = normalizeSeed(settings.fixedSeed) ?? generateSeed()

  const result = recommendSnackCombos({
    combos: repos.combos.listByType('snack_pack').concat(repos.combos.listByType('fruit_pack')),
    items: repos.items.listItems(),
    inventory: repos.inventory.listStock(),
    favorites: repos.favorites.listFavoriteIds(),
    scene: settings.lastScene,
    now: clock.now(),
    seed,
    excludedComboIds: input.excludedComboIds
  })

  return {
    recommendations: result.recommendations.map((rec) => ({
      comboId: rec.comboId,
      name: rec.name,
      reason: rec.reason,
      calories: rec.calories,
      stepsText: rec.stepsText
    })),
    refreshExhausted: result.refreshExhausted,
    seed
  }
}
