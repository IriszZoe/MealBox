import { useRef, useState } from 'react'
import { WASTE_REASONS, type WasteReason } from '@shared/constants'
import type { InventoryRowView } from '@shared/types'
import { errorText, t, wasteReasonLabel } from '@shared/i18n'
import { formatQty } from '@shared/format'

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
  const submittingRef = useRef(false)

  const submit = (): void => {
    if (submittingRef.current) return
    const qty = Number(quantity)
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast(t('waste.invalidQty'))
      return
    }
    submittingRef.current = true
    setSubmitting(true)
    void (async () => {
      try {
        const res = await window.mealbox.wasteItem({
          itemId: item.id,
          quantity: qty,
          reason,
          note: note.trim() === '' ? null : note.trim()
        })
        if (!res.ok) {
          showToast(errorText(res.code, res.message))
          return
        }
        showToast(t('waste.doneToast', { name: item.name, qty: formatQty(qty) }))
        onDataChanged()
        onDone()
      } catch {
        showToast(t('waste.fail'))
      } finally {
        submittingRef.current = false
        setSubmitting(false)
      }
    })()
  }

  return (
    <div className="modal-mask" role="dialog" aria-label={t('waste.dialog')}>
      <div className="modal">
        <h3>{t('waste.title', { icon: item.icon ?? '', name: item.name })}</h3>
        <p className="modal-sub">
          {t('waste.current', { qty: formatQty(item.quantity), unit: item.unit ?? '' })}
          {item.expiryStatus === 'expired' ? t('waste.expiredHint') : ''}
        </p>
        <label className="form-row">
          <span>{t('waste.qty')}</span>
          <input
            type="number"
            min="0"
            step="any"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
        </label>
        <label className="form-row">
          <span>{t('waste.reason')}</span>
          <select value={reason} onChange={(event) => setReason(event.target.value as WasteReason)}>
            {WASTE_REASONS.map((value) => (
              <option key={value} value={value}>
                {wasteReasonLabel(value)}
              </option>
            ))}
          </select>
        </label>
        <label className="form-row">
          <span>{t('waste.note')}</span>
          <input
            type="text"
            placeholder={t('waste.notePlaceholder')}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <div className="egg-actions">
          <button type="button" className="primary-button" disabled={submitting} onClick={submit}>
            {submitting ? t('waste.processing') : t('waste.confirm')}
          </button>
          <button type="button" onClick={onClose}>
            {t('waste.cancel')}
          </button>
        </div>
      </div>
    </div>
  )
}
