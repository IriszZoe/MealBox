import { useCallback, useEffect, useRef, useState } from 'react'
import { APP_NAME, APP_SLOGAN, SKINS, type SkinId } from '@shared/constants'
import type { AppInfo } from '@shared/types'
import { MealPage } from './pages/MealPage'
import { FruitPage } from './pages/FruitPage'
import { InventoryPage } from './pages/InventoryPage'
import { ShoppingPage } from './pages/ShoppingPage'
import { LogsPage } from './pages/LogsPage'
import { SettingsPage } from './pages/SettingsPage'

type PageId = 'meal' | 'fruit' | 'inventory' | 'shopping' | 'logs' | 'settings'

const NAV_ITEMS: { id: PageId; label: string; icon: string }[] = [
  { id: 'meal', label: '正餐盲盒', icon: '🍱' },
  { id: 'fruit', label: '水果盲盒', icon: '🍎' },
  { id: 'inventory', label: '库存管理', icon: '🧺' },
  { id: 'shopping', label: '补货清单', icon: '🛒' },
  { id: 'logs', label: '操作记录', icon: '📜' },
  { id: 'settings', label: '设置', icon: '⚙️' }
]

function App(): React.JSX.Element {
  const [page, setPage] = useState<PageId>('meal')
  const [skin, setSkin] = useState<SkinId>('warm_sun')
  // 名称 / slogan 以 getAppInfo() 为唯一数据源；constants 仅作 IPC 失败时的兜底展示
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [undoing, setUndoing] = useState(false)
  const [canUndo, setCanUndo] = useState(false)
  const toastTimer = useRef<number | null>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])

  const refreshCanUndo = useCallback(async () => {
    try {
      setCanUndo(await window.mealbox.hasUndoable())
    } catch {
      // 查询失败保留当前状态
    }
  }, [])

  useEffect(() => {
    void refreshCanUndo()
  }, [refreshCanUndo])

  // 各页面消耗 / 损耗 / 重置后回调：刷新顶栏撤销可用状态
  const handleDataChanged = useCallback(() => {
    void refreshCanUndo()
  }, [refreshCanUndo])

  const undoLast = useCallback(async () => {
    if (undoing || !canUndo) return
    setUndoing(true)
    try {
      const res = await window.mealbox.undoLast()
      showToast(res.ok ? '已撤销最近一次操作，库存已恢复' : res.message)
    } catch {
      showToast('撤销失败，请稍后再试')
    } finally {
      setUndoing(false)
      void refreshCanUndo()
    }
  }, [canUndo, refreshCanUndo, showToast, undoing])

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

  const skinName = SKINS.find((item) => item.id === skin)?.name ?? '暖阳厨房'

  return (
    <div className="app" data-skin={skin}>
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
            <span className="skin-badge">DPR {window.devicePixelRatio}</span>
            <span className="skin-badge">皮肤：{skinName}</span>
            <button
              type="button"
              className="undo-button"
              disabled={undoing || !canUndo}
              title={canUndo ? '撤销最近一次消耗 / 损耗' : '没有可撤销的操作'}
              onClick={() => void undoLast()}
            >
              {undoing ? '撤销中…' : '撤销最近一次'}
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
          {page === 'inventory' && <InventoryPage showToast={showToast} onDataChanged={handleDataChanged} />}
          {page === 'shopping' && <ShoppingPage showToast={showToast} onDataChanged={handleDataChanged} />}
          {page === 'logs' && <LogsPage />}
          {page === 'settings' && (
            <SettingsPage
              showToast={showToast}
              onDataChanged={handleDataChanged}
              onSkinChanged={setSkin}
            />
          )}
        </main>
      </div>
    </div>
  )
}

export default App
