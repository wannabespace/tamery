import { useAtomSet, useAtomValue } from '@effect/atom-react'
import { formatDeviceLabel } from '@tamery/shared/device-label'
import { Badge } from '@tamery/ui/components/badge'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { formatDistanceToNow } from 'date-fns'
import { Effect, Exit } from 'effect'
import { Atom } from 'effect/reactivity'
import { toast } from 'sonner'

import { Api } from '~/lib/api'
import { tracked } from '~/lib/posthog'

import { ConfirmAction } from './confirm-action'

const revokeSessionAtom = Atom.family((id: string) =>
  Api.runtime.fn<undefined>()(
    () =>
      Api.use((api) => api('RevokeSession', { id })).pipe(
        Effect.tap(() => Effect.sync(() => toast.success('Session revoked'))),
        tracked('session_revoked')
      ),
    { reactivityKeys: ['ListSessions'] }
  )
)

export const SessionRow = ({
  current,
  id,
  ipAddress,
  lastActiveAt,
  userAgent,
}: {
  current: boolean
  id: string
  ipAddress: string | null
  lastActiveAt: Date
  userAgent: string | null
}) => {
  const revoke = useAtomSet(revokeSessionAtom(id), { mode: 'promiseExit' })
  const { waiting } = useAtomValue(revokeSessionAtom(id))

  return (
    <SettingsRow
      title={
        <span className="flex items-center gap-2">
          {userAgent ? formatDeviceLabel(userAgent) : 'Unknown device'}
          {current && <Badge variant="secondary">This device</Badge>}
        </span>
      }
      description={
        <>
          {current
            ? 'Active now'
            : `Active ${formatDistanceToNow(lastActiveAt, { addSuffix: true })}`}
          {ipAddress && <span data-mask> · {ipAddress}</span>}
        </>
      }
    >
      {!current && (
        <ConfirmAction
          action="Revoke"
          title="Revoke this session?"
          description="The device is signed out right away."
          isPending={waiting}
          onConfirm={(close) =>
            revoke(undefined).then((exit) => Exit.isSuccess(exit) && close())
          }
        />
      )}
    </SettingsRow>
  )
}
