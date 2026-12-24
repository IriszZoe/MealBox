import type { Clock, InventoryRepository } from '@application/repositories'
import type { InventoryItem } from '@shared/types'
import type { DomainStockLine } from '@domain/types'
import { AppError, ErrorCodes } from '@shared/errors'
import type { MealBoxDb, SqlStatement } from './db'

interface StockRow {
  item_id: number
  quantity: number
  expire_date: string | null
  min_quantity: number
}

interface InventoryRow extends StockRow {
  name: string
  category: InventoryItem['category']
  unit: string | null
  icon: string | null
  calories_per_unit: number | null
  scene_tags: string | null
  created_at: string
  updated_at: string
  favorite: number
}

function toStockLine(row: StockRow): DomainStockLine {
  return {
    itemId: row.item_id,
    quantity: row.quantity,
    expireDate: row.expire_date,
    minQuantity: row.min_quantity
  }
}

export class InventorySqliteRepository implements InventoryRepository {
  private readonly selectAll: SqlStatement
  private readonly selectOne: SqlStatement
  private readonly updateQuantity: SqlStatement
  private readonly selectJoined: SqlStatement
  private readonly insertItem: SqlStatement
  private readonly updateItem: SqlStatement
  private readonly insertStock: SqlStatement
  private readonly updateStock: SqlStatement

  constructor(
    db: MealBoxDb,
    private readonly clock: Clock
  ) {
    this.selectAll = db.prepare(
      'SELECT item_id, quantity, expire_date, min_quantity FROM inventory ORDER BY item_id'
    )
    this.selectOne = db.prepare(
      'SELECT item_id, quantity, expire_date, min_quantity FROM inventory WHERE item_id = ?'
    )
    this.updateQuantity = db.prepare(
      'UPDATE inventory SET quantity = ?, updated_at = ? WHERE item_id = ?'
    )
    this.selectJoined = db.prepare(
      `SELECT items.id AS item_id, items.name, items.category, items.unit, items.icon,
              items.calories_per_unit, items.scene_tags, items.created_at,
              inventory.quantity, inventory.expire_date, inventory.min_quantity, inventory.updated_at,
              EXISTS(SELECT 1 FROM favorite_items f WHERE f.item_id = items.id) AS favorite
       FROM items JOIN inventory ON inventory.item_id = items.id
       ORDER BY items.id`
    )
    this.insertItem = db.prepare(
      `INSERT INTO items (name, category, unit, icon, calories_per_unit, scene_tags, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    this.updateItem = db.prepare(
      `UPDATE items SET name = ?, category = ?, unit = ?, icon = ?, calories_per_unit = ?, scene_tags = ?
       WHERE id = ?`
    )
    this.insertStock = db.prepare(
      'INSERT INTO inventory (item_id, quantity, expire_date, min_quantity, updated_at) VALUES (?, ?, ?, ?, ?)'
    )
    this.updateStock = db.prepare(
      'UPDATE inventory SET quantity = ?, expire_date = ?, min_quantity = ?, updated_at = ? WHERE item_id = ?'
    )
  }

  listStock(): DomainStockLine[] {
    return (this.selectAll.all() as StockRow[]).map(toStockLine)
  }

  getStock(itemId: number): DomainStockLine | null {
    const row = this.selectOne.get(itemId) as StockRow | undefined
    return row ? toStockLine(row) : null
  }

  applyQuantities(changes: Array<{ itemId: number; quantity: number }>): void {
    const updatedAt = this.clock.now().toISOString()
    for (const change of changes) {
      this.updateQuantity.run(change.quantity, updatedAt, change.itemId)
    }
  }

  upsertItem(input: {
    id: number | null
    name: string
    category: InventoryItem['category']
    unit: string | null
    icon: string | null
    caloriesPerUnit: number | null
    sceneTags: string[]
    quantity: number
    expireDate: string | null
    minQuantity: number
  }): number {
    const now = this.clock.now().toISOString()
    const sceneTagsJson = JSON.stringify(input.sceneTags)
    if (input.id === null) {
      const result = this.insertItem.run(
        input.name,
        input.category,
        input.unit,
        input.icon,
        input.caloriesPerUnit,
        sceneTagsJson,
        now
      )
      const itemId = Number(result.lastInsertRowid)
      this.insertStock.run(itemId, input.quantity, input.expireDate, input.minQuantity, now)
      return itemId
    }
    const info = this.updateItem.run(
      input.name,
      input.category,
      input.unit,
      input.icon,
      input.caloriesPerUnit,
      sceneTagsJson,
      input.id
    )
    if (info.changes === 0) {
      throw new AppError(ErrorCodes.ITEM_NOT_FOUND)
    }
    this.updateStock.run(input.quantity, input.expireDate, input.minQuantity, now, input.id)
    return input.id
  }

  listInventory(): InventoryItem[] {
    return (this.selectJoined.all() as InventoryRow[]).map((row) => {
      let sceneTags: string[] = []
      try {
        const parsed: unknown = row.scene_tags ? JSON.parse(row.scene_tags) : []
        if (Array.isArray(parsed) && parsed.every((tag) => typeof tag === 'string')) {
          sceneTags = parsed
        }
      } catch {
        sceneTags = []
      }
      return {
        id: row.item_id,
        name: row.name,
        category: row.category,
        unit: row.unit,
        icon: row.icon,
        caloriesPerUnit: row.calories_per_unit ?? 0,
        sceneTags,
        createdAt: row.created_at,
        quantity: row.quantity,
        expireDate: row.expire_date,
        minQuantity: row.min_quantity,
        updatedAt: row.updated_at,
        favorite: row.favorite === 1
      }
    })
  }
}
