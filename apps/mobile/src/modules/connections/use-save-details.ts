import { Effect } from 'effect'
import { useState } from 'react'

import { getCollections } from '~/core/collections'
import {
  saveConnectionString,
  savePassword,
} from '~/core/connection/save-details'
import type { Connection } from '~/core/connection/sync'
import { runtime } from '~/core/runtime'

const SAVE_FAILED = "Tamery couldn't save this on your iPhone. Try again."

export const useSaveDetails = (
  connection: Pick<Connection, 'id' | 'updatedAt'>,
  mode: 'password' | 'string'
) => {
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return {
    error,
    isPending,
    save: async (value: string, onSaved: () => void) => {
      const { connectionStringsCollection: strings } = getCollections()
      const save =
        mode === 'password'
          ? savePassword(strings, connection, value)
          : saveConnectionString(strings, connection, value)
      setIsPending(true)
      setError(null)
      const failure = await runtime.runPromise(
        save.pipe(
          Effect.as(null),
          Effect.catchTag('InvalidConnectionString', (invalid) =>
            Effect.succeed(invalid.message)
          ),
          Effect.catch(() => Effect.succeed(SAVE_FAILED))
        )
      )
      setIsPending(false)
      setError(failure)
      if (!failure) {
        onSaved()
      }
    },
  }
}
