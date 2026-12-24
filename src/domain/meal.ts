import { MEAL_DEDUP_DAYS, MEAL_DEDUP_FALLBACK_DAYS } from '@shared/constants'
import type { Scene } from '@shared/constants'
import { computeComboCalories } from './calories'
import { seededTiebreak } from './random'
import type {
  ComboEvaluationInput,
  ScoredCandidate,
  ScoreWeights
} from './internal'
import {
  buildItemsById,
  buildStockByItem,
  evaluateCombo,
  scoreCandidate
} from './internal'
import type {
  ExpiredItemEntry,
  MealLogLine,
  MissingItem
} from './types'

/** 打分权重：临期 > 偏爱 > 场景；库存充足度归一化封顶 */
export const SCORE_NEAR_EXPIRY = 30
export const SCORE_FAVORITE = 20
export const SCORE_SCENE = 10
export const SCORE_STOCK_MAX = 10

/** 7 天去重降级链：排除 7 天 → 放宽 3 天 → 不排除并返回 repeatFallback */
export type DedupLevel = 'week' | 'three_days' | 'fallback'

export const DEDUP_NOTES: Record<DedupLevel, string> = {
  week: '7 天内没重复',
  three_days: '最近 3 天没重复',
  fallback: '本周已吃过，按库存重新推荐'
}

const DEDUP_WINDOW_HOURS: Record<Exclude<DedupLevel, 'fallback'>, number> = {
  week: MEAL_DEDUP_DAYS * 24,
  three_days: MEAL_DEDUP_FALLBACK_DAYS * 24
}

/** 取滚动窗口（小时）内 undone=0 的 meal 日志 combo_id 集合；168 小时滚动窗口，不是自然周 */
export function collectDedupIds(recentMeals: MealLogLine[], now: Date, hours: number): Set<number> {
  const cutoff = now.getTime() - hours * 3600 * 1000
  const ids = new Set<number>()
  for (const log of recentMeals) {
    if (log.undone) continue
    const t = new Date(log.createdAt).getTime()
    if (!Number.isNaN(t) && t >= cutoff) ids.add(log.comboId)
  }
  return ids
}

export interface MealRecommendInput extends ComboEvaluationInput {
  scene: Scene
  seed: string
  recentMeals: MealLogLine[]
  /** “换一批”传入已展示的 combo_id 列表 */
  excludedComboIds?: number[]
}

export interface MealRecommendation {
  comboId: number
  name: string
  reason: string[]
  calories: number
  stepsText: string | null
  score: number
}

export interface MealRecommendResult {
  dedupLevel: DedupLevel
  repeatFallback: boolean
  /** “换一批”把当前候选全部排除时为 true，UI 提示换完了 */
  refreshExhausted: boolean
  recommendations: MealRecommendation[]
  /** 去重降级后、排除已看之前的候选总数 */
  candidateCount: number
  /** 排除已看后剩余可展示候选数（含当前条） */
  remainingCount: number
}

/** 正餐推荐：候选过滤 + 7 天去重降级链 + 打分排序 + 同分 seed 打乱 */
export function recommendMealCombos(input: MealRecommendInput): MealRecommendResult {
  const ctx = {
    itemsById: buildItemsById(input.items),
    stockByItem: buildStockByItem(input.inventory),
    favoriteSet: new Set(input.favorites),
    now: input.now
  }
  const excluded = new Set(input.excludedComboIds ?? [])
  const recipes = input.combos.filter((combo) => combo.type === 'recipe')
  const satisfiable = recipes
    .map((combo) => evaluateCombo(combo, ctx))
    .filter((entry) => entry.satisfiable)

  // 库存本身无可做菜谱时不进入去重降级链（决策 1.4）：repeatFallback 的语义
  // 是“本周已吃过”，空库存应提示看“差一点能做”列表，不能误报成重复。
  if (satisfiable.length === 0) {
    return {
      dedupLevel: 'week',
      repeatFallback: false,
      refreshExhausted: false,
      recommendations: [],
      candidateCount: 0,
      remainingCount: 0
    }
  }

  let dedupLevel: DedupLevel = 'week'
  const weekIds = collectDedupIds(input.recentMeals, input.now, DEDUP_WINDOW_HOURS.week)
  let candidates = satisfiable.filter((entry) => !weekIds.has(entry.combo.id))
  if (candidates.length === 0) {
    dedupLevel = 'three_days'
    const threeDayIds = collectDedupIds(input.recentMeals, input.now, DEDUP_WINDOW_HOURS.three_days)
    candidates = satisfiable.filter((entry) => !threeDayIds.has(entry.combo.id))
  }
  if (candidates.length === 0) {
    dedupLevel = 'fallback'
    candidates = satisfiable
  }

  // 场景优先：非“随便”时优先只在带该场景标签的候选里推荐；一条匹配都没有才回退全部候选
  if (input.scene !== '随便') {
    const sceneMatched = candidates.filter((entry) => entry.combo.sceneTags.includes(input.scene))
    if (sceneMatched.length > 0) {
      candidates = sceneMatched
    }
  }

  const beforeExclusion = candidates.length
  candidates = candidates.filter((entry) => !excluded.has(entry.combo.id))
  const refreshExhausted = candidates.length === 0 && beforeExclusion > 0 && excluded.size > 0

  const weights: ScoreWeights = {
    nearExpiryScore: SCORE_NEAR_EXPIRY,
    favoriteScore: SCORE_FAVORITE,
    sceneScore: SCORE_SCENE,
    stockScoreMax: SCORE_STOCK_MAX,
    stockBonus: true
  }
  const scored: ScoredCandidate[] = candidates.map((entry) =>
    scoreCandidate(entry.combo, ctx, input.scene, weights)
  )
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      seededTiebreak(input.seed, a.combo.id, 'combo') - seededTiebreak(input.seed, b.combo.id, 'combo')
  )

  // 按得分权重 + seed 加权随机抽取首选：高分更容易被抽到，但不保证每次都是最高分，避免总是同一道
  const ordered = pickWeightedFirst(scored, input.seed)
  const recommendations = ordered.map<MealRecommendation>(({ combo, score, reason }) => ({
    comboId: combo.id,
    name: combo.name,
    reason: [...reason, DEDUP_NOTES[dedupLevel]],
    calories: computeComboCalories(combo.items, ctx.itemsById),
    stepsText: combo.stepsText,
    score
  }))

  return {
    dedupLevel,
    repeatFallback: dedupLevel === 'fallback',
    refreshExhausted,
    recommendations,
    candidateCount: beforeExclusion,
    remainingCount: candidates.length
  }
}

