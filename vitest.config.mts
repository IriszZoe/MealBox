import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve(import.meta.dirname, 'src/shared'),
      '@domain': resolve(import.meta.dirname, 'src/domain'),
      '@application': resolve(import.meta.dirname, 'src/application'),
      '@infrastructure': resolve(import.meta.dirname, 'src/infrastructure')
    }
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**', 'out/**', 'release/**']
  }
})
