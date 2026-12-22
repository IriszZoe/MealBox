import type { SettingsRepository } from '@application/repositories'
import type { MealBoxDb, SqlStatement } from './db'

interface SettingRow {
  value: string | null
}

export class SettingsSqliteRepository implements SettingsRepository {
  private readonly select: SqlStatement
  private readonly upsert: SqlStatement

  constructor(db: MealBoxDb) {
    this.select = db.prepare('SELECT value FROM settings WHERE key = ?')
    this.upsert = db.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
  }

  get(key: string): string | null {
    const row = this.select.get(key) as SettingRow | undefined
    return row?.value ?? null
  }

  set(key: string, value: string): void {
    this.upsert.run(key, value)
  }
}
