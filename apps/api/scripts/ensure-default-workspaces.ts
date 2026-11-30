import process from 'node:process'

import { members, users, workspaces } from '@tamery/db/schema'
import { and, eq, exists, not, sql } from 'drizzle-orm'
import { Effect, Layer } from 'effect'

import { Workspaces, workspacesLayer } from '~/modules/workspaces'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'

const created = await Effect.runPromise(
  Effect.gen(function* ensureDefaultWorkspaces() {
    const db = yield* Db
    const service = yield* Workspaces
    const usersWithoutWorkspace = yield* db
      .select({ id: users.id })
      .from(users)
      .where(
        not(
          exists(
            db
              .select()
              .from(members)
              .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
              .where(
                and(
                  eq(members.userId, users.id),
                  sql`${workspaces.metadata}::jsonb ->> 'default' = 'true'`
                )
              )
          )
        )
      )
    yield* Effect.all(
      usersWithoutWorkspace.map((user) => service.ensureDefault(user.id)),
      { concurrency: 'unbounded' }
    )
    return usersWithoutWorkspace.length
  }).pipe(
    Effect.provide(
      workspacesLayer.pipe(
        Layer.provideMerge(Layer.mergeAll(BackgroundWork.layer, Db.layer))
      )
    )
  )
)

console.log(`Created a default workspace for ${created} users.`)
process.exit(0)
