import type { Clock, Repositories } from '@application/repositories'
import type { MealBoxDb } from './db'
import { ComboSqliteRepository } from './comboRepository'
import { DemoSqliteRepository } from './demoRepository'
import { FavoriteSqliteRepository } from './favoriteRepository'
import { InventorySqliteRepository } from './inventoryRepository'
import { ItemSqliteRepository } from './itemRepository'
import { LogSqliteRepository } from './logRepository'
import { SettingsSqliteRepository } from './settingsRepository'
import { ShoppingSqliteRepository } from './shoppingRepository'

/** 默认时钟：真实系统时间 */
export const systemClock: Clock = {
  now: () => new Date()
}

/**
 * 组装全部 repository；main 进程启动时注入（测试可注入固定 Clock）。
 * databaseDir 供 demo.reset 定位 seed.sql。
 * 事务由 better-sqlite3 的 db.transaction 提供，嵌套调用自动降级为 savepoint。
 */
export function createRepositories(
  db: MealBoxDb,
  clock: Clock = systemClock,
  databaseDir = ''
): Repositories {
  return {
    transaction: {
      run<T>(work: () => T): T {
        return db.transaction(work)()
      }
    },
    items: new ItemSqliteRepository(db),
    inventory: new InventorySqliteRepository(db, clock),
    combos: new ComboSqliteRepository(db),
    logs: new LogSqliteRepository(db),
    shopping: new ShoppingSqliteRepository(db, clock),
    settings: new SettingsSqliteRepository(db),
    favorites: new FavoriteSqliteRepository(db, clock),
    demo: new DemoSqliteRepository(db, databaseDir)
  }
}
