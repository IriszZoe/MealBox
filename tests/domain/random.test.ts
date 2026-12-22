import { describe, expect, it } from 'vitest'
import { hashString, normalizeSeed, seededTiebreak } from '@domain/random'

describe('seed 归一化', () => {
  it('trim 后非空才算“有值”，三种空值等价', () => {
    expect(normalizeSeed('abc')).toBe('abc')
    expect(normalizeSeed('  abc  ')).toBe('abc')
    expect(normalizeSeed('')).toBeNull()
    expect(normalizeSeed('   ')).toBeNull()
    expect(normalizeSeed(null)).toBeNull()
    expect(normalizeSeed(undefined)).toBeNull()
  })
})

describe('确定性哈希与 tiebreak', () => {
  it('tiebreak 同 seed 同 key 结果稳定', () => {
    expect(seededTiebreak('s', 1, 'x')).toBe(seededTiebreak('s', 1, 'x'))
    expect(seededTiebreak('s', 1)).not.toBe(seededTiebreak('s', 2))
  })

  it('hashString 确定性且区分输入', () => {
    expect(hashString('abc')).toBe(hashString('abc'))
    expect(hashString('abc')).not.toBe(hashString('abd'))
  })

  it('不同 seed 对同一 key 产生不同 tiebreak（同分打乱依据）', () => {
    const keys = [1, 2, 3, 4, 5, 6, 7, 8]
    const orderA = keys
      .map((key) => ({ key, t: seededTiebreak('seed-a', key, 'combo') }))
      .sort((a, b) => a.t - b.t)
      .map((entry) => entry.key)
    const orderB = keys
      .map((key) => ({ key, t: seededTiebreak('seed-b', key, 'combo') }))
      .sort((a, b) => a.t - b.t)
      .map((entry) => entry.key)
    expect(orderA).not.toEqual(orderB)
  })
})
