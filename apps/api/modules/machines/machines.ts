import { connections, machines, members, users } from '@tamery/db/schema'
import type { MachineId } from '@tamery/shared/machine'
import { EDITOR_ROLES } from '@tamery/shared/workspace'
import { and, eq, inArray } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { Context, Effect, Layer } from 'effect'

import { Db } from '~/platform/db'

const owners = alias(members, 'owners')

const make = Effect.gen(function* makeMachines() {
  const db = yield* Db

  return {
    canRunOn: (userId: string, machineId: MachineId) =>
      db
        .select({ id: machines.id })
        .from(machines)
        .where(and(eq(machines.id, machineId), eq(machines.userId, userId)))
        .pipe(Effect.map(([machine]) => !!machine)),
    getOwner: (machineId: string) =>
      db
        .select({ id: users.id, name: users.name })
        .from(machines)
        .innerJoin(users, eq(users.id, machines.userId))
        .where(eq(machines.id, machineId))
        .pipe(Effect.map(([owner]) => owner ?? null)),
    /** WARN(security): Only while the owner can still edit the connection's workspace and the teammate is still in it; `null` ids asks for any connection. */
    getTeammateRoles: ({
      connectionIds,
      machineId,
      ownerId,
      userId,
    }: {
      connectionIds: readonly string[] | null
      machineId: string
      ownerId: string
      userId: string
    }) =>
      db
        .select({ connectionId: connections.id, role: members.role })
        .from(connections)
        .innerJoin(
          machines,
          and(
            eq(machines.id, connections.workspaceMachineId),
            eq(machines.userId, ownerId)
          )
        )
        .innerJoin(
          owners,
          and(
            eq(owners.workspaceId, connections.workspaceId),
            eq(owners.userId, ownerId),
            inArray(owners.role, EDITOR_ROLES)
          )
        )
        .innerJoin(
          members,
          and(
            eq(members.workspaceId, connections.workspaceId),
            eq(members.userId, userId)
          )
        )
        .where(
          and(
            eq(connections.workspaceMachineId, machineId),
            connectionIds === null
              ? undefined
              : inArray(connections.id, [...connectionIds])
          )
        )
        .limit(connectionIds?.length ?? 1),
    register: (
      userId: string,
      machine: { id: string; name: string; urls: readonly string[] }
    ) =>
      Effect.gen(function* register() {
        const seenAt = new Date()
        // WARN(deprecated): A 0.99 machine also lists its `--public-url`, which no app reaches any more; remove after 2027-01.
        const urls = machine.urls.filter((url) => {
          const parsed = URL.parse(url)
          return parsed?.protocol === 'http:' && parsed.hostname === '127.0.0.1'
        })
        const [row] = yield* db
          .insert(machines)
          .values({ ...machine, seenAt, urls, userId })
          .onConflictDoUpdate({
            set: {
              name: machine.name,
              seenAt,
              updatedAt: seenAt,
              urls,
            },
            setWhere: eq(machines.userId, userId),
            target: machines.id,
          })
          .returning()
        return row
      }),
    remove: (userId: string, id: string) =>
      db
        .delete(machines)
        .where(and(eq(machines.userId, userId), eq(machines.id, id))),
  }
})

export class Machines extends Context.Service<
  Machines,
  Effect.Success<typeof make>
>()('machines/Machines') {
  static readonly layer = Layer.effect(this, make)
}
