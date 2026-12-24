import { SCORE_FAVORITE, SCORE_NEAR_EXPIRY } from './meal'
import { computeItemCalories } from './calories'
import { seededTiebreak } from './random'
import { isExpired, isNearExpiry } from './time'
import type { DomainItemInfo, DomainStockLine } from './types'

export interface PickFruitInput {
  items: DomainItemInfo[]
  inventory: DomainStockLine[]
  favorites: number[]
  now: Date
  seed: string
  /** “换一批”传入已展示的 item_id 列表 */
  excludedItemIds?: number[]
}

export interface FruitPick {
  itemId: number
  name: string
  icon: string | null
  calories: number
  reason: string[]
  score: number
}

export interface PickFruitResult {
  picks: FruitPick[]
  /** “换一批”把候选全部排除时为 true，UI 提示抽完了 */
  exhausted: boolean
  /** 满足条件的水果候选总数（不含排除集） */
  candidateCount: number
}

/**
 * 水果盲盒：候选 = category='fruit' 且库存 > 0 且未过期；
 * 排序 = 临期优先 → 偏爱加分 → 同分 seed 随机；直接抽 item，不建 combo。
 */
export function pickFruits(input: PickFruitInput): PickFruitResult {
  const stockByItem = new Map(input.inventory.map((line) => [line.itemId, line]))
  const favoriteSet = new Set(input.favorites)
  const excluded = new Set(input.excludedItemIds ?? [])

  const candidates: FruitPick[] = []
  for (const item of input.items) {
    if (item.category !== 'fruit') continue
    const stock = stockByItem.get(item.id)
    // 水果按个消耗、每次扣 1，库存不足 1 不进候选（决策 1.13）
    if (!stock || stock.quantity < 1) continue
    if (isExpired(stock.expireDate, input.now)) continue

    const reason: string[] = []
    let score = 0
    if (isNearExpiry(stock.expireDate, input.now)) {
      score += SCORE_NEAR_EXPIRY
      reason.push('临期优先，尽快吃掉')
    }
    if (favoriteSet.has(item.id)) {
      score += SCORE_FAVORITE
      reason.push(`你标记了喜欢${item.name}`)
    }
    if (reason.length === 0) reason.push('随机抽取')
    candidates.push({
      itemId: item.id,
      name: item.name,
      icon: item.icon ?? null,
      calories: computeItemCalories(item.caloriesPerUnit, 1),
      reason,
      score
    })
  }

  const usable = candidates.filter((pick) => !excluded.has(pick.itemId))
  const exhausted = usable.length === 0 && candidates.length > 0 && excluded.size > 0
  const sorted = [...usable].sort(
    (a, b) =>
      b.score - a.score ||
      seededTiebreak(input.seed, a.itemId, 'fruit') - seededTiebreak(input.seed, b.itemId, 'fruit')
  )
  return { picks: sorted, exhausted, candidateCount: candidates.length }
}
