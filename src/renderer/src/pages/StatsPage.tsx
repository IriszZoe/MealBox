import { useEffect, useState } from 'react'
import type { StatsRange, StatsView } from '@shared/types'
import { sceneLabel, t, wasteReasonLabel } from '@shared/i18n'
import { formatQty } from '@shared/format'
import type { Scene, WasteReason } from '@shared/constants'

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
    setStats(null)
    void (async () => {
      try {
        const data = await window.mealbox.getStats(days)
        if (!cancelled) {
          setStats(data)
          setError(null)
        }
      } catch {
        if (!cancelled) setError(t('stats.loadFail'))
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
      <div className="scene-row" role="group" aria-label={t('stats.rangeGroup')}>
        {([7, 30] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={`scene-chip${days === value ? ' active' : ''}`}
            onClick={() => setDays(value)}
          >
            {t('stats.range', { days: value })}
          </button>
        ))}
      </div>

      {error !== null && <p className="hint-bar error">{error}</p>}

      {loading ? (
        <p className="placeholder">{t('stats.loading')}</p>
      ) : stats !== null ? (
        <>
          <section className="stats-grid" aria-label={t('stats.overview')}>
            <div className="stat-card">
              <span className="stat-value">{stats.overview.mealCount}</span>
              <span className="stat-label">{t('stats.meal')}</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{stats.overview.snackCount}</span>
              <span className="stat-label">{t('stats.snack')}</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{stats.overview.fruitCount}</span>
              <span className="stat-label">{t('stats.fruit')}</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{stats.overview.wasteCount}</span>
              <span className="stat-label">{t('stats.waste')}</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{stats.overview.restockCount}</span>
              <span className="stat-label">{t('stats.restock')}</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{stats.overview.dailyAverageCalories}</span>
              <span className="stat-label">{t('stats.avgCalories')}</span>
            </div>
          </section>

          <div className="stats-columns">
            <section className="page-card stats-card" aria-label={t('stats.topCombosAria')}>
              <h3>{t('stats.topCombos')}</h3>
              {stats.topCombos.length === 0 ? (
                <p className="placeholder">{t('stats.noMeals')}</p>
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

            <section className="page-card stats-card" aria-label={t('stats.topItemsAria')}>
              <h3>{t('stats.topItems')}</h3>
              {stats.topConsumedItems.length === 0 ? (
                <p className="placeholder">{t('stats.noConsumed')}</p>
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
            <section className="page-card stats-card" aria-label={t('stats.wasteSection')}>
              <h3>{t('stats.waste')}</h3>
              {stats.waste.count === 0 ? (
                <p className="placeholder">{t('stats.noWaste')}</p>
              ) : (
                <>
                  <p className="placeholder">
                    {t('stats.wasteLine', {
                      count: stats.waste.count,
                      qty: formatQty(stats.waste.quantity)
                    })}
                  </p>
                  <div className="reason-chips">
                    {stats.waste.reasons.map((item) => (
                      <span key={item.reason} className="reason-chip">
                        {item.reason === '坏掉' ||
                        item.reason === '过期' ||
                        item.reason === '其他'
                          ? wasteReasonLabel(item.reason as WasteReason)
                          : item.reason}{' '}
                        ×{item.count}
                      </span>
                    ))}
                  </div>
                </>
              )}
              <h3>{t('stats.scenes')}</h3>
              {stats.scenes.length === 0 ? (
                <p className="placeholder">{t('stats.noScenes')}</p>
              ) : (
                <div className="reason-chips">
                  {stats.scenes.map((item) => (
                    <span key={item.scene} className="reason-chip">
                      {sceneLabel(item.scene as Scene)} ×{item.count}
                    </span>
                  ))}
                </div>
              )}
            </section>

            <section className="page-card stats-card" aria-label={t('stats.dailySection')}>
              <h3>{t('stats.dailyTitle', { days: stats.days })}</h3>
              <svg
                className="stats-chart"
                role="img"
                aria-label={t('stats.chartAria')}
                viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
              >
                <polyline className="stats-line" points={linePoints} />
                {coords.map((point) => (
                  <circle key={point.date} className="stats-dot" cx={point.x} cy={point.y} r="2.5">
                    <title>
                      {t('stats.chartPoint', {
                        date: point.date,
                        calories: formatQty(point.calories)
                      })}
                    </title>
                  </circle>
                ))}
              </svg>
              <p className="placeholder">
                {t('stats.totalLine', {
                  total: formatQty(stats.overview.totalCalories),
                  avg: stats.overview.dailyAverageCalories,
                  days: stats.days
                })}
              </p>
            </section>
          </div>
        </>
      ) : null}
    </div>
  )
}
