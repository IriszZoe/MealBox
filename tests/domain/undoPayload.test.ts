import { describe, expect, it } from 'vitest'
import { AppError, ErrorCodes } from '@shared/errors'
import { buildOperationPayload, parseOperationPayload } from '@domain/undoPayload'

const payload = {
  opType: 'meal' as const,
  seed: 'demo-seed',
  scene: '追剧',
  note: null,
  items: [
    { itemId: 1, beforeQty: 6, afterQty: 4 },
    { itemId: 2, beforeQty: 3, afterQty: 1 }
  ],
  shopping: [{ id: 7, existed: true, oldStatus: null, oldSuggestedQty: null }]
}

describe('撤销 payload', () => {
  it('构建与解析往返一致，seed 一并记录', () => {
    const json = buildOperationPayload(payload)
    const parsed = parseOperationPayload(json)
    expect(parsed).toEqual(payload)
    expect(parsed.seed).toBe('demo-seed')
    expect(parsed.items[1]).toEqual({ itemId: 2, beforeQty: 3, afterQty: 1 })
  })

  it('非法 JSON 抛 INVALID_ARGUMENT', () => {
    expect(() => parseOperationPayload('{not-json')).toThrowError(AppError)
    try {
      parseOperationPayload('{not-json')
    } catch (error) {
      expect((error as AppError).code).toBe(ErrorCodes.INVALID_ARGUMENT)
    }
  })

  it('结构不正确抛 INVALID_ARGUMENT', () => {
    expect(() => parseOperationPayload(JSON.stringify({ opType: 'meal' }))).toThrowError(AppError)
    expect(() =>
      parseOperationPayload(
        JSON.stringify({ opType: 'meal', seed: null, scene: null, note: null, items: 'no', shopping: [] })
      )
    ).toThrowError(AppError)
  })
})
