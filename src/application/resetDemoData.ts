import type { Repositories } from './repositories'

/**
 * 重新导入演示数据（需求 5.6）：唯一的破坏性 seed 入口（决策 1.14）。
 * UI 必须先弹确认框；调用后所有数据回到 seed 初始状态。
 */
export function resetDemoData(repos: Repositories): void {
  repos.demo.reset()
}
