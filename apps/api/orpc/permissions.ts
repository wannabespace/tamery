import { middlewareGen } from '@orpc/effect'
import type { WithEffectContext } from '@orpc/effect'
import { os } from '@orpc/server'

import type { Permission, permissions } from '~/rpc/permissions'
import { requirePermission } from '~/rpc/permissions'

export const requirePermissionMiddleware = (path: Permission) =>
  os
    .$context<WithEffectContext<typeof permissions.Tag.Identifier>>()
    .middleware(
      middlewareGen(function* checkPermissionFirst({ next }) {
        yield* requirePermission(path)
        return yield* next()
      })
    )

/** WARN(contract): Temporary: modules still on oRPC import these from here until they move. */
export { permissions, requirePermission } from '~/rpc/permissions'
export type { Permission } from '~/rpc/permissions'
