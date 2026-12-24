import { useCallback, useEffect, useRef, useState } from 'react'
import type { FruitPickView, InventoryRowView, PickFruitResponse } from '@shared/types'
import { WasteDialog } from '../components/WasteDialog'
import { errorText, localizeReason, t } from '@shared/i18n'
import { formatQty } from '@shared/format'

export function FruitPage({
  showToast,
  onDataChanged,
  refreshToken = 0
}: {
  showToast: (message: string) => void
  onDataChanged: () => void
  refreshToken?: number
}): React.JSX.Element {
  const [loading, setLoading] = useState(false)
  const [shownIds, setShownIds] = useState<number[]>([])
  const [response, setResponse] = useState<PickFruitResponse | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [openingWaste, setOpeningWaste] = useState(false)
  const [wasteTarget, setWasteTarget] = useState<InventoryRowView | null>(null)
  const lastRefreshTokenRef = useRef(refreshToken)

  const fetchPick = useCallback(
    async (excludedItemIds: number[], shown: number[]) => {
      setLoading(true)
      try {
        const data = await window.mealbox.pickFruit({ excludedItemIds })
        setResponse(data)
        setShownIds(shown)
      } catch {
        showToast(t('fruit.pickFail'))
      } finally {
        setLoading(false)
      }
    },
    [showToast]
  )

  const start = useCallback(() => {
    void fetchPick([], [])
  }, [fetchPick])

  // 顶栏撤销后刷新当前水果结果（剩余库存与候选随库存恢复变化）
  useEffect(() => {
    if (lastRefreshTokenRef.current === refreshToken) return
    lastRefreshTokenRef.current = refreshToken
    if (response !== null) {
      void fetchPick(shownIds, shownIds)
    }
  }, [fetchPick, refreshToken, response, shownIds])

  const refresh = useCallback(() => {
    const current = response?.picks[0]
    if (!current) return
    void fetchPick([...shownIds, current.itemId], [...shownIds, current.itemId])
  }, [fetchPick, response, shownIds])

  const confirm = useCallback(async () => {
    const current = response?.picks[0]
    if (!current || confirming) return
    setConfirming(true)
    try {
      const res = await window.mealbox.confirmFruit({ itemId: current.itemId, seed: response?.seed })
      if (!res.ok) {
        showToast(errorText(res.code, res.message))
        return
      }
      showToast(t('fruit.confirmedToast', { name: current.name }))
      onDataChanged()
      // 吃掉后重新抽一个，保持页面可连续操作
      await fetchPick(shownIds, shownIds)
    } catch {
      showToast(t('fruit.confirmFail'))
    } finally {
      setConfirming(false)
    }
  }, [confirming, fetchPick, onDataChanged, response, showToast, shownIds])

  // 需求 5.2 / 4.6：水果页也提供损耗入口；从库存读取当前行传给损耗弹窗
  const openWaste = useCallback(async () => {
    const picked = response?.picks[0]
    if (!picked || openingWaste) return
    setOpeningWaste(true)
    try {
      const rows = await window.mealbox.getInventory()
      const row = rows.find((item) => item.id === picked.itemId)
      if (!row) {
        showToast(t('fruit.notFound'))
        return
      }
      setWasteTarget(row)
    } catch {
      showToast(t('fruit.loadFail'))
    } finally {
      setOpeningWaste(false)
    }
  }, [openingWaste, response, showToast])

  const current = response?.picks[0] ?? null

  return (
    <div className="meal-page">
      <div className="scene-row">
        <button type="button" className="primary-button" disabled={loading} onClick={start}>
          {loading ? t('fruit.drawing') : t('fruit.draw')}
        </button>
      </div>

      {response?.exhausted === true && (
        <p className="hint-bar warn">{t('fruit.exhausted')}</p>
      )}

      {response === null && !loading && (
        <p className="placeholder">{t('fruit.placeholder')}</p>
      )}
      {response !== null && current === null && !response.exhausted && (
        <p className="placeholder">{t('fruit.noCandidates')}</p>
      )}

      {current !== null && (
        <section className="recommend-card" aria-label={t('fruit.card')}>
          <div className="fruit-head">
            <span className="fruit-icon">{current.icon ?? '🍎'}</span>
            <div className="fruit-meta">
              <h3 className="recommend-name">{current.name}</h3>
              <span className="calorie-badge">{t('meal.calories', { calories: current.calories })}</span>
            </div>
          </div>
          <div className="reason-chips">
            <span className="reason-chip">
              {t('fruit.remainingStock', {
                qty: formatQty(current.remainingQty),
                unit: current.unit ?? ''
              })}
            </span>
            {current.reason.map((reason) => (
              <span key={reason} className="reason-chip">
                {localizeReason(reason)}
              </span>
            ))}
          </div>
          <div className="recommend-actions">
            <button type="button" onClick={refresh} disabled={loading}>
              {t('fruit.refresh')}
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={confirming}
              onClick={() => void confirm()}
            >
              {confirming ? t('fruit.confirming') : t('fruit.confirm')}
            </button>
            <button type="button" onClick={() => void openWaste()} disabled={openingWaste}>
              {openingWaste ? t('fruit.loading') : t('fruit.waste')}
            </button>
          </div>
          <p className="placeholder">
            {t('fruit.candidateCount', {
              total: response?.candidateCount ?? 0,
              remaining: Math.max(0, (response?.picks.length ?? 0) - 1)
            })}
          </p>
        </section>
      )}

      {wasteTarget !== null && (
        <WasteDialog
          item={wasteTarget}
          onClose={() => setWasteTarget(null)}
          onDone={() => {
            setWasteTarget(null)
            // 是否还能抽到以库存为准：部分损耗后仍有库存的水果可再次被抽到，全损耗到 0 时后端自然不进候选
            void fetchPick(shownIds, shownIds)
          }}
          showToast={showToast}
          onDataChanged={onDataChanged}
        />
      )}
    </div>
  )
}

export type { FruitPickView }
