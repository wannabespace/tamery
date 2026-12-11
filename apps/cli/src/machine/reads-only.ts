import { readsOnly as mongoReadsOnly } from '@tamery/mongo/effects'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { isSqlDialect } from '@tamery/shared/enums/connection-type'
import { dialects, readsOnly as sqlReadsOnly } from '@tamery/sql'

export const readsOnly = (dialect: Dialect, text: string) =>
  isSqlDialect(dialect)
    ? sqlReadsOnly(text, dialects[dialect])
    : mongoReadsOnly(text)
