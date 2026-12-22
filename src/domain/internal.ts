import type { Scene } from '@shared/constants'
import { isExpired, isNearExpiry } from './time'
import type {
  DomainCombo,
  DomainItemInfo,
  DomainStockLine,
  ExpiredItemEntry,
  MissingItem
} from './types'
import { roundQty } from './types'

/** 组合求值的公共输入（application 层组装后传入） */
export interface ComboEvaluationInput {
  combos: DomainCombo[]
  items: DomainItemInfo[]
  inventory: DomainStockLine[]
  favorites: number[]
  now: Date
}

export interface EvaluationContext {
  itemsById: Map<number, DomainItemInfo>
  stockByItem: Map<number, DomainStockLine>
  favoriteSet: Set<number>
  now: Date
}

export function buildItemsById(items: DomainItemInfo[]): Map<number, DomainItemInfo> {
  return new Map(items.map((item) => [item.id, item]))
}

export function buildStockByItem(inventory: DomainStockLine[]): Map<number, DomainStockLine> {
  return new Map(inventory.map((line) => [line.itemId, line]))
}

export interface ComboEvaluation {
  combo: DomainCombo
  satisfiable: boolean
  missing: MissingItem[]
  expired: ExpiredItemEntry[]
}

/**
 * 候选过滤：所有用料满足 quantity >= required_qty 且未过期才可推荐；
 * 过期食材单独进 expired 列表（提示“已过期，请损耗”），不算缺料。
 */
export function evaluateCombo(combo: DomainCombo, ctx: EvaluationContext): ComboEvaluation {
  const missing: MissingItem[] = []
  const expired: ExpiredItemEntry[] = []
  let satisfiable = true
  for (const line of combo.items) {
    const item = ctx.itemsById.get(line.itemId)
    if (!item) {
      satisfiable = false
      missing.push({ itemId: line.itemId, itemName: `未知物品#${line.itemId}`, missingQty: line.requiredQty })
      continue
    }
    const stock = ctx.stockByItem.get(line.itemId)
    if (isExpired(stock?.expireDate ?? null, ctx.now)) {
      satisfiable = false
      expired.push({ itemId: line.itemId, itemName: item.name })
      continue
    }
    const quantity = stock?.quantity ?? 0
    if (quantity < line.requiredQty) {
      satisfiable = false
      missing.push({
        itemId: line.itemId,
        itemName: item.name,
        missingQty: roundQty(Math.max(0, line.requiredQty - quantity))
      })
    }
  }
  return { combo, satisfiable, missing, expired }
}

export interface ComboUsage {
  nearExpiryNames: string[]
  favoriteNames: string[]
}

/** 临期 / 偏爱统计：每个食材只计一次，且要求库存 > 0 */
export function collectUsage(combo: DomainCombo, ctx: EvaluationContext): ComboUsage {
  const nearExpiryNames: string[] = []
  const favoriteNames: string[] = []
  for (const line of combo.items) {
    const item = ctx.itemsById.get(line.itemId)
    if (!item) continue
    const stock = ctx.stockByItem.get(line.itemId)
    if (!stock || stock.quantity <= 0) continue
    if (isNearExpiry(stock.expireDate, ctx.now)) nearExpiryNames.push(item.name)
    if (ctx.favoriteSet.has(line.itemId)) favoriteNames.push(item.name)
  }
  return { nearExpiryNames, favoriteNames }
}

export interface ScoreWeights {
  nearExpiryScore: number
  favoriteScore: number
  sceneScore: number
  stockScoreMax: number
  stockBonus: boolean
}

export interface ScoredCandidate {
  combo: DomainCombo
  score: number
  reason: string[]
}

/**
 * 打分：临期加分 → 偏爱加分（每个一次）→ 场景标签加分（“随便”不加）→ 库存充足度归一化加分。
 * 理由必须对应实际加分 / 过滤事实。
 */
export function scoreCandidate(
  combo: DomainCombo,
  ctx: EvaluationContext,
  scene: Scene,
  weights: ScoreWeights
): ScoredCandidate {
  const reason: string[] = ['库存满足']
  let score = 0
  const usage = collectUsage(combo, ctx)

  if (usage.nearExpiryNames.length > 0) {
    score += weights.nearExpiryScore * usage.nearExpiryNames.length
    reason.push(`含临期食材：${usage.nearExpiryNames.join('、')}`)
  }
  if (usage.favoriteNames.length > 0) {
    score += weights.favoriteScore * usage.favoriteNames.length
    reason.push(`含你偏爱的${usage.favoriteNames.join('、')}`)
  }
  if (scene !== '随便' && combo.sceneTags.includes(scene)) {
    score += weights.sceneScore
    reason.push(`符合“${scene}”场景`)
  }
  if (weights.stockBonus) {
    let ratio = Number.POSITIVE_INFINITY
    for (const line of combo.items) {
      const stock = ctx.stockByItem.get(line.itemId)
      const required = line.requiredQty > 0 ? line.requiredQty : 1
      ratio = Math.min(ratio, (stock?.quantity ?? 0) / required)
    }
    if (Number.isFinite(ratio)) {
      score += Math.min(weights.stockScoreMax, Math.max(0, Math.round(ratio * 2)))
    }
  }
  return { combo, score, reason }
}
