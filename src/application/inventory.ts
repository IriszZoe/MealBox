import type { AlertsView, InventoryRowView, UpsertItemInput } from '@shared/types'
import { ITEM_CATEGORIES, SCENES, type Scene } from '@shared/constants'
import { getExpiryStatus } from '@domain/time'
import { AppError, ErrorCodes } from '@shared/errors'
import type { Clock, Repositories } from './repositories'

/** 库存管理页数据：组装临期 / 过期 / 低库存状态标签（renderer 不接触 domain） */
export function getInventory(deps: { repos: Repositories; clock: Clock }): InventoryRowView[] {
  const now = deps.clock.now()
  return deps.repos.inventory.listInventory().map((row) => ({
    ...row,
    expiryStatus: getExpiryStatus(row.expireDate, now),
    lowStock: row.quantity < row.minQuantity
  }))
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** 新增 / 编辑物品及库存（需求 5.3）：校验后在事务内写 items + inventory 两表 */
export function upsertItem(
  deps: { repos: Repositories; clock: Clock },
  input: UpsertItemInput
): number {
  const name = input.name.trim()
  if (name === '') throw new AppError(ErrorCodes.INVALID_ARGUMENT, '物品名称不能为空')
  if (!ITEM_CATEGORIES.includes(input.category)) {
    throw new AppError(ErrorCodes.INVALID_CATEGORY)
  }
  if (!Number.isFinite(input.quantity) || input.quantity < 0) {
    throw new AppError(ErrorCodes.INVALID_QUANTITY, '数量不能为负')
  }
  if (!Number.isFinite(input.minQuantity) || input.minQuantity < 0) {
    throw new AppError(ErrorCodes.INVALID_QUANTITY, '最低库存不能为负')
  }
  if (
    input.caloriesPerUnit !== null &&
    (!Number.isFinite(input.caloriesPerUnit) || input.caloriesPerUnit < 0)
  ) {
    throw new AppError(ErrorCodes.INVALID_ARGUMENT, '卡路里必须是非负数')
  }
  if (input.expireDate !== null && !DATE_PATTERN.test(input.expireDate)) {
    throw new AppError(ErrorCodes.INVALID_ARGUMENT, '过期日格式应为 YYYY-MM-DD')
  }
  // 场景标签只保留合法场景（推荐加分只识别 SCENES）
  const sceneTags = input.sceneTags.filter((tag): tag is Scene => SCENES.includes(tag as Scene))

  return deps.repos.transaction.run(() =>
    deps.repos.inventory.upsertItem({
      id: input.id ?? null,
      name,
      category: input.category,
      unit: input.unit,
      icon: input.icon,
      caloriesPerUnit: input.caloriesPerUnit,
      sceneTags,
      quantity: input.quantity,
      expireDate: input.expireDate,
      minQuantity: input.minQuantity
    })
  )
}

/** 顶栏提醒徽章：只统计仍有库存的物品（已过期 / 今天到期 / 临期 / 低库存） */
export function getAlerts(deps: { repos: Repositories; clock: Clock }): AlertsView {
  const now = deps.clock.now()
  const expired: string[] = []
  const today: string[] = []
  const nearExpiry: string[] = []
  const lowStock: string[] = []
  for (const row of deps.repos.inventory.listInventory()) {
    if (row.quantity <= 0) continue
    const status = getExpiryStatus(row.expireDate, now)
    if (status === 'expired') expired.push(row.name)
    else if (status === 'today') today.push(row.name)
    else if (status === 'near') nearExpiry.push(row.name)
    if (row.quantity < row.minQuantity) lowStock.push(row.name)
  }
  return {
    expired,
    today,
    nearExpiry,
    lowStock,
    total: expired.length + today.length + nearExpiry.length + lowStock.length
  }
}

/** 偏爱星标切换（需求 4.9），返回切换后是否为偏爱；物品不存在时抛 ITEM_NOT_FOUND */
export function toggleFavorite(deps: { repos: Repositories }, itemId: number): boolean {
  if (!deps.repos.items.listItems().some((item) => item.id === itemId)) {
    throw new AppError(ErrorCodes.ITEM_NOT_FOUND)
  }
  return deps.repos.favorites.toggleFavorite(itemId)
}
