import { useCallback, useEffect, useRef, useState } from 'react'
import { SCENES, type Scene } from '@shared/constants'
import type {
  RecommendMealInput,
  RecommendMealResponse,
  RecommendSnackResponse
} from '@shared/types'
import { errorText, localizeReason, sceneLabel, t } from '@shared/i18n'
import { formatQty } from '@shared/format'

export function MealPage({
  showToast,
  onDataChanged,
  refreshToken = 0
}: {
  showToast: (message: string) => void
  onDataChanged: () => void
  refreshToken?: number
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
  const [pendingItemIds, setPendingItemIds] = useState<number[]>([])
  /** 会话级“今天不想吃”排除，不落库、不触碰持久化黑名单决策 */
  const [sessionExcludedIds, setSessionExcludedIds] = useState<number[]>([])
  /** 请求序号：丢弃过期响应，避免加载中切场景后旧推荐覆盖新场景 */
  const requestSeq = useRef(0)
  const lastRefreshTokenRef = useRef(refreshToken)

  const refreshPendingItems = useCallback(async () => {
    try {
      const data = await window.mealbox.getShoppingList()
      setPendingItemIds(data.pending.map((item) => item.itemId))
    } catch {
      // 查询失败保留当前状态
    }
  }, [])

  useEffect(() => {
    void refreshPendingItems()
  }, [refreshPendingItems])

  const fetchRecommend = useCallback(async (input: RecommendMealInput, shown: number[]) => {
    const seq = requestSeq.current + 1
    requestSeq.current = seq
    setLoading(true)
    setError(null)
    try {
      const data = await window.mealbox.recommendMeal(input)
      if (seq !== requestSeq.current) return
      setResponse(data)
      const top = data.result.recommendations[0] ?? null
      setShownIds(
        top !== null && !shown.includes(top.comboId) ? [...shown, top.comboId] : shown
      )
    } catch (err) {
      if (seq !== requestSeq.current) return
      setError(err instanceof Error ? err.message : t('error.GENERIC'))
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }, [])

  const selectScene = useCallback((item: Scene) => {
    // 作废进行中的旧请求，防止旧场景响应回填到新场景
    requestSeq.current += 1
    setLoading(false)
    setScene(item)
    // 场景切换清空上一轮推荐与“换一批”累积状态，避免旧场景的排除集串到新场景
    setResponse(null)
    setShownIds([])
    setError(null)
  }, [])

  // 顶栏撤销后数据版本变化：刷新补货状态，并重算当前推荐（余量与候选会随之改变）
  useEffect(() => {
    if (lastRefreshTokenRef.current === refreshToken) return
    lastRefreshTokenRef.current = refreshToken
    void refreshPendingItems()
    if (response !== null) {
      void fetchRecommend(
        { scene, excludedComboIds: Array.from(new Set([...sessionExcludedIds, ...shownIds])) },
        shownIds
      )
    }
  }, [fetchRecommend, refreshPendingItems, refreshToken, response, scene, sessionExcludedIds, shownIds])

  /**
   * 抽下一道：本轮内排除已展示过的菜（不再每次点“今天吃什么”都清空历史导致立刻重复）；
   * 本轮全部看过后自动清空已看集合，重新开一轮。
   */
  const drawNext = useCallback(() => {
    const remaining = response?.result.remainingCount ?? 0
    const noMoreUnseen =
      response !== null && (response.result.refreshExhausted || remaining <= 1)
    const nextShown = noMoreUnseen ? [] : shownIds
    return fetchRecommend(
      { scene, excludedComboIds: Array.from(new Set([...sessionExcludedIds, ...nextShown])) },
      nextShown
    )
  }, [fetchRecommend, response, scene, sessionExcludedIds, shownIds])

  const start = useCallback(() => {
    void drawNext()
  }, [drawNext])

  const refresh = useCallback(() => {
    void drawNext()
  }, [drawNext])

  const dislike = useCallback(() => {
    const current = response?.result.recommendations[0]
    if (!current || loading) return
    const nextSession = Array.from(new Set([...sessionExcludedIds, current.comboId]))
    setSessionExcludedIds(nextSession)
    void fetchRecommend(
      {
        scene,
        excludedComboIds: Array.from(new Set([...nextSession, ...shownIds, current.comboId]))
      },
      shownIds
    )
  }, [fetchRecommend, loading, response, scene, sessionExcludedIds, shownIds])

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
        showToast(errorText(res.code, res.message))
        return
      }
      showToast(t('meal.confirmedToast'))
      setEggStage('ask')
      setSnack(null)
      setSnackShownIds([])
      onDataChanged()
      await refreshPendingItems()
      // 库存已变化，抽下一道未展示过的菜（全部看过则自动开新一轮）
      await drawNext()
    } catch {
      showToast(t('meal.confirmFail'))
    } finally {
      setConfirming(false)
    }
  }, [
    confirming,
    current,
    drawNext,
    onDataChanged,
    refreshPendingItems,
    result,
    scene,
    showToast
  ])

  const openEgg = useCallback(async () => {
    setEggStage('shown')
    try {
      const data = await window.mealbox.recommendSnack({})
      setSnack(data)
      // 与正餐一致：只展示第一条，不预先标记整批为已展示
      setSnackShownIds([])
    } catch {
      showToast(t('meal.eggDrawFail'))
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
      showToast(t('meal.eggDrawFail'))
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
        showToast(errorText(res.code, res.message))
        return
      }
      showToast(t('meal.eggConfirmedToast'))
      onDataChanged()
      closeEgg()
    } catch {
      showToast(t('meal.eggFail'))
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
          showToast(errorText(res.code, res.message))
          return
        }
        showToast(
          res.data.added.length > 0
            ? t('meal.addedToast', { count: res.data.added.length })
            : t('meal.nothingMissing')
        )
        onDataChanged()
        await refreshPendingItems()
      } catch {
        showToast(t('meal.addMissingFail'))
      } finally {
        setAddingId(null)
      }
    },
    [addingId, onDataChanged, refreshPendingItems, showToast]
  )

  return (
    <div className="meal-page">
      <div className="scene-row" role="group" aria-label={t('meal.sceneGroup')}>
        {SCENES.map((item) => (
          <button
            key={item}
            type="button"
            className={`scene-chip${scene === item ? ' active' : ''}`}
            onClick={() => selectScene(item)}
          >
            {sceneLabel(item)}
          </button>
        ))}
        <button type="button" className="primary-button" disabled={loading} onClick={start}>
          {loading ? t('meal.picking') : t('meal.pick')}
        </button>
      </div>

      {error !== null && <p className="hint-bar error">{t('meal.error', { error })}</p>}

      {result?.repeatFallback === true && (
        <p className="hint-bar warn">{t('meal.repeatFallback')}</p>
      )}
      {result?.refreshExhausted === true && <p className="hint-bar warn">{t('meal.exhausted')}</p>}

      {response === null && !loading && (
        <p className="placeholder">{t('meal.placeholder')}</p>
      )}

      {response !== null && current === null && result?.refreshExhausted !== true && (
        <p className="placeholder">
          {almostReady.length > 0 ? t('meal.noCookableWithAlmost') : t('meal.noCookable')}
        </p>
      )}

      {current !== null && (
        <section className="recommend-card" aria-label={t('meal.recommendCard')}>
          <div className="recommend-head">
            <h3 className="recommend-name">{current.name}</h3>
            <span className="calorie-badge">
              {t('meal.calories', { calories: current.calories })}
            </span>
          </div>
          <div className="reason-chips">
            {current.reason.map((reason) => (
              <span key={reason} className="reason-chip">
                {localizeReason(reason)}
              </span>
            ))}
          </div>
          {current.ingredients.length > 0 && (
            <details className="steps">
              <summary>{t('meal.ingredients')}</summary>
              <ul className="ingredient-list">
                {current.ingredients.map((item) => (
                  <li key={item.itemId}>
                    <span>
                      {item.name} × {formatQty(item.requiredQty)}
                    </span>
                    <span className="placeholder">
                      {t('meal.ingredientLine', {
                        current: formatQty(item.currentQty),
                        unit: item.unit ?? '',
                        after: formatQty(item.afterQty)
                      })}
                    </span>
                    {item.expiryStatus === 'today' && (
                      <span className="today-tag">{t('meal.todayTag')}</span>
                    )}
                    {item.expiryStatus === 'near' && (
                      <span className="near-tag">{t('meal.nearTag')}</span>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {current.stepsText !== null && (
            <details className="steps">
              <summary>{t('meal.steps')}</summary>
              <pre>{current.stepsText}</pre>
            </details>
          )}
          <div className="recommend-actions">
            <button type="button" onClick={refresh} disabled={loading}>
              {t('meal.refresh')}
            </button>
            <button type="button" onClick={dislike} disabled={loading}>
              {t('meal.dislike')}
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={loading || confirming}
              onClick={() => void confirm()}
            >
              {confirming ? t('meal.confirming') : t('meal.confirm')}
            </button>
          </div>
          <p className="placeholder">
            {t('meal.seenCount', {
              viewed: shownIds.length,
              remaining: Math.max(0, (result?.remainingCount ?? 0) - 1)
            })}
          </p>
        </section>
      )}

      {eggStage === 'ask' && (
        <section className="egg-card" aria-label={t('meal.eggTitle')}>
          <span>{t('meal.eggAsk')}</span>
          <div className="egg-actions">
            <button type="button" className="primary-button" onClick={() => void openEgg()}>
              {t('meal.eggYes')}
            </button>
            <button type="button" onClick={closeEgg}>
              {t('meal.eggNo')}
            </button>
          </div>
        </section>
      )}

      {eggStage === 'shown' && (
        <section className="egg-card" aria-label={t('meal.eggCard')}>
          <h3>{t('meal.eggTitle')}</h3>
          {snack === null ? (
            <p className="placeholder">{t('meal.eggDrawing')}</p>
          ) : snack.recommendations.length === 0 ? (
            <p className="placeholder">
              {snack.refreshExhausted ? t('meal.eggExhausted') : t('meal.eggEmpty')}
            </p>
          ) : (
            <>
              {(() => {
                const snackRec = snack.recommendations[0]
                return (
                  <div className="recommend-head">
                    <h3 className="recommend-name">{snackRec.name}</h3>
                    <span className="calorie-badge">
                      {t('meal.calories', { calories: snackRec.calories })}
                    </span>
                  </div>
                )
              })()}
              <div className="reason-chips">
                {snack.recommendations[0].reason.map((reason) => (
                  <span key={reason} className="reason-chip">
                    {localizeReason(reason)}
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
                  {confirmingSnack ? t('meal.confirming') : t('meal.eggConfirm')}
                </button>
                <button type="button" onClick={() => void refreshSnack()}>
                  {t('meal.refresh')}
                </button>
                <button type="button" onClick={closeEgg}>
                  {t('meal.eggClose')}
                </button>
              </div>
            </>
          )}
        </section>
      )}

      <section className="almost-section" aria-label={t('meal.almostTitle')}>
        <h3>{t('meal.almostTitle')}</h3>
        {almostReady.length === 0 ? (
          <p className="placeholder">{t('meal.almostEmpty')}</p>
        ) : (
          <ul className="almost-list">
            {almostReady.map((entry) => {
              const allInShopping =
                entry.missing.length > 0 &&
                entry.missing.every((item) => pendingItemIds.includes(item.itemId))
              return (
                <li key={entry.comboId} className="almost-item">
                  <span className="almost-name">{entry.name}</span>
                  <span className="almost-detail">
                    {entry.missing.map((item) => (
                      <span key={item.itemId} className="missing-tag">
                        {t('meal.missingItem', {
                          name: item.itemName,
                          qty: formatQty(item.missingQty)
                        })}
                      </span>
                    ))}
                    {entry.expired.map((item) => (
                      <span key={item.itemId} className="expired-tag">
                        {t('meal.expiredItem', { name: item.itemName })}
                      </span>
                    ))}
                  </span>
                  {entry.missing.length > 0 &&
                    (allInShopping ? (
                      <span className="reason-chip">{t('meal.inShopping')}</span>
                    ) : (
                      <button
                        type="button"
                        disabled={addingId !== null}
                        onClick={() => void addMissingToShopping(entry.comboId)}
                      >
                        {addingId === entry.comboId ? t('meal.adding') : t('meal.addMissing')}
                      </button>
                    ))}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
