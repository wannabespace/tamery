import { ConnectionType } from '@tamery/shared/enums/connection-type'

import type { DatabaseGuess } from './types'

const ORACLE_ADDRESS =
  /(?<jdbc>jdbc:oracle:thin:)?(?:(?<user>[^\s/@:"'=]+)\/(?<password>[^\s@"']*))?@(?:\/\/)?(?<host>[\w.-]+)(?::(?<port>\d+))?(?:[/:](?<database>[\w.$#-]+))?/giu

export const guessOracle = (text: string): DatabaseGuess | null => {
  const { jdbc, ...parts } =
    text
      .matchAll(ORACLE_ADDRESS)
      .map(({ groups }) => groups ?? {})
      .find((groups) => groups.jdbc || (groups.user && groups.database)) ?? {}
  return parts.host
    ? {
        format: jdbc ? 'jdbc' : 'url',
        parts: { ...parts, type: ConnectionType.Oracle },
      }
    : null
}
