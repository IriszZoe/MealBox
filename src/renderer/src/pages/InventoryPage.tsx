import { useCallback, useEffect, useRef, useState } from 'react'
import { ITEM_CATEGORIES, SCENES } from '@shared/constants'
import type { InventoryRowView, UpsertItemInput } from '@shared/types'
import { WasteDialog } from '../components/WasteDialog'
import { categoryLabel, errorText, getCurrentLang, sceneLabel, t } from '@shared/i18n'
import { formatQty } from '@shared/format'

type ExpiryLabel = { text: string; className: string } | null

type AlertFilter = 'all' | 'expired' | 'today' | 'near' | 'lowStock'
type SortMode = 'expiry' | 'name' | 'quantity'

function matchesAlertFilter(row: InventoryRowView, filter: AlertFilter): boolean {
  switch (filter) {
    case 'expired':
      return row.expiryStatus === 'expired'
    case 'today':
      return row.expiryStatus === 'today'
    case 'near':
      return row.expiryStatus === 'near'
    case 'lowStock':
      return row.lowStock
    default:
      return true
  }
}

function expiryRank(row: InventoryRowView): number {
  if (row.quantity <= 0) return 4
  if (row.expiryStatus === 'expired') return 0
  if (row.expiryStatus === 'today') return 1
  if (row.expiryStatus === 'near') return 2
  return 3
}

function compareRows(a: InventoryRowView, b: InventoryRowView, sortMode: SortMode): number {
  if (sortMode === 'name') {
    const locale = getCurrentLang() === 'en' ? 'en' : 'zh'
    return a.name.localeCompare(b.name, locale) || a.id - b.id
  }
  if (sortMode === 'quantity') return a.quantity - b.quantity || a.id - b.id
  return expiryRank(a) - expiryRank(b) || a.id - b.id
}

function expiryLabel(row: InventoryRowView): ExpiryLabel {
  if (row.expiryStatus === 'expired') return { text: t('inv.statusExpired'), className: 'expired-tag' }
  if (row.expiryStatus === 'today') return { text: t('inv.statusToday'), className: 'today-tag' }
  if (row.expiryStatus === 'near') return { text: t('inv.statusNear'), className: 'near-tag' }
  return null
}

