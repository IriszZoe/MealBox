import { SCENES, SKINS } from '@shared/constants'
import type { Scene, SkinId } from '@shared/constants'
import type { Settings } from '@shared/types'
import { normalizeSeed } from '@domain/random'
import type { SettingsRepository } from './repositories'

export const DEFAULT_SETTINGS: Settings = {
  skin: 'warm_sun',
  fixedSeed: '',
  lastScene: '随便'
}

/**
 * 读取并归一化设置：非法 / 缺失值回退默认。
 * fixedSeed 空值语义与 domain 一致：trim 后非空才算“有值”。
 */
export function getSettings(settings: SettingsRepository): Settings {
  const rawSkin = settings.get('skin')
  const skin: SkinId = SKINS.some((item) => item.id === rawSkin)
    ? (rawSkin as SkinId)
    : DEFAULT_SETTINGS.skin

  const fixedSeed = normalizeSeed(settings.get('fixed_seed')) ?? DEFAULT_SETTINGS.fixedSeed

  const rawScene = settings.get('last_scene')
  const lastScene: Scene = SCENES.includes(rawScene as Scene)
    ? (rawScene as Scene)
    : DEFAULT_SETTINGS.lastScene

  return { skin, fixedSeed, lastScene }
}
