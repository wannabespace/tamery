import { middlewareGen } from '@orpc/effect'
import type { WithEffectContext } from '@orpc/effect'
import { os } from '@orpc/server'
import type { Permission, permissions } from '@tamery/api-contract/permissions'
import { requirePermission } from '@tamery/api-contract/permissions'

export const requirePermissionMiddleware = (path: Permission) =>
  os
    .$context<WithEffectContext<typeof permissions.Tag.Identifier>>()
    .middleware(
      middlewareGen(function* checkPermissionFirst({ next }) {
        yield* requirePermission(path)
        return yield* next()
      })
    )
