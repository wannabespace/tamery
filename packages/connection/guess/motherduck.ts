import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { decodeURIComponentOrRaw } from '@tamery/shared/utils'

import { variablesOfLines } from './env'
import { mergeParts } from './parts'
import type { DatabaseGuess, GuessedParts } from './types'
import { parsedUrlsIn } from './url'

const MOTHERDUCK_DOMAIN = '.motherduck.com'
const WORKSPACE_DATABASE = /^md:/iu
const MD_STRING =
  /(?<![\w/])(?:jdbc:duckdb:)?(?:md|motherduck):(?!\/\/)(?<database>[^\s?"'`]*)(?:\?(?<params>[^\s"'`]*))?/iu
const TOKEN_PARAM = 'motherduck_token'
const TOKEN_KEYS = ['MOTHERDUCK_TOKEN', 'MOTHERDUCK_ACCESS_TOKEN']

const endpointUrl = (text: string): GuessedParts | null => {
  const url = parsedUrlsIn(text).find(({ hostname }) =>
    hostname.toLowerCase().endsWith(MOTHERDUCK_DOMAIN)
  )
  return url
    ? {
        database: decodeURIComponentOrRaw(url.pathname.slice(1)).replace(
          WORKSPACE_DATABASE,
          ''
        ),
        host: url.hostname,
        password: decodeURIComponentOrRaw(url.password),
      }
    : null
}

const mdString = (text: string): GuessedParts | null => {
  const groups = MD_STRING.exec(text)?.groups
  return groups
    ? {
        database: decodeURIComponentOrRaw(groups.database ?? ''),
        password:
          new URLSearchParams(groups.params).get(TOKEN_PARAM) ?? undefined,
      }
    : null
}

const tokenVariable = (text: string): GuessedParts | null => {
  const variables = variablesOfLines(text.split('\n'))
  const token = TOKEN_KEYS.map((key) => variables[key]).find(Boolean)
  return token ? { password: token } : null
}

const motherduck = (parts: GuessedParts, text: string) =>
  mergeParts(
    parts,
    { password: tokenVariable(text)?.password },
    { provider: Provider.MotherDuck, type: ConnectionType.DuckDB }
  )

export const guessMotherduck = (text: string): DatabaseGuess | null => {
  const parts = endpointUrl(text) ?? mdString(text)
  return parts ? { format: 'url', parts: motherduck(parts, text) } : null
}

// oxlint-disable-next-line tamery/no-comments
// Check after every URL, or an `.env` naming another database loses to its token.
export const guessMotherduckToken = (text: string): DatabaseGuess | null => {
  const parts = tokenVariable(text)
  return parts ? { format: 'env', parts: motherduck(parts, text) } : null
}
