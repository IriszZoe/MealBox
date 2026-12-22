import { describe, expect, it } from 'vitest'
import { addDays, getExpiryStatus, isExpired, isNearExpiry, toLocalDateStr } from '@domain/time'
import { NOW, dateAt } from './fixtures'

describe('过期 / 临期判定', () => {
  it('无过期日返回 null（永不过期）', () => {
    expect(getExpiryStatus(null, NOW)).toBeNull()
    expect(isExpired(null, NOW)).toBe(false)
    expect(isNearExpiry(null, NOW)).toBe(false)
  })

  it('次日算已过期，今天到期不算', () => {
    expect(getExpiryStatus(dateAt(-1), NOW)).toBe('expired')
    expect(getExpiryStatus(dateAt(-30), NOW)).toBe('expired')
    expect(getExpiryStatus(dateAt(0), NOW)).toBe('today')
    expect(isExpired(dateAt(-1), NOW)).toBe(true)
    expect(isExpired(dateAt(0), NOW)).toBe(false)
  })

  it('临期窗口：今天 <= expire_date <= 今天+3 天', () => {
    expect(getExpiryStatus(dateAt(1), NOW)).toBe('near')
    expect(getExpiryStatus(dateAt(3), NOW)).toBe('near')
    expect(getExpiryStatus(dateAt(4), NOW)).toBe('ok')
    expect(getExpiryStatus(dateAt(0), NOW)).toBe('today')
    expect(isNearExpiry(dateAt(0), NOW)).toBe(true)
    expect(isNearExpiry(dateAt(3), NOW)).toBe(true)
    expect(isNearExpiry(dateAt(4), NOW)).toBe(false)
  })

  it('本地日期格式化与加减速算', () => {
    expect(toLocalDateStr(NOW)).toBe('2026-06-10')
    expect(addDays('2026-06-10', 3)).toBe('2026-06-13')
    expect(addDays('2026-01-01', 31)).toBe('2026-02-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
})
