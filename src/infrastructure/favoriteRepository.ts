import type { FavoriteRepository } from '@application/repositories'
import type { MealBoxDb, SqlStatement } from './db'

interface FavoriteRow {
  item_id: number
}

export class FavoriteSqliteRepository implements FavoriteRepository {
  private readonly selectAll: SqlStatement
  private readonly exists: SqlStatement
  private readonly insert: SqlStatement
  private readonly remove: SqlStatement

  constructor(db: MealBoxDb) {
    this.selectAll = db.prepare('SELECT item_id FROM favorite_items ORDER BY item_id')
    this.exists = db.prepare('SELECT 1 AS one FROM favorite_items WHERE item_id = ?')
    this.insert = db.prepare(
      `INSERT INTO favorite_items (item_id, weight, created_at) VALUES (?, 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`
    )
    this.remove = db.prepare('DELETE FROM favorite_items WHERE item_id = ?')
  }

  listFavoriteIds(): number[] {
    return (this.selectAll.all() as FavoriteRow[]).map((row) => row.item_id)
  }

  toggleFavorite(itemId: number): boolean {
    const row = this.exists.get(itemId) as { one: number } | undefined
    if (row) {
      this.remove.run(itemId)
      return false
    }
    this.insert.run(itemId)
    return true
  }
}
