/** 数量展示统一保留最多两位小数，避免浮点误差产生长小数 */
export function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : String(Math.round(qty * 100) / 100)
}
