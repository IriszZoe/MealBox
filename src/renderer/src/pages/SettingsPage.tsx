import { useCallback, useEffect, useState } from 'react'
import { SKINS, type SkinId } from '@shared/constants'
import type { AppInfo } from '@shared/types'

export function SettingsPage({
  showToast,
  onDataChanged,
  onSkinChanged,
  skin
}: {
  showToast: (message: string) => void
  onDataChanged: () => void
  onSkinChanged: (skin: SkinId) => void
  skin: SkinId
}): React.JSX.Element {
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [fixedSeed, setFixedSeed] = useState('')
  const [savingSeed, setSavingSeed] = useState(false)
  const [resetting, setResetting] = useState(false)

  useEffect(() => {
    void (async () => {
      try {
        const [appInfo, settings] = await Promise.all([
          window.mealbox.getAppInfo(),
          window.mealbox.getSettings()
        ])
        setInfo(appInfo)
        onSkinChanged(settings.skin)
        setFixedSeed(settings.fixedSeed)
      } catch {
        showToast('设置加载失败，请稍后再试')
      }
    })()
  }, [onSkinChanged, showToast])

  const selectSkin = useCallback(
    async (id: SkinId) => {
      try {
        const res = await window.mealbox.updateSettings({ skin: id })
        if (!res.ok) {
          showToast(res.message)
          return
        }
        onSkinChanged(id)
        showToast(`皮肤已切换为${SKINS.find((item) => item.id === id)?.name ?? id}`)
      } catch {
        showToast('皮肤切换失败，请稍后再试')
      }
    },
    [onSkinChanged, showToast]
  )

  const saveSeed = useCallback(async () => {
    setSavingSeed(true)
    try {
      const res = await window.mealbox.updateSettings({ fixedSeed })
      if (!res.ok) {
        showToast(res.message)
        return
      }
      showToast(fixedSeed.trim() === '' ? '已清除固定种子，每次抽取随机' : '已保存固定种子，同输入同结果')
    } catch {
      showToast('保存失败，请稍后再试')
    } finally {
      setSavingSeed(false)
    }
  }, [fixedSeed, showToast])

  const copyLastSeed = useCallback(async () => {
    if (!info?.lastSeed) return
    try {
      await window.mealbox.copyText(info.lastSeed)
      showToast('已复制上次抽取的 seed')
    } catch {
      showToast('复制失败，请稍后再试')
    }
  }, [info, showToast])

  const resetDemo = useCallback(async () => {
    if (!window.confirm('确定要清空当前数据并重新导入演示数据吗？此操作不可撤销。')) return
    setResetting(true)
    try {
      const res = await window.mealbox.resetDemoData()
      if (!res.ok) {
        showToast(res.message)
        return
      }
      showToast('已重新导入演示数据')
      onSkinChanged('warm_sun')
      onDataChanged()
      setFixedSeed('')
    } catch {
      showToast('重置失败，请稍后再试')
    } finally {
      setResetting(false)
    }
  }, [onDataChanged, onSkinChanged, showToast])

  return (
    <div className="settings-page">
      <section className="page-card">
        <h3>餐桌皮肤</h3>
        <div className="scene-row">
          {SKINS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`scene-chip${skin === item.id ? ' active' : ''}`}
              onClick={() => void selectSkin(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      </section>

      <section className="page-card">
        <h3>固定随机种子</h3>
        <p className="placeholder">留空则每次抽取随机并记录 seed；填后同输入同结果，方便演示复现。</p>
        <div className="scene-row">
          <input
            type="text"
            className="seed-input"
            placeholder="例如 demo-1"
            value={fixedSeed}
            onChange={(event) => setFixedSeed(event.target.value)}
          />
          <button type="button" className="primary-button" disabled={savingSeed} onClick={() => void saveSeed()}>
            {savingSeed ? '保存中…' : '保存'}
          </button>
        </div>
        {info?.lastSeed && (
          <div className="scene-row last-seed-row">
            <span className="placeholder">
              上次抽取 seed：<code>{info.lastSeed}</code>
            </span>
            <button type="button" onClick={() => setFixedSeed(info.lastSeed ?? '')}>
              填入
            </button>
            <button type="button" onClick={() => void copyLastSeed()}>
              复制
            </button>
          </div>
        )}
      </section>

      <section className="page-card">
        <h3>演示数据</h3>
        <p className="placeholder">清空当前数据并重新导入演示数据（操作记录不可恢复）。</p>
        <button type="button" disabled={resetting} onClick={() => void resetDemo()}>
          {resetting ? '重置中…' : '重新导入演示数据'}
        </button>
      </section>

      <section className="page-card">
        <h3>关于</h3>
        <p className="placeholder">
          版本：{info?.version ?? '—'}；数据库：{info?.dbPath ?? '—'}
        </p>
        <p className="placeholder">检查命令：npm run lint / npm run typecheck / npm test / npm run test:e2e</p>
      </section>
    </div>
  )
}
