import { useCallback, useState } from 'react'
import type { FruitPickView, PickFruitResponse } from '@shared/types'

export function FruitPage({
  showToast,
  onDataChanged
}: {
  showToast: (message: string) => void
  onDataChanged: () => void
}): React.JSX.Element {
  const [loading, setLoading] = useState(false)
  const [shownIds, setShownIds] = useState<number[]>([])
  const [response, setResponse] = useState<PickFruitResponse | null>(null)
  const [confirming, setConfirming] = useState(false)

  const fetchPick = useCallback(
    async (excludedItemIds: number[], shown: number[]) => {
      setLoading(true)
      try {
        const data = await window.mealbox.pickFruit({ excludedItemIds })
        setResponse(data)
        setShownIds(shown)
      } catch {
        showToast('抽取失败，请稍后再试')
      } finally {
        setLoading(false)
      }
    },
    [showToast]
  )

  const start = useCallback(() => {
    void fetchPick([], [])
  }, [fetchPick])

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
        showToast(res.message)
        return
      }
      showToast(`已扣库存，${current.name} 吃掉了`)
      onDataChanged()
      // 吃掉后重新抽一个，保持页面可连续操作
      await fetchPick(shownIds, shownIds)
    } catch {
      showToast('确认失败，请稍后再试')
    } finally {
      setConfirming(false)
    }
  }, [confirming, fetchPick, onDataChanged, response, showToast, shownIds])

  const current = response?.picks[0] ?? null

  return (
    <div className="meal-page">
      <div className="scene-row">
        <button type="button" className="primary-button" disabled={loading} onClick={start}>
          {loading ? '抽取中…' : '抽个水果'}
        </button>
      </div>

      {response?.exhausted === true && (
        <p className="hint-bar warn">水果都展示完了，去库存页补一点吧。</p>
      )}

      {response === null && !loading && (
        <p className="placeholder">随时可抽，不强制每餐都吃水果。</p>
      )}
      {response !== null && current === null && !response.exhausted && (
        <p className="placeholder">当前没有可吃的水果（过期或缺货的不会出现），先去库存管理补货吧。</p>
      )}

      {current !== null && (
        <section className="recommend-card" aria-label="水果卡">
          <div className="fruit-head">
            <span className="fruit-icon">{current.icon ?? '🍎'}</span>
            <div className="fruit-meta">
              <h3 className="recommend-name">{current.name}</h3>
              <span className="calorie-badge">约 {current.calories} kcal</span>
            </div>
          </div>
          <div className="reason-chips">
            {current.reason.map((reason) => (
              <span key={reason} className="reason-chip">
                {reason}
              </span>
            ))}
          </div>
          <div className="recommend-actions">
            <button type="button" onClick={refresh} disabled={loading}>
              换一批
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={confirming}
              onClick={() => void confirm()}
            >
              {confirming ? '确认中…' : '确认吃掉'}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

export type { FruitPickView }
