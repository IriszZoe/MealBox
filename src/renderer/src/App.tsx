import { useCallback, useEffect, useRef, useState } from 'react'
import { APP_NAME, APP_SLOGAN, SKINS, type SkinId } from '@shared/constants'
import type { AlertsView, AppInfo, UndoPreview } from '@shared/types'
import { MealPage } from './pages/MealPage'
import { FruitPage } from './pages/FruitPage'
import { InventoryPage } from './pages/InventoryPage'
import { ShoppingPage } from './pages/ShoppingPage'
import { LogsPage } from './pages/LogsPage'
import { SettingsPage } from './pages/SettingsPage'
import { StatsPage } from './pages/StatsPage'

type PageId = 'meal' | 'fruit' | 'inventory' | 'shopping' | 'logs' | 'stats' | 'settings'

const NAV_ITEMS: { id: PageId; label: string; icon: string }[] = [
  { id: 'meal', label: '正餐盲盒', icon: '🍱' },
  { id: 'fruit', label: '水果盲盒', icon: '🍎' },
  { id: 'inventory', label: '库存管理', icon: '🧺' },
  { id: 'shopping', label: '补货清单', icon: '🛒' },
  { id: 'logs', label: '操作记录', icon: '📜' },
  { id: 'stats', label: '统计', icon: '📊' },
  { id: 'settings', label: '设置', icon: '⚙️' }
]

