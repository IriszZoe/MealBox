import type { ConfirmConsumeInput, ConfirmConsumeResult } from '@shared/types'
import { normalizeSeed } from '@domain/random'
import { confirmComboConsume } from './consume'
import type { Clock, Repositories } from './repositories'

/** 正餐确认（需求 4.4）：写 op_type='meal' 日志并写回 last_scene */
export function confirmMeal(
  deps: { repos: Repositories; clock: Clock },
  input: ConfirmConsumeInput
): ConfirmConsumeResult {
  return confirmComboConsume(deps, {
    comboId: input.comboId,
    opType: 'meal',
    seed: normalizeSeed(input.seed ?? null),
    scene: input.scene ?? null
  })
}
