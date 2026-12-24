import { useCallback, useState } from 'react'
import { SCENES, type Scene } from '@shared/constants'
import type {
  RecommendMealInput,
  RecommendMealResponse,
  RecommendSnackResponse
} from '@shared/types'

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : String(Math.round(qty * 100) / 100)
}

export function MealPage({
  showToast,
  onDataChanged
}: {
  showToast: (message: string) => void
  onDataChanged: () => void
}): React.JSX.Element {
  const [scene, setScene] = useState<Scene>('随便')
  const [loading, setLoading] = useState(false)
  const [shownIds, setShownIds] = useState<number[]>([])
  const [response, setResponse] = useState<RecommendMealResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** 餐后彩蛋状态：hidden 未出现 / ask 询问 / shown 展示零食推荐 */
  const [eggStage, setEggStage] = useState<'hidden' | 'ask' | 'shown'>('hidden')
  const [snack, setSnack] = useState<RecommendSnackResponse | null>(null)
  const [snackShownIds, setSnackShownIds] = useState<number[]>([])
  const [confirming, setConfirming] = useState(false)
  const [confirmingSnack, setConfirmingSnack] = useState(false)
  const [addingId, setAddingId] = useState<number | null>(null)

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

  const confirm = useCallback(async () => {
    if (!current || !result || confirming) return
    setConfirming(true)
    try {
      const res = await window.mealbox.confirmMeal({
        comboId: current.comboId,
        seed: result.seed,
        scene
      })
      if (!res.ok) {
        showToast(res.message)
        return
      }
      showToast('已扣库存')
      setEggStage('ask')
      setSnack(null)
      setSnackShownIds([])
      onDataChanged()
      // 库存已变化，保留换一批排除集刷新推荐
      await fetchRecommend({ scene, excludedComboIds: shownIds }, shownIds)
    } catch {
      showToast('确认做菜失败，请稍后再试')
    } finally {
      setConfirming(false)
    }
  }, [confirming, current, fetchRecommend, onDataChanged, result, scene, showToast, shownIds])

  const openEgg = useCallback(async () => {
    setEggStage('shown')
    try {
      const data = await window.mealbox.recommendSnack({})
      setSnack(data)
      // 与正餐一致：只展示第一条，不预先标记整批为已展示
      setSnackShownIds([])
    } catch {
      showToast('彩蛋抽取失败，请稍后再试')
      setEggStage('hidden')
    }
  }, [showToast])

  const refreshSnack = useCallback(async () => {
    const snackRec = snack?.recommendations[0]
    if (!snackRec) return
    try {
      const data = await window.mealbox.recommendSnack({
        excludedComboIds: [...snackShownIds, snackRec.comboId]
      })
      setSnack(data)
      setSnackShownIds([...snackShownIds, snackRec.comboId])
    } catch {
      showToast('彩蛋抽取失败，请稍后再试')
    }
  }, [showToast, snack, snackShownIds])

  const closeEgg = useCallback(() => {
    setEggStage('hidden')
    setSnack(null)
    setSnackShownIds([])
  }, [])

  const confirmSnackItem = useCallback(async () => {
    const snackRec = snack?.recommendations[0]
    if (!snackRec || confirmingSnack) return
    setConfirmingSnack(true)
    try {
      const res = await window.mealbox.confirmSnack({ comboId: snackRec.comboId, seed: snack.seed })
      if (!res.ok) {
        showToast(res.message)
        return
      }
      showToast('已扣库存，享受你的彩蛋吧')
      onDataChanged()
      closeEgg()
    } catch {
      showToast('确认吃掉失败，请稍后再试')
    } finally {
      setConfirmingSnack(false)
    }
  }, [closeEgg, confirmingSnack, onDataChanged, showToast, snack])

  const addMissingToShopping = useCallback(
    async (comboId: number) => {
      if (addingId !== null) return
      setAddingId(comboId)
      try {
        const res = await window.mealbox.addMissingToShopping(comboId)
        if (!res.ok) {
          showToast(res.message)
          return
        }
        showToast(
          res.data.added.length > 0
            ? `已加入补货清单（${res.data.added.length} 项）`
            : '这道菜现在不缺料了'
        )
        onDataChanged()
      } catch {
        showToast('加入补货清单失败，请稍后再试')
      } finally {
        setAddingId(null)
      }
    },
    [addingId, onDataChanged, showToast]
  )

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
            <button
              type="button"
              className="primary-button"
              disabled={loading || confirming}
              onClick={() => void confirm()}
            >
              {confirming ? '确认中…' : '确认做菜'}
            </button>
          </div>
        </section>
      )}

      {eggStage === 'ask' && (
        <section className="egg-card" aria-label="餐后彩蛋">
          <span>要不要来个餐后彩蛋？</span>
          <div className="egg-actions">
            <button type="button" className="primary-button" onClick={() => void openEgg()}>
              来一个
            </button>
            <button type="button" onClick={closeEgg}>
              不用了
            </button>
          </div>
        </section>
      )}

      {eggStage === 'shown' && (
        <section className="egg-card" aria-label="彩蛋推荐">
          <h3>餐后彩蛋</h3>
          {snack === null ? (
            <p className="placeholder">抽取中…</p>
          ) : snack.recommendations.length === 0 ? (
            <p className="placeholder">
              {snack.refreshExhausted ? '彩蛋都换完啦。' : '当前零食 / 水果库存还没有能凑成的彩蛋组合。'}
            </p>
          ) : (
            <>
              {(() => {
                const snackRec = snack.recommendations[0]
                return (
                  <div className="recommend-head">
                    <h3 className="recommend-name">{snackRec.name}</h3>
                    <span className="calorie-badge">约 {snackRec.calories} kcal</span>
                  </div>
                )
              })()}
              <div className="reason-chips">
                {snack.recommendations[0].reason.map((reason) => (
                  <span key={reason} className="reason-chip">
                    {reason}
                  </span>
                ))}
              </div>
              <div className="egg-actions">
                <button
                  type="button"
                  className="primary-button"
                  disabled={confirmingSnack}
                  onClick={() => void confirmSnackItem()}
                >
                  {confirmingSnack ? '确认中…' : '确认吃掉'}
                </button>
                <button type="button" onClick={() => void refreshSnack()}>换一批</button>
                <button type="button" onClick={closeEgg}>关闭</button>
              </div>
            </>
          )}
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
                {entry.missing.length > 0 && (
                  <button
                    type="button"
                    disabled={addingId !== null}
                    onClick={() => void addMissingToShopping(entry.comboId)}
                  >
                    {addingId === entry.comboId ? '加入中…' : '加入补货清单'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
