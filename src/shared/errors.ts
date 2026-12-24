export const ErrorCodes = {
  EXPIRED_ITEM: 'EXPIRED_ITEM',
  NO_UNDOABLE: 'NO_UNDOABLE',
  INSUFFICIENT_STOCK: 'INSUFFICIENT_STOCK',
  ITEM_NOT_FOUND: 'ITEM_NOT_FOUND',
  COMBO_NOT_FOUND: 'COMBO_NOT_FOUND',
  INVALID_CATEGORY: 'INVALID_CATEGORY',
  INVALID_QUANTITY: 'INVALID_QUANTITY',
  INVALID_ARGUMENT: 'INVALID_ARGUMENT',
  UNDO_CONFLICT: 'UNDO_CONFLICT',
  SHOPPING_NOT_FOUND: 'SHOPPING_NOT_FOUND'
} as const

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes]

export class AppError extends Error {
  readonly code: ErrorCode

  constructor(code: ErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'AppError'
    this.code = code
  }
}

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  EXPIRED_ITEM: '这个物品已经过期了，请先到库存页做损耗处理',
  NO_UNDOABLE: '没有可撤销的操作',
  INSUFFICIENT_STOCK: '库存不足，无法完成操作',
  ITEM_NOT_FOUND: '找不到这个物品',
  COMBO_NOT_FOUND: '找不到这个组合',
  INVALID_CATEGORY: '物品分类不正确',
  INVALID_QUANTITY: '数量不正确',
  INVALID_ARGUMENT: '参数不正确',
  UNDO_CONFLICT: '库存在这之后被修改过，无法撤销该操作',
  SHOPPING_NOT_FOUND: '这条待补货记录不存在或已经处理过了'
}

export function friendlyMessage(code: string): string {
  return ERROR_MESSAGES[code as ErrorCode] ?? '操作失败，请稍后再试'
}
