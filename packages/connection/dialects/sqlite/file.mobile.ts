import { unsupported } from '@tamery/shared/utils/unsupported'

import type { SqliteTransport } from './run'

export const fileTransport = {
  run: unsupported('A local SQLite file'),
  transaction: unsupported('A local SQLite file'),
} satisfies SqliteTransport
