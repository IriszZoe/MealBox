import { useEffect, useState } from 'react'
import type { OperationLogView } from '@shared/types'
import type { Scene, WasteReason } from '@shared/constants'
import {
  localizeLogSummary,
  opTypeLabel,
  sceneLabel,
  t,
  wasteReasonLabel
} from '@shared/i18n'
import { formatQty } from '@shared/format'

const OP_ICONS: Record<OperationLogView['opType'], string> = {
  meal: '🍱',
  snack: '🍮',
  fruit: '🍎',
  waste: '🗑️',
  restock: '🛒'
}

function formatTime(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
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
        if (!cancelled) setError(t('logs.loadFail'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [refreshToken])

  if (loading) return <p className="placeholder">{t('logs.loading')}</p>
  if (error !== null) return <p className="hint-bar error">{error}</p>
  if (logs.length === 0) return <p className="placeholder">{t('logs.empty')}</p>

  // 底层只支持撤销最近一条未撤销日志（需求 4.5），其余未撤销日志不再可撤销
  const firstActiveId = logs.find((log) => !log.undone)?.id ?? null
  const filtered = logs.filter(
    (log) =>
      (typeFilter === 'all' || log.opType === typeFilter) &&
      (!onlyUndoable || log.id === firstActiveId)
  )
  const filters: Array<{ value: 'all' | OperationLogView['opType']; label: string }> = [
    { value: 'all', label: t('logs.filterAll') },
    ...(['meal', 'snack', 'fruit', 'waste', 'restock'] as const).map((value) => ({
      value,
      label: opTypeLabel(value)
    }))
  ]

  return (
    <div className="logs-page">
      <div className="scene-row">
        {filters.map((item) => (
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
          {t('logs.onlyUndoable')}
        </label>
      </div>

      {filtered.length === 0 ? (
        <p className="placeholder">{t('logs.emptyFiltered')}</p>
      ) : (
        <ul className="almost-list logs-list">
          {filtered.map((log) => (
            <li key={log.id} className="almost-item log-item">
              <div className="log-main">
                <span className="almost-name">
                  {OP_ICONS[log.opType]} {opTypeLabel(log.opType)}
                </span>
                <span className="log-detail">
                  <span>{localizeLogSummary(log.summary)}</span>
                  {log.note !== null && (
                    <span className="reason-chip">{t('logs.note', { note: log.note })}</span>
                  )}
                  <span className="log-time">{formatTime(log.createdAt)}</span>
                </span>
                <span className="log-right">
                  <span className={log.undone ? 'expired-tag' : 'near-tag'}>
                    {log.undone
                      ? t('logs.statusUndone')
                      : log.id === firstActiveId
                        ? t('logs.statusUndoable')
                        : t('logs.statusNotUndoable')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpandedId((current) => (current === log.id ? null : log.id))}
                  >
                    {expandedId === log.id ? t('logs.collapse') : t('logs.detail')}
                  </button>
                </span>
              </div>
              {expandedId === log.id && log.detail !== null && (
                <div className="log-detail-panel">
                  {log.detail.items.length > 0 && (
                    <ul className="log-items">
                      {log.detail.items.map((item) => (
                        <li key={item.itemId}>
                          {t('logs.itemLine', {
                            name: item.name,
                            before: formatQty(item.beforeQty),
                            after: formatQty(item.afterQty)
                          })}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="reason-chips">
                    {log.detail.scene !== null && (
                      <span className="reason-chip">
                        {t('logs.sceneTag', { scene: sceneLabel(log.detail.scene as Scene) })}
                      </span>
                    )}
                    {log.detail.reason !== null && (
                      <span className="reason-chip">
                        {t('logs.reasonTag', {
                          reason:
                            log.detail.reason === '坏掉' ||
                            log.detail.reason === '过期' ||
                            log.detail.reason === '其他'
                              ? wasteReasonLabel(log.detail.reason as WasteReason)
                              : log.detail.reason
                        })}
                      </span>
                    )}
                    {log.detail.seed !== null && (
                      <span className="reason-chip">
                        {t('logs.seedTag', { seed: log.detail.seed })}
                      </span>
                    )}
                    {log.detail.totalCalories > 0 && (
                      <span className="reason-chip">
                        {t('logs.caloriesTag', { calories: formatQty(log.detail.totalCalories) })}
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