function App(): React.JSX.Element {
  const [page, setPage] = useState<PageId>('meal')
  const [skin, setSkin] = useState<SkinId>('warm_sun')
  // 名称 / slogan 以 getAppInfo() 为唯一数据源；constants 仅作 IPC 失败时的兜底展示
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [undoing, setUndoing] = useState(false)
  const [undoPreview, setUndoPreview] = useState<UndoPreview | null>(null)
  const [alerts, setAlerts] = useState<AlertsView>({
    expired: [],
    today: [],
    nearExpiry: [],
    lowStock: [],
    total: 0
  })
  const [maximized, setMaximized] = useState(false)
  const [windowActive, setWindowActive] = useState(true)
  /** 顶栏撤销成功后递增，通知当前打开的库存 / 补货 / 记录页刷新（需求 5.5） */
  const [dataVersion, setDataVersion] = useState(0)
  const [skinMenuOpen, setSkinMenuOpen] = useState(false)
  const toastTimer = useRef<number | null>(null)
  const skinPickerRef = useRef<HTMLDivElement | null>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])

  const refreshUndoPreview = useCallback(async () => {
    try {
      setUndoPreview(await window.mealbox.getUndoPreview())
    } catch {
      // 查询失败保留当前状态
    }
  }, [])

  const refreshAlerts = useCallback(async () => {
    try {
      setAlerts(await window.mealbox.getAlerts())
    } catch {
      // 查询失败保留当前状态
    }
  }, [])

  useEffect(() => {
    void refreshUndoPreview()
    void refreshAlerts()
  }, [refreshAlerts, refreshUndoPreview])

  // 各页面消耗 / 损耗 / 重置后回调：刷新顶栏撤销摘要与提醒徽章
  const handleDataChanged = useCallback(() => {
    void refreshUndoPreview()
    void refreshAlerts()
  }, [refreshAlerts, refreshUndoPreview])

  const undoLast = useCallback(async () => {
    if (undoing || undoPreview === null) return
    setUndoing(true)
    try {
      const res = await window.mealbox.undoLast()
      showToast(res.ok ? '已撤销最近一次操作，库存已恢复' : res.message)
      if (res.ok) setDataVersion((value) => value + 1)
    } catch {
      showToast('撤销失败，请稍后再试')
    } finally {
      setUndoing(false)
      void refreshUndoPreview()
      void refreshAlerts()
    }
  }, [refreshAlerts, refreshUndoPreview, showToast, undoing, undoPreview])

  const switchSkin = useCallback(
    async (id: SkinId) => {
      try {
        const res = await window.mealbox.updateSettings({ skin: id })
        if (!res.ok) {
          showToast(res.message)
          return
        }
        setSkin(id)
        showToast(`皮肤已切换为${SKINS.find((item) => item.id === id)?.name ?? id}`)
      } catch {
        showToast('皮肤切换失败，请稍后再试')
      }
    },
    [showToast]
  )

  useEffect(() => {
    if (!skinMenuOpen) return
    const onPointerDown = (event: MouseEvent): void => {
      if (skinPickerRef.current && !skinPickerRef.current.contains(event.target as Node)) {
        setSkinMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setSkinMenuOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [skinMenuOpen])

  useEffect(() => {
    let cancelled = false
    window.mealbox
      .getAppInfo()
      .then((data) => {
        if (!cancelled) {
          setInfo(data)
          setSkin(data.skin)
        }
      })
      .catch(() => {
        // 保留默认皮肤与兜底文案
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let disposed = false
    window.mealbox
      .isWindowMaximized()
      .then((value) => {
        if (!disposed) setMaximized(value)
      })
      .catch(() => {
        // 查询失败保留默认状态
      })
    const off = window.mealbox.onWindowMaximizedChange((value) => setMaximized(value))
    const offActivity = window.mealbox.onWindowActivityChange((value) => setWindowActive(value))
    const onBlur = (): void => setWindowActive(false)
    const onFocus = (): void => setWindowActive(true)
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    return () => {
      disposed = true
      off()
      offActivity()
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
    }
  }, [])

  const minimizeWindow = useCallback(() => {
    void window.mealbox.minimizeWindow()
  }, [])

  const toggleMaximizeWindow = useCallback(async () => {
    try {
      setMaximized(await window.mealbox.toggleMaximizeWindow())
    } catch {
      // 切换失败保留当前状态
    }
  }, [])

  const closeWindow = useCallback(() => {
    void window.mealbox.closeWindow()
  }, [])

  const skinName = SKINS.find((item) => item.id === skin)?.name ?? '暖阳厨房'

  return (
    <div className="app" data-skin={skin} data-window-active={windowActive}>
      <div className="window-bar" onDoubleClick={() => void toggleMaximizeWindow()}>
        <span className="window-title">{APP_NAME}（MealBox）</span>
        <div className="window-controls">
          <button
            type="button"
            className="window-control"
            aria-label="最小化"
            title="最小化"
            onClick={minimizeWindow}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M1 5h8" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </button>
          <button
            type="button"
            className="window-control"
            aria-label={maximized ? '还原' : '最大化'}
            title={maximized ? '还原' : '最大化'}
            onClick={() => void toggleMaximizeWindow()}
          >
            {maximized ? (
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M3 3V1h6v6H7" fill="none" stroke="currentColor" strokeWidth="1.2" />
                <rect
                  x="1"
                  y="3"
                  width="6"
                  height="6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.2"
                />
              </svg>
            ) : (
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <rect
                  x="1.5"
                  y="1.5"
                  width="7"
                  height="7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.2"
                />
              </svg>
            )}
          </button>
          <button
            type="button"
            className="window-control window-control-close"
            aria-label="关闭"
            title="关闭"
            onClick={closeWindow}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </button>
        </div>
      </div>
      <div className="app-body">
        <aside className="sidebar">
          <div className="brand">
            <span className="brand-logo">🍽️</span>
            <span className="brand-name">{APP_NAME}</span>
          </div>
          <nav className="nav">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nav-item${page === item.id ? ' active' : ''}`}
                onClick={() => setPage(item.id)}
              >
                <span className="nav-icon">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        <div className="main">
          <header className="topbar">
            <div className="topbar-title">
              <h1>{info?.name ?? APP_NAME}</h1>
              <p>{info?.slogan ?? APP_SLOGAN}</p>
            </div>
            <div className="topbar-actions">
              <button
                type="button"
                className={`alert-badge${alerts.total > 0 ? ' has-alerts' : ''}`}
                aria-label={
                  alerts.total > 0
                    ? `临期与补货提醒：${alerts.total} 项，点击查看库存`
                    : '暂无临期或补货提醒'
                }
                title={
                  alerts.total > 0
                    ? `已过期 ${alerts.expired.length} · 今天到期 ${alerts.today.length} · 临期 ${alerts.nearExpiry.length} · 低库存 ${alerts.lowStock.length}`
                    : '暂无临期或补货提醒'
                }
                onClick={() => setPage('inventory')}
              >
                <span aria-hidden="true">🔔</span>
                {alerts.total > 0 && <span className="alert-count">{alerts.total}</span>}
              </button>
              <div className="skin-picker" ref={skinPickerRef}>
                <button
                  type="button"
                  className="skin-badge skin-picker-toggle"
                  aria-haspopup="menu"
                  aria-expanded={skinMenuOpen}
                  title="切换皮肤"
                  onClick={() => setSkinMenuOpen((open) => !open)}
                >
                  皮肤：{skinName}
                  <span className="skin-caret" aria-hidden="true">
                    ▾
                  </span>
                </button>
                {skinMenuOpen && (
                  <div className="skin-menu" role="menu" aria-label="切换皮肤">
                    {SKINS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={item.id === skin}
                        className={item.id === skin ? 'active' : ''}
                        onClick={() => {
                          setSkinMenuOpen(false)
                          if (item.id !== skin) void switchSkin(item.id)
                        }}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="undo-button"
                aria-label="撤销最近一次"
                disabled={undoing || undoPreview === null}
                title={undoPreview !== null ? `撤销：${undoPreview.summary}` : '没有可撤销的操作'}
                onClick={() => void undoLast()}
              >
                <span>{undoing ? '撤销中…' : '撤销最近一次'}</span>
                {undoPreview !== null && <span className="undo-sub">{undoPreview.summary}</span>}
              </button>
            </div>
          </header>

        {toast !== null && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}

        <main className="content">
          {page === 'meal' && <MealPage showToast={showToast} onDataChanged={handleDataChanged} />}
          {page === 'fruit' && <FruitPage showToast={showToast} onDataChanged={handleDataChanged} />}
          {page === 'inventory' && (
            <InventoryPage
              showToast={showToast}
              onDataChanged={handleDataChanged}
              refreshToken={dataVersion}
            />
          )}
          {page === 'shopping' && (
            <ShoppingPage
              showToast={showToast}
              onDataChanged={handleDataChanged}
              refreshToken={dataVersion}
            />
          )}
          {page === 'logs' && <LogsPage refreshToken={dataVersion} />}
          {page === 'stats' && <StatsPage refreshToken={dataVersion} />}
          {page === 'settings' && (
            <SettingsPage
              showToast={showToast}
              onDataChanged={handleDataChanged}
              onSkinChanged={setSkin}
              skin={skin}
            />
          )}
        </main>
      </div>
      </div>
    </div>
  )
}

export default App
