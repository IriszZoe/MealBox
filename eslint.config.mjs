import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'

const restrictedFor = (patterns) => ({
  'no-restricted-imports': ['error', { patterns }]
})

// domain / application 为纯 TS 层，禁止直接接触 Node 文件系统、网络等能力
const nodeIoPatterns = [
  'node:*',
  'fs',
  'fs/promises',
  'path',
  'os',
  'child_process',
  'net',
  'http',
  'https'
]

const aliasApplicationPatterns = ['@application/*', '@infrastructure/*', '@domain/*']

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
        '../preload/*',
        '../application/*',
        '../infrastructure/*',
        '../domain/*',
        '@main/*',
        '@preload/*',
        ...aliasApplicationPatterns
      ])
    }
  },
  {
    files: ['src/domain/**/*.ts'],
    rules: restrictedFor([
      ...nodeIoPatterns,
      'electron',
      'better-sqlite3',
      'react',
      'react-dom',
      '../application/*',
      '../infrastructure/*',
      '../main/*',
      '../preload/*',
      '../renderer/*',
      '@application/*',
      '@infrastructure/*',
      '@main/*',
      '@preload/*',
      '@renderer/*'
    ])
  },
  {
    files: ['src/application/**/*.ts'],
    rules: restrictedFor([
      ...nodeIoPatterns,
      'electron',
      'better-sqlite3',
      'react',
      'react-dom',
      '../infrastructure/*',
      '../main/*',
      '../preload/*',
      '../renderer/*',
      '@infrastructure/*',
      '@main/*',
      '@preload/*',
      '@renderer/*'
    ])
  },
  {
    files: ['src/preload/**/*.ts'],
    rules: restrictedFor([
      '@application/*',
      '@infrastructure/*',
      '@domain/*',
      '@renderer/*',
      '../application/*',
      '../infrastructure/*',
      '../domain/*',
      '../renderer/*'
    ])
  },
  {
    files: ['src/main/**/*.ts'],
    rules: restrictedFor(['../renderer/*', '../preload/*', '@renderer/*', '@preload/*'])
  },
  {
    files: ['tests/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off'
    }
  }
)
