import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import { countItems, initDatabase } from '@infrastructure/db'

const databaseDir = resolve(import.meta.dirname, '../../database')
const tempDirs: string[] = []

function makeTempDbPath(): string {
  const dir = mkdtempSync(join(tmpdir(), 'mealbox-db-'))
  tempDirs.push(dir)
  return join(dir, 'test.db')
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('数据库初始化', () => {
  it('空库会创建 8 张表并导入演示数据', () => {
    const dbPath = makeTempDbPath()
    const { db, seeded } = initDatabase({ dbPath, databaseDir })
    try {
      expect(seeded).toBe(true)
      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
        .all() as { name: string }[]
      const names = tables.map((t) => t.name).sort()
      expect(names).toEqual([
        'combo_items',
        'combos',
        'favorite_items',
        'inventory',
        'items',
        'operation_logs',
        'settings',
        'shopping_list'
      ])
      expect(countItems(db)).toBeGreaterThan(0)
    } finally {
      db.close()
    }
  })

  it('已有数据的数据库不会重复导入演示数据', () => {
    const dbPath = makeTempDbPath()
    const first = initDatabase({ dbPath, databaseDir })
    const count = countItems(first.db)
    first.db.close()

    const second = initDatabase({ dbPath, databaseDir })
    try {
      expect(second.seeded).toBe(false)
      expect(countItems(second.db)).toBe(count)
    } finally {
      second.db.close()
    }
  })

  it('v1 旧库升级到 v2：保留日志并允许 op_type=restock', () => {
    const dbPath = makeTempDbPath()
    // 先用当前 schema 建库，再把 operation_logs 还原成 v1 的 CHECK 约束与 user_version=1
    const initial = initDatabase({ dbPath, databaseDir })
    initial.db.close()
    const legacy = new Database(dbPath)
    legacy.exec(`
      DROP TABLE operation_logs;
      CREATE TABLE operation_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        op_type TEXT NOT NULL CHECK (op_type IN ('meal', 'snack', 'fruit', 'waste')),
        combo_id INTEGER REFERENCES combos(id),
        item_id INTEGER REFERENCES items(id),
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        undone INTEGER NOT NULL DEFAULT 0 CHECK (undone IN (0, 1))
      );
      CREATE INDEX idx_operation_logs_created ON operation_logs(created_at);
      INSERT INTO operation_logs (op_type, combo_id, item_id, payload_json, created_at, undone)
        VALUES ('meal', NULL, NULL, '{}', '2026-01-01T00:00:00.000Z', 0);
      PRAGMA user_version = 1;
    `)
    legacy.close()

    const { db, seeded } = initDatabase({ dbPath, databaseDir })
    try {
      expect(seeded).toBe(false)
      expect(db.pragma('user_version', { simple: true })).toBe(2)
      const rows = db.prepare('SELECT id, op_type FROM operation_logs ORDER BY id').all() as {
        id: number
        op_type: string
      }[]
      expect(rows).toEqual([{ id: 1, op_type: 'meal' }])
      db.prepare(
        "INSERT INTO operation_logs (op_type, combo_id, item_id, payload_json, created_at, undone) VALUES ('restock', NULL, NULL, '{}', '2026-01-02T00:00:00.000Z', 0)"
      ).run()
      const count = db.prepare('SELECT COUNT(*) AS count FROM operation_logs').get() as {
        count: number
      }
      expect(count.count).toBe(2)
    } finally {
      db.close()
    }
  })

  it('用户清空物品的旧库不会被误判为空库而重置（决策 1.14）', () => {
    const dbPath = makeTempDbPath()
    const first = initDatabase({ dbPath, databaseDir })
    first.db.exec(`
      DELETE FROM operation_logs;
      DELETE FROM shopping_list;
      DELETE FROM favorite_items;
      DELETE FROM combo_items;
      DELETE FROM combos;
      DELETE FROM inventory;
      DELETE FROM items;
    `)
    first.db.close()

    const second = initDatabase({ dbPath, databaseDir })
    try {
      expect(second.seeded).toBe(false)
      expect(countItems(second.db)).toBe(0)
    } finally {
      second.db.close()
    }
  })
})
