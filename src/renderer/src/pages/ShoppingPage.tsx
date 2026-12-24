import { useCallback, useEffect, useState } from 'react'
import type { ShoppingItem } from '@shared/types'
import { errorText, t } from '@shared/i18n'

export function ShoppingPage({
  showToast,
  onDataChanged,
  refreshToken = 0
}: {
  showToast: (message: string) => void
  onDataChanged: () => void
  refreshToken?: number
}): React.JSX.Element {
  const [tab, setTab] = useState<'pending' | 'done'>('pending')
  const [pending, setPending] = useState<ShoppingItem[]>([])
  const [done, setDone] = useState<ShoppingItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const data = await window.mealbox.getShoppingList()
      setPending(data.pending)
      setDone(data.done)
      setLoadError(null)
    } catch {
      setLoadError(t('shop.loadFail'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload, refreshToken])

  const restock = useCallback(
    async (item: ShoppingItem) => {
      try {
        const res = await window.mealbox.restockShoppingItem(item.id)
        if (!res.ok) {
          showToast(errorText(res.code, res.message))
          return
        }
        showToast(
          t('shop.restockToast', {
            name: res.data.itemName,
            qty: res.data.quantityAdded
          })
        )
        onDataChanged()
        await reload()
      } catch {
        showToast(t('shop.restockFail'))
      }
    },
    [onDataChanged, reload, showToast]
  )

  const cancel = useCallback(
    async (item: ShoppingItem) => {
      if (!window.confirm(t('shop.cancelConfirm', { name: item.itemName }))) return
      try {
        const res = await window.mealbox.cancelShoppingItem(item.id)
        if (!res.ok) {
          showToast(errorText(res.code, res.message))
          return
        }
        showToast(t('shop.cancelToast', { name: item.itemName }))
        onDataChanged()
        await reload()
      } catch {
        showToast(t('shop.cancelFail'))
      }
    },
    [onDataChanged, reload, showToast]
  )

  const reasonLabel = (reason: ShoppingItem['reason']): string =>
    reason === 'missing_for_recipe' ? t('shop.reasonMissing') : t('shop.reasonLow')

  const list = tab === 'pending' ? pending : done

  return (
    <div className="inventory-page">
      <div className="scene-row">
        <button
          type="button"
          className={`scene-chip${tab === 'pending' ? ' active' : ''}`}
          onClick={() => setTab('pending')}
        >
          {t('shop.pendingTab', { count: pending.length })}
        </button>
        <button
          type="button"
          className={`scene-chip${tab === 'done' ? ' active' : ''}`}
          onClick={() => setTab('done')}
        >
          {t('shop.doneTab', { count: done.length })}
        </button>
      </div>

      {loading ? (
        <p className="placeholder">{t('shop.loading')}</p>
      ) : loadError !== null ? (
        <div className="hint-bar error">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              void reload()
            }}
          >
            {t('common.retry')}
          </button>
        </div>
      ) : list.length === 0 ? (
        <p className="placeholder">
          {tab === 'pending' ? t('shop.emptyPending') : t('shop.emptyDone')}
        </p>
      ) : (
        <ul className="almost-list">
          {list.map((item) => (
            <li key={item.id} className="almost-item">
              <span className="almost-name">
                {item.icon ?? ''} {item.itemName}
              </span>
              <span className="almost-detail">
                <span className="missing-tag">
                  {t('shop.suggested', { qty: item.suggestedQty, unit: item.unit ?? '' })}
                </span>
                <span className="reason-chip">
                  {t('shop.source', { source: reasonLabel(item.reason) })}
                </span>
                {item.status === 'done' && <span className="near-tag">{t('shop.doneTag')}</span>}
              </span>
              {item.status === 'pending' && (
                <span className="row-actions">
                  <button type="button" onClick={() => void restock(item)}>
                    {t('shop.restock', { qty: item.suggestedQty })}
                  </button>
                  <button type="button" onClick={() => void cancel(item)}>
                    {t('shop.cancel')}
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
