import { machines } from '@tamery/db/schema'
import type { MachineId } from '@tamery/shared/machine'
import { and, eq } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { Db } from '~/platform/db'

const make = Effect.gen(function* makeMachines() {
  const db = yield* Db

  return {
    canRunOn: (userId: string, machineId: MachineId) =>
      db
        .use((query) =>
          query
            .select({ id: machines.id })
            .from(machines)
            .where(and(eq(machines.id, machineId), eq(machines.userId, userId)))
        )
        .pipe(Effect.map(([machine]) => !!machine)),
    register: (
      userId: string,
      machine: { id: string; name: string; urls: string[] }
    ) =>
      db
        .use((query) => {
          const seenAt = new Date()
          return query
            .insert(machines)
            .values({ ...machine, seenAt, userId })
            .onConflictDoUpdate({
              set: {
                name: machine.name,
                seenAt,
                updatedAt: seenAt,
                urls: machine.urls,
              },
              setWhere: eq(machines.userId, userId),
              target: machines.id,
            })
            .returning()
        })
        .pipe(Effect.map(([row]) => row)),
    remove: (userId: string, id: string) =>
      db.use((query) =>
        query
          .delete(machines)
          .where(and(eq(machines.userId, userId), eq(machines.id, id)))
      ),
  }
})

export class Machines extends Context.Service<
  Machines,
  Effect.Success<typeof make>
>()('machines/Machines') {
  static readonly layer = Layer.effect(this, make)
}
