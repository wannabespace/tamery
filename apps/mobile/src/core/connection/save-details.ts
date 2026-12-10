import { connectionParts } from '@tamery/connection/connection-parts'
import { describeConnectionString } from '@tamery/connection/utils'
import { Effect, Redacted } from 'effect'

import { posthog } from '../analytics/posthog'
import { queryClient } from '../query-client'
import type { ConnectionStringsCollection } from './connection-strings'
import { InvalidConnectionString } from './errors'
import type { Connection } from './sync'

const parse = (connectionString: string) =>
  Effect.try({
    catch: () =>
      new InvalidConnectionString({
        message: "That doesn't look like a connection string.",
      }),
    try: () => {
      describeConnectionString(connectionString)
      return connectionString.trim()
    },
  })

export const saveConnectionString = Effect.fn(function* saveConnectionString(
  strings: ConnectionStringsCollection,
  connection: Pick<Connection, 'id' | 'updatedAt'>,
  input: string
) {
  const connectionString = yield* parse(input)
  yield* strings.utils.save({
    connectionId: connection.id,
    connectionString: Redacted.make(connectionString),
    updatedAt: connection.updatedAt,
  })
  void posthog.capture('connection_string_saved')
})

export const savePassword = Effect.fn(function* savePassword(
  strings: ConnectionStringsCollection,
  connection: Pick<Connection, 'id' | 'updatedAt'>,
  password: string
) {
  const stored = Redacted.value(yield* strings.utils.decrypt(connection.id))
  const withPassword = connectionParts.format({
    ...connectionParts.parse(stored),
    password,
  })
  yield* saveConnectionString(strings, connection, withPassword)
  void posthog.capture('connection_password_saved')
})

export const resolveQueryKey = (connectionId: string) =>
  ['resolve', connectionId] as const

export const forgetConnectionDetails = (
  strings: ConnectionStringsCollection,
  connectionId: string
) => {
  strings.delete(connectionId)
  void queryClient.resetQueries({ queryKey: resolveQueryKey(connectionId) })
  void posthog.capture('connection_details_forgotten')
}
