import { NEAR_EXPIRY_DAYS } from '@shared/constants'

/**
 * 过期 / 临期判定。expire_date 为 date-only（YYYY-MM-DD），按本地日期比较：
 * - 次日算已过期（expire_date < 今天）
 * - 当天到期允许消耗但强提示
 * - 临期：今天 <= expire_date <= 今天+3 天
 */
export type ExpiryStatus = 'expired' | 'today' | 'near' | 'ok'

export const TODAY_EXPIRY_HINT = '今天到期，尽快使用'

export function toLocalDateStr(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + days)
  return toLocalDateStr(dt)
}

/** 无过期日返回 null（永不过期） */
export function getExpiryStatus(expireDate: string | null | undefined, now: Date): ExpiryStatus | null {
  if (!expireDate) return null
  const today = toLocalDateStr(now)
  if (expireDate < today) return 'expired'
  if (expireDate === today) return 'today'
  if (expireDate <= addDays(today, NEAR_EXPIRY_DAYS)) return 'near'
  return 'ok'
}

export function isExpired(expireDate: string | null | undefined, now: Date): boolean {
  return getExpiryStatus(expireDate, now) === 'expired'
}

/** 临期含当天到期 */
export function isNearExpiry(expireDate: string | null | undefined, now: Date): boolean {
  const status = getExpiryStatus(expireDate, now)
  return status === 'near' || status === 'today'
}