/**
 * 确定性加权随机排序（仅正餐）：
 * 权重 = 1 + sqrt(score)，用 seed 哈希决定抽中项并移到首位；同 seed 同候选集结果稳定，
 * 不同 seed（每次“今天吃什么”）会让首选在候选间变化，换一批仍通过 excludedComboIds 去重。
 */
function pickWeightedFirst(sorted: ScoredCandidate[], seed: string): ScoredCandidate[] {
  if (sorted.length <= 1) return sorted
  const weights = sorted.map((entry) => 1 + Math.sqrt(Math.max(0, entry.score)))
  const totalWeight = weights.reduce((acc, weight) => acc + weight, 0)
  if (totalWeight <= 0) return sorted
  const draw = (seededTiebreak(seed, 'weighted-pick', 'meal') % 1_000_000) / 1_000_000
  let acc = 0
  let pickedIndex = sorted.length - 1
  for (let index = 0; index < sorted.length; index += 1) {
    acc += weights[index]
    if (draw * totalWeight < acc) {
      pickedIndex = index
      break
    }
  }
  return [
    sorted[pickedIndex],
    ...sorted.slice(0, pickedIndex),
    ...sorted.slice(pickedIndex + 1)
  ]
}

export interface AlmostReadyEntry {
  comboId: number
  name: string
  missing: MissingItem[]
  expired: ExpiredItemEntry[]
}

/** “差一点能做”缺料列表：不满足库存的菜谱，过期食材单独提示不算缺料 */
export function getAlmostReadyCombos(input: ComboEvaluationInput): AlmostReadyEntry[] {
  const ctx = {
    itemsById: buildItemsById(input.items),
    stockByItem: buildStockByItem(input.inventory),
    favoriteSet: new Set(input.favorites),
    now: input.now
  }
  const entries: AlmostReadyEntry[] = []
  for (const combo of input.combos) {
    if (combo.type !== 'recipe') continue
    const evaluation = evaluateCombo(combo, ctx)
    if (evaluation.satisfiable) continue
    if (evaluation.missing.length === 0 && evaluation.expired.length === 0) continue
    entries.push({
      comboId: combo.id,
      name: combo.name,
      missing: evaluation.missing,
      expired: evaluation.expired
    })
  }
  return entries.sort((a, b) => a.missing.length - b.missing.length || a.comboId - b.comboId)
}

export interface SnackRecommendInput extends ComboEvaluationInput {
  scene: Scene
  seed: string
  excludedComboIds?: number[]
}

export interface SnackRecommendResult {
  refreshExhausted: boolean
  recommendations: MealRecommendation[]
}

/** 餐后彩蛋（零食包 / 水果拼盘）：同正餐打分，但不参与 7 天正餐去重 */
export function recommendSnackCombos(input: SnackRecommendInput): SnackRecommendResult {
  const ctx = {
    itemsById: buildItemsById(input.items),
    stockByItem: buildStockByItem(input.inventory),
    favoriteSet: new Set(input.favorites),
    now: input.now
  }
  const excluded = new Set(input.excludedComboIds ?? [])
  const packs = input.combos.filter(
    (combo) => combo.type === 'snack_pack' || combo.type === 'fruit_pack'
  )
  const satisfiable = packs
    .map((combo) => evaluateCombo(combo, ctx))
    .filter((entry) => entry.satisfiable)

  const beforeExclusion = satisfiable.length
  const usable = satisfiable.filter((entry) => !excluded.has(entry.combo.id))
  const refreshExhausted = usable.length === 0 && beforeExclusion > 0 && excluded.size > 0

  const weights: ScoreWeights = {
    nearExpiryScore: SCORE_NEAR_EXPIRY,
    favoriteScore: SCORE_FAVORITE,
    sceneScore: SCORE_SCENE,
    stockScoreMax: SCORE_STOCK_MAX,
    stockBonus: false
  }
  const scored: ScoredCandidate[] = usable.map((entry) =>
    scoreCandidate(entry.combo, ctx, input.scene, weights)
  )
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      seededTiebreak(input.seed, a.combo.id, 'snack') - seededTiebreak(input.seed, b.combo.id, 'snack')
  )

  return {
    refreshExhausted,
    recommendations: scored.map(({ combo, score, reason }) => ({
      comboId: combo.id,
      name: combo.name,
      reason,
      calories: computeComboCalories(combo.items, ctx.itemsById),
      stepsText: combo.stepsText,
        score
    }))
  }
}
