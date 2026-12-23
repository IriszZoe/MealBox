import type { ComboRepository } from '@application/repositories'
import type { ComboType } from '@shared/constants'
import type { DomainCombo } from '@domain/types'
import type { MealBoxDb, SqlStatement } from './db'

interface ComboRow {
  id: number
  name: string
  type: ComboType
  scene_tags: string | null
  steps_text: string | null
}

interface ComboItemRow {
  item_id: number
  required_qty: number
}

function parseSceneTags(raw: string | null): string[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed) && parsed.every((tag) => typeof tag === 'string')) {
      return parsed
    }
  } catch {
    // 非法 JSON 按空处理
  }
  return []
}

// SQLite 字符串不会把字面量 "\n" 解析成换行，兼容旧库与外部导入数据时统一转换
function normalizeStepsText(raw: string | null): string | null {
  if (raw === null) return null
  return raw.replace(/\\n/g, '\n')
}

function toDomainCombo(row: ComboRow, items: ComboItemRow[]): DomainCombo {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    sceneTags: parseSceneTags(row.scene_tags),
    stepsText: normalizeStepsText(row.steps_text),
    items: items.map((item) => ({ itemId: item.item_id, requiredQty: item.required_qty }))
  }
}

export class ComboSqliteRepository implements ComboRepository {
  private readonly selectByType: SqlStatement
  private readonly selectOne: SqlStatement
  private readonly selectItems: SqlStatement

  constructor(db: MealBoxDb) {
    this.selectByType = db.prepare('SELECT id, name, type, scene_tags, steps_text FROM combos WHERE type = ? ORDER BY id')
    this.selectOne = db.prepare('SELECT id, name, type, scene_tags, steps_text FROM combos WHERE id = ?')
    this.selectItems = db.prepare(
      'SELECT item_id, required_qty FROM combo_items WHERE combo_id = ? ORDER BY item_id'
    )
  }

  listByType(type: ComboType): DomainCombo[] {
    const rows = this.selectByType.all(type) as ComboRow[]
    return rows.map((row) => toDomainCombo(row, this.selectItems.all(row.id) as ComboItemRow[]))
  }

  getWithItems(comboId: number): DomainCombo | null {
    const row = this.selectOne.get(comboId) as ComboRow | undefined
    if (!row) return null
    return toDomainCombo(row, this.selectItems.all(comboId) as ComboItemRow[])
  }
}
