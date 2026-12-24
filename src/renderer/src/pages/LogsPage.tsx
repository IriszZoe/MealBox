import { useEffect, useState } from 'react'
import type { OperationLogView } from '@shared/types'

const OP_LABELS: Record<OperationLogView['opType'], { label: string; icon: string }> = {
  meal: { label: '正餐', icon: '🍱' },
  snack: { label: '彩蛋', icon: '🍮' },
  fruit: { label: '水果', icon: '🍎' },
  waste: { label: '损耗', icon: '🗑️' },
  restock: { label: '补货入库', icon: '🛒' }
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

  return (
    <ul className="almost-list logs-list">
      {logs.map((log) => (
        <li key={log.id} className="almost-item">
          <span className="almost-name">
            {OP_LABELS[log.opType].icon} {OP_LABELS[log.opType].label}
          </span>
          <span className="log-detail">
            <span>{log.summary}</span>
            {log.note !== null && <span className="reason-chip">备注：{log.note}</span>}
            <span className="log-time">{formatTime(log.createdAt)}</span>
          </span>
          <span className={log.undone ? 'expired-tag' : 'near-tag'}>
            {log.undone ? '已撤销' : log.id === firstActiveId ? '可撤销' : '不可撤销'}
          </span>
        </li>
      ))}
    </ul>
  )
}
