import { workspaces as workspacesTable } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Effect, Schema } from 'effect'

import { Workspaces } from '~/modules/workspaces/workspaces'
import { authMiddleware, orpc } from '~/orpc'

import { publisher } from './events'

export const rename = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      name: Schema.NonEmptyString,
      workspaceId: Schema.String.check(Schema.isUUID(7)),
    })
  )
  .errors({
    FORBIDDEN: { message: 'Only owners and admins can rename this workspace.' },
  })
  .effect(function* renameHandler({ context, errors, input }) {
    const workspaces = yield* Workspaces
    const events = yield* publisher

    if (
      !(yield* workspaces.rename(
        context.user.id,
        input.workspaceId,
        input.name
      ))
    ) {
      return yield* Effect.fail(errors.FORBIDDEN())
    }

    const inWorkspace = eq(workspacesTable.id, input.workspaceId)
    const userIds = yield* workspaces.memberIds(input.workspaceId)
    yield* Effect.all(
      userIds.map((userId) =>
        workspaces
          .rows(userId, inWorkspace)
          .pipe(
            Effect.andThen(([row]) =>
              row
                ? workspaces.publishToUsers(
                    events,
                    [userId],
                    [{ type: 'update', value: row }]
                  )
                : Effect.void
            )
          )
      ),
      { concurrency: 'unbounded' }
    )
  })
