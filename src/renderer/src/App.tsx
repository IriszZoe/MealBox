import { useCallback, useEffect, useRef, useState } from 'react'
import { LANGS, SKINS, type Lang, type SkinId } from '@shared/constants'
import type { AlertsView, AppInfo, UndoPreview } from '@shared/types'
import { MealPage } from './pages/MealPage'
import { FruitPage } from './pages/FruitPage'
import { InventoryPage } from './pages/InventoryPage'
import { ShoppingPage } from './pages/ShoppingPage'
import { LogsPage } from './pages/LogsPage'
import { SettingsPage } from './pages/SettingsPage'
import { StatsPage } from './pages/StatsPage'
import {
  errorText,
  langLabel,
  localizeLogSummary,
  setCurrentLang,
  skinLabel,
  t,
  translate,
  type TranslationKey
} from '@shared/i18n'

type PageId = 'meal' | 'fruit' | 'inventory' | 'shopping' | 'logs' | 'stats' | 'settings'

const NAV_ITEMS: { id: PageId; labelKey: TranslationKey; icon: string }[] = [
  { id: 'meal', labelKey: 'nav.meal', icon: '🍱' },
  { id: 'fruit', labelKey: 'nav.fruit', icon: '🍎' },
  { id: 'inventory', labelKey: 'nav.inventory', icon: '🧺' },
  { id: 'shopping', labelKey: 'nav.shopping', icon: '🛒' },
  { id: 'logs', labelKey: 'nav.logs', icon: '📜' },
  { id: 'stats', labelKey: 'nav.stats', icon: '📊' },
  { id: 'settings', labelKey: 'nav.settings', icon: '⚙️' }
]

