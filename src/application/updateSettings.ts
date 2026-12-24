import { LANGS, SKINS } from '@shared/constants'
import type { UpdateSettingsInput } from '@shared/types'
import { normalizeSeed } from '@domain/random'
import { AppError, ErrorCodes } from '@shared/errors'
import type { Repositories } from './repositories'

/** 设置更新（需求 5.6）：皮肤 / 语言校验白名单；fixed_seed 空串 / 空白等价于清除 */
export function updateSettings(repos: Repositories, input: UpdateSettingsInput): void {
  if (input.skin !== undefined) {
    if (!SKINS.some((item) => item.id === input.skin)) {
      throw new AppError(ErrorCodes.INVALID_ARGUMENT, '皮肤不存在')
    }
    repos.settings.set('skin', input.skin)
  }
  if (input.fixedSeed !== undefined) {
    repos.settings.set('fixed_seed', normalizeSeed(input.fixedSeed) ?? '')
  }
  if (input.lang !== undefined) {
    if (!LANGS.includes(input.lang)) {
      throw new AppError(ErrorCodes.INVALID_ARGUMENT, '语言不存在')
    }
    repos.settings.set('lang', input.lang)
  }
}
