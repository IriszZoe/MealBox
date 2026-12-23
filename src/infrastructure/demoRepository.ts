import type { DemoDataRepository } from '@application/repositories'
import { seedDatabase, type MealBoxDb } from './db'
import { join } from 'node:path'

/** 破坏性重灌演示数据：只由设置页“重新导入演示数据”显式触发（决策 1.14） */
export class DemoSqliteRepository implements DemoDataRepository {
  private readonly seedPath: string

  constructor(
    private readonly db: MealBoxDb,
    databaseDir: string
  ) {
    this.seedPath = join(databaseDir, 'seed.sql')
  }

  reset(): void {
    seedDatabase(this.db, this.seedPath)
  }
}
