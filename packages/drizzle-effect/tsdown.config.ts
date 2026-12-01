import { defineConfig } from 'tsdown'

export default defineConfig({
  dts: true,
  entry: { 'pg/index': './src/pg/index.ts' },
})
