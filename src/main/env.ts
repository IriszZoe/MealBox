import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** 读取 .env 文件并写入 process.env（不覆盖已存在的环境变量）。 */
export function loadEnvFile(appPath: string): void {
  const envPath = join(appPath, '.env')
  if (!existsSync(envPath)) return
  const lines = readFileSync(envPath, 'utf8').split(/\r?\n/)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const index = line.indexOf('=')
    if (index <= 0) continue
    const key = line.slice(0, index).trim()
    const value = line.slice(index + 1).trim()
    if (process.env[key] === undefined) {
      process.env[key] = value
    }
  }
}