function App(): React.JSX.Element {
  const [page, setPage] = useState<PageId>('meal')
  const [skin, setSkin] = useState<SkinId>('warm_sun')
  const [lang, setLang] = useState<Lang>('zh')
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
  const [langMenuOpen, setLangMenuOpen] = useState(false)
  const [alertsOpen, setAlertsOpen] = useState(false)
  const toastTimer = useRef<number | null>(null)
  const skinPickerRef = useRef<HTMLDivElement | null>(null)
  const langPickerRef = useRef<HTMLDivElement | null>(null)
  const alertsRef = useRef<HTMLDivElement | null>(null)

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
      showToast(res.ok ? t('toast.undoOk') : errorText(res.code, res.message))
      if (res.ok) setDataVersion((value) => value + 1)
    } catch {
      showToast(t('toast.undoFail'))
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
          showToast(errorText(res.code, res.message))
          return
        }
        setSkin(id)
        showToast(t('toast.skinSwitched', { name: skinLabel(id) }))
      } catch {
        showToast(t('toast.skinFail'))
      }
    },
    [showToast]
  )

  const applyLang = useCallback((next: Lang) => {
    setLang(next)
    setCurrentLang(next)
  }, [])

  const switchLang = useCallback(
    async (next: Lang) => {
      try {
        const res = await window.mealbox.updateSettings({ lang: next })
        if (!res.ok) {
          showToast(errorText(res.code, res.message))
          return
        }
        applyLang(next)
        showToast(translate(next, 'toast.langSwitched'))
      } catch {
        showToast(translate(next, 'toast.langFail'))
      }
    },
    [applyLang, showToast]
  )

  useEffect(() => {
    if (!skinMenuOpen && !langMenuOpen && !alertsOpen) return
    const onPointerDown = (event: MouseEvent): void => {
      const target = event.target as Node
      if (skinPickerRef.current && !skinPickerRef.current.contains(target)) {
        setSkinMenuOpen(false)
      }
      if (langPickerRef.current && !langPickerRef.current.contains(target)) {
        setLangMenuOpen(false)
      }
      if (alertsRef.current && !alertsRef.current.contains(target)) {
        setAlertsOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setSkinMenuOpen(false)
        setLangMenuOpen(false)
        setAlertsOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [alertsOpen, langMenuOpen, skinMenuOpen])

  useEffect(() => {
    let cancelled = false
    window.mealbox
      .getAppInfo()
      .then((data) => {
        if (!cancelled) {
          setInfo(data)
          setSkin(data.skin)
          applyLang(data.lang)
        }
      })
      .catch(() => {
        // 保留默认皮肤与兜底文案
      })
    return () => {
      cancelled = true
    }
  }, [applyLang])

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

  const skinName = skinLabel(skin)
  const maximizeLabel = maximized ? t('window.restore') : t('window.maximize')

  return (
    <div className="app" data-skin={skin} data-window-active={windowActive}>
      <div className="window-bar" onDoubleClick={() => void toggleMaximizeWindow()}>
        <span className="window-title">{t('app.windowTitle')}</span>
        <div className="window-controls">
          <button
            type="button"
            className="window-control"
            aria-label={t('window.minimize')}
            title={t('window.minimize')}
            onClick={minimizeWindow}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M1 5h8" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </button>
          <button
            type="button"
            className="window-control"
            aria-label={maximizeLabel}
            title={maximizeLabel}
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
            aria-label={t('window.close')}
            title={t('window.close')}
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
            <span className="brand-name">{t('app.name')}</span>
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
                <span>{t(item.labelKey)}</span>
              </button>
            ))}
          </nav>
        </aside>

        <div className="main">
          <header className="topbar">
            <div className="topbar-title">
              <h1>{lang === 'zh' ? (info?.name ?? t('app.name')) : t('app.name')}</h1>
              <p>{lang === 'zh' ? (info?.slogan ?? t('app.slogan')) : t('app.slogan')}</p>
            </div>
            <div className="topbar-actions">
              <div className="alert-picker" ref={alertsRef}>
                <button
                  type="button"
                  className={`alert-badge${alerts.total > 0 ? ' has-alerts' : ''}`}
                  aria-haspopup="dialog"
                  aria-expanded={alertsOpen}
                  aria-label={
                    alerts.total > 0
                      ? t('topbar.alertsAria', { total: alerts.total })
                      : t('topbar.alertsNone')
                  }
                  title={
                    alerts.total > 0
                      ? t('topbar.alertsTitle', {
                          expired: alerts.expired.length,
                          today: alerts.today.length,
                          near: alerts.nearExpiry.length,
                          low: alerts.lowStock.length
                        })
                      : t('topbar.alertsNone')
                  }
                  onClick={() => setAlertsOpen((open) => !open)}
                >
                  <span aria-hidden="true">🔔</span>
                  {alerts.total > 0 && <span className="alert-count">{alerts.total}</span>}
                </button>
                {alertsOpen && (
                  <div
                    className="alert-panel"
                    role="dialog"
                    aria-label={t('topbar.alertsPanelTitle')}
                  >
                    <h4>{t('topbar.alertsPanelTitle')}</h4>
                    {alerts.total === 0 ? (
                      <p className="placeholder">{t('topbar.alertsNone')}</p>
                    ) : (
                      <div className="alert-groups">
                        {(
                          [
                            [t('inv.expiredChip', { count: alerts.expired.length }), alerts.expired, 'expired-tag'],
                            [t('inv.todayChip', { count: alerts.today.length }), alerts.today, 'today-tag'],
                            [t('inv.nearChip', { count: alerts.nearExpiry.length }), alerts.nearExpiry, 'near-tag'],
                            [t('inv.lowChip', { count: alerts.lowStock.length }), alerts.lowStock, 'near-tag']
                          ] as const
                        ).map(([label, names, className]) =>
                          names.length > 0 ? (
                            <div key={label} className="alert-group">
                              <span className={className}>{label}</span>
                              <p>{names.join(t('common.sep'))}</p>
                            </div>
                          ) : null
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      className="alert-panel-action"
                      onClick={() => {
                        setAlertsOpen(false)
                        setPage('inventory')
                      }}
                    >
                      {t('topbar.viewInventory')}
                    </button>
                  </div>
                )}
              </div>
              <div className="skin-picker" ref={skinPickerRef}>
                <button
                  type="button"
                  className="skin-badge skin-picker-toggle"
                  aria-haspopup="menu"
                  aria-expanded={skinMenuOpen}
                  title={t('topbar.switchSkin')}
                  onClick={() => setSkinMenuOpen((open) => !open)}
                >
                  {t('topbar.skin', { name: skinName })}
                  <span className="skin-caret" aria-hidden="true">
                    ▾
                  </span>
                </button>
                {skinMenuOpen && (
                  <div className="skin-menu" role="menu" aria-label={t('topbar.switchSkin')}>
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
                        {skinLabel(item.id)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="skin-picker" ref={langPickerRef}>
                <button
                  type="button"
                  className="skin-badge lang-picker-toggle"
                  aria-haspopup="menu"
                  aria-expanded={langMenuOpen}
                  title={t('lang.switch')}
                  onClick={() => setLangMenuOpen((open) => !open)}
                >
                  {t('lang.label', { name: langLabel(lang) })}
                  <span className="skin-caret" aria-hidden="true">
                    ▾
                  </span>
                </button>
                {langMenuOpen && (
                  <div className="skin-menu" role="menu" aria-label={t('lang.switch')}>
                    {LANGS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        role="menuitemradio"
                        aria-checked={item === lang}
                        className={item === lang ? 'active' : ''}
                        onClick={() => {
                          setLangMenuOpen(false)
                          if (item !== lang) void switchLang(item)
                        }}
                      >
                        {langLabel(item)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="undo-button"
                aria-label={t('topbar.undo')}
                disabled={undoing || undoPreview === null}
                title={
                  undoPreview !== null
                    ? t('topbar.undoTitle', { summary: localizeLogSummary(undoPreview.summary) })
                    : t('topbar.noUndo')
                }
                onClick={() => void undoLast()}
              >
                <span>{undoing ? t('topbar.undoing') : t('topbar.undo')}</span>
                {undoPreview !== null && (
                  <span className="undo-sub">{localizeLogSummary(undoPreview.summary)}</span>
                )}
              </button>
            </div>
          </header>

        {toast !== null && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}

        <main className="content">
          {page === 'meal' && (
            <MealPage
              showToast={showToast}
              onDataChanged={handleDataChanged}
              refreshToken={dataVersion}
            />
          )}
          {page === 'fruit' && (
            <FruitPage
              showToast={showToast}
              onDataChanged={handleDataChanged}
              refreshToken={dataVersion}
            />
          )}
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
              onLangChanged={applyLang}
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
