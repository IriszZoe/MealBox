import { useCallback, useEffect, useState } from 'react'
import type { ShoppingItem } from '@shared/types'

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

  const reload = useCallback(async () => {
    try {
      const data = await window.mealbox.getShoppingList()
      setPending(data.pending)
      setDone(data.done)
    } catch {
      showToast('补货清单加载失败，请稍后再试')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    void reload()
  }, [reload, refreshToken])

  const markDone = useCallback(
    async (id: number) => {
      try {
        const res = await window.mealbox.markShoppingDone(id)
        if (!res.ok) {
          showToast(res.message)
          return
        }
        showToast('已标记完成')
        onDataChanged()
        await reload()
      } catch {
        showToast('操作失败，请稍后再试')
      }
    },
    [onDataChanged, reload, showToast]
  )

  const reasonLabel = (reason: ShoppingItem['reason']): string =>
    reason === 'missing_for_recipe' ? '缺料' : '低库存'

  const list = tab === 'pending' ? pending : done

  return (
    <div className="inventory-page">
      <div className="scene-row">
        <button
          type="button"
          className={`scene-chip${tab === 'pending' ? ' active' : ''}`}
          onClick={() => setTab('pending')}
        >
          待补货（{pending.length}）
        </button>
        <button
          type="button"
          className={`scene-chip${tab === 'done' ? ' active' : ''}`}
          onClick={() => setTab('done')}
        >
          已完成（{done.length}）
        </button>
      </div>

      {loading ? (
        <p className="placeholder">加载中…</p>
      ) : list.length === 0 ? (
        <p className="placeholder">
          {tab === 'pending' ? '没有待补货的物品。' : '还没有已完成的补货记录。'}
        </p>
      ) : (
        <ul className="almost-list">
          {list.map((item) => (
            <li key={item.id} className="almost-item">
              <span className="almost-name">
                {item.icon ?? ''} {item.itemName}
              </span>
              <span className="almost-detail">
                <span className="missing-tag">建议 {item.suggestedQty} {item.unit ?? ''}</span>
                <span className="reason-chip">来源：{reasonLabel(item.reason)}</span>
                {item.status === 'done' && <span className="near-tag">已完成</span>}
              </span>
              {item.status === 'pending' && (
                <button type="button" onClick={() => void markDone(item.id)}>
                  标记完成
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
