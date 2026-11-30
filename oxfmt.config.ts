import { defineConfig } from 'oxfmt'
import ultracite from 'ultracite/oxfmt'

export default defineConfig({
  ...ultracite,
  ignorePatterns: [
    ...ultracite.ignorePatterns,
    '.agents/**',
    '.claude/**',
    '.github/**',
    '**/migrations/**',
    // WARN: The presets skip every `codegen` dir as generated output; ours is source.
    '!**/codegen',
  ],
  semi: false,
  singleQuote: true,
})
