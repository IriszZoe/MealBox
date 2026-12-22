import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { initDatabase } from '@infrastructure/db'
import { createRepositories } from '@infrastructure/createRepositories'
import { DEFAULT_SETTINGS, getSettings } from '@application/settings'

const databaseDir = resolve(import.meta.dirname, '../../database')
const tempDirs: string[] = []

function makeSettingsRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'mealbox-app-'))
  tempDirs.push(dir)
  const { db } = initDatabase({ dbPath: join(dir, 'test.db'), databaseDir })
  return createRepositories(db).settings
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('getSettings 用例', () => {
  it('seed 默认值：暖阳厨房、无固定种子、场景随便', () => {
    expect(getSettings(makeSettingsRepo())).toEqual({
      skin: 'warm_sun',
      fixedSeed: '',
      lastScene: '随便'
    })
  })

  it('fixedSeed 按 trim 后非空归一化', () => {
    const settings = makeSettingsRepo()
    settings.set('fixed_seed', '  demo-42  ')
    expect(getSettings(settings).fixedSeed).toBe('demo-42')

    settings.set('fixed_seed', '   ')
    expect(getSettings(settings).fixedSeed).toBe('')
  })

  it('非法 skin / lastScene 回退默认值', () => {
    const settings = makeSettingsRepo()
    settings.set('skin', 'hack_skin')
    settings.set('last_scene', '不存在')
    expect(getSettings(settings)).toEqual(DEFAULT_SETTINGS)
  })

  it('合法修改即时生效', () => {
    const settings = makeSettingsRepo()
    settings.set('skin', 'night_diner')
    settings.set('last_scene', '追剧')
    expect(getSettings(settings)).toEqual({
      skin: 'night_diner',
      fixedSeed: '',
      lastScene: '追剧'
    })
  })
})
