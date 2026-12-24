import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import Database from 'better-sqlite3'

export type MealBoxDb = Database.Database

/** 预编译语句的宽松类型：绑定位参数任意个数 */
export type SqlStatement = Database.Statement<unknown[], unknown>

export interface InitDatabaseOptions {
  dbPath: string
  databaseDir: string
}

export interface InitDatabaseResult {
  db: MealBoxDb
  dbPath: string
  seeded: boolean
}

/** 当前 schema 版本（与 database/schema.sql 的 PRAGMA user_version 保持一致） */
export const SCHEMA_VERSION = 2

export function openDatabase(dbPath: string): MealBoxDb {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true })
  }
  const db = new Database(dbPath)
  db.pragma('foreign_keys = ON')
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL')
  }
  return db
}

export function applySchema(db: MealBoxDb, schemaPath: string): void {
  db.exec(readFileSync(schemaPath, 'utf8'))
}

export function countItems(db: MealBoxDb): number {
  const row = db.prepare('SELECT COUNT(*) AS count FROM items').get() as { count: number }
  return row.count
}

export function seedDatabase(db: MealBoxDb, seedPath: string): void {
  const sql = readFileSync(seedPath, 'utf8')
  db.transaction(() => {
    db.exec(sql)
  })()
}

function migrateFromV1(db: MealBoxDb): void {
  // SQLite 无法直接修改 CHECK 约束：重建 operation_logs（保留 id / 数据 / 自增序列），
  // 允许 op_type='restock'；other tables 不变。
  db.transaction(() => {
    db.exec(`
      CREATE TABLE operation_logs_v2 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        op_type TEXT NOT NULL CHECK (op_type IN ('meal', 'snack', 'fruit', 'waste', 'restock')),
        combo_id INTEGER REFERENCES combos(id),
        item_id INTEGER REFERENCES items(id),
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        undone INTEGER NOT NULL DEFAULT 0 CHECK (undone IN (0, 1))
      );
      INSERT INTO operation_logs_v2 (id, op_type, combo_id, item_id, payload_json, created_at, undone)
        SELECT id, op_type, combo_id, item_id, payload_json, created_at, undone FROM operation_logs;
      DROP TABLE operation_logs;
      ALTER TABLE operation_logs_v2 RENAME TO operation_logs;
      CREATE INDEX IF NOT EXISTS idx_operation_logs_created ON operation_logs(created_at);
      PRAGMA user_version = 2;
    `)
  })()
}

export function initDatabase(options: InitDatabaseOptions): InitDatabaseResult {
  const schemaPath = join(options.databaseDir, 'schema.sql')
  const seedPath = join(options.databaseDir, 'seed.sql')
  if (!existsSync(schemaPath)) {
    throw new Error(`找不到建表脚本：${schemaPath}`)
  }
  const db = openDatabase(options.dbPath)
  // user_version 在 applySchema 前读取（schema.sql 会把它置为最新版本）：
  // 只有 user_version=0 的全新库且物品为空才导入演示数据；用户清空物品的旧库
  // 因 user_version 已置位不会被误判（见 docs/decisions.md 1.14）
  const userVersion = Number(db.pragma('user_version', { simple: true }))
  if (userVersion > SCHEMA_VERSION) {
    throw new Error(`数据库版本 ${userVersion} 高于当前支持的版本 ${SCHEMA_VERSION}`)
  }
  if (userVersion > 0 && userVersion < SCHEMA_VERSION) {
    migrateFromV1(db)
  }
  applySchema(db, schemaPath)
  let seeded = false
  if (userVersion === 0 && countItems(db) === 0 && existsSync(seedPath)) {
    seedDatabase(db, seedPath)
    seeded = true
  }
  return { db, dbPath: options.dbPath, seeded }
}
