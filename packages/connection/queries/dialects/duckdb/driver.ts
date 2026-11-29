import { createRequire } from 'node:module'

import type * as DuckdbModule from '@duckdb/node-api'

type DuckdbDriver = typeof DuckdbModule

let requireDriver = () =>
  createRequire(import.meta.url)('@duckdb/node-api') as DuckdbDriver
let driver: DuckdbDriver | null = null

// oxlint-disable-next-line tamery/no-comments
// Loaded lazily: the machine's binary ships without it and plugs in its own copy.
export const duckdbDriver = {
  load: () => {
    driver ??= requireDriver()
    return driver
  },
  use: (require: () => DuckdbDriver) => {
    requireDriver = require
  },
}
