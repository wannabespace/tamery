import { useAtomSet, useAtomValue } from '@effect/atom-react'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { Effect, Exit } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { toast } from 'sonner'

import { Api } from '~/lib/api'
import { authClient } from '~/lib/auth'
import { tracked } from '~/lib/posthog'
import { handleError } from '~/utils/error'

import { ConfirmAction } from './confirm-action'
import { SessionRow } from './session-row'

export const sessionsAtom = Api.query('ListSessions', undefined, {
  reactivityKeys: ['ListSessions'],
})

const revokeOthersAtom = Api.runtime.fn<undefined>()(
  () =>
    Effect.tryPromise(() =>
      authClient.revokeOtherSessions({ fetchOptions: { throw: true } })
    ).pipe(
      Effect.tapError((failure) => Effect.promise(() => handleError(failure))),
      Effect.tap(() =>
        Effect.sync(() => toast.success('All other sessions have been revoked'))
      ),
      tracked('other_sessions_revoked')
    ),
  { reactivityKeys: ['ListSessions'] }
)

export const Sessions = () => {
  const sessions = useAtomValue(sessionsAtom)
  const revokeOthers = useAtomSet(revokeOthersAtom, { mode: 'promiseExit' })
  const { waiting } = useAtomValue(revokeOthersAtom)

  if (!AsyncResult.isSuccess(sessions)) {
    return null
  }

  return (
    <SettingsGroup title="Sessions">
      {sessions.value.map((session) => (
        <SessionRow key={session.id} {...session} />
      ))}
      {sessions.value.some((session) => !session.current) && (
        <SettingsRow
          title="Sign out other devices"
          description="Every session except this one ends right away."
        >
          <ConfirmAction
            action="Revoke all"
            title="Revoke all other sessions?"
            description="Every device except this one is signed out right away."
            isPending={waiting}
            onConfirm={(close) =>
              revokeOthers(undefined).then(
                (exit) => Exit.isSuccess(exit) && close()
              )
            }
          />
        </SettingsRow>
      )}
    </SettingsGroup>
  )
}
