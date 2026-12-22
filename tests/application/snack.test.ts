import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { initDatabase } from '@infrastructure/db'
import { createRepositories, systemClock } from '@infrastructure/createRepositories'
import type { Repositories } from '@application/repositories'
import { recommendSnack } from '@application/recommendSnack'
import { confirmSnack } from '@application/confirmSnack'
import { undoLast } from '@application/undoLast'

const databaseDir = resolve(import.meta.dirname, '../../database')
const tempDirs: string[] = []

function makeRepos(): Repositories {
  const dir = mkdtempSync(join(tmpdir(), 'mealbox-snack-'))
  tempDirs.push(dir)
  const { db } = initDatabase({ dbPath: join(dir, 'test.db'), databaseDir })
  return createRepositories(db, systemClock)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('recommendSnack 用例', () => {
  it('返回库存满足的零食包 / 水果拼盘，缺料组合不进候选', () => {
    const repos = makeRepos()
    const response = recommendSnack({ repos, clock: systemClock }, {})
    // 13~17 满足；18 待客水果拼盘缺草莓且猕猴桃过期 → 排除
    expect(response.recommendations.map((rec) => rec.comboId).sort((a, b) => a - b)).toEqual([
      13, 14, 15, 16, 17
    ])
    expect(response.recommendations.every((rec) => rec.reason[0] === '库存满足')).toBe(true)
    expect(response.refreshExhausted).toBe(false)
    expect(response.seed).not.toBe('')
  })

  it('彩蛋不受 7 天正餐去重限制', () => {
    const repos = makeRepos()
    const meals = recommendMealIds(repos)
    for (const comboId of meals) {
      repos.logs.add({
        opType: 'meal',
        comboId,
        itemId: null,
        payloadJson: '{}',
        createdAt: new Date().toISOString()
      })
    }
    const response = recommendSnack({ repos, clock: systemClock }, {})
    expect(response.recommendations.map((rec) => rec.comboId).sort((a, b) => a - b)).toEqual([
      13, 14, 15, 16, 17
    ])
  })

  it('换一批排除已展示，全部展示完提示换完了', () => {
    const repos = makeRepos()
    const first = recommendSnack({ repos, clock: systemClock }, {})
    const ids = first.recommendations.map((rec) => rec.comboId)

    const next = recommendSnack({ repos, clock: systemClock }, { excludedComboIds: ids.slice(0, 2) })
    expect(next.recommendations.map((rec) => rec.comboId)).not.toContain(ids[0])
    expect(next.recommendations.map((rec) => rec.comboId)).not.toContain(ids[1])

    const exhausted = recommendSnack({ repos, clock: systemClock }, { excludedComboIds: ids })
    expect(exhausted.recommendations).toEqual([])
    expect(exhausted.refreshExhausted).toBe(true)
  })
})

describe('confirmSnack 用例', () => {
  it('确认吃掉扣库存、低库存进补货、写 snack 日志', () => {
    const repos = makeRepos()
    const snack = recommendSnack({ repos, clock: systemClock }, {})
    const result = confirmSnack({ repos, clock: systemClock }, {
      comboId: 13,
      seed: snack.seed
    })

    // 追剧零食包：薯片 2→1、巧克力 1→0、爆米花 1→0；巧克力 / 爆米花 min 1 → 进补货
    expect(result.consumed).toHaveLength(3)
    expect(result.lowStock.map((entry) => entry.itemId).sort((a, b) => a - b)).toEqual([20, 26])
    expect(repos.inventory.getStock(20)?.quantity).toBe(0)

    const log = repos.logs.getLatestActive()
    expect(log?.opType).toBe('snack')
    expect(log?.comboId).toBe(13)
  })

  it('snack 日志不进入正餐 7 天去重排除集', () => {
    const repos = makeRepos()
    confirmSnack({ repos, clock: systemClock }, { comboId: 13, seed: null })
    const mealLogs = repos.logs.listMealLogs()
    expect(mealLogs).toHaveLength(0)
  })

  it('撤销 snack 与正餐一致：恢复库存与补货清单', () => {
    const repos = makeRepos()
    confirmSnack({ repos, clock: systemClock }, { comboId: 13, seed: null })
    expect(repos.inventory.getStock(20)?.quantity).toBe(0)
    expect(repos.shopping.listByStatus('pending').map((row) => row.itemId)).toEqual([20, 26])

    undoLast({ repos, clock: systemClock })
    expect(repos.inventory.getStock(20)?.quantity).toBe(1)
    expect(repos.inventory.getStock(26)?.quantity).toBe(1)
    expect(repos.shopping.listByStatus('pending')).toHaveLength(0)
    expect(repos.logs.getLatestActive()).toBeNull()
  })
})

/** 取全部菜谱 combo_id：正餐日志与彩蛋推荐互不影响，全量写入即可验证隔离 */
function recommendMealIds(repos: Repositories): number[] {
  return repos.combos.listByType('recipe').map((combo) => combo.id)
}
