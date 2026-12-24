import type {
  AlmostReadyView,
  MealIngredientView,
  RecommendMealInput,
  RecommendMealResponse,
  RecommendMealResult
} from '@shared/types'
import { DEDUP_NOTES, getAlmostReadyCombos, recommendMealCombos } from '@domain/meal'
import { normalizeSeed } from '@domain/random'
import { getExpiryStatus } from '@domain/time'
import { roundQty, type DomainCombo, type DomainItemInfo, type DomainStockLine, type MealLogLine } from '@domain/types'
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

/** 推荐卡“所需食材与做后余量”（正餐与餐后彩蛋共用） */
export function buildIngredientsView(
  combo: DomainCombo,
  items: DomainItemInfo[],
  inventory: DomainStockLine[],
  now: Date
): MealIngredientView[] {
  const itemsById = new Map(items.map((item) => [item.id, item]))
  const stockByItem = new Map(inventory.map((line) => [line.itemId, line]))
  return combo.items.map((line) => {
    const item = itemsById.get(line.itemId)
    const stock = stockByItem.get(line.itemId)
    const currentQty = stock?.quantity ?? 0
    return {
      itemId: line.itemId,
      name: item?.name ?? `物品#${line.itemId}`,
      unit: item?.unit ?? null,
      requiredQty: line.requiredQty,
      currentQty,
      afterQty: roundQty(currentQty - line.requiredQty),
      expiryStatus: getExpiryStatus(stock?.expireDate ?? null, now)
    }
  })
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
  const combosById = new Map(combos.map((combo) => [combo.id, combo]))

  const uiResult: RecommendMealResult = {
    recommendations: result.recommendations.map((rec) => {
      const combo = combosById.get(rec.comboId)
      return {
        comboId: rec.comboId,
        name: rec.name,
        reason: rec.reason,
        calories: rec.calories,
        stepsText: rec.stepsText,
        ingredients: combo ? buildIngredientsView(combo, items, inventory, now) : []
      }
    }),
    dedupNote: DEDUP_NOTES[result.dedupLevel],
    repeatFallback: result.repeatFallback,
    refreshExhausted: result.refreshExhausted,
    seed,
    candidateCount: result.candidateCount,
    remainingCount: result.remainingCount
  }
  const almostReadyView: AlmostReadyView[] = almostReady.map((entry) => ({
    comboId: entry.comboId,
    name: entry.name,
    missing: entry.missing,
    expired: entry.expired
  }))
  return { result: uiResult, almostReady: almostReadyView }
}
