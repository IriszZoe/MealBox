import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'

const restrictedFor = (patterns) => ({
  'no-restricted-imports': ['error', { patterns }]
})

export default tseslint.config(
  {
    ignores: [
      'out/**',
      'dist/**',
      'release/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**'
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      ...restrictedFor([
        'electron',
        'better-sqlite3',
        '../main/*',
        '../application/*',
        '../infrastructure/*',
        '../domain/*'
      ])
    }
  },
  {
    files: ['src/domain/**/*.ts'],
    rules: restrictedFor([
      'electron',
      'better-sqlite3',
      'react',
      'react-dom',
      '../application/*',
      '../infrastructure/*',
      '../main/*',
      '../preload/*',
      '../renderer/*'
    ])
  },
  {
    files: ['src/application/**/*.ts'],
    rules: restrictedFor([
      'electron',
      'better-sqlite3',
      'react',
      'react-dom',
      '../infrastructure/*',
      '../main/*',
      '../preload/*',
      '../renderer/*'
    ])
  },
  {
    files: ['src/main/**/*.ts'],
    rules: restrictedFor(['../renderer/*', '../preload/*'])
  },
  {
    files: ['tests/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off'
    }
  }
)
