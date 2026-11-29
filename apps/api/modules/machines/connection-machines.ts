import { connectionMachines, connections } from '@tamery/db/schema'
import type { MachineId } from '@tamery/shared/machine'
import { TAMERY_CLOUD } from '@tamery/shared/machine'
import { and, eq } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { inMemberWorkspace } from '~/modules/workspaces'
import { Db } from '~/platform/db'

import { Machines } from './machines'

type ConnectionMachineId = MachineId | typeof TAMERY_CLOUD

const make = Effect.gen(function* makeConnectionMachines() {
  const db = yield* Db
  const machines = yield* Machines

  const canRunOn = (userId: string, machineId: ConnectionMachineId) =>
    machineId === TAMERY_CLOUD
      ? Effect.succeed(true)
      : machines.canRunOn(userId, machineId)

  return {
    create: Effect.fn(function* create(
      userId: string,
      input: Omit<
        typeof connectionMachines.$inferInsert,
        'createdAt' | 'updatedAt' | 'userId'
      >
    ) {
      const [connection] = yield* db.use((query) =>
        query
          .select({ id: connections.id })
          .from(connections)
          .where(
            and(
              eq(connections.id, input.connectionId),
              inMemberWorkspace(userId)(connections)
            )
          )
      )
      if (!(connection && (yield* canRunOn(userId, input.machineId)))) {
        return null
      }
      const [row] = yield* db.use((query) =>
        query
          .insert(connectionMachines)
          .values({ ...input, userId })
          .onConflictDoUpdate({
            set: { machineId: input.machineId, updatedAt: new Date() },
            target: [
              connectionMachines.userId,
              connectionMachines.connectionId,
            ],
          })
          .returning()
      )
      if (!row) {
        return yield* Effect.die(
          new Error('Failed to set the connection machine')
        )
      }
      return row
    }),
    remove: (userId: string, id: string) =>
      db.use((query) =>
        query
          .delete(connectionMachines)
          .where(
            and(
              eq(connectionMachines.userId, userId),
              eq(connectionMachines.id, id)
            )
          )
      ),
    update: Effect.fn(function* update(
      userId: string,
      input: { id: string; machineId: ConnectionMachineId }
    ) {
      if (!(yield* canRunOn(userId, input.machineId))) {
        return null
      }
      const [updated] = yield* db.use((query) =>
        query
          .update(connectionMachines)
          .set({ machineId: input.machineId, updatedAt: new Date() })
          .where(
            and(
              eq(connectionMachines.id, input.id),
              eq(connectionMachines.userId, userId)
            )
          )
          .returning()
      )
      return updated ?? null
    }),
  }
})

export class ConnectionMachines extends Context.Service<
  ConnectionMachines,
  Effect.Success<typeof make>
>()('machines/ConnectionMachines') {
  static readonly layer = Layer.effect(this, make)
}
