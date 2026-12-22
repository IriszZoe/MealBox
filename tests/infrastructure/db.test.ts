import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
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
