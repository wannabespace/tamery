import { middlewareGen } from '@orpc/effect'
import type { WithEffectContext } from '@orpc/effect'
import { os } from '@orpc/server'
import type { Permissions } from '@tamery/shared/permissions'
import { Effect, Schema } from 'effect'
import { createPermix } from 'permix/effect'

import type { ORPCErrorTable } from '~/platform/orpc-error'

export const permissions = createPermix<Permissions>({ id: 'permissions' })

export type Permission = typeof permissions.$inferPath

export class Forbidden extends Schema.TaggedError<Forbidden>()('Forbidden', {
  path: Schema.String,
}) {}

export const checkPermission = (
  ...args: Parameters<typeof permissions.check>
) => permissions.check(...args).pipe(Effect.orDie)

export const requirePermission = (path: Permission) =>
  checkPermission(path).pipe(
    Effect.flatMap((allowed) =>
      allowed ? Effect.void : Effect.fail(new Forbidden({ path }))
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

export const permissionErrors = {
  Forbidden: ({ path }: Forbidden) => ({
    code: 'FORBIDDEN',
    message:
      path === 'ai.chat.use'
        ? 'To use the AI chat, subscribe to a Pro plan or add your own AI provider key in Settings → AI.'
        : 'To use this feature, a subscription is required. Please subscribe to a Pro plan to continue.',
  }),
} satisfies ORPCErrorTable
