import type { ConfirmConsumeInput, ConfirmConsumeResult } from '@shared/types'
import { normalizeSeed } from '@domain/random'
import { confirmComboConsume } from './consume'
import type { Clock, Repositories } from './repositories'

/** 餐后彩蛋确认（需求 4.4）：同正餐逻辑，op_type='snack'，不参与 7 天正餐去重 */
export function confirmSnack(
  deps: { repos: Repositories; clock: Clock },
  input: ConfirmConsumeInput
): ConfirmConsumeResult {
  return confirmComboConsume(deps, {
    comboId: input.comboId,
    opType: 'snack',
    seed: normalizeSeed(input.seed ?? null),
    scene: null
  })
}
