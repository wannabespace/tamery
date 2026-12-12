import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { connectionsResources } from '@tamery/db/schema'
import { EDITOR_ROLES } from '@tamery/shared/workspace'
import { inArray } from 'drizzle-orm'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Machines } from '../machines'

export const getTeammateAccessHandler = MachinesRpcs.toLayerHandler(
  'GetTeammateAccess',
  Effect.gen(function* makeGetTeammateAccess() {
    const db = yield* Db
    const machines = yield* Machines
    return ({ connectionIds, machineId, userId }) =>
      Effect.gen(function* getTeammateAccess() {
        const { user } = yield* CurrentSession
        if (connectionIds.length === 0) {
          return []
        }
        const roles = yield* machines.getTeammateRoles({
          connectionIds,
          machineId,
          ownerId: user.id,
          userId,
        })
        const resources =
          roles.length === 0
            ? []
            : yield* db
                .select({
                  connectionId: connectionsResources.connectionId,
                  name: connectionsResources.name,
                })
                .from(connectionsResources)
                .where(
                  inArray(
                    connectionsResources.connectionId,
                    roles.map(({ connectionId }) => connectionId)
                  )
                )
        return roles.map(({ connectionId, role }) => ({
          access: EDITOR_ROLES.includes(role)
            ? ('write' as const)
            : ('read' as const),
          connectionId,
          resources: resources.flatMap((resource) =>
            resource.connectionId === connectionId && resource.name !== null
              ? [resource.name]
              : []
          ),
        }))
      }).pipe(Db.orDie)
  })
)
