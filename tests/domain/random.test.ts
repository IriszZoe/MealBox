import { describe, expect, it } from 'vitest'
import { hashString, normalizeSeed, seededShuffle, seededTiebreak } from '@domain/random'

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

describe('seed 打乱', () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

  it('同 seed 同输入结果稳定', () => {
    const first = seededShuffle(items, 'demo-seed', 'salt')
    const second = seededShuffle(items, 'demo-seed', 'salt')
    expect(first).toEqual(second)
  })

  it('打乱不丢元素', () => {
    const shuffled = seededShuffle(items, 'demo-seed')
    expect([...shuffled].sort((a, b) => a - b)).toEqual(items)
  })

  it('不同 seed 通常产生不同排列', () => {
    const a = seededShuffle(items, 'seed-a')
    const b = seededShuffle(items, 'seed-b')
    expect(a).not.toEqual(b)
  })

  it('tiebreak 与 shuffle 确定性一致', () => {
    expect(seededTiebreak('s', 1, 'x')).toBe(seededTiebreak('s', 1, 'x'))
    expect(hashString('abc')).toBe(hashString('abc'))
    expect(hashString('abc')).not.toBe(hashString('abd'))
  })
})
