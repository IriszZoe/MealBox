import type {
  AlmostReadyView,
  RecommendMealInput,
  RecommendMealResponse,
  RecommendMealResult
} from '@shared/types'
import { getAlmostReadyCombos, recommendMealCombos } from '@domain/meal'
import { normalizeSeed } from '@domain/random'
import type { DomainCombo, DomainItemInfo, DomainStockLine, MealLogLine } from '@domain/types'
import type { Clock, Repositories } from './repositories'
import { getSettings } from './settings'

/** fixed_seed 未设置时现场生成并随结果 / 日志记录（docs/rules.md 1.2） */
export function generateSeed(): string {
  return `seed-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export interface RecommendMealDeps {
  repos: Repositories
  clock: Clock
}

/** 正餐盲盒推荐 + “差一点能做”缺料列表（课时 6：只做推荐，不做确认消耗） */
export function recommendMeal(deps: RecommendMealDeps, input: RecommendMealInput): RecommendMealResponse {
  const { repos, clock } = deps
  const settings = getSettings(repos.settings)
  const fixedSeed = normalizeSeed(settings.fixedSeed)
  const seed = fixedSeed ?? generateSeed()
  const now = clock.now()

  const combos: DomainCombo[] = repos.combos.listByType('recipe')
  const items: DomainItemInfo[] = repos.items.listItems()
  const inventory: DomainStockLine[] = repos.inventory.listStock()
  const favorites = repos.favorites.listFavoriteIds()
  const recentMeals: MealLogLine[] = repos.logs.listMealLogs()

  const evaluationInput = { combos, items, inventory, favorites, now }
  const result = recommendMealCombos({
    ...evaluationInput,
    scene: input.scene,
    seed,
    recentMeals,
    excludedComboIds: input.excludedComboIds
  })
  const almostReady = getAlmostReadyCombos(evaluationInput)

  const uiResult: RecommendMealResult = {
    recommendations: result.recommendations.map((rec) => ({
      comboId: rec.comboId,
      name: rec.name,
      reason: rec.reason,
      calories: rec.calories,
      stepsText: rec.stepsText
    })),
    dedupNote: result.dedupLevel === 'week' ? '7 天内没重复' : result.repeatFallback ? '本周已吃过，按库存重新推荐' : '最近 3 天没重复',
    repeatFallback: result.repeatFallback,
    refreshExhausted: result.refreshExhausted,
    seed
  }
  const almostReadyView: AlmostReadyView[] = almostReady.map((entry) => ({
    comboId: entry.comboId,
    name: entry.name,
    missing: entry.missing,
    expired: entry.expired
  }))
  return { result: uiResult, almostReady: almostReadyView }
}
