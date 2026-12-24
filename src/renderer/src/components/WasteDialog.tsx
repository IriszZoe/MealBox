import { useState } from 'react'
import { WASTE_REASONS, type WasteReason } from '@shared/constants'
import type { InventoryRowView } from '@shared/types'

/** 损耗弹窗（需求 5.3）：数量默认 1、原因默认坏掉、备注可选 */
export function WasteDialog({
  item,
  onClose,
  onDone,
  showToast,
  onDataChanged
}: {
  item: InventoryRowView
  onClose: () => void
  onDone: () => void
  showToast: (message: string) => void
  onDataChanged: () => void
}): React.JSX.Element {
  const [quantity, setQuantity] = useState('1')
  const [reason, setReason] = useState<WasteReason>('坏掉')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = (): void => {
    const qty = Number(quantity)
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('损耗数量必须是正数')
      return
    }
    void (async () => {
      setSubmitting(true)
      try {
        const res = await window.mealbox.wasteItem({
          itemId: item.id,
          quantity: qty,
          reason,
          note: note.trim() === '' ? null : note.trim()
        })
        if (!res.ok) {
          showToast(res.message)
          return
        }
        showToast(`已损耗 ${item.name} ×${qty}`)
        onDataChanged()
        onDone()
      } catch {
        showToast('损耗失败，请稍后再试')
      } finally {
        setSubmitting(false)
      }
    })()
  }

  return (
    <div className="modal-mask" role="dialog" aria-label="损耗弹窗">
      <div className="modal">
        <h3>损耗 {item.icon ?? ''} {item.name}</h3>
        <p className="modal-sub">
          当前库存 {item.quantity} {item.unit ?? ''}
          {item.expiryStatus === 'expired' ? '，已过期只能损耗' : ''}
        </p>
        <label className="form-row">
          <span>数量</span>
          <input
            type="number"
            min="0"
            step="any"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
        </label>
        <label className="form-row">
          <span>原因</span>
          <select value={reason} onChange={(event) => setReason(event.target.value as WasteReason)}>
            {WASTE_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {reason}
              </option>
            ))}
          </select>
        </label>
        <label className="form-row">
          <span>备注</span>
          <input
            type="text"
            placeholder="可选"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <div className="egg-actions">
          <button type="button" className="primary-button" disabled={submitting} onClick={submit}>
            {submitting ? '处理中…' : '确认损耗'}
          </button>
          <button type="button" onClick={onClose}>
            取消
          </button>
        </div>
      </div>
    </div>
  )
}
