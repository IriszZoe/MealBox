import { useCallback, useState } from 'react'
import { SCENES, type Scene } from '@shared/constants'
import type { RecommendMealInput, RecommendMealResponse } from '@shared/types'

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : String(Math.round(qty * 100) / 100)
}

export function MealPage(): React.JSX.Element {
  const [scene, setScene] = useState<Scene>('随便')
  const [loading, setLoading] = useState(false)
  const [shownIds, setShownIds] = useState<number[]>([])
  const [response, setResponse] = useState<RecommendMealResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  const fetchRecommend = useCallback(async (input: RecommendMealInput, shown: number[]) => {
    setLoading(true)
    setError(null)
    try {
      const data = await window.mealbox.recommendMeal(input)
      setResponse(data)
      setShownIds(shown)
    } catch (err) {
      setError(err instanceof Error ? err.message : '推荐失败，请稍后再试')
    } finally {
      setLoading(false)
    }
  }, [])

  const selectScene = useCallback((item: Scene) => {
    setScene(item)
    // 场景切换清空上一轮推荐与“换一批”累积状态，避免旧场景的排除集串到新场景
    setResponse(null)
    setShownIds([])
    setError(null)
  }, [])

  const start = useCallback(() => {
    void fetchRecommend({ scene }, [])
  }, [fetchRecommend, scene])

  const refresh = useCallback(() => {
    const current = response?.result.recommendations[0]
    if (!current) return
    void fetchRecommend({ scene, excludedComboIds: [...shownIds, current.comboId] }, [
      ...shownIds,
      current.comboId
    ])
  }, [fetchRecommend, response, scene, shownIds])

  const result = response?.result
  const current = result?.recommendations[0] ?? null
  const almostReady = response?.almostReady ?? []

  return (
    <div className="meal-page">
      <div className="scene-row" role="group" aria-label="场景选择">
        {SCENES.map((item) => (
          <button
            key={item}
            type="button"
            className={`scene-chip${scene === item ? ' active' : ''}`}
            onClick={() => selectScene(item)}
          >
            {item}
          </button>
        ))}
        <button type="button" className="primary-button" disabled={loading} onClick={start}>
          {loading ? '抽取中…' : '今天吃什么'}
        </button>
      </div>

      {error !== null && <p className="hint-bar error">推荐失败：{error}</p>}

      {result?.repeatFallback === true && (
        <p className="hint-bar warn">本周菜谱基本吃过了，这次可能重复。</p>
      )}
      {result?.refreshExhausted === true && <p className="hint-bar warn">候选都展示完了，换一批没有新菜啦。</p>}

      {response === null && !loading && (
        <p className="placeholder">选一个场景，点“今天吃什么”，开一盒就知道。</p>
      )}

      {response !== null && current === null && result?.refreshExhausted !== true && (
        <p className="placeholder">
          {almostReady.length > 0
            ? '当前库存还没有能直接做的菜谱，看看下面的“差一点能做”。'
            : '库存里还没有可用的食材，先去库存管理录入一些吧。'}
        </p>
      )}

      {current !== null && (
        <section className="recommend-card" aria-label="推荐卡">
          <div className="recommend-head">
            <h3 className="recommend-name">{current.name}</h3>
            <span className="calorie-badge">约 {current.calories} kcal</span>
          </div>
          <div className="reason-chips">
            {current.reason.map((reason) => (
              <span key={reason} className="reason-chip">
                {reason}
              </span>
            ))}
          </div>
          {current.stepsText !== null && (
            <details className="steps">
              <summary>查看做法</summary>
              <pre>{current.stepsText}</pre>
            </details>
          )}
          <div className="recommend-actions">
            <button type="button" onClick={refresh} disabled={loading}>
              换一批
            </button>
            <button type="button" className="primary-button" disabled title="确认做菜将在下一课时实现">
              确认做菜
            </button>
          </div>
        </section>
      )}

      <section className="almost-section" aria-label="差一点能做">
        <h3>差一点能做</h3>
        {almostReady.length === 0 ? (
          <p className="placeholder">所有菜谱的食材都齐了，直接抽正餐吧。</p>
        ) : (
          <ul className="almost-list">
            {almostReady.map((entry) => (
              <li key={entry.comboId} className="almost-item">
                <span className="almost-name">{entry.name}</span>
                <span className="almost-detail">
                  {entry.missing.map((item) => (
                    <span key={item.itemId} className="missing-tag">
                      缺 {item.itemName} × {formatQty(item.missingQty)}
                    </span>
                  ))}
                  {entry.expired.map((item) => (
                    <span key={item.itemId} className="expired-tag">
                      {item.itemName}已过期，请损耗
                    </span>
                  ))}
                </span>
                <button type="button" disabled title="加入补货清单将在下一课时实现">
                  加入补货清单
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
