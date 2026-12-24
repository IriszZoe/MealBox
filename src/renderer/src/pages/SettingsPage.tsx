import { useCallback, useEffect, useState } from 'react'
import { SKINS, type Lang, type SkinId } from '@shared/constants'
import type { AppInfo } from '@shared/types'
import { errorText, skinLabel, t } from '@shared/i18n'

export function SettingsPage({
  showToast,
  onDataChanged,
  onSkinChanged,
  onLangChanged,
  skin
}: {
  showToast: (message: string) => void
  onDataChanged: () => void
  onSkinChanged: (skin: SkinId) => void
  onLangChanged: (lang: Lang) => void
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
        showToast(t('settings.loadFail'))
      }
    })()
  }, [onSkinChanged, showToast])

  const selectSkin = useCallback(
    async (id: SkinId) => {
      try {
        const res = await window.mealbox.updateSettings({ skin: id })
        if (!res.ok) {
          showToast(errorText(res.code, res.message))
          return
        }
        onSkinChanged(id)
        showToast(t('settings.skinSwitched', { name: skinLabel(id) }))
      } catch {
        showToast(t('settings.skinFail'))
      }
    },
    [onSkinChanged, showToast]
  )

  const saveSeed = useCallback(async () => {
    setSavingSeed(true)
    try {
      const res = await window.mealbox.updateSettings({ fixedSeed })
      if (!res.ok) {
        showToast(errorText(res.code, res.message))
        return
      }
      showToast(fixedSeed.trim() === '' ? t('settings.seedCleared') : t('settings.seedSaved'))
    } catch {
      showToast(t('settings.saveFail'))
    } finally {
      setSavingSeed(false)
    }
  }, [fixedSeed, showToast])

  const copyLastSeed = useCallback(async () => {
    if (!info?.lastSeed) return
    try {
      await window.mealbox.copyText(info.lastSeed)
      showToast(t('settings.copyOk'))
    } catch {
      showToast(t('settings.copyFail'))
    }
  }, [info, showToast])

  const resetDemo = useCallback(async () => {
    if (!window.confirm(t('settings.demoConfirm'))) return
    setResetting(true)
    try {
      const res = await window.mealbox.resetDemoData()
      if (!res.ok) {
        showToast(errorText(res.code, res.message))
        return
      }
      showToast(t('settings.demoDone'))
      onSkinChanged('warm_sun')
      onLangChanged('zh')
      onDataChanged()
      setFixedSeed('')
    } catch {
      showToast(t('settings.resetFail'))
    } finally {
      setResetting(false)
    }
  }, [onDataChanged, onLangChanged, onSkinChanged, showToast])

  return (
    <div className="settings-page">
      <section className="page-card">
        <h3>{t('settings.skinTitle')}</h3>
        <div className="scene-row">
          {SKINS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`scene-chip${skin === item.id ? ' active' : ''}`}
              onClick={() => void selectSkin(item.id)}
            >
              {skinLabel(item.id)}
            </button>
          ))}
        </div>
      </section>

      <details className="page-card settings-advanced">
        <summary>{t('settings.advancedTitle')}</summary>
        <div className="settings-advanced-body">
          <section className="settings-subsection">
            <h3>{t('settings.seedTitle')}</h3>
            <p className="placeholder">{t('settings.seedHelp')}</p>
            <div className="scene-row">
              <input
                type="text"
                className="seed-input"
                placeholder={t('settings.seedPlaceholder')}
                value={fixedSeed}
                onChange={(event) => setFixedSeed(event.target.value)}
              />
              <button type="button" className="primary-button" disabled={savingSeed} onClick={() => void saveSeed()}>
                {savingSeed ? t('settings.saving') : t('settings.save')}
              </button>
            </div>
            {info?.lastSeed && (
              <div className="scene-row last-seed-row">
                <span className="placeholder">
                  {t('settings.lastSeed')}
                  <code>{info.lastSeed}</code>
                </span>
                <button type="button" onClick={() => setFixedSeed(info.lastSeed ?? '')}>
                  {t('settings.fill')}
                </button>
                <button type="button" onClick={() => void copyLastSeed()}>
                  {t('settings.copy')}
                </button>
              </div>
            )}
          </section>

          <section className="settings-subsection">
            <h3>{t('settings.demoTitle')}</h3>
            <p className="placeholder">{t('settings.demoHelp')}</p>
            <button type="button" disabled={resetting} onClick={() => void resetDemo()}>
              {resetting ? t('settings.resetting') : t('settings.demoReset')}
            </button>
          </section>
        </div>
      </details>

      <section className="page-card">
        <h3>{t('settings.aboutTitle')}</h3>
        <p className="placeholder">
          {t('settings.aboutLine', {
            version: info?.version ?? '—',
            dbPath: info?.dbPath ?? '—'
          })}
        </p>
        <p className="placeholder">{t('settings.checkLine')}</p>
      </section>
    </div>
  )
}
