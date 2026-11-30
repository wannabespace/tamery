import { shares, users } from '@tamery/db/schema'
import { SyncType } from '@tamery/shared/enums/sync-type'
import {
  FreeShareLimitReached,
  ShareNotSynced,
  ShareReadOnly,
  ShareTargetGone,
} from '@tamery/shared/errors/shares'
import type { shareSaveInput } from '@tamery/shared/share'
import { NEW_SHARE } from '@tamery/shared/share'
import { omit, pick } from '@tamery/shared/utils'
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { inMemberWorkspace, Workspaces } from '~/modules/workspaces'
import { permissions } from '~/orpc/permissions'
import { Db } from '~/platform/db'

const make = Effect.gen(function* makeShares() {
  const db = yield* Db
  const workspaces = yield* Workspaces

  return {
    list: (userId: string) =>
      db
        .use((query) =>
          query.query.shares.findMany({
            columns: { userId: false },
            orderBy: { createdAt: 'desc' },
            where: { userId: { eq: userId } },
            with: {
              connectionResource: {
                columns: {},
                with: {
                  connection: {
                    columns: {
                      label: true,
                      name: true,
                      provider: true,
                      type: true,
                    },
                  },
                },
              },
            },
          })
        )
        .pipe(
          Effect.map((rows) =>
            rows.map(({ connectionResource, ...share }) => ({
              ...omit(share, ['passwordHash']),
              connection: connectionResource.connection,
              hasPassword: share.passwordHash !== null,
            }))
          )
        ),
    remove: (userId: string, id: string) =>
      db.use((query) =>
        query
          .delete(shares)
          .where(and(eq(shares.id, id), eq(shares.userId, userId)))
      ),
    save: Effect.fn(function* save(
      userId: string,
      input: typeof shareSaveInput.infer
    ) {
      const { id, password } = input
      const newPassword =
        password.kind === 'set' ? password.password : undefined
      const resource = yield* db.use((query) =>
        query.query.connectionsResources.findFirst({
          columns: { id: true },
          where: {
            connection: { RAW: inMemberWorkspace(userId) },
            id: { eq: input.connectionResourceId },
          },
          with: {
            connection: { columns: { syncType: true, workspaceId: true } },
          },
        })
      )

      if (!resource?.connection) {
        return yield* Effect.fail(new ShareTargetGone())
      }
      const { workspaceId } = resource.connection
      if (!(yield* workspaces.isEditor(userId, workspaceId))) {
        return yield* Effect.fail(new ShareReadOnly())
      }
      if (resource.connection.syncType !== SyncType.Cloud) {
        return yield* Effect.fail(new ShareNotSynced())
      }

      const changes = {
        ...pick(input, [
          'description',
          'expiresAt',
          'maxRows',
          'name',
          'refresh',
        ]),
        failingSince: null,
        view: pick(input, ['columnTypes', 'columns', 'filters', 'orderBy']),
        ...(newPassword !== undefined && {
          passwordHash:
            newPassword &&
            (yield* Effect.promise(() => Bun.password.hash(newPassword))),
        }),
      }

      if (id !== NEW_SHARE) {
        const [row] = yield* db.use((query) =>
          query
            .update(shares)
            .set(changes)
            .where(
              and(
                eq(shares.id, id),
                eq(shares.userId, userId),
                eq(shares.connectionResourceId, input.connectionResourceId),
                eq(shares.schema, input.schema),
                eq(shares.table, input.table)
              )
            )
            .returning({ id: shares.id })
        )
        if (!row) {
          return yield* Effect.fail(new ShareTargetGone())
        }
        return row
      }

      // WARN: The row lock serializes a user's saves, or two at once both fit under the free limit.
      return yield* db.transaction(
        Effect.gen(function* create() {
          yield* db.use((query) =>
            query
              .select({ id: users.id })
              .from(users)
              .where(eq(users.id, userId))
              .for('update')
          )

          const count = yield* db.use((query) =>
            query.$count(
              shares,
              and(
                eq(shares.userId, userId),
                or(isNull(shares.expiresAt), gt(shares.expiresAt, sql`now()`))
              )
            )
          )

          if (!(yield* permissions.checkOrDie('share.create', { count }))) {
            return yield* Effect.fail(new FreeShareLimitReached())
          }

          const [row] = yield* db.use((query) =>
            query
              .insert(shares)
              .values({
                ...changes,
                ...pick(input, ['connectionResourceId', 'schema', 'table']),
                userId,
              })
              .returning({ id: shares.id })
          )
          return row
        })
      )
    }),
    setFailing: (id: string, failing: boolean) =>
      db.use((query) =>
        query
          .update(shares)
          .set({ failingSince: failing ? new Date() : null })
          .where(eq(shares.id, id))
      ),
  }
})

export class Shares extends Context.Service<
  Shares,
  Effect.Success<typeof make>
>()('shares/Shares') {
  static readonly layer = Layer.effect(this, make)
}
