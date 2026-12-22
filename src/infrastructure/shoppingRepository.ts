import type { ShoppingListRepository } from '@application/repositories'
import type { ShoppingItem } from '@shared/types'
import type { PayloadShoppingChange } from '@domain/undoPayload'
import type { MealBoxDb, SqlStatement } from './db'

type ShoppingReason = 'low_stock' | 'missing_for_recipe'

interface ShoppingRow {
  id: number
  item_id: number
  suggested_qty: number
  status: 'pending' | 'done'
  reason: ShoppingReason
  created_at: string
  updated_at: string
}

interface NamedShoppingRow extends ShoppingRow {
  item_name: string
  icon: string | null
  unit: string | null
}

function toShoppingItem(row: NamedShoppingRow): ShoppingItem {
  return {
    id: row.id,
    itemId: row.item_id,
    itemName: row.item_name,
    icon: row.icon,
    unit: row.unit,
    suggestedQty: row.suggested_qty,
    status: row.status,
    reason: row.reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export class ShoppingSqliteRepository implements ShoppingListRepository {
  private readonly selectPending: SqlStatement
  private readonly insert: SqlStatement
  private readonly updateQty: SqlStatement
  private readonly selectByStatus: SqlStatement
  private readonly updateStatus: SqlStatement

  constructor(db: MealBoxDb) {
    this.selectPending = db.prepare(
      "SELECT * FROM shopping_list WHERE item_id = ? AND status = 'pending' ORDER BY id LIMIT 1"
    )
    this.insert = db.prepare(
      `INSERT INTO shopping_list (item_id, suggested_qty, status, reason, created_at, updated_at)
       VALUES (?, ?, 'pending', ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`
    )
    this.updateQty = db.prepare(
      `UPDATE shopping_list SET suggested_qty = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?`
    )
    this.selectByStatus = db.prepare(
      `SELECT shopping_list.*, items.name AS item_name, items.icon, items.unit
       FROM shopping_list JOIN items ON items.id = shopping_list.item_id
       WHERE shopping_list.status = ?
       ORDER BY shopping_list.id`
    )
    this.updateStatus = db.prepare(
      `UPDATE shopping_list SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?`
    )
  }

  upsertPending(itemId: number, suggestedQty: number, reason: ShoppingReason): PayloadShoppingChange {
    const existing = this.selectPending.get(itemId) as ShoppingRow | undefined
    if (existing) {
      this.updateQty.run(suggestedQty, existing.id)
      return { id: existing.id, existed: true, oldStatus: existing.status, oldSuggestedQty: existing.suggested_qty }
    }
    const result = this.insert.run(itemId, suggestedQty, reason)
    return { id: Number(result.lastInsertRowid), existed: false, oldStatus: null, oldSuggestedQty: null }
  }

  listByStatus(status: 'pending' | 'done'): ShoppingItem[] {
    return (this.selectByStatus.all(status) as NamedShoppingRow[]).map(toShoppingItem)
  }

  markDone(id: number): void {
    this.updateStatus.run('done', id)
  }
}
