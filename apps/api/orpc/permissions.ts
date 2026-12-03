import { middlewareGen } from '@orpc/effect'
import type { WithEffectContext } from '@orpc/effect'
import { os } from '@orpc/server'
import { MissingPermission } from '@tamery/shared/errors/permissions'
import type { Permissions } from '@tamery/shared/permissions'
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

export const requirePermissionMiddleware = (path: Permission) =>
  os
    .$context<WithEffectContext<typeof permissions.Tag.Identifier>>()
    .middleware(
      middlewareGen(function* checkPermissionFirst({ next }) {
        yield* requirePermission(path)
        return yield* next()
      })
    )
