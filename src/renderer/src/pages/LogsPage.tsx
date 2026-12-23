import { useEffect, useState } from 'react'
import type { OperationLogView } from '@shared/types'

const OP_LABELS: Record<OperationLogView['opType'], { label: string; icon: string }> = {
  meal: { label: '正餐', icon: '🍱' },
  snack: { label: '彩蛋', icon: '🍮' },
  fruit: { label: '水果', icon: '🍎' },
  waste: { label: '损耗', icon: '🗑️' }
}

function formatTime(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function LogsPage(): React.JSX.Element {
  const [logs, setLogs] = useState<OperationLogView[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        setLogs(await window.mealbox.getOperationLogs(true))
      } catch {
        setError('操作记录加载失败，请稍后再试')
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  if (loading) return <p className="placeholder">加载中…</p>
  if (error !== null) return <p className="hint-bar error">{error}</p>
  if (logs.length === 0) return <p className="placeholder">还没有任何操作记录。</p>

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
            {log.undone ? '已撤销' : '可撤销'}
          </span>
        </li>
      ))}
    </ul>
  )
}
