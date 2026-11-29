import { defineConfig } from 'oxlint'
import core from 'ultracite/oxlint/core'

// @ts-expect-error extension
import { ignorePatterns } from './oxc.ignore.ts'

export default defineConfig({
  categories: { correctness: 'off' },
  ignorePatterns: [...(core.ignorePatterns || []), ...ignorePatterns],
  options: { typeAware: true },
  plugins: ['typescript'],
  rules: { 'typescript/no-deprecated': 'error' },
})
