import type { Permissions } from '@tamery/shared/billing/permissions'
import { MissingPermission } from '@tamery/shared/errors/permissions'
import { Effect } from 'effect'
import { createPermix } from 'permix/effect'

export const permissions = createPermix<Permissions>({ id: 'permissions' })

export type Permission = typeof permissions.$inferPath

export const requirePermission = (path: Permission) =>
  permissions
    .checkOrDie(path)
    .pipe(
      Effect.flatMap((allowed) =>
        allowed ? Effect.void : Effect.fail(MissingPermission.of(path))
      )
    )
