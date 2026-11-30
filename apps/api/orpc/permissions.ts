import { middlewareGen } from '@orpc/effect'
import type { WithEffectContext } from '@orpc/effect'
import { os } from '@orpc/server'
import { Forbidden } from '@tamery/shared/errors/permissions'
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
        allowed ? Effect.void : Effect.fail(new Forbidden(path))
      )
    )

// WARN: Only where the check must run before a later middleware (`paidAiMiddleware` takes a paid slot) or the handler is a generator; elsewhere call `requirePermission` in the handler.
export const requirePermissionMiddleware = (path: Permission) =>
  os
    .$context<WithEffectContext<typeof permissions.Tag.Identifier>>()
    .middleware(
      middlewareGen(function* checkPermissionFirst({ next }) {
        yield* requirePermission(path)
        return yield* next()
      })
    )