export function InventoryPage({
  showToast,
  onDataChanged,
  refreshToken = 0
}: {
  showToast: (message: string) => void
  onDataChanged: () => void
  refreshToken?: number
}): React.JSX.Element {
  const [category, setCategory] = useState<(typeof ITEM_CATEGORIES)[number]>('ingredient')
  const [rows, setRows] = useState<InventoryRowView[]>([])
  const [loading, setLoading] = useState(true)
  const [wasteItem, setWasteItem] = useState<InventoryRowView | null>(null)
  const [editing, setEditing] = useState<InventoryRowView | 'new' | null>(null)
  const [alertFilter, setAlertFilter] = useState<AlertFilter>('all')
  const [search, setSearch] = useState('')
  const [sortMode, setSortMode] = useState<SortMode>('expiry')
  const [wastingExpired, setWastingExpired] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const mountedRef = useRef(true)

  const reload = useCallback(async () => {
    try {
      const data = await window.mealbox.getInventory()
      if (mountedRef.current) {
        setRows(data)
        setLoadError(null)
      }
    } catch {
      if (mountedRef.current) setLoadError(t('inv.loadFail'))
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    void reload()
    return () => {
      mountedRef.current = false
    }
  }, [reload, refreshToken])

  const toggleFavorite = useCallback(
    async (row: InventoryRowView) => {
      try {
        const res = await window.mealbox.toggleFavorite(row.id)
        if (!res.ok) {
          showToast(errorText(res.code, res.message))
          return
        }
        showToast(
          res.data.favorite
            ? t('inv.favOnToast', { name: row.name })
            : t('inv.favOffToast', { name: row.name })
        )
        onDataChanged()
        await reload()
      } catch {
        showToast(t('inv.actionFail'))
      }
    },
    [onDataChanged, reload, showToast]
  )

  const categoryRows = rows.filter((row) => row.category === category)
  const expiredCount = categoryRows.filter((row) => row.expiryStatus === 'expired').length
  const todayCount = categoryRows.filter((row) => row.expiryStatus === 'today').length
  const nearCount = categoryRows.filter((row) => row.expiryStatus === 'near').length
  const lowStockCount = categoryRows.filter((row) => row.lowStock).length
  const actionableExpired = rows.filter(
    (row) => row.expiryStatus === 'expired' && row.quantity > 0
  ).length

  const wasteAllExpired = useCallback(async () => {
    if (wastingExpired) return
    if (!window.confirm(t('inv.wasteConfirm', { count: actionableExpired }))) return
    setWastingExpired(true)
    try {
      const res = await window.mealbox.wasteExpired()
      if (!res.ok) {
        showToast(errorText(res.code, res.message))
        return
      }
      showToast(
        res.data.count > 0
          ? t('inv.wasteExpiredToast', { count: res.data.count })
          : t('inv.noExpired')
      )
      if (res.data.count > 0) {
        onDataChanged()
        await reload()
      }
    } catch {
      showToast(t('inv.wasteExpiredFail'))
    } finally {
      setWastingExpired(false)
    }
  }, [actionableExpired, onDataChanged, reload, showToast, wastingExpired])

  const keyword = search.trim().toLowerCase()
  const visible = categoryRows
    .filter((row) => matchesAlertFilter(row, alertFilter))
    .filter((row) => {
      if (keyword === '') return true
      return (
        row.name.toLowerCase().includes(keyword) ||
        row.sceneTags.some((tag) => tag.toLowerCase().includes(keyword))
      )
    })
    .sort((a, b) => compareRows(a, b, sortMode))

  return (
    <div className="inventory-page">
      <div className="scene-row">
        {ITEM_CATEGORIES.map((item) => (
          <button
            key={item}
            type="button"
            className={`scene-chip${category === item ? ' active' : ''}`}
            onClick={() => setCategory(item)}
          >
            {categoryLabel(item)}
          </button>
        ))}
        <button type="button" className="primary-button" onClick={() => setEditing('new')}>
          {t('inv.add')}
        </button>
      </div>

      <div className="alert-chips" role="group" aria-label={t('inv.filterGroup')}>
        {(
          [
            ['expired', t('inv.expiredChip', { count: expiredCount })],
            ['today', t('inv.todayChip', { count: todayCount })],
            ['near', t('inv.nearChip', { count: nearCount })],
            ['lowStock', t('inv.lowChip', { count: lowStockCount })]
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`scene-chip alert-chip${alertFilter === key ? ' active' : ''}`}
            onClick={() => setAlertFilter((current) => (current === key ? 'all' : key))}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="inventory-tools">
        <input
          type="search"
          className="seed-input inventory-search"
          placeholder={t('inv.searchPlaceholder')}
          aria-label={t('inv.searchAria')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          className="inventory-sort"
          aria-label={t('inv.sortAria')}
          value={sortMode}
          onChange={(event) => setSortMode(event.target.value as SortMode)}
        >
          <option value="expiry">{t('inv.sortExpiry')}</option>
          <option value="name">{t('inv.sortName')}</option>
          <option value="quantity">{t('inv.sortQuantity')}</option>
        </select>
        {actionableExpired > 0 && (
          <button
            type="button"
            className="danger-button"
            disabled={wastingExpired}
            onClick={() => void wasteAllExpired()}
          >
            {wastingExpired
              ? t('inv.processing')
              : t('inv.wasteExpired', { count: actionableExpired })}
          </button>
        )}
      </div>

      {loading ? (
        <p className="placeholder">{t('inv.loading')}</p>
      ) : loadError !== null ? (
        <div className="hint-bar error">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              void reload()
            }}
          >
            {t('common.retry')}
          </button>
        </div>
      ) : visible.length === 0 ? (
        <p className="placeholder">
          {categoryRows.length > 0 ? t('inv.emptyFiltered') : t('inv.emptyCategory')}
        </p>
      ) : (
        <table className="inventory-table">
          <thead>
            <tr>
              <th>{t('inv.colName')}</th>
              <th>{t('inv.colQty')}</th>
              <th>{t('inv.colExpiry')}</th>
              <th>{t('inv.colMin')}</th>
              <th>{t('inv.colStatus')}</th>
              <th>{t('inv.colFavorite')}</th>
              <th>{t('inv.colActions')}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const label = expiryLabel(row)
              return (
                <tr key={row.id} className={row.expiryStatus === 'expired' ? 'row-expired' : ''}>
                  <td>
                    {row.icon ?? ''} {row.name}
                  </td>
                  <td>
                    {formatQty(row.quantity)} {row.unit ?? ''}
                  </td>
                  <td>{row.expireDate ?? '—'}</td>
                  <td>{formatQty(row.minQuantity)}</td>
                  <td>
                    <span className="status-tags">
                      {label !== null && <span className={label.className}>{label.text}</span>}
                      {row.lowStock && <span className="near-tag">{t('inv.statusLow')}</span>}
                      {!label && !row.lowStock && (
                        <span className="reason-chip">{t('inv.statusNormal')}</span>
                      )}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`star${row.favorite ? ' active' : ''}`}
                      title={row.favorite ? t('inv.favRemove') : t('inv.favAdd')}
                      onClick={() => void toggleFavorite(row)}
                    >
                      {row.favorite ? '★' : '☆'}
                    </button>
                  </td>
                  <td className="row-actions">
                    <button type="button" onClick={() => setEditing(row)}>
                      {t('inv.edit')}
                    </button>
                    <button type="button" onClick={() => setWasteItem(row)}>
                      {t('inv.waste')}
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      {wasteItem !== null && (
        <WasteDialog
          item={wasteItem}
          onClose={() => setWasteItem(null)}
          onDone={() => {
            setWasteItem(null)
            void reload()
          }}
          showToast={showToast}
          onDataChanged={onDataChanged}
        />
      )}

      {editing !== null && (
        <ItemForm
          initial={editing === 'new' ? null : editing}
          defaultCategory={category}
          onClose={() => setEditing(null)}
          showToast={showToast}
          onSaved={() => {
            setEditing(null)
            onDataChanged()
            void reload()
          }}
        />
      )}
    </div>
  )
}

function ItemForm({
  initial,
  defaultCategory,
  onClose,
  onSaved,
  showToast
}: {
  initial: InventoryRowView | null
  defaultCategory: (typeof ITEM_CATEGORIES)[number]
  onClose: () => void
  onSaved: () => void
  showToast: (message: string) => void
}): React.JSX.Element {
  const [form, setForm] = useState<UpsertItemInput>(
    initial === null
      ? {
          name: '',
          category: defaultCategory,
          unit: null,
          icon: null,
          caloriesPerUnit: null,
          sceneTags: [],
          quantity: 1,
          expireDate: null,
          minQuantity: 0
        }
      : {
          id: initial.id,
          name: initial.name,
          category: initial.category,
          unit: initial.unit,
          icon: initial.icon,
          caloriesPerUnit: initial.caloriesPerUnit,
          sceneTags: initial.sceneTags,
          quantity: initial.quantity,
          expireDate: initial.expireDate,
          minQuantity: initial.minQuantity
        }
  )
  const [saving, setSaving] = useState(false)

  const save = async (): Promise<void> => {
    setSaving(true)
    try {
      const res = await window.mealbox.upsertItem(form)
      if (!res.ok) {
        showToast(errorText(res.code, res.message))
        return
      }
      showToast(initial === null ? t('inv.savedAdd') : t('inv.savedEdit'))
      onSaved()
    } catch {
      showToast(t('inv.saveFail'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-mask" role="dialog" aria-label={t('inv.formAria')}>
      <div className="modal">
        <h3>
          {initial === null
            ? t('inv.formAddTitle')
            : t('inv.formEditTitle', { name: initial.name })}
        </h3>
        <label className="form-row">
          <span>{t('inv.fieldName')}</span>
          <input
            type="text"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
        </label>
        <label className="form-row">
          <span>{t('inv.fieldCategory')}</span>
          <select
            value={form.category}
            onChange={(event) => setForm({ ...form, category: event.target.value as UpsertItemInput['category'] })}
          >
            {ITEM_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {categoryLabel(item)}
              </option>
            ))}
          </select>
        </label>
        <div className="form-row">
          <span>{t('inv.fieldScenes')}</span>
          <div className="scene-row form-scene-tags">
            {SCENES.filter((scene) => scene !== '随便').map((scene) => (
              <button
                key={scene}
                type="button"
                className={`scene-chip${form.sceneTags.includes(scene) ? ' active' : ''}`}
                onClick={() =>
                  setForm({
                    ...form,
                    sceneTags: form.sceneTags.includes(scene)
                      ? form.sceneTags.filter((tag) => tag !== scene)
                      : [...form.sceneTags, scene]
                  })
                }
              >
                {sceneLabel(scene)}
              </button>
            ))}
          </div>
        </div>
        <label className="form-row">
          <span>{t('inv.fieldIcon')}</span>
          <input
            type="text"
            placeholder={t('inv.placeholderIcon')}
            value={form.icon ?? ''}
            onChange={(event) => setForm({ ...form, icon: event.target.value === '' ? null : event.target.value })}
          />
        </label>
        <label className="form-row">
          <span>{t('inv.fieldUnit')}</span>
          <input
            type="text"
            placeholder={t('inv.placeholderUnit')}
            value={form.unit ?? ''}
            onChange={(event) => setForm({ ...form, unit: event.target.value === '' ? null : event.target.value })}
          />
        </label>
        <label className="form-row">
          <span>{t('inv.fieldCalories')}</span>
          <input
            type="number"
            min="0"
            value={form.caloriesPerUnit ?? ''}
            onChange={(event) =>
              setForm({
                ...form,
                caloriesPerUnit: event.target.value === '' ? null : Number(event.target.value)
              })
            }
          />
        </label>
        <label className="form-row">
          <span>{t('inv.fieldQty')}</span>
          <input
            type="number"
            min="0"
            value={form.quantity}
            onChange={(event) => setForm({ ...form, quantity: Number(event.target.value) })}
          />
        </label>
        <label className="form-row">
          <span>{t('inv.fieldExpiry')}</span>
          <input
            type="date"
            value={form.expireDate ?? ''}
            onChange={(event) =>
              setForm({ ...form, expireDate: event.target.value === '' ? null : event.target.value })
            }
          />
        </label>
        <label className="form-row">
          <span>{t('inv.fieldMin')}</span>
          <input
            type="number"
            min="0"
            value={form.minQuantity}
            onChange={(event) => setForm({ ...form, minQuantity: Number(event.target.value) })}
          />
        </label>
        <div className="egg-actions">
          <button type="button" className="primary-button" disabled={saving} onClick={() => void save()}>
            {saving ? t('inv.saving') : t('inv.save')}
          </button>
          <button type="button" onClick={onClose}>
            {t('inv.cancel')}
          </button>
        </div>
      </div>
    </div>
  )
}
