import { middlewareGen } from '@orpc/effect'
import type { WithEffectContext } from '@orpc/effect'
import { os } from '@orpc/server'

import type { Permission } from '~/rpc/permissions'
import { permissions, requirePermission } from '~/rpc/permissions'

export { permissions, requirePermission }

export const requirePermissionMiddleware = (path: Permission) =>
  os
    .$context<WithEffectContext<typeof permissions.Tag.Identifier>>()
    .middleware(
      middlewareGen(function* checkPermissionFirst({ next }) {
        yield* requirePermission(path)
        return yield* next()
      })
    )
