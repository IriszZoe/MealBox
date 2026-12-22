import type { Repositories } from '@application/repositories'
import type { MealBoxDb } from './db'
import { ComboSqliteRepository } from './comboRepository'
import { FavoriteSqliteRepository } from './favoriteRepository'
import { InventorySqliteRepository } from './inventoryRepository'
import { LogSqliteRepository } from './logRepository'
import { SettingsSqliteRepository } from './settingsRepository'
import { ShoppingSqliteRepository } from './shoppingRepository'

/**
 * 组装全部 repository；main 进程启动时注入。
 * 事务由 better-sqlite3 的 db.transaction 提供，嵌套调用自动降级为 savepoint。
 */
export function createRepositories(db: MealBoxDb): Repositories {
  return {
    transaction: {
      run<T>(work: () => T): T {
        return db.transaction(work)()
      }
    },
    inventory: new InventorySqliteRepository(db),
    combos: new ComboSqliteRepository(db),
    logs: new LogSqliteRepository(db),
    shopping: new ShoppingSqliteRepository(db),
    settings: new SettingsSqliteRepository(db),
    favorites: new FavoriteSqliteRepository(db)
  }
}
