import type { ItemRepository } from '@application/repositories'
import type { DomainItemInfo } from '@domain/types'
import type { MealBoxDb, SqlStatement } from './db'

interface ItemRow {
  id: number
  name: string
  category: DomainItemInfo['category']
  calories_per_unit: number | null
  icon: string | null
  unit: string | null
}

export class ItemSqliteRepository implements ItemRepository {
  private readonly selectAll: SqlStatement

  constructor(db: MealBoxDb) {
    this.selectAll = db.prepare(
      'SELECT id, name, category, calories_per_unit, icon, unit FROM items ORDER BY id'
    )
  }

  listItems(): DomainItemInfo[] {
    return (this.selectAll.all() as ItemRow[]).map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      caloriesPerUnit: row.calories_per_unit,
      icon: row.icon,
      unit: row.unit
    }))
  }
}
