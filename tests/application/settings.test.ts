import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { SKINS, SKIN_BACKGROUNDS } from '@shared/constants'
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
  it('seed 默认值：暖阳厨房、无固定种子、场景随便、语言中文', () => {
    expect(getSettings(makeSettingsRepo())).toEqual({
      skin: 'warm_sun',
      fixedSeed: '',
      lastScene: '随便',
      lang: 'zh'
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
    settings.set('lang', 'fr')
    expect(getSettings(settings)).toEqual(DEFAULT_SETTINGS)
  })

  it('合法修改即时生效', () => {
    const settings = makeSettingsRepo()
    settings.set('skin', 'night_diner')
    settings.set('last_scene', '追剧')
    settings.set('lang', 'en')
    expect(getSettings(settings)).toEqual({
      skin: 'night_diner',
      fixedSeed: '',
      lastScene: '追剧',
      lang: 'en'
    })
  })
})

describe('皮肤启动底色配置', () => {
  it('shared 的 SKIN_BACKGROUNDS 与 styles.css 各皮肤 --bg 保持一致', () => {
    const css = readFileSync(resolve(import.meta.dirname, '../../src/renderer/src/styles.css'), 'utf8')
    const readBg = (selector: string): string | undefined => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const block = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? ''
      return /--bg:\s*([^;]+);/.exec(block)?.[1]?.trim()
    }
    for (const skin of SKINS) {
      const selector = skin.id === 'warm_sun' ? '.app' : `.app[data-skin='${skin.id}']`
      expect(readBg(selector), `${skin.id} 的 --bg 应与 SKIN_BACKGROUNDS 一致`).toBe(
        SKIN_BACKGROUNDS[skin.id]
      )
    }
  })
})
