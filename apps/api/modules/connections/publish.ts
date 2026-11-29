import type { Publisher } from '@orpc/publisher'
import { Effect } from 'effect'

import { workspaceMemberIds } from '~/lib/workspace'

export const publishToUsers = <TPayload extends object>(
  publisher: Publisher<Record<string, TPayload>>,
  userIds: string[],
  payloads: TPayload[]
) =>
  Effect.promise(() =>
    Promise.all(
      userIds.flatMap((userId) =>
        payloads.map((payload) => publisher.publish(userId, payload))
      )
    )
  )

export const publishToWorkspace = Effect.fn(function* publishToWorkspace<
  TPayload extends object,
>(
  publisher: Publisher<Record<string, TPayload>>,
  workspaceId: string,
  payload: TPayload
) {
  const userIds = yield* Effect.promise(() => workspaceMemberIds(workspaceId))
  yield* publishToUsers(publisher, userIds, [payload])
})
