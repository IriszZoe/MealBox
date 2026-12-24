import { useEffect, useState } from 'react'
import type { StatsRange, StatsView } from '@shared/types'

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : String(Math.round(qty * 100) / 100)
}

const CHART_WIDTH = 560
const CHART_HEIGHT = 150
const CHART_PADDING = 14

export function StatsPage({ refreshToken = 0 }: { refreshToken?: number }): React.JSX.Element {
  const [days, setDays] = useState<StatsRange>(7)
  const [stats, setStats] = useState<StatsView | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    void (async () => {
      try {
        const data = await window.mealbox.getStats(days)
        if (!cancelled) {
          setStats(data)
          setError(null)
        }
      } catch {
        if (!cancelled) setError('统计数据加载失败，请稍后再试')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [days, refreshToken])

  const points = stats?.daily ?? []
  const maxCalories = Math.max(1, ...points.map((point) => point.calories))
  const stepX = points.length > 1 ? (CHART_WIDTH - CHART_PADDING * 2) / (points.length - 1) : 0
  const coords = points.map((point, index) => ({
    x: CHART_PADDING + index * stepX,
    y: CHART_HEIGHT - CHART_PADDING - (point.calories / maxCalories) * (CHART_HEIGHT - CHART_PADDING * 2),
    ...point
  }))
  const linePoints = coords.map((point) => `${point.x},${point.y}`).join(' ')

  return (
    <div className="stats-page">
      <div className="scene-row" role="group" aria-label="统计时间范围">
        {([7, 30] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={`scene-chip${days === value ? ' active' : ''}`}
            onClick={() => setDays(value)}
          >
            近 {value} 天
          </button>
        ))}
      </div>

      {error !== null && <p className="hint-bar error">{error}</p>}

      {loading && stats === null ? (
        <p className="placeholder">加载中…</p>
      ) : stats !== null ? (
        <>
          <section className="stats-grid" aria-label="统计概览">
            <div className="stat-card">
              <span className="stat-value">{stats.overview.mealCount}</span>
              <span className="stat-label">正餐</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{stats.overview.snackCount}</span>
              <span className="stat-label">餐后彩蛋</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{stats.overview.fruitCount}</span>
              <span className="stat-label">水果</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{stats.overview.wasteCount}</span>
              <span className="stat-label">损耗</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{stats.overview.restockCount}</span>
              <span className="stat-label">补货入库</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{stats.overview.dailyAverageCalories}</span>
              <span className="stat-label">日均卡路里 kcal</span>
            </div>
          </section>

          <div className="stats-columns">
            <section className="page-card stats-card" aria-label="最常做的菜">
              <h3>最常做的菜 Top 5</h3>
              {stats.topCombos.length === 0 ? (
                <p className="placeholder">该时间范围内还没有正餐记录。</p>
              ) : (
                <ol className="stats-rank-list">
                  {stats.topCombos.map((item) => (
                    <li key={item.comboId}>
                      {item.name}
                      <span className="stats-count">×{item.count}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="page-card stats-card" aria-label="消耗最多的食材">
              <h3>消耗最多的食材 Top 5</h3>
              {stats.topConsumedItems.length === 0 ? (
                <p className="placeholder">该时间范围内还没有消耗记录。</p>
              ) : (
                <ol className="stats-rank-list">
                  {stats.topConsumedItems.map((item) => (
                    <li key={item.itemId}>
                      {item.name}
                      <span className="stats-count">×{formatQty(item.quantity)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <div className="stats-columns">
            <section className="page-card stats-card" aria-label="损耗与场景">
              <h3>损耗</h3>
              {stats.waste.count === 0 ? (
                <p className="placeholder">该时间范围内没有损耗记录。</p>
              ) : (
                <>
                  <p className="placeholder">
                    损耗 {stats.waste.count} 次，总量 {formatQty(stats.waste.quantity)}
                  </p>
                  <div className="reason-chips">
                    {stats.waste.reasons.map((item) => (
                      <span key={item.reason} className="reason-chip">
                        {item.reason} ×{item.count}
                      </span>
                    ))}
                  </div>
                </>
              )}
              <h3>场景分布</h3>
              {stats.scenes.length === 0 ? (
                <p className="placeholder">还没有带场景的正餐记录。</p>
              ) : (
                <div className="reason-chips">
                  {stats.scenes.map((item) => (
                    <span key={item.scene} className="reason-chip">
                      {item.scene} ×{item.count}
                    </span>
                  ))}
                </div>
              )}
            </section>

            <section className="page-card stats-card" aria-label="每日卡路里趋势">
              <h3>每日卡路里（最近 {stats.days} 天）</h3>
              <svg
                className="stats-chart"
                role="img"
                aria-label="每日卡路里折线图"
                viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
              >
                <polyline className="stats-line" points={linePoints} />
                {coords.map((point) => (
                  <circle key={point.date} className="stats-dot" cx={point.x} cy={point.y} r="2.5">
                    <title>
                      {point.date}：{formatQty(point.calories)} kcal
                    </title>
                  </circle>
                ))}
              </svg>
              <p className="placeholder">
                合计 {formatQty(stats.overview.totalCalories)} kcal，日均{' '}
                {stats.overview.dailyAverageCalories} kcal（按 {stats.days} 天平均）
              </p>
            </section>
          </div>
        </>
      ) : null}
    </div>
  )
}
