import { useMutation } from '@tanstack/react-query'

import { posthog } from '~/core/analytics/posthog'
import { getCollections } from '~/core/collections'
import { InvalidConnectionString } from '~/core/connection/errors'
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
  const { error, isPending, mutate } = useMutation({
    meta: {
      event:
        mode === 'password'
          ? 'connection_password_saved'
          : 'connection_string_saved',
    },
    mutationFn: (value: string) => {
      const { connectionStringsCollection: strings } = getCollections()
      return runtime.runPromise(
        mode === 'password'
          ? savePassword(strings, connection, value)
          : saveConnectionString(strings, connection, value)
      )
    },
    onError: (failure) => {
      if (!(failure instanceof InvalidConnectionString)) {
        void posthog.captureException(failure)
      }
    },
  })
  return {
    error:
      error instanceof InvalidConnectionString
        ? error.message
        : error && SAVE_FAILED,
    isPending,
    save: (value: string, onSaved: () => void) =>
      mutate(value, { onSuccess: onSaved }),
  }
}
