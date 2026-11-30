import process from 'node:process'

import { db } from '@tamery/db'
import { members, users, workspaces } from '@tamery/db/schema'
import { and, eq, exists, not, sql } from 'drizzle-orm'
import { Effect, Layer } from 'effect'

import { Workspaces, workspacesLayer } from '~/modules/workspaces'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'

const usersWithoutWorkspace = await db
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

await Effect.runPromise(
  Effect.andThen(Workspaces, (service) =>
    Effect.all(
      usersWithoutWorkspace.map((user) => service.ensureDefault(user.id)),
      { concurrency: 'unbounded' }
    )
  ).pipe(
    Effect.provide(
      workspacesLayer.pipe(
        Layer.provide(Layer.mergeAll(BackgroundWork.layer, Db.layer))
      )
    )
  )
)

console.log(
  `Created a default workspace for ${usersWithoutWorkspace.length} users.`
)
process.exit(0)
