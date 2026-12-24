import { useEffect, useState } from 'react'
import type { OperationLogView } from '@shared/types'

const OP_LABELS: Record<OperationLogView['opType'], { label: string; icon: string }> = {
  meal: { label: '正餐', icon: '🍱' },
  snack: { label: '彩蛋', icon: '🍮' },
  fruit: { label: '水果', icon: '🍎' },
  waste: { label: '损耗', icon: '🗑️' },
  restock: { label: '补货入库', icon: '🛒' }
}

const TYPE_FILTERS: Array<{ value: 'all' | OperationLogView['opType']; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'meal', label: '正餐' },
  { value: 'snack', label: '彩蛋' },
  { value: 'fruit', label: '水果' },
  { value: 'waste', label: '损耗' },
  { value: 'restock', label: '补货入库' }
]

function formatTime(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : String(Math.round(qty * 100) / 100)
}

export function LogsPage({ refreshToken = 0 }: { refreshToken?: number }): React.JSX.Element {
  const [logs, setLogs] = useState<OperationLogView[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [typeFilter, setTypeFilter] = useState<'all' | OperationLogView['opType']>('all')
  const [onlyUndoable, setOnlyUndoable] = useState(false)
  const [expandedId, setExpandedId] = useState<number | null>(null)

  // refreshToken 变化（顶栏撤销成功）时重新拉取，保证当前页的“可撤销 / 已撤销”状态同步（需求 5.5）
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const data = await window.mealbox.getOperationLogs(true)
        if (!cancelled) {
          setLogs(data)
          setError(null)
        }
      } catch {
        if (!cancelled) setError('操作记录加载失败，请稍后再试')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [refreshToken])

  if (loading) return <p className="placeholder">加载中…</p>
  if (error !== null) return <p className="hint-bar error">{error}</p>
  if (logs.length === 0) return <p className="placeholder">还没有任何操作记录。</p>

  // 底层只支持撤销最近一条未撤销日志（需求 4.5），其余未撤销日志不再可撤销
  const firstActiveId = logs.find((log) => !log.undone)?.id ?? null
  const filtered = logs.filter(
    (log) =>
      (typeFilter === 'all' || log.opType === typeFilter) &&
      (!onlyUndoable || log.id === firstActiveId)
  )

  return (
    <div className="logs-page">
      <div className="scene-row">
        {TYPE_FILTERS.map((item) => (
          <button
            key={item.value}
            type="button"
            className={`scene-chip${typeFilter === item.value ? ' active' : ''}`}
            onClick={() => setTypeFilter(item.value)}
          >
            {item.label}
          </button>
        ))}
        <label className="log-undoable-filter">
          <input
            type="checkbox"
            checked={onlyUndoable}
            onChange={(event) => setOnlyUndoable(event.target.checked)}
          />
          只看可撤销
        </label>
      </div>

      {filtered.length === 0 ? (
        <p className="placeholder">没有符合筛选条件的记录。</p>
      ) : (
        <ul className="almost-list logs-list">
          {filtered.map((log) => (
            <li key={log.id} className="almost-item log-item">
              <div className="log-main">
                <span className="almost-name">
                  {OP_LABELS[log.opType].icon} {OP_LABELS[log.opType].label}
                </span>
                <span className="log-detail">
                  <span>{log.summary}</span>
                  {log.note !== null && <span className="reason-chip">备注：{log.note}</span>}
                  <span className="log-time">{formatTime(log.createdAt)}</span>
                </span>
                <span className="log-right">
                  <span className={log.undone ? 'expired-tag' : 'near-tag'}>
                    {log.undone ? '已撤销' : log.id === firstActiveId ? '可撤销' : '不可撤销'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpandedId((current) => (current === log.id ? null : log.id))}
                  >
                    {expandedId === log.id ? '收起' : '详情'}
                  </button>
                </span>
              </div>
              {expandedId === log.id && log.detail !== null && (
                <div className="log-detail-panel">
                  {log.detail.items.length > 0 && (
                    <ul className="log-items">
                      {log.detail.items.map((item) => (
                        <li key={item.itemId}>
                          {item.name}：{formatQty(item.beforeQty)} → {formatQty(item.afterQty)}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="reason-chips">
                    {log.detail.scene !== null && (
                      <span className="reason-chip">场景：{log.detail.scene}</span>
                    )}
                    {log.detail.reason !== null && (
                      <span className="reason-chip">原因：{log.detail.reason}</span>
                    )}
                    {log.detail.seed !== null && (
                      <span className="reason-chip">seed：{log.detail.seed}</span>
                    )}
                    {log.detail.totalCalories > 0 && (
                      <span className="reason-chip">
                        约 {formatQty(log.detail.totalCalories)} kcal
                      </span>
                    )}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
